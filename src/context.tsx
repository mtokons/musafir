"use client";

import {
  createContext, useCallback, useContext, useEffect, useState,
  type ReactNode,
} from "react";
import {
  createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, signOut,
  onAuthStateChanged,
  type UserCredential,
} from "firebase/auth";
import {
  addDoc, collection, deleteDoc, doc, FieldPath, getDoc, onSnapshot, query, setDoc, updateDoc, where, writeBatch,
} from "firebase/firestore";
import { auth, db, isFirebaseConfigured } from "./lib/firebase";
import { initialDishes, initialLedger, initialWishes } from "./data";
import { calculateDiscountCents, cartTotalCents, unitPriceCents } from "./lib/pricing";
import { canApproveSeller, validateOrderLines } from "./lib/order-validation";
import { dishAvailability, dishAvailabilityOptions } from "./lib/dish-availability";
import { deliveryStatuses, validateRequestedFor } from "./lib/order-fulfilment";
import { banglaFontCss, defaultSiteSettings, normalizeSiteSettings, type SiteSettings } from "./lib/site-settings";
import { platformFeeFor } from "./lib/platform-fee";
import bnDictionary from "./locales/bn.json";
import deDictionary from "./locales/de.json";
import type {
  AdminAlert, CartLine, CommunityOrder, CommunityUser, CookOrderStatus, DeliveryStatus, Dish, DishAvailability, LedgerRecord, Locale, PaymentStatus, Role, Tab, Wish,
} from "./types";
import { complimentaryDiscountCents, payableSubtotalCents } from "./lib/package-bundles";

type TranslationKey = keyof typeof bnDictionary;
const dictionary: Record<Locale, Record<TranslationKey, string>> = {
  bn: bnDictionary,
  de: deDictionary,
};

interface Message { id: string; dishId: string; from: string; role: Role; text: string }
export interface PhoneOrderInput {
  buyerName: string;
  buyerPhone: string;
  buyerAddress?: string;
  fulfilment: CommunityOrder["fulfilment"];
  requestedFor?: string;
  note: string;
  items: CartLine[];
  discountType?: "percent" | "fixed";
  discountValue?: number;
}
interface AppContextValue {
  locale: Locale; setLocale: (locale: Locale) => void; t: (key: TranslationKey) => string;
  user: CommunityUser | null; login: (email: string, password: string, name?: string, phone?: string, district?: string, register?: boolean) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  previewAdmin: () => void;
  setDemoAdminCredentials: (id: string, password: string) => Promise<void>;
  logout: () => Promise<void>; dishes: Dish[]; wishes: Wish[]; orders: CommunityOrder[]; ledger: LedgerRecord[];
  cart: CartLine[]; tab: Tab; setTab: (tab: Tab) => void; addToCart: (dish: Dish, addons: CartLine["addons"], quantity?: number, variantId?: string) => void;
  siteSettings: SiteSettings; updateSiteSettings: (changes: Partial<SiteSettings>) => Promise<void>;
  applyFeeToAllDishes: () => Promise<number>; addProduct: (dish: Dish) => Promise<void>; deleteDish: (id: string) => Promise<void>;
  removeFromCart: (index: number) => void; setCartQuantity: (index: number, quantity: number) => void; placeOrder: (fulfilment: CommunityOrder["fulfilment"], note: string, requestedFor?: string) => Promise<CommunityOrder>;
  createPhoneOrder: (input: PhoneOrderInput) => Promise<CommunityOrder>;
  updateOrder: (id: string, patch: Partial<Pick<CommunityOrder, "buyerName" | "buyerPhone" | "buyerAddress" | "fulfilment" | "requestedFor" | "note" | "items" | "discountType" | "discountValue" | "status" | "payment" | "assignedCookId" | "assignedCookAlias" | "checklist">>) => Promise<void>;
  assignCookToOrder: (orderId: string, cookId: string, cookAlias: string) => Promise<void>;
  notifyCookForOrder: (orderId: string, message?: string) => Promise<void>;
  notifyClientForOrder: (orderId: string, message: string) => Promise<void>;
  toggleOrderLineDelivered: (orderId: string, rowIndex: number) => Promise<void>;
  toggleOrderChecklistItem: (orderId: string, key: string) => Promise<void>;
  adminAlerts: AdminAlert[];
  applyOrderDiscount: (id: string, discountType: "percent" | "fixed", discountValue: number) => Promise<void>;
  updateOrderStatus: (id: string, status: string) => void;
  updateDeliveryStatus: (id: string, status: DeliveryStatus) => Promise<void>;
  updateCookOrderStatus: (id: string, status: CookOrderStatus) => Promise<void>;
  sellerApplicants: CommunityUser[]; requestSeller: () => Promise<void>; markSellerContacted: (uid: string) => Promise<void>; approveSeller: (uid: string) => Promise<void>;
  addWish: (dish: string, description: string, date: string) => Promise<void>; acceptWish: (wishId: string) => void;
  addDish: (dish: Omit<Dish, "id">) => Promise<void>; updateDishAvailability: (id: string, status: DishAvailability) => Promise<void>; updateDishPricing: (id: string, basePrice: number, fee: number) => Promise<void>; updatePayment: (id: string, status: PaymentStatus) => void;
  addExpense: (detail: string, amount: number) => void; messages: Message[]; sendMessage: (dishId: string, text: string) => void;
  demo: boolean; notifications: string[];
}

