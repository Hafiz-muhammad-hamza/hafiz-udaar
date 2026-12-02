const router = require("express").Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const rateLimit = require("express-rate-limit");

const Lock = require("../models/Lock");
const auth = require("../middleware/auth");

const unlockLimit = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
        error: "Bohat zyada attempts. Kuch dair baad dobara try karein."
    }
});

// UNLOCK SOFTWARE
router.post("/unlock", unlockLimit, async (req, res, next) => {
    try {
        const code = String(req.body.code || "");

        if (!/^\d{6,12}$/.test(code)) {
            return res.status(400).json({
                error: "6 se 12 digits ka PIN likhein"
            });
        }

        const lock = await Lock.findOne();

        if (!lock || !(await bcrypt.compare(code, lock.codeHash))) {
            return res.status(401).json({
                error: "PIN ghalat hai"
            });
        }

        const token = jwt.sign(
            { role: "admin" },
            process.env.JWT_SECRET,
            { expiresIn: "8h" }
        );

        res.json({
            success: true,
            token
        });

    } catch (error) {
        next(error);
    }
});

// VERIFY SESSION
router.get("/verify", auth, (req, res) => {
    res.json({
        success: true,
        authenticated: true
    });
});

// CHANGE PIN
router.put("/change-code", auth, async (req, res, next) => {
    try {
        const currentCode = String(req.body.currentCode || "");
        const newCode = String(req.body.newCode || "");

        if (!/^\d{6,12}$/.test(newCode)) {
            return res.status(400).json({
                error: "Naya PIN 6 se 12 digits ka hona chahiye"
            });
        }

        if (currentCode === newCode) {
            return res.status(400).json({
                error: "Naya PIN purane PIN se different hona chahiye"
            });
        }

        const lock = await Lock.findOne();

        if (!lock || !(await bcrypt.compare(currentCode, lock.codeHash))) {
            return res.status(403).json({
                error: "Purana PIN ghalat hai"
            });
        }

        lock.codeHash = await bcrypt.hash(newCode, 12);

        await lock.save();

        res.json({
            success: true,
            message: "PIN successfully change ho gaya"
        });

    } catch (error) {
        next(error);
    }
});

module.exports = router;