"use client";

import { useMemo, useState, type FormEvent } from "react";
import {
  Bell,
  CalendarDays,
  Check,
  CheckSquare,
  ChefHat,
  ClipboardList,
  FileText,
  LayoutDashboard,
  PackageCheck,
  PhoneCall,
  Plus,
  Search,
  Send,
  Settings,
  ShoppingCart,
  Users,
  Wallet,
} from "lucide-react";
import { useApp } from "../context";
import { isFirebaseConfigured } from "../lib/firebase";
import { formatRequestedFor } from "../lib/order-fulfilment";
import { BHUNA_PACKAGE_BUNDLE, defaultOrderChecklist, SECRET_COOKS } from "../lib/package-bundles";
import { AppearanceSettings, OrderPriceFlag, PlatformFeeSettings, ProductManager, SalesMonitor } from "./AdminTools";
import { PhoneOrderPanel } from "./PhoneOrderPanel";
import { ShoppingListPanel } from "./ShoppingListPanel";
import { DayWiseSummaryPanel } from "./DayWiseSummaryPanel";
import { OrderDocumentsModal } from "./OrderDocuments";
import { OrderEditModal } from "./OrderEditModal";
import { DayWiseCustomerDelivery } from "./DayWiseCustomerDelivery";
import { CustomerFinanceReport } from "./CustomerFinanceReport";
import type { CommunityOrder } from "../types";

type AdminTab =
  | "dashboard"
  | "orders"
  | "deliverables"
  | "daywise"
  | "customer_delivery"
  | "shopping"
  | "menu"
  | "finance"
  | "settings";

const euro = (value: number) => `€${value.toFixed(2)}`;

function RingGauge({ label, badge, percent, color }: { label: string; badge: string; percent: number; color: string }) {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  const r = 34;
  const c = 2 * Math.PI * r;
  const offset = c - (clamped / 100) * c;
  return (
    <div className="ac-ring-card">
      <small style={{ fontWeight: 700, color: "#fff" }}>{label}</small>
      <span className="ac-chip" style={{ background: color, color: "#fff" }}>{badge}</span>
      <svg width="88" height="88" viewBox="0 0 88 88" aria-label={`${label}: ${clamped}%`}>
        <circle cx="44" cy="44" r={r} fill="none" stroke="rgba(255,255,255,0.1)" strokeWidth="8" />
        <circle
          cx="44"
          cy="44"
          r={r}
          fill="none"
          stroke={color}
          strokeWidth="8"
          strokeDasharray={c}
          strokeDashoffset={offset}
          strokeLinecap="round"
          transform="rotate(-90 44 44)"
        />
        <text x="44" y="49" textAnchor="middle" fill="#fff" fontSize="15" fontWeight="700">
          {clamped}%
        </text>
      </svg>
    </div>
  );
}

