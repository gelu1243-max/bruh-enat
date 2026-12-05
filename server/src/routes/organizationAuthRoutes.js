
const express = require("express");
const router = express.Router();
const {
    getCoordinatorQueue,
    assignQueueItem,
    completeQueueItem
} = require("../controllers/coordinatorController");
const authorizeRoles = require("../middleware/authorizeRoles");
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
router.get(
    "/coordinator/queue",
    organizationAuth,
    authorizeRoles("coordinator", "admin"),
    getCoordinatorQueue
);
router.patch(
    "/coordinator/queue/:queueId/assign",
    organizationAuth,
    authorizeRoles("coordinator", "admin"),
    assignQueueItem
);
router.patch(
    "/coordinator/queue/:queueId/complete",
    organizationAuth,
    authorizeRoles("coordinator", "admin"),
    completeQueueItem
);

module.exports = router;
