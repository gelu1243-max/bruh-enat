
const pool = require("../config/db");

const getConsentedReports = async (req, res) => {
    try {
        // Get organization ID from the authenticated staff JWT.
        const organizationId =
            req.organizationUser.organization_id;

        const result = await pool.query(
            `SELECT
                r.id AS report_id,
                r.language,
                r.category_id,
                r.area_id,
                r.description,
                c.fields_shared,
                rf.service_type,
                rf.status AS referral_status
             FROM referrals rf
             JOIN reports r
                ON r.id = rf.report_id
             JOIN consents c
                ON c.report_id = rf.report_id
               AND c.organization_id = rf.organization_id
               AND c.withdrawn_at IS NULL
             WHERE rf.organization_id = $1
               AND rf.status IN ('sent', 'accepted', 'in_progress')
             ORDER BY rf.created_at DESC`,
            [organizationId]
        );

        // Return only the fields the survivor explicitly approved.
        const reports = result.rows.map(report => {
            const allowedFields = report.fields_shared || [];

            const data = {
                report_id: report.report_id,
                service_type: report.service_type,
                referral_status: report.referral_status
            };

            if (allowedFields.includes("category")) {
                data.category_id = report.category_id;
            }

            if (allowedFields.includes("area")) {
                data.area_id = report.area_id;
            }

            if (allowedFields.includes("description")) {
                data.description = report.description;
            }

            if (allowedFields.includes("language")) {
                data.language = report.language;
            }

            return data;
        });

        return res.status(200).json({
            success: true,
            count: reports.length,
            reports
        });

    } catch (error) {
        console.error(
            "Consented reports error:",
            error.message
        );

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve reports"
        });
    }
};

module.exports = { getConsentedReports };
