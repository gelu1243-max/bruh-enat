
const pool = require("../config/db");
const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");

const survivorLogin = async (req, res) => {
    const { case_code, pin } = req.body;

    if (
        typeof case_code !== "string" ||
        typeof pin !== "string" ||
        !/^ENAT-[A-F0-9]{10}$/i.test(case_code) ||
        !/^\d{6}$/.test(pin)
    ) {
        return res.status(400).json({
            success: false,
            message: "Invalid case code or PIN format"
        });
    }

    try {
        const result = await pool.query(
            `SELECT id, case_code, pin_hash, locked_until
             FROM reports
             WHERE case_code = $1`,
            [case_code.toUpperCase()]
        );

        if (result.rows.length === 0) {
            return res.status(401).json({
                success: false,
                message: "Invalid case code or PIN"
            });
        }

        const report = result.rows[0];

        if (report.locked_until && new Date(report.locked_until) > new Date()) {
            return res.status(429).json({
                success: false,
                message: "Too many attempts. Please try again later."
            });
        }

        const validPin = await bcrypt.compare(pin, report.pin_hash);

        if (!validPin) {
    await pool.query(
        `UPDATE reports
         SET failed_pin_attempts = failed_pin_attempts + 1,
             locked_until = CASE
                 WHEN failed_pin_attempts + 1 >= 5
                 THEN NOW() + INTERVAL '15 minutes'
                 ELSE locked_until
             END
         WHERE id = $1`,
        [report.id]
    );

    return res.status(401).json({
        success: false,
        message: "Invalid case code or PIN"
    });
}
        await pool.query(
    `UPDATE reports
     SET failed_pin_attempts = 0,
         locked_until = NULL
     WHERE id = $1`,
    [report.id]
);
        const token = jwt.sign(
            {
                report_id: report.id,
                role: "survivor"
            },
            process.env.JWT_SECRET,
            {
                expiresIn: process.env.JWT_EXPIRES_IN || "15m"
            }
        );

        return res.status(200).json({
            success: true,
            message: "Login successful",
            data: {
                token,
                expires_in: process.env.JWT_EXPIRES_IN || "15m"
            }
        });

    } catch (error) {
        console.error("Survivor login error:", error.message);

        return res.status(500).json({
            success: false,
            message: "Unable to log in"
        });
    }
};

module.exports = { survivorLogin };
