import type { CartLine, Dish } from "../types";

export interface PackageRule {
  id: string;
  labelBn: string;
  labelDe: string;
  minKg: number;
  perKg: {
    id: string;
    nameBn: string;
    nameDe: string;
    qtyPerKg: number;
    unitPrice: number;
    unitBn: string;
    unitDe: string;
  }[];
}

export const BHUNA_PACKAGE_BUNDLE: PackageRule["perKg"] = [
  { id: "pkg-ruti", nameBn: "রুটি (প্যাকেজের সাথে ফ্রি)", nameDe: "Ruti (im Paket inklusive)", qtyPerKg: 8, unitPrice: 0.5, unitBn: "পিস", unitDe: "Stk." },
  { id: "pkg-plate", nameBn: "ওয়ান-টাইম প্লেট (প্যাকেজের সাথে ফ্রি)", nameDe: "Einwegteller (im Paket inklusive)", qtyPerKg: 4, unitPrice: 0.25, unitBn: "পিস", unitDe: "Stk." },
  { id: "pkg-glass", nameBn: "ওয়ান-টাইম গ্লাস (প্যাকেজের সাথে ফ্রি)", nameDe: "Einwegbecher (im Paket inklusive)", qtyPerKg: 4, unitPrice: 0.25, unitBn: "পিস", unitDe: "Stk." },
  { id: "pkg-salad", nameBn: "সালাদ ৪ জনের প্যাক (প্যাকেজের সাথে ফ্রি)", nameDe: "Salat für 4 Personen (im Paket inklusive)", qtyPerKg: 1, unitPrice: 2.0, unitBn: "প্যাক", unitDe: "Pack" },
];

export const SECRET_COOKS = [
  { id: "cook-hh-01", alias: "Kitchen #HH-01", specialtyBn: "মুরগি ও গরু ভুনা", specialtyDe: "Murgi & Goru Bhuna" },
  { id: "cook-hh-02", alias: "Kitchen #HH-02", specialtyBn: "হাঁস ভুনা ও বিরিয়ানি", specialtyDe: "Hash Bhuna & Biryani" },
  { id: "cook-hh-03", alias: "Kitchen #HH-03", specialtyBn: "খিচুড়ি ও নাশতা", specialtyDe: "Khichuri & Snacks" },
  { id: "cook-hh-04", alias: "Kitchen #HH-04", specialtyBn: "মিষ্টি ও ঐতিহ্যবাহী রান্না", specialtyDe: "Süßspeisen & Tradition" },
];

/** Returns true for per-kg star Bhuna dishes that include the complimentary bundle. */
export function isBhunaPackageDish(dish: Pick<Dish, "id" | "title">): boolean {
  const text = `${dish.id} ${dish.title.bn} ${dish.title.de}`.toLowerCase();
  return /murgi|মুরগি|goru|গরু|hash|হাঁস|khashi|খাসি|kala.?bhuna|কালা ভুনা/.test(text)
    && /bhuna|ভুনা/.test(text);
}

/**
 * Generates complimentary CartLine items for any Bhuna package dish (per kg).
 * Each complimentary line carries its regular unit price for transparency,
 * and `isComplimentary: true` so totals apply a 100% package discount.
 */
export function buildComplimentaryLines(mainLine: CartLine): CartLine[] {
  if (mainLine.isComplimentary || !isBhunaPackageDish(mainLine.dish)) return [];
  const kg = Math.max(1, mainLine.quantity);
  return BHUNA_PACKAGE_BUNDLE.map(item => {
    const qty = kg * item.qtyPerKg;
    return {
      rowId: `${mainLine.rowId ?? mainLine.dish.id}-${item.id}`,
      dish: {
        id: `${item.id}-for-${mainLine.dish.id}`,
        title: { bn: item.nameBn, de: item.nameDe },
        description: { bn: "প্যাকেজ মূল্যের সাথে অন্তর্ভুক্ত (১০০% ডিসকাউন্ট)", de: "Im Paketpreis enthalten (100 % Rabatt)" },
        history: { bn: "কমপ্লিমেন্টারি প্যাকেজ আইটেম", de: "Inklusivleistung" },
        taste: { bn: "প্যাকেজের অংশ", de: "Teil des Pakets" },
        category: item.id === "pkg-ruti" ? "bread" : "snack",
        spice: 1,
        image: "/images/mystery-box.svg",
        basePrice: item.unitPrice,
        fee: 0,
        prep: mainLine.dish.prep,
        sellerId: mainLine.dish.sellerId,
        alias: mainLine.dish.alias,
        addons: [],
        available: true,
        unit: { bn: item.unitBn, de: item.unitDe },
      },
      addons: [],
      quantity: qty,
      deliveryDate: mainLine.deliveryDate,
      isComplimentary: true,
      parentDishId: mainLine.dish.id,
    };
  });
}

/** Returns total value (€) of complimentary lines (which equals the package discount). */
export function complimentaryDiscountCents(items: CartLine[]): number {
  return items
    .filter(line => line.isComplimentary)
    .reduce((sum, line) => sum + Math.round(line.dish.basePrice * 100) * line.quantity, 0);
}

/** Returns payable subtotal (€) excluding complimentary lines. */
export function payableSubtotalCents(items: CartLine[]): number {
  return items
    .filter(line => !line.isComplimentary)
    .reduce((sum, line) => {
      const unit = line.variant
        ? Math.round(line.variant.price * 100)
        : Math.round(line.dish.basePrice * 100) + Math.round(line.dish.fee * 100);
      const addonSum = line.addons.reduce((s, a) => s + Math.round(a.price * 100), 0);
      return sum + (unit + addonSum) * line.quantity;
    }, 0);
}

/** Builds a standardized per-order prep checklist covering main dishes, extras, and packing. */
export function defaultOrderChecklist(items: CartLine[]): { key: string; labelBn: string; labelDe: string }[] {
  const list: { key: string; labelBn: string; labelDe: string }[] = [];
  items.forEach((line, idx) => {
    list.push({
      key: `item-${idx}`,
      labelBn: `${line.quantity} × ${line.dish.title.bn}${line.deliveryDate ? ` (${line.deliveryDate})` : ""}`,
      labelDe: `${line.quantity} × ${line.dish.title.de}${line.deliveryDate ? ` (${line.deliveryDate})` : ""}`,
    });
  });
  list.push(
    { key: "chk-tissue", labelBn: "টিস্যু / ন্যাপকিন (পর্যাপ্ত পরিমাণ)", labelDe: "Servietten / Tücher" },
    { key: "chk-cutlery", labelBn: "ওয়ান-টাইম চামচ ও কাঁটা সেট", labelDe: "Einwegbesteck" },
    { key: "chk-boxes", labelBn: "ফুড প্যাকিং বক্স / রিটার্নেবল কনটেইনার", labelDe: "Essensboxen / Mehrwegbehälter" },
    { key: "chk-bag", labelBn: "ক্যারিয়ার ব্যাগ ও অর্ডার নোট লাগানো", labelDe: "Tragetasche & Lieferschein angeheftet" },
    { key: "chk-quality", labelBn: "কোয়ালিটি ও হালাল যাচাই সম্পন্ন", labelDe: "Qualitäts- & Halal-Prüfung abgeschlossen" },
  );
  return list;
}
