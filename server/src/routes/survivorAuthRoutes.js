const express = require("express");
const router = express.Router();
const survivorAuth = require("../middleware/survivorAuth");
const loginLimiter = require("../middleware/loginLimiter");
const {
    survivorLogin
} = require("../controllers/survivorAuthController");

router.post("/login", survivorLogin);
router.get("/profile", survivorAuth, (req, res) => {
    res.status(200).json({
        success: true,
        message: "Authenticated successfully",
        data: {
            report_id: req.survivor.report_id,
            role: req.survivor.role
        }
    });
});
router.post("/login", loginLimiter, survivorLogin);

module.exports = router;