const express = require("express");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const User = require("../models/user");
const Order = require("../models/order");
const sendEmail = require("../utils/sendemail");
const auth = require("../middleware/auth");
const { getSellerReviewStats } = require("../utils/reviewStats");

const router = express.Router();

// Helper — generate a random 6-digit OTP
function generateOTP() {
  return Math.floor(100000 + Math.random() * 900000).toString();
}

// Helper — send OTP email with consistent NearNest formatting
async function sendOtpEmail(email, name, otp, label = "Your verification code is") {
  await sendEmail(
    email,
    "NearNest — Verify your email",
    `Hi ${name},\n\n${label}: ${otp}\n\nThis code expires in 10 minutes.\n\n— NearNest`
  );
}

// POST /api/auth/register
router.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ message: "All fields are required" });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      if (existingUser.isVerified) {
        return res.status(400).json({ message: "Email already registered" });
      }
      // If unverified, remove previous unverified entry so a fresh OTP is generated
      await existingUser.deleteOne();
    }

    // Hash the password
    const hashedPassword = await bcrypt.hash(password, 10);

    // Generate OTP (valid for 10 minutes)
    const otp = generateOTP();
    const otpExpires = new Date(Date.now() + 10 * 60 * 1000);

    // Save user (unverified)
    const user = await User.create({
      name,
      email,
      password: hashedPassword,
      otp,
      otpExpires,
    });

    // Send OTP email
    await sendOtpEmail(email, name, otp);

    res.status(200).json({ message: "OTP sent to your email", email });
  } catch (error) {
    console.error("Registration error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/auth/verify-otp
router.post("/verify-otp", async (req, res) => {
  try {
    const { email, otp } = req.body;

    if (!email || !otp) {
      return res.status(400).json({ message: "Email and OTP are required" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "User not found" });
    }

    if (user.isVerified) {
      return res.status(400).json({ message: "Account already verified" });
    }

    if (user.otp !== otp || user.otpExpires < Date.now()) {
      return res.status(400).json({ message: "Invalid or expired OTP" });
    }

    // Mark verified and clear OTP
    user.isVerified = true;
    user.otp = null;
    user.otpExpires = null;
    await user.save();

    // Generate JWT and log them in
    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
      expiresIn: "7d",
    });

    res.status(200).json({
      message: "Email verified successfully",
      token,
      user: { id: user._id, name: user.name, email: user.email, sellerRating: 0, reviewCount: 0 },
    });
  } catch (error) {
    console.error("OTP verification error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/auth/resend-otp
router.post("/resend-otp", async (req, res) => {
  try {
    const { email } = req.body;

    if (!email) {
      return res.status(400).json({ message: "Email is required" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(404).json({ message: "User not found" });
    }

    if (user.isVerified) {
      return res.status(400).json({ message: "Account already verified. Please log in." });
    }

    // Generate fresh OTP
    const otp = generateOTP();
    user.otp = otp;
    user.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
    await user.save();

    // Send email
    await sendOtpEmail(email, user.name, otp, "Your new verification code is");

    res.status(200).json({ message: "Fresh OTP sent to your email" });
  } catch (error) {
    console.error("Resend OTP error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/auth/login
router.post("/login", async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ message: "Email and password are required" });
    }

    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ message: "Invalid Email" });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Invalid Password" });
    }

    if (user.isBlocked) {
      return res.status(403).json({ message: "Account has been blocked by an administrator" });
    }

    // If account not verified yet, send fresh OTP to email and prompt them to enter it
    if (!user.isVerified) {
      const otp = generateOTP();
      user.otp = otp;
      user.otpExpires = new Date(Date.now() + 10 * 60 * 1000);
      await user.save();

      await sendOtpEmail(user.email, user.name, otp);

      return res.status(403).json({
        message: "Account not verified. A fresh OTP has been sent to your email.",
      });
    }

    const token = jwt.sign({ id: user._id }, process.env.JWT_SECRET, {
      expiresIn: "7d",
    });

    const stats = await getSellerReviewStats(user._id);

    res.status(200).json({
      message: "Login successful",
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        sellerRating: stats.sellerRating,
        reviewCount: stats.reviewCount,
      },
    });
  } catch (error) {
    console.error("Login error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/auth/me — get current logged-in user with live review stats (protected)
router.get("/me", auth, async (req, res) => {
  try {
    const sellerTrades = await Order.countDocuments({ seller: req.user._id, status: "completed" });
    const stats = await getSellerReviewStats(req.user._id);

    res.json({
      user: {
        ...req.user.toObject(),
        sellerTrades,
        sellerRating: stats.sellerRating,
        reviewCount: stats.reviewCount,
      },
    });
  } catch {
    res.json({ user: req.user });
  }
});

module.exports = router;
