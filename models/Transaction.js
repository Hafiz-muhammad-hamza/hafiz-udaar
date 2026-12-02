const mongoose = require('mongoose');
const schema = new mongoose.Schema({
  customer: { type: mongoose.Schema.Types.ObjectId, ref: 'Customer', required: true, index: true },
  type: { type: String, enum: ['Udhaar', 'Payment'], required: true },
  item: { type: String, trim: true, default: '' },
  amount: { type: Number, required: true, min: [1, 'Amount 1 se zyada hona chahiye'], validate: { validator: Number.isInteger, message: 'Amount poora number hona chahiye' } },
  date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
  time: { type: String, required: true },
  day: { type: String, required: true },
  notes: { type: String, trim: true, default: '' }
}, { timestamps: true });
module.exports = mongoose.model('Transaction', schema);
