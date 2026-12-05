
const getOrganizationProfile = async (req, res) => {
    try {
        const result = await require("../config/db").query(
            `SELECT id, name, verification_status
             FROM organizations
             WHERE id = $1`,
            [req.organizationUser.organization_id]
        );

        if (result.rows.length === 0) {
            return res.status(404).json({
                success: false,
                message: "Organization not found"
            });
        }

        return res.json({
            success: true,
            organization: result.rows[0],
            staff: {
                user_id: req.organizationUser.user_id,
                role: req.organizationUser.role
            }
        });

    } catch (error) {
        console.error("Organization profile error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to retrieve organization profile"
        });
    }
};

module.exports = { getOrganizationProfile };
