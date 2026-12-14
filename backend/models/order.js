const mongoose = require("mongoose");

const generatePickupCode = () => Math.floor(1000 + Math.random() * 9000).toString();

const orderSchema = new mongoose.Schema({
  buyer: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  seller: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  product: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
  orderType: { type: String, enum: ["buy", "sell", "rent", "donate"], required: true },
  rentalDays: { type: Number, default: 0 },
  totalPrice: { type: Number, default: 0 },
  status: {
    type: String,
    enum: ["pending", "accepted", "confirmed", "handed_over", "delivered", "completed", "cancelled"],
    default: "pending",
  },
  pickupCode: {
    type: String,
    required: true,
  },
}, { timestamps: true });

// Ensure every new order always has a 4-digit pickupCode without mutating legacy reads in memory
orderSchema.pre("validate", function () {
  if (this.isNew && !this.pickupCode) {
    this.pickupCode = generatePickupCode();
  }
});

module.exports = mongoose.model("Order", orderSchema);
