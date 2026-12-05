const express = require("express");
const router = express.Router();

const survivorAuth = require("../middleware/survivorAuth");

const { submitReport,getMyReport,getMatchingOrganizations,
    createConsent,withdrawConsent } = require("../controllers/reportController");

router.post("/", submitReport);
router.get("/my-report", survivorAuth, getMyReport);
router.post("/consent", survivorAuth, createConsent);
router.get(
    "/matching-organizations",
    survivorAuth,
    getMatchingOrganizations
);
router.patch(
    "/consent/withdraw",
    survivorAuth,
    withdrawConsent
);
module.exports = router;
