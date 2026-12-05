
const pool = require("../config/db");
const bcrypt = require("bcrypt");
const { randomBytes, randomInt } = require("crypto");

const {
    findMatchingOrganizations
} = require("../services/organizationMatching");

const submitReport = async (req, res) => {
    const {
        category_id,
        area_id,
        description,
        language,
        support_needs
    } = req.body;

    if (!category_id || !area_id || !Array.isArray(support_needs)) {
        return res.status(400).json({
            success: false,
            message: "Required information is missing"
        });
    }

    const allowedServices = [
        "medical",
        "legal",
        "psychological",
        "shelter",
        "protection",
        "unsure"
    ];

    if (
        !["am", "en"].includes(language || "am") ||
        support_needs.length === 0 ||
        support_needs.some(service => !allowedServices.includes(service))
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid language or support needs"
        });
    }

    if (description && (
        typeof description !== "string" ||
        description.length > 2000
    )) {
        return res.status(400).json({
            success: false,
            message: "Invalid description"
        });
    }

    let client;

    try {
        client = await pool.connect();

        await client.query("BEGIN");

        const caseCode = `ENAT-${randomBytes(5).toString("hex").toUpperCase()}`;
        const pin = String(randomInt(0, 1000000)).padStart(6, "0");
        const pinHash = await bcrypt.hash(pin, 12);

        const reportResult = await client.query(
            `INSERT INTO reports
            (case_code, pin_hash, category_id, area_id, description, language)
            VALUES ($1, $2, $3, $4, $5, $6)
            RETURNING id, case_code, created_at`,
            [
                caseCode,
                pinHash,
                category_id,
                area_id,
                description || null,
                language || "am"
            ]
        );

        const report = reportResult.rows[0];

        const uniqueNeeds = [...new Set(support_needs)];

        for (const service of uniqueNeeds) {
            await client.query(
                `INSERT INTO report_support_needs
                (report_id, service_type)
                VALUES ($1, $2)`,
                [report.id, service]
            );
        }

        let matchedOrganizations = [];
        let queueReason = null;

        if (uniqueNeeds.includes("unsure")) {
            queueReason = "survivor_unsure";
        } else {
            matchedOrganizations = await findMatchingOrganizations(
                uniqueNeeds,
                area_id,
                client
            );

            const matchedServices = [
                ...new Set(
                    matchedOrganizations.map(org => org.service_type)
                )
            ];

            const unmatchedServices = uniqueNeeds.filter(
                service => !matchedServices.includes(service)
            );

            if (unmatchedServices.length > 0) {
                queueReason = "no_matching_organization";
            }
        }

        if (queueReason) {
            await client.query(
                `INSERT INTO coordinator_queue
                (report_id, reason, status)
                VALUES ($1, $2, 'open')`,
                [report.id, queueReason]
            );
        }

        await client.query("COMMIT");

        return res.status(201).json({
            success: true,
            message: "Report submitted successfully",
            data: {
                case_code: report.case_code,
                pin,
                created_at: report.created_at,
                matched_organizations: matchedOrganizations,
                coordinator_review_required: Boolean(queueReason)
            }
        });

    } catch (error) {
        if (client) {
            await client.query("ROLLBACK");
        }

        console.error("Report submission error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to submit report"
        });

    } finally {
        if (client) {
            client.release();
        }
    }
};
const getMyReport = async (req, res) => {
    try {
        const reportId = req.survivor.report_id;

        const result = await pool.query(
            `SELECT
                case_code,
                status,
                language,
                created_at,
                updated_at
             FROM reports
             WHERE id = $1`,
            [reportId]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Report not found"
            });
        }

        return res.status(200).json({
            success: true,
            data: result.rows[0]
        });

    } catch (error) {
        console.error("Get report error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve report"
        });
    }
};

const getMatchingOrganizations = async (req, res) => {
    try {
        const reportId = req.survivor.report_id;

        // Get the report's area
        const reportResult = await pool.query(
            `SELECT area_id
             FROM reports
             WHERE id = $1`,
            [reportId]
        );

        if (reportResult.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Report not found"
            });
        }

        const areaId = reportResult.rows[0].area_id;

        // Get the requested services
        const needsResult = await pool.query(
            `SELECT service_type
             FROM report_support_needs
             WHERE report_id = $1`,
            [reportId]
        );

        const serviceTypes = needsResult.rows.map(
            row => row.service_type
        );

        // Unsure requests require coordinator review
        if (serviceTypes.includes("unsure")) {
            return res.status(200).json({
                success: true,
                message: "Coordinator review is required",
                organizations: []
            });
        }

        // Find eligible organizations
        const organizations = await findMatchingOrganizations(
            serviceTypes,
            areaId
        );

        return res.status(200).json({
            success: true,
            count: organizations.length,
            organizations
        });

    } catch (error) {
        console.error("Matching organizations error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve matching organizations"
        });
    }
};

