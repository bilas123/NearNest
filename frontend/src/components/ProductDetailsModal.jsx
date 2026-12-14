import React, { useState, useEffect, useRef } from "react";
import L from "leaflet";
import { X, MapPin, User, CheckCircle2, Compass, ChevronLeft, ChevronRight } from "lucide-react";
import { LocationPickerModal } from "./LocationPickerModal";
import { apiFetch } from "../utils/api";
import { formatDistance, getDistanceInKm } from "../utils/location";

export function ProductDetailsModal({ product, buyerCoords, onClose, onViewSeller, onOpenAuth }) {
  const [isRequested, setIsRequested] = useState(false);
  const [rentalDays, setRentalDays] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [hasLocation, setHasLocation] = useState(false);
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [showPickupMap, setShowPickupMap] = useState(false);
  const [coordsLabel, setCoordsLabel] = useState("");
  const [activeImgIndex, setActiveImgIndex] = useState(0);
  const pickupMapRef = useRef(null);
  const pickupMapInstanceRef = useRef(null);

  const hasValidProductCoords = Array.isArray(product?.coordinates) && product.coordinates.length === 2 &&
    Number.isFinite(Number(product.coordinates[0])) && Number.isFinite(Number(product.coordinates[1]));

  useEffect(() => {
    setActiveImgIndex(0);
    setIsRequested(false);
    setError("");
    setShowPickupMap(false);
  }, [product?._id]);

  // Render an approximate pickup zone circle (without exposing exact coordinates or home address)
  useEffect(() => {
    if (!showPickupMap || !hasValidProductCoords || !pickupMapRef.current) return;

    const [lon, lat] = product.coordinates.map(Number);
    const timer = setTimeout(() => {
      if (!pickupMapRef.current) return;
      const map = L.map(pickupMapRef.current, { zoomControl: true, scrollWheelZoom: false }).setView([lat, lon], 14);
      pickupMapInstanceRef.current = map;

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution: "&copy; OpenStreetMap",
      }).addTo(map);

      L.circle([lat, lon], {
        radius: 350,
        color: "#059669",
        fillColor: "#10b981",
        fillOpacity: 0.2,
        weight: 2,
      }).addTo(map);

      map.invalidateSize();
    }, 100);

    return () => {
      clearTimeout(timer);
      if (pickupMapInstanceRef.current) {
        pickupMapInstanceRef.current.remove();
        pickupMapInstanceRef.current = null;
      }
    };
  }, [showPickupMap, hasValidProductCoords, product?._id]);

  if (!product) return null;

  const images = product.images?.length
    ? product.images
    : [product.image || "https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600"];

  const stepImage = (dir, e) => {
    e.stopPropagation();
    setActiveImgIndex((p) => (p + dir + images.length) % images.length);
  };

  const distanceText = typeof product.distanceKm === "number" && Number.isFinite(product.distanceKm)
    ? formatDistance(product.distanceKm)
    : (buyerCoords && hasValidProductCoords
      ? formatDistance(getDistanceInKm(buyerCoords.latitude, buyerCoords.longitude, product.coordinates[1], product.coordinates[0]))
      : null);

  const handleAction = async () => {
    if (!localStorage.getItem("token")) return onOpenAuth?.();
    if (typeof product._id === "string" && product._id.startsWith("prod-")) {
      return setError("This is a preview demo item. Please refresh the page to load live listings from the server.");
    }

    setLoading(true);
    setError("");
    try {
      await apiFetch("/api/orders", {
        method: "POST",
        body: { productId: product._id, rentalDays: product.listingType === "rent" ? rentalDays : 0 },
      });
      setIsRequested(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const priceLabel = product.listingType === "donate"
    ? "Free"
    : product.listingType === "rent" ? `₹${product.price}/day` : `₹${product.price}`;

  const sellerName = product.seller?.name || product.sellerName || "Neighbor";
  const pickerInitialCoords = buyerCoords
    ? [buyerCoords.latitude, buyerCoords.longitude]
    : (hasValidProductCoords ? [Number(product.coordinates[1]), Number(product.coordinates[0])] : null);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs">
      <div className="absolute inset-0" onClick={onClose} />
      <div className="relative w-full max-w-xl bg-white dark:bg-gray-800 rounded-3xl shadow-2xl overflow-hidden z-10 max-h-[90vh] flex flex-col">
        <button onClick={onClose} className="absolute top-3 right-3 z-20 p-1.5 bg-black/50 text-white rounded-full hover:bg-black/70 cursor-pointer">
          <X className="w-4 h-4" />
        </button>

        <div className="overflow-y-auto flex-1">
          <div className="relative aspect-16/9 bg-gray-100 dark:bg-gray-700 select-none">
            <img src={images[activeImgIndex] || images[0]} alt={product.title} className="w-full h-full object-cover" />
            <div className="absolute top-3 left-3 flex gap-1.5 z-10">
              <span className="px-2.5 py-0.5 bg-black/60 text-white text-xs font-semibold rounded-full capitalize">{product.listingType}</span>
              <span className="px-2.5 py-0.5 bg-white/80 dark:bg-gray-800 text-gray-800 dark:text-gray-100 text-xs font-semibold rounded-full">{product.condition}</span>
            </div>
            {images.length > 1 && (
              <>
                <button type="button" onClick={(e) => stepImage(-1, e)} className="absolute left-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/50 hover:bg-black/80 text-white cursor-pointer z-10"><ChevronLeft className="w-4 h-4" /></button>
                <button type="button" onClick={(e) => stepImage(1, e)} className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1.5 rounded-full bg-black/50 hover:bg-black/80 text-white cursor-pointer z-10"><ChevronRight className="w-4 h-4" /></button>
                <div className="absolute bottom-2.5 right-3 px-2 py-0.5 bg-black/60 text-white text-[11px] font-semibold rounded-md z-10">{activeImgIndex + 1} / {images.length}</div>
              </>
            )}
          </div>

          {images.length > 1 && (
            <div className="flex gap-2 p-2.5 bg-gray-50 dark:bg-gray-800/80 border-b border-gray-100 dark:border-gray-700 overflow-x-auto">
              {images.map((img, idx) => (
                <button key={idx} type="button" onClick={() => setActiveImgIndex(idx)}
                  className={`relative w-12 h-12 rounded-lg overflow-hidden shrink-0 border-2 transition-all cursor-pointer ${activeImgIndex === idx ? "border-emerald-600 scale-105 shadow-xs" : "border-transparent opacity-60 hover:opacity-100"}`}>
                  <img src={img} alt={`Thumb ${idx + 1}`} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}

          <div className="p-5 space-y-4">
            <div>
              <div className="flex justify-between items-center gap-2 text-xs text-gray-400 mb-1">
                <span>{product.category}</span>
                <span className="flex items-center space-x-1 text-emerald-600 font-medium">
                  <MapPin className="w-3.5 h-3.5 shrink-0" />
                  <span>{product.location || "Campus Area"}{distanceText ? ` • ${distanceText}` : ""}</span>
                </span>
              </div>
              <h2 className="text-lg font-bold text-gray-900 dark:text-white">{product.title}</h2>
              <p className="text-xl font-extrabold text-emerald-600 mt-1">{priceLabel}</p>

              {product.listingType === "rent" && !isRequested && (
                <div className="mt-3 p-3 bg-emerald-50 dark:bg-emerald-950/40 rounded-xl border border-emerald-200 dark:border-emerald-800/60 flex items-center justify-between">
                  <div>
                    <p className="text-xs font-bold text-gray-800 dark:text-gray-200">Rental Duration</p>
                    <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                      Total: ₹{product.price * rentalDays} ({rentalDays} day{rentalDays > 1 ? "s" : ""})
                    </p>
                  </div>
                  <div className="flex items-center space-x-2">
                    {[-1, 1].map((delta, i) => (
                      <React.Fragment key={delta}>
                        <button type="button" onClick={() => setRentalDays((d) => Math.min(30, Math.max(1, d + delta)))}
                          className="w-7 h-7 bg-white dark:bg-gray-700 rounded-lg font-bold text-gray-700 dark:text-gray-200 shadow-xs border border-gray-200 dark:border-gray-600 flex items-center justify-center cursor-pointer">
                          {delta < 0 ? "-" : "+"}
                        </button>
                        {i === 0 && <span className="font-bold text-xs text-gray-800 dark:text-white w-6 text-center">{rentalDays}</span>}
                      </React.Fragment>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div>
              <h3 className="text-[11px] font-bold text-gray-400 uppercase tracking-wider mb-1">Description</h3>
              <p className="text-xs text-gray-600 dark:text-gray-300 leading-relaxed whitespace-pre-line">{product.description}</p>
            </div>

            {/* Approximate Pickup Area & Optional Map Preview */}
            <div className="p-3 bg-gray-50 dark:bg-gray-700/40 rounded-2xl border border-gray-100 dark:border-gray-700 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <div className="text-xs">
                  <p className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">Approximate Pickup Area</p>
                  <p className="font-semibold text-gray-800 dark:text-gray-200">
                    {product.location || "Campus / Local Area"}
                    {distanceText && <span className="text-emerald-600 dark:text-emerald-400 font-bold"> • {distanceText}</span>}
                  </p>
                </div>
                {hasValidProductCoords && (
                  <button
                    type="button"
                    onClick={() => setShowPickupMap((v) => !v)}
                    className="px-2.5 py-1 bg-white dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-lg text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer shrink-0"
                  >
                    {showPickupMap ? "Hide Map" : "View Area Map"}
                  </button>
                )}
              </div>
              {showPickupMap && hasValidProductCoords && (
                <div className="space-y-1">
                  <div ref={pickupMapRef} className="w-full h-40 rounded-xl overflow-hidden border border-gray-200 dark:border-gray-600" />
                  <p className="text-[10px] text-gray-400">Shaded circle shows the approximate pickup neighborhood for privacy.</p>
                </div>
              )}
            </div>

            <div onClick={() => onViewSeller?.(product)} className="p-3 bg-gray-50 dark:bg-gray-700/50 rounded-2xl border border-gray-100 dark:border-gray-700 flex items-center justify-between cursor-pointer hover:bg-gray-100 transition-colors">
              <div className="flex items-center space-x-3">
                <div className="w-9 h-9 rounded-full bg-emerald-600 text-white font-bold flex items-center justify-center text-xs"><User className="w-4 h-4" /></div>
                <div>
                  <p className="text-xs font-bold text-gray-900 dark:text-white">{sellerName}</p>
                  <p className="text-[10px] text-gray-400">
                    {product.reviewCount > 0
                      ? `★ ${Number(product.sellerRating).toFixed(1)} • ${product.reviewCount} ${product.reviewCount === 1 ? "review" : "reviews"}`
                      : <span className="text-emerald-600 dark:text-emerald-400 font-medium">New Neighbor — No reviews yet</span>}
                  </p>
                </div>
              </div>
              <span className="text-xs text-emerald-600 font-semibold">View Profile →</span>
            </div>
          </div>
        </div>

        <div className="p-4 border-t border-gray-100 dark:border-gray-700 bg-white dark:bg-gray-800">
          {error && <p className="text-xs text-red-500 mb-2 text-center">{error}</p>}

          {!isRequested && (
            <div className="flex items-center justify-between p-2 mb-3 bg-gray-50 dark:bg-gray-700/50 rounded-xl text-xs">
              <div className="flex items-center space-x-1.5 text-gray-600 dark:text-gray-300 text-[11px]">
                <MapPin className="w-3.5 h-3.5 text-emerald-600" />
                <span className="truncate max-w-[240px]">{hasLocation ? `✓ ${coordsLabel}` : "Set your meetup location"}</span>
              </div>
              <button type="button" onClick={() => { if (!localStorage.getItem("token")) return onOpenAuth?.(); setIsMapOpen(true); }}
                className="inline-flex items-center space-x-1 px-2.5 py-1 bg-emerald-600 text-white text-[11px] font-bold rounded-lg cursor-pointer">
                <Compass className="w-3 h-3" /><span>{hasLocation ? "Change" : "Pick on Map"}</span>
              </button>
            </div>
          )}

          <div className="flex items-center justify-between">
            <button onClick={onClose} className="px-4 py-2 rounded-xl text-xs font-semibold text-gray-500 hover:bg-gray-100 cursor-pointer">Back</button>
            {isRequested ? (
              <div className="inline-flex items-center space-x-1.5 px-4 py-2 bg-emerald-50 text-emerald-700 rounded-xl text-xs font-bold">
                <CheckCircle2 className="w-4 h-4 text-emerald-600" /><span>Request Sent to Seller!</span>
              </div>
            ) : (
              <button onClick={handleAction} disabled={loading}
                className="px-5 py-2 bg-emerald-600 text-white rounded-xl text-xs font-bold shadow hover:bg-emerald-700 cursor-pointer disabled:opacity-50">
                {loading ? "Sending..." : product.listingType === "donate" ? "Claim Item" : product.listingType === "rent" ? "Request to Rent" : "Request to Buy"}
              </button>
            )}
          </div>
        </div>
      </div>

      <LocationPickerModal
        isOpen={isMapOpen}
        onClose={() => setIsMapOpen(false)}
        initialCoords={pickerInitialCoords}
        onSelectLocation={(data) => {
          setHasLocation(true);
          setCoordsLabel(data.address);
          if (localStorage.getItem("token")) {
            apiFetch("/api/users/location", { method: "PUT", body: { latitude: data.latitude, longitude: data.longitude } }).catch(() => {});
          }
        }}
      />
    </div>
  );
}
