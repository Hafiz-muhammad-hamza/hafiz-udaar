const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  name: { type: String, required: [true, 'Customer name zaroori hai'], trim: true, maxlength: 80 },
  nameKey: { type: String, unique: true, index: true },
  phone: { type: String, trim: true, default: '' }
}, { timestamps: true });
schema.pre('validate', function (next) { if (this.name) this.nameKey = this.name.trim().replace(/\s+/g, ' ').toLowerCase(); next(); });
module.exports = mongoose.model('Customer', schema);