const createConsent = async (req, res) => {
    const { organization_id, service_type, fields_shared } = req.body;
    const reportId = req.survivor.report_id;

    const allowedServices = [
        "medical",
        "legal",
        "psychological",
        "shelter",
        "protection"
    ];

    const allowedFields = [
        "area",
        "category",
        "description",
        "language"
    ];

    if (
        typeof organization_id !== "string" ||
        !allowedServices.includes(service_type) ||
        !Array.isArray(fields_shared) ||
        fields_shared.length === 0 ||
        !fields_shared.every(field => allowedFields.includes(field)) ||
        new Set(fields_shared).size !== fields_shared.length
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid consent information"
        });
    }

    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        // Verify that this organization is eligible for this report and service.
        const match = await client.query(
            `SELECT o.id
             FROM reports r
             JOIN report_support_needs rsn
                ON rsn.report_id = r.id
             JOIN organizations o
                ON o.id = $2
             JOIN organization_services os
                ON os.organization_id = o.id
             JOIN organization_areas oa
                ON oa.organization_id = o.id
             WHERE r.id = $1
               AND rsn.service_type = $3
               AND os.service_type = $3
               AND oa.area_id = r.area_id
               AND o.verification_status = 'verified'
               AND o.is_available = TRUE`,
            [reportId, organization_id, service_type]
        );

        if (match.rows.length === 0) {
            await client.query("ROLLBACK");

            return res.status(400).json({
                success: false,
                message: "Organization is not eligible for this referral"
            });
        }

        // Update existing active consent, or create a new one.
        const existingConsent = await client.query(
            `UPDATE consents
             SET fields_shared = $3,
                 granted_at = NOW()
             WHERE report_id = $1
               AND organization_id = $2
               AND withdrawn_at IS NULL
             RETURNING id`,
            [reportId, organization_id, fields_shared]
        );

        if (existingConsent.rows.length === 0) {
            await client.query(
                `INSERT INTO consents
                    (report_id, organization_id, fields_shared, granted_at)
                 VALUES ($1, $2, $3, NOW())`,
                [reportId, organization_id, fields_shared]
            );
        }

        // Create the referral only after consent is recorded.
        await client.query(
            `INSERT INTO referrals
                (report_id, organization_id, service_type, status)
             VALUES ($1, $2, $3, 'sent')
             ON CONFLICT (report_id, organization_id, service_type)
             DO UPDATE SET
                status = 'sent',
                updated_at = NOW()`,
            [reportId, organization_id, service_type]
        );

        await client.query("COMMIT");

        return res.status(201).json({
            success: true,
            message: "Consent recorded and referral created"
        });

    } catch (error) {
        await client.query("ROLLBACK");
        console.error("Consent error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to process consent"
        });

    } finally {
        client.release();
    }
};

const withdrawConsent = async (req, res) => {
    const reportId = req.survivor.report_id;
    const { organization_id } = req.body;

    if (
        typeof organization_id !== "string" ||
        organization_id.trim() === ""
    ) {
        return res.status(400).json({
            success: false,
            message: "Valid organization_id is required"
        });
    }

    let client;

    try {
        client = await pool.connect();

        await client.query("BEGIN");

        // Withdraw only this survivor's consent for this organization.
        const result = await client.query(
            `UPDATE consents
             SET withdrawn_at = NOW()
             WHERE report_id = $1
               AND organization_id = $2
               AND withdrawn_at IS NULL
             RETURNING id`,
            [reportId, organization_id]
        );

        if (result.rows.length === 0) {
            await client.query("ROLLBACK");

            return res.status(404).json({
                success: false,
                message: "No active consent found"
            });
        }

        // Stop the organization from continuing the referral.
        await client.query(
            `UPDATE referrals
             SET status = 'withdrawn',
                 updated_at = NOW()
             WHERE report_id = $1
               AND organization_id = $2
               AND status IN ('sent', 'accepted', 'in_progress')`,
            [reportId, organization_id]
        );

        await client.query("COMMIT");

        return res.status(200).json({
            success: true,
            message: "Consent withdrawn successfully"
        });

    } catch (error) {
        if (client) {
            try {
                await client.query("ROLLBACK");
            } catch (rollbackError) {
                console.error("Rollback error:", rollbackError.message);
            }
        }

        console.error("Withdraw consent error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to withdraw consent"
        });

    } finally {
        if (client) {
            client.release();
        }
    }
};


module.exports = {
    submitReport,
    getMyReport,
    getMatchingOrganizations,
    createConsent,
    withdrawConsent
};