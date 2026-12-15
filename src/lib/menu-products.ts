import type { Dish, Localized } from "../types";
import { riceItems, snackItems, specialItems, sweetItems, type MenuBookItem } from "./menu-book";

export const menuProductId = (itemId: string) => `menu-${itemId}`;

const groups: { items: MenuBookItem[]; category: Dish["category"]; special?: boolean }[] = [
  { items: specialItems, category: "curry", special: true },
  { items: riceItems, category: "biryani" },
  { items: snackItems, category: "snack" },
  { items: sweetItems, category: "sweet" },
];

const freeSides: Localized = { bn: " · সাথে রুটি ও সালাদ ফ্রি (মিনিমাম ২ কেজি)", de: " · Ruti & Salat gratis (ab 2 kg)" };

/**
 * Catalogue products for every menu-book dish. They start unpriced and "coming soon",
 * so the admin must set a real price and switch them to available before they can be ordered.
 */
export function menuBookProducts(sellerId: string): Dish[] {
  return groups.flatMap(({ items, category, special }) => items.map(item => ({
    id: menuProductId(item.id),
    code: item.code,
    title: item.name,
    description: special
      ? { bn: item.description.bn + freeSides.bn, de: item.description.de + freeSides.de }
      : item.description,
    history: { bn: "মুসাফির ক্যাফের ঘরোয়া রান্না।", de: "Hausgemacht vom Musafir Café." },
    taste: { bn: "ঘরোয়া স্বাদ; ঝাল জানাতে অর্ডারের নোট লিখুন।", de: "Hausgemacht; Schärfewunsch bitte in der Bestellnotiz angeben." },
    ingredients: item.ingredients,
    category,
    spice: special ? 2 as const : 1 as const,
    image: item.image,
    basePrice: 0,
    fee: 0,
    prep: { bn: "অর্ডারের পর সময় জানানো হবে", de: "Termin nach Absprache" },
    sellerId,
    alias: "Musafir Kitchen",
    addons: [],
    available: false,
    availability: "coming_soon" as const,
    ...(special ? { minQuantity: 2, unit: { bn: "কেজি", de: "kg" } } : {}),
  })));
}

/** Final price of a menu-book product, or null when it is not on sale yet. */
export function menuItemPrice(dishes: Dish[], itemId: string): { price: number; unit?: Localized } | null {
  const dish = dishes.find(item => item.id === menuProductId(itemId));
  if (!dish || !dish.available || dish.availability === "coming_soon" || dish.availability === "out_of_stock") return null;
  const price = Math.round((dish.basePrice + dish.fee) * 100) / 100;
  return price > 0 ? { price, unit: dish.unit } : null;
}
