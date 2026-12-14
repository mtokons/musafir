import { cartFeeCents, cartTotalCents } from "./pricing";
import { dishAvailability } from "./dish-availability";
import type { CartLine, CookOrderStatus, Dish } from "../types";

export interface RequestedLine {
  dishId: string;
  quantity: number;
  addonIds: string[];
  variantId?: string;
}

export function validateOrderLines(input: unknown, menus: Map<string, Dish>): {
  lines: CartLine[];
  totalCents: number;
  feeCents: number;
  sellerIds: string[];
} {
  if (!Array.isArray(input) || input.length === 0 || input.length > 30) throw new Error("Select between 1 and 30 items.");
  const lines = input.map((value: unknown) => {
    if (!value || typeof value !== "object") throw new Error("Invalid order item.");
    const item = value as Partial<RequestedLine>;
    if (typeof item.dishId !== "string" || !item.dishId || item.dishId.includes("/")
      || typeof item.quantity !== "number" || !Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 99
      || !Array.isArray(item.addonIds) || item.addonIds.length > 20
      || (item.variantId !== undefined && (typeof item.variantId !== "string" || !item.variantId))
      || !item.addonIds.every(id => typeof id === "string")
      || new Set(item.addonIds).size !== item.addonIds.length) throw new Error("Invalid order item.");
    const dish = menus.get(item.dishId);
    if (!dish || !dish.available || dishAvailability(dish) !== "available" || !dish.sellerId || !Array.isArray(dish.addons)
      || !Number.isFinite(dish.basePrice) || dish.basePrice < 0
      || !Number.isFinite(dish.fee) || dish.fee < 0) throw new Error("A selected dish is no longer available.");
    if (item.quantity < (dish.minQuantity ?? 1)) throw new Error(`Minimum order quantity is ${dish.minQuantity}.`);
    const variants = dish.variants;
    if (variants !== undefined && (!Array.isArray(variants) || variants.length === 0)) throw new Error("Invalid dish options.");
    const variant = variants?.find(option => option.id === item.variantId);
    if ((variants && (!variant || !Number.isFinite(variant.price) || variant.price <= 0 || variant.price < dish.fee))
      || (!variants && item.variantId !== undefined)) throw new Error("A selected size is no longer available.");
    const addons = item.addonIds.map(id => {
      const addon = dish.addons.find(option => option.id === id);
      if (!addon || !Number.isFinite(addon.price) || addon.price < 0) throw new Error("A selected extra is no longer available.");
      return addon;
    });
    return variant ? { dish, quantity: item.quantity, addons, variant } : { dish, quantity: item.quantity, addons };
  });
  const totalCents = cartTotalCents(lines);
  const feeCents = cartFeeCents(lines);
  if (!Number.isSafeInteger(totalCents) || totalCents <= 0 || !Number.isSafeInteger(feeCents)) {
    throw new Error("Invalid order total.");
  }
  return { lines, totalCents, feeCents, sellerIds: [...new Set(lines.map(line => line.dish.sellerId))] };
}

export function cookStatus(order: { status: string; sellerStatuses?: Record<string, CookOrderStatus> }, sellerId: string): string {
  return order.sellerStatuses?.[sellerId] ?? order.status;
}

export function canApproveSeller(applicant: { sellerRequested?: boolean; sellerContacted?: boolean } | undefined): boolean {
  return applicant?.sellerRequested === true && applicant.sellerContacted === true;
}
