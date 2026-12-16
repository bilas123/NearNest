const mongoose = require("mongoose");

const productSchema = new mongoose.Schema({
  seller: {
    type: mongoose.Schema.Types.ObjectId,
    ref: "User",
    required: true,
  },
  title: {
    type: String,
    required: true,
    trim: true,
  },
  description: {
    type: String,
    required: true,
  },
  price: {
    type: Number,
    required: true,
    default: 0,
  },
  listingType: {
    type: String,
    enum: ["sell", "rent", "donate"],
    required: true,
  },
  category: {
    type: String,
    required: true,
  },
  condition: {
    type: String,
    enum: ["Like New", "Good", "Fair"],
    default: "Good",
  },
  location: {
    type: String,
    default: "",
  },
  coordinates: {
    type: [Number], // [longitude, latitude]
    default: undefined,
  },
  image: {
    type: String,
    default: "",
  },
  images: {
    type: [String],
    default: [],
  },
  sellerRating: {
    type: Number,
  },
  sellerTrades: {
    type: Number,
  },
  reliabilityScore: {
    type: String,
  },
  status: {
    type: String,
    enum: ["available", "reserved", "completed", "removed"],
    default: "available",
  },
}, { timestamps: true });

// Ensure image and images stay synchronized
productSchema.pre("save", function () {
  if (Array.isArray(this.images) && this.images.length > 0) {
    if (!this.image) this.image = this.images[0];
  } else if (this.image) {
    this.images = [this.image];
  }
});

// Geospatial index on [longitude, latitude] coordinates for nearby queries
productSchema.index({ coordinates: "2dsphere" });

module.exports = mongoose.model("Product", productSchema);
