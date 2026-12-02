require("dotenv").config();

const express = require("express");
const mongoose = require("mongoose");
const path = require("path");
const bcrypt = require("bcryptjs");

const Lock = require("./models/Lock");

const app = express();

// Vercel proxy ke peeche rate-limit ko asli IP chahiye
app.set("trust proxy", 1);
app.use(express.json());

/* ---------- Cached DB connection (serverless ke liye) ---------- */

const cache = global._hafizMongo || (global._hafizMongo = { promise: null });

async function connectDB() {
  if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    throw new Error("JWT_SECRET kam az kam 32 characters ka hona chahiye");
  }

  if (!process.env.MONGO_URI && process.env.VERCEL) {
    throw new Error("MONGO_URI Vercel Environment Variables mein set karein");
  }

  if (!cache.promise) {
    cache.promise = (async () => {
      await mongoose.connect(
        process.env.MONGO_URI || "mongodb://127.0.0.1:27017/hafiz_book_depo",
        { bufferCommands: false },
      );

      // First-time secure PIN setup
      const lock = await Lock.findOne();

      if (!lock) {
        const initialCode = process.env.INITIAL_LOCK_CODE;

        if (!/^\d{6,12}$/.test(initialCode || "")) {
          throw new Error("INITIAL_LOCK_CODE 6 se 12 digits ka set karein");
        }

        await Lock.create({ codeHash: await bcrypt.hash(initialCode, 12) });
        console.log("Initial Lock PIN successfully set.");
      }
    })().catch((error) => {
      cache.promise = null; // agli request dobara koshish kare
      throw error;
    });
  }

  return cache.promise;
}

app.use(async (req, res, next) => {
  try {
    await connectDB();
    next();
  } catch (error) {
    console.error("DB connect nahi hua:", error.message);
    next(error);
  }
});

/* ---------- Routes ---------- */

app.use("/api/auth", require("./routes/auth"));
app.use("/api", require("./middleware/auth"), require("./routes/api"));
app.use(express.static(path.join(__dirname, "public")));

/* ---------- Error handling ---------- */

app.use((err, req, res, next) => {
  let status = err.status || 500;
  let msg = err.message || "Server error";

  if (err.name === "ValidationError") {
    status = 400;
    msg = Object.values(err.errors)
      .map((e) => e.message)
      .join(", ");
  }

  if (err.name === "CastError") {
    status = 400;
    msg = "Invalid ID";
  }

  if (err.code === 11000) {
    status = 409;
    msg = "Yeh record pehle se mojood hai";
  }

  res.status(status).json({ error: msg });
});

/* ---------- Export (Vercel) + local run ---------- */

module.exports = app;

if (require.main === module) {
  const PORT = process.env.PORT || 3000;

  app.listen(PORT, () => {
    console.log(`Hafiz Book Depo chal raha hai: http://localhost:${PORT}`);
  });
}