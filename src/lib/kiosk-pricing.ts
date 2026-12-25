/**
 * Pure integer-cent pricing engine for Musafir Kiosk (integrated into Musafir Cafe).
 * Never use floating-point arithmetic for monetary totals.
 */

export function calculateLineTotalCents(
  sellingPriceCents: number,
  pricingStepQty: number,
  quantity: number,
): number {
  if (!Number.isInteger(sellingPriceCents) || sellingPriceCents < 0) {
    throw new Error("sellingPriceCents must be a non-negative integer.");
  }
  if (!Number.isInteger(pricingStepQty) || pricingStepQty <= 0) {
    throw new Error("pricingStepQty must be a positive integer.");
  }
  if (!Number.isInteger(quantity) || quantity <= 0) {
    throw new Error("quantity must be a positive integer.");
  }
  return Math.round((quantity * sellingPriceCents) / pricingStepQty);
}

export function calculateTaxCents(lineTotalCents: number, taxRateBps: number): number {
  if (taxRateBps <= 0) return 0;
  return Math.round((lineTotalCents * taxRateBps) / 10000);
}

export function formatEuroFromCents(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(cents);
  return `${sign}€${(abs / 100).toFixed(2)}`;
}

export function canUseCredit(params: {
  memberStatus: "PENDING" | "ACTIVE" | "SUSPENDED";
  creditEnabled: boolean;
  creditLimitCents: number;
  outstandingCents: number;
  orderTotalCents: number;
}): { allowed: boolean; reason?: string } {
  if (params.memberStatus !== "ACTIVE") {
    return { allowed: false, reason: "Member is not active." };
  }
  if (!params.creditEnabled) {
    return { allowed: false, reason: "Credit facility is disabled for this member." };
  }
  if (params.outstandingCents + params.orderTotalCents > params.creditLimitCents) {
    return { allowed: false, reason: "Insufficient available credit limit." };
  }
  return { allowed: true };
}
