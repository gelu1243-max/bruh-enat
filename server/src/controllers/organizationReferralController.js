
const pool = require("../config/db");

const updateReferralStatus = async (req, res) => {
    const organizationId =
        req.organizationUser.organization_id;

    const userId = req.organizationUser.user_id;

    const { referralId } = req.params;
    const { status: newStatus } = req.body;

    const allowedTransitions = {
        sent: ["accepted", "declined"],
        accepted: ["in_progress"],
        in_progress: ["resolved"]
    };

    if (!newStatus || typeof newStatus !== "string") {
        return res.status(400).json({
            success: false,
            message: "A valid status is required"
        });
    }

    let client;

    try {
        client = await pool.connect();

        await client.query("BEGIN");

        // Find the referral and verify active consent.
        const referralResult = await client.query(
            `SELECT rf.id, rf.status
             FROM referrals rf
             WHERE rf.id = $1
               AND rf.organization_id = $2
               AND EXISTS (
                   SELECT 1
                   FROM consents c
                   WHERE c.report_id = rf.report_id
                     AND c.organization_id = rf.organization_id
                     AND c.withdrawn_at IS NULL
               )
             FOR UPDATE OF rf`,
            [referralId, organizationId]
        );

        if (referralResult.rows.length === 0) {
            await client.query("ROLLBACK");

            return res.status(404).json({
                success: false,
                message: "Referral not found or consent is inactive"
            });
        }

        const currentStatus = referralResult.rows[0].status;

        const validNextStatuses =
            allowedTransitions[currentStatus] || [];

        if (!validNextStatuses.includes(newStatus)) {
            await client.query("ROLLBACK");

            return res.status(400).json({
                success: false,
                message: `Cannot change referral from ${currentStatus} to ${newStatus}`
            });
        }

        // Update referral status.
        const updatedReferral = await client.query(
            `UPDATE referrals
             SET status = $1,
                 updated_at = NOW()
             WHERE id = $2
               AND organization_id = $3
             RETURNING id, status, updated_at`,
            [newStatus, referralId, organizationId]
        );

        // Record the status change.
        await client.query(
            `INSERT INTO referral_events (
                referral_id,
                actor_id,
                old_status,
                new_status,
                note,
                created_at
            )
            VALUES ($1, $2, $3, $4, $5, NOW())`,
            [
                referralId,
                userId,
                currentStatus,
                newStatus,
                "Status updated by organization"
            ]
        );

        await client.query("COMMIT");

        return res.status(200).json({
            success: true,
            message: "Referral status updated successfully",
            referral: updatedReferral.rows[0]
        });

    } catch (error) {
        if (client) {
            try {
                await client.query("ROLLBACK");
            } catch (rollbackError) {
                console.error(
                    "Rollback error:",
                    rollbackError.message
                );
            }
        }

        console.error(
            "Update referral status error:",
            error.message
        );

        return res.status(500).json({
            success: false,
            message: "Unable to update referral status"
        });

    } finally {
        if (client) {
            client.release();
        }
    }
};

module.exports = { updateReferralStatus };
