const mongoose = require("mongoose");
const Review = require("../models/review");

// Fetch live averageRating and reviewCount for multiple seller IDs in one aggregation query
async function getSellerReviewStatsMap(sellerIds) {
  const uniqueIds = [];
  const seen = new Set();

  for (const id of sellerIds) {
    if (!id) continue;
    const str = id.toString();
    if (!seen.has(str) && mongoose.Types.ObjectId.isValid(str)) {
      seen.add(str);
      uniqueIds.push(new mongoose.Types.ObjectId(str));
    }
  }

  if (uniqueIds.length === 0) return {};

  const rows = await Review.aggregate([
    { $match: { seller: { $in: uniqueIds } } },
    {
      $group: {
        _id: "$seller",
        averageRating: { $avg: "$rating" },
        reviewCount: { $sum: 1 },
      },
    },
  ]);

  const statsMap = {};
  for (const row of rows) {
    statsMap[row._id.toString()] = {
      sellerRating: Number(row.averageRating.toFixed(1)),
      reviewCount: row.reviewCount,
    };
  }

  return statsMap;
}

// Fetch live sellerRating and reviewCount for a single seller ID
async function getSellerReviewStats(sellerId) {
  const statsMap = await getSellerReviewStatsMap([sellerId]);
  const key = sellerId ? sellerId.toString() : "";
  return statsMap[key] || { sellerRating: 0, reviewCount: 0 };
}

module.exports = { getSellerReviewStatsMap, getSellerReviewStats };
