import React, { useState } from "react";
import { PlusCircle, MapPin, Clock, User, CheckCircle2, HandHeart, Users } from "lucide-react";
import { apiFetch } from "../utils/api";

export function NeedsBoard({ needs, currentUser, onOpenAuth, onNeedOffered, onOpenCreateNeed }) {
  const [submittingId, setSubmittingId] = useState(null);
  const [offerError, setOfferError] = useState(null);

  const handleOfferHelp = async (needId) => {
    if (!currentUser || !localStorage.getItem("token")) return onOpenAuth?.();
    setSubmittingId(needId);
    setOfferError(null);

    try {
      const data = await apiFetch(`/api/needs/${needId}/offer`, { method: "POST" });
      onNeedOffered?.(needId, data);
    } catch (err) {
      setOfferError({ id: needId, message: err.message || "Could not submit offer" });
    } finally {
      setSubmittingId(null);
    }
  };

  return (
    <div className="w-full max-w-4xl mx-auto space-y-6">
      {/* Board Header Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-6 bg-white dark:bg-gray-800/90 rounded-3xl border border-gray-200/80 dark:border-gray-700 shadow-xs transition-colors duration-200">
        <div>
          <div className="inline-flex items-center space-x-1.5 px-3 py-1 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 rounded-full text-xs font-semibold border border-amber-200 dark:border-amber-800/60 mb-2">
            <HandHeart className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
            <span>Community Demand Broadcast</span>
          </div>
          <h2 className="text-2xl font-bold text-gray-900 dark:text-white">I Need This</h2>
          <p className="text-xs sm:text-sm text-gray-500 dark:text-gray-300 mt-0.5">
            Can't find what you need? Ask nearby neighbors directly.
          </p>
        </div>

        <button
          onClick={onOpenCreateNeed}
          className="inline-flex items-center space-x-2 px-5 py-2.5 bg-[#FFB703] text-gray-900 rounded-full text-xs sm:text-sm font-bold shadow-xs hover:bg-[#f0ac00] hover:scale-105 active:scale-95 transition-all cursor-pointer self-start sm:self-auto"
        >
          <PlusCircle className="w-4 h-4" />
          <span>Post a Request</span>
        </button>
      </div>

      {/* Requests Feed */}
      <div className="space-y-4">
        {needs.length === 0 ? (
          <div className="p-8 text-center bg-white dark:bg-gray-800/90 rounded-2xl border border-gray-200/80 dark:border-gray-700 text-gray-500 dark:text-gray-400">
            <p className="font-medium text-sm sm:text-base">No community requests yet.</p>
            <p className="text-xs mt-1">Be the first to ask nearby campus neighbors for an item!</p>
          </div>
        ) : (
          needs.map((item) => {
            const requesterId = (item.requester?._id || item.requester || "").toString();
            const isOwner = Boolean(currentUser?.id && requesterId === currentUser.id.toString());
            const isOffered = Boolean(item.hasOffered);
            const offerCount = Number(item.offerCount ?? item.offers?.length ?? 0);
            const requesterName = item.requester?.name || item.requesterName || "Campus Member";
            const place = item.distance || item.location || "Campus Area";
            const timeAgo = item.postedTime || (item.createdAt ? new Date(item.createdAt).toLocaleDateString() : "Recently");
            const itemOffers = isOwner && Array.isArray(item.offers) ? item.offers : [];

            return (
              <div
                key={item._id}
                className="p-5 bg-white dark:bg-gray-800/90 rounded-2xl border border-gray-200/80 dark:border-gray-700 shadow-xs hover:shadow-md transition-all duration-200 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  {/* Left Details */}
                  <div className="space-y-2 flex-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200">
                        {item.category}
                      </span>
                      <div className="flex items-center space-x-1 text-xs text-amber-700 dark:text-amber-400 font-medium">
                        <MapPin className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                        <span>{place}</span>
                      </div>
                    </div>

                    <h3 className="text-base font-bold text-gray-900 dark:text-white">
                      {item.title}
                    </h3>

                    <p className="text-xs sm:text-sm text-gray-600 dark:text-gray-300 leading-relaxed">
                      {item.description}
                    </p>

                    {/* Footer Metadata: Budget, Requester & Offer Count */}
                    <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-gray-500 dark:text-gray-400">
                      <span className="px-2.5 py-1 bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 font-bold rounded-lg border border-amber-200/80 dark:border-amber-800/60">
                        Budget: {item.budget}
                      </span>
                      <span className="flex items-center space-x-1">
                        <User className="w-3.5 h-3.5 text-gray-400 dark:text-gray-500" />
                        <span className="font-medium text-gray-700 dark:text-gray-200">{requesterName}</span>
                      </span>
                      <span className="flex items-center space-x-1 text-gray-400 dark:text-gray-500">
                        <Clock className="w-3.5 h-3.5" />
                        <span>{timeAgo}</span>
                      </span>
                      {offerCount > 0 && (
                        <span className="inline-flex items-center space-x-1 px-2 py-0.5 bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 rounded-md font-semibold">
                          <Users className="w-3 h-3" />
                          <span>{offerCount} {offerCount === 1 ? "offer" : "offers"}</span>
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Right Action */}
                  <div className="sm:self-center shrink-0">
                    {isOwner ? (
                      <span className="inline-block px-3.5 py-1.5 bg-gray-100 dark:bg-gray-700 text-gray-700 dark:text-gray-200 rounded-full text-xs font-semibold border border-gray-200 dark:border-gray-600">
                        Your Request
                      </span>
                    ) : isOffered ? (
                      <div className="inline-flex items-center space-x-1.5 px-4 py-2 bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 rounded-full text-xs font-bold border border-emerald-200 dark:border-emerald-800/60">
                        <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>Offered to Help!</span>
                      </div>
                    ) : (
                      <button
                        onClick={() => handleOfferHelp(item._id)}
                        disabled={submittingId === item._id}
                        className="w-full sm:w-auto px-5 py-2 bg-[#FFB703] text-gray-900 rounded-full text-xs font-bold shadow-xs hover:bg-[#f0ac00] hover:scale-105 active:scale-95 transition-all cursor-pointer disabled:opacity-60"
                      >
                        {submittingId === item._id ? "Sending..." : "I Have This"}
                      </button>
                    )}
                  </div>
                </div>

                {offerError?.id === item._id && (
                  <p className="text-xs text-red-500">{offerError.message}</p>
                )}

                {/* Owner-only list of helpers who offered */}
                {isOwner && (
                  <div className="pt-3 border-t border-gray-100 dark:border-gray-700/80 space-y-2">
                    <p className="text-[11px] font-bold uppercase tracking-wider text-gray-500 dark:text-gray-400">
                      Helpers Who Offered ({itemOffers.length})
                    </p>
                    {itemOffers.length === 0 ? (
                      <p className="text-xs text-gray-400">No offers yet. Neighbors who have this item can offer help here.</p>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {itemOffers.map((offer, idx) => (
                          <div
                            key={offer._id || idx}
                            className="inline-flex items-center space-x-2 px-3 py-1.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200/70 dark:border-emerald-800/60 rounded-xl text-xs"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span className="font-semibold text-gray-800 dark:text-gray-100">
                              {offer.seller?.name || "Community Member"}
                            </span>
                            {offer.createdAt && (
                              <span className="text-[10px] text-gray-500 dark:text-gray-400">
                                • {new Date(offer.createdAt).toLocaleDateString()}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
