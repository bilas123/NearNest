import React, { useState, useEffect } from "react";
import { ShieldCheck, LayoutDashboard, Users, Package, ShoppingBag, Flag, LogOut, ArrowLeft, Trash2, Ban, CheckCircle } from "lucide-react";
import { apiFetch } from "../utils/api";

const TABS = [
  { key: "overview", label: "Overview", icon: LayoutDashboard },
  { key: "users", label: "Users", icon: Users },
  { key: "products", label: "Products", icon: Package },
  { key: "orders", label: "Orders", icon: ShoppingBag },
  { key: "reports", label: "Reports", icon: Flag },
];

const inputCls = "w-full px-3.5 py-2.5 bg-gray-50 dark:bg-gray-700 border border-gray-200 dark:border-gray-600 rounded-xl text-xs text-gray-900 dark:text-white focus:outline-none focus:border-emerald-500";

export function AdminPage({ onExit }) {
  const [admin, setAdmin] = useState(null);
  const [checking, setChecking] = useState(() => Boolean(localStorage.getItem("adminToken")));
  const [tab, setTab] = useState("overview");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const [stats, setStats] = useState(null);
  const [users, setUsers] = useState([]);
  const [products, setProducts] = useState([]);
  const [orders, setOrders] = useState([]);

  const adminReq = (url, opts = {}) =>
    apiFetch(url, { ...opts, token: localStorage.getItem("adminToken") || "" });

  const handleLogout = () => {
    localStorage.removeItem("adminToken");
    setAdmin(null);
    setStats(null);
  };

  const loadAll = async () => {
    try {
      const [s, u, p, o] = await Promise.all([
        adminReq("/api/admin/stats"),
        adminReq("/api/admin/users"),
        adminReq("/api/admin/products"),
        adminReq("/api/admin/orders"),
      ]);
      setStats(s);
      setUsers(Array.isArray(u) ? u : []);
      setProducts(Array.isArray(p) ? p : []);
      setOrders(Array.isArray(o) ? o : []);
    } catch (err) {
      if (err.status === 401 || err.status === 403) handleLogout();
    }
  };

  useEffect(() => {
    if (!localStorage.getItem("adminToken")) return;
    adminReq("/api/admin/me")
      .then((d) => { setAdmin(d.user); return loadAll(); })
      .catch(() => localStorage.removeItem("adminToken"))
      .finally(() => setChecking(false));
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const data = await apiFetch("/api/admin/login", {
        method: "POST",
        token: "",
        body: { email: email.trim().toLowerCase(), password },
      });
      localStorage.setItem("adminToken", data.token);
      setAdmin(data.user);
      setPassword("");
      await loadAll();
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleToggleBlock = async (u) => {
    try {
      const updated = await adminReq(`/api/admin/users/${u._id}/block`, {
        method: "PUT",
        body: { isBlocked: !u.isBlocked },
      });
      setUsers((prev) => prev.map((x) => (x._id === u._id ? updated : x)));
    } catch (err) {
      alert(err.message);
    }
  };

  const handleRemoveProduct = async (id) => {
    try {
      const res = await adminReq(`/api/admin/products/${id}`, { method: "DELETE" });
      if (res.deleted) setProducts((prev) => prev.filter((p) => p._id !== id));
      else if (res.product) setProducts((prev) => prev.map((p) => (p._id === id ? res.product : p)));
      adminReq("/api/admin/stats").then(setStats).catch(() => {});
    } catch (err) {
      alert(err.message);
    }
  };

  if (checking) {
    return <div className="min-h-screen flex items-center justify-center bg-gray-50 dark:bg-gray-900 text-xs text-gray-500">Verifying admin session...</div>;
  }

  // Separate Admin Login Page
  if (!admin) {
    return (
      <div className="min-h-screen flex items-center justify-center p-4 bg-gray-50 dark:bg-gray-900">
        <div className="w-full max-w-sm bg-white dark:bg-gray-800 rounded-3xl shadow-xl border border-gray-200 dark:border-gray-700 p-6 space-y-4">
          <div className="flex items-center space-x-2.5">
            <div className="p-2 bg-emerald-100 dark:bg-emerald-950/60 rounded-xl text-emerald-700 dark:text-emerald-300">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="font-bold text-gray-900 dark:text-white text-base">NearNest Admin</h2>
              <p className="text-[11px] text-gray-500">Restricted staff sign-in</p>
            </div>
          </div>

          {error && <p className="p-2.5 bg-red-50 text-red-600 text-xs rounded-xl border border-red-200">{error}</p>}

          <form onSubmit={handleLogin} className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Admin Email</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="admin@nearnest.com" className={inputCls} />
            </div>
            <div>
              <label className="block font-semibold text-gray-700 dark:text-gray-300 mb-1">Password</label>
              <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="••••••••" className={inputCls} />
            </div>
            <button type="submit" disabled={loading} className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl cursor-pointer disabled:opacity-50">
              {loading ? "Signing in..." : "Sign In to Admin"}
            </button>
          </form>

          <button onClick={onExit} className="w-full py-2 text-xs text-gray-500 hover:text-gray-800 dark:hover:text-white flex items-center justify-center space-x-1 cursor-pointer">
            <ArrowLeft className="w-3.5 h-3.5" /><span>Back to Marketplace</span>
          </button>
        </div>
      </div>
    );
  }

  // Separate Admin Sidebar Layout
  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-gray-50 dark:bg-gray-900 text-gray-900 dark:text-gray-100 text-xs">
      <aside className="w-full md:w-56 bg-white dark:bg-gray-800 border-b md:border-b-0 md:border-r border-gray-200 dark:border-gray-700 p-4 flex flex-col justify-between gap-4">
        <div className="space-y-4">
          <div className="flex items-center space-x-2 px-2">
            <ShieldCheck className="w-5 h-5 text-emerald-600" />
            <div>
              <p className="font-bold text-sm">NearNest Admin</p>
              <p className="text-[10px] text-gray-400 truncate max-w-[140px]">{admin.name}</p>
            </div>
          </div>

          <nav className="flex md:flex-col gap-1 overflow-x-auto">
            {TABS.map((t) => (
              <button key={t.key} onClick={() => setTab(t.key)}
                className={`flex items-center space-x-2 px-3 py-2 rounded-xl font-semibold cursor-pointer shrink-0 transition-colors ${
                  tab === t.key ? "bg-emerald-600 text-white" : "text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700"
                }`}>
                <t.icon className="w-4 h-4" /><span>{t.label}</span>
              </button>
            ))}
          </nav>
        </div>

        <div className="flex md:flex-col gap-2 pt-2 border-t border-gray-100 dark:border-gray-700">
          <button onClick={onExit} className="flex items-center space-x-2 px-3 py-2 rounded-xl text-gray-600 dark:text-gray-300 hover:bg-gray-100 dark:hover:bg-gray-700 cursor-pointer">
            <ArrowLeft className="w-4 h-4" /><span>Marketplace</span>
          </button>
          <button onClick={handleLogout} className="flex items-center space-x-2 px-3 py-2 rounded-xl text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer">
            <LogOut className="w-4 h-4" /><span>Logout</span>
          </button>
        </div>
      </aside>

      <main className="flex-1 p-5 sm:p-7 max-w-5xl space-y-5">
        <h1 className="text-xl font-bold capitalize">{tab}</h1>

        {tab === "overview" && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                ["Users", stats?.counts?.users ?? "—"],
                ["Active Products", stats?.counts?.products ?? "—"],
                ["Orders", stats?.counts?.orders ?? "—"],
                ["Needs", stats?.counts?.needs ?? "—"],
              ].map(([label, val]) => (
                <div key={label} className="p-4 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700">
                  <p className="text-[11px] text-gray-400 font-semibold uppercase">{label}</p>
                  <p className="text-2xl font-extrabold mt-1">{val}</p>
                </div>
              ))}
            </div>

            <div className="bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 p-4 space-y-2">
              <p className="font-bold text-sm">Recent Orders</p>
              {stats?.recentOrders?.length ? stats.recentOrders.map((o) => (
                <div key={o._id} className="p-2.5 bg-gray-50 dark:bg-gray-700/40 rounded-xl flex justify-between items-center">
                  <div>
                    <p className="font-semibold">{o.product?.title || "Item"}</p>
                    <p className="text-[11px] text-gray-400">{o.buyer?.name} → {o.seller?.name} • ₹{o.totalPrice}</p>
                  </div>
                  <span className="px-2 py-0.5 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 rounded-full text-[10px] font-bold capitalize">{o.status}</span>
                </div>
              )) : <p className="text-gray-400">No orders yet.</p>}
            </div>
          </div>
        )}

        {tab === "users" && (
          <div className="space-y-2">
            {users.map((u) => (
              <div key={u._id} className="p-3.5 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 flex items-center justify-between gap-3">
                <div>
                  <p className="font-bold">{u.name} <span className="text-[10px] px-2 py-0.5 rounded-full bg-gray-100 dark:bg-gray-700 ml-1 uppercase">{u.role}</span></p>
                  <p className="text-[11px] text-gray-400">{u.email} • {u.isVerified ? "Verified" : "Unverified"}</p>
                </div>
                {u.role !== "admin" && (
                  <button onClick={() => handleToggleBlock(u)}
                    className={`inline-flex items-center space-x-1 px-3 py-1.5 rounded-xl font-bold cursor-pointer ${
                      u.isBlocked ? "bg-emerald-100 text-emerald-800" : "bg-red-100 text-red-700"
                    }`}>
                    {u.isBlocked ? <CheckCircle className="w-3.5 h-3.5" /> : <Ban className="w-3.5 h-3.5" />}
                    <span>{u.isBlocked ? "Unblock" : "Block"}</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === "products" && (
          <div className="space-y-2">
            {products.map((p) => (
              <div key={p._id} className="p-3.5 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 flex items-center justify-between gap-3">
                <div>
                  <p className="font-bold">{p.title}</p>
                  <p className="text-[11px] text-gray-400">{p.seller?.name || "Unknown"} • ₹{p.price} • <span className="capitalize">{p.status}</span></p>
                </div>
                {p.status !== "removed" && (
                  <button onClick={() => handleRemoveProduct(p._id)}
                    className="inline-flex items-center space-x-1 px-3 py-1.5 bg-red-100 hover:bg-red-200 text-red-700 rounded-xl font-bold cursor-pointer">
                    <Trash2 className="w-3.5 h-3.5" /><span>Remove</span>
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {tab === "orders" && (
          <div className="space-y-2">
            {orders.map((o) => (
              <div key={o._id} className="p-3.5 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 flex items-center justify-between gap-3">
                <div>
                  <p className="font-bold">{o.product?.title || "Item"}</p>
                  <p className="text-[11px] text-gray-400">Buyer: {o.buyer?.name} • Seller: {o.seller?.name} • ₹{o.totalPrice}</p>
                </div>
                <span className="px-2.5 py-1 bg-emerald-100 dark:bg-emerald-900/40 text-emerald-800 dark:text-emerald-300 rounded-full text-[10px] font-bold capitalize">{o.status}</span>
              </div>
            ))}
          </div>
        )}

        {tab === "reports" && (
          <div className="p-6 bg-white dark:bg-gray-800 rounded-2xl border border-gray-200 dark:border-gray-700 text-center text-gray-400">
            Reports moderation will be connected in Phase 4.
          </div>
        )}
      </main>
    </div>
  );
}
