const mongoose = require('mongoose');
const { Schema } = mongoose;

const StockSchema = new Schema({
  stock: { type: String, required: true, unique: true },
  likes: [{ type: String }] // Array of hashed IPs
});

module.exports = mongoose.model('Stock', StockSchema);
