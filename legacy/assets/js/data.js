/* =========================================================
   Musafir — Demo menu data
   Photos: real, unedited dish photography (Unsplash CDN).
   In production the platform enforces live/unedited uploads.
   All prices are in EUR (€). Location scope: Germany-wide,
   filterable down to a specific city (e.g. Hamburg).
   ========================================================= */

/* Germany-wide default, then major cities — buyer picks one to filter local sellers */
const CITIES = [
  { id: "all", bn: "সব শহর (জার্মানি জুড়ে)", en: "All Germany" },
  { id: "hamburg", bn: "হামবুর্গ", en: "Hamburg" },
  { id: "berlin", bn: "বার্লিন", en: "Berlin" },
  { id: "frankfurt", bn: "ফ্রাঙ্কফুর্ট", en: "Frankfurt" },
  { id: "munich", bn: "মিউনিখ", en: "Munich" },
  { id: "cologne", bn: "কোলন", en: "Cologne" },
];

/* Orders above this subtotal (€) require an upfront deposit before cooking starts */
const DEPOSIT_THRESHOLD = 40;
const DEPOSIT_PERCENT = 0.3; // 30% due now, rest on delivery/pickup
const DELIVERY_FEE = 2.5;

const MENU = [
  {
    id: "D001", cat: "curry", city: "hamburg", cookBrand: "দাওয়াত", leadTime: "3",
    bn: { title: "ঐতিহ্যবাহী গরুর মাংসের কালা ভুনা", desc: "ধীর আঁচে রান্না করা খাঁটি চট্টগ্রামের কালা ভুনা।" },
    en: { title: "Traditional Slow-Cooked Beef Kala Bhuna", desc: "Authentic Chattogram-style slow-cooked dark beef curry." },
    price: 8.5, portion: { bn: "১ পরিবেশন", en: "1 portion" },
    img: "https://images.unsplash.com/photo-1669467657155-c54641ba5934?w=600&q=70&auto=format"
  },
  {
    id: "D002", cat: "curry", city: "hamburg", cookBrand: "দাওয়াত", leadTime: "2",
    bn: { title: "ঘরোয়া মুরগির ঝোল", desc: "হলুদ-জিরায় রাঁধা ঘরোয়া দেশি মুরগি।" },
    en: { title: "Homestyle Chicken Curry", desc: "Country chicken simmered in turmeric and cumin." },
    price: 6.0, portion: { bn: "১ পরিবেশন", en: "1 portion" },
    img: "https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?w=600&q=70&auto=format"
  },
  {
    id: "D003", cat: "special", city: "berlin", cookBrand: "মায়ের হাতের রান্না", leadTime: "4",
    bn: { title: "কাচ্চি বিরিয়ানি", desc: "খাসির মাংস ও সুগন্ধি চালের ঐতিহ্যবাহী কাচ্চি।" },
    en: { title: "Mutton Kacchi Biryani", desc: "Traditional dum-cooked mutton and fragrant rice." },
    price: 10.5, portion: { bn: "১ প্লেট", en: "1 plate" },
    img: "https://images.unsplash.com/photo-1633383718081-22ac93e3db65?w=600&q=70&auto=format"
  },
  {
    id: "D004", cat: "bread", city: "hamburg", cookBrand: "সকালের নাস্তা", leadTime: "1",
    bn: { title: "হাতে গড়া রুটি", desc: "টাটকা আটার নরম হাতে গড়া রুটি।" },
    en: { title: "Hand-Shaped Ruti", desc: "Soft, hand-rolled whole-wheat flatbread." },
    price: 0.6, portion: { bn: "প্রতি পিস", en: "each" },
    img: "https://images.unsplash.com/photo-1594921618776-8051a66a1a1b?w=600&q=70&auto=format"
  },
  {
    id: "D005", cat: "bread", city: "frankfurt", cookBrand: "পরাঠা হাউজ", leadTime: "1",
    bn: { title: "ঘি পরোটা", desc: "খাঁটি ঘিয়ে ভাজা লেয়ার পরোটা।" },
    en: { title: "Ghee Paratha", desc: "Flaky layered paratha fried in pure ghee." },
    price: 0.9, portion: { bn: "প্রতি পিস", en: "each" },
    img: "https://images.unsplash.com/photo-1667926122606-3af4e72338bd?w=600&q=70&auto=format"
  },
  {
    id: "D006", cat: "snack", city: "munich", cookBrand: "ঢাকার স্বাদ", leadTime: "2",
    bn: { title: "ঘরোয়া বেগুনি ও পেঁয়াজু", desc: "মচমচে সন্ধ্যার নাশতা, তাজা তেলে ভাজা।" },
    en: { title: "Beguni & Peyaju Platter", desc: "Crispy evening fritters fried in fresh oil." },
    price: 3.5, portion: { bn: "৬ পিস", en: "6 pieces" },
    img: "https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=600&q=70&auto=format"
  },
  {
    id: "D007", cat: "snack", city: "hamburg", cookBrand: "ঢাকার স্বাদ", leadTime: "2",
    bn: { title: "চিকেন সমুচা", desc: "মসলাদার মুরগির পুর দেওয়া খাস্তা সমুচা।" },
    en: { title: "Chicken Samosa", desc: "Crisp pastry stuffed with spiced chicken." },
    price: 0.8, portion: { bn: "প্রতি পিস", en: "each" },
    img: "https://images.unsplash.com/photo-1601050690597-df0568f70950?w=600&q=70&auto=format"
  },
  {
    id: "D008", cat: "special", city: "cologne", cookBrand: "নদীর মাছ", leadTime: "5",
    bn: { title: "ইলিশ ভাপা", desc: "সরিষায় ভাপে রান্না পদ্মার ইলিশ।" },
    en: { title: "Steamed Hilsa (Ilish Bhapa)", desc: "Padma hilsa steamed in mustard paste." },
    price: 12.0, portion: { bn: "১ পিস", en: "1 piece" },
    img: "https://images.unsplash.com/photo-1559737558-2f5a35f4523b?w=600&q=70&auto=format"
  },
  {
    id: "D009", cat: "curry", city: "berlin", cookBrand: "সবজি গ্রাম", leadTime: "2",
    bn: { title: "সবজি ঘণ্ট", desc: "মৌসুমি টাটকা সবজির ঘরোয়া ঘণ্ট।" },
    en: { title: "Mixed Vegetable Ghonto", desc: "Homestyle medley of seasonal vegetables." },
    price: 3.2, portion: { bn: "১ পরিবেশন", en: "1 portion" },
    img: "https://images.unsplash.com/photo-1678252277022-7f9e802a4338?w=600&q=70&auto=format"
  },
];

