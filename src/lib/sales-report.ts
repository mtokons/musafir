import { cartTotalCents, unitPriceCents } from "./pricing";
import type { CommunityOrder, Dish, Locale } from "../types";

export interface ProductSalesRow {
  id: string;
  name: string;
  quantity: number;
  orders: number;
  gross: number;
  fee: number;
  paidGross: number;
}

const countsAsSale = (order: CommunityOrder) => order.status !== "cancelled" && order.payment !== "Cancelled";

/** Per-product quantities and revenue across all non-cancelled orders. */
export function productSales(orders: CommunityOrder[], locale: Locale): ProductSalesRow[] {
  const rows = new Map<string, ProductSalesRow & { orderIds: Set<string> }>();
  for (const order of orders.filter(countsAsSale)) {
    for (const line of order.items) {
      const row = rows.get(line.dish.id) ?? { id: line.dish.id, name: line.dish.title[locale], quantity: 0, orders: 0, gross: 0, fee: 0, paidGross: 0, orderIds: new Set<string>() };
      const grossCents = unitPriceCents(line) * line.quantity;
      row.quantity += line.quantity;
      row.gross += grossCents / 100;
      row.fee += Math.round(line.dish.fee * 100) * line.quantity / 100;
      if (order.payment === "Completed") row.paidGross += grossCents / 100;
      row.orderIds.add(order.id);
      row.orders = row.orderIds.size;
      rows.set(line.dish.id, row);
    }
  }
  return [...rows.values()]
    .map(({ orderIds: _orderIds, ...row }) => row)
    .sort((a, b) => b.gross - a.gross);
}

/**
 * Orders are written by the browser on static hosting, so pending orders are re-priced against the
 * current catalogue. A mismatch means prices changed since ordering or the order was tampered with.
 */
export function orderPriceCheck(order: CommunityOrder, dishes: Dish[]): { ok: boolean; expected: number | null } {
  if (order.status !== "pending") return { ok: true, expected: order.total };
  const recordedCents = Math.round(order.total * 100);
  if (cartTotalCents(order.items) !== recordedCents) return { ok: false, expected: null };
  let expectedCents = 0;
  for (const line of order.items) {
    const dish = dishes.find(item => item.id === line.dish.id);
    if (!dish) return { ok: false, expected: null };
    const variant = line.variant ? dish.variants?.find(option => option.id === line.variant?.id) : undefined;
    if (line.variant && !variant) return { ok: false, expected: null };
    const addons = line.addons.map(addon => dish.addons.find(option => option.id === addon.id));
    if (addons.some(addon => !addon)) return { ok: false, expected: null };
    expectedCents += unitPriceCents({ dish, quantity: line.quantity, addons: addons as Dish["addons"], ...(variant ? { variant } : {}) }) * line.quantity;
  }
  return { ok: expectedCents === recordedCents, expected: expectedCents / 100 };
}
