import assert from "node:assert/strict";
import test from "node:test";
import { feeForFinalPrice, includedPlatformFee, platformFeeFor } from "../src/lib/platform-fee";
import { validateOrderLines } from "../src/lib/order-validation";
import { orderPriceCheck, productSales } from "../src/lib/sales-report";
import { banglaFontCss, normalizeSiteSettings } from "../src/lib/site-settings";
import type { CommunityOrder, Dish } from "../src/types";

const dish = (overrides: Partial<Dish> = {}): Dish => ({
  id: "menu-goru-bhuna", title: { bn: "গরু ভুনা", de: "Rind" }, description: { bn: "", de: "" }, history: { bn: "", de: "" },
  taste: { bn: "", de: "" }, category: "curry", spice: 2, image: "", basePrice: 20, fee: 2, prep: { bn: "", de: "" },
  sellerId: "admin", alias: "Musafir Kitchen", addons: [], available: true, ...overrides,
});

const orderFor = (items: Dish[], status = "pending", payment: CommunityOrder["payment"] = "Pending"): CommunityOrder => {
  const priced = validateOrderLines(items.map(item => ({ dishId: item.id, quantity: item.minQuantity ?? 1, addonIds: [] })), new Map(items.map(item => [item.id, item])));
  return { id: `o-${status}-${payment}`, code: "MCH-1", buyerId: "b", buyerName: "b", buyerPhone: "1", items: priced.lines, total: priced.totalCents / 100,
    feeTotal: priced.feeCents / 100, fulfilment: "pickup", note: "", status, payment, date: "2026-01-01T00:00:00Z" };
};

test("platform fee is a percentage of the base price, rounded to the cent", () => {
  assert.equal(platformFeeFor(9.99, 10), 1);
  assert.equal(platformFeeFor(12.5, 10), 1.25);
  assert.equal(includedPlatformFee(6, 10), 0.55);
  assert.equal(feeForFinalPrice(9.99, 11), 1.01);
  assert.throws(() => feeForFinalPrice(10, 9.5), /lower than the base price/);
});

test("per-kg specials enforce their minimum quantity", () => {
  const special = dish({ minQuantity: 2, unit: { bn: "কেজি", de: "kg" } });
  const menus = new Map([[special.id, special]]);
  assert.throws(() => validateOrderLines([{ dishId: special.id, quantity: 1, addonIds: [] }], menus), /Minimum order quantity is 2/);
  assert.equal(validateOrderLines([{ dishId: special.id, quantity: 2, addonIds: [] }], menus).totalCents, 4400);
});

test("pending orders are flagged when the recorded total differs from current prices", () => {
  const current = dish();
  const order = orderFor([current]);
  assert.deepEqual(orderPriceCheck(order, [current]), { ok: true, expected: 22 });
  const tampered = { ...order, total: 1, items: order.items.map(line => ({ ...line, dish: { ...line.dish, basePrice: 0.5, fee: 0.5 } })) };
  assert.equal(orderPriceCheck(tampered, [current]).ok, false);
  assert.equal(orderPriceCheck({ ...order, total: 5 }, [current]).ok, false);
  assert.equal(orderPriceCheck({ ...tampered, status: "accepted" }, [current]).ok, true);
});

test("product sales exclude cancelled orders and track paid revenue", () => {
  const item = dish();
  const rows = productSales([orderFor([item], "pending", "Completed"), orderFor([item], "accepted"), orderFor([item], "cancelled")], "de");
  assert.deepEqual(rows, [{ id: item.id, name: "Rind", quantity: 2, orders: 2, gross: 44, fee: 4, paidGross: 22 }]);
});

test("site settings fall back to safe defaults and clamp sizes", () => {
  const settings = normalizeSiteSettings({ banglaFont: "not-a-font", banglaScale: 999, pageScale: 10, feePercent: 10 });
  assert.equal(settings.banglaFont, "hind-siliguri");
  assert.equal(settings.banglaScale, 150);
  assert.equal(settings.pageScale, 85);
  assert.match(banglaFontCss(settings), /size-adjust:150%;unicode-range:U\+0980-09FF/);
});