export function AdminCenter({
  notify,
  deliveryNode,
  demoCredentialsNode,
}: {
  notify: (message: string) => void;
  deliveryNode: React.ReactNode;
  demoCredentialsNode: React.ReactNode;
}) {
  const {
    locale,
    user,
    orders,
    ledger,
    dishes,
    sellerApplicants,
    adminAlerts,
    updatePayment,
    updateOrderStatus,
    assignCookToOrder,
    notifyCookForOrder,
    notifyClientForOrder,
    toggleOrderLineDelivered,
    toggleOrderChecklistItem,
    addExpense,
    markSellerContacted,
    approveSeller,
  } = useApp();

  const bn = locale === "bn";
  const [activeTab, setActiveTab] = useState<AdminTab>("orders");
  const [search, setSearch] = useState("");
  const [docOrder, setDocOrder] = useState<CommunityOrder | null>(null);
  const [editOrder, setEditOrder] = useState<CommunityOrder | null>(null);
  const [expense, setExpense] = useState("");
  const [amount, setAmount] = useState("");
  const [applicationError, setApplicationError] = useState("");
  const [clientNoteDraft, setClientNoteDraft] = useState<Record<string, string>>({});

  const reportLedger = isFirebaseConfigured
    ? [
        ...ledger.filter(row => row.kind === "expense"),
        ...orders.flatMap(order => [
          {
            id: `${order.id}-sale`,
            kind: "sale" as const,
            detail: `${order.code} · ${order.items.filter(l => !l.isComplimentary).map(l => l.dish.title[locale]).join(", ")}`,
            amount: order.total,
            payment: order.payment,
            cook: order.assignedCookAlias || order.items[0]?.dish.alias || "Community",
          },
          {
            id: `${order.id}-fee`,
            kind: "fee" as const,
            detail: `Service fee · ${order.code}`,
            amount: order.feeTotal,
            payment: order.payment,
            cook: order.assignedCookAlias || order.items[0]?.dish.alias || "Community",
          },
        ]),
      ]
    : ledger;

  const sales = reportLedger.filter(r => r.kind === "sale" && r.payment === "Completed").reduce((n, r) => n + r.amount, 0);
  const fees = reportLedger.filter(r => r.kind === "fee" && r.payment === "Completed").reduce((n, r) => n + r.amount, 0);
  const costs = Math.abs(reportLedger.filter(r => r.kind === "expense").reduce((n, r) => n + r.amount, 0));

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      o =>
        o.code.toLowerCase().includes(q) ||
        o.buyerName.toLowerCase().includes(q) ||
        (o.buyerPhone || "").toLowerCase().includes(q) ||
        (o.assignedCookAlias || "").toLowerCase().includes(q) ||
        o.items.some(l => l.dish.title.bn.toLowerCase().includes(q) || l.dish.title.de.toLowerCase().includes(q)),
    );
  }, [orders, search]);

  // Customer-wise summary
  const customerSummary = useMemo(() => {
    const map = new Map<string, { name: string; phone: string; count: number; total: number }>();
    for (const o of orders) {
      const key = `${o.buyerName.toLowerCase()}|${o.buyerPhone || ""}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        existing.total += o.total;
      } else {
        map.set(key, { name: o.buyerName, phone: o.buyerPhone || "—", count: 1, total: o.total });
      }
    }
    return [...map.values()].sort((a, b) => b.total - a.total);
  }, [orders]);

  // Day-wise aggregate deliverables across all orders
  const dayWiseDeliverables = useMemo(() => {
    const map = new Map<string, { orders: number; items: Map<string, { label: string; qty: number; delivered: number }> }>();
    for (const o of orders) {
      if (o.status === "cancelled") continue;
      for (const line of o.items) {
        const dateKey = line.deliveryDate || (o.requestedFor || o.date).slice(0, 10);
        const bucket = map.get(dateKey) ?? { orders: 0, items: new Map() };
        bucket.orders += 1;
        const itemKey = line.dish.title[locale];
        const existing = bucket.items.get(itemKey);
        if (existing) {
          existing.qty += line.quantity;
          if (line.delivered) existing.delivered += line.quantity;
        } else {
          bucket.items.set(itemKey, { label: itemKey, qty: line.quantity, delivered: line.delivered ? line.quantity : 0 });
        }
        map.set(dateKey, bucket);
      }
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [orders, locale]);

  // Ring metrics
  const paidCount = orders.filter(o => o.payment === "Completed").length;
  const assignedCount = orders.filter(o => Boolean(o.assignedCookId)).length;
  const allLines = orders.flatMap(o => o.items);
  const deliveredLines = allLines.filter(l => l.delivered).length;
  const pendingOrdersCount = orders.filter(o => o.status === "pending" || o.status === "accepted" || o.status === "preparing").length;

  function saveExpense(e: FormEvent) {
    e.preventDefault();
    addExpense(expense, Number(amount));
    setExpense("");
    setAmount("");
    notify(bn ? "খরচ যোগ হয়েছে।" : "Ausgabe hinzugefügt.");
  }

  const navItems: { id: AdminTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: "orders", label: bn ? "অর্ডার এন্ট্রি ও সারাংশ" : "Order Entry & Summary", icon: <ClipboardList size={17} />, badge: orders.length },
    { id: "dashboard", label: bn ? "ড্যাশবোর্ড" : "Dashboard", icon: <LayoutDashboard size={17} /> },
    { id: "deliverables", label: bn ? "ডেলিভারেবল ও চেকলিস্ট" : "Deliverables & Checklist", icon: <CheckSquare size={17} /> },
    { id: "daywise", label: bn ? "দিনভিত্তিক ডেলিভারি" : "Day-Wise Deliverables", icon: <CalendarDays size={17} />, badge: dayWiseDeliverables.length },
    { id: "customer_delivery", label: bn ? "দিনভিত্তিক গ্রাহক ডেলিভারি" : "Day-Wise Customer Delivery", icon: <Users size={17} /> },
    { id: "shopping", label: bn ? "বাজার ও উপকরণ" : "Shopping & Ingredients", icon: <ShoppingCart size={17} /> },
    { id: "menu", label: bn ? "মেনু, প্যাকেজ ও কুক" : "Menu, Bundles & Cooks", icon: <ChefHat size={17} /> },
    { id: "finance", label: bn ? "ইনভয়েস ও হিসাব" : "Invoices & Finance", icon: <Wallet size={17} /> },
    { id: "settings", label: bn ? "নোটিফিকেশন ও সেটিংস" : "Alerts & Settings", icon: <Settings size={17} />, badge: adminAlerts.length || undefined },
  ];

  return (
    <div className="ac-shell">
      {/* Dark Navy Sidebar */}
      <aside className="ac-sidebar">
        <div className="ac-brand">
          <img src="/images/musafir-traveler-logo.png" alt="Musafir" />
          <div>
            <b>{bn ? "মুসাফির অ্যাডমিন" : "Musafir Admin"}</b>
            <small>Hamburg · Community</small>
          </div>
        </div>
        {navItems.map(item => (
          <button
            key={item.id}
            type="button"
            className={`ac-nav-btn ${activeTab === item.id ? "active" : ""}`}
            onClick={() => setActiveTab(item.id)}
          >
            {item.icon}
            <span>{item.label}</span>
            {item.badge !== undefined && item.badge > 0 && <span className="ac-nav-badge">{item.badge}</span>}
          </button>
        ))}
      </aside>

      {/* Main Content */}
      <div className="ac-main">
        <header className="ac-topbar">
          <div className="ac-search">
            <Search size={15} color="#94a3b8" />
            <input
              value={search}
              onChange={e => setSearch(e.target.value)}
              placeholder={bn ? "অর্ডার কোড, গ্রাহক, কুক বা খাবার খুঁজুন…" : "Search code, client, cook, dish…"}
            />
          </div>
          <div className="ac-top-pills">
            <span className="ac-pill">
              <PackageCheck size={14} color="#10b981" />
              {pendingOrdersCount} {bn ? "চলমান" : "Active"}
            </span>
            <span className="ac-pill">
              <Bell size={14} color="#f59e0b" />
              {adminAlerts.length} {bn ? "অ্যালার্ট" : "Alerts"}
            </span>
            <span className="ac-pill">
              <b>{user?.name || "Admin"}</b>
              <span className="ac-chip ac-chip-pink">ADMIN</span>
            </span>
          </div>
        </header>

        <div className="ac-content">
          {!isFirebaseConfigured && <div className="ac-light-wrap">{demoCredentialsNode}</div>}

          {/* TAB: DASHBOARD */}
          {activeTab === "dashboard" && (
            <>
              <div className="ac-kpi-grid">
                <div className="ac-kpi"><span>{bn ? "সম্পন্ন বিক্রি" : "Completed Sales"}</span><b>{euro(sales)}</b></div>
                <div className="ac-kpi"><span>{bn ? "সার্ভিস চার্জ" : "Service Fees"}</span><b>{euro(fees)}</b></div>
                <div className="ac-kpi"><span>{bn ? "কমিউনিটি খরচ" : "Community Expenses"}</span><b>{euro(costs)}</b></div>
                <div className="ac-kpi"><span>P&amp;L</span><b style={{ color: fees - costs >= 0 ? "#6ee7b7" : "#fda4af" }}>{euro(fees - costs)}</b></div>
              </div>
              <section className="ac-card">
                <h3>{bn ? "অপারেশনাল স্ট্যাটাস" : "Operational Usage & Status"}</h3>
                <p className="ac-card-sub">{bn ? "লাইভ অর্ডার, পেমেন্ট, গোপন কুক অ্যাসাইনমেন্ট ও ডেলিভারেবল অগ্রগতি।" : "Live overview of orders, payments, secret cook assignment & deliverables."}</p>
                <div className="ac-ring-grid">
                  <RingGauge label={bn ? "পেমেন্ট সম্পন্ন" : "Orders Paid"} badge={`${paidCount}/${orders.length}`} percent={orders.length ? (paidCount / orders.length) * 100 : 0} color="#10b981" />
                  <RingGauge label={bn ? "কুক অ্যাসাইনড" : "Cooks Assigned"} badge={`${assignedCount}/${orders.length}`} percent={orders.length ? (assignedCount / orders.length) * 100 : 0} color="#0ea5e9" />
                  <RingGauge label={bn ? "ডেলিভারেবল শেষ" : "Delivered Items"} badge={`${deliveredLines}/${allLines.length}`} percent={allLines.length ? (deliveredLines / allLines.length) * 100 : 0} color="#a855f7" />
                  <RingGauge label={bn ? "কুক অ্যালার্ট" : "Alerts Sent"} badge={`${adminAlerts.length}`} percent={orders.length ? Math.min(100, (adminAlerts.length / Math.max(1, orders.length)) * 100) : 0} color="#f59e0b" />
                </div>
              </section>
            </>
          )}

          {/* TAB: ORDER ENTRY & SUMMARY (Default Tab) */}
          {activeTab === "orders" && (
            <>
              <div className="ac-light-wrap">
                <PhoneOrderPanel
                  onCreated={order => {
                    setDocOrder(order);
                    notify(bn ? `ফোন অর্ডার ${order.code} সংরক্ষিত হয়েছে।` : `Telefonbestellung ${order.code} gespeichert.`);
                  }}
                />
              </div>

              <section className="ac-card">
                <h2>{bn ? "সব অর্ডার (এডিট, কুক অ্যাসাইন ও নোটিফিকেশন)" : "All Orders (Edit, Assign Cook & Notify)"}</h2>
                <p className="ac-card-sub">
                  {bn
                    ? "কুক নির্বাচন না করলে নোটিফিকেশন পাঠানো হবে না। কুক সিলেক্ট করার পর 'কুককে জানান' বাটনে ক্লিক করুন।"
                    : "Cook notifications stay blocked until a secret cook is assigned."}
                </p>

                <div style={{ display: "grid", gap: 12 }}>
                  {filteredOrders.length === 0 ? (
                    <p className="ac-card-sub">{bn ? "কোনো অর্ডার পাওয়া যায়নি।" : "No orders found."}</p>
                  ) : (
                    filteredOrders.map(order => {
                      const hasCook = Boolean(order.assignedCookId);
                      return (
                        <article className="ac-order-item" key={order.id}>
                          <div className="ac-order-head">
                            <div>
                              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                                <b style={{ fontSize: "1rem", color: "#fff" }}>{order.code}</b>
                                {order.source === "phone" && <span className="ac-chip ac-chip-blue"><PhoneCall size={11} /> PHONE</span>}
                                <span className={`ac-chip ${hasCook ? "ac-chip-green" : "ac-chip-amber"}`}>
                                  {hasCook ? `🔒 ${order.assignedCookAlias}` : (bn ? "কুক অ্যাসাইন হয়নি" : "Unassigned")}
                                </span>
                                {order.cookNotifiedAt && (
                                  <span className="ac-chip ac-chip-pink">✓ {bn ? "কুক জানানো হয়েছে" : "Cook Notified"}</span>
                                )}
                              </div>
                              <small style={{ display: "block", color: "#cbd5e1", marginTop: 4 }}>
                                {order.buyerName} · {order.buyerPhone || "—"}{order.buyerAddress ? ` · ${order.buyerAddress}` : ""}
                              </small>
                              <div style={{ display: "grid", gap: 6, marginTop: 8, fontSize: "0.82rem", color: "#e2e8f0" }}>
                                {(() => {
                                  const byDate = new Map<string, typeof order.items>();
                                  for (const line of order.items) {
                                    const dk = line.deliveryDate || (order.requestedFor || order.date).slice(0, 10);
                                    const arr = byDate.get(dk) ?? [];
                                    arr.push(line);
                                    byDate.set(dk, arr);
                                  }
                                  return [...byDate.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([dk, dLines]) => (
                                    <div key={dk} style={{ borderLeft: "2px solid #0ea5e9", paddingLeft: 8 }}>
                                      <small style={{ display: "block", color: "#7dd3fc", fontWeight: 700, marginBottom: 2 }}>📅 {dk}</small>
                                      {dLines.map((x, idx) => (
                                        <div key={`${dk}-${x.rowId ?? x.dish.id}-${idx}`}>
                                          <b>{x.quantity} ×</b> {x.dish.title[locale]}
                                          {x.isComplimentary && <span style={{ color: "#6ee7b7", marginLeft: 6 }}>({bn ? "ফ্রি প্যাকেজ" : "Gratis"})</span>}
                                          {x.paidQuantity !== undefined && <span style={{ color: "#fcd34d", marginLeft: 6 }}>({bn ? `পেইড: ${x.paidQuantity}` : `Paid: ${x.paidQuantity}`})</span>}
                                        </div>
                                      ))}
                                    </div>
                                  ));
                                })()}
                              </div>
                              {order.requestedFor && <small style={{ display: "block", color: "#94a3b8", marginTop: 4 }}>{formatRequestedFor(order.requestedFor)}</small>}
                              {order.note && <small style={{ display: "block", color: "#fcd34d", marginTop: 4 }}>📝 {order.note}</small>}
                              <OrderPriceFlag order={order} />
                            </div>
                            <div style={{ textAlign: "right" }}>
                              <strong style={{ fontSize: "1.2rem", color: "#6ee7b7" }}>{euro(order.total)}</strong>
                              {order.packageDiscountAmount ? (
                                <small style={{ display: "block", color: "#94a3b8" }}>
                                  {bn ? "প্যাকেজ ছাড়:" : "Pkg. Disc:"} −{euro(order.packageDiscountAmount)}
                                </small>
                              ) : null}
                            </div>
                          </div>

                          <div className="ac-controls">
                            <select value={order.status} onChange={e => updateOrderStatus(order.id, e.target.value)} aria-label="Order status">
                              <option value="pending">{bn ? "অপেক্ষমাণ" : "Pending"}</option>
                              <option value="accepted">{bn ? "গ্রহণ করা হয়েছে" : "Accepted"}</option>
                              <option value="preparing">{bn ? "রান্না হচ্ছে" : "Preparing"}</option>
                              <option value="ready">{bn ? "প্রস্তুত" : "Ready"}</option>
                              <option value="completed">{bn ? "সম্পন্ন" : "Completed"}</option>
                              <option value="cancelled">{bn ? "বাতিল" : "Cancelled"}</option>
                            </select>
                            <select value={order.payment} onChange={e => updatePayment(order.id, e.target.value as CommunityOrder["payment"])} aria-label="Payment status">
                              <option value="Pending">Pending</option>
                              <option value="Completed">Completed</option>
                              <option value="Cancelled">Cancelled</option>
                            </select>
                            <select
                              value={order.assignedCookId || ""}
                              onChange={e => {
                                const cook = SECRET_COOKS.find(c => c.id === e.target.value);
                                if (cook) void assignCookToOrder(order.id, cook.id, cook.alias).then(() => notify(`${cook.alias} assigned.`));
                              }}
                              aria-label="Assign secret cook"
                            >
                              <option value="">{bn ? "কুক নির্বাচন করুন…" : "Assign cook…"}</option>
                              {SECRET_COOKS.map(c => (
                                <option key={c.id} value={c.id}>{c.alias} — {bn ? c.specialtyBn : c.specialtyDe}</option>
                              ))}
                            </select>
                            <button
                              type="button"
                              className="ac-btn ac-btn-green"
                              disabled={!hasCook}
                              onClick={() =>
                                void notifyCookForOrder(order.id).then(() => notify(bn ? "কুককে নোটিফিকেশন পাঠানো হয়েছে।" : "Cook notified!"))
                              }
                            >
                              <Send size={13} /> {bn ? "কুককে জানান" : "Notify Cook"}
                            </button>
                            <button type="button" className="ac-btn ac-btn-blue" onClick={() => setEditOrder(order)}>
                              {bn ? "এডিট" : "Edit"}
                            </button>
                            <button type="button" className="ac-btn ac-btn-pink" onClick={() => setDocOrder(order)}>
                              <FileText size={13} /> {bn ? "PDF / নোট" : "PDF / Note"}
                            </button>
                          </div>

                          {/* Client Time / Missing Item Alert */}
                          <div className="ac-controls">
                            <input
                              style={{ flex: "1 1 200px" }}
                              value={clientNoteDraft[order.id] ?? ""}
                              onChange={e => setClientNoteDraft(prev => ({ ...prev, [order.id]: e.target.value }))}
                              placeholder={bn ? "গ্রাহককে সময় বা মিসিং আইটেম বার্তা…" : "Client time / missing item alert…"}
                            />
                            <button
                              type="button"
                              className="ac-btn ac-btn-amber"
                              onClick={() => {
                                const msg = clientNoteDraft[order.id] || "";
                                if (!msg.trim()) return;
                                void notifyClientForOrder(order.id, msg).then(() => {
                                  setClientNoteDraft(prev => ({ ...prev, [order.id]: "" }));
                                  notify(bn ? "গ্রাহকের নোটিফিকেশন লগে যুক্ত হয়েছে।" : "Client alert sent.");
                                });
                              }}
                            >
                              <Bell size={13} /> {bn ? "গ্রাহককে জানান" : "Alert Client"}
                            </button>
                          </div>
                        </article>
                      );
                    })
                  )}
                </div>
              </section>

              {/* Customer-wise Summary */}
              <section className="ac-card">
                <h3 style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                  <Users size={16} /> {bn ? "গ্রাহকভিত্তিক সারাংশ" : "Customer-Wise Summary"}
                </h3>
                <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
                  {customerSummary.map(c => (
                    <div key={`${c.name}-${c.phone}`} style={{ display: "flex", justifyContent: "space-between", padding: "8px 12px", borderRadius: 10, background: "#1f2547", fontSize: "0.85rem" }}>
                      <span><b>{c.name}</b> <small style={{ color: "#94a3b8" }}>({c.phone}) · {c.count} {bn ? "অর্ডার" : "orders"}</small></span>
                      <b style={{ color: "#6ee7b7" }}>{euro(c.total)}</b>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}

          {/* TAB: DELIVERABLES & CHECKLIST */}
          {activeTab === "deliverables" && (
            <section className="ac-card">
              <h2>{bn ? "প্রতিটি অর্ডারের ডেলিভারেবল ও প্রিপারেশন চেকলিস্ট" : "Order Deliverables & Prep Checklist"}</h2>
              <p className="ac-card-sub">
                {bn ? "কোন আইটেম ডেলিভারি হয়েছে আর কোনটি বাকি—এবং টিস্যু, প্লেট, গ্লাস, মশলাসহ প্রতিটি চেকলিস্ট টিক দিন।" : "Track delivered vs pending items and tick off tissues, plates, glasses, containers & ingredients."}
              </p>
              <div style={{ display: "grid", gap: 14 }}>
                {orders.map(order => {
                  const checklistItems = defaultOrderChecklist(order.items);
                  return (
                    <div key={order.id} className="ac-order-item">
                      <div className="ac-order-head">
                        <b>{order.code} — {order.buyerName}</b>
                        <span className="ac-chip ac-chip-blue">{order.fulfilment}</span>
                      </div>
                      <div style={{ display: "grid", gap: 6 }}>
                        {order.items.map((line, idx) => (
                          <label key={`${line.rowId ?? line.dish.id}-${idx}`} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.84rem", cursor: "pointer" }}>
                            <span style={{ display: "inline-flex", alignItems: "center", gap: 8, textDecoration: line.delivered ? "line-through" : "none", opacity: line.delivered ? 0.6 : 1 }}>
                              <input type="checkbox" checked={Boolean(line.delivered)} onChange={() => void toggleOrderLineDelivered(order.id, idx)} />
                              <b>{line.quantity}×</b> {line.dish.title[locale]}
                              {line.deliveryDate && <span className="ac-chip ac-chip-amber">{line.deliveryDate}</span>}
                            </span>
                            <span className={`ac-chip ${line.delivered ? "ac-chip-green" : "ac-chip-pink"}`}>
                              {line.delivered ? (bn ? "ডেলিভারড" : "Delivered") : (bn ? "বাকি" : "Pending")}
                            </span>
                          </label>
                        ))}
                      </div>
                      <div style={{ borderTop: "1px solid rgba(255,255,255,0.08)", paddingTop: 10 }}>
                        <small style={{ color: "#94a3b8", display: "block", marginBottom: 6 }}>{bn ? "প্রস্তুতি চেকলিস্ট (টিস্যু, প্যাকিং, কোয়ালিটি):" : "Prep Checklist (tissues, packing, quality):"}</small>
                        <div style={{ display: "grid", gap: 5, gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
                          {checklistItems.map(c => (
                            <label key={c.key} style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.78rem", color: "#cbd5e1", cursor: "pointer" }}>
                              <input
                                type="checkbox"
                                checked={Boolean(order.checklist?.[c.key])}
                                onChange={() => void toggleOrderChecklistItem(order.id, c.key)}
                              />
                              {bn ? c.labelBn : c.labelDe}
                            </label>
                          ))}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div className="ac-light-wrap" style={{ marginTop: 16 }}>{deliveryNode}</div>
            </section>
          )}

          {/* TAB: DAY-WISE DELIVERABLES */}
          {activeTab === "daywise" && (
            <section className="ac-card">
              <h2>{bn ? "দিনভিত্তিক মোট ডেলিভারেবল" : "Day-Wise Total Deliverables"}</h2>
              <p className="ac-card-sub">{bn ? "নির্দিষ্ট দিনে সব অর্ডার মিলিয়ে মোট কোন খাবার ও প্যাকিং কতটি দিতে হবে।" : "Combined deliverable counts across all orders per date."}</p>
              <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))" }}>
                {dayWiseDeliverables.length === 0 ? (
                  <p className="ac-card-sub">{bn ? "কোনো ডেলিভারেবল নেই।" : "No scheduled deliverables."}</p>
                ) : (
                  dayWiseDeliverables.map(([dateKey, data]) => (
                    <div key={dateKey} className="ac-order-item">
                      <div className="ac-order-head">
                        <b>📅 {dateKey}</b>
                        <span className="ac-chip ac-chip-blue">{data.orders} rows</span>
                      </div>
                      {[...data.items.values()].map(it => (
                        <div key={it.label} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.84rem" }}>
                          <span>{it.label}</span>
                          <b>{it.delivered}/{it.qty}</b>
                        </div>
                      ))}
                    </div>
                  ))
                )}
              </div>
            </section>
          )}

          {/* TAB: DAY-WISE CUSTOMER DELIVERY SUMMARY */}
          {activeTab === "customer_delivery" && (
            <DayWiseCustomerDelivery onOpenDoc={order => setDocOrder(order)} />
          )}

          {/* TAB: SHOPPING & INGREDIENTS */}
          {activeTab === "shopping" && (
            <div className="ac-light-wrap" style={{ display: "grid", gap: 16 }}>
              <ShoppingListPanel notify={notify} />
              <DayWiseSummaryPanel notify={notify} />
            </div>
          )}

          {/* TAB: MENU, BUNDLES & COOKS */}
          {activeTab === "menu" && (
            <>
              <section className="ac-card">
                <h3>{bn ? "গোপন কুক ডিরেক্টরি (অ্যাডমিন অনলি)" : "Secret Cook Directory (Admin Only)"}</h3>
                <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", marginTop: 10 }}>
                  {SECRET_COOKS.map(c => (
                    <div key={c.id} className="ac-kpi">
                      <span>{c.alias}</span>
                      <b style={{ fontSize: "0.95rem" }}>{bn ? c.specialtyBn : c.specialtyDe}</b>
                    </div>
                  ))}
                </div>
              </section>
              <section className="ac-card">
                <h3>{bn ? "ভুনা প্যাকেজ কমপ্লিমেন্টারি রুল (প্রতি ১ কেজি, মিনিমাম ২ কেজি)" : "Bhuna Complimentary Bundle (per 1 kg, min 2 kg)"}</h3>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
                  {BHUNA_PACKAGE_BUNDLE.map(item => (
                    <span key={item.id} className="ac-chip ac-chip-green">
                      {item.qtyPerKg}× {bn ? item.nameBn : item.nameDe} ({euro(item.unitPrice)})
                    </span>
                  ))}
                </div>
              </section>
              <div className="ac-light-wrap" style={{ display: "grid", gap: 16 }}>
                <section className="application-list">
                  <div className="board-head"><h2>{bn ? "কুক হওয়ার আবেদন" : "Kochkonto-Anträge"}</h2><span>{sellerApplicants.length.toString().padStart(2, "0")}</span></div>
                  {applicationError && <p className="form-error" role="alert">{applicationError}</p>}
                  {sellerApplicants.length === 0 ? <p className="data-empty">{bn ? "নতুন কোনো আবেদন নেই।" : "Keine offenen Anträge."}</p> : sellerApplicants.map(applicant => (
                    <div className="application-row" key={applicant.uid}>
                      <div><b>{applicant.name}</b><small>{applicant.email} · {applicant.phone} · {applicant.district}</small></div>
                      {!applicant.sellerContacted ? (
                        <button className="button button-dark" onClick={async () => { setApplicationError(""); try { await markSellerContacted(applicant.uid); } catch (e) { setApplicationError(e instanceof Error ? e.message : "Failed"); } }}>{bn ? "যোগাযোগ করেছি" : "Kontaktiert"}<Check size={14} /></button>
                      ) : (
                        <button className="button button-dark" onClick={async () => { setApplicationError(""); try { await approveSeller(applicant.uid); } catch (e) { setApplicationError(e instanceof Error ? e.message : "Failed"); } }}>{bn ? "অনুমোদন" : "Freigeben"}<Check size={14} /></button>
                      )}
                    </div>
                  ))}
                </section>
                <ProductManager />
              </div>
            </>
          )}

          {/* TAB: INVOICES & FINANCE */}
          {activeTab === "finance" && (
            <div className="ac-light-wrap" style={{ display: "grid", gap: 16 }}>
              <CustomerFinanceReport onOpenDoc={order => setDocOrder(order)} />
              <SalesMonitor />
              <div className="admin-side" style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
                <section className="data-card">
                  <div className="board-head"><h2>{bn ? "মূল্য তুলনা" : "Preisvergleich"}</h2><span>{dishes.length}</span></div>
                  <div className="comparison-table">
                    <div className="comparison-head"><span>{bn ? "পদ / কিচেন" : "Gericht"}</span><span>{bn ? "মূল" : "Basis"}</span><span>Fee</span><span>{bn ? "মোট" : "Gesamt"}</span></div>
                    {dishes.map(dish => (
                      <div className="comparison-row" key={dish.id}>
                        <span><b>{dish.title[locale]}</b><small>{dish.alias}</small></span>
                        <span>{euro(dish.basePrice)}</span>
                        <span>{euro(dish.fee)}</span>
                        <strong>{euro(dish.basePrice + dish.fee)}</strong>
                      </div>
                    ))}
                  </div>
                </section>
                <section className="data-card">
                  <div className="board-head"><h2>{bn ? "খরচ যোগ করুন" : "Ausgabe erfassen"}</h2><span>€</span></div>
                  <form className="expense-form" onSubmit={saveExpense}>
                    <input value={expense} onChange={e => setExpense(e.target.value)} placeholder={bn ? "খরচের বিবরণ" : "Beschreibung"} required />
                    <input type="number" min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder="€" required />
                    <button className="button button-dark">{bn ? "যোগ" : "Speichern"}<Plus size={15} /></button>
                  </form>
                </section>
              </div>
              <section className="ledger-card">
                <div className="board-head"><h2>{bn ? "আয়-ব্যয়ের খাতা" : "Kassenbuch"}</h2><span>{reportLedger.length.toString().padStart(2, "0")}</span></div>
                {reportLedger.map(row => (
                  <div className="ledger-row" key={row.id}>
                    <span className={`ledger-dot ${row.kind}`} />
                    <span className="ledger-detail"><b>{row.detail}</b><small>{row.cook}</small></span>
                    <span>{row.payment}</span>
                    <strong className={row.kind === "expense" ? "expense-value" : ""}>{row.kind === "expense" ? "−" : "+"}{euro(Math.abs(row.amount))}</strong>
                  </div>
                ))}
              </section>
            </div>
          )}

          {/* TAB: NOTIFICATIONS & SETTINGS */}
          {activeTab === "settings" && (
            <>
              <section className="ac-card">
                <h3>{bn ? "পাঠানো নোটিফিকেশন লগ (কুক ও গ্রাহক)" : "Sent Notification Log (Cook & Client)"}</h3>
                {adminAlerts.length === 0 ? (
                  <p className="ac-card-sub">{bn ? "এখনো কোনো অ্যালার্ট পাঠানো হয়নি।" : "No alerts sent yet."}</p>
                ) : (
                  <div style={{ display: "grid", gap: 8, marginTop: 10 }}>
                    {adminAlerts.map(a => (
                      <div key={a.id} className="ac-order-item">
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                          <span className={`ac-chip ${a.target === "cook" ? "ac-chip-green" : "ac-chip-amber"}`}>
                            {a.target.toUpperCase()} · {a.orderCode}
                          </span>
                          <small style={{ color: "#94a3b8" }}>{new Date(a.createdAt).toLocaleString()}</small>
                        </div>
                        <small style={{ color: "#cbd5e1" }}>To: <b>{a.recipientLabel}</b> — {a.message}</small>
                      </div>
                    ))}
                  </div>
                )}
              </section>
              <div className="ac-light-wrap admin-tools-grid">
                <PlatformFeeSettings />
                <AppearanceSettings />
              </div>
            </>
          )}
        </div>
      </div>

      {docOrder && <OrderDocumentsModal order={docOrder} onClose={() => setDocOrder(null)} />}
      {editOrder && (
        <OrderEditModal
          order={editOrder}
          onClose={() => setEditOrder(null)}
          onSaved={() => {
            setEditOrder(null);
            notify(bn ? "অর্ডার আপডেট হয়েছে।" : "Bestellung aktualisiert.");
          }}
        />
      )}
    </div>
  );
}
