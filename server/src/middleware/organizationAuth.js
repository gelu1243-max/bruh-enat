
const jwt = require("jsonwebtoken");

const organizationAuth = (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({
            success: false,
            message: "Authentication required"
        });
    }

    const token = authHeader.split(" ")[1];

    try {
        const decoded = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        if (
            !decoded.user_id ||
            !decoded.organization_id ||
            !["staff", "coordinator", "admin"].includes(decoded.role)
        ) {
            return res.status(403).json({
                success: false,
                message: "Invalid organization account"
            });
        }

        req.organizationUser = {
            user_id: decoded.user_id,
            organization_id: decoded.organization_id,
            role: decoded.role
        };

        next();

    } catch (error) {
        return res.status(401).json({
            success: false,
            message: "Invalid or expired token"
        });
    }
};

module.exports = organizationAuth;
