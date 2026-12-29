"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  Banknote, BarChart3, Building2, Calendar, CheckCircle2, CreditCard, Download, Edit3, Eye, EyeOff, KeyRound,
  LayoutDashboard, Lock, LogOut, Mail, Package, Plus, Printer, RefreshCw, RotateCcw, Search, Shield,
  ShoppingBag, Send, Trash2, UserCheck, UserPlus, Users, Wifi, WifiOff,
} from "lucide-react";
import { collection, doc, getDocs, setDoc } from "firebase/firestore";
import { useApp } from "../context";
import { db, isFirebaseConfigured } from "../lib/firebase";
import { calculateLineTotalCents, calculateTaxCents, canUseCredit, formatEuroFromCents } from "../lib/kiosk-pricing";
import { downloadKioskCsv } from "../lib/kiosk-csv";
import { printKioskReceipt } from "../lib/kiosk-receipt";
import { printKioskPaymentPoster } from "../lib/kiosk-payment-poster";
import { printVendorPaymentInvoice } from "../lib/kiosk-vendor-invoice";
import { matchStatementToOrders, parseStatementCsv, type ParsedStatementTx, type StatementSource } from "../lib/kiosk-statement-match";
import { deduplicateByIdempotencyKey, type KioskQueuedTx } from "../lib/kiosk-offline-db";

type KioskSubTab = "pos" | "dashboard" | "products" | "members" | "credit" | "events" | "reports" | "finance" | "audit";
type PayMethod = "CASH" | "CARD" | "REVOLUT" | "PAYPAL_FF" | "PAY_LATER" | "MEMBER_CODE";

interface KioskPayConfig {
  revolutTag: string;
  paypalEmail: string;
  paypalTag: string;
  iban: string;
  bic: string;
  correspondentBic: string;
  beneficiary: string;
  bankAddress: string;
  allowCash: boolean;
  allowCard: boolean;
  allowPayLater: boolean;
}

const DEFAULT_PAY_CONFIG: KioskPayConfig = {
  revolutTag: "",
  paypalEmail: "mhasnainn@hotmail.com",
  paypalTag: "",
  iban: "DE06 1001 0178 3172 9292 39",
  bic: "REVODEB2",
  correspondentBic: "CHASDEFX",
  beneficiary: "Muhammad Hasnain",
  bankAddress: "Revolut Bank UAB, Zweigniederlassung Deutschland, Signature Linden Palais, Unter den Linden 40, 10117, Berlin, Germany",
  allowCash: false,
  allowCard: false,
  allowPayLater: false,
};

function buildEpcSepaPayload(beneficiary: string, iban: string, bic: string, amountEuro: string, ref: string): string {
  const cleanIban = iban.replace(/\s+/g, "").toUpperCase();
  if (!cleanIban || !beneficiary.trim()) return "";
  return [
    "BCD", "002", "1", "SCT",
    bic.replace(/\s+/g, "").toUpperCase(),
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
  image?: string;
  vendor?: string; // Private internal vendor/cook name (hidden from public POS)
  batchLabel?: string; // Optional short public tag (e.g. "Batch A", "Mild", "Spicy") to distinguish similar items
  isWeightBased: boolean;
  pricingStepQty: number;
  purchaseCostCents: number;
  sellingPriceCents: number;
  taxRateBps: number;
  stockQty: number;
  lowStockThreshold: number;
  active: boolean;
}

const KIOSK_IMAGE_OPTIONS = [
  { label: "Chola Bhuna", value: "/images/kiosk-chola-bhuna.jpg" },
  { label: "Chicken Biryani", value: "/images/chicken-biryani.jpg" },
  { label: "Singara", value: "/images/menu/singara.jpg" },
  { label: "Masala Chai", value: "/images/kiosk-masala-chai.jpg" },
  { label: "Still Water 0.5L", value: "/images/kiosk-water.jpg" },
  { label: "Samosa", value: "/images/vegetable-samosa.jpg" },
  { label: "Dal Puri", value: "/images/dal-puri.jpg" },
  { label: "Patties", value: "/images/menu/patties.jpg" },
  { label: "Sandwich", value: "/images/menu/sandwich.jpg" },
  { label: "Goru Bhuna", value: "/images/menu/goru-bhuna.jpg" },
  { label: "Murgi Bhuna", value: "/images/menu/murgi-bhuna.jpg" },
  { label: "Hash Bhuna", value: "/images/menu/hash-bhuna.jpg" },
  { label: "Beef Tehari", value: "/images/menu/beef-tehari.jpg" },
  { label: "Chicken Khichuri", value: "/images/menu/chicken-khichuri.jpg" },
  { label: "Kalo Jam", value: "/images/menu/kalo-jam.jpg" },
  { label: "Saffron Kheer", value: "/images/saffron-kheer.jpg" },
];

function resolveKioskImage(p: Pick<KioskProduct, "image" | "name" | "sku" | "category">): string {
  if (p.image) return p.image;
  const text = `${p.name} ${p.sku}`.toLowerCase();
  if (/chola|ছোলা/.test(text)) return "/images/kiosk-chola-bhuna.jpg";
  if (/biryani|বিরিয়ানি/.test(text)) return "/images/chicken-biryani.jpg";
  if (/singara|সিঙ্গারা/.test(text)) return "/images/menu/singara.jpg";
  if (/samucha|samosa|সামোসা|সমুচা/.test(text)) return "/images/vegetable-samosa.jpg";
  if (/chai|tea|চা/.test(text)) return "/images/kiosk-masala-chai.jpg";
  if (/water|পানি/.test(text)) return "/images/kiosk-water.jpg";
  if (/patties|প্যাটিস/.test(text)) return "/images/menu/patties.jpg";
  if (/sandwich|স্যান্ডউইচ/.test(text)) return "/images/menu/sandwich.jpg";
  if (/tehari|তেহারি/.test(text)) return "/images/menu/beef-tehari.jpg";
  if (/khichuri|খিচুড়ি/.test(text)) return "/images/menu/chicken-khichuri.jpg";
  if (/murgi|মুরগি/.test(text)) return "/images/menu/murgi-bhuna.jpg";
  if (/hash|হাঁস/.test(text)) return "/images/menu/hash-bhuna.jpg";
  if (/goru|beef|গরু/.test(text)) return "/images/menu/goru-bhuna.jpg";
  if (/puri|পুরি/.test(text)) return "/images/dal-puri.jpg";
  if (/kheer|পায়েস/.test(text)) return "/images/saffron-kheer.jpg";
  if (/jam|মিষ্টি/.test(text)) return "/images/menu/kalo-jam.jpg";
  return "/images/dal-puri.jpg";
}

interface KioskMemberPaymentEntry {
  id: string;
  orderNumber?: string;
  type: "PURCHASE" | "REPAYMENT" | "REVERSAL";
  method: PayMethod | "REPAYMENT" | "REVERSAL";
  amountCents: number;
  balanceAfterCents: number;
  itemsSummary?: string;
  createdAt: string;
}

interface KioskMember {
  id: string;
  memberCode: string;
  secretCode: string; // Random 6-digit PIN known only to the member (changeable in profile)
  fullName: string;
  phone: string;
  email?: string;
  depositCents?: number; // Deposit paid; if 0/none, max due is strictly €50.00
  status: "ACTIVE" | "PENDING" | "SUSPENDED";
  creditEnabled: boolean;
  creditLimitCents: number;
  outstandingCents: number;
  paymentHistory?: KioskMemberPaymentEntry[];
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
  items: { productId: string; name: string; qtyLabel: string; quantity: number; lineTotalCents: number; vendor?: string; batchLabel?: string }[];
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  paymentMethod: PayMethod;
  paymentStatus: "PAID" | "AWAITING_VERIFICATION" | "PENDING_CREDIT";
  paymentRef?: string;
  paymentProofImage?: string; // Uploaded screenshot (data URL)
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

interface KioskWastageItem {
  id: string;
  date: string; // YYYY-MM-DD
  vendor: string;
  productName: string;
  type: "UNSOLD" | "WASTAGE" | "DAMAGED" | "RETURNED";
  quantity: number;
  unit: "pcs" | "g";
  valueCents: number;
  note?: string;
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
  { id: "kp-chola", sku: "MK-CHOLA-50G", name: "Chola Bhuna", category: "Snacks", image: "/images/kiosk-chola-bhuna.jpg", vendor: "RDX", isWeightBased: true, pricingStepQty: 50, purchaseCostCents: 45, sellingPriceCents: 100, taxRateBps: 700, stockQty: 5000, lowStockThreshold: 500, active: true },
  { id: "kp-samucha", sku: "MK-SAMUCHA", name: "Samucha", category: "Snacks", image: "/images/vegetable-samosa.jpg", vendor: "RDX", isWeightBased: false, pricingStepQty: 1, purchaseCostCents: 60, sellingPriceCents: 150, taxRateBps: 700, stockQty: 60, lowStockThreshold: 12, active: true },
  { id: "kp-biryani", sku: "MK-BIRYANI", name: "Chicken Biryani Box", category: "Hot Food", image: "/images/chicken-biryani.jpg", vendor: "RDX", isWeightBased: false, pricingStepQty: 1, purchaseCostCents: 450, sellingPriceCents: 850, taxRateBps: 700, stockQty: 30, lowStockThreshold: 8, active: true },
  { id: "kp-singara", sku: "MK-SINGARA", name: "Crispy Singara", category: "Snacks", image: "/images/menu/singara.jpg", vendor: "RDX", isWeightBased: false, pricingStepQty: 1, purchaseCostCents: 40, sellingPriceCents: 100, taxRateBps: 700, stockQty: 60, lowStockThreshold: 12, active: true },
  { id: "kp-chai", sku: "MK-CHAI", name: "Masala Chai", category: "Drinks", image: "/images/kiosk-masala-chai.jpg", vendor: "RDX", isWeightBased: false, pricingStepQty: 1, purchaseCostCents: 50, sellingPriceCents: 200, taxRateBps: 1900, stockQty: 80, lowStockThreshold: 15, active: true },
  { id: "kp-water", sku: "MK-WATER", name: "Still Water 0.5L", category: "Drinks", image: "/images/kiosk-water.jpg", vendor: "RDX", isWeightBased: false, pricingStepQty: 1, purchaseCostCents: 25, sellingPriceCents: 100, taxRateBps: 1900, stockQty: 6, lowStockThreshold: 10, active: true },
  { id: "kp-shahi-chola", sku: "MK-SHAHI-CHOLA", name: "Shahi Chola Bhuna", category: "Snacks", image: "/images/kiosk-chola-bhuna.jpg", vendor: "Rashed", isWeightBased: true, pricingStepQty: 50, purchaseCostCents: 45, sellingPriceCents: 100, taxRateBps: 700, stockQty: 5000, lowStockThreshold: 500, active: true },
  { id: "kp-rashed-singara", sku: "MK-DESHI-SINGARA", name: "Deshi Singara", category: "Snacks", image: "/images/menu/singara.jpg", vendor: "Rashed", isWeightBased: false, pricingStepQty: 1, purchaseCostCents: 40, sellingPriceCents: 100, taxRateBps: 700, stockQty: 60, lowStockThreshold: 12, active: true },
  { id: "kp-haidan-shomucha", sku: "MK-SPEC-SHOMUCHA", name: "Special Shomucha", category: "Snacks", image: "/images/vegetable-samosa.jpg", vendor: "Haidan", isWeightBased: false, pricingStepQty: 1, purchaseCostCents: 60, sellingPriceCents: 150, taxRateBps: 700, stockQty: 60, lowStockThreshold: 12, active: true },
  { id: "kp-haider-chola", sku: "MK-HAIDER-CHOLA", name: "Classic Chola Bhuna", category: "Snacks", image: "/images/kiosk-chola-bhuna.jpg", vendor: "Haider", isWeightBased: true, pricingStepQty: 50, purchaseCostCents: 45, sellingPriceCents: 100, taxRateBps: 700, stockQty: 5000, lowStockThreshold: 500, active: true },
];

const SEED_EVENTS: KioskEvent[] = [
  { id: "kev-1", name: "Hamburg Community Popup", location: "Altona, Hamburg", status: "ACTIVE" },
];

const WEIGHT_PRESETS = [50, 100, 150, 200, 250, 500, 1000];

const mergeWithSeedProducts = (saved: KioskProduct[]): KioskProduct[] => {
  const seedById = new Map(SEED_PRODUCTS.map(sp => [sp.id, sp]));
  const updated = saved.map(p => {
    if (!p.vendor) {
      const sp = seedById.get(p.id);
      return { ...p, vendor: sp?.vendor || "RDX" };
    }
    return p;
  });
  const existingIds = new Set(updated.map(p => p.id));
  const missing = SEED_PRODUCTS.filter(sp => !existingIds.has(sp.id));
  return missing.length > 0 ? [...updated, ...missing] : updated;
};

const loadLS = <T,>(key: string, fallback: T): T => {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
};

const WATERMARK_SVG = `url("data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="260" height="160" viewBox="0 0 260 160"><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" transform="rotate(-24 130 80)" fill="#14532d" fill-opacity="0.065" font-family="Georgia, serif" font-size="24" font-weight="700" letter-spacing="2">Musafir Cafe</text></svg>`,
)}")`;

