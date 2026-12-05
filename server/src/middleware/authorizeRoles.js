
const authorizeRoles = (...allowedRoles) => {
    return (req, res, next) => {
        if (!req.organizationUser) {
            return res.status(401).json({
                success: false,
                message: "Authentication required"
            });
        }

        if (!allowedRoles.includes(req.organizationUser.role)) {
            return res.status(403).json({
                success: false,
                message: "You do not have permission"
            });
        }

        next();
    };
};

module.exports = authorizeRoles;
