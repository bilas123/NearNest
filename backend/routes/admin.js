const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/user");
const Product = require("../models/product");
const Order = require("../models/order");
const NeedRequest = require("../models/needRequest");
const Review = require("../models/review");
const auth = require("../middleware/auth");
const adminAuth = require("../middleware/adminAuth");

const router = express.Router();

// POST /api/admin/login — separate admin login (no public registration)
router.post("/login", async (req, res) => {
  try {
    const email = typeof req.body.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body.password === "string" ? req.body.password : "";

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await User.findOne({ email });
    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: "Invalid email or password" });
    }

    if (user.role !== "admin") {
      return res.status(403).json({ message: "Admin access denied" });
    }

    if (user.isBlocked) {
      return res.status(403).json({ message: "Admin account is blocked" });
    }

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, { expiresIn: "7d" });

    res.json({
      message: "Admin login successful",
      token,
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
    });
  } catch (error) {
    console.error("Admin login error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// Protect all routes below with DB-backed JWT auth + role check
router.use(auth, adminAuth);

// GET /api/admin/me — current verified admin profile
router.get("/me", (req, res) => {
  res.json({ user: req.user });
});

// GET /api/admin/stats — platform overview & recent orders (protected)
router.get("/stats", async (req, res) => {
  try {
    const [users, products, orders, needs] = await Promise.all([
      User.countDocuments(),
      Product.countDocuments({ status: { $ne: "removed" } }),
      Order.countDocuments(),
      NeedRequest.countDocuments(),
    ]);

    const recentOrders = await Order.find()
      .select("-pickupCode")
      .populate("product", "title price")
      .populate("buyer", "name email")
      .populate("seller", "name email")
      .sort({ createdAt: -1 })
      .limit(5);

    res.json({
      counts: { users, products, orders, needs },
      recentOrders,
    });
  } catch (error) {
    console.error("Admin stats error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/admin/users — list users without sensitive fields
router.get("/users", async (req, res) => {
  try {
    const users = await User.find()
      .select("name email role isVerified isBlocked createdAt")
      .sort({ createdAt: -1 });
    res.json(users);
  } catch (error) {
    console.error("Admin users error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/admin/users/:id/block — block or unblock a student account
router.put("/users/:id/block", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid user ID" });
    }

    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ message: "You cannot block your own admin account" });
    }

    const target = await User.findById(req.params.id).select("name email role isVerified isBlocked createdAt");
    if (!target) {
      return res.status(404).json({ message: "User not found" });
    }

    if (target.role === "admin") {
      return res.status(400).json({ message: "Cannot block an admin account" });
    }

    target.isBlocked = typeof req.body.isBlocked === "boolean" ? req.body.isBlocked : !target.isBlocked;
    await target.save();

    res.json(target);
  } catch (error) {
    console.error("Admin block user error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/admin/products — list all products for moderation
router.get("/products", async (req, res) => {
  try {
    const products = await Product.find()
      .populate("seller", "name email")
      .sort({ createdAt: -1 });
    res.json(products);
  } catch (error) {
    console.error("Admin products error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE /api/admin/products/:id — delete or archive product while preserving order/review history
router.delete("/products/:id", async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid product ID" });
    }

    const product = await Product.findById(req.params.id);
    if (!product) {
      return res.status(404).json({ message: "Product not found" });
    }

    const [hasOrders, hasReviews] = await Promise.all([
      Order.exists({ product: product._id }),
      Review.exists({ product: product._id }),
    ]);

    // Preserve historical orders/reviews by soft-removing referenced products
    if (hasOrders || hasReviews) {
      product.status = "removed";
      await product.save();
      return res.json({
        message: "Product removed from marketplace (historical order/review records preserved)",
        archived: true,
        product,
      });
    }

    await product.deleteOne();
    res.json({ message: "Product permanently deleted", deleted: true });
  } catch (error) {
    console.error("Admin delete product error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/admin/orders — list all transactions (never exposes pickupCode)
router.get("/orders", async (req, res) => {
  try {
    const orders = await Order.find()
      .select("-pickupCode")
      .populate("product", "title price status")
      .populate("buyer", "name email")
      .populate("seller", "name email")
      .sort({ createdAt: -1 });
    res.json(orders);
  } catch (error) {
    console.error("Admin orders error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
