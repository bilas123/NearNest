const express = require("express");
const mongoose = require("mongoose");
const Product = require("../models/product");
const auth = require("../middleware/auth");
const { getSellerReviewStatsMap, getSellerReviewStats } = require("../utils/reviewStats");

const router = express.Router();

// Validate [longitude, latitude] coordinate pair
function isValidCoords(coords) {
  if (!Array.isArray(coords) || coords.length !== 2) return false;
  const lon = Number(coords[0]);
  const lat = Number(coords[1]);
  return Number.isFinite(lon) && Number.isFinite(lat) && lon >= -180 && lon <= 180 && lat >= -90 && lat <= 90;
}

// Attach live review-based rating, review count, and optional distanceKm
function formatProductWithStats(productDoc, statsMap, distanceKm = null) {
  const obj = typeof productDoc.toObject === "function" ? productDoc.toObject() : { ...productDoc };
  const sellerId = (obj.seller?._id || obj.seller || "").toString();
  const stats = statsMap[sellerId] || { sellerRating: 0, reviewCount: 0 };
  delete obj.reliabilityScore;
  delete obj.distanceMeters;
  return {
    ...obj,
    sellerRating: stats.sellerRating,
    reviewCount: stats.reviewCount,
    ...(distanceKm !== null ? { distanceKm } : {}),
  };
}

// GET /api/products — get products (supports optional geospatial ?lat=&lng=&radius=km)
router.get("/", async (req, res) => {
  try {
    const { category, listingType, search, lat, radius } = req.query;
    const lng = req.query.lng ?? req.query.lon;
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

    const hasLat = lat !== undefined && lat !== "";
    const hasLng = lng !== undefined && lng !== "";

    // Geospatial nearby search when buyer coordinates are provided
    if (hasLat || hasLng) {
      const buyerLat = Number(lat);
      const buyerLng = Number(lng);

      if (
        !hasLat || !hasLng ||
        !Number.isFinite(buyerLat) || !Number.isFinite(buyerLng) ||
        buyerLat < -90 || buyerLat > 90 || buyerLng < -180 || buyerLng > 180
      ) {
        return res.status(400).json({ message: "Valid latitude (-90 to 90) and longitude (-180 to 180) are required" });
      }

      let radiusKm = null;
      if (radius !== undefined && radius !== "") {
        radiusKm = Number(radius);
        if (!Number.isFinite(radiusKm) || radiusKm <= 0) {
          return res.status(400).json({ message: "Search radius must be a positive number in kilometres" });
        }
      }

      // Ensure 2dsphere index is ready before running $geoNear
      await Product.init();

      const geoNearStage = {
        near: { type: "Point", coordinates: [buyerLng, buyerLat] },
        distanceField: "distanceMeters",
        spherical: true,
        query: filter,
        ...(radiusKm ? { maxDistance: radiusKm * 1000 } : {}),
      };

      const geoDocs = await Product.aggregate([{ $geoNear: geoNearStage }]);
      await Product.populate(geoDocs, { path: "seller", select: "name email" });

      // When no radius cutoff is set, append items without coordinates at the end
      let unlocatedDocs = [];
      if (!radiusKm) {
        const locatedIds = geoDocs.map((d) => d._id);
        unlocatedDocs = await Product.find({ ...filter, _id: { $nin: locatedIds } })
          .populate("seller", "name email")
          .sort({ createdAt: -1 });
      }

      const allDocs = [...geoDocs, ...unlocatedDocs];
      const sellerIds = allDocs.map((p) => p.seller?._id || p.seller);
      const statsMap = await getSellerReviewStatsMap(sellerIds);

      const results = [
        ...geoDocs.map((d) => formatProductWithStats(d, statsMap, Number((d.distanceMeters / 1000).toFixed(2)))),
        ...unlocatedDocs.map((d) => formatProductWithStats(d, statsMap, null)),
      ];
      return res.json(results);
    }

    // Standard browse query (newest first)
    const products = await Product.find(filter)
      .populate("seller", "name email")
      .sort({ createdAt: -1 });

    const sellerIds = products.map((p) => p.seller?._id || p.seller);
    const statsMap = await getSellerReviewStatsMap(sellerIds);
    res.json(products.map((p) => formatProductWithStats(p, statsMap)));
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

    if (coordinates !== undefined && coordinates !== null && !isValidCoords(coordinates)) {
      return res.status(400).json({ message: "Invalid coordinates format; expected [longitude, latitude]" });
    }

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
      coordinates: isValidCoords(coordinates) ? [Number(coordinates[0]), Number(coordinates[1])] : undefined,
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

    const updates = { ...req.body };
    if (updates.coordinates !== undefined) {
      if (updates.coordinates === null) {
        updates.coordinates = undefined;
      } else if (!isValidCoords(updates.coordinates)) {
        return res.status(400).json({ message: "Invalid coordinates format; expected [longitude, latitude]" });
      } else {
        updates.coordinates = [Number(updates.coordinates[0]), Number(updates.coordinates[1])];
      }
    }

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
