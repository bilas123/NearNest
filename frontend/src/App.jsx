import React, { useState, useEffect, useRef } from "react";
import { Navbar } from "./components/Navbar";
import { ProductCard } from "./components/ProductCard";
import { CategoryFilter } from "./components/CategoryFilter";
import { SearchBar } from "./components/SearchBar";
import { ProductDetailsModal } from "./components/ProductDetailsModal";
import { CreateListingModal } from "./components/CreateListingModal";
import { AuthModal } from "./components/AuthModal";
import { Footer } from "./components/Footer";
import { NeedsBoard } from "./components/NeedsBoard";
import { CreateNeedModal } from "./components/CreateNeedModal";
import { SellerProfileModal } from "./components/SellerProfileModal";
import { UserDashboardModal } from "./components/UserDashboardModal";
import { FloatingContact } from "./components/FloatingContact";
import { NestBot } from "./components/NestBot";
import { AdminPage } from "./components/AdminPage";
import { getCurrentCoordinates } from "./utils/location";
import { apiFetch } from "./utils/api";

const CATEGORIES = ["All", "Textbooks", "Electronics", "Vehicles", "Clothing", "Hostel Needs", "Rentals", "Donations"];

function SkeletonGrid() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
      {[...Array(8)].map((_, i) => (
        <div key={i} className="animate-pulse bg-white dark:bg-gray-800/95 rounded-2xl border border-gray-200/80 dark:border-gray-700 p-4 space-y-3">
          <div className="aspect-4/3 w-full bg-gray-200 dark:bg-gray-700 rounded-xl" />
          <div className="h-4 bg-gray-200 dark:bg-gray-700 rounded-md w-3/4" />
          <div className="h-3 bg-gray-200 dark:bg-gray-700 rounded-md w-1/2" />
        </div>
      ))}
    </div>
  );
}

