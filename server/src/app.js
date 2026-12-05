const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const metaRoutes = require("./routes/metaRoutes");
const reportRoutes = require("./routes/reportRoutes");
const survivorAuthRoutes = require("./routes/survivorAuthRoutes");
const organizationAuthRoutes = require("./routes/organizationAuthRoutes");

require("dotenv").config();

const app = express();
app.use(helmet());
app.use(cors());
app.use(express.json());
app.use("/api/meta", metaRoutes);
app.use("/api/reports", reportRoutes);
app.use("/api/survivor", survivorAuthRoutes);
app.use("/api/organization", organizationAuthRoutes);

app.get("/", (req, res) => {
    res.json({ message: "GBV Reporting System API is running" });
});
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});

module.exports = app;