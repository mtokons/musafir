import type { CartLine } from "../types";

const cents = (amount: number) => Math.round(amount * 100);

export function unitPriceCents(line: CartLine): number {
  return (line.variant ? cents(line.variant.price) : cents(line.dish.basePrice) + cents(line.dish.fee))
    + line.addons.reduce((sum, addon) => sum + cents(addon.price), 0);
}

export function cartTotalCents(cart: CartLine[]): number {
  return cart.reduce((sum, line) => sum + unitPriceCents(line) * line.quantity, 0);
}

export function cartFeeCents(cart: CartLine[]): number {
  return cart.reduce((sum, line) => sum + cents(line.dish.fee) * line.quantity, 0);
}

export function calculateDiscountCents(
  subtotalCents: number,
  discountType?: "percent" | "fixed",
  discountValue?: number,
): number {
  if (!discountType || !Number.isFinite(discountValue) || !discountValue || discountValue <= 0 || subtotalCents <= 0) {
    return 0;
  }
  const raw = discountType === "percent"
    ? Math.round(subtotalCents * Math.min(discountValue, 100) / 100)
    : cents(discountValue);
  return Math.min(Math.max(raw, 0), subtotalCents);
}