function App() {
  const [products, setProducts] = useState([]);
  const [loadingProducts, setLoadingProducts] = useState(true);
  const [needs, setNeeds] = useState([]);
  const [activeTab, setActiveTab] = useState("marketplace"); // "marketplace" | "needs"
  const [activeCategory, setActiveCategory] = useState("All");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedProduct, setSelectedProduct] = useState(null);
  const [selectedSeller, setSelectedSeller] = useState(null);
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isCreateNeedOpen, setIsCreateNeedOpen] = useState(false);
  const [isDashboardOpen, setIsDashboardOpen] = useState(false);
  const [currentUser, setCurrentUser] = useState(null);
  const [isAuthModalOpen, setIsAuthModalOpen] = useState(false);
  const [isAdminView, setIsAdminView] = useState(
    () => window.location.pathname === "/admin" || window.location.hash === "#admin"
  );
  const [sortBy, setSortBy] = useState("default");
  const [radiusKm, setRadiusKm] = useState("");
  const [buyerCoords, setBuyerCoords] = useState(null);
  const [locationNotice, setLocationNotice] = useState("");
  const [locatingUser, setLocatingUser] = useState(false);
  const geoActiveRef = useRef(false);
  const [isDarkMode, setIsDarkMode] = useState(() => localStorage.getItem("nearnest_theme") === "dark");

  useEffect(() => {
    const syncAdminView = () => setIsAdminView(window.location.pathname === "/admin" || window.location.hash === "#admin");
    window.addEventListener("hashchange", syncAdminView);
    window.addEventListener("popstate", syncAdminView);
    return () => {
      window.removeEventListener("hashchange", syncAdminView);
      window.removeEventListener("popstate", syncAdminView);
    };
  }, []);

  // Sync theme
  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDarkMode);
    localStorage.setItem("nearnest_theme", isDarkMode ? "dark" : "light");
  }, [isDarkMode]);

  const loadCurrentUser = () => {
    if (!localStorage.getItem("token")) return Promise.resolve();
    return apiFetch("/api/auth/me")
      .then((data) => {
        if (!data?.user) return;
        setCurrentUser({
          id: data.user._id,
          name: data.user.name,
          email: data.user.email,
          phone: data.user.phone || "",
          address: data.user.address || "",
          location: data.user.address || "College Campus / Local Area",
          coordinates: data.user.location?.coordinates,
          sellerRating: data.user.sellerRating || 0,
          reviewCount: data.user.reviewCount || 0,
          sellerTrades: data.user.sellerTrades || 0,
        });
      })
      .catch(() => {
        localStorage.removeItem("token");
        setCurrentUser(null);
      });
  };

  const loadProducts = (geo = null) => {
    const params = new URLSearchParams();
    if (geo?.latitude != null && geo?.longitude != null) {
      params.set("lat", geo.latitude);
      params.set("lng", geo.longitude);
      if (geo.radius) params.set("radius", geo.radius);
    }
    const qs = params.toString();
    return apiFetch(`/api/products${qs ? `?${qs}` : ""}`)
      .then((data) => {
        if (!Array.isArray(data)) return;
        setProducts(data);
        setSelectedProduct((p) => (p ? data.find((x) => x._id === p._id) || p : null));
        setSelectedSeller((s) => (s ? data.find((x) => x._id === s._id) || s : null));
      })
      .catch((e) => console.error("Product load error:", e.message));
  };

  const refreshAfterReview = () => {
    const geo = sortBy === "distance" && buyerCoords ? { ...buyerCoords, radius: radiusKm } : null;
    loadProducts(geo);
    loadCurrentUser();
  };

  useEffect(() => { loadCurrentUser(); }, []);
  useEffect(() => { loadProducts().finally(() => setLoadingProducts(false)); }, []);

  // Re-query backend when switching to/from Nearest First or changing radius
  useEffect(() => {
    if (sortBy === "distance" && buyerCoords) {
      geoActiveRef.current = true;
      setLoadingProducts(true);
      loadProducts({ ...buyerCoords, radius: radiusKm }).finally(() => setLoadingProducts(false));
    } else if (sortBy !== "distance" && geoActiveRef.current) {
      geoActiveRef.current = false;
      setRadiusKm("");
      setLoadingProducts(true);
      loadProducts().finally(() => setLoadingProducts(false));
    }
  }, [sortBy, buyerCoords, radiusKm]);

  // Fetch community needs (includes Authorization header when logged in so offers & hasOffered persist)
  useEffect(() => {
    apiFetch("/api/needs")
      .then((data) => Array.isArray(data) && setNeeds(data))
      .catch(() => {});
  }, [currentUser?.id]);

  const handleSignOut = () => {
    localStorage.removeItem("token");
    setCurrentUser(null);
  };

  // Filter products by category and search keyword
  const filteredProducts = products.filter((p) => {
    const matchCat =
      activeCategory === "All" ||
      (activeCategory === "Rentals" && p.listingType === "rent") ||
      (activeCategory === "Donations" && p.listingType === "donate") ||
      p.category.toLowerCase() === activeCategory.toLowerCase();

    const q = searchTerm.toLowerCase().trim();
    const matchSearch = !q || p.title.toLowerCase().includes(q) || p.description.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);

    return matchCat && matchSearch;
  });

  // Sort products
  const sortedProducts = [...filteredProducts].sort((a, b) => {
    if (sortBy === "distance") {
      const aDist = typeof a.distanceKm === "number" ? a.distanceKm : 999999;
      const bDist = typeof b.distanceKm === "number" ? b.distanceKm : 999999;
      return aDist - bDist;
    }
    if (sortBy === "highest-rated") {
      const aCount = Number(a.reviewCount) || 0;
      const bCount = Number(b.reviewCount) || 0;
      // Sellers with reviews always appear above sellers with no reviews
      if ((bCount > 0) !== (aCount > 0)) return bCount > 0 ? 1 : -1;
      const ratingDiff = (Number(b.sellerRating) || 0) - (Number(a.sellerRating) || 0);
      if (ratingDiff !== 0) return ratingDiff;
      return bCount - aCount;
    }
    if (sortBy === "price-low") return a.price - b.price;
    if (sortBy === "price-high") return b.price - a.price;
    return 0;
  });

  const handleSortChange = async (val) => {
    setLocationNotice("");
    if (val !== "distance") {
      setSortBy(val);
      return;
    }

    if (buyerCoords) {
      setSortBy("distance");
      return;
    }

    setLocatingUser(true);
    try {
      const token = localStorage.getItem("token");
      const coords = await getCurrentCoordinates(token);
      setBuyerCoords(coords);
      setSortBy("distance");
    } catch (err) {
      setLocationNotice(err?.message || "Location access is required for Nearest First sorting. Showing default listings.");
      setSortBy("default");
    } finally {
      setLocatingUser(false);
    }
  };

  const handleResetFilters = () => {
    setActiveCategory("All");
    setSearchTerm("");
    setRadiusKm("");
    setLocationNotice("");
    setSortBy("default");
  };

  const handleNavSelect = (item) => {
    if (item === "I Need This") {
      setActiveTab("needs");
    } else {
      setActiveTab("marketplace");
      setActiveCategory(item);
    }
  };

  const openAdminPage = () => {
    window.location.hash = "admin";
    setIsAdminView(true);
  };

  const closeAdminPage = () => {
    if (window.location.pathname === "/admin") {
      window.history.pushState({}, "", "/");
    } else {
      window.location.hash = "";
    }
    setIsAdminView(false);
  };

  if (isAdminView) {
    return <AdminPage onExit={closeAdminPage} />;
  }

  return (
    <div className={`min-h-screen transition-colors duration-200 ${isDarkMode ? "bg-gray-900 text-gray-100" : "bg-gray-50/50 text-gray-900"}`}>
      <Navbar
        onOpenCreateListing={() => setIsCreateModalOpen(true)}
        currentUser={currentUser}
        onOpenAuth={() => setIsAuthModalOpen(true)}
        onSignOut={handleSignOut}
        onSelectCategory={handleNavSelect}
        onOpenDashboard={() => setIsDashboardOpen(true)}
        isDarkMode={isDarkMode}
        onToggleDarkMode={() => setIsDarkMode((prev) => !prev)}
      />

      <main className="max-w-6xl mx-auto px-4 py-8">
        {/* Hero Section */}
        <section className="text-center py-6 sm:py-8">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-900 dark:text-white tracking-tight mb-2">
            Kolkata Campus & Student Marketplace
          </h1>
          <p className="text-gray-600 dark:text-gray-300 max-w-xl mx-auto text-sm sm:text-base mb-6">
            Buy, rent, and donate B.Tech engineering textbooks, lab kits, calculators, drafters, cycles, and hostel essentials across Kolkata.
          </p>
          <SearchBar searchTerm={searchTerm} onSearchChange={setSearchTerm} />
        </section>

        {/* View Switcher */}
        <div className="flex justify-center mb-6">
          <div className="inline-flex p-1 bg-gray-200/80 dark:bg-gray-800 rounded-2xl border border-transparent dark:border-gray-700">
            <button
              onClick={() => setActiveTab("marketplace")}
              className={`px-5 py-2 text-xs sm:text-sm font-bold rounded-xl transition-all cursor-pointer ${activeTab === "marketplace" ? "bg-white text-gray-900 shadow-xs dark:bg-gray-700 dark:text-white" : "text-gray-600 dark:text-gray-300"
                }`}
            >
              Browse Items ({products.length})
            </button>
            <button
              onClick={() => setActiveTab("needs")}
              className={`px-5 py-2 text-xs sm:text-sm font-bold rounded-xl transition-all cursor-pointer ${activeTab === "needs" ? "bg-[#FFB703] text-gray-900 shadow-xs" : "text-gray-600 dark:text-gray-300"
                }`}
            >
              I Need This ({needs.length})
            </button>
          </div>
        </div>

        {activeTab === "needs" ? (
          <NeedsBoard
            needs={needs}
            currentUser={currentUser}
            onOpenAuth={() => setIsAuthModalOpen(true)}
            onNeedOffered={(needId, data) =>
              setNeeds((prev) =>
                prev.map((n) =>
                  n._id === needId
                    ? { ...n, hasOffered: true, offerCount: data.offerCount ?? (n.offerCount || 0) + 1 }
                    : n
                )
              )
            }
            onOpenCreateNeed={() => {
              if (!currentUser) return setIsAuthModalOpen(true);
              setIsCreateNeedOpen(true);
            }}
          />
        ) : (
          <>
            {/* Filter Pills */}
            <div className="mb-6">
              <CategoryFilter categories={CATEGORIES} activeCategory={activeCategory} onSelectCategory={setActiveCategory} />
            </div>

            {/* Header with Sort Controls */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
              <div>
                <h2 className="text-xl font-bold text-gray-900 dark:text-white">
                  {activeCategory === "All" ? "Featured Listings" : `${activeCategory} Listings`}
                </h2>
                <p className="text-xs text-gray-500 dark:text-gray-400">
                  {searchTerm ? `Showing results matching "${searchTerm}"` : "Items available in your immediate neighborhood"}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
                <label htmlFor="sort-select" className="text-xs font-medium text-gray-500 dark:text-gray-400 hidden sm:inline">Sort:</label>
                <select
                  id="sort-select"
                  value={sortBy}
                  disabled={locatingUser}
                  onChange={(e) => handleSortChange(e.target.value)}
                  className="px-3 py-1.5 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-xl text-xs font-semibold text-gray-700 dark:text-gray-200 cursor-pointer shadow-2xs disabled:opacity-60"
                >
                  <option value="default">Featured</option>
                  <option value="distance">{locatingUser ? "📍 Detecting..." : "📍 Nearest First"}</option>
                  <option value="highest-rated">⭐ Highest Rated</option>
                  <option value="price-low">₹ Price: Low to High</option>
                  <option value="price-high">₹ Price: High to Low</option>
                </select>
                {sortBy === "distance" && buyerCoords && (
                  <select
                    aria-label="Search radius"
                    value={radiusKm}
                    onChange={(e) => setRadiusKm(e.target.value)}
                    className="px-2.5 py-1.5 bg-white dark:bg-gray-800 border border-emerald-200 dark:border-emerald-800 rounded-xl text-xs font-semibold text-emerald-700 dark:text-emerald-300 cursor-pointer shadow-2xs"
                  >
                    <option value="">Any distance</option>
                    <option value="2">Within 2 km</option>
                    <option value="5">Within 5 km</option>
                    <option value="10">Within 10 km</option>
                    <option value="25">Within 25 km</option>
                  </select>
                )}
                <span className="text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-1.5 rounded-xl border border-amber-200 dark:border-amber-800/60">
                  {sortedProducts.length} items
                </span>
              </div>
            </div>

            {locationNotice && (
              <div className="mb-5 p-3 bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-2xl flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200">
                <span>{locationNotice}</span>
                <button onClick={() => setLocationNotice("")} className="font-bold underline shrink-0 cursor-pointer">Dismiss</button>
              </div>
            )}

            {/* Product Grid */}
            {loadingProducts ? (
              <SkeletonGrid />
            ) : sortedProducts.length > 0 ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-6">
                {sortedProducts.map((product) => (
                  <ProductCard
                    key={product._id}
                    product={product}
                    onSelect={setSelectedProduct}
                    onSelectSeller={setSelectedSeller}
                    buyerCoords={buyerCoords}
                  />
                ))}
              </div>
            ) : (
              <div className="text-center py-16 bg-white dark:bg-gray-800/90 rounded-2xl border border-gray-200/80 dark:border-gray-700 p-8 shadow-xs">
                <p className="text-gray-500 dark:text-gray-300 text-sm">No items found matching your filters.</p>
                <button
                  onClick={handleResetFilters}
                  className="mt-3 px-4 py-1.5 text-xs font-medium text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 rounded-full hover:bg-amber-100 cursor-pointer border border-amber-200"
                >
                  Clear All Filters
                </button>
              </div>
            )}
          </>
        )}
      </main>

      {/* Modals & Drawers */}
      <ProductDetailsModal
        product={selectedProduct}
        buyerCoords={buyerCoords}
        onClose={() => setSelectedProduct(null)}
        onViewSeller={setSelectedSeller}
        onOpenAuth={() => setIsAuthModalOpen(true)}
      />

      <SellerProfileModal
        seller={selectedSeller}
        isOpen={Boolean(selectedSeller)}
        onClose={() => setSelectedSeller(null)}
      />

      <UserDashboardModal
        isOpen={isDashboardOpen}
        onClose={() => setIsDashboardOpen(false)}
        currentUser={currentUser}
        onUpdateUser={setCurrentUser}
        products={products}
        onOpenCreateListing={() => setIsCreateModalOpen(true)}
        onDeleteListing={(id) => setProducts((prev) => prev.filter((p) => p._id !== id))}
        onReviewSubmitted={refreshAfterReview}
      />

      <CreateListingModal
        isOpen={isCreateModalOpen}
        buyerCoords={buyerCoords}
        onClose={() => setIsCreateModalOpen(false)}
        onCreateListing={(newP) => setProducts((prev) => [newP, ...prev])}
      />

      <CreateNeedModal
        isOpen={isCreateNeedOpen}
        onClose={() => setIsCreateNeedOpen(false)}
        onCreateNeed={(newNeed) => setNeeds((prev) => [newNeed, ...prev])}
      />

      <AuthModal
        isOpen={isAuthModalOpen}
        onClose={() => setIsAuthModalOpen(false)}
        onAuthSuccess={(user) => setCurrentUser(user)}
      />

      <Footer onOpenAdmin={openAdminPage} />
      <FloatingContact />
      <NestBot />
    </div>
  );
}

export default App;
