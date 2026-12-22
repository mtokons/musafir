import type { CommunityOrder, Locale } from "../types";

export interface ShoppingItem {
  id: string;
  group: "ingredient" | "packing";
  nameBn: string;
  nameDe: string;
  quantity: number;
  unitBn: string;
  unitDe: string;
}

export interface DishNeed {
  key: string;
  nameBn: string;
  nameDe: string;
  quantity: number;
  unitBn: string;
  unitDe: string;
}

export interface ShoppingSummary {
  orderCount: number;
  totalPortions: number;
  dishes: DishNeed[];
  ingredients: ShoppingItem[];
  packing: ShoppingItem[];
}

function addItem(
  map: Map<string, ShoppingItem>,
  id: string,
  group: ShoppingItem["group"],
  nameBn: string,
  nameDe: string,
  quantity: number,
  unitBn: string,
  unitDe: string,
) {
  if (quantity <= 0) return;
  const existing = map.get(id);
  if (existing) {
    existing.quantity = +(existing.quantity + quantity).toFixed(2);
  } else {
    map.set(id, { id, group, nameBn, nameDe, quantity: +quantity.toFixed(2), unitBn, unitDe });
  }
}

/**
 * Builds a complete shopping & packing list from the supplied orders.
 * Uses practical community kitchen ratios (e.g. 1 kg Murgi ≈ 8 pcs ruti, salad,
 * 4 one-time plates, 4 one-time glasses, plus takeaway packing materials).
 */
