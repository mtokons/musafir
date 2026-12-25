"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Banknote, BarChart3, Building2, Calendar, CheckCircle2, CreditCard, Download, Edit3, KeyRound,
  LayoutDashboard, Mail, Package, Plus, Printer, RefreshCw, RotateCcw, Search, Shield,
  ShoppingBag, Send, Trash2, UserCheck, UserPlus, Users, Wifi, WifiOff,
} from "lucide-react";
import { doc, setDoc } from "firebase/firestore";
import { useApp } from "../context";
import { db, isFirebaseConfigured } from "../lib/firebase";
import { calculateLineTotalCents, calculateTaxCents, canUseCredit, formatEuroFromCents } from "../lib/kiosk-pricing";
import { downloadKioskCsv } from "../lib/kiosk-csv";
import { printKioskReceipt } from "../lib/kiosk-receipt";
import { deduplicateByIdempotencyKey, type KioskQueuedTx } from "../lib/kiosk-offline-db";

type KioskSubTab = "pos" | "dashboard" | "products" | "members" | "credit" | "events" | "reports" | "audit";
type PayMethod = "CASH" | "CARD" | "REVOLUT" | "PAYPAL_FF" | "PAY_LATER" | "MEMBER_CODE";

interface KioskPayConfig {
  revolutTag: string;   // e.g. "musafircafe" -> https://revolut.me/musafircafe/12.50
  paypalTag: string;    // e.g. "musafircafe" -> https://www.paypal.com/paypalme/musafircafe/12.50EUR
  iban: string;         // Optional SEPA IBAN for EPC GiroCode banking-app QR
  beneficiary: string;  // Account holder name
}

function buildEpcSepaPayload(beneficiary: string, iban: string, amountEuro: string, ref: string): string {
  const cleanIban = iban.replace(/\s+/g, "").toUpperCase();
  if (!cleanIban || !beneficiary.trim()) return "";
  return [
    "BCD", "002", "1", "SCT", "",
    beneficiary.trim().slice(0, 70),
    cleanIban,
    `EUR${amountEuro}`,
    "", "",
    ref.slice(0, 35),
  ].join("\n");
}

const qrUrl = (data: string) =>
  `https://api.qrserver.com/v1/create-qr-code/?size=180x180&margin=6&data=${encodeURIComponent(data)}`;

interface KioskProduct {
  id: string;
  sku: string;
  name: string;
  category: string;
  isWeightBased: boolean;
  pricingStepQty: number;
  purchaseCostCents: number;
  sellingPriceCents: number;
  taxRateBps: number;
  stockQty: number;
  lowStockThreshold: number;
  active: boolean;
}

interface KioskMember {
  id: string;
  memberCode: string;
  secretCode: string; // Private PIN/code known only to the member (changeable in profile)
  fullName: string;
  phone: string;
  email?: string;
  status: "ACTIVE" | "PENDING" | "SUSPENDED";
  creditEnabled: boolean;
  creditLimitCents: number;
  outstandingCents: number;
  registeredAt: string;
}

interface KioskLedger {
  id: string;
  memberId: string;
  entryType: "CREDIT_PURCHASE" | "REPAYMENT" | "REVERSAL";
  amountCents: number;
  balanceAfterCents: number;
  description: string;
  createdAt: string;
}

interface KioskEvent {
  id: string;
  name: string;
  location: string;
  status: "ACTIVE" | "CLOSED";
}

interface KioskOrder {
  id: string;
  orderNumber: string;
  idempotencyKey: string;
  eventId: string;
  eventName: string;
  cashierName: string;
  memberId?: string;
  memberCode?: string;
  memberName?: string;
  items: { productId: string; name: string; qtyLabel: string; quantity: number; lineTotalCents: number }[];
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  paymentMethod: PayMethod;
  paymentStatus: "PAID" | "PENDING_CREDIT";
  notes?: string;
  createdOffline: boolean;
  createdAt: string;
}

interface KioskExpense {
  id: string;
  eventId: string;
  category: string;
  description: string;
  amountCents: number;
  createdAt: string;
}

interface KioskAudit {
  id: string;
  actor: string;
  action: string;
  detail: string;
  createdAt: string;
}

const SEED_PRODUCTS: KioskProduct[] = [
  { id: "kp-chola", sku: "MK-CHOLA-50G", name: "Chola Bhuna", category: "Snacks", isWeightBased: true, pricingStepQty: 50, purchaseCostCents: 45, sellingPriceCents: 100, taxRateBps: 700, stockQty: 5000, lowStockThreshold: 500, active: true },
  { id: "kp-biryani", sku: "MK-BIRYANI", name: "Chicken Biryani Box", category: "Hot Food", isWeightBased: false, pricingStepQty: 1, purchaseCostCents: 450, sellingPriceCents: 850, taxRateBps: 700, stockQty: 30, lowStockThreshold: 8, active: true },
  { id: "kp-singara", sku: "MK-SINGARA", name: "Crispy Singara", category: "Snacks", isWeightBased: false, pricingStepQty: 1, purchaseCostCents: 40, sellingPriceCents: 100, taxRateBps: 700, stockQty: 60, lowStockThreshold: 12, active: true },
  { id: "kp-chai", sku: "MK-CHAI", name: "Masala Chai", category: "Drinks", isWeightBased: false, pricingStepQty: 1, purchaseCostCents: 50, sellingPriceCents: 200, taxRateBps: 1900, stockQty: 80, lowStockThreshold: 15, active: true },
  { id: "kp-water", sku: "MK-WATER", name: "Still Water 0.5L", category: "Drinks", isWeightBased: false, pricingStepQty: 1, purchaseCostCents: 25, sellingPriceCents: 100, taxRateBps: 1900, stockQty: 6, lowStockThreshold: 10, active: true },
];

const SEED_EVENTS: KioskEvent[] = [
  { id: "kev-1", name: "Hamburg Community Popup", location: "Altona, Hamburg", status: "ACTIVE" },
];

const WEIGHT_PRESETS = [50, 100, 250, 500, 1000];