export function MusafirKioskTab({
  notify,
  kioskOnly = false,
  onOpenAdminLogin,
}: {
  notify: (msg: string) => void;
  kioskOnly?: boolean;
  onOpenAdminLogin?: () => void;
}) {
  const { user, locale, logout } = useApp();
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
  const [paymentMethod, setPaymentMethod] = useState<PayMethod>("REVOLUT");
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [memberId, setMemberId] = useState("");
  const [enteredSecretCode, setEnteredSecretCode] = useState("");
  const [verifiedMember, setVerifiedMember] = useState<KioskMember | null>(null);
  const [verifyMsg, setVerifyMsg] = useState("");
  const [receiptEmail, setReceiptEmail] = useState("");
  const [lastOrder, setLastOrder] = useState<KioskOrder | null>(null);
  const [thankYouOrder, setThankYouOrder] = useState<KioskOrder | null>(null);
  const [closeCountdown, setCloseCountdown] = useState(3);
  const [logoFlashOut, setLogoFlashOut] = useState(false);
  const [proofRef, setProofRef] = useState("");
  const [weightProduct, setWeightProduct] = useState<KioskProduct | null>(null);
  const [customWeightInput, setCustomWeightInput] = useState("");
  const [weightErr, setWeightErr] = useState("");
  const [err, setErr] = useState("");
  const [payConfig, setPayConfig] = useState<KioskPayConfig>(DEFAULT_PAY_CONFIG);

  // Add / Edit Product state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [pName, setPName] = useState("");
  const [pSku, setPSku] = useState("");
  const [pCat, setPCat] = useState("Snacks");
  const [pImage, setPImage] = useState(KIOSK_IMAGE_OPTIONS[0].value);
  const [pVendor, setPVendor] = useState("");
  const [pBatch, setPBatch] = useState("");
  const [pPrice, setPPrice] = useState("1.00");
  const [pCost, setPCost] = useState("0.50");
  const [pStock, setPStock] = useState("25");
  const [pWeight, setPWeight] = useState(false);
  const [pStep, setPStep] = useState("50");

  // Member state
  const [mName, setMName] = useState("");
  const [mPhone, setMPhone] = useState("");
  const [mEmail, setMEmail] = useState("");
  const [mDepositEuro, setMDepositEuro] = useState("0");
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

  // Daily Reports filter (YYYY-MM-DD in local timezone; "" = All Dates)
  const toLocalDateKey = (iso: string): string => {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso.slice(0, 10);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  };
  const todayKey = toLocalDateKey(new Date().toISOString());
  const yesterdayKey = toLocalDateKey(new Date(Date.now() - 86_400_000).toISOString());
  const [reportDate, setReportDate] = useState<string>("");
  const [refreshingCloud, setRefreshingCloud] = useState(false);

  // Finance & Accounting state (persisted in localStorage)
  const [defaultCommPct, setDefaultCommPct] = useState<number>(10);
  const [vendorCommPct, setVendorCommPct] = useState<Record<string, number>>({});
  const [vendorAdjCents, setVendorAdjCents] = useState<Record<string, number>>({});
  const [vendorPayouts, setVendorPayouts] = useState<Record<string, { paidAt: string; amountCents: number }>>({});
  const [wastageItems, setWastageItems] = useState<KioskWastageItem[]>([]);
  const [wVendor, setWVendor] = useState("RDX");
  const [wProduct, setWProduct] = useState("");
  const [wType, setWType] = useState<"UNSOLD" | "WASTAGE" | "DAMAGED" | "RETURNED">("UNSOLD");
  const [wQty, setWQty] = useState("1");
  const [wUnit, setWUnit] = useState<"pcs" | "g">("pcs");
  const [wValueEuro, setWValueEuro] = useState("0");
  const [wNote, setWNote] = useState("");
  const [showOrderEditor, setShowOrderEditor] = useState(false);
  const [showReportEditor, setShowReportEditor] = useState(false);
  const [bulkFromVendor, setBulkFromVendor] = useState("__ALL__");
  const [bulkToVendor, setBulkToVendor] = useState("RDX");
  const [bulkTargetEuro, setBulkTargetEuro] = useState("");
  const [bulkProdName, setBulkProdName] = useState("");
  const [bulkProdVendor, setBulkProdVendor] = useState("RDX");
  const [bulkProdQty, setBulkProdQty] = useState("1");
  const [bulkProdUnit, setBulkProdUnit] = useState<"pcs" | "g">("pcs");
  const [bulkProdEuro, setBulkProdEuro] = useState("");
  const [bulkPayMethod, setBulkPayMethod] = useState<PayMethod>("CASH");
  const [statementTxs, setStatementTxs] = useState<ParsedStatementTx[]>([]);

  const syncOrdersFromCloud = async (quiet = false) => {
    if (!isManager || !db || !isFirebaseConfigured || !online) return;
    setRefreshingCloud(true);
    try {
      const snap = await getDocs(collection(db, "kioskOrders"));
      const cloudOrders: KioskOrder[] = [];
      snap.forEach(d => {
        const data = d.data() as KioskOrder;
        if (data && data.idempotencyKey && Array.isArray(data.items)) {
          cloudOrders.push(data);
        }
      });
      const localOrders = loadLS<KioskOrder[]>("musafir-kiosk-orders", []);
      const byKey = new Map<string, KioskOrder>();
      for (const o of localOrders) byKey.set(o.idempotencyKey || o.id, o);
      for (const o of cloudOrders) {
        const k = o.idempotencyKey || o.id;
        // Prefer cloud copy when present (it is authoritative for synced orders)
        byKey.set(k, o);
      }
      const merged = Array.from(byKey.values()).sort(
        (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      );
      save("musafir-kiosk-orders", merged, setOrders);
      if (!quiet) {
        notify(
          bn
            ? `✓ ক্লাউড থেকে ${cloudOrders.length}টি অর্ডার সিংক হয়েছে।`
            : `✓ Synced ${cloudOrders.length} order(s) from cloud.`,
        );
      }
    } catch {
      if (!quiet) notify(bn ? "ক্লাউড সিংক করা যায়নি।" : "Could not sync orders from cloud.");
    } finally {
      setRefreshingCloud(false);
    }
  };

  useEffect(() => {
    if (isManager && online) {
      void syncOrdersFromCloud(true);
    }
  }, [isManager, online]); // eslint-disable-line react-hooks/exhaustive-deps

  // Hydrate persisted kiosk state
  useEffect(() => {
    setProducts(mergeWithSeedProducts(loadLS("musafir-kiosk-products", SEED_PRODUCTS)));
    setEvents(loadLS("musafir-kiosk-events", SEED_EVENTS));
    setMembers(loadLS("musafir-kiosk-members", []));
    setLedger(loadLS("musafir-kiosk-ledger", []));
    setOrders(loadLS("musafir-kiosk-orders", []));
    setExpenses(loadLS("musafir-kiosk-expenses", []));
    setAuditLogs(loadLS("musafir-kiosk-audit", []));
    setSyncQueue(loadLS("musafir-kiosk-sync-queue", []));
    setDefaultCommPct(loadLS<number>("musafir-kiosk-default-comm-pct", 10));
    setVendorCommPct(loadLS<Record<string, number>>("musafir-kiosk-vendor-comm-pct", {}));
    setVendorAdjCents(loadLS<Record<string, number>>("musafir-kiosk-vendor-adj-cents", {}));
    setVendorPayouts(loadLS<Record<string, { paidAt: string; amountCents: number }>>("musafir-kiosk-vendor-payouts", {}));
    setWastageItems(loadLS<KioskWastageItem[]>("musafir-kiosk-wastage", []));
    const savedCfg = loadLS<Partial<KioskPayConfig>>("musafir-kiosk-pay-config", {});
    setPayConfig({
      ...DEFAULT_PAY_CONFIG,
      ...savedCfg,
      iban: savedCfg.iban || DEFAULT_PAY_CONFIG.iban,
      bic: savedCfg.bic || DEFAULT_PAY_CONFIG.bic,
      beneficiary: savedCfg.beneficiary || DEFAULT_PAY_CONFIG.beneficiary,
      paypalEmail: savedCfg.paypalEmail || DEFAULT_PAY_CONFIG.paypalEmail,
      correspondentBic: savedCfg.correspondentBic || DEFAULT_PAY_CONFIG.correspondentBic,
      bankAddress: savedCfg.bankAddress || DEFAULT_PAY_CONFIG.bankAddress,
    });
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
    if (typeof window !== "undefined") {
      try {
        localStorage.setItem(key, JSON.stringify(val));
      } catch {
        // Storage quota exceeded (e.g. large base64 screenshot) — keep in-memory state intact
        if (key === "musafir-kiosk-orders" && Array.isArray(val)) {
          try {
            const stripped = val.map((item, idx) =>
              idx > 1 && item && typeof item === "object" && "paymentProofImage" in item
                ? { ...(item as Record<string, unknown>), paymentProofImage: undefined }
                : item,
            );
            localStorage.setItem(key, JSON.stringify(stripped));
          } catch {
            // Ignore secondary storage error so checkout never breaks
          }
        }
      }
    }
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

  const openWeightModal = (product: KioskProduct) => {
    setWeightProduct(product);
    setCustomWeightInput(String(product.pricingStepQty));
    setWeightErr("");
  };

  const confirmWeightAdd = (e?: FormEvent) => {
    if (e) e.preventDefault();
    if (!weightProduct) return;
    const minGrams = weightProduct.pricingStepQty;
    const grams = Math.round(Number(customWeightInput));
    if (!Number.isFinite(grams) || grams < minGrams) {
      setWeightErr(
        bn
          ? `সর্বনিম্ন অর্ডার ${minGrams} গ্রাম (${formatEuroFromCents(weightProduct.sellingPriceCents)})।`
          : `Minimum order is ${minGrams} g (${formatEuroFromCents(weightProduct.sellingPriceCents)}).`,
      );
      return;
    }
    addCartItem(weightProduct, grams);
    setWeightProduct(null);
    setCustomWeightInput("");
    setWeightErr("");
  };

  const subtotalCents = cart.reduce((s, i) => s + calculateLineTotalCents(i.product.sellingPriceCents, i.product.pricingStepQty, i.quantity), 0);
  const discountCents = Math.min(subtotalCents, Math.max(0, Math.round((Number(discountEuro) || 0) * 100)));
  const totalCents = Math.max(0, subtotalCents - discountCents);

  const resetGalleryForNextOrder = () => {
    setThankYouOrder(null);
    setLogoFlashOut(false);
    setCloseCountdown(3);
    setLastOrder(null);
    setCart([]);
    setCatFilter("All");
    setSearch("");
    setDiscountEuro("0");
    setNotes("");
    setEnteredSecretCode("");
    setVerifiedMember(null);
    setVerifyMsg("");
    setProofRef("");
    setErr("");
    setPayModalOpen(false);
    setProducts(mergeWithSeedProducts(loadLS("musafir-kiosk-products", SEED_PRODUCTS)));
  };

  // Auto-close Thank You screen after 3s with animated Musafir Cafe logo flash-out
  useEffect(() => {
    if (!thankYouOrder) return;
    setCloseCountdown(3);
    setLogoFlashOut(false);
    const tick = window.setInterval(() => {
      setCloseCountdown(prev => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    const startFlash = window.setTimeout(() => {
      setLogoFlashOut(true);
    }, 3000);
    const finishClose = window.setTimeout(() => {
      resetGalleryForNextOrder();
    }, 3850);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(startFlash);
      window.clearTimeout(finishClose);
    };
  }, [thankYouOrder]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleCheckout = () => {
    setErr("");
    if (!cart.length) {
      setErr(bn ? "আপনার কার্ট খালি। আগে খাবার যোগ করুন।" : "Your cart is empty. Please add an item first.");
      return;
    }
    try {
      const activeEvent = events.find(e => e.id === activeEventId) ?? events[0];
      if (!activeEvent) { setErr("Create an active event first."); return; }

      let member: KioskMember | undefined;
      const isDeferred = paymentMethod === "PAY_LATER" || paymentMethod === "MEMBER_CODE";
      if (paymentMethod === "MEMBER_CODE") {
        if (!verifiedMember) {
          const msg = bn
            ? "অর্ডার নিশ্চিত করার আগে ৬ সংখ্যার মেম্বার PIN লিখে 'যাচাই করুন' বাটনে ক্লিক করুন।"
            : "Please enter your 6-digit Member PIN and click 'Verify Code' before confirming.";
          setErr(msg);
          notify(msg);
          return;
        }
        member = members.find(m => m.id === verifiedMember.id && m.status === "ACTIVE");
        if (!member) { setErr("Invalid or inactive Member Code."); return; }
        const effectiveLimitCents = Math.max(5000, member.depositCents ?? 0, member.creditLimitCents);
        if (member.outstandingCents + totalCents > effectiveLimitCents) {
          setErr(
            bn
              ? `বাকি সীমা অতিক্রম করেছে! সর্বোচ্চ বাকি সীমা ${formatEuroFromCents(effectiveLimitCents)}।`
              : `Credit limit exceeded! Max allowed due is ${formatEuroFromCents(effectiveLimitCents)}.`,
          );
          return;
        }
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

      const orderItems = cart.map(c => {
        const safeQty = Math.max(1, Math.round(Number(c.quantity) || 1));
        return {
          productId: c.product.id,
          name: c.product.name,
          qtyLabel: c.product.isWeightBased ? `${safeQty} g` : `${safeQty} pcs`,
          quantity: safeQty,
          lineTotalCents: calculateLineTotalCents(c.product.sellingPriceCents, c.product.pricingStepQty, safeQty),
          ...(c.product.vendor ? { vendor: c.product.vendor } : {}),
          ...(c.product.batchLabel ? { batchLabel: c.product.batchLabel } : {}),
        };
      });
      const taxCents = cart.reduce((s, c, idx) => s + calculateTaxCents(orderItems[idx].lineTotalCents, c.product.taxRateBps), 0);
      const idempotencyKey = `mk-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const isBankOrPaypal = paymentMethod === "REVOLUT" || paymentMethod === "PAYPAL_FF";
      const order: KioskOrder = {
        id: `ko-${Date.now()}`,
        orderNumber: `MK-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${String(orders.length + 1).padStart(4, "0")}`,
        idempotencyKey,
        eventId: activeEvent.id,
        eventName: activeEvent.name,
        cashierName,
        ...(member?.id ? { memberId: member.id } : {}),
        ...(member?.memberCode ? { memberCode: member.memberCode } : {}),
        ...(member?.fullName ? { memberName: member.fullName } : {}),
        items: orderItems,
        subtotalCents,
        discountCents,
        taxCents,
        totalCents,
        paymentMethod,
        paymentStatus: isDeferred ? "PENDING_CREDIT" : isBankOrPaypal ? "AWAITING_VERIFICATION" : "PAID",
        ...(proofRef.trim() ? { paymentRef: proofRef.trim() } : {}),
        ...(notes.trim() ? { notes: notes.trim() } : {}),
        createdOffline: !online,
        createdAt: new Date().toISOString(),
      };

      const dedup = deduplicateByIdempotencyKey(orders, order);
      if (!dedup.accepted) { setErr("Duplicate transaction blocked."); return; }
      save("musafir-kiosk-orders", dedup.next, setOrders);

      const cleanFirestorePayload = JSON.parse(JSON.stringify(order)) as Record<string, unknown>;
      if (!online) {
        const qItem: KioskQueuedTx = {
          idempotencyKey: order.idempotencyKey,
          payload: cleanFirestorePayload,
          createdAt: order.createdAt,
          status: "QUEUED",
        };
        save("musafir-kiosk-sync-queue", [qItem, ...syncQueue], setSyncQueue);
      } else if (db && isFirebaseConfigured) {
        void setDoc(doc(db, "kioskOrders", order.idempotencyKey), {
          ...cleanFirestorePayload,
          syncedAt: new Date().toISOString(),
        }).catch(() => {
          const qItem: KioskQueuedTx = {
            idempotencyKey: order.idempotencyKey,
            payload: cleanFirestorePayload,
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
          return used ? { ...p, stockQty: Math.max(0, p.stockQty - Math.max(1, Math.round(Number(used.quantity) || 1))) } : p;
        }),
        setProducts,
      );

      if (isDeferred && member) {
        const nextBal = member.outstandingCents + totalCents;
        const itemsSummary = orderItems.map(i => `${i.name} (${i.qtyLabel})`).join(", ");
        const histEntry: KioskMemberPaymentEntry = {
          id: `mph-${Date.now()}`,
          orderNumber: order.orderNumber,
          type: "PURCHASE",
          method: paymentMethod,
          amountCents: totalCents,
          balanceAfterCents: nextBal,
          itemsSummary,
          createdAt: order.createdAt,
        };
        save(
          "musafir-kiosk-members",
          members.map(m =>
            m.id === member!.id
              ? { ...m, outstandingCents: nextBal, paymentHistory: [histEntry, ...(m.paymentHistory ?? [])] }
              : m,
          ),
          setMembers,
        );
        save(
          "musafir-kiosk-ledger",
          [{ id: `kl-${Date.now()}`, memberId: member.id, entryType: "CREDIT_PURCHASE" as const, amountCents: totalCents, balanceAfterCents: nextBal, description: `Order ${order.orderNumber} (${paymentMethod}) — ${itemsSummary}`, createdAt: order.createdAt }, ...ledger],
          setLedger,
        );
      }

      log("ORDER_CREATED", `${order.orderNumber} (${paymentMethod}) ${formatEuroFromCents(totalCents)}`);
      setLastOrder(order);
      setThankYouOrder(order);
      setReceiptEmail(member?.email || user?.email || "");
      setCart([]);
      setDiscountEuro("0");
      setNotes("");
      setEnteredSecretCode("");
      setVerifiedMember(null);
      setVerifyMsg("");
      setProofRef("");
      setPayModalOpen(false);
      notify(bn ? `✓ অর্ডার ${order.orderNumber} সম্পন্ন হয়েছে।` : `✓ Order ${order.orderNumber} completed.`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : "Could not complete order.";
      const fullMsg = bn ? `অর্ডার সম্পন্ন করা যায়নি: ${msg}` : `Could not complete order: ${msg}`;
      setErr(fullMsg);
      notify(fullMsg);
    }
  };

  const verifyMemberCode = () => {
    setErr("");
    setVerifyMsg("");
    const code = enteredSecretCode.trim();
    if (!/^\d{6}$/.test(code)) {
      const msg = bn ? "৬ সংখ্যার সঠিক মেম্বার PIN লিখুন।" : "Please enter a valid 6-digit Member Code PIN.";
      setVerifiedMember(null);
      setErr(msg);
      notify(msg);
      return;
    }
    const found = members.find(m => m.secretCode === code && m.status === "ACTIVE");
    if (!found) {
      const msg = bn ? "কোড মেলেনি বা সদস্য নিষ্ক্রিয়।" : "Member Code not found or inactive.";
      setVerifiedMember(null);
      setErr(msg);
      notify(msg);
      return;
    }
    const effectiveLimitCents = Math.max(5000, found.depositCents ?? 0, found.creditLimitCents);
    if (found.outstandingCents + totalCents > effectiveLimitCents) {
      const msg = bn
        ? `বাকি সীমা অতিক্রম করেছে! সর্বোচ্চ বাকি সীমা ${formatEuroFromCents(effectiveLimitCents)}।`
        : `Credit limit exceeded! Max allowed due is ${formatEuroFromCents(effectiveLimitCents)}.`;
      setVerifiedMember(null);
      setErr(msg);
      notify(msg);
      return;
    }
    setVerifiedMember(found);
    setVerifyMsg(bn ? "✓ সদস্য যাচাই সম্পন্ন হয়েছে!" : "✓ Member verified!");
    notify(bn ? `✓ ${found.fullName} যাচাই হয়েছে!` : `✓ Verified: ${found.fullName}`);
  };

  const syncOrderToCloud = (order: KioskOrder) => {
    const fs = db;
    if (fs && isFirebaseConfigured && online) {
      const cleanPayload = JSON.parse(JSON.stringify(order)) as Record<string, unknown>;
      void setDoc(doc(fs, "kioskOrders", order.idempotencyKey), {
        ...cleanPayload,
        syncedAt: new Date().toISOString(),
      }).catch(() => {});
    }
  };

  const saveOriginalBackupIfMissing = () => {
    if (typeof window === "undefined") return;
    try {
      if (!localStorage.getItem("musafir-kiosk-orders-original-backup")) {
        localStorage.setItem("musafir-kiosk-orders-original-backup", JSON.stringify(orders));
      }
    } catch {
      // ignore storage errors
    }
  };

  const restoreOriginalOrders = () => {
    if (typeof window === "undefined") return;
    const raw = localStorage.getItem("musafir-kiosk-orders-original-backup");
    if (!raw) {
      notify(bn ? "কোনো পূর্বের ব্যাকআপ পাওয়া যায়নি। 'Sync Cloud' চাপুন।" : "No original backup found yet. Click 'Sync Cloud' to reload from Firestore.");
      return;
    }
    if (!window.confirm(bn ? "সব Qty এবং মূল্য আগের আসল অবস্থায় ফিরিয়ে আনবেন?" : "Restore all order quantities and amounts back to the original backup before editing?")) return;
    try {
      const orig = JSON.parse(raw) as KioskOrder[];
      if (Array.isArray(orig) && orig.length > 0) {
        save("musafir-kiosk-orders", orig, setOrders);
        orig.forEach(o => syncOrderToCloud(o));
        log("ORDERS_RESTORED_BACKUP", `${orig.length} orders restored`);
        notify(bn ? `✓ ${orig.length}টি অর্ডার আসল অবস্থায় ফিরে এসেছে।` : `✓ Restored ${orig.length} original order(s).`);
      }
    } catch {
      notify(bn ? "ব্যাকআপ রিস্টোর করা যায়নি।" : "Could not restore backup.");
    }
  };

  const updateOrderLineItem = (
    orderId: string,
    itemIdx: number,
    patch: { name?: string; vendor?: string; quantity?: number; lineTotalCents?: number },
  ) => {
    saveOriginalBackupIfMissing();
    const updated = orders.map(o => {
      if (o.id !== orderId) return o;
      const nextItems = o.items.map((it, i) => {
        if (i !== itemIdx) return it;
        const unit = it.qtyLabel?.endsWith("g") ? "g" : "pcs";
        const nextQty = patch.quantity !== undefined ? Math.max(1, Math.round(patch.quantity)) : it.quantity;
        let nextLineTotal = it.lineTotalCents;
        if (patch.lineTotalCents !== undefined) {
          nextLineTotal = Math.max(0, Math.round(patch.lineTotalCents));
        } else if (patch.quantity !== undefined) {
          const pMatch = products.find(p => p.id === it.productId);
          if (pMatch) {
            nextLineTotal = calculateLineTotalCents(pMatch.sellingPriceCents, pMatch.pricingStepQty, nextQty);
          } else if (it.quantity > 0) {
            nextLineTotal = Math.round((it.lineTotalCents * nextQty) / it.quantity);
          }
        }
        return {
          ...it,
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.vendor !== undefined ? { vendor: patch.vendor } : {}),
          quantity: nextQty,
          qtyLabel: `${nextQty} ${unit}`,
          lineTotalCents: nextLineTotal,
        };
      });
      const nextSub = nextItems.reduce((s, it) => s + (Number(it.lineTotalCents) || 0), 0);
      const nextDisc = Math.min(nextSub, Math.max(0, Number(o.discountCents) || 0));
      const nextOrder: KioskOrder = {
        ...o,
        items: nextItems,
        subtotalCents: nextSub,
        discountCents: nextDisc,
        totalCents: Math.max(0, nextSub - nextDisc),
      };
      syncOrderToCloud(nextOrder);
      return nextOrder;
    });
    save("musafir-kiosk-orders", updated, setOrders);
    log("SALES_LINE_EDITED", `Order ${orderId} item #${itemIdx + 1}`);
  };

  const deleteOrderLineItem = (orderId: string, itemIdx: number) => {
    const target = orders.find(o => o.id === orderId);
    if (!target || !target.items[itemIdx]) return;
    if (!window.confirm(bn ? `"${target.items[itemIdx].name}" লাইনটি মুছে ফেলবেন?` : `Remove "${target.items[itemIdx].name}" from ${target.orderNumber}?`)) return;
    const nextOrders = orders.map(o => {
      if (o.id !== orderId) return o;
      const nextItems = o.items.filter((_, i) => i !== itemIdx);
      const nextSub = nextItems.reduce((s, it) => s + (Number(it.lineTotalCents) || 0), 0);
      const nextDisc = Math.min(nextSub, Math.max(0, Number(o.discountCents) || 0));
      const nextOrder: KioskOrder = {
        ...o,
        items: nextItems,
        subtotalCents: nextSub,
        discountCents: nextDisc,
        totalCents: Math.max(0, nextSub - nextDisc),
      };
      syncOrderToCloud(nextOrder);
      return nextOrder;
    });
    save("musafir-kiosk-orders", nextOrders, setOrders);
    log("SALES_LINE_REMOVED", `${target.orderNumber} item #${itemIdx + 1}`);
    notify(bn ? "✓ লাইনটি মুছে সব টেবিল আপডেট করা হয়েছে।" : "✓ Line removed & all tables updated.");
  };

  const markOrderVerifiedPaid = (orderId: string) => {
    const nextOrders = orders.map(o => (o.id === orderId ? { ...o, paymentStatus: "PAID" as const } : o));
    save("musafir-kiosk-orders", nextOrders, setOrders);
    const updated = nextOrders.find(o => o.id === orderId);
    if (updated && db && isFirebaseConfigured && online) {
      const cleanPayload = JSON.parse(JSON.stringify(updated)) as Record<string, unknown>;
      void setDoc(doc(db, "kioskOrders", updated.idempotencyKey), {
        ...cleanPayload,
        syncedAt: new Date().toISOString(),
      }).catch(() => {});
    }
    log("PAYMENT_VERIFIED", orderId);
    notify(bn ? "✓ পেমেন্ট ভেরিফাই ও PAID হিসেবে চিহ্নিত হয়েছে।" : "✓ Payment verified & marked PAID.");
  };

  const confirmMultipleOrdersPaid = (orderIds: string[]) => {
    if (!orderIds.length) return;
    const idSet = new Set(orderIds);
    const nextOrders = orders.map(o => (idSet.has(o.id) ? { ...o, paymentStatus: "PAID" as const } : o));
    save("musafir-kiosk-orders", nextOrders, setOrders);
    const fs = db;
    if (fs && isFirebaseConfigured && online) {
      nextOrders.filter(o => idSet.has(o.id)).forEach(updated => {
        const cleanPayload = JSON.parse(JSON.stringify(updated)) as Record<string, unknown>;
        void setDoc(doc(fs, "kioskOrders", updated.idempotencyKey), {
          ...cleanPayload,
          syncedAt: new Date().toISOString(),
        }).catch(() => {});
      });
    }
    log("PAYMENT_BATCH_VERIFIED", `${orderIds.length} orders`);
    notify(bn ? `✓ ${orderIds.length}টি অর্ডার PAID হিসেবে নিশ্চিত হয়েছে।` : `✓ Confirmed ${orderIds.length} matched order(s) PAID.`);
  };

  const handleStatementFile = async (file: File | undefined, source: StatementSource) => {
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = parseStatementCsv(text, source);
      if (!parsed.length) {
        notify(
          bn
            ? `${source} CSV-তে কোনো প্রাপ্ত EUR পেমেন্ট পাওয়া যায়নি।`
            : `No incoming EUR payments found in ${source} CSV.`,
        );
        return;
      }
      setStatementTxs(prev => [...parsed, ...prev.filter(x => x.source !== source)]);
      notify(
        bn
          ? `✓ ${source} CSV থেকে ${parsed.length}টি পেমেন্ট লোড হয়েছে।`
          : `✓ Imported ${parsed.length} incoming EUR payment(s) from ${source} CSV.`,
      );
    } catch {
      notify(bn ? "CSV ফাইল পড়া যায়নি।" : "Could not read CSV file.");
    }
  };

  const buildOrderBillQrText = (o: KioskOrder) =>
    [
      `MUSAFIR KIOSK BILL`,
      `Order: ${o.orderNumber}`,
      `Total: ${formatEuroFromCents(o.totalCents)}`,
      `Method: ${o.paymentMethod} (${o.paymentStatus})`,
      o.paymentRef ? `Ref: ${o.paymentRef}` : "",
      ...o.items.map(i => `${i.name} (${i.qtyLabel}): ${formatEuroFromCents(i.lineTotalCents)}`),
    ].filter(Boolean).join("\n");

  const saveKioskProduct = (e: FormEvent) => {
    e.preventDefault();
    const payload: KioskProduct = {
      id: editingProductId || `kp-${Date.now()}`,
      sku: pSku.trim().toUpperCase(),
      name: pName.trim(),
      category: pCat,
      image: pImage,
      ...(pVendor.trim() ? { vendor: pVendor.trim() } : {}),
      ...(pBatch.trim() ? { batchLabel: pBatch.trim() } : {}),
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
    setPName(""); setPSku(""); setPVendor(""); setPBatch(""); setPPrice("1.00"); setPCost("0.50"); setPStock("25"); setPWeight(false); setPStep("50");
  };

  const startEditProduct = (p: KioskProduct) => {
    setEditingProductId(p.id);
    setPName(p.name);
    setPSku(p.sku);
    setPCat(p.category);
    setPImage(resolveKioskImage(p));
    setPVendor(p.vendor || "");
    setPBatch(p.batchLabel || "");
    setPPrice((p.sellingPriceCents / 100).toFixed(2));
    setPCost((p.purchaseCostCents / 100).toFixed(2));
    setPStock(String(p.stockQty));
    setPWeight(p.isWeightBased);
    setPStep(String(p.pricingStepQty));
  };

  const toggleHideProduct = (id: string) => {
    const target = products.find(p => p.id === id);
    if (!target) return;
    const nextActive = !target.active;
    save("musafir-kiosk-products", products.map(p => (p.id === id ? { ...p, active: nextActive } : p)), setProducts);
    log(nextActive ? "PRODUCT_SHOWN" : "PRODUCT_HIDDEN", `${target.sku} — ${target.name}`);
    notify(
      nextActive
        ? (bn ? `"${target.name}" এখন POS-এ দেখাবে।` : `"${target.name}" is now visible on POS.`)
        : (bn ? `"${target.name}" POS থেকে লুকানো হয়েছে।` : `"${target.name}" is now hidden from POS.`),
    );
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
    if (!isManager) {
      notify(bn ? "শুধুমাত্র অ্যাডমিন ক্লাব সদস্য তৈরি করতে পারবেন।" : "Only Admin can create Club Members.");
      return;
    }
    if (!mPrivacy) return;
    const autoPin = String(Math.floor(100000 + Math.random() * 900000)); // Random 6-digit PIN
    const depositCents = Math.max(0, Math.round((Number(mDepositEuro) || 0) * 100));
    const creditLimitCents = depositCents > 5000 ? depositCents : 5000; // Max €50 due if no larger deposit
    const member: KioskMember = {
      id: `km-${Date.now()}`,
      memberCode: `MC-${String(members.length + 1).padStart(4, "0")}`,
      secretCode: autoPin,
      fullName: mName.trim(),
      phone: mPhone.trim(),
      email: mEmail.trim() || undefined,
      depositCents,
      status: "ACTIVE",
      creditEnabled: true,
      creditLimitCents,
      outstandingCents: 0,
      registeredAt: new Date().toISOString(),
    };
    save("musafir-kiosk-members", [member, ...members], setMembers);
    log("MEMBER_REGISTERED", `${member.memberCode} — ${member.fullName} (6-digit PIN, deposit ${formatEuroFromCents(depositCents)}, limit ${formatEuroFromCents(creditLimitCents)})`);
    setMName(""); setMPhone(""); setMEmail(""); setMDepositEuro("0");
    setCMemberId(member.id);
    notify(`${member.fullName} → ${member.memberCode} (PIN: ${autoPin})`);
  };

  const updateMemberSecretCode = (memberIdToUpdate: string, newCode: string) => {
    const trimmed = newCode.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      notify(bn ? "কোড অবশ্যই ৬ সংখ্যার হতে হবে।" : "Member Code PIN must be exactly 6 digits.");
      return;
    }
    save("musafir-kiosk-members", members.map(m => (m.id === memberIdToUpdate ? { ...m, secretCode: trimmed } : m)), setMembers);
    setPinDraft(prev => ({ ...prev, [memberIdToUpdate]: "" }));
    log("MEMBER_CODE_CHANGED", `${memberIdToUpdate}`);
    notify(bn ? "৬ সংখ্যার মেম্বার কোড আপডেট হয়েছে।" : "6-digit Member Code updated.");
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
  const currentBillRef = `MK-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${String(orders.length + 1).padStart(4, "0")}`;
  const sepaQrData = buildEpcSepaPayload(payConfig.beneficiary, payConfig.iban, payConfig.bic, amountEuroStr, currentBillRef);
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
    { id: "finance", label: bn ? "ফিন্যান্স ও হিসাব" : "Finance & Accounting", icon: Banknote, adminOnly: true },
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
    <main
      className="interior-page"
      style={{
        maxWidth: kioskOnly ? "100%" : 1380,
        height: kioskOnly && !isManager ? "100dvh" : undefined,
        minHeight: kioskOnly ? "100dvh" : undefined,
        display: kioskOnly && !isManager ? "flex" : undefined,
        flexDirection: kioskOnly && !isManager ? "column" : undefined,
        overflow: kioskOnly && !isManager ? "hidden" : undefined,
        boxSizing: "border-box",
        margin: "0 auto",
        padding: kioskOnly ? "8px 10px" : "16px 16px 28px",
        backgroundColor: kioskOnly ? "#faf8f5" : undefined,
        backgroundImage: WATERMARK_SVG,
        backgroundRepeat: "repeat",
      }}
    >
      {/* Kiosk Header Bar (Musafir Cafe Design System + Shared Auth) */}
      <div style={{ flexShrink: 0, display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8, background: "linear-gradient(135deg, #0f3d21 0%, #14532d 65%, #1d6b3b 100%)", color: "#fff", borderRadius: 16, padding: kioskOnly ? "7px 14px" : "10px 16px", marginBottom: kioskOnly && !isManager ? 8 : 12, border: "1px solid rgba(180,138,62,0.45)", boxShadow: "0 8px 22px rgba(20,83,45,0.2)" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <img
            src="/images/musafir-traveler-logo.png"
            alt="Musafir Cafe Logo"
            style={{ width: kioskOnly ? 32 : 40, height: kioskOnly ? 32 : 40, objectFit: "contain", borderRadius: 10, background: "rgba(255,255,255,0.12)", padding: 3, border: "1px solid rgba(212,168,79,0.5)" }}
          />
          <div>
            <h1 style={{ margin: 0, fontSize: kioskOnly ? "1.02rem" : "1.18rem", color: "#fff", fontFamily: "inherit", lineHeight: 1.15 }}>
              {bn ? "মুসাফির ক্যাফে · কিয়স্ক POS" : "Musafir Cafe · Kiosk POS"}
            </h1>
            <small style={{ color: "#fde68a", fontFamily: "inherit", fontSize: "0.7rem" }}>
              {kioskOnly && !isManager
                ? (bn ? "সেল্ফ-অর্ডার কিয়স্ক · খাবার বেছে নিয়ে অর্ডার করুন" : "Self-Order Kiosk · Tap any item to order")
                : `${bn ? "হামবুর্গ কমিউনিটি সেল্ফ-অর্ডার ও ক্লাব কিয়স্ক" : "Hamburg Community Self-Order & Club Kiosk"} · ${cashierName} (${user?.role ?? "guest"})`}
            </small>
          </div>
        </div>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => setOnline(!online)}
            style={{ display: "inline-flex", alignItems: "center", gap: 5, border: "1px solid rgba(255,255,255,0.25)", borderRadius: 999, padding: "6px 13px", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer", background: online ? "rgba(255,255,255,0.14)" : "#d4a84f", color: online ? "#fff" : "#1c1917" }}
          >
            {online ? <Wifi size={13} /> : <WifiOff size={13} />}
            {online ? "ONLINE" : "OFFLINE"}
            {syncQueue.length > 0 ? ` · ${syncQueue.length} queued` : ""}
          </button>
          {isManager ? (
            <button
              type="button"
              onClick={() => {
                setSubTab("pos");
                void logout();
              }}
              style={{ display: "inline-flex", alignItems: "center", gap: 5, border: "1px solid rgba(212,168,79,0.7)", borderRadius: 999, padding: "6px 13px", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer", background: "#b48a3e", color: "#1c1917" }}
            >
              <LogOut size={13} /> {bn ? "লগআউট" : "Exit Admin"}
            </button>
          ) : (
            onOpenAdminLogin && (
              <button
                type="button"
                onClick={onOpenAdminLogin}
                style={{ display: "inline-flex", alignItems: "center", gap: 5, border: "1px solid rgba(255,255,255,0.3)", borderRadius: 999, padding: "6px 13px", fontSize: "0.75rem", fontWeight: 700, cursor: "pointer", background: "rgba(255,255,255,0.12)", color: "#fef3c7" }}
              >
                <Lock size={13} /> {bn ? "অ্যাডমিন" : "Admin"}
              </button>
            )
          )}
        </div>
      </div>

      {/* Sub-Navigation (Hidden on customer-only tablet kiosk mode unless Admin is signed in) */}
      {(!kioskOnly || isManager) && (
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
      )}

      {/* SELF-ORDER TOUCHSCREEN POS (100% viewport-locked responsive layout) */}
      {subTab === "pos" && (
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "minmax(230px, 310px) minmax(0, 1fr)",
            flex: kioskOnly && !isManager ? 1 : undefined,
            height: kioskOnly && !isManager ? "100%" : "min(620px, calc(100dvh - 150px))",
            minHeight: kioskOnly && !isManager ? 0 : 380,
            borderRadius: 18,
            overflow: "hidden",
            boxShadow: "0 14px 36px rgba(20, 83, 45, 0.14)",
            border: "1.5px solid #e2dac9",
            fontFamily: "inherit",
            background: "#faf8f5",
          }}
        >
          {/* LEFT: Warm Cream & Gold Receipt Panel */}
          <aside style={{ display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden", background: "#f5efe2", color: "#1c1917", borderRight: "1.5px solid #dfd5c0" }}>
            <div style={{ flexShrink: 0, background: "#14532d", color: "#fff", padding: "9px 12px", display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "2px solid #b48a3e" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                <img src="/images/musafir-traveler-logo.png" alt="" style={{ width: 26, height: 26, objectFit: "contain", borderRadius: 6 }} />
                <b style={{ fontSize: "0.94rem" }}>{bn ? "আপনার অর্ডার রিসিট" : "Your Order Receipt"}</b>
              </div>
              <span style={{ fontSize: "0.74rem", background: "#b48a3e", color: "#fff", padding: "2px 9px", borderRadius: 999, fontWeight: 700 }}>
                {cart.length} {bn ? "টি" : "items"}
              </span>
            </div>

            <div style={{ padding: "11px 16px", borderBottom: "1px solid #dfd5c0", display: "flex", justifyContent: "space-between", alignItems: "center", background: "#fffdf9" }}>
              <b style={{ fontSize: "0.96rem", color: "#14532d" }}># {lastOrder?.orderNumber ?? currentBillRef}</b>
              <button
                type="button"
                onClick={() => { setCart([]); setLastOrder(null); setErr(""); }}
                title="Clear cart"
                style={{ border: "1px solid #d6cbb5", background: "#faf8f5", color: "#57534e", borderRadius: 8, padding: "4px 10px", fontSize: "0.72rem", fontWeight: 700, cursor: "pointer" }}
              >
                {bn ? "মুছুন" : "Clear"}
              </button>
            </div>

            <div style={{ flex: 1, overflowY: "auto", padding: "8px 12px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
                <thead>
                  <tr style={{ borderBottom: "1.5px solid #d6cbb5", textAlign: "left", fontSize: "0.74rem", color: "#57534e" }}>
                    <th style={{ padding: "6px 2px" }}>{bn ? "পণ্য" : "Item"}</th>
                    <th style={{ padding: "6px 2px", textAlign: "center" }}>{bn ? "পরিমাণ" : "Qty"}</th>
                    <th style={{ padding: "6px 2px", textAlign: "right" }}>{bn ? "মোট" : "Total"}</th>
                    <th style={{ width: 22 }} />
                  </tr>
                </thead>
                <tbody>
                  {cart.length === 0 ? (
                    <tr>
                      <td colSpan={4} style={{ textAlign: "center", padding: "42px 10px", color: "#78716c", fontWeight: 500 }}>
                        {bn ? "ডান পাশের খাবারে ট্যাপ করে অর্ডার শুরু করুন" : "Tap any item on the right to start your order"}
                      </td>
                    </tr>
                  ) : (
                    cart.map((item, idx) => (
                      <tr key={item.product.id} style={{ borderBottom: "1px solid #e7e0d2" }}>
                        <td style={{ padding: "8px 2px", fontWeight: 700, color: "#1c1917" }}>{item.product.name}</td>
                        <td style={{ padding: "8px 2px", textAlign: "center" }}>
                          <div style={{ display: "inline-flex", alignItems: "center", gap: 3 }}>
                            <input
                              type="number"
                              min={item.product.isWeightBased ? item.product.pricingStepQty : 1}
                              value={item.quantity}
                              onChange={e => {
                                const val = Number(e.target.value);
                                setCart(prev => prev.map((x, i) => (i === idx ? { ...x, quantity: Number.isFinite(val) && val > 0 ? Math.round(val) : 1 } : x)));
                              }}
                              onBlur={() => {
                                const minQty = item.product.isWeightBased ? item.product.pricingStepQty : 1;
                                if (item.quantity < minQty) {
                                  setCart(prev => prev.map((x, i) => (i === idx ? { ...x, quantity: minQty } : x)));
                                }
                              }}
                              style={{ width: item.product.isWeightBased ? 60 : 48, textAlign: "center", borderRadius: 6, border: "1px solid #c9bda6", background: "#fff", fontWeight: 700, fontSize: "0.78rem", padding: "3px" }}
                            />
                            {item.product.isWeightBased && <span style={{ fontSize: "0.7rem", color: "#78716c", fontWeight: 700 }}>g</span>}
                          </div>
                        </td>
                        <td style={{ padding: "8px 2px", textAlign: "right", fontWeight: 800, color: "#14532d" }}>
                          {formatEuroFromCents(calculateLineTotalCents(item.product.sellingPriceCents, item.product.pricingStepQty, item.quantity))}
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <button type="button" onClick={() => setCart(prev => prev.filter((_, i) => i !== idx))} style={{ border: "none", background: "transparent", cursor: "pointer", color: "#b91c1c" }}>
                            <Trash2 size={14} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>

            {lastOrder && (
              <div style={{ margin: "0 12px 10px", background: "#f0fdf4", border: "1.5px solid #16a34a", borderRadius: 12, padding: 10, display: "grid", gap: 6, textAlign: "center" }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 5, color: "#14532d", fontWeight: 800, fontSize: "0.86rem" }}>
                  <CheckCircle2 size={16} /> {bn ? "অর্ডার নিশ্চিত হয়েছে" : "Order Confirmed"} · {lastOrder.orderNumber}
                </div>
                <small style={{ color: lastOrder.paymentStatus === "PAID" ? "#166534" : "#92400e", fontWeight: 700 }}>
                  {lastOrder.paymentStatus === "AWAITING_VERIFICATION"
                    ? (bn ? "পেমেন্ট যাচাইয়ের অপেক্ষায়" : "Awaiting Payment Verification")
                    : lastOrder.paymentStatus}
                  {lastOrder.paymentRef ? ` · Ref: ${lastOrder.paymentRef}` : ""}
                </small>
                <div style={{ display: "grid", justifyItems: "center", padding: "4px 0" }}>
                  <img
                    src={qrUrl(buildOrderBillQrText(lastOrder))}
                    alt="Scan for digital bill"
                    style={{ width: 120, height: 120, borderRadius: 8, background: "#fff", padding: 4, border: "1px solid #86efac" }}
                  />
                  <small style={{ fontSize: "0.68rem", color: "#166534", marginTop: 2 }}>
                    {bn ? "ফোনে বিল সংরক্ষণ করতে QR স্ক্যান করুন" : "Scan QR with your phone for your bill"}
                  </small>
                </div>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    type="button"
                    className="button button-dark"
                    onClick={() => printKioskReceipt({ ...lastOrder, outstandingAfterCents: members.find(m => m.id === lastOrder.memberId)?.outstandingCents })}
                    style={{ flex: 1, fontSize: "0.74rem", padding: "6px" }}
                  >
                    <Printer size={12} /> {bn ? "প্রিন্ট" : "Print"}
                  </button>
                  <button
                    type="button"
                    className="button admin-secondary"
                    onClick={() => sendOrderEmail(lastOrder)}
                    style={{ flex: 1, fontSize: "0.74rem", padding: "6px" }}
                  >
                    <Mail size={12} /> {bn ? "ইমেইল" : "Email"}
                  </button>
                </div>
              </div>
            )}

            <div style={{ borderTop: "1.5px solid #dfd5c0", padding: "12px 16px", background: "#fffdf9", display: "grid", gap: 5, fontSize: "0.84rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", color: "#57534e" }}>
                <span>{bn ? "সাবটোটাল:" : "Sub Total:"}</span><b>{formatEuroFromCents(subtotalCents)}</b>
              </div>
              {isManager && (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", color: "#57534e" }}>
                  <span>{bn ? "ডিসকাউন্ট (€):" : "Discount (€):"}</span>
                  <input
                    type="number"
                    min="0"
                    step="0.5"
                    value={discountEuro}
                    onChange={e => setDiscountEuro(e.target.value)}
                    style={{ width: 70, textAlign: "right", borderRadius: 6, border: "1px solid #d6cbb5", background: "#faf8f5", padding: "2px 6px", fontWeight: 700, fontSize: "0.78rem" }}
                  />
                </div>
              )}
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginTop: 4, paddingTop: 7, borderTop: "1.5px solid #14532d" }}>
                <b style={{ fontSize: "1rem", color: "#1c1917" }}>{bn ? "সর্বমোট:" : "Total:"}</b>
                <b style={{ fontSize: "1.85rem", color: "#14532d", lineHeight: 1 }}>{formatEuroFromCents(totalCents)}</b>
              </div>
            </div>
          </aside>

          {/* RIGHT: Musafir Heritage Touch Tile Grid + Pinned Bottom Action Dock */}
          <div style={{ display: "flex", flexDirection: "column", minHeight: 0, overflow: "hidden", backgroundColor: "#faf8f5", backgroundImage: WATERMARK_SVG, backgroundRepeat: "repeat", minWidth: 0 }}>
            {/* Top Search & Category Bar */}
            <div style={{ flexShrink: 0, padding: "8px 12px", display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", background: "#fff", borderBottom: "1px solid #e7e0d2" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 6, background: "#faf8f5", border: "1px solid #d6cbb5", borderRadius: 999, padding: "6px 14px", flex: "1 1 180px", maxWidth: 320 }}>
                <Search size={15} color="#78716c" />
                <input value={search} onChange={e => setSearch(e.target.value)} placeholder={bn ? "খাবার খুঁজুন…" : "Search item..."} style={{ border: "none", outline: "none", width: "100%", fontSize: "0.85rem", background: "transparent" }} />
              </div>
              {["All", "Hot Food", "Snacks", "Drinks"].map(c => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCatFilter(c)}
                  style={{
                    border: catFilter === c ? "1px solid #14532d" : "1px solid #d6cbb5",
                    borderRadius: 999,
                    padding: "6px 14px",
                    fontSize: "0.78rem",
                    fontWeight: 700,
                    cursor: "pointer",
                    background: catFilter === c ? "#14532d" : "#fff",
                    color: catFilter === c ? "#fff" : "#44403c",
                    transition: "all 0.15s ease",
                  }}
                >
                  {c}
                </button>
              ))}
            </div>

            {/* Fixed Half-Size Mini Product Cards (scrolls internally so bottom Pay bar is ALWAYS visible) */}
            <div style={{ flex: 1, minHeight: 0, overflowY: "auto", padding: 12, display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fill, 86px)", justifyContent: "start", alignContent: "start" }}>
              {filteredProducts.map(p => {
                const inCart = cart.find(c => c.product.id === p.id);
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => (p.isWeightBased ? openWeightModal(p) : addCartItem(p))}
                    style={{
                      position: "relative",
                      width: 86,
                      borderRadius: 10,
                      overflow: "hidden",
                      background: "#fff",
                      border: inCart ? "2px solid #14532d" : "1px solid #e2dac9",
                      boxShadow: inCart ? "0 3px 10px rgba(20,83,45,0.22)" : "0 1px 4px rgba(28,25,23,0.06)",
                      display: "flex",
                      flexDirection: "column",
                      padding: 0,
                      cursor: "pointer",
                      textAlign: "left",
                      fontFamily: "inherit",
                      transition: "transform 0.12s ease, box-shadow 0.12s ease",
                    }}
                  >
                    {inCart && (
                      <span style={{ position: "absolute", top: 3, right: 3, background: "#b48a3e", color: "#fff", borderRadius: 999, padding: "0 4px", fontSize: "0.56rem", fontWeight: 800, zIndex: 2, lineHeight: "14px" }}>
                        {inCart.quantity}{p.isWeightBased ? "g" : "×"}
                      </span>
                    )}
                    <img
                      src={resolveKioskImage(p)}
                      alt={p.name}
                      style={{ width: "100%", height: 48, objectFit: "cover", display: "block" }}
                    />
                    <div style={{ width: "100%", padding: "4px 5px 5px", background: "#fff", display: "flex", flexDirection: "column", gap: 1, flex: 1 }}>
                      <b style={{ fontSize: "0.64rem", color: "#1c1917", lineHeight: 1.15, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical" }}>
                        {p.name}
                        {p.batchLabel ? ` (${p.batchLabel})` : ""}
                      </b>
                      <b style={{ fontSize: "0.7rem", color: "#14532d", marginTop: "auto" }}>
                        {formatEuroFromCents(p.sellingPriceCents)}
                        {p.isWeightBased && (
                          <span style={{ fontSize: "0.52rem", fontWeight: 600, color: "#78716c" }}>/{p.pricingStepQty}g</span>
                        )}
                      </b>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Bottom Action Dock (ALWAYS pinned at bottom of screen — zero scroll!) */}
            <div style={{ flexShrink: 0, display: "flex", flexWrap: "nowrap", alignItems: "stretch", justifyContent: "space-between", background: "#0f3d21", borderTop: "2px solid #b48a3e" }}>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, padding: "8px 12px" }}>
                <button
                  type="button"
                  disabled={!cart.length}
                  onClick={() => setPayModalOpen(true)}
                  style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 7, minWidth: 136, padding: "12px 18px", borderRadius: 12, border: "none", background: cart.length ? "linear-gradient(135deg, #b48a3e, #d4a84f)" : "#475569", color: cart.length ? "#1c1917" : "#e2e8f0", fontWeight: 800, fontSize: "0.92rem", cursor: cart.length ? "pointer" : "not-allowed", boxShadow: cart.length ? "0 6px 16px rgba(180,138,62,0.35)" : "none" }}
                >
                  <Banknote size={20} /> {bn ? "পেমেন্ট করুন" : "Pay Now"}
                </button>
                <button
                  type="button"
                  disabled={!lastOrder}
                  onClick={() => lastOrder && printKioskReceipt({ ...lastOrder, outstandingAfterCents: members.find(m => m.id === lastOrder.memberId)?.outstandingCents })}
                  style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "10px 14px", borderRadius: 12, border: "1px solid rgba(255,255,255,0.2)", background: "rgba(255,255,255,0.1)", color: "#fff", fontWeight: 700, fontSize: "0.82rem", cursor: "pointer" }}
                >
                  <Printer size={17} /> {bn ? "প্রিন্ট" : "Print"}
                </button>
                <button
                  type="button"
                  onClick={() => { setCart([]); setErr(""); }}
                  style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, padding: "10px 14px", borderRadius: 12, border: "1px solid rgba(255,255,255,0.2)", background: "rgba(255,255,255,0.1)", color: "#fff", fontWeight: 700, fontSize: "0.82rem", cursor: "pointer" }}
                >
                  <Trash2 size={17} /> {bn ? "ক্লিয়ার" : "Clear"}
                </button>
              </div>
              <div style={{ background: "rgba(180,138,62,0.22)", color: "#fef3c7", padding: "10px 22px", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", minWidth: 124, borderLeft: "1px solid rgba(180,138,62,0.4)" }}>
                <b style={{ fontSize: "1.18rem", color: "#fff" }}>{formatEuroFromCents(totalCents)}</b>
                <small style={{ fontSize: "0.7rem" }}>{online ? "ONLINE" : `OFFLINE (${syncQueue.length})`}</small>
              </div>
            </div>
          </div>

          {/* Custom Weight Input Modal (e.g. Chola Bhuna: 137g, 267g, min 50g) */}
          {weightProduct && (() => {
            const minG = weightProduct.pricingStepQty;
            const parsedG = Math.round(Number(customWeightInput));
            const validG = Number.isFinite(parsedG) && parsedG >= minG;
            const previewCents = validG
              ? calculateLineTotalCents(weightProduct.sellingPriceCents, weightProduct.pricingStepQty, parsedG)
              : 0;
            return (
              <div className="modal-backdrop doc-modal-backdrop" onClick={e => e.target === e.currentTarget && setWeightProduct(null)}>
                <form className="doc-modal" onSubmit={confirmWeightAdd} style={{ width: "min(430px, 94vw)", display: "grid", gap: 14 }}>
                  <div className="doc-toolbar">
                    <h2 style={{ margin: 0, color: "#14532d", fontSize: "1.15rem" }}>{weightProduct.name}</h2>
                    <button type="button" className="icon-button" onClick={() => setWeightProduct(null)} aria-label="Close">×</button>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: 12, background: "#faf8f5", borderRadius: 14, padding: 10, border: "1px solid #e2dac9" }}>
                    <img
                      src={resolveKioskImage(weightProduct)}
                      alt={weightProduct.name}
                      style={{ width: 82, height: 82, objectFit: "cover", borderRadius: 12, flexShrink: 0 }}
                    />
                    <div style={{ display: "grid", gap: 4 }}>
                      <b style={{ fontSize: "1.25rem", color: "#14532d" }}>
                        {formatEuroFromCents(weightProduct.sellingPriceCents)} / {minG}g
                      </b>
                      <small style={{ color: "#57534e", fontWeight: 600 }}>
                        {bn ? `সর্বনিম্ন অর্ডার: ${minG} গ্রাম` : `Minimum order: ${minG} g`}
                      </small>
                    </div>
                  </div>

                  <div style={{ display: "grid", gap: 6 }}>
                    <label style={{ fontWeight: 700, fontSize: "0.9rem", color: "#1c1917" }}>
                      {bn ? "মোট ওজন লিখুন (গ্রাম):" : "Enter total weight (grams):"}
                    </label>
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <input
                        type="number"
                        inputMode="numeric"
                        min={minG}
                        step={1}
                        autoFocus
                        value={customWeightInput}
                        onChange={e => {
                          setCustomWeightInput(e.target.value);
                          setWeightErr("");
                        }}
                        placeholder={bn ? "যেমন: 137 বা 267" : "e.g. 137 or 267"}
                        style={{
                          flex: 1,
                          padding: "14px 16px",
                          borderRadius: 12,
                          border: "2px solid #14532d",
                          fontSize: "1.45rem",
                          fontWeight: 800,
                          textAlign: "center",
                          color: "#14532d",
                          background: "#fff",
                        }}
                      />
                      <span style={{ fontSize: "1.1rem", fontWeight: 800, color: "#57534e" }}>g</span>
                    </div>
                  </div>

                  <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {WEIGHT_PRESETS.map(g => (
                      <button
                        key={g}
                        type="button"
                        onClick={() => { setCustomWeightInput(String(g)); setWeightErr(""); }}
                        style={{
                          flex: "1 1 56px",
                          padding: "8px 6px",
                          borderRadius: 10,
                          border: Number(customWeightInput) === g ? "2px solid #14532d" : "1px solid #d6cbb5",
                          background: Number(customWeightInput) === g ? "#f0fdf4" : "#fff",
                          color: "#14532d",
                          fontWeight: 700,
                          fontSize: "0.82rem",
                          cursor: "pointer",
                        }}
                      >
                        {g === 1000 ? "1kg" : `${g}g`}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", background: "#f0fdf4", border: "1.5px solid #86efac", borderRadius: 12, padding: "12px 16px" }}>
                    <span style={{ fontWeight: 700, color: "#14532d" }}>
                      {validG ? `${parsedG} g` : `Min ${minG} g`}
                    </span>
                    <b style={{ fontSize: "1.5rem", color: "#14532d" }}>
                      {validG ? formatEuroFromCents(previewCents) : "—"}
                    </b>
                  </div>

                  {weightErr && (
                    <div style={{ color: "#b91c1c", background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 10, padding: "8px 12px", fontSize: "0.82rem", fontWeight: 700 }}>
                      {weightErr}
                    </div>
                  )}

                  <button
                    type="submit"
                    className="button button-dark"
                    style={{ width: "100%", padding: "13px", fontSize: "1rem", fontWeight: 800, background: "#14532d" }}
                  >
                    {bn ? "অর্ডারে যোগ করুন" : "Add to Order"}
                    {validG ? ` · ${formatEuroFromCents(previewCents)}` : ""}
                  </button>
                </form>
              </div>
            );
          })()}

          {/* Direct Self-Order Payment Modal (Compact QR-Only, Zero Scroll) */}
          {payModalOpen && (
            <div className="modal-backdrop doc-modal-backdrop" onClick={e => e.target === e.currentTarget && setPayModalOpen(false)}>
              <div className="doc-modal" style={{ width: "min(390px, 94vw)", padding: "14px", display: "grid", gap: 8 }}>
                {/* Header bar with compact Paid (✓) & Cancel (×) icon buttons */}
                <div className="doc-toolbar" style={{ paddingBottom: 8, gap: 6, flexWrap: "nowrap" }}>
                  <h2 style={{ margin: 0, color: "#14532d", fontSize: "0.98rem", whiteSpace: "nowrap" }}>
                    {bn ? "পেমেন্ট" : "Pay"} · {formatEuroFromCents(totalCents)}
                  </h2>
                  <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                    <button
                      type="button"
                      onClick={handleCheckout}
                      title={bn ? "পেইড / অর্ডার নিশ্চিত করুন" : "Mark Paid & Complete Order"}
                      style={{ display: "inline-flex", alignItems: "center", gap: 4, border: "none", borderRadius: 999, padding: "5px 11px", background: "#14532d", color: "#fff", fontSize: "0.74rem", fontWeight: 800, cursor: "pointer" }}
                    >
                      <CheckCircle2 size={14} /> {bn ? "পেইড" : "Paid"}
                    </button>
                    <button
                      type="button"
                      className="icon-button"
                      onClick={() => setPayModalOpen(false)}
                      aria-label="Cancel"
                      title={bn ? "বাতিল" : "Cancel"}
                      style={{ width: 28, height: 28, fontSize: "1.1rem" }}
                    >
                      ×
                    </button>
                  </div>
                </div>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 6 }}>
                  {([
                    { id: "REVOLUT" as const, label: bn ? "ব্যাংক" : "Bank", icon: Building2, visible: true },
                    { id: "PAYPAL_FF" as const, label: "PayPal", icon: Send, visible: true },
                    { id: "MEMBER_CODE" as const, label: bn ? "মেম্বার" : "Member", icon: KeyRound, visible: true },
                    { id: "CASH" as const, label: "Cash", icon: Banknote, visible: payConfig.allowCash },
                    { id: "CARD" as const, label: "Card", icon: CreditCard, visible: payConfig.allowCard },
                    { id: "PAY_LATER" as const, label: "Later", icon: UserCheck, visible: payConfig.allowPayLater },
                  ]).filter(opt => opt.visible).map(({ id, label, icon: Icon }) => (
                    <button
                      key={id}
                      type="button"
                      disabled={id === "PAY_LATER" && !online}
                      onClick={() => setPaymentMethod(id)}
                      style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 4, padding: "8px 6px", borderRadius: 9, border: paymentMethod === id ? "2px solid #14532d" : "1px solid #d6d3d1", background: paymentMethod === id ? "#f0fdf4" : "#fff", color: "#14532d", fontSize: "0.76rem", fontWeight: 700, cursor: "pointer" }}
                    >
                      <Icon size={14} /> {label}
                    </button>
                  ))}
                </div>

                {paymentMethod === "REVOLUT" && (
                  <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 10, padding: "10px", display: "grid", justifyItems: "center", gap: 6, textAlign: "center" }}>
                    {sepaQrData && (
                      <img src={qrUrl(sepaQrData)} alt="Bank QR" style={{ width: 128, height: 128, borderRadius: 8, background: "#fff", padding: 4, border: "1px solid #cbd5e1" }} />
                    )}
                    <div style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#fff", border: "1px solid #86efac", borderRadius: 999, padding: "3px 10px", fontSize: "0.74rem" }}>
                      <span><b>Ref Bill:</b> {currentBillRef}</span>
                      <button type="button" onClick={() => { void navigator.clipboard.writeText(currentBillRef); notify("Reference copied"); }} style={{ fontSize: "0.66rem", padding: "1px 6px", borderRadius: 999, border: "1px solid #86efac", background: "#f0fdf4", cursor: "pointer", fontWeight: 700 }}>Copy</button>
                    </div>
                  </div>
                )}

                {paymentMethod === "PAYPAL_FF" && (
                  <div style={{ background: "#f0f9ff", border: "1px solid #bae6fd", borderRadius: 10, padding: "10px", display: "grid", justifyItems: "center", gap: 6, textAlign: "center" }}>
                    <img
                      src="/images/paypal-qr.jpg"
                      alt="PayPal QR Code"
                      style={{ width: 128, height: 128, objectFit: "contain", borderRadius: 8, background: "#fff", padding: 4, border: "1px solid #cbd5e1" }}
                    />
                    <div style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#fff", border: "1px solid #93c5fd", borderRadius: 999, padding: "3px 10px", fontSize: "0.74rem" }}>
                      <span><b>Ref Bill:</b> {currentBillRef}</span>
                      <button type="button" onClick={() => { void navigator.clipboard.writeText(currentBillRef); notify("Reference copied"); }} style={{ fontSize: "0.66rem", padding: "1px 6px", borderRadius: 999, border: "1px solid #93c5fd", background: "#eff6ff", cursor: "pointer", fontWeight: 700 }}>Copy</button>
                    </div>
                  </div>
                )}

                {paymentMethod === "MEMBER_CODE" && (
                  <div style={{ background: "#fefce8", border: "1.5px solid #eab308", borderRadius: 10, padding: 8, display: "grid", gap: 6 }}>
                    <div style={{ display: "flex", gap: 6 }}>
                      <input
                        type="password"
                        inputMode="numeric"
                        maxLength={6}
                        value={enteredSecretCode}
                        onChange={e => {
                          setEnteredSecretCode(e.target.value.replace(/\D/g, "").slice(0, 6));
                          setVerifiedMember(null);
                          setVerifyMsg("");
                        }}
                        placeholder={bn ? "৬ সংখ্যার PIN" : "6-digit PIN"}
                        style={{ flex: 1, padding: "8px 10px", borderRadius: 8, border: "1.5px solid #eab308", fontSize: "1rem", letterSpacing: "0.2em", textAlign: "center", fontWeight: 700, background: "#fff" }}
                      />
                      <button
                        type="button"
                        onClick={verifyMemberCode}
                        className="button button-dark"
                        style={{ whiteSpace: "nowrap", padding: "8px 12px", fontSize: "0.78rem" }}
                      >
                        {bn ? "যাচাই" : "Verify"}
                      </button>
                    </div>
                    {verifiedMember && (
                      <div style={{ background: "#f0fdf4", border: "1px solid #16a34a", borderRadius: 8, padding: "6px 8px", fontSize: "0.74rem", color: "#14532d", display: "grid", gap: 2 }}>
                        <b>{verifyMsg} {verifiedMember.memberCode} — {verifiedMember.fullName}</b>
                        <span>
                          {bn ? "বাকি:" : "Due:"} <b>{formatEuroFromCents(verifiedMember.outstandingCents + totalCents)}</b> / {formatEuroFromCents(Math.max(5000, verifiedMember.depositCents ?? 0, verifiedMember.creditLimitCents))}
                        </span>
                      </div>
                    )}
                  </div>
                )}

                {paymentMethod === "PAY_LATER" && (
                  <select value={memberId} onChange={e => setMemberId(e.target.value)} style={{ padding: "8px", borderRadius: 8, border: "1px solid #d6d3d1", fontSize: "0.82rem" }}>
                    <option value="">Select Club Member...</option>
                    {members.map(m => (
                      <option key={m.id} value={m.id}>{m.memberCode} — {m.fullName}</option>
                    ))}
                  </select>
                )}

                {(paymentMethod === "REVOLUT" || paymentMethod === "PAYPAL_FF") && (
                  <input
                    value={proofRef}
                    onChange={e => setProofRef(e.target.value)}
                    placeholder={bn ? "রেফারেন্স নম্বর (ঐচ্ছিক)" : "Reference # (optional)"}
                    style={{ padding: "7px 10px", borderRadius: 8, border: "1px solid #d6d3d1", fontSize: "0.8rem", background: "#fff" }}
                  />
                )}

                {err && (
                  <p style={{ margin: 0, fontSize: "0.76rem", color: "#b91c1c", background: "#fef2f2", border: "1px solid #fca5a5", borderRadius: 8, padding: "6px 8px", fontWeight: 700, textAlign: "center" }}>
                    {err}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Compact Thank You & Bill QR Modal (matches Payment QR size, auto-closes in 3s) */}
          {thankYouOrder && !logoFlashOut && (
            <div className="modal-backdrop doc-modal-backdrop" onClick={e => e.target === e.currentTarget && resetGalleryForNextOrder()}>
              <div className="doc-modal" style={{ width: "min(340px, 92vw)", display: "grid", gap: 8, textAlign: "center", padding: "14px" }}>
                <div style={{ display: "grid", justifyItems: "center", gap: 3 }}>
                  <div style={{ width: 38, height: 38, borderRadius: "50%", background: "#dcfce7", color: "#14532d", display: "grid", placeItems: "center" }}>
                    <CheckCircle2 size={24} />
                  </div>
                  <h2 style={{ margin: 0, color: "#14532d", fontSize: "1.1rem" }}>
                    {bn ? "ধন্যবাদ!" : "Thank You!"}
                  </h2>
                  <small style={{ color: "#57534e", fontWeight: 600 }}>
                    {thankYouOrder.orderNumber} · <b style={{ color: "#14532d" }}>{formatEuroFromCents(thankYouOrder.totalCents)}</b>
                  </small>
                </div>

                <div style={{ display: "grid", justifyItems: "center", gap: 4, background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 10, padding: "8px" }}>
                  <img
                    src={qrUrl(buildOrderBillQrText(thankYouOrder))}
                    alt="Scan for digital bill"
                    style={{ width: 118, height: 118, borderRadius: 8, background: "#fff", padding: 4, border: "1px solid #cbd5e1" }}
                  />
                  <small style={{ color: "#166534", fontSize: "0.7rem", fontWeight: 700 }}>
                    {bn ? "ডিজিটাল বিলের জন্য QR স্ক্যান করুন" : "Scan QR for digital bill"}
                  </small>
                </div>

                <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                  <button
                    type="button"
                    className="button admin-secondary"
                    onClick={() => printKioskReceipt({ ...thankYouOrder, outstandingAfterCents: members.find(m => m.id === thankYouOrder.memberId)?.outstandingCents })}
                    style={{ flex: 1, padding: "6px 8px", fontSize: "0.74rem" }}
                  >
                    <Printer size={12} /> {bn ? "প্রিন্ট" : "Print"}
                  </button>
                  <button
                    type="button"
                    onClick={resetGalleryForNextOrder}
                    className="button button-dark"
                    style={{ flex: 1.4, padding: "6px 8px", fontSize: "0.74rem", fontWeight: 800, background: "#14532d" }}
                  >
                    <RefreshCw size={12} /> {bn ? `বন্ধ হচ্ছে (${closeCountdown}s)` : `Closing (${closeCountdown}s)`}
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Animated Musafir Cafe Logo Flash-Out Overlay */}
          {logoFlashOut && (
            <div className="kiosk-logo-flash-backdrop" aria-hidden="true">
              <div className="kiosk-logo-flash-ring" />
              <div className="kiosk-logo-flash-content">
                <img src="/images/musafir-traveler-logo.png" alt="Musafir Cafe" className="kiosk-logo-flash-img" />
                <span className="kiosk-logo-flash-text">Musafir Cafe</span>
              </div>
            </div>
          )}
        </div>
      )}

      {/* DASHBOARD */}
      {subTab === "dashboard" && (
        <div style={{ display: "grid", gap: 16 }}>
          <div className="metric-grid">
            <div className="metric-card"><span>Total Kiosk Sales</span><b>{formatEuroFromCents(activeTotalSales)}</b></div>
            <div className="metric-card"><span>Cash</span><b>{formatEuroFromCents(cashSales)}</b></div>
            <div className="metric-card"><span>Card (External)</span><b>{formatEuroFromCents(cardSales)}</b></div>
            <div className="metric-card"><span>Revolut / PayPal (F&amp;F)</span><b>{formatEuroFromCents(cashlessTransferSales)}</b></div>
            <div className="metric-card"><span>Pay Later / Member Code</span><b>{formatEuroFromCents(payLaterSales)}</b></div>
            <div className="metric-card"><span>Outstanding Credit</span><b>{formatEuroFromCents(outstandingTotal)}</b></div>
          </div>

          <section className="data-card">
            <h2>{bn ? "কিয়স্ক অর্ডার ও পেমেন্ট যাচাই" : "Kiosk Orders & Payment Verification"}</h2>
            {orders.length === 0 ? (
              <p className="data-empty">No kiosk orders yet.</p>
            ) : (
              orders.map(o => (
                <div key={o.id} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 10, padding: "10px 0", borderBottom: "1px solid #f5f5f4", fontSize: "0.84rem" }}>
                  <div>
                    <b>{o.orderNumber}</b> · {o.paymentMethod} ·{" "}
                    <span style={{ fontWeight: 700, color: o.paymentStatus === "PAID" ? "#166534" : "#b45309" }}>
                      {o.paymentStatus}
                    </span>
                    {o.paymentRef && <div style={{ fontSize: "0.76rem", color: "#44403c" }}>Tx Ref: <b>{o.paymentRef}</b></div>}
                    {o.memberCode && <div style={{ fontSize: "0.76rem", color: "#57534e" }}>Member: {o.memberCode}</div>}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    {o.paymentProofImage && (
                      <a href={o.paymentProofImage} target="_blank" rel="noreferrer" title="View uploaded screenshot">
                        <img src={o.paymentProofImage} alt="Proof" style={{ width: 38, height: 38, objectFit: "cover", borderRadius: 6, border: "1px solid #cbd5e1" }} />
                      </a>
                    )}
                    <b style={{ color: "#14532d" }}>{formatEuroFromCents(o.totalCents)}</b>
                    {o.paymentStatus === "AWAITING_VERIFICATION" && isManager && (
                      <button type="button" className="button button-dark" style={{ fontSize: "0.72rem", padding: "5px 10px" }} onClick={() => markOrderVerifiedPaid(o.id)}>
                        ✓ Confirm Paid
                      </button>
                    )}
                  </div>
                </div>
              ))
            )}
          </section>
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
            <select value={pImage} onChange={e => setPImage(e.target.value)} aria-label="Product photo">
              {KIOSK_IMAGE_OPTIONS.map(opt => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
            <input value={pVendor} onChange={e => setPVendor(e.target.value)} placeholder={bn ? "ভেন্ডর নাম (গোপন)" : "Vendor (private)"} />
            <input value={pBatch} onChange={e => setPBatch(e.target.value)} placeholder={bn ? "ট্যাগ (যেমন: A / ঝাল)" : "Public tag (e.g. A/B)"} />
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
            <div key={p.id} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "9px 0", borderBottom: "1px solid #f5f5f4", fontSize: "0.86rem", opacity: p.active ? 1 : 0.55 }}>
              <span>
                <b>{p.name}</b>
                {!p.active && <span style={{ marginLeft: 5, fontSize: "0.68rem", background: "#fee2e2", color: "#991b1b", border: "1px solid #fca5a5", borderRadius: 999, padding: "1px 6px", fontWeight: 800 }}>{bn ? "লুকানো" : "HIDDEN"}</span>}
                {p.batchLabel && <span style={{ marginLeft: 5, fontSize: "0.7rem", background: "#f0fdf4", color: "#14532d", border: "1px solid #86efac", borderRadius: 999, padding: "1px 6px", fontWeight: 700 }}>{p.batchLabel}</span>}
                {p.vendor && <span style={{ marginLeft: 5, fontSize: "0.7rem", background: "#fefce8", color: "#854d0e", border: "1px solid #fde047", borderRadius: 999, padding: "1px 6px", fontWeight: 700 }}>Vendor: {p.vendor}</span>}
                {" "}<small style={{ color: "#78716c" }}>({p.sku}) · {p.category}</small>
              </span>
              <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                <span><b>{formatEuroFromCents(p.sellingPriceCents)}</b> / {p.isWeightBased ? `${p.pricingStepQty}g` : "pc"} · Stock: <b style={{ color: p.stockQty <= p.lowStockThreshold ? "#b45309" : "#14532d" }}>{p.stockQty}</b></span>
                <button
                  type="button"
                  className="button admin-secondary"
                  style={{ padding: "4px 8px", fontSize: "0.75rem", background: p.active ? undefined : "#f0fdf4", color: p.active ? undefined : "#14532d", borderColor: p.active ? undefined : "#86efac" }}
                  onClick={() => toggleHideProduct(p.id)}
                  title={p.active ? "Hide from POS" : "Show on POS"}
                >
                  {p.active ? <><EyeOff size={13} /> {bn ? "লুকান" : "Hide"}</> : <><Eye size={13} /> {bn ? "দেখান" : "Show"}</>}
                </button>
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

      {/* CLUB MEMBERS (Registration is ADMIN-ONLY) */}
      {subTab === "members" && (
        <section className="data-card">
          <h2>{bn ? "মুসাফির ক্লাব সদস্য ও ৬ সংখ্যার মেম্বার কোড" : "Musafir Club Members & 6-Digit Code"}</h2>
          <p style={{ fontSize: "0.82rem", color: "#57534e", marginTop: 4 }}>
            {bn
              ? "শুধুমাত্র অ্যাডমিন নতুন ক্লাব সদস্য তৈরি ও ৬ সংখ্যার PIN দিতে পারবেন। ডিপোজিট না দিলে সর্বোচ্চ €50.00 পর্যন্ত বাকি রাখা যাবে।"
              : "Only Admin can create Club Members and issue a random 6-digit PIN. Without a deposit, maximum allowed due is €50.00."}
          </p>
          {isManager ? (
            <form onSubmit={addKioskMember} style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "12px 0", background: "#f0fdf4", padding: 12, borderRadius: 12, border: "1px solid #bbf7d0" }}>
              <input required value={mName} onChange={e => setMName(e.target.value)} placeholder="Full Name" />
              <input required value={mPhone} onChange={e => setMPhone(e.target.value)} placeholder="Phone (+49...)" />
              <input type="email" value={mEmail} onChange={e => setMEmail(e.target.value)} placeholder="Email (optional)" />
              <input type="number" min="0" step="5" value={mDepositEuro} onChange={e => setMDepositEuro(e.target.value)} placeholder="Deposit (€)" style={{ width: 110 }} />
              <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: "0.8rem" }}><input type="checkbox" checked={mPrivacy} onChange={e => setMPrivacy(e.target.checked)} />GDPR Consent *</label>
              <button type="submit" className="button button-dark"><UserPlus size={14} /> Create Member (6-digit PIN)</button>
            </form>
          ) : (
            <div style={{ margin: "12px 0", padding: "10px 12px", borderRadius: 10, background: "#fefce8", border: "1px solid #fde047", fontSize: "0.82rem", color: "#854d0e" }}>
              {bn ? "নতুন ক্লাব সদস্য নিবন্ধনের জন্য অ্যাডমিনের সাথে যোগাযোগ করুন।" : "Club member registration is managed in the Admin Portal only."}
            </div>
          )}
          {members.length === 0 ? <p className="data-empty">No club members registered yet.</p> : members.map(m => {
            const isOwnProfile = Boolean(user?.email && m.email && user.email.toLowerCase() === m.email.toLowerCase());
            const canSeeCode = isManager || isOwnProfile;
            return (
              <div key={m.id} style={{ display: "grid", gap: 6, padding: "10px 0", borderBottom: "1px solid #f5f5f4", fontSize: "0.86rem" }}>
                <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 8 }}>
                  <span><b>{m.memberCode}</b> — {m.fullName} ({m.phone})</span>
                  <span>
                    Deposit: <b>{formatEuroFromCents(m.depositCents ?? 0)}</b> · Limit: <b>{formatEuroFromCents(m.creditLimitCents)}</b> · Due: <b style={{ color: "#b45309" }}>{formatEuroFromCents(m.outstandingCents)}</b>
                  </span>
                </div>
                {canSeeCode && (
                  <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 8, background: "#faf8f5", padding: "6px 10px", borderRadius: 8 }}>
                    <span style={{ fontSize: "0.78rem" }}><KeyRound size={12} style={{ display: "inline", marginRight: 4 }} />6-Digit PIN: <b style={{ letterSpacing: "0.15em" }}>{m.secretCode || "—"}</b></span>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={pinDraft[m.id] ?? ""}
                      onChange={e => setPinDraft(prev => ({ ...prev, [m.id]: e.target.value.replace(/\D/g, "").slice(0, 6) }))}
                      placeholder="New 6-digit PIN"
                      style={{ width: 140, padding: "4px 8px", borderRadius: 6, border: "1px solid #d6d3d1", fontSize: "0.78rem" }}
                    />
                    <button type="button" className="button admin-secondary" style={{ padding: "4px 10px", fontSize: "0.75rem" }} onClick={() => updateMemberSecretCode(m.id, pinDraft[m.id] ?? "")}>
                      Change PIN
                    </button>
                  </div>
                )}
                {canSeeCode && (m.paymentHistory?.length ?? 0) > 0 && (
                  <div style={{ background: "#f8fafc", border: "1px solid #e2e8f0", borderRadius: 10, padding: "8px 10px", display: "grid", gap: 5 }}>
                    <b style={{ fontSize: "0.76rem", color: "#14532d" }}>
                      {bn ? "পেমেন্ট ও অর্ডার ইতিহাস" : "Payment & Order History"} ({m.paymentHistory!.length})
                    </b>
                    {m.paymentHistory!.slice(0, 10).map(h => (
                      <div key={h.id} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", gap: 6, fontSize: "0.75rem", borderTop: "1px solid #e2e8f0", paddingTop: 4 }}>
                        <span>
                          <b style={{ color: h.type === "REPAYMENT" ? "#166534" : h.type === "REVERSAL" ? "#475569" : "#b45309" }}>
                            [{h.type}]
                          </b>{" "}
                          {h.orderNumber ? <b>{h.orderNumber}</b> : null}
                          {h.itemsSummary ? ` · ${h.itemsSummary}` : ""}
                          <small style={{ color: "#64748b", marginLeft: 6 }}>
                            {new Date(h.createdAt).toLocaleString()}
                          </small>
                        </span>
                        <span>
                          <b>{formatEuroFromCents(h.amountCents)}</b>{" "}
                          <small style={{ color: "#64748b" }}>(Bal: {formatEuroFromCents(h.balanceAfterCents)})</small>
                        </span>
                      </div>
                    ))}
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
                      const createdAt = new Date().toISOString();
                      const repayHist: KioskMemberPaymentEntry = {
                        id: `mph-${Date.now()}`,
                        type: "REPAYMENT",
                        method: "REPAYMENT",
                        amountCents: -cents,
                        balanceAfterCents: nextBal,
                        itemsSummary: repayNote || "Repayment",
                        createdAt,
                      };
                      save("musafir-kiosk-members", members.map(m => (m.id === selectedCreditMember.id ? { ...m, outstandingCents: nextBal, paymentHistory: [repayHist, ...(m.paymentHistory ?? [])] } : m)), setMembers);
                      save("musafir-kiosk-ledger", [{ id: `kl-${Date.now()}`, memberId: selectedCreditMember.id, entryType: "REPAYMENT" as const, amountCents: -cents, balanceAfterCents: nextBal, description: repayNote || "Repayment", createdAt }, ...ledger], setLedger);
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
                            const createdAt = new Date().toISOString();
                            const revHist: KioskMemberPaymentEntry = {
                              id: `mph-${Date.now()}`,
                              type: "REVERSAL",
                              method: "REVERSAL",
                              amountCents: rev,
                              balanceAfterCents: nextBal,
                              itemsSummary: `Reversal of ${l.id}`,
                              createdAt,
                            };
                            save("musafir-kiosk-members", members.map(m => (m.id === selectedCreditMember.id ? { ...m, outstandingCents: nextBal, paymentHistory: [revHist, ...(m.paymentHistory ?? [])] } : m)), setMembers);
                            save("musafir-kiosk-ledger", [{ id: `kr-${Date.now()}`, memberId: selectedCreditMember.id, entryType: "REVERSAL" as const, amountCents: rev, balanceAfterCents: nextBal, description: `Reversal of ${l.id}`, createdAt }, ...ledger], setLedger);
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

      {/* REPORTS & CSV + DAILY PRODUCT-WISE & VENDOR-WISE SALES SUMMARY */}
      {subTab === "reports" && (() => {
        const reportOrders = reportDate
          ? orders.filter(o => toLocalDateKey(o.createdAt) === reportDate)
          : orders;
        const reportExpenses = reportDate
          ? expenses.filter(e => toLocalDateKey(e.createdAt) === reportDate)
          : expenses;
        const reportRevenueCents = reportOrders.reduce((s, o) => s + (Number(o.totalCents) || 0), 0);
        const reportDiscountCents = reportOrders.reduce((s, o) => s + (Number(o.discountCents) || 0), 0);
        const reportExpenseCents = reportExpenses.reduce((s, e) => s + (Number(e.amountCents) || 0), 0);
        const dateSuffix = reportDate || "all-dates";
        const availableDates = Array.from(new Set(orders.map(o => toLocalDateKey(o.createdAt)))).sort().reverse();

        const vendorMap = new Map<string, { vendor: string; items: number; revenueCents: number; products: Map<string, { qty: number; revCents: number; unit: string }> }>();
        reportOrders.forEach(o => {
          (o.items || []).forEach(item => {
            const pMatch = products.find(p => p.id === item.productId);
            const vName = item.vendor || pMatch?.vendor || "Unassigned";
            const unit = item.qtyLabel?.endsWith("g") ? "g" : "pcs";
            const entry = vendorMap.get(vName) ?? { vendor: vName, items: 0, revenueCents: 0, products: new Map() };
            entry.items += 1;
            const lineCents = Number(item.lineTotalCents) || 0;
            entry.revenueCents += lineCents;
            const prodKey = item.batchLabel ? `${item.name} (${item.batchLabel})` : item.name;
            const prev = entry.products.get(prodKey) ?? { qty: 0, revCents: 0, unit };
            prev.qty += Number(item.quantity) || 0;
            prev.revCents += lineCents;
            entry.products.set(prodKey, prev);
            vendorMap.set(vName, entry);
          });
        });
        const vendorRows = Array.from(vendorMap.values()).sort((a, b) => b.revenueCents - a.revenueCents);
        const vendorTotalCents = vendorRows.reduce((s, v) => s + v.revenueCents, 0);
        const vendorCsvRows = vendorRows.flatMap(v =>
          Array.from(v.products.entries()).map(([prodName, d]) => [
            reportDate || "All Dates",
            v.vendor,
            prodName,
            `${d.qty} ${d.unit}`,
            (d.revCents / 100).toFixed(2),
          ]),
        );

        const productMap = new Map<string, { name: string; unit: string; totalQty: number; orderCount: number; revenueCents: number; vendors: Set<string> }>();
        reportOrders.forEach(o => {
          const seenInOrder = new Set<string>();
          (o.items || []).forEach(item => {
            const pMatch = products.find(p => p.id === item.productId);
            const vName = item.vendor || pMatch?.vendor || "Unassigned";
            const unit = item.qtyLabel?.endsWith("g") ? "g" : "pcs";
            const prodKey = item.batchLabel ? `${item.name} (${item.batchLabel})` : item.name;
            const entry = productMap.get(prodKey) ?? { name: prodKey, unit, totalQty: 0, orderCount: 0, revenueCents: 0, vendors: new Set<string>() };
            entry.totalQty += Number(item.quantity) || 0;
            entry.revenueCents += Number(item.lineTotalCents) || 0;
            entry.vendors.add(vName);
            if (!seenInOrder.has(prodKey)) {
              entry.orderCount += 1;
              seenInOrder.add(prodKey);
            }
            productMap.set(prodKey, entry);
          });
        });
        const productRows = Array.from(productMap.values()).sort((a, b) => b.revenueCents - a.revenueCents);
        const productTotalCents = productRows.reduce((s, p) => s + p.revenueCents, 0);
        const netMatchesProducts = productTotalCents - reportDiscountCents === reportRevenueCents;
        const productCsvRows = productRows.map(p => [
          reportDate || "All Dates",
          p.name,
          `${p.totalQty} ${p.unit}`,
          String(p.orderCount),
          Array.from(p.vendors).join(" | "),
          (p.revenueCents / 100).toFixed(2),
        ]);

        const applyProductSummaryEdit = (
          prodKey: string,
          patch: { vendor?: string; totalQty?: number; revenueCents?: number },
        ) => {
          const matches: { orderId: string; itemIdx: number; qty: number; lineCents: number; productId: string }[] = [];
          reportOrders.forEach(o => {
            (o.items || []).forEach((it, idx) => {
              const key = it.batchLabel ? `${it.name} (${it.batchLabel})` : it.name;
              if (key === prodKey) {
                matches.push({ orderId: o.id, itemIdx: idx, qty: Number(it.quantity) || 0, lineCents: Number(it.lineTotalCents) || 0, productId: it.productId });
              }
            });
          });
          if (!matches.length) return;

          // Save untouched backup BEFORE first edit
          saveOriginalBackupIfMissing();

          const currentTotalQty = matches.reduce((s, m) => s + m.qty, 0);
          const currentTotalCents = matches.reduce((s, m) => s + m.lineCents, 0);

          // Exact deterministic delta map — NEVER touches unrelated products or rescales unaffected lines
          const qtyOverride = new Map<string, number>();
          const centsOverride = new Map<string, number>();

          if (patch.totalQty !== undefined && patch.totalQty !== currentTotalQty) {
            const targetQty = Math.max(matches.length, Math.round(patch.totalQty));
            let delta = targetQty - currentTotalQty;
            if (delta > 0) {
              // Increase only the first matching line
              const m = matches[0];
              qtyOverride.set(`${m.orderId}:${m.itemIdx}`, m.qty + delta);
            } else if (delta < 0) {
              // Decrease line-by-line keeping each line >= 1
              for (const m of matches) {
                if (delta === 0) break;
                const canReduce = Math.max(0, m.qty - 1);
                if (canReduce === 0) continue;
                const take = Math.min(canReduce, Math.abs(delta));
                qtyOverride.set(`${m.orderId}:${m.itemIdx}`, m.qty - take);
                delta += take;
              }
            }
          }

          if (patch.revenueCents !== undefined && patch.revenueCents !== currentTotalCents) {
            const targetCents = Math.max(0, Math.round(patch.revenueCents));
            let delta = targetCents - currentTotalCents;
            if (delta > 0) {
              const m = matches[0];
              centsOverride.set(`${m.orderId}:${m.itemIdx}`, m.lineCents + delta);
            } else if (delta < 0) {
              for (const m of matches) {
                if (delta === 0) break;
                const take = Math.min(m.lineCents, Math.abs(delta));
                centsOverride.set(`${m.orderId}:${m.itemIdx}`, m.lineCents - take);
                delta += take;
              }
            }
          }

          const vendorMatchKeys = new Set(matches.map(m => `${m.orderId}:${m.itemIdx}`));
          const updated = orders.map(o => {
            const hasMatch = (o.items || []).some((_, idx) => vendorMatchKeys.has(`${o.id}:${idx}`));
            if (!hasMatch) return o;
            let orderTouched = false;
            const nextItems = (o.items || []).map((it, idx) => {
              const k = `${o.id}:${idx}`;
              if (!vendorMatchKeys.has(k)) return it;
              const unit = it.qtyLabel?.endsWith("g") ? "g" : "pcs";
              const oldQty = Number(it.quantity) || 1;
              let nextQty = oldQty;
              let nextCents = Number(it.lineTotalCents) || 0;
              let nextVendor = it.vendor;

              if (qtyOverride.has(k)) {
                nextQty = qtyOverride.get(k)!;
                orderTouched = true;
                const pMatch = products.find(p => p.id === it.productId);
                if (pMatch) {
                  nextCents = calculateLineTotalCents(pMatch.sellingPriceCents, pMatch.pricingStepQty, nextQty);
                } else if (oldQty > 0) {
                  nextCents = Math.round(((Number(it.lineTotalCents) || 0) * nextQty) / oldQty);
                }
              }

              if (centsOverride.has(k)) {
                nextCents = centsOverride.get(k)!;
                orderTouched = true;
              }

              if (patch.vendor !== undefined) {
                nextVendor = patch.vendor;
                orderTouched = true;
              }

              if (!orderTouched) return it;
              return {
                ...it,
                ...(nextVendor !== undefined ? { vendor: nextVendor } : {}),
                quantity: nextQty,
                qtyLabel: `${nextQty} ${unit}`,
                lineTotalCents: nextCents,
              };
            });
            if (!orderTouched) return o;
            const nextSub = nextItems.reduce((s, it) => s + (Number(it.lineTotalCents) || 0), 0);
            const nextDisc = Math.min(nextSub, Math.max(0, Number(o.discountCents) || 0));
            const nextOrder: KioskOrder = {
              ...o,
              items: nextItems,
              subtotalCents: nextSub,
              discountCents: nextDisc,
              totalCents: Math.max(0, nextSub - nextDisc),
            };
            syncOrderToCloud(nextOrder);
            return nextOrder;
          });

          save("musafir-kiosk-orders", updated, setOrders);
          log("PRODUCT_REPORT_EDITED", `${prodKey} (${reportDate || "All"})`);
          notify(bn ? `✓ "${prodKey}" আপডেট হয়েছে — অন্য কোনো পণ্য পরিবর্তন হয়নি।` : `✓ Updated "${prodKey}" — no other products touched.`);
        };

        const reportVendorOptions = Array.from(new Set([
          "RDX", "Rashed", "Haider", "Haidan",
          ...products.map(p => p.vendor || "").filter(Boolean),
          ...vendorRows.map(v => v.vendor),
        ]));

        const bulkReassignVendor = () => {
          const toV = bulkToVendor.trim();
          if (!toV) return;
          const periodIds = new Set(reportOrders.map(o => o.id));
          let changed = 0;
          const nextOrders = orders.map(o => {
            if (!periodIds.has(o.id)) return o;
            let touched = false;
            const nextItems = (o.items || []).map(it => {
              const pMatch = products.find(p => p.id === it.productId);
              const curV = it.vendor || pMatch?.vendor || "Unassigned";
              if (bulkFromVendor === "__ALL__" || curV === bulkFromVendor) {
                touched = true;
                changed += 1;
                return { ...it, vendor: toV };
              }
              return it;
            });
            if (!touched) return o;
            const nextOrder = { ...o, items: nextItems };
            syncOrderToCloud(nextOrder);
            return nextOrder;
          });
          if (changed === 0) {
            notify(bn ? "পরিবর্তন করার মতো কোনো লাইন পাওয়া যায়নি।" : "No matching lines found for that vendor.");
            return;
          }
          save("musafir-kiosk-orders", nextOrders, setOrders);
          log("BULK_VENDOR_REASSIGN", `${bulkFromVendor} -> ${toV} (${changed} lines, ${dateSuffix})`);
          notify(bn ? `✓ ${changed}টি লাইন "${toV}" ভেন্ডরে স্থানান্তর হয়েছে।` : `✓ Reassigned ${changed} line(s) to "${toV}" across all tables.`);
        };

        const bulkScaleTotalSales = () => {
          const targetCents = Math.round((Number(bulkTargetEuro) || 0) * 100);
          if (targetCents <= 0 || !reportOrders.length) {
            notify(bn ? "সঠিক মোট বিক্রয় পরিমাণ (€) লিখুন।" : "Enter a valid positive target total (€).");
            return;
          }
          const periodIds = new Set(reportOrders.map(o => o.id));
          const allLines: { orderId: string; idx: number; lineCents: number }[] = [];
          reportOrders.forEach(o => {
            (o.items || []).forEach((it, idx) => {
              allLines.push({ orderId: o.id, idx, lineCents: Math.max(0, Number(it.lineTotalCents) || 0) });
            });
          });
          const curGross = allLines.reduce((s, l) => s + l.lineCents, 0);
          if (curGross <= 0 || allLines.length === 0) return;

          // Proportional exact integer-cent allocation with remainder on last line
          const newLineCents = new Map<string, number>();
          let remaining = targetCents;
          allLines.forEach((l, i) => {
            const val = i === allLines.length - 1
              ? Math.max(0, remaining)
              : Math.max(0, Math.round((l.lineCents * targetCents) / curGross));
            remaining -= val;
            newLineCents.set(`${l.orderId}:${l.idx}`, val);
          });

          const nextOrders = orders.map(o => {
            if (!periodIds.has(o.id)) return o;
            const nextItems = (o.items || []).map((it, idx) => ({
              ...it,
              lineTotalCents: newLineCents.get(`${o.id}:${idx}`) ?? it.lineTotalCents,
            }));
            const nextSub = nextItems.reduce((s, it) => s + (Number(it.lineTotalCents) || 0), 0);
            const nextOrder: KioskOrder = {
              ...o,
              items: nextItems,
              subtotalCents: nextSub,
              discountCents: 0,
              totalCents: nextSub,
            };
            syncOrderToCloud(nextOrder);
            return nextOrder;
          });
          save("musafir-kiosk-orders", nextOrders, setOrders);
          setBulkTargetEuro("");
          log("BULK_TOTAL_SCALED", `${dateSuffix}: ${formatEuroFromCents(curGross)} -> ${formatEuroFromCents(targetCents)}`);
          notify(bn ? `✓ মোট বিক্রয় ${formatEuroFromCents(targetCents)}-এ সমন্বয় হয়েছে।` : `✓ Scaled period total to ${formatEuroFromCents(targetCents)} across all tables.`);
        };

        const addBulkSaleEntry = (e: FormEvent) => {
          e.preventDefault();
          const qty = Math.max(1, Math.round(Number(bulkProdQty) || 1));
          const amountCents = Math.max(0, Math.round((Number(bulkProdEuro) || 0) * 100));
          if (!bulkProdName.trim() || amountCents <= 0) {
            notify(bn ? "পণ্যের নাম ও মোট বিক্রয় (€) লিখুন।" : "Enter product name and positive amount (€).");
            return;
          }
          const targetDateStr = reportDate || todayKey;
          const activeEvent = events.find(ev => ev.id === activeEventId) ?? events[0];
          const isoDate = `${targetDateStr}T12:00:00.000Z`;
          const key = `bulk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
          const ordNum = `BULK-${targetDateStr.replace(/-/g, "")}-${String(orders.length + 1).padStart(4, "0")}`;
          const newOrder: KioskOrder = {
            id: `ko-${Date.now()}`,
            orderNumber: ordNum,
            idempotencyKey: key,
            eventId: activeEvent?.id || "kev-1",
            eventName: activeEvent?.name || "Bulk Entry",
            cashierName,
            items: [{
              productId: `bulk-${bulkProdName.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-")}`,
              name: bulkProdName.trim(),
              qtyLabel: `${qty} ${bulkProdUnit}`,
              quantity: qty,
              lineTotalCents: amountCents,
              vendor: bulkProdVendor.trim() || "RDX",
            }],
            subtotalCents: amountCents,
            discountCents: 0,
            taxCents: calculateTaxCents(amountCents, 700),
            totalCents: amountCents,
            paymentMethod: bulkPayMethod,
            paymentStatus: "PAID",
            notes: "Bulk sales summary entry",
            createdOffline: !online,
            createdAt: isoDate,
          };
          const nextOrders = [newOrder, ...orders];
          save("musafir-kiosk-orders", nextOrders, setOrders);
          syncOrderToCloud(newOrder);
          log("BULK_SALE_ADDED", `${ordNum} ${bulkProdName.trim()} (${qty}${bulkProdUnit}) ${formatEuroFromCents(amountCents)} [${bulkProdVendor}]`);
          setBulkProdName("");
          setBulkProdQty("1");
          setBulkProdEuro("");
          notify(bn ? `✓ বাল্ক বিক্রি ${formatEuroFromCents(amountCents)} যোগ হয়েছে।` : `✓ Added bulk sale ${ordNum} (${formatEuroFromCents(amountCents)}).`);
        };

        return (
          <section className="data-card" style={{ display: "grid", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <div>
                <h2 style={{ margin: 0 }}>{bn ? "দৈনিক রিপোর্ট ও CSV এক্সপোর্ট" : "Daily Reports & CSV Export"}</h2>
                <small style={{ color: "#57534e" }}>
                  {reportDate ? `${bn ? "তারিখ:" : "Date:"} ${reportDate}` : (bn ? "সকল তারিখ একত্রে" : "All Dates Combined")} · {reportOrders.length} {bn ? "টি অর্ডার" : "order(s)"}
                </small>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                <button type="button" className="button button-dark" style={{ background: showReportEditor ? "#b48a3e" : "#14532d" }} onClick={() => setShowReportEditor(!showReportEditor)}>
                  <Edit3 size={14} /> {showReportEditor ? (bn ? "এডিটর বন্ধ" : "Close Editor") : (bn ? "বিক্রয় / Qty / ভেন্ডর এডিট" : "Edit Qty / Vendor")}
                </button>
                <button type="button" className="button admin-secondary" disabled={!online || refreshingCloud} onClick={() => void syncOrdersFromCloud(false)}>
                  <RefreshCw size={14} /> {refreshingCloud ? "Syncing..." : (bn ? "ক্লাউড সিংক" : "Sync Cloud")}
                </button>
                <button type="button" className="button admin-secondary" onClick={restoreOriginalOrders} title="Restore pre-edit original quantities and amounts">
                  <RotateCcw size={14} /> {bn ? "আসল মান ফিরান" : "Restore Original"}
                </button>
                <button type="button" className="button admin-secondary" onClick={() => printKioskPaymentPoster(payConfig)}>
                  <Printer size={14} /> {bn ? "QR PDF" : "QR PDF"}
                </button>
                <button type="button" className="button admin-secondary" onClick={() => downloadKioskCsv(`musafir-kiosk-products-${dateSuffix}.csv`, ["Date", "Product", "Total Qty", "Orders", "Vendors", "Revenue EUR"], productCsvRows)}>
                  <Download size={14} /> {bn ? "পণ্য CSV" : "Product CSV"}
                </button>
                <button type="button" className="button admin-secondary" onClick={() => downloadKioskCsv(`musafir-kiosk-vendors-${dateSuffix}.csv`, ["Date", "Vendor", "Product", "Total Qty", "Total EUR"], vendorCsvRows)}>
                  <Download size={14} /> {bn ? "ভেন্ডর CSV" : "Vendor CSV"}
                </button>
                <button type="button" className="button button-dark" onClick={() => downloadKioskCsv(`musafir-kiosk-sales-${dateSuffix}.csv`, ["Order", "Date", "Event", "Method", "Member", "Vendors", "Subtotal EUR", "Discount EUR", "Total EUR"], reportOrders.map(o => [o.orderNumber, toLocalDateKey(o.createdAt), o.eventName, o.paymentMethod, o.memberCode ?? "", Array.from(new Set((o.items || []).map(i => i.vendor || products.find(p => p.id === i.productId)?.vendor || "Unassigned"))).join(" | "), ((o.subtotalCents || 0) / 100).toFixed(2), ((o.discountCents || 0) / 100).toFixed(2), ((o.totalCents || 0) / 100).toFixed(2)]))}>
                  <Download size={14} /> Sales CSV
                </button>
              </div>
            </div>

            {/* Daily Date Selector Bar */}
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, background: "#faf8f5", border: "1px solid #e7e0d2", borderRadius: 12, padding: "8px 10px" }}>
              <b style={{ fontSize: "0.78rem", color: "#14532d", marginRight: 4 }}>{bn ? "তারিখ নির্বাচন:" : "Report Date:"}</b>
              <button type="button" className={`button ${reportDate === "" ? "button-dark" : "admin-secondary"}`} style={{ padding: "5px 10px", fontSize: "0.74rem" }} onClick={() => setReportDate("")}>
                {bn ? "সব তারিখ" : "All Dates"}
              </button>
              <button type="button" className={`button ${reportDate === todayKey ? "button-dark" : "admin-secondary"}`} style={{ padding: "5px 10px", fontSize: "0.74rem" }} onClick={() => setReportDate(todayKey)}>
                {bn ? "আজ" : "Today"}
              </button>
              <button type="button" className={`button ${reportDate === yesterdayKey ? "button-dark" : "admin-secondary"}`} style={{ padding: "5px 10px", fontSize: "0.74rem" }} onClick={() => setReportDate(yesterdayKey)}>
                {bn ? "গতকাল" : "Yesterday"}
              </button>
              <input
                type="date"
                value={reportDate}
                onChange={e => setReportDate(e.target.value)}
                style={{ padding: "4px 8px", borderRadius: 8, border: "1px solid #d6cbb5", fontSize: "0.76rem", background: "#fff" }}
              />
              {availableDates.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 4 }}>
                  {availableDates.slice(0, 6).map(d => (
                    <button
                      key={d}
                      type="button"
                      onClick={() => setReportDate(d)}
                      style={{ border: reportDate === d ? "1.5px solid #14532d" : "1px solid #d6cbb5", background: reportDate === d ? "#f0fdf4" : "#fff", color: "#14532d", borderRadius: 999, padding: "2px 8px", fontSize: "0.7rem", fontWeight: 700, cursor: "pointer" }}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Summary KPIs + Reconciliation Check */}
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))" }}>
              <div><small>{bn ? "মোট বিক্রি" : "Revenue"}</small><b style={{ display: "block", fontSize: "1.2rem", color: "#14532d" }}>{formatEuroFromCents(reportRevenueCents)}</b></div>
              <div><small>{bn ? "ডিসকাউন্ট" : "Discounts"}</small><b style={{ display: "block", fontSize: "1.2rem", color: "#b45309" }}>{formatEuroFromCents(reportDiscountCents)}</b></div>
              <div><small>{bn ? "খরচ" : "Expenses"}</small><b style={{ display: "block", fontSize: "1.2rem" }}>{formatEuroFromCents(reportExpenseCents)}</b></div>
              <div><small>{bn ? "নিট লাভ" : "Net Margin"}</small><b style={{ display: "block", fontSize: "1.2rem" }}>{formatEuroFromCents(reportRevenueCents - reportExpenseCents)}</b></div>
              <div><small>{bn ? "মোট বাকি" : "Outstanding Credit"}</small><b style={{ display: "block", fontSize: "1.2rem" }}>{formatEuroFromCents(outstandingTotal)}</b></div>
            </div>

            <div style={{ fontSize: "0.76rem", fontWeight: 700, color: netMatchesProducts ? "#166534" : "#b91c1c", background: netMatchesProducts ? "#f0fdf4" : "#fef2f2", border: `1px solid ${netMatchesProducts ? "#86efac" : "#fca5a5"}`, borderRadius: 8, padding: "6px 10px" }}>
              {netMatchesProducts
                ? `✓ Reconciled: Products (${formatEuroFromCents(productTotalCents)}) − Discounts (${formatEuroFromCents(reportDiscountCents)}) = Revenue (${formatEuroFromCents(reportRevenueCents)})`
                : `⚠ Check difference: Products (${formatEuroFromCents(productTotalCents)}) − Discounts (${formatEuroFromCents(reportDiscountCents)}) vs Revenue (${formatEuroFromCents(reportRevenueCents)}) — click "Sync Cloud" above to pull all orders from every tablet.`}
            </div>

            {/* Bulk Edit & Bulk Total Sales Adjustment Panel */}
            <div style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 12, padding: 12, display: "grid", gap: 10 }}>
              <h3 style={{ margin: 0, fontSize: "0.9rem", color: "#92400e" }}>
                {bn ? "বাল্ক পরিবর্তন ও মোট বিক্রয় সমন্বয় (Bulk Edit)" : "Bulk Edit & Total Sales Adjustment"} {reportDate ? `(${reportDate})` : "(All Dates)"}
              </h3>
              <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
                {/* Bulk Vendor Reassign */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 5, alignItems: "center", background: "#fff", border: "1px solid #fde68a", borderRadius: 8, padding: "7px 8px", fontSize: "0.76rem" }}>
                  <b>{bn ? "ভেন্ডর বদলান:" : "Vendor:"}</b>
                  <select value={bulkFromVendor} onChange={e => setBulkFromVendor(e.target.value)} style={{ padding: "4px 6px", borderRadius: 6, border: "1px solid #d6cbb5", fontSize: "0.75rem" }}>
                    <option value="__ALL__">All Vendors</option>
                    {reportVendorOptions.map(vn => <option key={vn} value={vn}>{vn}</option>)}
                  </select>
                  <span>→</span>
                  <input list="kiosk-product-vendors" value={bulkToVendor} onChange={e => setBulkToVendor(e.target.value)} placeholder="New vendor" style={{ width: 92, padding: "4px 6px", borderRadius: 6, border: "1px solid #d6cbb5", fontSize: "0.75rem" }} />
                  <button type="button" className="button button-dark" style={{ padding: "4px 10px", fontSize: "0.72rem" }} onClick={bulkReassignVendor}>
                    Apply All
                  </button>
                </div>
                {/* Bulk Scale Total Sales */}
                <div style={{ display: "flex", flexWrap: "wrap", gap: 5, alignItems: "center", background: "#fff", border: "1px solid #fde68a", borderRadius: 8, padding: "7px 8px", fontSize: "0.76rem" }}>
                  <b>{bn ? "মোট বিক্রি (€):" : "Set Total €:"}</b>
                  <input type="number" min={0} step={0.5} value={bulkTargetEuro} onChange={e => setBulkTargetEuro(e.target.value)} placeholder={(reportRevenueCents / 100).toFixed(2)} style={{ width: 92, padding: "4px 6px", borderRadius: 6, border: "1px solid #d6cbb5", fontSize: "0.75rem", fontWeight: 700 }} />
                  <button type="button" className="button button-dark" style={{ padding: "4px 10px", fontSize: "0.72rem", background: "#b45309" }} onClick={bulkScaleTotalSales}>
                    Scale to Target
                  </button>
                </div>
              </div>
              {/* Quick Add Bulk Sale Entry */}
              <form onSubmit={addBulkSaleEntry} style={{ display: "grid", gap: 5, gridTemplateColumns: "repeat(auto-fit, minmax(98px, 1fr))", alignItems: "center", background: "#fff", border: "1px solid #fde68a", borderRadius: 8, padding: "7px 8px" }}>
                <input value={bulkProdName} onChange={e => setBulkProdName(e.target.value)} placeholder={bn ? "পণ্য যোগ করুন" : "+ Bulk product"} required style={{ padding: "5px 7px", borderRadius: 6, border: "1px solid #d6cbb5", fontSize: "0.75rem" }} />
                <input list="kiosk-product-vendors" value={bulkProdVendor} onChange={e => setBulkProdVendor(e.target.value)} placeholder="Vendor" style={{ padding: "5px 7px", borderRadius: 6, border: "1px solid #d6cbb5", fontSize: "0.75rem" }} />
                <div style={{ display: "flex", gap: 3 }}>
                  <input type="number" min={1} value={bulkProdQty} onChange={e => setBulkProdQty(e.target.value)} placeholder="Qty" style={{ width: "60%", padding: "5px", borderRadius: 6, border: "1px solid #d6cbb5", fontSize: "0.75rem" }} />
                  <select value={bulkProdUnit} onChange={e => setBulkProdUnit(e.target.value as "pcs" | "g")} style={{ width: "40%", padding: "5px 2px", borderRadius: 6, border: "1px solid #d6cbb5", fontSize: "0.72rem" }}>
                    <option value="pcs">pcs</option>
                    <option value="g">g</option>
                  </select>
                </div>
                <input type="number" min={0} step={0.5} value={bulkProdEuro} onChange={e => setBulkProdEuro(e.target.value)} placeholder="Total €" required style={{ padding: "5px 7px", borderRadius: 6, border: "1px solid #d6cbb5", fontSize: "0.75rem", fontWeight: 700 }} />
                <select value={bulkPayMethod} onChange={e => setBulkPayMethod(e.target.value as PayMethod)} style={{ padding: "5px 6px", borderRadius: 6, border: "1px solid #d6cbb5", fontSize: "0.74rem" }}>
                  <option value="CASH">Cash</option>
                  <option value="REVOLUT">Bank</option>
                  <option value="PAYPAL_FF">PayPal</option>
                  <option value="CARD">Card</option>
                </select>
                <button type="submit" className="button button-dark" style={{ padding: "5px 10px", fontSize: "0.74rem" }}>
                  <Plus size={12} /> {bn ? "বাল্ক যোগ" : "Add Bulk Sale"}
                </button>
              </form>
            </div>

            <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 12, padding: 12, display: "grid", gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: "0.95rem", color: "#14532d" }}>
                {bn ? "দৈনিক পণ্য ভিত্তিক বিক্রয় রিপোর্ট" : "Daily Product-Wise Sales Report"} {reportDate ? `(${reportDate})` : ""}
              </h3>
              {productRows.length === 0 ? (
                <small style={{ color: "#57534e" }}>{bn ? "এই তারিখে কোনো বিক্রি হয়নি।" : "No product sales recorded for this date."}</small>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.84rem" }}>
                    <thead>
                      <tr style={{ borderBottom: "1.5px solid #86efac", textAlign: "left", color: "#14532d" }}>
                        <th style={{ padding: "6px 4px" }}>{bn ? "পণ্য" : "Product"}</th>
                        <th style={{ padding: "6px 4px", textAlign: "right" }}>{bn ? "মোট পরিমাণ" : "Total Qty"}</th>
                        <th style={{ padding: "6px 4px", textAlign: "right" }}>{bn ? "অর্ডার" : "Orders"}</th>
                        <th style={{ padding: "6px 4px" }}>{bn ? "ভেন্ডর" : "Vendor(s)"}</th>
                        <th style={{ padding: "6px 4px", textAlign: "right" }}>{bn ? "বিক্রয় (€)" : "Revenue"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {productRows.map(p => {
                        const vendorStr = Array.from(p.vendors).join(", ");
                        return (
                          <tr key={p.name} style={{ borderBottom: "1px solid #dcfce7" }}>
                            <td style={{ padding: "6px 4px", fontWeight: 700 }}>{p.name}</td>
                            <td style={{ padding: "6px 4px", textAlign: "right", whiteSpace: "nowrap" }}>
                              <input
                                key={`${p.name}-qty-${p.totalQty}-${dateSuffix}`}
                                type="number"
                                min={1}
                                defaultValue={p.totalQty}
                                onBlur={e => {
                                  const nextQty = Math.round(Number(e.target.value));
                                  if (Number.isFinite(nextQty) && nextQty >= 1 && nextQty !== p.totalQty) {
                                    applyProductSummaryEdit(p.name, { totalQty: nextQty });
                                  }
                                }}
                                onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                                style={{ width: 64, padding: "3px 6px", borderRadius: 6, border: "1px solid #86efac", textAlign: "right", fontWeight: 700, background: "#fff", fontSize: "0.82rem" }}
                              />{" "}
                              <small style={{ color: "#57534e", fontWeight: 700 }}>{p.unit}</small>
                            </td>
                            <td style={{ padding: "6px 4px", textAlign: "right" }}>{p.orderCount}</td>
                            <td style={{ padding: "6px 4px" }}>
                              <input
                                key={`${p.name}-v-${vendorStr}-${dateSuffix}`}
                                list="kiosk-product-vendors"
                                defaultValue={vendorStr}
                                onBlur={e => {
                                  const nextVendor = e.target.value.trim();
                                  if (nextVendor && nextVendor !== vendorStr) {
                                    applyProductSummaryEdit(p.name, { vendor: nextVendor });
                                  }
                                }}
                                onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                                style={{ width: 112, padding: "3px 6px", borderRadius: 6, border: "1px solid #86efac", background: "#fff", fontSize: "0.8rem" }}
                              />
                            </td>
                            <td style={{ padding: "6px 4px", textAlign: "right", whiteSpace: "nowrap" }}>
                              <input
                                key={`${p.name}-rev-${p.revenueCents}-${dateSuffix}`}
                                type="number"
                                min={0}
                                step={0.1}
                                defaultValue={(p.revenueCents / 100).toFixed(2)}
                                onBlur={e => {
                                  const nextCents = Math.round((Number(e.target.value) || 0) * 100);
                                  if (nextCents >= 0 && nextCents !== p.revenueCents) {
                                    applyProductSummaryEdit(p.name, { revenueCents: nextCents });
                                  }
                                }}
                                onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                                style={{ width: 78, padding: "3px 6px", borderRadius: 6, border: "1px solid #14532d", textAlign: "right", fontWeight: 800, color: "#14532d", background: "#fff", fontSize: "0.82rem" }}
                              />
                            </td>
                          </tr>
                        );
                      })}
                      <tr style={{ borderTop: "2px solid #14532d", fontWeight: 800, background: "#dcfce7" }}>
                        <td colSpan={4} style={{ padding: "7px 4px", color: "#14532d" }}>{bn ? "মোট (সব পণ্য)" : "Total (All Products)"}</td>
                        <td style={{ padding: "7px 4px", textAlign: "right", color: "#14532d" }}>{formatEuroFromCents(productTotalCents)}</td>
                      </tr>
                    </tbody>
                  </table>
                  <datalist id="kiosk-product-vendors">
                    {reportVendorOptions.map(vn => <option key={vn} value={vn} />)}
                  </datalist>
                  <small style={{ display: "block", marginTop: 6, color: "#166534", fontSize: "0.72rem" }}>
                    {bn
                      ? "💡 পরিমাণ, ভেন্ডর বা বিক্রয় (€) সরাসরি পরিবর্তন করে বাইরে ক্লিক করুন বা Enter চাপুন — সব টেবিল ও Firestore সাথে সাথে আপডেট হবে।"
                      : "💡 Edit Qty, Vendor, or Revenue (€) directly and press Enter or click outside — all tables & Firestore update automatically."}
                  </small>
                </div>
              )}
            </div>
            {/* Inline Editable Daily Sales Lines (updates ALL tables & Firestore live) */}
            {showReportEditor && (() => {
              const allKnownVendors = Array.from(new Set([
                "RDX", "Rashed", "Haider", "Haidan",
                ...products.map(p => p.vendor || "").filter(Boolean),
                ...vendorRows.map(v => v.vendor),
              ]));
              return (
                <div style={{ background: "#fff", border: "1.5px solid #14532d", borderRadius: 12, padding: 12, display: "grid", gap: 8 }}>
                  <div>
                    <h3 style={{ margin: 0, fontSize: "0.94rem", color: "#14532d" }}>
                      {bn ? "দৈনিক বিক্রয় এডিট (পণ্য, পরিমাণ, ভেন্ডর ও মূল্য)" : "Editable Daily Sales Lines (Product, Qty, Vendor & Amount)"}
                    </h3>
                    <small style={{ color: "#57534e" }}>
                      {bn
                        ? "যেকোনো পরিবর্তন সাথে সাথে Product Report, Vendor Report, Finance & Accounting এবং Firestore-এ আপডেট হবে।"
                        : "Every change immediately recalculates Product Report, Vendor Report, Finance & Accounting, Invoices, CSVs, and syncs to Firestore."}
                    </small>
                  </div>
                  <datalist id="kiosk-report-vendors">
                    {allKnownVendors.map(vn => <option key={vn} value={vn} />)}
                  </datalist>
                  {reportOrders.length === 0 ? (
                    <small style={{ color: "#78716c" }}>No orders to edit for this date.</small>
                  ) : (
                    <div style={{ overflowX: "auto", maxHeight: 360, overflowY: "auto" }}>
                      <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.78rem" }}>
                        <thead>
                          <tr style={{ borderBottom: "1.5px solid #14532d", textAlign: "left", color: "#14532d", background: "#f0fdf4" }}>
                            <th style={{ padding: "6px 5px" }}>Order #</th>
                            <th style={{ padding: "6px 5px" }}>Product Name</th>
                            <th style={{ padding: "6px 5px", textAlign: "right" }}>Qty</th>
                            <th style={{ padding: "6px 5px" }}>Vendor</th>
                            <th style={{ padding: "6px 5px", textAlign: "right" }}>Amount (€)</th>
                            <th style={{ padding: "6px 5px", width: 32 }} />
                          </tr>
                        </thead>
                        <tbody>
                          {reportOrders.flatMap(o =>
                            (o.items || []).map((it, idx) => {
                              const pMatch = products.find(p => p.id === it.productId);
                              const vVal = it.vendor || pMatch?.vendor || "";
                              const unit = it.qtyLabel?.endsWith("g") ? "g" : "pcs";
                              return (
                                <tr key={`${o.id}-${idx}`} style={{ borderBottom: "1px solid #e7e0d2" }}>
                                  <td style={{ padding: "5px 5px", fontWeight: 700, whiteSpace: "nowrap" }}>{o.orderNumber}</td>
                                  <td style={{ padding: "5px 5px" }}>
                                    <input
                                      value={it.name}
                                      onChange={e => updateOrderLineItem(o.id, idx, { name: e.target.value })}
                                      style={{ width: "100%", minWidth: 120, padding: "3px 6px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: "0.76rem", fontWeight: 600 }}
                                    />
                                  </td>
                                  <td style={{ padding: "5px 5px", textAlign: "right", whiteSpace: "nowrap" }}>
                                    <input
                                      type="number"
                                      min={1}
                                      value={it.quantity}
                                      onChange={e => updateOrderLineItem(o.id, idx, { quantity: Number(e.target.value) || 1 })}
                                      style={{ width: 62, padding: "3px 5px", borderRadius: 6, border: "1px solid #14532d", fontSize: "0.76rem", textAlign: "right", fontWeight: 700 }}
                                    />{" "}
                                    <small style={{ color: "#57534e", fontWeight: 700 }}>{unit}</small>
                                  </td>
                                  <td style={{ padding: "5px 5px" }}>
                                    <input
                                      list="kiosk-report-vendors"
                                      value={vVal}
                                      onChange={e => updateOrderLineItem(o.id, idx, { vendor: e.target.value })}
                                      placeholder="Vendor"
                                      style={{ width: 102, padding: "3px 6px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: "0.76rem" }}
                                    />
                                  </td>
                                  <td style={{ padding: "5px 5px", textAlign: "right" }}>
                                    <input
                                      type="number"
                                      step={0.1}
                                      min={0}
                                      value={((Number(it.lineTotalCents) || 0) / 100).toFixed(2)}
                                      onChange={e => updateOrderLineItem(o.id, idx, { lineTotalCents: Math.max(0, Math.round((Number(e.target.value) || 0) * 100)) })}
                                      style={{ width: 72, padding: "3px 6px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: "0.76rem", textAlign: "right", fontWeight: 700 }}
                                    />
                                  </td>
                                  <td style={{ padding: "5px 4px", textAlign: "center" }}>
                                    <button type="button" className="icon-danger" onClick={() => deleteOrderLineItem(o.id, idx)} title="Remove line">
                                      <Trash2 size={13} />
                                    </button>
                                  </td>
                                </tr>
                              );
                            }),
                          )}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })()}

            <div style={{ background: "#faf8f5", border: "1px solid #e7e0d2", borderRadius: 12, padding: 12, display: "grid", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                <h3 style={{ margin: 0, fontSize: "0.95rem", color: "#14532d" }}>
                  {bn ? "দৈনিক ভেন্ডর ভিত্তিক বিক্রয় হিসাব (গোপন)" : "Daily Vendor-Wise Sales Summary (Private)"} {reportDate ? `(${reportDate})` : ""}
                </h3>
                <b style={{ color: "#14532d", fontSize: "0.95rem" }}>{bn ? "মোট:" : "Total:"} {formatEuroFromCents(vendorTotalCents)}</b>
              </div>
              {vendorRows.length === 0 ? (
                <small style={{ color: "#78716c" }}>{bn ? "এই তারিখে কোনো বিক্রি হয়নি।" : "No vendor sales recorded for this date."}</small>
              ) : (
                vendorRows.map(v => (
                  <div key={v.vendor} style={{ borderTop: "1px solid #e7e0d2", paddingTop: 8, display: "grid", gap: 4, fontSize: "0.84rem" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                      <b style={{ color: "#14532d" }}>{v.vendor}</b>
                      <b style={{ color: "#14532d" }}>{formatEuroFromCents(v.revenueCents)}</b>
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                      {Array.from(v.products.entries()).map(([prodName, d]) => (
                        <span key={prodName} style={{ fontSize: "0.74rem", background: "#fff", border: "1px solid #d6cbb5", borderRadius: 999, padding: "2px 8px" }}>
                          {prodName}: <b>{d.qty} {d.unit}</b> ({formatEuroFromCents(d.revCents)})
                        </span>
                      ))}
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>
        );
      })()}

      {/* FINANCE & ACCOUNTING (Admin-Only: Order Value, Discounts, Actual Received, Commission, Pay to Vendor) */}
      {subTab === "finance" && (() => {
        const finOrders = reportDate
          ? orders.filter(o => toLocalDateKey(o.createdAt) === reportDate)
          : orders;
        const finExpenses = reportDate
          ? expenses.filter(e => toLocalDateKey(e.createdAt) === reportDate)
          : expenses;
        const dateSuffix = reportDate || "all-dates";
        const availableDates = Array.from(new Set(orders.map(o => toLocalDateKey(o.createdAt)))).sort().reverse();

        const grossOrderValueCents = finOrders.reduce((s, o) => s + (Number(o.subtotalCents) || 0), 0);
        const totalDiscountCents = finOrders.reduce((s, o) => s + (Number(o.discountCents) || 0), 0);
        const netOrderValueCents = finOrders.reduce((s, o) => s + (Number(o.totalCents) || 0), 0);
        const actualReceivedCents = finOrders
          .filter(o => o.paymentStatus === "PAID")
          .reduce((s, o) => s + (Number(o.totalCents) || 0), 0);
        const awaitingVerificationCents = finOrders
          .filter(o => o.paymentStatus === "AWAITING_VERIFICATION")
          .reduce((s, o) => s + (Number(o.totalCents) || 0), 0);
        const pendingCreditCents = finOrders
          .filter(o => o.paymentStatus === "PENDING_CREDIT")
          .reduce((s, o) => s + (Number(o.totalCents) || 0), 0);
        const finExpenseCents = finExpenses.reduce((s, e) => s + (Number(e.amountCents) || 0), 0);

        // Payment method breakdown
        const methodStatsMap = new Map<PayMethod, { method: PayMethod; count: number; grossCents: number; discountCents: number; receivedCents: number; pendingCents: number }>();
        finOrders.forEach(o => {
          const prev = methodStatsMap.get(o.paymentMethod) ?? {
            method: o.paymentMethod,
            count: 0,
            grossCents: 0,
            discountCents: 0,
            receivedCents: 0,
            pendingCents: 0,
          };
          prev.count += 1;
          prev.grossCents += Number(o.subtotalCents) || 0;
          prev.discountCents += Number(o.discountCents) || 0;
          const total = Number(o.totalCents) || 0;
          if (o.paymentStatus === "PAID") prev.receivedCents += total;
          else prev.pendingCents += total;
          methodStatsMap.set(o.paymentMethod, prev);
        });
        const methodStats = Array.from(methodStatsMap.values()).sort((a, b) => (b.receivedCents + b.pendingCents) - (a.receivedCents + a.pendingCents));

        // Vendor settlement with exact integer-cent proportional discount allocation
        interface VendorAcc {
          vendor: string;
          grossCents: number;
          discountShareCents: number;
          netCents: number;
          receivedCents: number;
          pendingCents: number;
          wastageCents: number;
          wastageCount: number;
          commPct: number;
          commissionCents: number;
          adjustmentCents: number;
          payToVendorCents: number;
          salesMap: Map<string, { product: string; qty: number; unit: string; amountCents: number }>;
        }
        const periodWastage = reportDate
          ? wastageItems.filter(w => w.date === reportDate)
          : wastageItems;
        const vMap = new Map<string, Omit<VendorAcc, "commPct" | "commissionCents" | "adjustmentCents" | "payToVendorCents" | "wastageCents" | "wastageCount">>();
        finOrders.forEach(o => {
          const items = o.items || [];
          const orderSub = items.reduce((s, it) => s + (Number(it.lineTotalCents) || 0), 0);
          const orderDisc = Math.min(orderSub, Math.max(0, Number(o.discountCents) || 0));
          let discRemaining = orderDisc;
          items.forEach((item, idx) => {
            const pMatch = products.find(p => p.id === item.productId);
            const vName = item.vendor || pMatch?.vendor || "Unassigned";
            const lineGross = Number(item.lineTotalCents) || 0;
            const lineDisc =
              idx === items.length - 1
                ? discRemaining
                : orderSub > 0
                  ? Math.min(discRemaining, Math.round((lineGross * orderDisc) / orderSub))
                  : 0;
            discRemaining -= lineDisc;
            const lineNet = Math.max(0, lineGross - lineDisc);
            const acc = vMap.get(vName) ?? { vendor: vName, grossCents: 0, discountShareCents: 0, netCents: 0, receivedCents: 0, pendingCents: 0, salesMap: new Map() };
            acc.grossCents += lineGross;
            acc.discountShareCents += lineDisc;
            acc.netCents += lineNet;
            if (o.paymentStatus === "PAID") acc.receivedCents += lineNet;
            else acc.pendingCents += lineNet;
            const prodKey = item.batchLabel ? `${item.name} (${item.batchLabel})` : item.name;
            const unit = item.qtyLabel?.endsWith("g") ? "g" : "pcs";
            const sPrev = acc.salesMap.get(prodKey) ?? { product: prodKey, qty: 0, unit, amountCents: 0 };
            sPrev.qty += Number(item.quantity) || 0;
            sPrev.amountCents += lineGross;
            acc.salesMap.set(prodKey, sPrev);
            vMap.set(vName, acc);
          });
        });
        periodWastage.forEach(w => {
          if (!vMap.has(w.vendor)) {
            vMap.set(w.vendor, { vendor: w.vendor, grossCents: 0, discountShareCents: 0, netCents: 0, receivedCents: 0, pendingCents: 0, salesMap: new Map() });
          }
        });

        const vendorSettlements: VendorAcc[] = Array.from(vMap.values())
          .map(v => {
            const pct = Math.min(100, Math.max(0, vendorCommPct[v.vendor] ?? defaultCommPct));
            const commissionCents = Math.round((v.netCents * pct) / 100);
            const adjustmentCents = vendorAdjCents[`${dateSuffix}:${v.vendor}`] ?? 0;
            const vWastage = periodWastage.filter(w => w.vendor === v.vendor);
            const wastageCents = vWastage.reduce((s, w) => s + w.valueCents, 0);
            const payToVendorCents = Math.max(0, v.netCents - commissionCents + adjustmentCents);
            return { ...v, wastageCents, wastageCount: vWastage.length, commPct: pct, commissionCents, adjustmentCents, payToVendorCents };
          })
          .sort((a, b) => b.netCents - a.netCents);

        const totalCommissionCents = vendorSettlements.reduce((s, v) => s + v.commissionCents, 0);
        const totalAdjCents = vendorSettlements.reduce((s, v) => s + v.adjustmentCents, 0);
        const totalWastageCents = periodWastage.reduce((s, w) => s + w.valueCents, 0);
        const totalPayToVendorsCents = vendorSettlements.reduce((s, v) => s + v.payToVendorCents, 0);
        const totalVendorGrossCents = vendorSettlements.reduce((s, v) => s + v.grossCents, 0);
        const totalVendorDiscCents = vendorSettlements.reduce((s, v) => s + v.discountShareCents, 0);
        const totalVendorNetCents = vendorSettlements.reduce((s, v) => s + v.netCents, 0);
        const netPlatformProfitCents = totalCommissionCents - finExpenseCents;

        const knownVendors = Array.from(new Set([
          "RDX", "Rashed", "Haider", "Haidan",
          ...products.map(p => p.vendor || "").filter(Boolean),
          ...vendorSettlements.map(v => v.vendor),
        ]));

        const updateOrderItemField = (orderId: string, itemIdx: number, patch: { lineTotalCents?: number; vendor?: string }) => {
          const updated = orders.map(o => {
            if (o.id !== orderId) return o;
            const nextItems = o.items.map((it, i) => (i === itemIdx ? { ...it, ...patch } : it));
            const nextSub = nextItems.reduce((s, it) => s + (Number(it.lineTotalCents) || 0), 0);
            const nextDisc = Math.min(nextSub, Math.max(0, Number(o.discountCents) || 0));
            const nextOrder: KioskOrder = {
              ...o,
              items: nextItems,
              subtotalCents: nextSub,
              discountCents: nextDisc,
              totalCents: Math.max(0, nextSub - nextDisc),
            };
            if (db && isFirebaseConfigured && online) {
              const cleanPayload = JSON.parse(JSON.stringify(nextOrder)) as Record<string, unknown>;
              void setDoc(doc(db, "kioskOrders", nextOrder.idempotencyKey), {
                ...cleanPayload,
                syncedAt: new Date().toISOString(),
              }).catch(() => {});
            }
            return nextOrder;
          });
          save("musafir-kiosk-orders", updated, setOrders);
          log("FINANCE_ORDER_ADJUSTED", `Order ${orderId} item #${itemIdx + 1}`);
        };

        const addWastageItem = (e: FormEvent) => {
          e.preventDefault();
          const qty = Math.max(1, Math.round(Number(wQty) || 1));
          const valCents = Math.max(0, Math.round((Number(wValueEuro) || 0) * 100));
          if (!wProduct.trim()) return;
          const entry: KioskWastageItem = {
            id: `kw-${Date.now()}`,
            date: reportDate || todayKey,
            vendor: wVendor.trim() || "Unassigned",
            productName: wProduct.trim(),
            type: wType,
            quantity: qty,
            unit: wUnit,
            valueCents: valCents,
            note: wNote.trim() || undefined,
            createdAt: new Date().toISOString(),
          };
          save("musafir-kiosk-wastage", [entry, ...wastageItems], setWastageItems);
          log("WASTAGE_LOGGED", `${entry.vendor} · ${entry.productName} (${entry.quantity}${entry.unit}) ${entry.type}`);
          setWProduct("");
          setWQty("1");
          setWValueEuro("0");
          setWNote("");
          notify(bn ? "✓ অবিক্রিত / ওয়েস্টেজ আইটেম সংরক্ষিত হয়েছে।" : "✓ Unsold / wastage item logged.");
        };

        const openVendorInvoice = (v: VendorAcc) => {
          const payout = vendorPayouts[`${dateSuffix}:${v.vendor}`];
          const vWastage = periodWastage.filter(w => w.vendor === v.vendor);
          printVendorPaymentInvoice({
            vendor: v.vendor,
            periodLabel: reportDate || "All Dates",
            invoiceNumber: `VINV-${dateSuffix.replace(/-/g, "")}-${v.vendor.replace(/[^A-Za-z0-9]/g, "").slice(0, 6).toUpperCase()}`,
            issuedAt: new Date().toLocaleDateString(),
            grossCents: v.grossCents,
            discountCents: v.discountShareCents,
            netCents: v.netCents,
            receivedCents: v.receivedCents,
            commPct: v.commPct,
            commissionCents: v.commissionCents,
            adjustmentCents: v.adjustmentCents,
            payableCents: v.payToVendorCents,
            paidStatus: payout ? `PAID (${payout.paidAt.slice(0, 10)})` : "UNPAID",
            salesLines: Array.from(v.salesMap.values()).map(s => ({
              product: s.product,
              qtyLabel: `${s.qty} ${s.unit}`,
              amountCents: s.amountCents,
            })),
            wastageLines: vWastage.map(w => ({
              product: w.productName,
              type: w.type,
              qtyLabel: `${w.quantity} ${w.unit}`,
              valueCents: w.valueCents,
              note: w.note,
            })),
          });
        };

        const financeCsvRows = vendorSettlements.map(v => {
          const payoutKey = `${dateSuffix}:${v.vendor}`;
          const payout = vendorPayouts[payoutKey];
          return [
            reportDate || "All Dates",
            v.vendor,
            (v.grossCents / 100).toFixed(2),
            (v.discountShareCents / 100).toFixed(2),
            (v.netCents / 100).toFixed(2),
            (v.receivedCents / 100).toFixed(2),
            `${v.commPct}%`,
            (v.commissionCents / 100).toFixed(2),
            (v.payToVendorCents / 100).toFixed(2),
            payout ? `PAID (${payout.paidAt.slice(0, 10)})` : "UNPAID",
          ];
        });

        const toggleVendorPayout = (vendor: string, amountCents: number) => {
          const key = `${dateSuffix}:${vendor}`;
          const next = { ...vendorPayouts };
          if (next[key]) {
            delete next[key];
            notify(bn ? `${vendor} পেআউট আনপেইড করা হয়েছে।` : `${vendor} payout marked unpaid.`);
          } else {
            next[key] = { paidAt: new Date().toISOString(), amountCents };
            log("VENDOR_PAYOUT_PAID", `${vendor} (${dateSuffix}) ${formatEuroFromCents(amountCents)}`);
            notify(bn ? `✓ ${vendor} কে ${formatEuroFromCents(amountCents)} পরিশোধিত চিহ্নিত হয়েছে।` : `✓ Marked ${vendor} paid (${formatEuroFromCents(amountCents)}).`);
          }
          save("musafir-kiosk-vendor-payouts", next, setVendorPayouts);
        };

        return (
          <section className="data-card" style={{ display: "grid", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: 8 }}>
              <div>
                <h2 style={{ margin: 0 }}>{bn ? "ফিন্যান্স ও অ্যাকাউন্টিং (অ্যাডমিন)" : "Finance & Accounting (Admin)"}</h2>
                <small style={{ color: "#57534e" }}>
                  {reportDate ? `${bn ? "তারিখ:" : "Date:"} ${reportDate}` : (bn ? "সকল তারিখ একত্রে" : "All Dates Combined")} · {finOrders.length} {bn ? "টি অর্ডার" : "order(s)"}
                </small>
              </div>
              <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
                <label style={{ display: "inline-flex", alignItems: "center", gap: 5, fontSize: "0.78rem", background: "#faf8f5", border: "1px solid #d6cbb5", borderRadius: 8, padding: "4px 8px" }}>
                  <b>{bn ? "ডিফল্ট কমিশন (%):" : "Default Comm %:"}</b>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    step={0.5}
                    value={defaultCommPct}
                    onChange={e => {
                      const val = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                      save("musafir-kiosk-default-comm-pct", val, setDefaultCommPct);
                    }}
                    style={{ width: 58, padding: "2px 4px", borderRadius: 6, border: "1px solid #d6cbb5", fontWeight: 700, textAlign: "right" }}
                  />
                </label>
                <button type="button" className="button admin-secondary" disabled={!online || refreshingCloud} onClick={() => void syncOrdersFromCloud(false)}>
                  <RefreshCw size={14} /> {refreshingCloud ? "Syncing..." : (bn ? "ক্লাউড সিংক" : "Sync Cloud")}
                </button>
                <button type="button" className="button admin-secondary" onClick={restoreOriginalOrders} title="Restore pre-edit original quantities and amounts">
                  <RotateCcw size={14} /> {bn ? "আসল মান ফিরান" : "Restore Original"}
                </button>
                <button
                  type="button"
                  className="button button-dark"
                  onClick={() => downloadKioskCsv(
                    `musafir-kiosk-finance-${dateSuffix}.csv`,
                    ["Date", "Vendor", "Gross EUR", "Discount EUR", "Net EUR", "Actual Received EUR", "Commission %", "Commission EUR", "Pay to Vendor EUR", "Payout Status"],
                    financeCsvRows,
                  )}
                >
                  <Download size={14} /> {bn ? "ফিন্যান্স CSV" : "Export Finance CSV"}
                </button>
              </div>
            </div>

            {/* Date Filter Bar */}
            <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 6, background: "#faf8f5", border: "1px solid #e7e0d2", borderRadius: 12, padding: "8px 10px" }}>
              <b style={{ fontSize: "0.78rem", color: "#14532d", marginRight: 4 }}>{bn ? "তারিখ নির্বাচন:" : "Period:"}</b>
              <button type="button" className={`button ${reportDate === "" ? "button-dark" : "admin-secondary"}`} style={{ padding: "5px 10px", fontSize: "0.74rem" }} onClick={() => setReportDate("")}>
                {bn ? "সব তারিখ" : "All Dates"}
              </button>
              <button type="button" className={`button ${reportDate === todayKey ? "button-dark" : "admin-secondary"}`} style={{ padding: "5px 10px", fontSize: "0.74rem" }} onClick={() => setReportDate(todayKey)}>
                {bn ? "আজ" : "Today"}
              </button>
              <button type="button" className={`button ${reportDate === yesterdayKey ? "button-dark" : "admin-secondary"}`} style={{ padding: "5px 10px", fontSize: "0.74rem" }} onClick={() => setReportDate(yesterdayKey)}>
                {bn ? "গতকাল" : "Yesterday"}
              </button>
              <input
                type="date"
                value={reportDate}
                onChange={e => setReportDate(e.target.value)}
                style={{ padding: "4px 8px", borderRadius: 8, border: "1px solid #d6cbb5", fontSize: "0.76rem", background: "#fff" }}
              />
              {availableDates.slice(0, 6).map(d => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setReportDate(d)}
                  style={{ border: reportDate === d ? "1.5px solid #14532d" : "1px solid #d6cbb5", background: reportDate === d ? "#f0fdf4" : "#fff", color: "#14532d", borderRadius: 999, padding: "2px 8px", fontSize: "0.7rem", fontWeight: 700, cursor: "pointer" }}
                >
                  {d}
                </button>
              ))}
            </div>

            {/* Accounting Summary KPI Grid */}
            <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))" }}>
              <div style={{ background: "#fff", border: "1px solid #e7e0d2", borderRadius: 12, padding: 10 }}>
                <small style={{ color: "#57534e" }}>{bn ? "মোট অর্ডার মূল্য (Gross)" : "Total Order Value"}</small>
                <b style={{ display: "block", fontSize: "1.2rem", color: "#1c1917" }}>{formatEuroFromCents(grossOrderValueCents)}</b>
              </div>
              <div style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 12, padding: 10 }}>
                <small style={{ color: "#92400e" }}>{bn ? "ডিসকাউন্ট" : "Discounts Given"}</small>
                <b style={{ display: "block", fontSize: "1.2rem", color: "#b45309" }}>−{formatEuroFromCents(totalDiscountCents)}</b>
              </div>
              <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 12, padding: 10 }}>
                <small style={{ color: "#334155" }}>{bn ? "নিট অর্ডার মূল্য" : "Net Collectible"}</small>
                <b style={{ display: "block", fontSize: "1.2rem", color: "#0f172a" }}>{formatEuroFromCents(netOrderValueCents)}</b>
              </div>
              <div style={{ background: "#f0fdf4", border: "1.5px solid #86efac", borderRadius: 12, padding: 10 }}>
                <small style={{ color: "#166534" }}>{bn ? "প্রকৃত প্রাপ্ত (PAID)" : "Actual Received (PAID)"}</small>
                <b style={{ display: "block", fontSize: "1.2rem", color: "#14532d" }}>{formatEuroFromCents(actualReceivedCents)}</b>
              </div>
              <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 12, padding: 10 }}>
                <small style={{ color: "#991b1b" }}>{bn ? "যাচাই বাকি / বকেয়া" : "Unverified / Credit"}</small>
                <b style={{ display: "block", fontSize: "1.1rem", color: "#b91c1c" }}>{formatEuroFromCents(awaitingVerificationCents + pendingCreditCents)}</b>
                <small style={{ fontSize: "0.68rem", color: "#7f1d1d" }}>
                  {formatEuroFromCents(awaitingVerificationCents)} verify · {formatEuroFromCents(pendingCreditCents)} credit
                </small>
              </div>
              <div style={{ background: "#eff6ff", border: "1px solid #93c5fd", borderRadius: 12, padding: 10 }}>
                <small style={{ color: "#1e40af" }}>{bn ? "প্ল্যাটফর্ম কমিশন" : "Platform Commission"}</small>
                <b style={{ display: "block", fontSize: "1.2rem", color: "#1d4ed8" }}>{formatEuroFromCents(totalCommissionCents)}</b>
              </div>
              <div style={{ background: "#faf5ff", border: "1px solid #d8b4fe", borderRadius: 12, padding: 10 }}>
                <small style={{ color: "#6b21a8" }}>{bn ? "ভেন্ডরকে প্রদেয়" : "Pay to Vendors"}</small>
                <b style={{ display: "block", fontSize: "1.2rem", color: "#7e22ce" }}>{formatEuroFromCents(totalPayToVendorsCents)}</b>
              </div>
              <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 12, padding: 10 }}>
                <small style={{ color: "#166534" }}>{bn ? "নিট প্ল্যাটফর্ম লাভ" : "Net Profit (Comm − Exp)"}</small>
                <b style={{ display: "block", fontSize: "1.2rem", color: netPlatformProfitCents >= 0 ? "#14532d" : "#b91c1c" }}>{formatEuroFromCents(netPlatformProfitCents)}</b>
                <small style={{ fontSize: "0.68rem", color: "#57534e" }}>Exp: {formatEuroFromCents(finExpenseCents)}</small>
              </div>
            </div>

            {/* Payment Method Breakdown */}
            <div style={{ background: "#faf8f5", border: "1px solid #e7e0d2", borderRadius: 12, padding: 12, display: "grid", gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: "0.95rem", color: "#14532d" }}>
                {bn ? "পেমেন্ট পদ্ধতি অনুযায়ী প্রাপ্তি" : "Payment Method Breakdown"}
              </h3>
              {methodStats.length === 0 ? (
                <small style={{ color: "#78716c" }}>{bn ? "এই তারিখে কোনো অর্ডার নেই।" : "No orders for this period."}</small>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
                    <thead>
                      <tr style={{ borderBottom: "1.5px solid #d6cbb5", textAlign: "left", color: "#14532d" }}>
                        <th style={{ padding: "6px 4px" }}>{bn ? "পদ্ধতি" : "Method"}</th>
                        <th style={{ padding: "6px 4px", textAlign: "right" }}>{bn ? "অর্ডার" : "Orders"}</th>
                        <th style={{ padding: "6px 4px", textAlign: "right" }}>{bn ? "মোট (Gross)" : "Gross"}</th>
                        <th style={{ padding: "6px 4px", textAlign: "right" }}>{bn ? "ডিসকাউন্ট" : "Discount"}</th>
                        <th style={{ padding: "6px 4px", textAlign: "right" }}>{bn ? "প্রাপ্ত (PAID)" : "Actual Received"}</th>
                        <th style={{ padding: "6px 4px", textAlign: "right" }}>{bn ? "বাকি / অপেক্ষমাণ" : "Pending"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {methodStats.map(m => (
                        <tr key={m.method} style={{ borderBottom: "1px solid #e7e0d2" }}>
                          <td style={{ padding: "6px 4px", fontWeight: 700 }}>{m.method}</td>
                          <td style={{ padding: "6px 4px", textAlign: "right" }}>{m.count}</td>
                          <td style={{ padding: "6px 4px", textAlign: "right" }}>{formatEuroFromCents(m.grossCents)}</td>
                          <td style={{ padding: "6px 4px", textAlign: "right", color: "#b45309" }}>{formatEuroFromCents(m.discountCents)}</td>
                          <td style={{ padding: "6px 4px", textAlign: "right", fontWeight: 800, color: "#166534" }}>{formatEuroFromCents(m.receivedCents)}</td>
                          <td style={{ padding: "6px 4px", textAlign: "right", color: "#b91c1c" }}>{formatEuroFromCents(m.pendingCents)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Payable & Receivable Vendor Settlement Table (Commission + Adj + Wastage + Invoice PDF) */}
            <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 12, padding: 12, display: "grid", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                <h3 style={{ margin: 0, fontSize: "0.95rem", color: "#14532d" }}>
                  {bn ? "ভেন্ডর প্রদেয় ও প্রাপ্য হিসাব (Payable & Receivable)" : "Vendor Payable & Receivable Table (Private)"}
                </h3>
                <button
                  type="button"
                  className="button admin-secondary"
                  style={{ padding: "4px 10px", fontSize: "0.74rem" }}
                  onClick={() => setShowOrderEditor(!showOrderEditor)}
                >
                  <Edit3 size={13} /> {showOrderEditor ? (bn ? "এডিটর বন্ধ করুন" : "Hide Sales Editor") : (bn ? "বিক্রয় / ভেন্ডর এডিট করুন" : "Edit Sales / Vendor")}
                </button>
              </div>
              {vendorSettlements.length === 0 ? (
                <small style={{ color: "#57534e" }}>{bn ? "এই তারিখে কোনো ভেন্ডর বিক্রি নেই।" : "No vendor sales for this period."}</small>
              ) : (
                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.8rem" }}>
                    <thead>
                      <tr style={{ borderBottom: "1.5px solid #86efac", textAlign: "left", color: "#14532d" }}>
                        <th style={{ padding: "6px 4px" }}>{bn ? "ভেন্ডর" : "Vendor"}</th>
                        <th style={{ padding: "6px 4px", textAlign: "right" }}>Gross</th>
                        <th style={{ padding: "6px 4px", textAlign: "right" }}>{bn ? "ডিসকাউন্ট" : "Disc"}</th>
                        <th style={{ padding: "6px 4px", textAlign: "right" }}>{bn ? "নিট" : "Net"}</th>
                        <th style={{ padding: "6px 4px", textAlign: "right" }}>{bn ? "অবিক্রিত/ওয়েস্টেজ" : "Unsold/Waste"}</th>
                        <th style={{ padding: "6px 4px", textAlign: "right" }}>{bn ? "কমিশন %" : "Comm %"}</th>
                        <th style={{ padding: "6px 4px", textAlign: "right" }}>{bn ? "প্রাপ্য (Comm)" : "Receivable"}</th>
                        <th style={{ padding: "6px 4px", textAlign: "right" }}>{bn ? "সমন্বয় €" : "Adj €"}</th>
                        <th style={{ padding: "6px 4px", textAlign: "right" }}>{bn ? "প্রদেয় (Payable)" : "Payable"}</th>
                        <th style={{ padding: "6px 4px", textAlign: "center" }}>{bn ? "অ্যাকশন" : "Payout / PDF"}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vendorSettlements.map(v => {
                        const payout = vendorPayouts[`${dateSuffix}:${v.vendor}`];
                        const adjKey = `${dateSuffix}:${v.vendor}`;
                        return (
                          <tr key={v.vendor} style={{ borderBottom: "1px solid #dcfce7" }}>
                            <td style={{ padding: "7px 4px", fontWeight: 800, color: "#14532d" }}>{v.vendor}</td>
                            <td style={{ padding: "7px 4px", textAlign: "right" }}>{formatEuroFromCents(v.grossCents)}</td>
                            <td style={{ padding: "7px 4px", textAlign: "right", color: "#b45309" }}>{formatEuroFromCents(v.discountShareCents)}</td>
                            <td style={{ padding: "7px 4px", textAlign: "right", fontWeight: 700 }}>{formatEuroFromCents(v.netCents)}</td>
                            <td style={{ padding: "7px 4px", textAlign: "right", color: v.wastageCents > 0 ? "#b91c1c" : "#78716c" }}>
                              {v.wastageCount > 0 ? `${formatEuroFromCents(v.wastageCents)} (${v.wastageCount})` : "—"}
                            </td>
                            <td style={{ padding: "7px 4px", textAlign: "right" }}>
                              <input
                                type="number"
                                min={0}
                                max={100}
                                step={0.5}
                                value={v.commPct}
                                onChange={e => {
                                  const nextPct = Math.min(100, Math.max(0, Number(e.target.value) || 0));
                                  save("musafir-kiosk-vendor-comm-pct", { ...vendorCommPct, [v.vendor]: nextPct }, setVendorCommPct);
                                }}
                                style={{ width: 50, padding: "2px 4px", borderRadius: 5, border: "1px solid #86efac", textAlign: "right", fontWeight: 700, background: "#fff" }}
                              />
                            </td>
                            <td style={{ padding: "7px 4px", textAlign: "right", color: "#1d4ed8", fontWeight: 700 }}>{formatEuroFromCents(v.commissionCents)}</td>
                            <td style={{ padding: "7px 4px", textAlign: "right" }}>
                              <input
                                type="number"
                                step={0.5}
                                value={(v.adjustmentCents / 100).toString()}
                                onChange={e => {
                                  const nextCents = Math.round((Number(e.target.value) || 0) * 100);
                                  save("musafir-kiosk-vendor-adj-cents", { ...vendorAdjCents, [adjKey]: nextCents }, setVendorAdjCents);
                                }}
                                style={{ width: 58, padding: "2px 4px", borderRadius: 5, border: "1px solid #d6cbb5", textAlign: "right", fontWeight: 700, background: "#fff" }}
                                title="Manual +/- adjustment in EUR"
                              />
                            </td>
                            <td style={{ padding: "7px 4px", textAlign: "right", color: "#7e22ce", fontWeight: 800 }}>{formatEuroFromCents(v.payToVendorCents)}</td>
                            <td style={{ padding: "7px 4px", textAlign: "center", whiteSpace: "nowrap" }}>
                              <button
                                type="button"
                                onClick={() => toggleVendorPayout(v.vendor, v.payToVendorCents)}
                                style={{
                                  border: payout ? "1px solid #16a34a" : "1px solid #cbd5e1",
                                  background: payout ? "#16a34a" : "#fff",
                                  color: payout ? "#fff" : "#334155",
                                  borderRadius: 999,
                                  padding: "3px 8px",
                                  fontSize: "0.68rem",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  marginRight: 4,
                                }}
                              >
                                {payout ? (bn ? "✓ পেইড" : "✓ Paid") : (bn ? "পেইড" : "Mark Paid")}
                              </button>
                              <button
                                type="button"
                                onClick={() => openVendorInvoice(v)}
                                style={{
                                  border: "1px solid #14532d",
                                  background: "#fff",
                                  color: "#14532d",
                                  borderRadius: 999,
                                  padding: "3px 8px",
                                  fontSize: "0.68rem",
                                  fontWeight: 700,
                                  cursor: "pointer",
                                  display: "inline-flex",
                                  alignItems: "center",
                                  gap: 3,
                                }}
                              >
                                <Printer size={11} /> Invoice
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                      <tr style={{ borderTop: "2px solid #14532d", fontWeight: 800, background: "#dcfce7" }}>
                        <td style={{ padding: "7px 4px", color: "#14532d" }}>{bn ? "মোট" : "Total"}</td>
                        <td style={{ padding: "7px 4px", textAlign: "right" }}>{formatEuroFromCents(totalVendorGrossCents)}</td>
                        <td style={{ padding: "7px 4px", textAlign: "right", color: "#b45309" }}>{formatEuroFromCents(totalVendorDiscCents)}</td>
                        <td style={{ padding: "7px 4px", textAlign: "right" }}>{formatEuroFromCents(totalVendorNetCents)}</td>
                        <td style={{ padding: "7px 4px", textAlign: "right", color: "#b91c1c" }}>{formatEuroFromCents(totalWastageCents)}</td>
                        <td />
                        <td style={{ padding: "7px 4px", textAlign: "right", color: "#1d4ed8" }}>{formatEuroFromCents(totalCommissionCents)}</td>
                        <td style={{ padding: "7px 4px", textAlign: "right" }}>{formatEuroFromCents(totalAdjCents)}</td>
                        <td style={{ padding: "7px 4px", textAlign: "right", color: "#7e22ce" }}>{formatEuroFromCents(totalPayToVendorsCents)}</td>
                        <td />
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Editable Sales Amount & Vendor Name per Order Line */}
            {showOrderEditor && (
              <div style={{ background: "#fff", border: "1.5px solid #cbd5e1", borderRadius: 12, padding: 12, display: "grid", gap: 8 }}>
                <h3 style={{ margin: 0, fontSize: "0.92rem", color: "#0f172a" }}>
                  {bn ? "বিক্রয় মূল্য ও ভেন্ডর নাম এডিট / সমন্বয় করুন" : "Edit & Adjust Sales Amount & Vendor Name"}
                </h3>
                <datalist id="kiosk-vendor-options">
                  {knownVendors.map(vn => <option key={vn} value={vn} />)}
                </datalist>
                {finOrders.length === 0 ? (
                  <small style={{ color: "#78716c" }}>No orders to edit for this date.</small>
                ) : (
                  <div style={{ overflowX: "auto", maxHeight: 320, overflowY: "auto" }}>
                    <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.78rem" }}>
                      <thead>
                        <tr style={{ borderBottom: "1.5px solid #cbd5e1", textAlign: "left", color: "#334155" }}>
                          <th style={{ padding: "5px 4px" }}>Order #</th>
                          <th style={{ padding: "5px 4px" }}>Product (Qty)</th>
                          <th style={{ padding: "5px 4px" }}>Vendor</th>
                          <th style={{ padding: "5px 4px", textAlign: "right" }}>Actual Sales (€)</th>
                        </tr>
                      </thead>
                      <tbody>
                        {finOrders.flatMap(o =>
                          (o.items || []).map((it, idx) => {
                            const pMatch = products.find(p => p.id === it.productId);
                            const vVal = it.vendor || pMatch?.vendor || "";
                            return (
                              <tr key={`${o.id}-${idx}`} style={{ borderBottom: "1px solid #f1f5f9" }}>
                                <td style={{ padding: "5px 4px", fontWeight: 700 }}>{o.orderNumber}</td>
                                <td style={{ padding: "5px 4px" }}>{it.name} <small style={{ color: "#64748b" }}>({it.qtyLabel})</small></td>
                                <td style={{ padding: "5px 4px" }}>
                                  <input
                                    list="kiosk-vendor-options"
                                    value={vVal}
                                    onChange={e => updateOrderItemField(o.id, idx, { vendor: e.target.value })}
                                    placeholder="Vendor"
                                    style={{ width: 110, padding: "3px 6px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: "0.76rem" }}
                                  />
                                </td>
                                <td style={{ padding: "5px 4px", textAlign: "right" }}>
                                  <input
                                    type="number"
                                    step={0.1}
                                    min={0}
                                    value={((Number(it.lineTotalCents) || 0) / 100).toFixed(2)}
                                    onChange={e => updateOrderItemField(o.id, idx, { lineTotalCents: Math.max(0, Math.round((Number(e.target.value) || 0) * 100)) })}
                                    style={{ width: 76, padding: "3px 6px", borderRadius: 6, border: "1px solid #cbd5e1", fontSize: "0.76rem", textAlign: "right", fontWeight: 700 }}
                                  />
                                </td>
                              </tr>
                            );
                          }),
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            {/* Unsold & Wastage Items Tracker */}
            <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 12, padding: 12, display: "grid", gap: 8 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 6 }}>
                <h3 style={{ margin: 0, fontSize: "0.95rem", color: "#991b1b" }}>
                  {bn ? "অবিক্রিত ও ওয়েস্টেজ আইটেম (Unsold / Wastage)" : "Unsold & Wastage Items"}
                </h3>
                <b style={{ color: "#991b1b", fontSize: "0.86rem" }}>
                  {bn ? "মোট:" : "Total:"} {formatEuroFromCents(totalWastageCents)} ({periodWastage.length})
                </b>
              </div>
              <form onSubmit={addWastageItem} style={{ display: "grid", gap: 6, gridTemplateColumns: "repeat(auto-fit, minmax(110px, 1fr))" }}>
                <input list="kiosk-vendor-options" value={wVendor} onChange={e => setWVendor(e.target.value)} placeholder="Vendor" required style={{ padding: "6px 8px", borderRadius: 8, border: "1px solid #fca5a5", background: "#fff", fontSize: "0.8rem" }} />
                <input value={wProduct} onChange={e => setWProduct(e.target.value)} placeholder={bn ? "পণ্যের নাম" : "Product name"} required style={{ padding: "6px 8px", borderRadius: 8, border: "1px solid #fca5a5", background: "#fff", fontSize: "0.8rem" }} />
                <select value={wType} onChange={e => setWType(e.target.value as KioskWastageItem["type"])} style={{ padding: "6px 8px", borderRadius: 8, border: "1px solid #fca5a5", background: "#fff", fontSize: "0.8rem" }}>
                  <option value="UNSOLD">Unsold</option>
                  <option value="WASTAGE">Wastage</option>
                  <option value="DAMAGED">Damaged</option>
                  <option value="RETURNED">Returned</option>
                </select>
                <div style={{ display: "flex", gap: 4 }}>
                  <input type="number" min={1} value={wQty} onChange={e => setWQty(e.target.value)} placeholder="Qty" style={{ width: "60%", padding: "6px", borderRadius: 8, border: "1px solid #fca5a5", background: "#fff", fontSize: "0.8rem" }} />
                  <select value={wUnit} onChange={e => setWUnit(e.target.value as "pcs" | "g")} style={{ width: "40%", padding: "6px 2px", borderRadius: 8, border: "1px solid #fca5a5", background: "#fff", fontSize: "0.78rem" }}>
                    <option value="pcs">pcs</option>
                    <option value="g">g</option>
                  </select>
                </div>
                <input type="number" min={0} step={0.5} value={wValueEuro} onChange={e => setWValueEuro(e.target.value)} placeholder="Value €" style={{ padding: "6px 8px", borderRadius: 8, border: "1px solid #fca5a5", background: "#fff", fontSize: "0.8rem" }} />
                <input value={wNote} onChange={e => setWNote(e.target.value)} placeholder="Note (optional)" style={{ padding: "6px 8px", borderRadius: 8, border: "1px solid #fca5a5", background: "#fff", fontSize: "0.8rem" }} />
                <button type="submit" className="button button-dark" style={{ background: "#991b1b", fontSize: "0.78rem", padding: "6px 10px" }}>
                  <Plus size={13} /> {bn ? "যোগ" : "Add"}
                </button>
              </form>
              {periodWastage.length > 0 && (
                <div style={{ display: "grid", gap: 4, fontSize: "0.8rem" }}>
                  {periodWastage.map(w => (
                    <div key={w.id} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 6, background: "#fff", border: "1px solid #fecaca", borderRadius: 8, padding: "6px 10px" }}>
                      <span>
                        <b style={{ color: "#991b1b" }}>[{w.type}]</b> <b>{w.productName}</b> ({w.quantity} {w.unit}) · Vendor: <b>{w.vendor}</b>
                        {w.note ? ` · ${w.note}` : ""}
                        <small style={{ color: "#78716c", marginLeft: 6 }}>{w.date}</small>
                      </span>
                      <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                        <b style={{ color: "#991b1b" }}>{formatEuroFromCents(w.valueCents)}</b>
                        <button
                          type="button"
                          className="icon-danger"
                          onClick={() => save("musafir-kiosk-wastage", wastageItems.filter(x => x.id !== w.id), setWastageItems)}
                          title="Remove"
                        >
                          <Trash2 size={13} />
                        </button>
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* PayPal & Bank CSV Import / Auto-Match */}
            {(() => {
              const matchRows = statementTxs.length ? matchStatementToOrders(statementTxs, finOrders) : [];
              const matchedCount = matchRows.filter(r => r.status === "MATCHED_REF" || r.status === "MATCHED_AMOUNT").length;
              const mismatchCount = matchRows.filter(r => r.status === "AMOUNT_MISMATCH").length;
              const unmatchedCount = matchRows.filter(r => r.status === "UNMATCHED_TX").length;
              const unconfirmedMatchedIds = matchRows
                .filter(r => (r.status === "MATCHED_REF" || r.status === "MATCHED_AMOUNT") && r.order && r.order.paymentStatus !== "PAID")
                .map(r => r.order!.id);

              return (
                <div style={{ background: "#eff6ff", border: "1.5px solid #93c5fd", borderRadius: 12, padding: 12, display: "grid", gap: 10 }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
                    <div>
                      <h3 style={{ margin: 0, fontSize: "0.95rem", color: "#1e3a8a" }}>
                        {bn ? "PayPal ও ব্যাংক CSV ইমপোর্ট / অটো-ম্যাচ" : "PayPal & Bank CSV Import / Auto-Match"}
                      </h3>
                      <small style={{ color: "#1e40af" }}>
                        {bn
                          ? "PayPal (Activity → Statements → CSV) অথবা Revolut ব্যাংক CSV আপলোড করে অর্ডারের সাথে মিলান।"
                          : "Upload PayPal CSV or Revolut/Bank CSV statement to auto-match EUR payments by Bill # or exact amount."}
                      </small>
                    </div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
                      <label className="button button-dark" style={{ background: "#005ea6", fontSize: "0.75rem", padding: "6px 11px", cursor: "pointer" }}>
                        <Download size={13} /> {bn ? "PayPal CSV" : "Import PayPal CSV"}
                        <input type="file" accept=".csv,text/csv" style={{ display: "none" }} onChange={e => { void handleStatementFile(e.target.files?.[0], "PAYPAL"); e.target.value = ""; }} />
                      </label>
                      <label className="button button-dark" style={{ background: "#14532d", fontSize: "0.75rem", padding: "6px 11px", cursor: "pointer" }}>
                        <Download size={13} /> {bn ? "ব্যাংক CSV" : "Import Bank CSV"}
                        <input type="file" accept=".csv,text/csv" style={{ display: "none" }} onChange={e => { void handleStatementFile(e.target.files?.[0], "BANK"); e.target.value = ""; }} />
                      </label>
                      {statementTxs.length > 0 && (
                        <button type="button" className="button admin-secondary" style={{ fontSize: "0.74rem", padding: "6px 10px" }} onClick={() => setStatementTxs([])}>
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  {matchRows.length > 0 && (
                    <>
                      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between", fontSize: "0.78rem" }}>
                        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                          <span style={{ background: "#dcfce7", color: "#166534", borderRadius: 999, padding: "2px 10px", fontWeight: 700 }}>✓ Matched: {matchedCount}</span>
                          <span style={{ background: "#fef3c7", color: "#92400e", borderRadius: 999, padding: "2px 10px", fontWeight: 700 }}>⚠ Mismatch: {mismatchCount}</span>
                          <span style={{ background: "#fee2e2", color: "#991b1b", borderRadius: 999, padding: "2px 10px", fontWeight: 700 }}>? Unmatched: {unmatchedCount}</span>
                        </div>
                        {unconfirmedMatchedIds.length > 0 && (
                          <button type="button" className="button button-dark" style={{ fontSize: "0.74rem", padding: "5px 12px" }} onClick={() => confirmMultipleOrdersPaid(unconfirmedMatchedIds)}>
                            ✓ Confirm All Matched ({unconfirmedMatchedIds.length})
                          </button>
                        )}
                      </div>

                      <div style={{ overflowX: "auto", maxHeight: 300, overflowY: "auto", background: "#fff", borderRadius: 10, border: "1px solid #bfdbfe" }}>
                        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.78rem" }}>
                          <thead>
                            <tr style={{ borderBottom: "1.5px solid #93c5fd", textAlign: "left", color: "#1e3a8a", background: "#f8fafc" }}>
                              <th style={{ padding: "6px 6px" }}>Src</th>
                              <th style={{ padding: "6px 6px" }}>Date</th>
                              <th style={{ padding: "6px 6px" }}>Sender / Note</th>
                              <th style={{ padding: "6px 6px", textAlign: "right" }}>Received</th>
                              <th style={{ padding: "6px 6px" }}>Matched Order</th>
                              <th style={{ padding: "6px 6px", textAlign: "center" }}>Status / Action</th>
                            </tr>
                          </thead>
                          <tbody>
                            {matchRows.map(row => {
                              const alreadyPaid = row.order?.paymentStatus === "PAID";
                              return (
                                <tr key={row.tx.id} style={{ borderBottom: "1px solid #e2e8f0" }}>
                                  <td style={{ padding: "6px 6px", fontWeight: 800, color: row.tx.source === "PAYPAL" ? "#005ea6" : "#14532d" }}>{row.tx.source}</td>
                                  <td style={{ padding: "6px 6px", whiteSpace: "nowrap" }}>{row.tx.date}</td>
                                  <td style={{ padding: "6px 6px" }}>
                                    <b>{row.tx.sender || "—"}</b>
                                    {row.tx.note && <div style={{ fontSize: "0.7rem", color: "#64748b" }}>{row.tx.note.slice(0, 70)}</div>}
                                  </td>
                                  <td style={{ padding: "6px 6px", textAlign: "right", fontWeight: 800, color: "#14532d" }}>{formatEuroFromCents(row.tx.amountCents)}</td>
                                  <td style={{ padding: "6px 6px" }}>
                                    {row.order ? (
                                      <span>
                                        <b>{row.order.orderNumber}</b> ({formatEuroFromCents(row.order.totalCents)})
                                        {row.status === "AMOUNT_MISMATCH" && (
                                          <small style={{ display: "block", color: "#b45309", fontWeight: 700 }}>
                                            Diff: {row.diffCents && row.diffCents > 0 ? "+" : ""}{formatEuroFromCents(row.diffCents ?? 0)}
                                          </small>
                                        )}
                                      </span>
                                    ) : (
                                      <span style={{ color: "#94a3b8" }}>No match</span>
                                    )}
                                  </td>
                                  <td style={{ padding: "6px 6px", textAlign: "center", whiteSpace: "nowrap" }}>
                                    {row.order ? (
                                      alreadyPaid ? (
                                        <span style={{ fontSize: "0.7rem", fontWeight: 800, color: "#166534", background: "#dcfce7", padding: "2px 8px", borderRadius: 999 }}>✓ PAID</span>
                                      ) : (
                                        <button type="button" className="button button-dark" style={{ fontSize: "0.68rem", padding: "3px 9px" }} onClick={() => markOrderVerifiedPaid(row.order!.id)}>
                                          {row.status === "AMOUNT_MISMATCH" ? "Force Paid" : "✓ Confirm Paid"}
                                        </button>
                                      )
                                    ) : (
                                      <span style={{ fontSize: "0.68rem", fontWeight: 700, color: "#991b1b", background: "#fee2e2", padding: "2px 7px", borderRadius: 999 }}>Unmatched</span>
                                    )}
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </>
                  )}
                </div>
              );
            })()}

            {/* Quick Payment Reconciliation Queue */}
            {finOrders.some(o => o.paymentStatus === "AWAITING_VERIFICATION") && (
              <div style={{ background: "#fffbeb", border: "1px solid #fde68a", borderRadius: 12, padding: 12, display: "grid", gap: 6 }}>
                <h3 style={{ margin: 0, fontSize: "0.92rem", color: "#92400e" }}>
                  {bn ? "পেমেন্ট যাচাইয়ের অপেক্ষায় (Confirm Paid)" : "Awaiting Payment Verification (Confirm Paid)"}
                </h3>
                {finOrders.filter(o => o.paymentStatus === "AWAITING_VERIFICATION").map(o => (
                  <div key={o.id} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8, padding: "6px 0", borderTop: "1px solid #fde68a", fontSize: "0.82rem" }}>
                    <span>
                      <b>{o.orderNumber}</b> · {o.paymentMethod}
                      {o.paymentRef ? ` · Ref: ${o.paymentRef}` : ""}
                      <small style={{ color: "#78716c", marginLeft: 6 }}>{new Date(o.createdAt).toLocaleString()}</small>
                    </span>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                      <b style={{ color: "#14532d" }}>{formatEuroFromCents(o.totalCents)}</b>
                      <button type="button" className="button button-dark" style={{ fontSize: "0.72rem", padding: "4px 10px" }} onClick={() => markOrderVerifiedPaid(o.id)}>
                        ✓ Confirm Paid
                      </button>
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>
        );
      })()}

      {/* AUDIT & SYNC + QR PAYMENT SETTINGS */}
      {subTab === "audit" && (
        <section className="data-card" style={{ display: "grid", gap: 14 }}>
          <div style={{ background: "#faf8f5", border: "1px solid #e7e5e4", borderRadius: 12, padding: 14, display: "grid", gap: 8 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 }}>
              <h3 style={{ margin: 0, fontSize: "0.95rem", color: "#14532d" }}>
                {bn ? "ক্যাশলেস QR পেমেন্ট সেটিংস (Revolut / PayPal / SEPA)" : "Cashless QR Payment Settings (Revolut / PayPal / SEPA)"}
              </h3>
              <button type="button" className="button button-dark" style={{ fontSize: "0.78rem", padding: "7px 12px" }} onClick={() => printKioskPaymentPoster(payConfig)}>
                <Printer size={14} /> {bn ? "QR PDF প্রিন্ট করুন" : "Print Bank & PayPal QR PDF"}
              </button>
            </div>
            <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))" }}>
              <input value={payConfig.beneficiary} onChange={e => save("musafir-kiosk-pay-config", { ...payConfig, beneficiary: e.target.value }, setPayConfig)} placeholder="Beneficiary name" />
              <input value={payConfig.iban} onChange={e => save("musafir-kiosk-pay-config", { ...payConfig, iban: e.target.value }, setPayConfig)} placeholder="IBAN" />
              <input value={payConfig.bic} onChange={e => save("musafir-kiosk-pay-config", { ...payConfig, bic: e.target.value }, setPayConfig)} placeholder="BIC / SWIFT" />
              <input value={payConfig.paypalEmail} onChange={e => save("musafir-kiosk-pay-config", { ...payConfig, paypalEmail: e.target.value }, setPayConfig)} placeholder="PayPal F&F Email" />
              <input value={payConfig.revolutTag} onChange={e => save("musafir-kiosk-pay-config", { ...payConfig, revolutTag: e.target.value }, setPayConfig)} placeholder="Revolut @tag (optional)" />
              <input value={payConfig.paypalTag} onChange={e => save("musafir-kiosk-pay-config", { ...payConfig, paypalTag: e.target.value }, setPayConfig)} placeholder="PayPal.Me handle (optional)" />
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 14, paddingTop: 6, fontSize: "0.82rem" }}>
              <b>{bn ? "অতিরিক্ত পেমেন্ট পদ্ধতি চালু/বন্ধ:" : "Optional payment methods:"}</b>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer" }}>
                <input type="checkbox" checked={payConfig.allowCash} onChange={e => save("musafir-kiosk-pay-config", { ...payConfig, allowCash: e.target.checked }, setPayConfig)} /> Cash
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer" }}>
                <input type="checkbox" checked={payConfig.allowCard} onChange={e => save("musafir-kiosk-pay-config", { ...payConfig, allowCard: e.target.checked }, setPayConfig)} /> Card
              </label>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 5, cursor: "pointer" }}>
                <input type="checkbox" checked={payConfig.allowPayLater} onChange={e => save("musafir-kiosk-pay-config", { ...payConfig, allowPayLater: e.target.checked }, setPayConfig)} /> Pay Later
              </label>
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
