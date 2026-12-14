const express = require("express");
const mongoose = require("mongoose");
const Product = require("../models/product");
const auth = require("../middleware/auth");
const { getSellerReviewStatsMap, getSellerReviewStats } = require("../utils/reviewStats");

const router = express.Router();

// Attach live review-based rating & review count to a product response
function formatProductWithStats(productDoc, statsMap) {
  const obj = productDoc.toObject();
  const sellerId = (obj.seller?._id || obj.seller || "").toString();
  const stats = statsMap[sellerId] || { sellerRating: 0, reviewCount: 0 };
  delete obj.reliabilityScore;
  return {
    ...obj,
    sellerRating: stats.sellerRating,
    reviewCount: stats.reviewCount,
  };
}

// GET /api/products — get all products (public, no login needed)
router.get("/", async (req, res) => {
  try {
    const { category, listingType, search } = req.query;
    const filter = { status: "available" };

    if (category) filter.category = category;
    if (listingType) filter.listingType = listingType;
    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
        { category: { $regex: search, $options: "i" } },
      ];
    }

    const products = await Product.find(filter)
      .populate("seller", "name email")
      .sort({ createdAt: -1 });

    // Single aggregation query to fetch review stats for all sellers in this list
    const sellerIds = products.map((p) => p.seller?._id || p.seller);
    const statsMap = await getSellerReviewStatsMap(sellerIds);
    const productsWithStats = products.map((p) => formatProductWithStats(p, statsMap));

    res.json(productsWithStats);
  } catch (error) {
    console.error("Get products error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/products/:id — get single product (public)
router.get("/:id", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: "Product not found" });
    }

    const product = await Product.findById(req.params.id)
      .populate("seller", "name email");

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    const sellerId = product.seller?._id || product.seller;
    const statsMap = await getSellerReviewStatsMap([sellerId]);
    res.json(formatProductWithStats(product, statsMap));
  } catch (error) {
    console.error("Get product error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/products — create product (login required)
router.post("/", auth, async (req, res) => {
  try {
    const { title, description, price, listingType, category, condition, location, coordinates, image, images } = req.body;

    if (!title || !description || !listingType || !category) {
      return res.status(400).json({ message: "Title, description, listing type, and category are required" });
    }

    // Process up to 5 images
    const rawImages = Array.isArray(images) && images.length > 0
      ? images
      : (image ? [image] : []);
    const productImages = rawImages.slice(0, 5);

    const product = await Product.create({
      seller: req.user._id,
      title,
      description,
      price: listingType === "donate" ? 0 : price,
      listingType,
      category,
      condition,
      location,
      coordinates: Array.isArray(coordinates) && coordinates.length === 2 ? coordinates : undefined,
      image: productImages[0] || "",
      images: productImages,
    });

    const stats = await getSellerReviewStats(req.user._id);
    const productObj = product.toObject();
    delete productObj.reliabilityScore;

    res.status(201).json({
      ...productObj,
      sellerRating: stats.sellerRating,
      reviewCount: stats.reviewCount,
    });
  } catch (error) {
    console.error("Create product error:", error);
    res.status(500).json({ message: error.message || "Failed to create product" });
  }
});

// PUT /api/products/:id — update product (only owner)
router.put("/:id", auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: "Product not found" });
    }

    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    if (product.seller.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "You can only edit your own listings" });
    }

    const updates = req.body;
    Object.assign(product, updates);
    await product.save();

    res.json(product);
  } catch (error) {
    console.error("Update product error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE /api/products/:id — delete product (only owner)
router.delete("/:id", auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(404).json({ message: "Product not found" });
    }

    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    if (product.seller.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "You can only delete your own listings" });
    }

    await product.deleteOne();
    res.json({ message: "Product deleted" });
  } catch (error) {
    console.error("Delete product error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
