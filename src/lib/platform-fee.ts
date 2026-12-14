const toCents = (amount: number) => Math.round(amount * 100);

/** Platform charge added on top of a base price, rounded to the cent. */
export function platformFeeFor(basePrice: number, feePercent: number): number {
  return toCents(basePrice * feePercent / 100) / 100;
}

/** Fee contained in a fixed all-inclusive price (e.g. the €6 mystery box). */
export function includedPlatformFee(finalPrice: number, feePercent: number): number {
  return toCents(finalPrice - finalPrice / (1 + feePercent / 100)) / 100;
}

/** Splits an admin-chosen final price into base + fee, keeping the cook's base price. */
export function feeForFinalPrice(basePrice: number, finalPrice: number): number {
  const fee = toCents(finalPrice) - toCents(basePrice);
  if (fee < 0) throw new Error("The final price cannot be lower than the base price.");
  return fee / 100;
}