export function buildShoppingList(orders: CommunityOrder[]): ShoppingSummary {
  const dishMap = new Map<string, DishNeed>();
  const ingMap = new Map<string, ShoppingItem>();
  const packMap = new Map<string, ShoppingItem>();
  let totalPortions = 0;

  for (const order of orders) {
    // 1 carrier bag per order
    addItem(packMap, "pack-bag", "packing", "ক্যারিয়ার / ডেলিভারি ব্যাগ", "Tragetasche / Lieferbeutel", 1, "টি", "Stk.");

    for (const line of order.items) {
      const qty = line.quantity;
      const titleBn = line.dish.title.bn || "";
      const titleDe = line.dish.title.de || "";
      const text = `${titleBn} ${titleDe} ${line.dish.id} ${line.dish.category}`.toLowerCase();
      const isKg = Boolean(
        line.dish.unit?.bn?.includes("কেজি") ||
        line.dish.unit?.de?.toLowerCase().includes("kg") ||
        text.includes("kg") ||
        text.includes("কেজি"),
      );

      // Track total dishes
      const dishKey = `${line.dish.id}:${line.variant?.id ?? "std"}`;
      const existingDish = dishMap.get(dishKey);
      if (existingDish) {
        existingDish.quantity += qty;
      } else {
        dishMap.set(dishKey, {
          key: dishKey,
          nameBn: `${titleBn}${line.variant ? ` (${line.variant.name.bn})` : ""}`,
          nameDe: `${titleDe}${line.variant ? ` (${line.variant.name.de})` : ""}`,
          quantity: qty,
          unitBn: isKg ? "কেজি" : "পিস/পোরশন",
          unitDe: isKg ? "kg" : "Port.",
        });
      }

      // Exact handling for "additional-*" items (do not inflate general packing counts)
      if (line.dish.id.startsWith("additional-")) {
        if (line.dish.id === "additional-ruti") {
          addItem(ingMap, "ing-ruti", "ingredient", "রুটি (Ruti)", "Ruti / Fladenbrot", qty, "টি", "Stk.");
        } else if (line.dish.id === "additional-salad") {
          addItem(ingMap, "ing-salad-50g", "ingredient", "সালাদ (~৫০ গ্রাম প্যাক)", "Salat (ca. 50 g)", qty, "প্যাক", "Port.");
          addItem(packMap, "pack-cup", "packing", "ছোট সালাদ/সস কাপ (ঢাকনাসহ)", "Kleine Salat-/Saucenbecher", qty, "টি", "Stk.");
        } else if (line.dish.id === "additional-glass-paper") {
          addItem(packMap, "pack-glass-paper", "packing", "ওয়ান-টাইম গ্লাস পেপার", "Einweg-Papierbecher", qty, "টি", "Stk.");
        } else if (line.dish.id === "additional-glass") {
          addItem(packMap, "pack-glass", "packing", "ওয়ান-টাইম গ্লাস", "Einwegbecher", qty, "টি", "Stk.");
        } else if (line.dish.id === "additional-returnable-container") {
          addItem(packMap, "pack-returnable", "packing", "রিটার্নেবল ফুড কনটেইনার (ফেরতযোগ্য)", "Mehrweg-Essensbehälter (Rückgabe)", qty, "টি", "Stk.");
        }
        continue;
      }

      // How many servings/people this line roughly covers
      const servings = isKg ? qty * 4 : qty;
      totalPortions += servings;

      // Packing & disposables per line
      addItem(packMap, "pack-box", "packing", "খাবার প্যাকিং বক্স / ফয়েল কনটেইনার", "Essensbox / Aluschale", isKg ? qty * 2 : qty, "টি", "Stk.");
      addItem(packMap, "pack-plate", "packing", "ওয়ান-টাইম প্লেট", "Einwegteller", servings, "টি", "Stk.");
      addItem(packMap, "pack-glass", "packing", "ওয়ান-টাইম গ্লাস", "Einwegbecher", servings, "টি", "Stk.");
      addItem(packMap, "pack-cutlery", "packing", "ওয়ান-টাইম চামচ / কাঁটা সেট", "Einwegbesteck-Set", servings, "সেট", "Sets");
      addItem(packMap, "pack-napkin", "packing", "টিস্যু / ন্যাপকিন", "Servietten", servings * 2, "টি", "Stk.");

      // Ingredients based on dish type / keywords
      const isChicken = /murgi|মুরগি|মুরগী|chicken|hähnchen|biryani|বিরিয়ানি/.test(text);
      const isBeef = /goru|গরু|beef|rind|kala bhuna|কালা ভুনা|tehari|তেহারি/.test(text);
      const isDuck = /hash|হাঁস|duck|ente/.test(text);
      const isRiceDish = /biryani|বিরিয়ানি|tehari|তেহারি|khichuri|খিচুড়ি|rice|ভাত/.test(text);
      const isBread = /ruti|রুটি|paratha|পরোটা|puri|পুরি|bread/.test(text);
      const isSnack = /samosa|সামোসা|singara|সিঙ্গারা|patties|প্যাটিস|sandwich|স্যান্ডউইচ|snack/.test(text);
      const isSweet = /kheer|পায়েস|kalo jam|কালোজাম|sweet|মিষ্টি/.test(text);

      if (isChicken && !isRiceDish) {
        // User's exact rule: 1 kg murgi = 1 kg chicken + 8 pcs ruti + salad
        addItem(ingMap, "ing-chicken", "ingredient", "মুরগির মাংস (Murgi)", "Hähnchenfleisch", isKg ? qty : qty * 0.25, "কেজি", "kg");
        addItem(ingMap, "ing-ruti", "ingredient", "রুটি (Ruti)", "Ruti / Fladenbrot", isKg ? qty * 8 : qty * 2, "টি", "Stk.");
        addItem(ingMap, "ing-salad", "ingredient", "সালাদ (শসা, টমেটো, পেঁয়াজ, লেবু)", "Salat (Gurke, Tomate, Zwiebel, Zitrone)", isKg ? qty : qty * 0.25, "প্যাক/সেট", "Set");
        addItem(ingMap, "ing-spice", "ingredient", "পেঁয়াজ, আদা-রসুন, তেল ও মশলা", "Zwiebeln, Ingwer-Knoblauch, Öl & Gewürze", isKg ? qty : qty * 0.25, "সেট", "Set");
        addItem(packMap, "pack-cup", "packing", "ছোট সালাদ/সস কাপ (ঢাকনাসহ)", "Kleine Salat-/Saucenbecher", servings, "টি", "Stk.");
      } else if (isBeef && !isRiceDish) {
        addItem(ingMap, "ing-beef", "ingredient", "গরুর মাংস (Beef)", "Rindfleisch", isKg ? qty : qty * 0.25, "কেজি", "kg");
        addItem(ingMap, "ing-ruti", "ingredient", "রুটি / পরোটা (সাথে)", "Ruti / Paratha (Beilage)", isKg ? qty * 8 : qty * 2, "টি", "Stk.");
        addItem(ingMap, "ing-salad", "ingredient", "সালাদ (শসা, টমেটো, পেঁয়াজ, লেবু)", "Salat (Gurke, Tomate, Zwiebel, Zitrone)", isKg ? qty : qty * 0.25, "প্যাক/সেট", "Set");
        addItem(ingMap, "ing-spice", "ingredient", "পেঁয়াজ, আদা-রসুন, তেল ও মশলা", "Zwiebeln, Ingwer-Knoblauch, Öl & Gewürze", isKg ? qty : qty * 0.25, "সেট", "Set");
        addItem(packMap, "pack-cup", "packing", "ছোট সালাদ/সস কাপ (ঢাকনাসহ)", "Kleine Salat-/Saucenbecher", servings, "টি", "Stk.");
      } else if (isDuck) {
        addItem(ingMap, "ing-duck", "ingredient", "হাঁসের মাংস (Duck)", "Entenfleisch", isKg ? qty : qty * 0.3, "কেজি", "kg");
        addItem(ingMap, "ing-spice", "ingredient", "পেঁয়াজ, আদা-রসুন, তেল ও মশলা", "Zwiebeln, Ingwer-Knoblauch, Öl & Gewürze", isKg ? qty : qty * 0.25, "সেট", "Set");
      } else if (isRiceDish) {
        addItem(ingMap, "ing-rice", "ingredient", "বাসমতি / চিনিগুঁড়া চাল", "Basmati- / Chinigura-Reis", isKg ? qty * 0.5 : qty * 0.18, "কেজি", "kg");
        if (isChicken) addItem(ingMap, "ing-chicken", "ingredient", "মুরগির মাংস (Murgi)", "Hähnchenfleisch", isKg ? qty * 0.5 : qty * 0.2, "কেজি", "kg");
        if (isBeef) addItem(ingMap, "ing-beef", "ingredient", "গরুর মাংস (Beef)", "Rindfleisch", isKg ? qty * 0.5 : qty * 0.2, "কেজি", "kg");
        if (/khichuri|খিচুড়ি/.test(text)) addItem(ingMap, "ing-dal", "ingredient", "মসুর / মুগ ডাল", "Linsen (Dal)", isKg ? qty * 0.25 : qty * 0.08, "কেজি", "kg");
        addItem(ingMap, "ing-salad", "ingredient", "সালাদ (শসা, টমেটো, পেঁয়াজ, লেবু)", "Salat (Gurke, Tomate, Zwiebel, Zitrone)", isKg ? qty : qty * 0.25, "প্যাক/সেট", "Set");
        addItem(packMap, "pack-cup", "packing", "ছোট সালাদ/রাইতা কাপ", "Kleine Salat-/Raitabecher", servings, "টি", "Stk.");
      } else if (isBread) {
        addItem(ingMap, "ing-flour", "ingredient", "আটা / ময়দা", "Mehl (Atta/Weizen)", qty * 0.12, "কেজি", "kg");
        addItem(ingMap, "ing-dal", "ingredient", "মসুর / মুগ ডাল", "Linsen (Dal)", qty * 0.05, "কেজি", "kg");
      } else if (isSnack) {
        addItem(ingMap, "ing-snack-mix", "ingredient", "নাশতার উপকরণ (ময়দা, আলু, সবজি ও তেল)", "Snack-Zutaten (Mehl, Kartoffeln, Öl)", qty * 0.2, "কেজি", "kg");
        addItem(packMap, "pack-cup", "packing", "ছোট চাটনি/সস কাপ", "Kleine Saucenbecher", qty, "টি", "Stk.");
      } else if (isSweet) {
        addItem(ingMap, "ing-sweet-mix", "ingredient", "দুধ, চিনি ও এলাচ/জাফরান", "Milch, Zucker, Kardamom/Safran", qty * 0.25, "প্যাক/সেট", "Set");
      } else {
        addItem(ingMap, "ing-custom", "ingredient", `কাস্টম উপকরণ: ${titleBn}`, `Individuelle Zutaten: ${titleDe}`, qty, isKg ? "কেজি" : "পোরশন", isKg ? "kg" : "Port.");
      }

      // Add-ons
      for (const addon of line.addons) {
        const aText = `${addon.id} ${addon.name.bn} ${addon.name.de}`.toLowerCase();
        if (/salad|সালাদ/.test(aText)) {
          addItem(ingMap, "ing-salad", "ingredient", "সালাদ (শসা, টমেটো, পেঁয়াজ, লেবু)", "Salat (Gurke, Tomate, Zwiebel, Zitrone)", qty * 0.25, "প্যাক/সেট", "Set");
          addItem(packMap, "pack-cup", "packing", "ছোট সালাদ/সস কাপ (ঢাকনাসহ)", "Kleine Salat-/Saucenbecher", qty, "টি", "Stk.");
        } else if (/rice|ভাত/.test(aText)) {
          addItem(ingMap, "ing-rice", "ingredient", "বাসমতি / চিনিগুঁড়া চাল", "Basmati- / Chinigura-Reis", qty * 0.15, "কেজি", "kg");
        } else if (/egg|ডিম/.test(aText)) {
          addItem(ingMap, "ing-egg", "ingredient", "ডিম (Egg)", "Eier", qty, "টি", "Stk.");
        } else if (/raita|রাইতা|chutney|চাটনি|pickle|আচার/.test(aText)) {
          addItem(packMap, "pack-cup", "packing", "ছোট চাটনি/রাইতা কাপ", "Kleine Saucenbecher", qty, "টি", "Stk.");
        }
      }
    }
  }

  return {
    orderCount: orders.length,
    totalPortions: Math.ceil(totalPortions),
    dishes: [...dishMap.values()],
    ingredients: [...ingMap.values()],
    packing: [...packMap.values()],
  };
}

