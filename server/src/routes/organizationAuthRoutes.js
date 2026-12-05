
const express = require("express");
const router = express.Router();

const {
    organizationLogin
} = require("../controllers/organizationAuthController");

const organizationAuth = require("../middleware/organizationAuth");

const {
    getOrganizationProfile
} = require("../controllers/organizationController");
const {
    getConsentedReports
} = require("../controllers/organizationReportController");
router.post("/login", organizationLogin);

router.get("/profile", organizationAuth, getOrganizationProfile);
router.get(
    "/reports",
    organizationAuth,
    getConsentedReports
);

module.exports = router;