/* =========================================================
   Cloud sync bridge (assets/js/firebase-init.js loads Firestore data
   and calls window.applyCloudMenu once it's fetched). Until that
   happens, the arrays above act as instant-render seed/fallback data.
   ========================================================= */
const CATEGORY_DISCOUNTS = {};

/** Replaces the in-memory MENU/discounts with the latest Firestore data and notifies pages. */
window.applyCloudMenu = function (items, discounts) {
  if (items && items.length) {
    MENU.length = 0;
    MENU.push(...items);
  }
  Object.keys(CATEGORY_DISCOUNTS).forEach(k => delete CATEGORY_DISCOUNTS[k]);
  Object.assign(CATEGORY_DISCOUNTS, discounts || {});
  document.dispatchEvent(new CustomEvent("musafir-cloud-ready"));
};

/** Returns the buyer-facing price after any active category discount. */
function getEffectivePrice(item) {
  const pct = CATEGORY_DISCOUNTS[item.cat] || 0;
  return pct ? +(item.price * (1 - pct / 100)).toFixed(2) : item.price;
}

/** Adds (no id) or updates (with id) a menu item in Firestore and the local cache. */
async function saveMenuItem(item, isNew) {
  if (isNew) {
    const id = await window.MusafirDB.addMenuItem(item);
    MENU.push({ id, ...item });
    return id;
  }
  await window.MusafirDB.updateMenuItem(item.id, item);
  const idx = MENU.findIndex(m => m.id === item.id);
  if (idx > -1) MENU[idx] = { ...MENU[idx], ...item };
}

async function deleteMenuItem(id) {
  await window.MusafirDB.deleteMenuItem(id);
  const idx = MENU.findIndex(m => m.id === id);
  if (idx > -1) MENU.splice(idx, 1);
  return true;
}

async function setCategoryDiscount(cat, percent) {
  if (percent > 0) CATEGORY_DISCOUNTS[cat] = percent;
  else delete CATEGORY_DISCOUNTS[cat];
  await window.MusafirDB.setDiscounts(CATEGORY_DISCOUNTS);
}

/* Admin demo records — identities intentionally masked as codes */
const ORDERS = [
  { id: "MU-8821", cook: "CK-207", buyer: "BY-1490", item: "Beef Kala Bhuna", status: "received", rating: null },
  { id: "MU-8822", cook: "CK-118", buyer: "BY-1502", item: "Mutton Kacchi", status: "preparing", rating: null },
  { id: "MU-8823", cook: "CK-207", buyer: "BY-1477", item: "Chicken Curry + Ruti", status: "ready", rating: null },
  { id: "MU-8819", cook: "CK-331", buyer: "BY-1461", item: "Ilish Bhapa", status: "completed", rating: 5 },
  { id: "MU-8818", cook: "CK-118", buyer: "BY-1455", item: "Samosa x6", status: "completed", rating: 4 },
  { id: "MU-8820", cook: "CK-209", buyer: "BY-1488", item: "Ghee Paratha x4", status: "completed", rating: 5 },
];