const loadLS = <T,>(key: string, fallback: T): T => {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

export function MusafirKioskTab({ notify }: { notify: (msg: string) => void }) {
  const { user, locale } = useApp();
  const bn = locale === "bn";
  const isManager = user?.role === "admin";
  const cashierName = user?.name || "Musafir Staff";

  const [subTab, setSubTab] = useState<KioskSubTab>("pos");
  const [online, setOnline] = useState(true);
  const [products, setProducts] = useState<KioskProduct[]>(SEED_PRODUCTS);
  const [events, setEvents] = useState<KioskEvent[]>(SEED_EVENTS);
  const [activeEventId, setActiveEventId] = useState(SEED_EVENTS[0].id);
  const [members, setMembers] = useState<KioskMember[]>([]);
  const [ledger, setLedger] = useState<KioskLedger[]>([]);
  const [orders, setOrders] = useState<KioskOrder[]>([]);
  const [expenses, setExpenses] = useState<KioskExpense[]>([]);
  const [auditLogs, setAuditLogs] = useState<KioskAudit[]>([]);
  const [syncQueue, setSyncQueue] = useState<KioskQueuedTx[]>([]);
  const [syncing, setSyncing] = useState(false);

  // POS state
  const [catFilter, setCatFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [cart, setCart] = useState<{ product: KioskProduct; quantity: number }[]>([]);
  const [discountEuro, setDiscountEuro] = useState("0");
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PayMethod>("CASH");
  const [memberId, setMemberId] = useState("");
  const [enteredSecretCode, setEnteredSecretCode] = useState("");
  const [receiptEmail, setReceiptEmail] = useState("");
  const [lastOrder, setLastOrder] = useState<KioskOrder | null>(null);
  const [err, setErr] = useState("");
  const [payConfig, setPayConfig] = useState<KioskPayConfig>({
    revolutTag: "",
    paypalTag: "",
    iban: "",
    beneficiary: "Musafir Cafe Hamburg",
  });

  // Add / Edit Product state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pName, setPName] = useState("");
  const [pSku, setPSku] = useState("");
  const [pCat, setPCat] = useState("Snacks");
  const [pPrice, setPPrice] = useState("1.00");
  const [pCost, setPCost] = useState("0.50");
  const [pStock, setPStock] = useState("25");
  const [pWeight, setPWeight] = useState(false);
  const [pStep, setPStep] = useState("50");

  // Member state
  const [mName, setMName] = useState("");
  const [mPhone, setMPhone] = useState("");
  const [mEmail, setMEmail] = useState("");
  const [mPrivacy, setMPrivacy] = useState(true);
  const [pinDraft, setPinDraft] = useState<Record<string, string>>({});

  // Credit state
  const [cMemberId, setCMemberId] = useState("");
  const [cLimitEuro, setCLimitEuro] = useState("50");
  const [repayEuro, setRepayEuro] = useState("");
  const [repayNote, setRepayNote] = useState("");

  // Event & Expense state
  const [evName, setEvName] = useState("");
  const [evLoc, setEvLoc] = useState("");
  const [expDesc, setExpDesc] = useState("");
  const [expEuro, setExpEuro] = useState("");

  // Hydrate persisted kiosk state
  useEffect(() => {
    setProducts(loadLS("musafir-kiosk-products", SEED_PRODUCTS));
    setEvents(loadLS("musafir-kiosk-events", SEED_EVENTS));
    setMembers(loadLS("musafir-kiosk-members", []));
    setLedger(loadLS("musafir-kiosk-ledger", []));
    setOrders(loadLS("musafir-kiosk-orders", []));
    setExpenses(loadLS("musafir-kiosk-expenses", []));
    setAuditLogs(loadLS("musafir-kiosk-audit", []));
    setSyncQueue(loadLS("musafir-kiosk-sync-queue", []));
    setPayConfig(loadLS("musafir-kiosk-pay-config", { revolutTag: "", paypalTag: "", iban: "", beneficiary: "Musafir Cafe Hamburg" }));
    setOnline(typeof navigator !== "undefined" ? navigator.onLine : true);
    const goOnline = () => setOnline(true);
    const goOffline = () => setOnline(false);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    return () => {
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
    };
  }, []);

  const flushOfflineQueue = async (currentQueue?: KioskQueuedTx[]) => {
    const queue = currentQueue ?? loadLS<KioskQueuedTx[]>("musafir-kiosk-sync-queue", []);
    if (!queue.length || syncing) return;
    setSyncing(true);
    const remaining: KioskQueuedTx[] = [];
    let uploaded = 0;
    try {
      for (const item of queue) {
        try {
          if (db && isFirebaseConfigured) {
            await setDoc(doc(db, "kioskOrders", item.idempotencyKey), {
              ...(item.payload as Record<string, unknown>),
              syncedAt: new Date().toISOString(),
            });
          }
          // Uploaded successfully -> do NOT keep in remaining queue (auto-deleted from local PC!)
          uploaded += 1;
        } catch {
          remaining.push(item);
        }
      }
      save("musafir-kiosk-sync-queue", remaining, setSyncQueue);
      if (uploaded > 0) {
        notify(
          bn
            ? `✓ ${uploaded}টি অফলাইন অর্ডার সার্ভারে আপলোড হয়ে লোকাল কিউ থেকে মুছে গেছে।`
            : `✓ Auto-synced ${uploaded} offline record(s) & cleared local queue.`,
        );
      }
    } finally {
      setSyncing(false);
    }
  };

  // Automatically upload & delete local offline queue whenever connection returns
  useEffect(() => {
    if (online && syncQueue.length > 0) {
      void flushOfflineQueue(syncQueue);
    }
  }, [online]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = <T,>(key: string, val: T, setter: (v: T) => void) => {
    setter(val);
    if (typeof window !== "undefined") localStorage.setItem(key, JSON.stringify(val));
  };

  const log = (action: string, detail: string) => {
    const entry: KioskAudit = { id: `ka-${Date.now()}`, actor: `${user?.role ?? "staff"}:${cashierName}`, action, detail, createdAt: new Date().toISOString() };
    save("musafir-kiosk-audit", [entry, ...auditLogs].slice(0, 100), setAuditLogs);
  };

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter(p => p.active && (catFilter === "All" || p.category === catFilter) && (!q || p.name.toLowerCase().includes(q) || p.sku.toLowerCase().includes(q)));
  }, [products, catFilter, search]);

  const addCartItem = (product: KioskProduct, qty?: number) => {
    const addQty = qty ?? (product.isWeightBased ? product.pricingStepQty : 1);
    setCart(prev => {
      const idx = prev.findIndex(i => i.product.id === product.id);
      if (idx >= 0) return prev.map((i, k) => (k === idx ? { ...i, quantity: i.quantity + addQty } : i));
      return [...prev, { product, quantity: addQty }];
    });
  };

  const subtotalCents = cart.reduce((s, i) => s + calculateLineTotalCents(i.product.sellingPriceCents, i.product.pricingStepQty, i.quantity), 0);
  const discountCents = Math.min(subtotalCents, Math.max(0, Math.round((Number(discountEuro) || 0) * 100)));
  const totalCents = Math.max(0, subtotalCents - discountCents);

  const handleCheckout = () => {
    setErr("");
    if (!cart.length) return;
    const activeEvent = events.find(e => e.id === activeEventId) ?? events[0];
    if (!activeEvent) { setErr("Create an active event first."); return; }

    let member: KioskMember | undefined;
    const isDeferred = paymentMethod === "PAY_LATER" || paymentMethod === "MEMBER_CODE";
    if (paymentMethod === "MEMBER_CODE") {
      const code = enteredSecretCode.trim();
      if (!code) { setErr("Enter the member's secret Member Code."); return; }
      member = members.find(m => m.secretCode && m.secretCode.toLowerCase() === code.toLowerCase() && m.status === "ACTIVE");
      if (!member) { setErr("Invalid or inactive Member Code."); return; }
    } else if (paymentMethod === "PAY_LATER") {
      if (!online) { setErr("Pay Later is disabled while offline."); return; }
      member = members.find(m => m.id === memberId);
      if (!member) { setErr("Select a Musafir Club member for Pay Later."); return; }
      const check = canUseCredit({
        memberStatus: member.status,
        creditEnabled: member.creditEnabled,
        creditLimitCents: member.creditLimitCents,
        outstandingCents: member.outstandingCents,
        orderTotalCents: totalCents,
      });
      if (!check.allowed) { setErr(check.reason || "Credit not allowed."); return; }
    } else if (memberId) {
      member = members.find(m => m.id === memberId);
    }

    const orderItems = cart.map(c => ({
      productId: c.product.id,
      name: c.product.name,
      qtyLabel: c.product.isWeightBased ? `${c.quantity} g` : `${c.quantity} pcs`,
      quantity: c.quantity,
      lineTotalCents: calculateLineTotalCents(c.product.sellingPriceCents, c.product.pricingStepQty, c.quantity),
    }));
    const taxCents = cart.reduce((s, c, idx) => s + calculateTaxCents(orderItems[idx].lineTotalCents, c.product.taxRateBps), 0);
    const idempotencyKey = `mk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const order: KioskOrder = {
      id: `ko-${Date.now()}`,
      orderNumber: `MK-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${String(orders.length + 1).padStart(4, "0")}`,
      idempotencyKey,
      eventId: activeEvent.id,
      eventName: activeEvent.name,
      cashierName,
      memberId: member?.id,
      memberCode: member?.memberCode,
      memberName: member?.fullName,
      items: orderItems,
      subtotalCents,
      discountCents,
      taxCents,
      totalCents,
      paymentMethod,
      paymentStatus: isDeferred ? "PENDING_CREDIT" : "PAID",
      notes: notes.trim() || undefined,
      createdOffline: !online,
      createdAt: new Date().toISOString(),
    };

    const dedup = deduplicateByIdempotencyKey(orders, order);
    if (!dedup.accepted) { setErr("Duplicate transaction blocked."); return; }
    save("musafir-kiosk-orders", dedup.next, setOrders);

    if (!online) {
      // Offline: persist in local PC queue; auto-uploads & auto-deletes when back online
      const qItem: KioskQueuedTx = {
        idempotencyKey: order.idempotencyKey,
        payload: order,
        createdAt: order.createdAt,
        status: "QUEUED",
      };
      save("musafir-kiosk-sync-queue", [qItem, ...syncQueue], setSyncQueue);
    } else if (db && isFirebaseConfigured) {
      void setDoc(doc(db, "kioskOrders", order.idempotencyKey), {
        ...order,
        syncedAt: new Date().toISOString(),
      }).catch(() => {
        // Network dropped mid-request -> safely queue locally for auto-sync
        const qItem: KioskQueuedTx = {
          idempotencyKey: order.idempotencyKey,
          payload: order,
          createdAt: order.createdAt,
          status: "QUEUED",
        };
        save("musafir-kiosk-sync-queue", [qItem, ...loadLS<KioskQueuedTx[]>("musafir-kiosk-sync-queue", [])], setSyncQueue);
      });
    }
    save(
      "musafir-kiosk-products",
      products.map(p => {
        const used = cart.find(i => i.product.id === p.id);
        return used ? { ...p, stockQty: Math.max(0, p.stockQty - used.quantity) } : p;
      }),
      setProducts,
    );

    if (isDeferred && member) {
      const nextBal = member.outstandingCents + totalCents;
      save("musafir-kiosk-members", members.map(m => (m.id === member!.id ? { ...m, outstandingCents: nextBal } : m)), setMembers);
      save(
        "musafir-kiosk-ledger",
        [{ id: `kl-${Date.now()}`, memberId: member.id, entryType: "CREDIT_PURCHASE" as const, amountCents: totalCents, balanceAfterCents: nextBal, description: `Order ${order.orderNumber} (${paymentMethod})`, createdAt: order.createdAt }, ...ledger],
        setLedger,
      );
    }

    log("ORDER_CREATED", `${order.orderNumber} (${paymentMethod}) ${formatEuroFromCents(totalCents)}`);
    setLastOrder(order);
    setReceiptEmail(member?.email || user?.email || "");
    setCart([]);
    setDiscountEuro("0");
    setNotes("");
    setEnteredSecretCode("");
    notify(bn ? `অর্ডার ${order.orderNumber} সম্পন্ন হয়েছে।` : `Order ${order.orderNumber} completed.`);
  };

  const saveKioskProduct = (e: FormEvent) => {
    e.preventDefault();
    const payload: KioskProduct = {
      id: editingProductId || `kp-${Date.now()}`,
      sku: pSku.trim().toUpperCase(),
      name: pName.trim(),
      category: pCat,
      isWeightBased: pWeight,
      pricingStepQty: pWeight ? Math.max(1, Number(pStep) || 50) : 1,
      purchaseCostCents: Math.round((Number(pCost) || 0) * 100),
      sellingPriceCents: Math.round((Number(pPrice) || 0) * 100),
      taxRateBps: 700,
      stockQty: Math.max(0, Number(pStock) || 0),
      lowStockThreshold: pWeight ? 500 : 10,
      active: true,
    };
    if (editingProductId) {
      save("musafir-kiosk-products", products.map(p => (p.id === editingProductId ? payload : p)), setProducts);
      log("PRODUCT_UPDATED", `${payload.sku} — ${payload.name}`);
      notify(bn ? "পণ্য আপডেট হয়েছে।" : "Product updated.");
    } else {
      save("musafir-kiosk-products", [payload, ...products], setProducts);
      log("PRODUCT_ADDED", `${payload.sku} — ${payload.name}`);
      notify(bn ? "নতুন পণ্য যোগ হয়েছে।" : "Product added.");
    }
    setEditingProductId(null);
    setPName(""); setPSku(""); setPPrice("1.00"); setPCost("0.50"); setPStock("25"); setPWeight(false); setPStep("50");
  };

  const startEditProduct = (p: KioskProduct) => {
    setEditingProductId(p.id);
    setPName(p.name);
    setPSku(p.sku);
    setPCat(p.category);
    setPPrice((p.sellingPriceCents / 100).toFixed(2));
    setPCost((p.purchaseCostCents / 100).toFixed(2));
    setPStock(String(p.stockQty));
    setPWeight(p.isWeightBased);
    setPStep(String(p.pricingStepQty));
  };

  const deleteKioskProduct = (id: string) => {
    const target = products.find(p => p.id === id);
    if (!target) return;
    if (!window.confirm(bn ? `"${target.name}" মুছে ফেলবেন?` : `Delete "${target.name}"?`)) return;
    save("musafir-kiosk-products", products.filter(p => p.id !== id), setProducts);
    log("PRODUCT_DELETED", `${target.sku} — ${target.name}`);
    notify(bn ? "পণ্য মুছে ফেলা হয়েছে।" : "Product deleted.");
  };

  const addKioskMember = (e: FormEvent) => {
    e.preventDefault();
    if (!mPrivacy) return;
    const autoPin = String(Math.floor(1000 + Math.random() * 9000));
    const member: KioskMember = {
      id: `km-${Date.now()}`,
      memberCode: `MC-${String(members.length + 1).padStart(4, "0")}`,
      secretCode: autoPin,
      fullName: mName.trim(),
      phone: mPhone.trim(),
      email: mEmail.trim() || undefined,
      status: "ACTIVE",
      creditEnabled: true,
      creditLimitCents: 5000,
      outstandingCents: 0,
      registeredAt: new Date().toISOString(),
    };
    save("musafir-kiosk-members", [member, ...members], setMembers);
    log("MEMBER_REGISTERED", `${member.memberCode} — ${member.fullName}`);
    setMName(""); setMPhone(""); setMEmail("");
    setCMemberId(member.id);
    notify(`${member.fullName} → ${member.memberCode} (PIN: ${autoPin})`);
  };

  const updateMemberSecretCode = (memberIdToUpdate: string, newCode: string) => {
    const trimmed = newCode.trim();
    if (trimmed.length < 4) {
      notify(bn ? "কোড অন্তত ৪ অক্ষরের হতে হবে।" : "Member code must be at least 4 characters.");
      return;
    }
    save("musafir-kiosk-members", members.map(m => (m.id === memberIdToUpdate ? { ...m, secretCode: trimmed } : m)), setMembers);
    setPinDraft(prev => ({ ...prev, [memberIdToUpdate]: "" }));
    log("MEMBER_CODE_CHANGED", `${memberIdToUpdate}`);
    notify(bn ? "মেম্বার কোড আপডেট হয়েছে।" : "Member code updated.");
  };

  const sendOrderEmail = (o: KioskOrder) => {
    const to = receiptEmail.trim() || user?.email || "";
    const subject = encodeURIComponent(`Musafir Kiosk Receipt — ${o.orderNumber}`);
    const body = encodeURIComponent(
      [
        `Musafir Kiosk Receipt`,
        `Order: ${o.orderNumber}`,
        `Date: ${new Date(o.createdAt).toLocaleString()}`,
        `Event: ${o.eventName}`,
        `Payment: ${o.paymentMethod} (${o.paymentStatus})`,
        o.memberCode ? `Member: ${o.memberCode} (${o.memberName ?? ""})` : "",
        ``,
        `Items:`,
        ...o.items.map(i => `- ${i.name} (${i.qtyLabel}): ${formatEuroFromCents(i.lineTotalCents)}`),
        ``,
        `Total: ${formatEuroFromCents(o.totalCents)}`,
        o.notes ? `Note: ${o.notes}` : "",
      ].filter(Boolean).join("\n"),
    );
    window.location.href = `mailto:${to}?subject=${subject}&body=${body}`;
  };

  const activeTotalSales = orders.reduce((s, o) => s + o.totalCents, 0);
  const cashSales = orders.filter(o => o.paymentMethod === "CASH").reduce((s, o) => s + o.totalCents, 0);
  const cardSales = orders.filter(o => o.paymentMethod === "CARD").reduce((s, o) => s + o.totalCents, 0);
  const cashlessTransferSales = orders.filter(o => o.paymentMethod === "REVOLUT" || o.paymentMethod === "PAYPAL_FF").reduce((s, o) => s + o.totalCents, 0);
  const payLaterSales = orders.filter(o => o.paymentMethod === "PAY_LATER" || o.paymentMethod === "MEMBER_CODE").reduce((s, o) => s + o.totalCents, 0);
  const amountEuroStr = (totalCents / 100).toFixed(2);
  const revolutLink = payConfig.revolutTag.trim()
    ? `https://revolut.me/${payConfig.revolutTag.trim().replace(/^@/, "")}/${amountEuroStr}`
    : "";
  const paypalLink = payConfig.paypalTag.trim()
    ? `https://www.paypal.com/paypalme/${payConfig.paypalTag.trim().replace(/^@/, "")}/${amountEuroStr}EUR`
    : "";
  const sepaQrData = buildEpcSepaPayload(payConfig.beneficiary, payConfig.iban, amountEuroStr, "Musafir Kiosk");
  const outstandingTotal = members.reduce((s, m) => s + m.outstandingCents, 0);
  const expenseTotal = expenses.reduce((s, e) => s + e.amountCents, 0);
  const selectedCreditMember = members.find(m => m.id === cMemberId) ?? members[0];

  const allSubNav: { id: KioskSubTab; label: string; icon: typeof ShoppingBag; adminOnly?: boolean }[] = [
    { id: "pos", label: bn ? "POS বিক্রি" : "POS", icon: ShoppingBag },
    { id: "members", label: bn ? "ক্লাব সদস্য" : "Club Members", icon: Users },
    { id: "dashboard", label: bn ? "ড্যাশবোর্ড" : "Dashboard", icon: LayoutDashboard, adminOnly: true },
    { id: "products", label: bn ? "কিয়স্ক স্টক" : "Inventory", icon: Package, adminOnly: true },
    { id: "credit", label: bn ? "বাকি খাতা" : "Credit Ledger", icon: CreditCard, adminOnly: true },
    { id: "events", label: bn ? "ইভেন্ট" : "Events", icon: Calendar, adminOnly: true },
    { id: "reports", label: bn ? "রিপোর্ট" : "Reports", icon: BarChart3, adminOnly: true },
    { id: "audit", label: bn ? "সিংক ও লগ" : "Sync & Audit", icon: Shield, adminOnly: true },
  ];
  // Normal users see ONLY POS and Club Members; Admins see ALL tabs
  const subNav = isManager ? allSubNav : allSubNav.filter(item => !item.adminOnly);

  useEffect(() => {
    if (!isManager && subTab !== "pos" && subTab !== "members") {
      setSubTab("pos");
    }
  }, [isManager, subTab]);

  return (
    <main className="interior-page" style={{ maxWidth: 1380, margin: "0 auto", padding: "18px 16px 40px" }}>
      {/* Kiosk Header Bar (Shares Musafir Cafe Auth!) */}
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, background: "#14532d", color: "#fff", borderRadius: 16, padding: "14px 18px", marginBottom: 16 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: "1.2rem", color: "#fff" }}>
            {bn ? "মুসাফির কিয়স্ক — ইভেন্ট ও শপ POS" : "Musafir Kiosk — Event & Retail POS"}
          </h1>
          <small style={{ color: "#bbf7d0" }}>
            {bn ? "একই লগইন ও ক্লাব সিস্টেম · আলাদা কিয়স্ক ইনভেন্টরি" : "Same login & club system · Separate kiosk inventory"} · {cashierName} ({user?.role ?? "guest"})
          </small>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setOnline(!online)}
            style={{ display: "inline-flex", alignItems: "center", gap: 5, border: "none", borderRadius: 999, padding: "6px 12px", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer", background: online ? "rgba(255,255,255,0.18)" : "#fbbf24", color: online ? "#fff" : "#1c1917" }}
          >
            {online ? <Wifi size={13} /> : <WifiOff size={13} />}
            {online ? "ONLINE" : "OFFLINE"}
            {syncQueue.length > 0 ? ` · ${syncQueue.length} queued` : ""}
          </button>
        </div>
      </div>

      {/* Sub-Navigation */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginBottom: 18 }}>
        {subNav.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setSubTab(id)}
            className={`button ${subTab === id ? "button-dark" : "admin-secondary"}`}
            style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.8rem", padding: "8px 14px" }}
          >
            <Icon size={14} /> {label}
          </button>
        ))}
      </div>

      {/* POS CHECKOUT */}
      {subTab === "pos" && (
        <div style={{ display: "grid", gap: 18, gridTemplateColumns: "minmax(0, 1fr) minmax(300px, 370px)", alignItems: "start" }}>
          <div style={{ display: "grid", gap: 12 }}>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, background: "#fff", border: "1px solid #d6d3d1", borderRadius: 10, padding: "6px 10px", flex: "1 1 200px" }}>
                <Search size={15} color="#78716c" />
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder="Search product or SKU..." style={{ border: "none", outline: "none", width: "100%", fontSize: "0.85rem" }} />
              </div>
              {["All", "Hot Food", "Snacks", "Drinks", "Retail"].map(c => (
                <button key={c} type="button" onClick={() => setCatFilter(c)} className={`button ${catFilter === c ? "button-dark" : "admin-secondary"}`} style={{ fontSize: "0.75rem", padding: "6px 11px" }}>
                  {c}
                </button>
              ))}
            </div>
            <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fill, minmax(210px, 1fr))" }}>
              {filteredProducts.map(p => (
                <div key={p.id} style={{ background: "#fff", border: "1px solid #e7e5e4", borderRadius: 14, padding: 14, display: "flex", flexDirection: "column", justifyContent: "space-between", gap: 10 }}>
                  <div>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                      <b style={{ fontSize: "0.92rem" }}>{p.name}</b>
                      <b style={{ color: "#14532d" }}>{formatEuroFromCents(p.sellingPriceCents)}</b>
                    </div>
                    <small style={{ color: "#78716c" }}>{p.sku} · per {p.isWeightBased ? `${p.pricingStepQty} g` : "pc"} · stock: {p.stockQty}</small>
                  </div>
                  {p.isWeightBased ? (
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                      {WEIGHT_PRESETS.map(g => (
                        <button key={g} type="button" onClick={() => addCartItem(p, g)} style={{ border: "1px solid #bbf7d0", background: "#f0fdf4", color: "#14532d", borderRadius: 7, padding: "5px 8px", fontSize: "0.72rem", fontWeight: 700, cursor: "pointer" }}>
                          {g === 1000 ? "1kg" : `${g}g`}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <button type="button" onClick={() => addCartItem(p)} className="button button-dark" style={{ width: "100%", fontSize: "0.78rem" }}>
                      <Plus size={14} /> Add
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>

          <aside style={{ background: "#fff", border: "1px solid #e7e5e4", borderRadius: 16, padding: 16, display: "grid", gap: 10 }}>
            <h2 style={{ margin: 0, fontSize: "1rem", color: "#14532d" }}>Cart ({cart.length})</h2>
            {cart.length === 0 ? (
              <p style={{ color: "#a8a29e", fontSize: "0.82rem", textAlign: "center", padding: "18px 0" }}>Tap products to add</p>
            ) : (
              cart.map((item, idx) => (
                <div key={item.product.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, background: "#faf8f5", borderRadius: 10, padding: "8px 10px", fontSize: "0.82rem" }}>
                  <div style={{ flex: 1 }}>
                    <b>{item.product.name}</b>
                    <div>
                      <input type="number" min={1} value={item.quantity} onChange={e => setCart(prev => prev.map((x, i) => (i === idx ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x)))} style={{ width: 64, padding: "2px 6px", borderRadius: 6, border: "1px solid #d6d3d1", fontSize: "0.75rem" }} />
                      <span style={{ marginLeft: 4, color: "#78716c" }}>{item.product.isWeightBased ? "g" : "pcs"}</span>
                    </div>
                  </div>
                  <b style={{ color: "#14532d" }}>{formatEuroFromCents(calculateLineTotalCents(item.product.sellingPriceCents, item.product.pricingStepQty, item.quantity))}</b>
                  <button type="button" onClick={() => setCart(prev => prev.filter((_, i) => i !== idx))} className="icon-danger"><Trash2 size={14} /></button>
                </div>
              ))
            )}

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
              {([
                { id: "CASH", label: "Cash", icon: Banknote },
                { id: "CARD", label: "Card", icon: CreditCard },
                { id: "REVOLUT", label: "Revolut", icon: Building2 },
                { id: "PAYPAL_FF", label: "PayPal (F&F)", icon: Send },
                { id: "MEMBER_CODE", label: "Member Code", icon: KeyRound },
                { id: "PAY_LATER", label: "Pay Later", icon: UserCheck },
              ] as const).map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  disabled={id === "PAY_LATER" && !online}
                  onClick={() => setPaymentMethod(id)}
                  style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 5, padding: "10px 6px", borderRadius: 10, border: paymentMethod === id ? "2px solid #14532d" : "1px solid #d6d3d1", background: paymentMethod === id ? "#f0fdf4" : "#fff", color: "#14532d", fontSize: "0.78rem", fontWeight: 700, cursor: "pointer" }}
                >
                  <Icon size={15} /> {label}
                </button>
              ))}
            </div>

            {paymentMethod === "REVOLUT" && (
              <div style={{ background: "#f0f9ff", border: "1px solid #bae6fd", borderRadius: 12, padding: 12, fontSize: "0.76rem", color: "#0c4a6e", display: "grid", gap: 8, textAlign: "center" }}>
                <b>{bn ? "Revolut / ব্যাংক অ্যাপ পেমেন্ট (QR স্ক্যান করুন):" : "Revolut / Banking App Payment (Scan QR):"}</b>
                {(revolutLink || sepaQrData) ? (
                  <>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10, justifyContent: "center" }}>
                      {revolutLink && (
                        <div>
                          <img src={qrUrl(revolutLink)} alt="Revolut QR Code" style={{ width: 140, height: 140, borderRadius: 8, background: "#fff", padding: 4, border: "1px solid #cbd5e1", margin: "0 auto" }} />
                          <a href={revolutLink} target="_blank" rel="noreferrer" className="button button-dark" style={{ marginTop: 6, fontSize: "0.74rem", padding: "6px 10px" }}>
                            Open Revolut (€{amountEuroStr})
                          </a>
                        </div>
                      )}
                      {sepaQrData && (
                        <div>
                          <img src={qrUrl(sepaQrData)} alt="SEPA GiroCode QR" style={{ width: 140, height: 140, borderRadius: 8, background: "#fff", padding: 4, border: "1px solid #cbd5e1", margin: "0 auto" }} />
                          <small style={{ display: "block", marginTop: 4, fontWeight: 600 }}>SEPA Bank App QR</small>
                        </div>
                      )}
                    </div>
                    <small>{bn ? "QR স্ক্যান করলে পরিমাণ ও বিবরণ অটো বসে যাবে।" : "Scanning prefills the exact amount & bank details automatically."}</small>
                  </>
                ) : (
                  <small>{bn ? "Admin → Sync & Audit ট্যাবে গিয়ে আপনার Revolut @tag বা IBAN সেট করুন।" : "Set your Revolut @tag or IBAN in Admin → Sync & Audit to display your live QR code."}</small>
                )}
              </div>
            )}

            {paymentMethod === "PAYPAL_FF" && (
              <div style={{ background: "#f0f9ff", border: "1px solid #bae6fd", borderRadius: 12, padding: 12, fontSize: "0.76rem", color: "#0c4a6e", display: "grid", gap: 8, textAlign: "center" }}>
                <b>{bn ? "PayPal Friends & Family (QR স্ক্যান করুন):" : "PayPal Friends & Family (Scan QR):"}</b>
                {paypalLink ? (
                  <>
                    <img src={qrUrl(paypalLink)} alt="PayPal QR Code" style={{ width: 150, height: 150, borderRadius: 8, background: "#fff", padding: 4, border: "1px solid #cbd5e1", margin: "0 auto" }} />
                    <a href={paypalLink} target="_blank" rel="noreferrer" className="button button-dark" style={{ fontSize: "0.76rem", padding: "7px 12px" }}>
                      Open PayPal (€{amountEuroStr})
                    </a>
                    <small>{bn ? "লিংকে গেলে টাকার পরিমাণ আগে থেকেই লেখা থাকবে।" : "Opening the link prefills the exact EUR amount automatically."}</small>
                  </>
                ) : (
                  <small>{bn ? "Admin → Sync & Audit ট্যাবে গিয়ে আপনার PayPal.Me হ্যান্ডেল সেট করুন।" : "Set your PayPal.Me handle in Admin → Sync & Audit to display your live QR code."}</small>
                )}
              </div>
            )}

            {paymentMethod === "MEMBER_CODE" && (
              <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 10, padding: 10, display: "grid", gap: 6 }}>
                <small style={{ color: "#14532d", fontWeight: 700 }}>
                  {bn ? "ক্লাব সদস্যের গোপন কোড লিখুন (বিল সদস্যের বাকি খাতায় যোগ হবে):" : "Enter secret Member Code (bill posts pending to member):"}
                </small>
                <input
                  type="password"
                  value={enteredSecretCode}
                  onChange={e => setEnteredSecretCode(e.target.value)}
                  placeholder="Secret Member Code / PIN"
                  style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #86efac", fontSize: "0.9rem", letterSpacing: "0.1em" }}
                />
              </div>
            )}

            {paymentMethod === "PAY_LATER" && (
              <select value={memberId} onChange={e => setMemberId(e.target.value)} style={{ padding: "8px", borderRadius: 10, border: "1px solid #d6d3d1", fontSize: "0.8rem" }}>
                <option value="">Select Club Member...</option>
                {members.map(m => (
                  <option key={m.id} value={m.id}>{m.memberCode} — {m.fullName} (Avail {formatEuroFromCents(Math.max(0, m.creditLimitCents - m.outstandingCents))})</option>
                ))}
              </select>
            )}

            <div style={{ display: "flex", gap: 6 }}>
              <input type="number" min="0" step="0.5" value={discountEuro} onChange={e => setDiscountEuro(e.target.value)} placeholder="Disc €" style={{ width: 82, padding: "6px 8px", borderRadius: 8, border: "1px solid #d6d3d1", fontSize: "0.8rem" }} />
              <input value={notes} onChange={e => setNotes(e.target.value)} placeholder="Order note" style={{ flex: 1, padding: "6px 8px", borderRadius: 8, border: "1px solid #d6d3d1", fontSize: "0.8rem" }} />
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "1.05rem", fontWeight: 800, borderTop: "1px solid #e7e5e4", paddingTop: 8 }}>
              <span>Total</span><span style={{ color: "#14532d" }}>{formatEuroFromCents(totalCents)}</span>
            </div>
            {err && <p className="form-error">{err}</p>}
            <button type="button" disabled={!cart.length} onClick={handleCheckout} className="button button-dark" style={{ width: "100%", padding: "11px" }}>
              Complete Order ({paymentMethod.replace("_", " ")})
            </button>
            {lastOrder && (
              <div style={{ background: "#f0fdf4", border: "1.5px solid #16a34a", borderRadius: 12, padding: 12, display: "grid", gap: 8 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 6, color: "#14532d", fontWeight: 800, fontSize: "0.9rem" }}>
                  <CheckCircle2 size={18} /> Order Complete · {lastOrder.orderNumber}
                </div>
                <small style={{ color: "#166534" }}>
                  {formatEuroFromCents(lastOrder.totalCents)} · {lastOrder.paymentMethod} ({lastOrder.paymentStatus})
                  {lastOrder.memberCode ? ` · ${lastOrder.memberCode}` : ""}
                </small>
                <input
                  type="email"
                  value={receiptEmail}
                  onChange={e => setReceiptEmail(e.target.value)}
                  placeholder="Recipient email (optional)"
                  style={{ padding: "6px 8px", borderRadius: 8, border: "1px solid #86efac", fontSize: "0.78rem", background: "#fff" }}
                />
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                  <button
                    type="button"
                    className="button button-dark"
                    onClick={() => printKioskReceipt({ ...lastOrder, outstandingAfterCents: members.find(m => m.id === lastOrder.memberId)?.outstandingCents })}
                    style={{ fontSize: "0.75rem", padding: "7px 8px" }}
                  >
                    <Printer size={13} /> Print PDF
                  </button>
                  <button
                    type="button"
                    className="button admin-secondary"
                    onClick={() => sendOrderEmail(lastOrder)}
                    style={{ fontSize: "0.75rem", padding: "7px 8px" }}
                  >
                    <Mail size={13} /> Send Email
                  </button>
                </div>
              </div>
            )}
          </aside>
        </div>
      )}

      {/* DASHBOARD */}
      {subTab === "dashboard" && (
        <div className="metric-grid">
          <div className="metric-card"><span>Total Kiosk Sales</span><b>{formatEuroFromCents(activeTotalSales)}</b></div>
          <div className="metric-card"><span>Cash</span><b>{formatEuroFromCents(cashSales)}</b></div>
          <div className="metric-card"><span>Card (External)</span><b>{formatEuroFromCents(cardSales)}</b></div>
          <div className="metric-card"><span>Revolut / PayPal (F&amp;F)</span><b>{formatEuroFromCents(cashlessTransferSales)}</b></div>
          <div className="metric-card"><span>Pay Later / Member Code</span><b>{formatEuroFromCents(payLaterSales)}</b></div>
          <div className="metric-card"><span>Outstanding Credit</span><b>{formatEuroFromCents(outstandingTotal)}</b></div>
        </div>
      )}

      {/* PRODUCTS / SEPARATE KIOSK INVENTORY */}
      {subTab === "products" && (
        <section className="data-card">
          <h2>{bn ? "কিয়স্ক আলাদা ইনভেন্টরি ও পণ্য" : "Separate Kiosk Inventory"}</h2>
          <form onSubmit={saveKioskProduct} style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", margin: "12px 0" }}>
            <input required value={pName} onChange={e => setPName(e.target.value)} placeholder="Product Name" />
            <input required value={pSku} onChange={e => setPSku(e.target.value)} placeholder="SKU" />
            <select value={pCat} onChange={e => setPCat(e.target.value)}><option>Hot Food</option><option>Snacks</option><option>Drinks</option><option>Retail</option></select>
            <input type="number" step="0.01" value={pPrice} onChange={e => setPPrice(e.target.value)} placeholder="Sell €" />
            <input type="number" step="0.01" value={pCost} onChange={e => setPCost(e.target.value)} placeholder="Cost €" />
            <input type="number" value={pStock} onChange={e => setPStock(e.target.value)} placeholder="Stock" />
            <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: "0.8rem" }}><input type="checkbox" checked={pWeight} onChange={e => setPWeight(e.target.checked)} />Weight (g)</label>
            {pWeight && <input type="number" value={pStep} onChange={e => setPStep(e.target.value)} placeholder="Step g" />}
            <button type="submit" className="button button-dark">
              <Plus size={14} /> {editingProductId ? (bn ? "আপডেট" : "Update") : (bn ? "যোগ" : "Add")}
            </button>
            {editingProductId && (
              <button type="button" className="button admin-secondary" onClick={() => { setEditingProductId(null); setPName(""); setPSku(""); }}>
                Cancel
              </button>
            )}
          </form>
          {products.map(p => (
            <div key={p.id} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "9px 0", borderBottom: "1px solid #f5f5f4", fontSize: "0.86rem" }}>
              <span><b>{p.name}</b> <small style={{ color: "#78716c" }}>({p.sku}) · {p.category}</small></span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 10 }}>
                <span><b>{formatEuroFromCents(p.sellingPriceCents)}</b> / {p.isWeightBased ? `${p.pricingStepQty}g` : "pc"} · Stock: <b style={{ color: p.stockQty <= p.lowStockThreshold ? "#b45309" : "#14532d" }}>{p.stockQty}</b></span>
                <button type="button" className="button admin-secondary" style={{ padding: "4px 8px", fontSize: "0.75rem" }} onClick={() => startEditProduct(p)}>
                  <Edit3 size={13} /> Edit
                </button>
                <button type="button" className="icon-danger" onClick={() => deleteKioskProduct(p.id)} title="Delete product">
                  <Trash2 size={14} />
                </button>
              </span>
            </div>
          ))}
        </section>
      )}

      {/* CLUB MEMBERS */}
      {subTab === "members" && (
        <section className="data-card">
          <h2>{bn ? "মুসাফির ক্লাব সদস্য ও গোপন মেম্বার কোড" : "Musafir Club Members & Secret Code"}</h2>
          <p style={{ fontSize: "0.82rem", color: "#57534e", marginTop: 4 }}>
            {bn ? "প্রতিটি সদস্যের একটি গোপন মেম্বার কোড থাকে—এটি দিয়ে POS-এ বিল বাকি রাখা যাবে এবং সদস্য চাইলে নিজেই কোড বদলাতে পারবেন।" : "Each member has a private Member Code used to put POS bills on their pending account. Members can change their code here."}
          </p>
          <form onSubmit={addKioskMember} style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "12px 0" }}>
            <input required value={mName} onChange={e => setMName(e.target.value)} placeholder="Full Name" />
            <input required value={mPhone} onChange={e => setMPhone(e.target.value)} placeholder="Phone (+49...)" />
            <input type="email" value={mEmail} onChange={e => setMEmail(e.target.value)} placeholder="Email (optional)" />
            <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: "0.8rem" }}><input type="checkbox" checked={mPrivacy} onChange={e => setMPrivacy(e.target.checked)} />GDPR Consent *</label>
            <button type="submit" className="button button-dark"><UserPlus size={14} /> Register</button>
          </form>
          {members.length === 0 ? <p className="data-empty">No club members registered yet.</p> : members.map(m => {
            const isOwnProfile = Boolean(user?.email && m.email && user.email.toLowerCase() === m.email.toLowerCase());
            const canSeeCode = isManager || isOwnProfile;
            return (
              <div key={m.id} style={{ display: "grid", gap: 6, padding: "10px 0", borderBottom: "1px solid #f5f5f4", fontSize: "0.86rem" }}>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8 }}>
                  <span><b>{m.memberCode}</b> — {m.fullName} ({m.phone})</span>
                  <span>{m.creditEnabled ? `Limit ${formatEuroFromCents(m.creditLimitCents)}` : "Credit off"} · Due: <b style={{ color: "#b45309" }}>{formatEuroFromCents(m.outstandingCents)}</b></span>
                </div>
                {canSeeCode && (
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, background: "#faf8f5", padding: "6px 10px", borderRadius: 8 }}>
                    <span style={{ fontSize: "0.78rem" }}><KeyRound size={12} style={{ display: "inline", marginRight: 4 }} />Secret Code: <b>{m.secretCode || "—"}</b></span>
                    <input
                      type="text"
                      value={pinDraft[m.id] ?? ""}
                      onChange={e => setPinDraft(prev => ({ ...prev, [m.id]: e.target.value }))}
                      placeholder="New code (min 4)"
                      style={{ width: 140, padding: "4px 8px", borderRadius: 6, border: "1px solid #d6d3d1", fontSize: "0.78rem" }}
                    />
                    <button type="button" className="button admin-secondary" style={{ padding: "4px 10px", fontSize: "0.75rem" }} onClick={() => updateMemberSecretCode(m.id, pinDraft[m.id] ?? "")}>
                      Change Code
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {/* CREDIT LEDGER */}
      {subTab === "credit" && (
        <section className="data-card" style={{ display: "grid", gap: 12 }}>
          <h2>{bn ? "সদস্য বাকি খাতা (Immutable Ledger)" : "Member Credit & Immutable Ledger"}</h2>
          {members.length === 0 ? <p className="data-empty">Register a Musafir Club member first.</p> : (
            <>
              <select value={selectedCreditMember?.id ?? ""} onChange={e => setCMemberId(e.target.value)}>
                {members.map(m => <option key={m.id} value={m.id}>{m.memberCode} — {m.fullName}</option>)}
              </select>
              {selectedCreditMember && (
                <>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                    <span>Limit: <b>{formatEuroFromCents(selectedCreditMember.creditLimitCents)}</b></span>
                    <span>Outstanding: <b style={{ color: "#b45309" }}>{formatEuroFromCents(selectedCreditMember.outstandingCents)}</b></span>
                    <span>Available: <b style={{ color: "#14532d" }}>{formatEuroFromCents(Math.max(0, selectedCreditMember.creditLimitCents - selectedCreditMember.outstandingCents))}</b></span>
                  </div>
                  {isManager && (
                    <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                      <input type="number" step="5" value={cLimitEuro} onChange={e => setCLimitEuro(e.target.value)} style={{ width: 90 }} />
                      <button type="button" className="button button-dark" onClick={() => {
                        const cents = Math.round((Number(cLimitEuro) || 0) * 100);
                        save("musafir-kiosk-members", members.map(m => (m.id === selectedCreditMember.id ? { ...m, creditEnabled: true, creditLimitCents: cents } : m)), setMembers);
                        log("CREDIT_LIMIT", `${selectedCreditMember.memberCode} -> ${formatEuroFromCents(cents)}`);
                      }}>Enable Credit (€)</button>
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <input type="number" step="0.5" value={repayEuro} onChange={e => setRepayEuro(e.target.value)} placeholder="Repay €" style={{ width: 100 }} />
                    <input value={repayNote} onChange={e => setRepayNote(e.target.value)} placeholder="Note" style={{ flex: 1 }} />
                    <button type="button" className="button button-dark" onClick={() => {
                      const cents = Math.round((Number(repayEuro) || 0) * 100);
                      if (cents <= 0 || cents > selectedCreditMember.outstandingCents) return;
                      const nextBal = selectedCreditMember.outstandingCents - cents;
                      save("musafir-kiosk-members", members.map(m => (m.id === selectedCreditMember.id ? { ...m, outstandingCents: nextBal } : m)), setMembers);
                      save("musafir-kiosk-ledger", [{ id: `kl-${Date.now()}`, memberId: selectedCreditMember.id, entryType: "REPAYMENT" as const, amountCents: -cents, balanceAfterCents: nextBal, description: repayNote || "Repayment", createdAt: new Date().toISOString() }, ...ledger], setLedger);
                      setRepayEuro(""); setRepayNote("");
                    }}>Record Repayment</button>
                  </div>
                  {ledger.filter(l => l.memberId === selectedCreditMember.id).map(l => (
                    <div key={l.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "6px 0", borderBottom: "1px solid #f5f5f4", fontSize: "0.84rem" }}>
                      <span><b>[{l.entryType}]</b> {l.description}</span>
                      <span style={{ display: "inline-flex", gap: 8, alignItems: "center" }}>
                        <b>{formatEuroFromCents(l.amountCents)}</b> (Bal: {formatEuroFromCents(l.balanceAfterCents)})
                        {isManager && l.entryType !== "REVERSAL" && (
                          <button type="button" onClick={() => {
                            const rev = -l.amountCents;
                            const nextBal = Math.max(0, selectedCreditMember.outstandingCents + rev);
                            save("musafir-kiosk-members", members.map(m => (m.id === selectedCreditMember.id ? { ...m, outstandingCents: nextBal } : m)), setMembers);
                            save("musafir-kiosk-ledger", [{ id: `kr-${Date.now()}`, memberId: selectedCreditMember.id, entryType: "REVERSAL" as const, amountCents: rev, balanceAfterCents: nextBal, description: `Reversal of ${l.id}`, createdAt: new Date().toISOString() }, ...ledger], setLedger);
                          }} className="icon-button" title="Reverse entry"><RotateCcw size={13} /></button>
                        )}
                      </span>
                    </div>
                  ))}
                </>
              )}
            </>
          )}
        </section>
      )}

      {/* EVENTS */}
      {subTab === "events" && (
        <section className="data-card" style={{ display: "grid", gap: 12 }}>
          <h2>{bn ? "ইভেন্ট ও খরচ" : "Events & Expenses"}</h2>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input value={evName} onChange={e => setEvName(e.target.value)} placeholder="Event name" />
            <input value={evLoc} onChange={e => setEvLoc(e.target.value)} placeholder="Location" />
            <button type="button" className="button button-dark" onClick={() => {
              if (!evName.trim()) return;
              const ev: KioskEvent = { id: `kev-${Date.now()}`, name: evName.trim(), location: evLoc.trim() || "Hamburg", status: "ACTIVE" };
              save("musafir-kiosk-events", [ev, ...events], setEvents);
              setActiveEventId(ev.id);
              setEvName(""); setEvLoc("");
            }}><Plus size={14} /> Create Event</button>
          </div>
          {events.map(ev => (
            <div key={ev.id} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "8px 0", borderBottom: "1px solid #f5f5f4" }}>
              <span><b>{ev.name}</b> — {ev.location} ({ev.status})</span>
              <button type="button" className="button admin-secondary" onClick={() => setActiveEventId(ev.id)}>
                {ev.id === activeEventId ? "Active" : "Set Active"}
              </button>
            </div>
          ))}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", paddingTop: 8 }}>
            <input value={expDesc} onChange={e => setExpDesc(e.target.value)} placeholder="Expense description" />
            <input type="number" step="0.5" value={expEuro} onChange={e => setExpEuro(e.target.value)} placeholder="€" style={{ width: 90 }} />
            <button type="button" className="button button-dark" onClick={() => {
              const cents = Math.round((Number(expEuro) || 0) * 100);
              if (!expDesc.trim() || cents <= 0) return;
              save("musafir-kiosk-expenses", [{ id: `ke-${Date.now()}`, eventId: activeEventId, category: "Event", description: expDesc.trim(), amountCents: cents, createdAt: new Date().toISOString() }, ...expenses], setExpenses);
              setExpDesc(""); setExpEuro("");
            }}>Add Expense</button>
          </div>
        </section>
      )}

      {/* REPORTS & CSV */}
      {subTab === "reports" && (
        <section className="data-card" style={{ display: "grid", gap: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
            <h2>{bn ? "রিপোর্ট ও CSV এক্সপোর্ট" : "Reports & CSV Export"}</h2>
            <button type="button" className="button button-dark" onClick={() => downloadKioskCsv("musafir-kiosk-sales.csv", ["Order", "Event", "Method", "Member", "Total EUR", "Date"], orders.map(o => [o.orderNumber, o.eventName, o.paymentMethod, o.memberCode ?? "", (o.totalCents / 100).toFixed(2), o.createdAt]))}>
              <Download size={14} /> Export Sales CSV
            </button>
          </div>
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))" }}>
            <div><small>Revenue</small><b style={{ display: "block", fontSize: "1.2rem" }}>{formatEuroFromCents(activeTotalSales)}</b></div>
            <div><small>Expenses</small><b style={{ display: "block", fontSize: "1.2rem" }}>{formatEuroFromCents(expenseTotal)}</b></div>
            <div><small>Net Margin</small><b style={{ display: "block", fontSize: "1.2rem" }}>{formatEuroFromCents(activeTotalSales - expenseTotal)}</b></div>
            <div><small>Outstanding Credit</small><b style={{ display: "block", fontSize: "1.2rem" }}>{formatEuroFromCents(outstandingTotal)}</b></div>
          </div>
        </section>
      )}

      {/* AUDIT & SYNC + QR PAYMENT SETTINGS */}
      {subTab === "audit" && (
        <section className="data-card" style={{ display: "grid", gap: 14 }}>
          <div style={{ background: "#faf8f5", border: "1px solid #e7e5e4", borderRadius: 12, padding: 14, display: "grid", gap: 8 }}>
            <h3 style={{ margin: 0, fontSize: "0.95rem", color: "#14532d" }}>
              {bn ? "ক্যাশলেস QR পেমেন্ট সেটিংস (Revolut / PayPal / SEPA)" : "Cashless QR Payment Settings (Revolut / PayPal / SEPA)"}
            </h3>
            <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))" }}>
              <input value={payConfig.revolutTag} onChange={e => save("musafir-kiosk-pay-config", { ...payConfig, revolutTag: e.target.value }, setPayConfig)} placeholder="Revolut @tag (e.g. musafircafe)" />
              <input value={payConfig.paypalTag} onChange={e => save("musafir-kiosk-pay-config", { ...payConfig, paypalTag: e.target.value }, setPayConfig)} placeholder="PayPal.Me handle" />
              <input value={payConfig.iban} onChange={e => save("musafir-kiosk-pay-config", { ...payConfig, iban: e.target.value }, setPayConfig)} placeholder="SEPA IBAN (optional GiroCode QR)" />
              <input value={payConfig.beneficiary} onChange={e => save("musafir-kiosk-pay-config", { ...payConfig, beneficiary: e.target.value }, setPayConfig)} placeholder="Account holder name" />
            </div>
            <small style={{ color: "#57534e" }}>
              {bn ? "সংরক্ষিত হলে POS-এ Revolut বা PayPal সিলেক্ট করলেই অটো-অ্যামাউন্টসহ QR কোড দেখাবে।" : "Once entered, POS automatically generates scannable QR codes & app links prefilled with the exact order amount."}
            </small>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
            <div>
              <h2 style={{ margin: 0 }}>{bn ? "অডিট লগ ও অফলাইন সিংক" : "Audit Logs & Offline Sync"}</h2>
              <small style={{ color: "#57534e" }}>
                {syncQueue.length === 0
                  ? (bn ? "✓ সব ডেটা সিংক হয়ে গেছে (লোকাল কিউ খালি)।" : "✓ All offline records uploaded & cleared from local PC.")
                  : (bn ? `⏳ ${syncQueue.length}টি রেকর্ড লোকাল পিসিতে অপেক্ষমাণ — অনলাইন হলে অটো আপলোড ও ডিলিট হবে।` : `⏳ ${syncQueue.length} record(s) queued locally — will auto-upload & delete when online.`)}
              </small>
            </div>
            <button type="button" className="button button-dark" disabled={!online || syncing} onClick={() => void flushOfflineQueue()}>
              <RefreshCw size={14} /> {syncing ? "Syncing..." : `Sync & Clear Now (${syncQueue.length})`}
            </button>
          </div>
          <small style={{ color: "#92400e" }}>
            Pilot mode — verify German TSE / GoBD / DSFinV-K requirements before commercial retail operation (see <code>docs/kiosk/german-compliance-checklist.md</code>).
          </small>
          {auditLogs.map(a => (
            <div key={a.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "0.8rem", borderBottom: "1px solid #f5f5f4", padding: "5px 0" }}>
              <span><b>[{a.actor}]</b> {a.action} — {a.detail}</span>
              <span style={{ color: "#78716c" }}>{new Date(a.createdAt).toLocaleTimeString()}</span>
            </div>
          ))}
        </section>
      )}
    </main>
  );
}
