const express = require("express");
const router = express.Router();
const { createConsent } = require("../controllers/reportController");
const survivorAuth = require("../middleware/survivorAuth");

const { submitReport,getMyReport } = require("../controllers/reportController");

router.post("/", submitReport);
router.get("/my-report", survivorAuth, getMyReport);
router.post("/consent", survivorAuth, createConsent);
module.exports = router;