const Store = createContext<AppContextValue | null>(null);
/** Skips documents that are not in the current order format (e.g. orders left by the legacy static site). */
function readOrders(docs: { id: string; data: () => Record<string, unknown> }[]): CommunityOrder[] {
  return docs.map(item => ({ id: item.id, ...item.data() } as CommunityOrder)).filter(order =>
    typeof order.code === "string" && typeof order.total === "number" && Array.isArray(order.items)
    && order.items.every(line => line && typeof line.quantity === "number" && line.dish && typeof line.dish.title === "object"));
}
interface DemoAccount { profile: CommunityUser; salt: string; passwordHash: string }
async function hashDemoPassword(password: string, salt: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${salt}:${password}`));
  return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
}
const load = <T,>(key: string, fallback: T): T => {
  if (typeof window === "undefined") return fallback;
  try { const value = localStorage.getItem(key); return value ? JSON.parse(value) as T : fallback; } catch { return fallback; }
};

export function AppProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("bn");
  const [user, setUser] = useState<CommunityUser | null>(null);
  const [dishes, setDishes] = useState(isFirebaseConfigured ? [] : initialDishes);
  const [wishes, setWishes] = useState<Wish[]>(isFirebaseConfigured ? [] : initialWishes);
  const [orders, setOrders] = useState<CommunityOrder[]>([]);
  const [ledger, setLedger] = useState(isFirebaseConfigured ? [] : initialLedger);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(defaultSiteSettings);
  const [cart, setCart] = useState<CartLine[]>([]);
  const [tab, setTab] = useState<Tab>("menu");
  const [messages, setMessages] = useState<Message[]>([]);
  const [notifications, setNotifications] = useState<string[]>([]);
  const [adminAlerts, setAdminAlerts] = useState<AdminAlert[]>([]);
  const [sellerApplicants, setSellerApplicants] = useState<CommunityUser[]>([]);
  const [ready, setReady] = useState(false);
  const [configurationError, setConfigurationError] = useState(false);

  useEffect(() => {
    if (!isFirebaseConfigured && !["localhost", "127.0.0.1", "[::1]", "::1"].includes(window.location.hostname)) {
      setConfigurationError(true);
      setReady(true);
      return;
    }
    setLocaleState(load("musafir-locale", "bn"));
    if (!isFirebaseConfigured) {
      const savedUser = load<CommunityUser | null>("musafir-user", null);
      const accounts = load<DemoAccount[]>("musafir-demo-accounts", []);
      setUser(savedUser?.uid === "demo-admin" ? savedUser : accounts.find(account => account.profile.uid === savedUser?.uid)?.profile ?? null);
      const savedDishes = load("musafir-dishes", initialDishes);
      const newDemoIds = ["dish-mystery-box", "dish-dal-puri", "dish-beef-bhuna", "dish-cardamom-kheer"];
      const missingDemoDishes = initialDishes.filter(dish => newDemoIds.includes(dish.id) && !savedDishes.some(saved => saved.id === dish.id));
      if (missingDemoDishes.length) {
        const updatedDishes = [...missingDemoDishes, ...savedDishes];
        setDishes(updatedDishes);
        localStorage.setItem("musafir-dishes", JSON.stringify(updatedDishes));
      } else setDishes(savedDishes);
      setWishes(load("musafir-wishes", initialWishes));
      setOrders(load("musafir-orders", []));
      setLedger(load("musafir-ledger", initialLedger));
      setMessages(load("musafir-messages", []));
      setNotifications(load("musafir-notifications", []));
      setAdminAlerts(load("musafir-admin-alerts", []));
      setSellerApplicants(load("musafir-seller-applicants", []));
      setSiteSettings(normalizeSiteSettings(load("musafir-site-settings", defaultSiteSettings)));
    }
    setReady(true);
  }, []);
  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const persist = useCallback(<T,>(key: string, value: T, setter: (next: T) => void) => {
    setter(value);
    if (!isFirebaseConfigured && typeof window !== "undefined") localStorage.setItem(key, JSON.stringify(value));
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !auth || !db) return;
    let stopProfile: (() => void) | undefined;
    const stopAuth = onAuthStateChanged(auth, current => {
      stopProfile?.();
      if (!current) { setUser(null); return; }
      stopProfile = onSnapshot(doc(db!, "users", current.uid), snapshot => {
        if (snapshot.exists()) setUser({ uid: current.uid, ...snapshot.data() } as CommunityUser);
        else setUser(null);
      }, error => {
        console.error("Could not load the signed-in user profile.", error);
        setUser(null);
      });
    });
    return () => { stopProfile?.(); stopAuth(); };
  }, []);

  useEffect(() => {
    if (!isFirebaseConfigured || !db) return;
    const stops = [
      onSnapshot(collection(db, "menus"), snapshot => {
        setDishes(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as Dish)));
      }, error => console.error("Could not load menu listings.", error)),
      onSnapshot(doc(db, "settings", "site"), snapshot => {
        setSiteSettings(normalizeSiteSettings(snapshot.data()));
      }, error => console.error("Could not load site settings.", error)),
    ];
    if (user) {
      stops.push(onSnapshot(collection(db, "wishlist"), snapshot => {
        setWishes(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as Wish)));
      }, error => console.error("Could not load community wishes.", error)));
      stops.push(onSnapshot(collection(db, "messages"), snapshot => {
        setMessages(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as Message)));
      }, error => console.error("Could not load dish messages.", error)));
      const inbox = user.role === "admin"
        ? collection(db, "notifications")
        : query(collection(db, "notifications"), where("targetUid", "==", user.uid));
      stops.push(onSnapshot(inbox, snapshot => {
        setNotifications(snapshot.docs.map(item => String(item.data().message ?? "")).filter(Boolean));
      }, error => console.error("Could not load notifications.", error)));
      if (user.role === "buyer") {
        stops.push(onSnapshot(query(collection(db, "orders"), where("buyerId", "==", user.uid)), snapshot => {
          setOrders(readOrders(snapshot.docs));
        }, error => console.error("Could not load your orders.", error)));
      } else if (user.role === "seller") {
        stops.push(onSnapshot(query(collection(db, "orders"), where("sellerIds", "array-contains", user.uid)), snapshot => {
          setOrders(readOrders(snapshot.docs));
        }, error => console.error("Could not load cook orders.", error)));
      } else {
        stops.push(onSnapshot(query(collection(db, "users"), where("sellerRequested", "==", true)), snapshot => {
          setSellerApplicants(snapshot.docs.map(item => ({ uid: item.id, ...item.data() } as CommunityUser)));
        }, error => console.error("Could not load cook applications.", error)));
        stops.push(onSnapshot(collection(db, "orders"), snapshot => {
          setOrders(readOrders(snapshot.docs));
        }, error => console.error("Could not load admin orders.", error)));
        stops.push(onSnapshot(collection(db, "ledger"), snapshot => {
          setLedger(snapshot.docs.map(item => ({ id: item.id, ...item.data() } as LedgerRecord)));
        }, error => console.error("Could not load the community ledger.", error)));
      }
    } else {
      setWishes([]);
      setOrders([]);
      setLedger([]);
      setMessages([]);
    }
    return () => stops.forEach(stop => stop());
  }, [user?.uid, user?.role]);
  const setLocale = (next: Locale) => {
    setLocaleState(next);
    if (typeof window !== "undefined") localStorage.setItem("musafir-locale", JSON.stringify(next));
  };
  const updateSiteSettings = async (changes: Partial<SiteSettings>) => {
    if (user?.role !== "admin") throw new Error("Administrator access required.");
    const next = normalizeSiteSettings({ ...siteSettings, ...changes });
    if (db && isFirebaseConfigured) await setDoc(doc(db, "settings", "site"), next);
    else localStorage.setItem("musafir-site-settings", JSON.stringify(next));
    setSiteSettings(next);
  };
  const t = (key: TranslationKey) => dictionary[locale][key];

  const login = async (email: string, password: string, name = "", phone = "", district = "Altona", register = false) => {
    let profile: CommunityUser;
    if (isFirebaseConfigured && auth && db) {
      const credential: UserCredential = register
        ? await createUserWithEmailAndPassword(auth, email, password)
        : await signInWithEmailAndPassword(auth, email, password);
      const profileRef = doc(db, "users", credential.user.uid);
      const snapshot = await getDoc(profileRef);
      if (snapshot.exists()) {
        profile = { uid: credential.user.uid, ...snapshot.data() } as CommunityUser;
      } else if (register) {
        profile = { uid: credential.user.uid, name, email, phone, district, role: "buyer", approved: true };
        await setDoc(profileRef, profile);
      } else {
        await signOut(auth);
        throw new Error("Account profile not found. Please contact the community administrator.");
      }
    } else {
      const accounts = load<DemoAccount[]>("musafir-demo-accounts", []);
      const normalizedEmail = email.trim().toLowerCase();
      const account = accounts.find(item => item.profile.email.toLowerCase() === normalizedEmail);
      if (register) {
        if (account) throw new Error("This demo email is already registered. Please sign in.");
        const salt = crypto.randomUUID();
        profile = { uid: crypto.randomUUID(), name, email: normalizedEmail, phone, district, role: "buyer", approved: true };
        const passwordHash = await hashDemoPassword(password, salt);
        localStorage.setItem("musafir-demo-accounts", JSON.stringify([...accounts, { profile, salt, passwordHash }]));
      } else {
        if (!account || await hashDemoPassword(password, account.salt) !== account.passwordHash) {
          throw new Error("Invalid demo email or password.");
        }
        profile = account.profile;
      }
    }
    setUser(profile);
    if (!isFirebaseConfigured && typeof window !== "undefined") localStorage.setItem("musafir-user", JSON.stringify(profile));
  };
  const resetPassword = async (email: string) => {
    const normalizedEmail = email.trim();
    if (!normalizedEmail) throw new Error("Please enter your email address.");
    if (!isFirebaseConfigured || !auth) {
      throw new Error("Demo mode: password reset is unavailable. An administrator can reset the local demo login.");
    }
    await sendPasswordResetEmail(auth, normalizedEmail);
  };
  const previewAdmin = () => {
    if (isFirebaseConfigured) return;
    const profile: CommunityUser = { uid: "demo-admin", name: "Demo Admin", email: "admin@example.invalid", phone: "", district: "Hamburg", role: "admin", approved: true };
    setUser(profile);
    localStorage.setItem("musafir-user", JSON.stringify(profile));
  };
  const setDemoAdminCredentials = async (id: string, password: string) => {
    if (isFirebaseConfigured || user?.role !== "admin") throw new Error("Demo administrator access required.");
    const normalizedId = id.trim().toLowerCase();
    if (!normalizedId || !password) throw new Error("Enter an ID and password.");
    const accounts = load<DemoAccount[]>("musafir-demo-accounts", []);
    if (accounts.some(account => account.profile.uid !== "demo-admin" && account.profile.email.toLowerCase() === normalizedId)) {
      throw new Error("This demo ID is already in use.");
    }
    const salt = crypto.randomUUID();
    const profile: CommunityUser = { uid: "demo-admin", name: "Demo Admin", email: normalizedId, phone: "", district: "Hamburg", role: "admin", approved: true };
    const passwordHash = await hashDemoPassword(password, salt);
    localStorage.setItem("musafir-demo-accounts", JSON.stringify([...accounts.filter(account => account.profile.uid !== "demo-admin"), { profile, salt, passwordHash }]));
  };
  const logout = async () => {
    if (auth && isFirebaseConfigured) await signOut(auth);
    setUser(null);
    if (!isFirebaseConfigured && typeof window !== "undefined") localStorage.removeItem("musafir-user");
  };

  const addToCart = (dish: Dish, addons: CartLine["addons"], quantity = 1, variantId?: string) => {
    const currentDish = dishes.find(item => item.id === dish.id);
    if (!currentDish?.available || dishAvailability(currentDish) !== "available") throw new Error("This dish is no longer available.");
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) throw new Error("Invalid quantity.");
    const minimum = currentDish.minQuantity ?? 1;
    const variant = currentDish.variants?.find(option => option.id === variantId);
    if ((currentDish.variants && !variant) || (!currentDish.variants && variantId)) throw new Error("Please choose an available size.");
    const amount = Math.max(quantity, minimum);
    setCart(current => [...current, variant ? { dish: currentDish, addons, quantity: amount, variant } : { dish: currentDish, addons, quantity: amount }]);
  };
  const removeFromCart = (index: number) => setCart(current => current.filter((_, i) => i !== index));
  const setCartQuantity = (index: number, quantity: number) => {
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 99) return;
    setCart(current => current.map((line, i) => i === index && quantity >= (line.dish.minQuantity ?? 1) ? { ...line, quantity } : line));
  };
  const placeOrder = async (fulfilment: CommunityOrder["fulfilment"], note: string, requestedTime?: string) => {
    if (!user || user.role !== "buyer" || cart.length === 0) throw new Error("A buyer account and cart items are required.");
    const requestedFor = validateRequestedFor(requestedTime);
    const requestedItems = cart.map(line => ({
      dishId: line.dish.id, quantity: line.quantity, addonIds: line.addons.map(addon => addon.id), ...(line.variant ? { variantId: line.variant.id } : {}),
    }));
    let order: CommunityOrder;
    const buildOrder = (id: string, priced: ReturnType<typeof validateOrderLines>): CommunityOrder => ({
      id, code: `MCH-${id.replace(/^ord-/, "").slice(0, 8).toUpperCase()}`, buyerId: user.uid,
      buyerName: user.name, buyerPhone: user.phone, items: priced.lines, total: priced.totalCents / 100,
      feeTotal: priced.feeCents / 100, fulfilment, note: note.trim().slice(0, 1000), status: "pending",
      ...(requestedFor ? { requestedFor } : {}),
      ...(fulfilment === "delivery" ? { deliveryStatus: "awaiting_coordination" as const } : {}),
      sellerStatuses: Object.fromEntries(priced.sellerIds.map(id => [id, "pending"])),
      payment: "Pending", date: new Date().toISOString(),
    });
    if (db && isFirebaseConfigured) {
      if (!auth?.currentUser) throw new Error("Please sign in again before ordering.");
      if (!user.phone?.trim()) throw new Error("Your account needs a contact number before ordering.");
      // Static hosting has no server: re-read current menu prices, then write the order and alerts atomically.
      // Firestore rules restrict who can create orders, and the admin dashboard flags totals that differ from current prices.
      const ids = [...new Set(requestedItems.map(item => item.dishId))];
      const snapshots = await Promise.all(ids.map(id => getDoc(doc(db!, "menus", id))));
      const menus = new Map(snapshots.filter(snapshot => snapshot.exists()).map(snapshot => [snapshot.id, { ...snapshot.data(), id: snapshot.id } as Dish]));
      const priced = validateOrderLines(requestedItems, menus);
      if (priced.totalCents !== cartTotalCents(cart)) throw new Error("Menu prices have changed. Please rebuild your cart and review the new total.");
      const orderRef = doc(collection(db, "orders"));
      order = buildOrder(orderRef.id, priced);
      const batch = writeBatch(db);
      batch.set(orderRef, { ...order, sellerIds: priced.sellerIds });
      const alerts = [
        { targetUid: user.uid, targetRole: "buyer", message: `Order ${order.code} submitted.` },
        ...priced.sellerIds.filter(uid => uid !== user.uid).map(uid => ({ targetUid: uid, targetRole: "seller", message: `New pre-order ${order.code}.` })),
        { targetRole: "admin", message: `New pre-order ${order.code} · ${order.total.toFixed(2)} €` },
      ];
      for (const alert of alerts) batch.set(doc(collection(db, "notifications")), { ...alert, orderId: order.id, createdAt: order.date });
      await batch.commit();
      if (siteSettings.emailRelayUrl) {
        void fetch(siteSettings.emailRelayUrl, {
          method: "POST",
          mode: "no-cors",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: user.email,
            name: user.name,
            orderCode: order.code,
            total: order.total,
            status: order.status,
            payment: order.payment,
            items: order.items.map(line => ({
              name: line.dish.title.bn,
              quantity: line.quantity,
              total: unitPriceCents(line) * line.quantity / 100,
            })),
          }),
        }).catch(error => console.error("Could not request the customer email confirmation.", error));
      }
    } else {
      const priced = validateOrderLines(requestedItems, new Map(dishes.map(dish => [dish.id, dish])));
      if (priced.totalCents !== cartTotalCents(cart)) throw new Error("Menu prices have changed. Please rebuild your cart.");
      order = buildOrder(`ord-${crypto.randomUUID()}`, priced);
    }
    const nextOrders = [order, ...orders];
    persist("musafir-orders", nextOrders, setOrders);
    const nextLedger = [
      { id: `${order.id}-sale`, kind: "sale" as const, detail: `${order.code} · ${order.items.map(x => x.dish.title.bn).join(", ")}`, amount: order.total, payment: "Pending" as const, cook: order.items[0].dish.alias },
      { id: `${order.id}-fee`, kind: "fee" as const, detail: `Service fee · ${order.code}`, amount: order.feeTotal, payment: "Pending" as const, cook: order.items[0].dish.alias },
      ...ledger,
    ];
    persist("musafir-ledger", nextLedger, setLedger);
    const nextNotifications = [`${order.code} · ${order.total.toFixed(2)} €`, ...notifications].slice(0, 20);
    persist("musafir-notifications", nextNotifications, setNotifications);
    setCart([]);
    return order;
  };
  const addWish = async (dish: string, description: string, date: string) => {
    if (!user || user.role !== "buyer") throw new Error("Please sign in as a buyer first.");
    const next = [{ id: `wish-${Date.now()}`, dish, description, date, status: "open" as const }, ...wishes];
    if (db && isFirebaseConfigured) {
      const wish = next[0];
      await setDoc(doc(db, "wishlist", wish.id), { ...wish, buyerId: user.uid });
    }
    persist("musafir-wishes", next, setWishes);
  };
  const updateOrderStatus = (id: string, status: string) => {
    const next = orders.map(order => order.id === id ? { ...order, status } : order);
    persist("musafir-orders", next, setOrders);
    if (db && isFirebaseConfigured) void updateDoc(doc(db, "orders", id), { status }).catch(error => console.error("Could not update order status.", error));
  };
  const updateDeliveryStatus = async (id: string, status: DeliveryStatus) => {
    if (user?.role !== "admin") throw new Error("Administrator access required.");
    if (!deliveryStatuses.includes(status)) throw new Error("Invalid delivery status.");
    const order = orders.find(item => item.id === id);
    if (!order || order.fulfilment !== "delivery") throw new Error("Delivery order not found.");
    if (db && isFirebaseConfigured) await updateDoc(doc(db, "orders", id), { deliveryStatus: status });
    else persist("musafir-orders", orders.map(item => item.id === id ? { ...item, deliveryStatus: status } : item), setOrders);
  };
  const updateCookOrderStatus = async (id: string, status: CookOrderStatus) => {
    if (!user || user.role !== "seller" || !user.approved) throw new Error("Approved cook access required.");
    const order = orders.find(item => item.id === id);
    if (!order || !order.items.some(line => line.dish.sellerId === user.uid)) throw new Error("This order is not assigned to you.");
    const sellerStatuses = { ...order.sellerStatuses, [user.uid]: status };
    if (db && isFirebaseConfigured) {
      await updateDoc(doc(db, "orders", id), new FieldPath("sellerStatuses", user.uid), status);
    } else {
      persist("musafir-orders", orders.map(item => item.id === id ? { ...item, sellerStatuses } : item), setOrders);
    }
  };
  const requestSeller = async () => {
    if (!user || user.role !== "buyer") throw new Error("Please sign in as a buyer first.");
    const applicant = { ...user, sellerRequested: true };
    if (db && isFirebaseConfigured) {
      await updateDoc(doc(db, "users", user.uid), { sellerRequested: true });
    } else {
      const next = [applicant, ...sellerApplicants.filter(item => item.uid !== user.uid)];
      persist("musafir-seller-applicants", next, setSellerApplicants);
      const accounts = load<DemoAccount[]>("musafir-demo-accounts", []);
      localStorage.setItem("musafir-demo-accounts", JSON.stringify(accounts.map(account => account.profile.uid === user.uid ? { ...account, profile: applicant } : account)));
      localStorage.setItem("musafir-user", JSON.stringify(applicant));
    }
    setUser(applicant);
  };
  const markSellerContacted = async (uid: string) => {
    if (user?.role !== "admin") throw new Error("Administrator access required.");
    if (db && isFirebaseConfigured) {
      await updateDoc(doc(db, "users", uid), { sellerContacted: true });
    } else {
      const next = sellerApplicants.map(item => item.uid === uid ? { ...item, sellerContacted: true } : item);
      persist("musafir-seller-applicants", next, setSellerApplicants);
    }
  };
  const approveSeller = async (uid: string) => {
    if (user?.role !== "admin") throw new Error("Administrator access required.");
    const applicant = sellerApplicants.find(item => item.uid === uid);
    if (!canApproveSeller(applicant)) throw new Error("Contact the applicant before approval.");
    const alias = `Kitchen #${uid.slice(0, 6).toUpperCase()}`;
    if (db && isFirebaseConfigured) {
      await updateDoc(doc(db, "users", uid), { role: "seller", approved: true, alias, sellerRequested: false });
    } else {
      const accounts = load<DemoAccount[]>("musafir-demo-accounts", []);
      localStorage.setItem("musafir-demo-accounts", JSON.stringify(accounts.map(account => account.profile.uid === uid
        ? { ...account, profile: { ...account.profile, role: "seller", approved: true, alias, sellerRequested: false } }
        : account)));
      const next = sellerApplicants.filter(item => item.uid !== uid);
      persist("musafir-seller-applicants", next, setSellerApplicants);
    }
  };
  const acceptWish = (id: string) => {
    const next = wishes.map(w => w.id === id ? { ...w, status: "accepted" as const, alias: user?.alias || "Kitchen #HH-01" } : w);
    persist("musafir-wishes", next, setWishes);
    if (db && isFirebaseConfigured && user) void updateDoc(doc(db, "wishlist", id), { status: "accepted", alias: user.alias || "Kitchen #HH-01", acceptedBy: user.uid }).catch(error => console.error("Could not accept the food wish.", error));
  };
  const addDish = async (dish: Omit<Dish, "id">) => {
    const next = [{ ...dish, id: `dish-${Date.now()}` }, ...dishes];
    if (db && isFirebaseConfigured) await setDoc(doc(db, "menus", next[0].id), next[0]);
    persist("musafir-dishes", next, setDishes);
  };
  const updateDishAvailability = async (id: string, status: DishAvailability) => {
    if (user?.role !== "admin") throw new Error("Administrator access required.");
    if (!dishAvailabilityOptions.includes(status)) throw new Error("Invalid dish status.");
    if (!dishes.some(dish => dish.id === id)) throw new Error("Dish not found.");
    const changes = { availability: status, available: status === "available" };
    if (db && isFirebaseConfigured) {
      await updateDoc(doc(db, "menus", id), changes);
    } else {
      persist("musafir-dishes", dishes.map(dish => dish.id === id ? { ...dish, ...changes } : dish), setDishes);
    }
  };
  const updateDishPricing = async (id: string, basePrice: number, fee: number) => {
    if (user?.role !== "admin") throw new Error("Administrator access required.");
    const dish = dishes.find(item => item.id === id);
    if (!dish) throw new Error("Dish not found.");
    if (dish.variants?.length) throw new Error("The mystery box has fixed prices.");
    if (![basePrice, fee].every(value => Number.isFinite(value) && value >= 0 && Math.abs(Math.round(value * 100) - value * 100) < 1e-8)
      || basePrice + fee <= 0) throw new Error("Enter valid prices in euros and cents.");
    const changes = { basePrice, fee };
    if (db && isFirebaseConfigured) await updateDoc(doc(db, "menus", id), changes);
    else persist("musafir-dishes", dishes.map(item => item.id === id ? { ...item, ...changes } : item), setDishes);
  };
  const addProduct = async (dish: Dish) => {
    if (!user || user.role !== "admin") throw new Error("Administrator access required.");
    if (!dish.id || dish.id.includes("/")) throw new Error("Invalid product id.");
    const product: Dish = { ...dish, sellerId: user.uid };
    if (db && isFirebaseConfigured) await setDoc(doc(db, "menus", product.id), product);
    else persist("musafir-dishes", [product, ...dishes.filter(item => item.id !== product.id)], setDishes);
  };
  const deleteDish = async (id: string) => {
    if (user?.role !== "admin") throw new Error("Administrator access required.");
    if (db && isFirebaseConfigured) await deleteDoc(doc(db, "menus", id));
    else persist("musafir-dishes", dishes.filter(item => item.id !== id), setDishes);
  };
  const applyFeeToAllDishes = async () => {
    if (user?.role !== "admin") throw new Error("Administrator access required.");
    const priced = dishes.filter(dish => !dish.variants?.length);
    const updates = priced.map(dish => ({ id: dish.id, fee: platformFeeFor(dish.basePrice, siteSettings.feePercent) }));
    if (db && isFirebaseConfigured) {
      const batch = writeBatch(db);
      updates.forEach(update => batch.update(doc(db!, "menus", update.id), { fee: update.fee }));
      await batch.commit();
    } else {
      persist("musafir-dishes", dishes.map(dish => {
        const update = updates.find(item => item.id === dish.id);
        return update ? { ...dish, fee: update.fee } : dish;
      }), setDishes);
    }
    return updates.length;
  };
  const createPhoneOrder = async (input: PhoneOrderInput): Promise<CommunityOrder> => {
    if (!user || user.role !== "admin") throw new Error("Administrator access required.");
    if (!input.buyerName.trim() || !input.buyerPhone.trim()) throw new Error("Buyer name and phone number are required.");
    if (!input.items.length) throw new Error("Add at least one item.");
    const subtotalCents = payableSubtotalCents(input.items);
    const packageDiscountCents = complimentaryDiscountCents(input.items);
    const feeCents = input.items.filter(l => !l.isComplimentary).reduce((sum, line) => sum + Math.round(line.dish.fee * 100) * line.quantity, 0);
    const discountCents = calculateDiscountCents(subtotalCents, input.discountType, input.discountValue);
    const totalCents = Math.max(0, subtotalCents - discountCents);
    const id = `phn-${crypto.randomUUID()}`;
    const order: CommunityOrder = {
      id,
      code: `MCH-${id.replace(/^phn-/, "").slice(0, 6).toUpperCase()}`,
      buyerId: `phone-${id.slice(-6)}`,
      buyerName: input.buyerName.trim(),
      buyerPhone: input.buyerPhone.trim(),
      ...(input.buyerAddress?.trim() ? { buyerAddress: input.buyerAddress.trim() } : {}),
      items: input.items,
      subtotal: subtotalCents / 100,
      ...(packageDiscountCents > 0 ? { packageDiscountAmount: packageDiscountCents / 100 } : {}),
      ...(discountCents > 0 && input.discountType ? { discountType: input.discountType, discountValue: input.discountValue ?? 0, discountAmount: discountCents / 100 } : {}),
      total: totalCents / 100,
      feeTotal: feeCents / 100,
      fulfilment: input.fulfilment,
      ...(input.requestedFor ? { requestedFor: input.requestedFor } : {}),
      ...(input.fulfilment === "delivery" ? { deliveryStatus: "awaiting_coordination" as const } : {}),
      source: "phone",
      note: input.note.trim().slice(0, 1000),
      status: "accepted",
      payment: "Pending",
      date: new Date().toISOString(),
    };
    if (db && isFirebaseConfigured) {
      await setDoc(doc(db, "orders", id), { ...order, sellerIds: [...new Set(input.items.map(item => item.dish.sellerId))] });
    }
    const nextOrders = [order, ...orders];
    persist("musafir-orders", nextOrders, setOrders);
    const nextLedger = [
      { id: `${order.id}-sale`, kind: "sale" as const, detail: `${order.code} (Phone) · ${order.items.map(x => `${x.quantity}× ${x.dish.title.bn}`).join(", ")}`, amount: order.total, payment: "Pending" as const, cook: order.items[0]?.dish.alias || "Musafir Kitchen" },
      { id: `${order.id}-fee`, kind: "fee" as const, detail: `Service fee · ${order.code}`, amount: order.feeTotal, payment: "Pending" as const, cook: order.items[0]?.dish.alias || "Musafir Kitchen" },
      ...ledger,
    ];
    persist("musafir-ledger", nextLedger, setLedger);
    return order;
  };
  const updateOrder = async (
    id: string,
    patch: Partial<Pick<CommunityOrder, "buyerName" | "buyerPhone" | "buyerAddress" | "fulfilment" | "requestedFor" | "note" | "items" | "discountType" | "discountValue" | "status" | "payment" | "assignedCookId" | "assignedCookAlias" | "checklist">>,
  ) => {
    if (!user || user.role !== "admin") throw new Error("Administrator access required.");
    const target = orders.find(order => order.id === id);
    if (!target) throw new Error("Order not found.");
    const items = patch.items ?? target.items;
    if (!items.length) throw new Error("Order must keep at least one item.");
    const subtotalCents = payableSubtotalCents(items);
    const packageDiscountCents = complimentaryDiscountCents(items);
    const feeCents = items.filter(l => !l.isComplimentary).reduce((sum, line) => sum + Math.round(line.dish.fee * 100) * line.quantity, 0);
    const discountType = patch.discountType ?? target.discountType;
    const discountValue = patch.discountValue ?? target.discountValue ?? 0;
    const discountCents = calculateDiscountCents(subtotalCents, discountType, discountValue);
    const total = Math.max(0, subtotalCents - discountCents) / 100;
    const updated: CommunityOrder = {
      ...target,
      ...patch,
      items,
      subtotal: subtotalCents / 100,
      packageDiscountAmount: packageDiscountCents / 100,
      discountType,
      discountValue: Math.max(0, discountValue),
      discountAmount: discountCents / 100,
      feeTotal: feeCents / 100,
      total,
    };
    const firestorePatch = {
      buyerName: updated.buyerName,
      buyerPhone: updated.buyerPhone,
      ...(updated.buyerAddress !== undefined ? { buyerAddress: updated.buyerAddress } : {}),
      fulfilment: updated.fulfilment,
      ...(updated.requestedFor !== undefined ? { requestedFor: updated.requestedFor } : {}),
      note: updated.note,
      items: updated.items,
      subtotal: updated.subtotal,
      packageDiscountAmount: updated.packageDiscountAmount,
      ...(updated.discountType ? { discountType: updated.discountType } : {}),
      discountValue: updated.discountValue,
      discountAmount: updated.discountAmount,
      feeTotal: updated.feeTotal,
      total: updated.total,
      status: updated.status,
      payment: updated.payment,
      ...(updated.assignedCookId !== undefined ? { assignedCookId: updated.assignedCookId } : {}),
      ...(updated.assignedCookAlias !== undefined ? { assignedCookAlias: updated.assignedCookAlias } : {}),
      ...(updated.checklist !== undefined ? { checklist: updated.checklist } : {}),
    };
    if (db && isFirebaseConfigured) await updateDoc(doc(db, "orders", id), firestorePatch);
    persist("musafir-orders", orders.map(order => order.id === id ? updated : order), setOrders);
    persist("musafir-ledger", ledger.map(record => {
      if (record.id === `${id}-sale`) return { ...record, amount: updated.total, payment: updated.payment };
      if (record.id === `${id}-fee`) return { ...record, amount: updated.feeTotal, payment: updated.payment };
      return record;
    }), setLedger);
  };
  const assignCookToOrder = async (orderId: string, cookId: string, cookAlias: string) => {
    if (!user || user.role !== "admin") throw new Error("Administrator access required.");
    const patch = { assignedCookId: cookId, assignedCookAlias: cookAlias };
    if (db && isFirebaseConfigured) await updateDoc(doc(db, "orders", orderId), patch);
    persist("musafir-orders", orders.map(o => o.id === orderId ? { ...o, ...patch } : o), setOrders);
  };
  const notifyCookForOrder = async (orderId: string, message?: string) => {
    if (!user || user.role !== "admin") throw new Error("Administrator access required.");
    const target = orders.find(o => o.id === orderId);
    if (!target) throw new Error("Order not found.");
    if (!target.assignedCookId || !target.assignedCookAlias) {
      throw new Error("Assign a secret cook before sending a cook notification.");
    }
    const now = new Date().toISOString();
    const alert: AdminAlert = {
      id: `alert-${Date.now()}`,
      orderId,
      orderCode: target.code,
      target: "cook",
      recipientLabel: target.assignedCookAlias,
      message: message?.trim() || `Prep order ${target.code} (${target.items.filter(l => !l.isComplimentary).length} main item(s)).`,
      createdAt: now,
    };
    if (db && isFirebaseConfigured) {
      await updateDoc(doc(db, "orders", orderId), { cookNotifiedAt: now });
      await addDoc(collection(db, "notifications"), { targetUid: target.assignedCookId, targetRole: "seller", message: alert.message, orderId, createdAt: now });
    }
    persist("musafir-orders", orders.map(o => o.id === orderId ? { ...o, cookNotifiedAt: now } : o), setOrders);
    persist("musafir-admin-alerts", [alert, ...adminAlerts].slice(0, 50), setAdminAlerts);
  };
  const notifyClientForOrder = async (orderId: string, message: string) => {
    if (!user || user.role !== "admin") throw new Error("Administrator access required.");
    const target = orders.find(o => o.id === orderId);
    if (!target || !message.trim()) return;
    const now = new Date().toISOString();
    const alert: AdminAlert = {
      id: `alert-${Date.now()}`,
      orderId,
      orderCode: target.code,
      target: "client",
      recipientLabel: `${target.buyerName} (${target.buyerPhone || "—"})`,
      message: message.trim(),
      createdAt: now,
    };
    if (db && isFirebaseConfigured) {
      await addDoc(collection(db, "notifications"), { targetUid: target.buyerId, targetRole: "buyer", message: alert.message, orderId, createdAt: now });
    }
    persist("musafir-admin-alerts", [alert, ...adminAlerts].slice(0, 50), setAdminAlerts);
  };
  const toggleOrderLineDelivered = async (orderId: string, rowIndex: number) => {
    if (!user || user.role !== "admin") throw new Error("Administrator access required.");
    const target = orders.find(o => o.id === orderId);
    if (!target) return;
    const items = target.items.map((line, i) => i === rowIndex ? { ...line, delivered: !line.delivered } : line);
    if (db && isFirebaseConfigured) await updateDoc(doc(db, "orders", orderId), { items });
    persist("musafir-orders", orders.map(o => o.id === orderId ? { ...o, items } : o), setOrders);
  };
  const toggleOrderChecklistItem = async (orderId: string, key: string) => {
    if (!user || user.role !== "admin") throw new Error("Administrator access required.");
    const target = orders.find(o => o.id === orderId);
    if (!target) return;
    const checklist = { ...(target.checklist ?? {}), [key]: !target.checklist?.[key] };
    if (db && isFirebaseConfigured) await updateDoc(doc(db, "orders", orderId), { checklist });
    persist("musafir-orders", orders.map(o => o.id === orderId ? { ...o, checklist } : o), setOrders);
  };
  const applyOrderDiscount = async (id: string, discountType: "percent" | "fixed", discountValue: number) => {
    if (!user || user.role !== "admin") throw new Error("Administrator access required.");
    const target = orders.find(order => order.id === id);
    if (!target) throw new Error("Order not found.");
    const subtotalCents = Math.round((target.subtotal ?? cartTotalCents(target.items) / 100) * 100);
    const discountCents = calculateDiscountCents(subtotalCents, discountType, discountValue);
    const total = Math.max(0, subtotalCents - discountCents) / 100;
    const patch = {
      subtotal: subtotalCents / 100,
      discountType,
      discountValue: Math.max(0, discountValue),
      discountAmount: discountCents / 100,
      total,
    };
    if (db && isFirebaseConfigured) await updateDoc(doc(db, "orders", id), patch);
    persist("musafir-orders", orders.map(order => order.id === id ? { ...order, ...patch } : order), setOrders);
    persist("musafir-ledger", ledger.map(record => record.id === `${id}-sale` ? { ...record, amount: total } : record), setLedger);
  };
  const updatePayment = (id: string, status: PaymentStatus) => {
    const next = orders.map(order => order.id === id ? { ...order, payment: status } : order);
    persist("musafir-orders", next, setOrders);
    if (db && isFirebaseConfigured) void updateDoc(doc(db, "orders", id), { payment: status }).catch(error => console.error("Could not update order payment status.", error));
    const updatedLedger = ledger.map(record => record.detail.includes(orders.find(x => x.id === id)?.code ?? "not-found") ? { ...record, payment: status } : record);
    persist("musafir-ledger", updatedLedger, setLedger);
  };
  const addExpense = (detail: string, amount: number) => {
    const next = [{ id: `expense-${Date.now()}`, kind: "expense" as const, detail, amount: -Math.abs(amount), payment: "Completed" as const, cook: "Community" }, ...ledger];
    persist("musafir-ledger", next, setLedger);
    if (db && isFirebaseConfigured) void setDoc(doc(db, "ledger", next[0].id), next[0]).catch(error => console.error("Could not record the community expense.", error));
  };
  const sendMessage = (dishId: string, text: string) => {
    if (!user || !text.trim()) return;
    setMessages(current => {
      const next = [...current, { id: `msg-${Date.now()}`, dishId, from: user.role === "seller" ? user.alias || "Community cook" : user.role === "admin" ? "Musafir Team" : "Community member", role: user.role, text: text.trim() }];
      persist("musafir-messages", next, () => {});
      if (db && isFirebaseConfigured) void addDoc(collection(db, "messages"), { dishId, from: next[next.length - 1].from, role: user.role, senderUid: user.uid, text: text.trim(), createdAt: new Date().toISOString() }).catch(error => console.error("Could not send the dish message.", error));
      return next;
    });
  };

  const value: AppContextValue = {
    locale, setLocale, t, user, login, resetPassword, previewAdmin, setDemoAdminCredentials, logout, dishes, wishes, orders, ledger, cart, tab, setTab, siteSettings, updateSiteSettings, applyFeeToAllDishes, addProduct, deleteDish,
    addToCart, removeFromCart, setCartQuantity, placeOrder, createPhoneOrder, updateOrder, assignCookToOrder, notifyCookForOrder, notifyClientForOrder, toggleOrderLineDelivered, toggleOrderChecklistItem, adminAlerts, applyOrderDiscount, updateOrderStatus, updateDeliveryStatus, updateCookOrderStatus, sellerApplicants, requestSeller, markSellerContacted, approveSeller,
    addWish, acceptWish, addDish, updateDishAvailability, updateDishPricing, updatePayment, addExpense,
    messages, sendMessage, demo: !isFirebaseConfigured, notifications,
  };

  const fontStyle = <style id="musafir-font-settings" dangerouslySetInnerHTML={{ __html: banglaFontCss(siteSettings) }} />;
  if (!ready) return <>{fontStyle}<div className="app-loading" aria-label="Loading" /></>;
  if (configurationError) return <main className="access-wrap"><div className="access-card"><h1>Service unavailable</h1><p>Firebase is not configured. The local demo cannot accept real orders.</p><p>Firebase কনফিগার করা নেই। স্থানীয় ডেমোতে বাস্তব অর্ডার নেওয়া যায় না।</p></div></main>;
  return <Store.Provider value={value}>{fontStyle}{children}</Store.Provider>;
}

export function useApp() {
  const value = useContext(Store);
  if (!value) throw new Error("useApp must be used within AppProvider");
  return value;
}
