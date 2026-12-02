require("dotenv").config();

const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const Lock = require("./models/Lock");

(async () => {

  const code = process.argv[2];

  if (!/^\d{6,12}$/.test(code || "")) {
    console.log("Aise chalayein: node resetPin.js 123456  (6 se 12 digits)");
    process.exit(1);
  }

  await mongoose.connect(
    process.env.MONGO_URI || "mongodb://127.0.0.1:27017/hafiz_book_depo"
  );

  const codeHash = await bcrypt.hash(code, 12);

  await Lock.findOneAndUpdate({}, { codeHash }, { upsert: true });

  console.log("PIN reset ho gaya. Naya PIN:", code);

  process.exit(0);
})();