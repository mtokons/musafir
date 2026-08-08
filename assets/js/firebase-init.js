/* =========================================================
   Musafir — Firebase initialization (browser ESM, no build step)
   ========================================================= */
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAnalytics, isSupported } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-analytics.js";
import {
  getFirestore, collection, doc, getDoc, getDocs, addDoc, setDoc, updateDoc, deleteDoc,
  query, where,
} from "https://www.gstatic.com/firebasejs/10.14.1/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCzKS7SbD1pSPmjoX9QJdrpELna_0Vtf9Y",
  authDomain: "musafir-3bfe5.firebaseapp.com",
  projectId: "musafir-3bfe5",
  storageBucket: "musafir-3bfe5.firebasestorage.app",
  messagingSenderId: "1031707815921",
  appId: "1:1031707815921:web:7efabb5a27649993dfde50",
  measurementId: "G-G4EKMRWXES"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

// Analytics requires a browser environment with cookies/storage support
isSupported().then(supported => { if (supported) getAnalytics(app); });

window.musafirFirebaseApp = app;

/** SHA-256 hex digest, used to avoid storing admin passwords in plain text. */
async function sha256(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, "0")).join("");
}

const menuCol = collection(db, "menuItems");
const cooksCol = collection(db, "cooks");
const buyersCol = collection(db, "buyers");
const subBrandsCol = collection(db, "subBrands");
const customersCol = collection(db, "customers");
const ordersCol = collection(db, "orders");
const eventsCol = collection(db, "communityEvents");

window.MusafirDB = {
  // ---- Menu / product catalog ----
  async getMenu() {
    const snap = await getDocs(menuCol);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },
  async addMenuItem(item) {
    const ref = await addDoc(menuCol, item);
    return ref.id;
  },
  async updateMenuItem(id, patch) {
    await setDoc(doc(menuCol, id), patch, { merge: true });
  },
  async deleteMenuItem(id) {
    await deleteDoc(doc(menuCol, id));
  },

  // ---- Cook & buyer registration ----
  async registerCook(data) {
    if (data.subBrandKey) await setDoc(doc(subBrandsCol, data.subBrandKey), { cookName: data.name });
    const ref = await addDoc(cooksCol, { ...data, createdAt: Date.now() });
    return ref.id;
  },
  async registerBuyer(data) {
    const ref = await addDoc(buyersCol, { ...data, createdAt: Date.now() });
    return ref.id;
  },
  async getCooks() {
    const snap = await getDocs(cooksCol);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },
  async getBuyers() {
    const snap = await getDocs(buyersCol);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },

  /** True if no registered cook already uses this sub-brand name (case-insensitive). */
  async isSubBrandAvailable(subBrand) {
    const key = subBrand.trim().toLowerCase();
    if (!key) return false;
    const snap = await getDoc(doc(subBrandsCol, key));
    return !snap.exists();
  },

  // ---- Category discounts ----
  async getDiscounts() {
    const snap = await getDoc(doc(db, "settings", "discounts"));
    return snap.exists() ? snap.data() : {};
  },
  async setDiscounts(map) {
    await setDoc(doc(db, "settings", "discounts"), map);
  },

  // ---- Admin auth (credential stored hashed in Firestore, checked client-side) ----
  async verifyAdmin(username, password) {
    const snap = await getDoc(doc(db, "admins", username));
    if (!snap.exists()) return false;
    const hash = await sha256(password);
    return snap.data().passwordHash === hash;
  },
  async setAdminPassword(username, password) {
    const hash = await sha256(password);
    await setDoc(doc(db, "admins", username), { passwordHash: hash });
  },

  // ---- Customer accounts (order tracking + communication) ----
  async signUpCustomer({ name, phone, city, password }) {
    const key = phone.replace(/\s+/g, "");
    const existing = await getDoc(doc(customersCol, key));
    if (existing.exists()) throw new Error("PHONE_ALREADY_REGISTERED");
    const passwordHash = await sha256(password);
    await setDoc(doc(customersCol, key), { name, phone, city, passwordHash, createdAt: Date.now() });
    return { id: key, name, phone, city };
  },
  async loginCustomer(phone, password) {
    const key = phone.replace(/\s+/g, "");
    const snap = await getDoc(doc(customersCol, key));
    if (!snap.exists()) return null;
    const hash = await sha256(password);
    if (snap.data().passwordHash !== hash) return null;
    return { id: key, name: snap.data().name, phone: snap.data().phone, city: snap.data().city };
  },

  // ---- Orders (placed by customers, tracked + updated by admin) ----
  async createOrder(order) {
    const ref = await addDoc(ordersCol, { ...order, status: "received", messages: [], createdAt: Date.now() });
    return ref.id;
  },
  async getOrdersForCustomer(customerId) {
    const snap = await getDocs(query(ordersCol, where("customerId", "==", customerId)));
    return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.createdAt - a.createdAt);
  },
  async getAllOrders() {
    const snap = await getDocs(ordersCol);
    return snap.docs.map(d => ({ id: d.id, ...d.data() })).sort((a, b) => b.createdAt - a.createdAt);
  },
  async setOrderStatus(orderId, status) {
    await updateDoc(doc(ordersCol, orderId), { status });
  },
  async addOrderMessage(orderId, from, text) {
    const ref = doc(ordersCol, orderId);
    const snap = await getDoc(ref);
    const messages = snap.exists() ? (snap.data().messages || []) : [];
    messages.push({ from, text, at: Date.now() });
    await updateDoc(ref, { messages });
  },

  // ---- Community events + weekly featured dish ----
  async getEvents() {
    const snap = await getDocs(eventsCol);
    return snap.docs.map(d => ({ id: d.id, ...d.data() }));
  },
  async addEvent(data) { return (await addDoc(eventsCol, data)).id; },
  async updateEvent(id, patch) { await setDoc(doc(eventsCol, id), patch, { merge: true }); },
  async deleteEvent(id) { await deleteDoc(doc(eventsCol, id)); },
  async getWeeklyFeature() {
    const snap = await getDoc(doc(db, "settings", "weeklyFeature"));
    return snap.exists() ? snap.data() : null;
  },
  async setWeeklyFeature(data) { await setDoc(doc(db, "settings", "weeklyFeature"), data); },
};

// Pull live menu + discounts once Firestore is ready and hand them to data.js
Promise.all([window.MusafirDB.getMenu(), window.MusafirDB.getDiscounts()])
  .then(([items, discounts]) => { if (window.applyCloudMenu) window.applyCloudMenu(items, discounts); })
  .catch(err => console.error("Musafir cloud sync failed:", err));