export function formatShoppingText(summary: ShoppingSummary, locale: Locale): string {
  const bn = locale === "bn";
  const lines: string[] = [
    bn ? `=== মুসাফির ক্যাফে — বাজারের তালিকা (${summary.orderCount}টি অর্ডার) ===` : `=== Musafir Cafe — Einkaufsliste (${summary.orderCount} Bestellungen) ===`,
    "",
    bn ? "▸ মোট খাবার (Dishes):" : "▸ Gerichte:",
    ...summary.dishes.map(d => `  • ${bn ? d.nameBn : d.nameDe}: ${d.quantity} ${bn ? d.unitBn : d.unitDe}`),
    "",
    bn ? "▸ প্রয়োজনীয় উপকরণ (Ingredients):" : "▸ Zutaten:",
    ...summary.ingredients.map(i => `  [ ] ${bn ? i.nameBn : i.nameDe} — ${i.quantity} ${bn ? i.unitBn : i.unitDe}`),
    "",
    bn ? "▸ ওয়ান-টাইম ও প্যাকিং সামগ্রী (Packing Materials):" : "▸ Verpackung & Einwegmaterial:",
    ...summary.packing.map(p => `  [ ] ${bn ? p.nameBn : p.nameDe} — ${p.quantity} ${bn ? p.unitBn : p.unitDe}`),
  ];
  return lines.join("\n");
}
