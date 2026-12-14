import React, { useState, useEffect } from "react";
import { Package, Check, Star, Truck } from "lucide-react";
import { ReviewModal } from "./ReviewModal";
import { apiFetch } from "../utils/api";

const STATUS_META = {
  pending: { label: "Requested", cls: "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300" },
  accepted: { label: "Accepted", cls: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300" },
  confirmed: { label: "Accepted", cls: "bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300" },
  handed_over: { label: "Handed Over / Shipped", cls: "bg-indigo-100 text-indigo-800 dark:bg-indigo-900/40 dark:text-indigo-300" },
  delivered: { label: "Delivered", cls: "bg-teal-100 text-teal-800 dark:bg-teal-900/40 dark:text-teal-300" },
  completed: { label: "Completed", cls: "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300" },
  cancelled: { label: "Cancelled", cls: "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400" },
};

const cardStyle = "p-3.5 bg-gray-50 dark:bg-gray-700/50 rounded-2xl border border-gray-200/80 dark:border-gray-600";
const sectionLabel = "font-bold text-gray-700 dark:text-gray-300 uppercase tracking-wider text-[11px]";
const isAcceptedState = (status) => status === "accepted" || status === "confirmed";

const formatDate = (dateStr) =>
  dateStr ? new Date(dateStr).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "";

export function OrdersTab({ myOrders, sellerRequests, loading, onUpdateOrder, onReviewSubmitted }) {
  const [selectedOrderForReview, setSelectedOrderForReview] = useState(null);
  const [reviewedMap, setReviewedMap] = useState({});
  const [pickupInput, setPickupInput] = useState({});

  useEffect(() => {
    if (!localStorage.getItem("token")) return;
    apiFetch("/api/reviews/my-reviews")
      .then((data) => {
        if (!Array.isArray(data)) return;
        const map = {};
        data.forEach((rev) => { if (rev.order) map[rev.order] = rev.rating; });
        setReviewedMap(map);
      })
      .catch(() => {});
  }, []);

  const handleAction = async (orderId, status, code = "") => {
    try {
      await apiFetch(`/api/orders/${orderId}/status`, {
        method: "PUT",
        body: { status, pickupCode: code },
      });
      onUpdateOrder(orderId, status);
    } catch (err) {
      alert(err.message || "Failed to update order");
    }
  };

  const handleReviewSuccess = (orderId, rating) => {
    setReviewedMap((prev) => ({ ...prev, [orderId]: rating }));
    onReviewSubmitted?.();
  };

  if (loading) return <div className="py-10 text-center text-gray-400 text-xs">Loading orders...</div>;

  return (
    <>
      {/* Incoming requests (as seller) */}
      {sellerRequests.length > 0 && (
        <>
          <span className={sectionLabel}>Incoming Requests</span>
          {sellerRequests.map((req) => {
            const meta = STATUS_META[req.status] || { label: req.status, cls: "bg-gray-100 text-gray-700" };
            return (
              <div key={req._id} className={`${cardStyle} space-y-2`}>
                <div className="flex justify-between items-center gap-2">
                  <p className="font-bold text-gray-900 dark:text-white text-sm">{req.product?.title || "Unknown Product"}</p>
                  <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0 ${meta.cls}`}>{meta.label}</span>
                </div>
                <p className="text-gray-500">
                  <strong className="text-gray-800 dark:text-gray-200">{req.buyer?.name || "Someone"}</strong>
                  {req.orderType === "rent" ? ` wants to rent for ${req.rentalDays} day(s)` : ` wants to ${req.orderType}`}
                </p>

                {req.status === "pending" && (
                  <div className="flex space-x-2">
                    <button onClick={() => handleAction(req._id, "accepted")}
                      className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl cursor-pointer flex items-center justify-center space-x-1 text-xs">
                      <Check className="w-3.5 h-3.5" /><span>Accept Request</span>
                    </button>
                    <button onClick={() => handleAction(req._id, "cancelled")}
                      className="px-4 py-1.5 bg-gray-200 hover:bg-gray-300 dark:bg-gray-600 dark:hover:bg-gray-500 text-gray-700 dark:text-gray-200 font-semibold rounded-xl cursor-pointer text-xs">
                      Decline
                    </button>
                  </div>
                )}

                {isAcceptedState(req.status) && (
                  <div className="space-y-2 pt-1">
                    <div className="p-2 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl text-[11px] text-gray-700 dark:text-gray-200 flex justify-between items-center border border-emerald-200/60 dark:border-emerald-800/40">
                      <span>Buyer: <strong>{req.buyer?.phone || req.buyer?.email}</strong></span>
                      {req.buyer?.phone && (
                        <a href={`https://wa.me/${req.buyer.phone.replace(/[^0-9]/g, "")}`} target="_blank" rel="noreferrer" className="text-emerald-700 dark:text-emerald-400 font-bold hover:underline">
                          WhatsApp ↗
                        </a>
                      )}
                    </div>
                    <div className="flex space-x-2">
                      <button onClick={() => handleAction(req._id, "handed_over")}
                        className="flex-1 py-1.5 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-xl cursor-pointer flex items-center justify-center space-x-1 text-xs">
                        <Truck className="w-3.5 h-3.5" /><span>Mark Handed Over / Shipped</span>
                      </button>
                      <button onClick={() => handleAction(req._id, "cancelled")}
                        className="px-3 py-1.5 bg-gray-200 hover:bg-gray-300 dark:bg-gray-600 text-gray-700 dark:text-gray-200 font-semibold rounded-xl cursor-pointer text-xs">
                        Cancel
                      </button>
                    </div>
                  </div>
                )}

                {req.status === "handed_over" && (
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center space-x-2">
                      <input
                        type="text"
                        maxLength={4}
                        placeholder="4-digit code"
                        value={pickupInput[req._id] || ""}
                        onChange={(e) => setPickupInput({ ...pickupInput, [req._id]: e.target.value })}
                        className="w-28 px-2 py-1.5 text-center text-xs font-mono font-bold border border-gray-300 dark:border-gray-600 rounded-xl bg-white dark:bg-gray-800 text-gray-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                      />
                      <button
                        onClick={() => handleAction(req._id, "delivered", pickupInput[req._id])}
                        className="flex-1 py-1.5 bg-teal-600 hover:bg-teal-700 text-white font-bold rounded-xl cursor-pointer flex items-center justify-center space-x-1 text-xs shadow-xs"
                      >
                        <Check className="w-3.5 h-3.5" /><span>Verify Code & Mark Delivered</span>
                      </button>
                    </div>
                    <p className="text-[10px] text-gray-400">Ask buyer for the 4-digit pickup code shown on their order screen to confirm delivery.</p>
                  </div>
                )}

                {req.status === "delivered" && (
                  <p className="text-[11px] text-teal-700 dark:text-teal-300 bg-teal-50 dark:bg-teal-950/40 px-2.5 py-1.5 rounded-xl border border-teal-200/60 dark:border-teal-800/50">
                    ✓ Delivered — waiting for buyer to confirm receipt.
                  </p>
                )}
              </div>
            );
          })}
        </>
      )}

      {/* My orders (as buyer) */}
      <span className={sectionLabel}>My Orders</span>
      {myOrders.length === 0 ? (
        <div className="py-10 text-center space-y-2">
          <Package className="w-10 h-10 text-gray-300 dark:text-gray-600 mx-auto" />
          <p className="text-gray-400 font-medium text-xs">No orders yet</p>
          <p className="text-gray-400 text-[11px]">Buy or rent something to see it here.</p>
        </div>
      ) : (
        myOrders.map((order) => {
          const meta = STATUS_META[order.status] || { label: order.status, cls: "bg-gray-100 text-gray-700" };
          const showMeetupAndCode = isAcceptedState(order.status) || order.status === "handed_over";
          const canCancel = order.status === "pending" || isAcceptedState(order.status);

          return (
            <div key={order._id} className={`${cardStyle} space-y-2`}>
              <div className="flex justify-between items-start gap-2">
                <div>
                  <p className="font-bold text-gray-900 dark:text-white text-sm">{order.product?.title || "Unknown Product"}</p>
                  <p className="text-gray-500 mt-0.5">from {order.seller?.name || "Unknown"}</p>
                </div>
                <span className={`text-[10px] font-bold px-2 py-1 rounded-full shrink-0 ${meta.cls}`}>{meta.label}</span>
              </div>

              {showMeetupAndCode && (
                <div className="space-y-1.5">
                  <div className="p-2 bg-blue-50 dark:bg-blue-950/40 rounded-xl text-[11px] text-gray-700 dark:text-gray-200 flex justify-between items-center border border-blue-200/60 dark:border-blue-800/40">
                    <span>Meetup: <strong>{order.seller?.phone || order.seller?.email}</strong> ({order.seller?.address || "Campus"})</span>
                    {order.seller?.phone && (
                      <a href={`https://wa.me/${order.seller.phone.replace(/[^0-9]/g, "")}`} target="_blank" rel="noreferrer" className="text-blue-700 dark:text-blue-400 font-bold hover:underline">
                        WhatsApp ↗
                      </a>
                    )}
                  </div>

                  {order.pickupCode && (
                    <div className="p-2 bg-amber-50 dark:bg-amber-950/40 rounded-xl border border-amber-200/60 dark:border-amber-800/40 flex items-center justify-between text-[11px]">
                      <div>
                        <span className="font-semibold text-amber-800 dark:text-amber-300">Pickup Handshake Code:</span>
                        <span className="text-[10px] text-gray-500 block">
                          {order.status === "handed_over" ? "Share this code with seller when item arrives" : "Give this code to seller at delivery"}
                        </span>
                      </div>
                      <span className="font-mono font-extrabold text-sm tracking-widest text-amber-700 dark:text-amber-300 bg-white dark:bg-gray-800 px-2 py-0.5 rounded-lg border border-amber-300 dark:border-amber-700">
                        {order.pickupCode}
                      </span>
                    </div>
                  )}
                </div>
              )}

              {order.status === "delivered" && (
                <div className="p-2.5 bg-teal-50 dark:bg-teal-950/40 rounded-xl border border-teal-200/60 dark:border-teal-800/40 flex items-center justify-between gap-2">
                  <span className="text-[11px] text-teal-800 dark:text-teal-200 font-medium">
                    Received your item? Confirm to complete & unlock review.
                  </span>
                  <button
                    onClick={() => handleAction(order._id, "completed")}
                    className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl text-xs cursor-pointer shrink-0 flex items-center space-x-1"
                  >
                    <Check className="w-3.5 h-3.5" /><span>Confirm Received</span>
                  </button>
                </div>
              )}

              <div className="flex justify-between items-center text-[11px] text-gray-400 pt-1 border-t border-gray-100 dark:border-gray-600">
                <span>{order.orderType === "rent" ? `₹${order.totalPrice} (${order.rentalDays}d)` : order.orderType === "donate" ? "Free" : `₹${order.totalPrice}`}</span>

                {canCancel && (
                  <button onClick={() => handleAction(order._id, "cancelled")}
                    className="text-red-500 hover:text-red-600 font-semibold cursor-pointer">
                    Cancel Order
                  </button>
                )}

                {order.status === "completed" && (
                  <div>
                    {reviewedMap[order._id] ? (
                      <span className="inline-flex items-center space-x-1 text-[11px] font-bold text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-0.5 rounded-full border border-amber-200/80 dark:border-amber-800/60">
                        <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                        <span>Reviewed ({reviewedMap[order._id]}★)</span>
                      </span>
                    ) : (
                      <button
                        onClick={() => setSelectedOrderForReview(order)}
                        className="inline-flex items-center space-x-1 px-3 py-1 bg-[#FFB703] hover:bg-[#f0ac00] text-gray-900 font-bold rounded-xl text-xs shadow-xs cursor-pointer transition-all active:scale-95"
                      >
                        <Star className="w-3 h-3 fill-gray-900 text-gray-900" />
                        <span>Rate & Review</span>
                      </button>
                    )}
                  </div>
                )}

                <span>{formatDate(order.createdAt)}</span>
              </div>
            </div>
          );
        })
      )}

      <ReviewModal
        isOpen={Boolean(selectedOrderForReview)}
        onClose={() => setSelectedOrderForReview(null)}
        order={selectedOrderForReview}
        onReviewSubmitted={handleReviewSuccess}
      />
    </>
  );
}
