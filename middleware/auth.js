const jwt = require("jsonwebtoken");

module.exports = function auth(req, res, next) {
    const header = req.headers.authorization;

    if (!header || !header.startsWith("Bearer ")) {
        return res.status(401).json({
            error: "Software unlock karein"
        });
    }

    const token = header.split(" ")[1];

    try {
        req.admin = jwt.verify(
            token,
            process.env.JWT_SECRET
        );

        next();
    } catch (error) {
        return res.status(401).json({
            error: "Session expire ho gaya. Dobara unlock karein"
        });
    }
};