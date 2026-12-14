const express = require("express");
const mongoose = require("mongoose");
const jwt = require("jsonwebtoken");
const NeedRequest = require("../models/needRequest");
const auth = require("../middleware/auth");

const router = express.Router();

// Read current user ID if a valid JWT is provided, without blocking public reads
function getOptionalUserId(req) {
  try {
    const token = req.headers.authorization?.split(" ")[1];
    if (!token) return null;
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    return decoded?.id ? decoded.id.toString() : null;
  } catch {
    return null;
  }
}

// GET /api/needs — get all open community requests (offers list visible only to owner)
router.get("/", async (req, res) => {
  try {
    const { category, search } = req.query;
    const filter = { status: "open" };

    if (category && category !== "All") {
      filter.category = category;
    }

    if (search) {
      filter.$or = [
        { title: { $regex: search, $options: "i" } },
        { description: { $regex: search, $options: "i" } },
        { category: { $regex: search, $options: "i" } },
      ];
    }

    const currentUserId = getOptionalUserId(req);

    const needs = await NeedRequest.find(filter)
      .populate("requester", "name")
      .populate("offers.seller", "name")
      .sort({ createdAt: -1 });

    const formatted = needs.map((needDoc) => {
      const need = needDoc.toObject();
      const requesterId = (need.requester?._id || need.requester || "").toString();
      const isOwner = Boolean(currentUserId && requesterId === currentUserId);
      const allOffers = Array.isArray(need.offers) ? need.offers : [];
      const hasOffered = Boolean(
        currentUserId &&
          allOffers.some((o) => (o.seller?._id || o.seller || "").toString() === currentUserId)
      );

      return {
        ...need,
        offerCount: allOffers.length,
        hasOffered,
        offers: isOwner ? allOffers : [],
      };
    });

    res.json(formatted);
  } catch (error) {
    console.error("Get needs error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/needs — post a new request (login required)
router.post("/", auth, async (req, res) => {
  try {
    const { title, description, category, budget, location, coordinates } = req.body;

    if (!title || !description || !category || !budget) {
      return res.status(400).json({
        message: "Title, description, category, and budget are required",
      });
    }

    const need = await NeedRequest.create({
      requester: req.user._id,
      title: title.trim(),
      description: description.trim(),
      category: category.trim(),
      budget: budget.trim(),
      location: location || "Campus / Nearby",
      coordinates: Array.isArray(coordinates) && coordinates.length === 2 ? coordinates : undefined,
    });

    await need.populate("requester", "name");

    res.status(201).json({
      ...need.toObject(),
      offerCount: 0,
      hasOffered: false,
      offers: [],
    });
  } catch (error) {
    console.error("Create need error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// POST /api/needs/:id/offer — authenticated helper offers to fulfill a need request
router.post("/:id/offer", auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid request ID" });
    }

    // Atomic check-and-push: ensures request is open, user isn't owner, and hasn't already offered
    const updatedNeed = await NeedRequest.findOneAndUpdate(
      {
        _id: req.params.id,
        status: "open",
        requester: { $ne: req.user._id },
        "offers.seller": { $ne: req.user._id },
      },
      {
        $push: { offers: { seller: req.user._id } },
      },
      { returnDocument: "after" }
    );

    if (!updatedNeed) {
      const existing = await NeedRequest.findById(req.params.id);
      if (!existing) {
        return res.status(404).json({ message: "Request not found" });
      }
      if (existing.requester.toString() === req.user._id.toString()) {
        return res.status(400).json({ message: "You cannot respond to your own request" });
      }
      if (existing.status !== "open") {
        return res.status(400).json({ message: "This request is no longer open" });
      }
      return res.status(400).json({ message: "You have already offered help for this request" });
    }

    res.status(201).json({
      message: "Offer submitted successfully",
      offerCount: updatedNeed.offers.length,
      hasOffered: true,
    });
  } catch (error) {
    console.error("Create need offer error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

// DELETE /api/needs/:id — delete a request (only owner)
router.delete("/:id", auth, async (req, res) => {
  try {
    if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
      return res.status(400).json({ message: "Invalid request ID" });
    }

    const need = await NeedRequest.findById(req.params.id);
    if (!need) {
      return res.status(404).json({ message: "Request not found" });
    }

    if (need.requester.toString() !== req.user._id.toString()) {
      return res.status(403).json({ message: "You can only delete your own requests" });
    }

    await need.deleteOne();
    res.json({ message: "Request deleted successfully" });
  } catch (error) {
    console.error("Delete need error:", error.message);
    res.status(500).json({ message: "Server error" });
  }
});

module.exports = router;
