const mongoose = require("mongoose");

const schema = new mongoose.Schema({
    codeHash: {
        type: String,
        required: true
    }
}, {
    timestamps: true
});

module.exports = mongoose.model("Lock", schema);