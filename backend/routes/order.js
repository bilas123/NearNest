const express = require("express");
const mongoose = require("mongoose");
const Order = require("../models/order");
const Product = require("../models/product");
const auth = require("../middleware/auth");

const router = express.Router();

const generatePickupCode = () => Math.floor(1000 + Math.random() * 9000).toString();

// Allowed state transitions and authorized roles for each step
// Legacy "confirmed" behaves identically to "accepted" for backward compatibility
const TRANSITIONS = {
  pending: {
    accepted: ["seller"],
    cancelled: ["seller", "buyer"],
  },
  accepted: {
    handed_over: ["seller"],
    cancelled: ["seller", "buyer"],
  },
  confirmed: {
    handed_over: ["seller"],
    cancelled: ["seller", "buyer"],
  },
  handed_over: {
    delivered: ["seller"],
  },
  delivered: {
    completed: ["buyer"],
  },
};

const VALID_TARGET_STATUSES = ["accepted", "handed_over", "delivered", "completed", "cancelled"];

// POST /api/orders — buyer places an order request
router.post("/", auth, async (req, res) => {
  try {
    const { productId, rentalDays } = req.body;

    if (!productId || !mongoose.Types.ObjectId.isValid(productId)) {
      return res.status(400).json({
        message: "Invalid product ID. This item does not exist in the database (or is a preview demo item).",
      });
    }

    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ message: "Product not found" });
    if (product.status !== "available") return res.status(400).json({ message: "Product is no longer available" });
    if (product.seller.toString() === req.user._id.toString()) {
      return res.status(400).json({ message: "You can't order your own product" });
    }

    let totalPrice = product.price;
    if (product.listingType === "donate") totalPrice = 0;
    if (product.listingType === "rent") totalPrice = product.price * (rentalDays || 1);

    const orderType = product.listingType === "sell" ? "buy" : product.listingType;

    const order = await Order.create({
      buyer: req.user._id,
      seller: product.seller,
      product: product._id,
      orderType,
      rentalDays: product.listingType === "rent" ? (rentalDays || 1) : 0,
      totalPrice,
      pickupCode: generatePickupCode(),
    });

    res.status(201).json(order);
  } catch (err) {
    console.error("Create order error:", err.message);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/orders/my-orders — buyer's orders (backfills missing pickupCode on legacy orders)
router.get("/my-orders", auth, async (req, res) => {
  try {
    const orders = await Order.find({ buyer: req.user._id })
      .populate("product", "title image price listingType location")
      .populate("seller", "name email phone address")
      .sort({ createdAt: -1 });

    // Ensure any legacy active order missing pickupCode gets one persisted for the buyer
    for (const order of orders) {
      if (!order.pickupCode && order.status !== "completed" && order.status !== "cancelled") {
        const newCode = generatePickupCode();
        const saved = await Order.findOneAndUpdate(
          { _id: order._id, $or: [{ pickupCode: { $exists: false } }, { pickupCode: null }, { pickupCode: "" }] },
          { pickupCode: newCode },
          { returnDocument: "after" }
        );
        order.pickupCode = saved ? saved.pickupCode : (await Order.findById(order._id))?.pickupCode;
      }
    }

    res.json(orders);
  } catch (err) {
    console.error("Get my orders error:", err.message);
    res.status(500).json({ message: "Server error" });
  }
});

// GET /api/orders/seller-requests — seller's incoming requests (never exposes pickupCode)
router.get("/seller-requests", auth, async (req, res) => {
  try {
    const orders = await Order.find({ seller: req.user._id })
      .select("-pickupCode")
      .populate("product", "title image price listingType location")
      .populate("buyer", "name email phone address")
      .sort({ createdAt: -1 });
    res.json(orders);
  } catch (err) {
    console.error("Get seller requests error:", err.message);
    res.status(500).json({ message: "Server error" });
  }
});

// PUT /api/orders/:id/status — role-checked & atomic lifecycle transitions
router.put("/:id/status", auth, async (req, res) => {
  try {
    const { status, pickupCode } = req.body;
    if (!VALID_TARGET_STATUSES.includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }

    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid order ID" });
    }

    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ message: "Order not found" });

    const isSeller = order.seller.toString() === req.user._id.toString();
    const isBuyer = order.buyer.toString() === req.user._id.toString();
    if (!isSeller && !isBuyer) {
      return res.status(403).json({ message: "You are not authorized to modify this order" });
    }

    const currentStatus = order.status;
    const allowedRoles = TRANSITIONS[currentStatus]?.[status];
    if (!allowedRoles) {
      return res.status(400).json({ message: `Cannot change order from "${currentStatus}" to "${status}"` });
    }

    const role = isSeller ? "seller" : "buyer";
    if (!allowedRoles.includes(role)) {
      return res.status(403).json({ message: `Only the ${allowedRoles.join(" or ")} can mark this order as ${status}` });
    }

    // 1. Atomic product reservation when accepting a pending request
    if (status === "accepted") {
      const reservedProduct = await Product.findOneAndUpdate(
        { _id: order.product, status: "available" },
        { status: "reserved" },
        { returnDocument: "after" }
      );

      if (!reservedProduct) {
        return res.status(400).json({ message: "Product is no longer available" });
      }

      let updatedOrder = null;
      try {
        updatedOrder = await Order.findOneAndUpdate(
          { _id: order._id, status: "pending" },
          { status: "accepted" },
          { returnDocument: "after" }
        );
      } catch (err) {
        // Safely roll back product reservation if order update fails
        await Product.findOneAndUpdate({ _id: order.product, status: "reserved" }, { status: "available" });
        throw err;
      }

      if (!updatedOrder) {
        await Product.findOneAndUpdate({ _id: order.product, status: "reserved" }, { status: "available" });
        return res.status(400).json({ message: "Order status has already changed" });
      }

      const responseObj = updatedOrder.toObject();
      if (isSeller) delete responseObj.pickupCode;
      return res.json(responseObj);
    }

    // 2. Handover verification: pickupCode is mandatory to transition handed_over -> delivered
    if (status === "delivered") {
      if (!order.pickupCode) {
        const generated = generatePickupCode();
        await Order.findOneAndUpdate(
          { _id: order._id, $or: [{ pickupCode: { $exists: false } }, { pickupCode: null }, { pickupCode: "" }] },
          { pickupCode: generated }
        );
        return res.status(400).json({
          message: "A 4-digit pickup code has been generated for the buyer. Ask the buyer for the code shown on their order screen.",
        });
      }

      if (!pickupCode || pickupCode.toString().trim() !== order.pickupCode) {
        return res.status(400).json({
          message: "Invalid pickup code. Ask the buyer for the 4-digit code shown on their screen.",
        });
      }
    }

    // 3. Conditional status update prevents concurrent/stale transitions
    const updatedOrder = await Order.findOneAndUpdate(
      { _id: order._id, status: currentStatus },
      { status },
      { returnDocument: "after" }
    );

    if (!updatedOrder) {
      return res.status(400).json({ message: "Order status has already changed" });
    }

    // 4. Sync Product status cleanly
    if (status === "completed") {
      await Product.findByIdAndUpdate(order.product, { status: "completed" });
    } else if (status === "cancelled" && ["accepted", "confirmed"].includes(currentStatus)) {
      await Product.findOneAndUpdate({ _id: order.product, status: "reserved" }, { status: "available" });
    }

    const responseObj = updatedOrder.toObject();
    if (isSeller) delete responseObj.pickupCode;
    res.json(responseObj);
  } catch (err) {
    console.error("Update order status error:", err.message);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
