
const express = require("express");
const router = express.Router();
const {
    updateReferralStatus
} = require("../controllers/organizationReferralController");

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
router.patch(
    "/referrals/:referralId/status",
    organizationAuth,
    updateReferralStatus
);

module.exports = router;
