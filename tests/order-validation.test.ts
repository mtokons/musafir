import assert from "node:assert/strict";
import test from "node:test";
import { canApproveSeller, cookStatus, validateOrderLines } from "../src/lib/order-validation";
import { dishAvailability } from "../src/lib/dish-availability";
import type { Dish } from "../src/types";
import { makeMysteryBox } from "../src/data";

const dish: Dish = {
  id: "curry", title: { bn: "কারি", de: "Curry" }, description: { bn: "", de: "" },
  history: { bn: "", de: "" }, taste: { bn: "", de: "" }, category: "curry",
  spice: 1, image: "", basePrice: 10, fee: 1, prep: { bn: "", de: "" },
  sellerId: "cook-a", alias: "kitchen", available: true,
  addons: [{ id: "rice", name: { bn: "ভাত", de: "Reis" }, price: 2 }],
};

test("order pricing uses current menu data rather than client-provided prices", () => {
  const second = { ...dish, id: "biryani", sellerId: "cook-b", basePrice: 8, addons: [] };
  const result = validateOrderLines([
    { dishId: "curry", quantity: 2, addonIds: ["rice"], price: 0.01 },
    { dishId: "biryani", quantity: 1, addonIds: [], price: 0 },
  ], new Map([[dish.id, dish], [second.id, second]]));
  assert.equal(result.totalCents, 3500);
  assert.equal(result.feeCents, 300);
  assert.deepEqual(result.sellerIds, ["cook-a", "cook-b"]);
  assert.equal(result.lines[0].addons[0].price, 2);
});

test("same-name dishes retain their distinct recipe traditions and prices in order snapshots", () => {
  const dhaka = { ...dish, tradition: { bn: "ঢাকাই", de: "Dhaka-Art" } };
  const sylhet = { ...dish, id: "sylhet", sellerId: "cook-b", basePrice: 12, tradition: { bn: "সিলেটি", de: "Sylhet-Art" } };
  const result = validateOrderLines([
    { dishId: dhaka.id, quantity: 1, addonIds: [] },
    { dishId: sylhet.id, quantity: 1, addonIds: [] },
  ], new Map([[dhaka.id, dhaka], [sylhet.id, sylhet]]));
  assert.equal(result.totalCents, 2400);
  assert.deepEqual(result.lines.map(line => line.dish.tradition?.de), ["Dhaka-Art", "Sylhet-Art"]);
  assert.deepEqual(result.lines.map(line => line.dish.id), ["curry", "sylhet"]);
});

test("orders reject unavailable dishes, unknown or duplicate extras, and invalid quantities", () => {
  const menus = new Map([[dish.id, dish]]);
  assert.throws(() => validateOrderLines([{ dishId: "missing", quantity: 1, addonIds: [] }], menus));
  assert.throws(() => validateOrderLines([{ dishId: "curry", quantity: 1, addonIds: ["unknown"] }], menus));
  assert.throws(() => validateOrderLines([{ dishId: "curry", quantity: 1, addonIds: ["rice", "rice"] }], menus));
  assert.throws(() => validateOrderLines([{ dishId: "curry", quantity: 0, addonIds: [] }], menus));
  assert.throws(() => validateOrderLines([{ dishId: "curry", quantity: 1, addonIds: [] }], new Map([[dish.id, { ...dish, available: false }]])));
});

test("dish statuses preserve old listings and prevent ordering coming-soon or out-of-stock items", () => {
  assert.equal(dishAvailability(dish), "available");
  assert.equal(dishAvailability({ ...dish, available: false }), "out_of_stock");
  for (const availability of ["coming_soon", "out_of_stock"] as const) {
    const updated = { ...dish, availability };
    assert.equal(dishAvailability(updated), availability);
    assert.throws(() => validateOrderLines([{ dishId: dish.id, quantity: 1, addonIds: [] }], new Map([[dish.id, updated]])));
  }
});

test("mystery box sizes use trusted prices and remain distinct in the order", () => {
  const box = { ...makeMysteryBox("cook-a", "kitchen", 1), id: "box" };
  const menus = new Map([[box.id, box]]);
  const result = validateOrderLines([
    { dishId: box.id, quantity: 1, addonIds: [], variantId: "small", price: 0 },
    { dishId: box.id, quantity: 2, addonIds: [], variantId: "medium", price: 0 },
    { dishId: box.id, quantity: 1, addonIds: [], variantId: "large", price: 0 },
  ], menus);
  assert.equal(result.totalCents, 3200);
  assert.equal(result.feeCents, 400);
  assert.deepEqual(result.lines.map(line => line.variant?.price), [6, 8, 10]);
  assert.throws(() => validateOrderLines([{ dishId: box.id, quantity: 1, addonIds: [] }], menus));
  assert.throws(() => validateOrderLines([{ dishId: box.id, quantity: 1, addonIds: [], variantId: "forged" }], menus));
  assert.throws(() => validateOrderLines([{ dishId: dish.id, quantity: 1, addonIds: [], variantId: "small" }], new Map([[dish.id, dish]])));
});

test("cook statuses are independent and older orders use their original status", () => {
  const order = { status: "pending", sellerStatuses: { "cook-a": "ready" as const, "cook-b": "preparing" as const } };
  assert.equal(cookStatus(order, "cook-a"), "ready");
  assert.equal(cookStatus(order, "cook-b"), "preparing");
  assert.equal(cookStatus({ status: "accepted" }, "cook-a"), "accepted");
});

test("an application must be both requested and contacted before approval", () => {
  assert.equal(canApproveSeller(undefined), false);
  assert.equal(canApproveSeller({ sellerRequested: true }), false);
  assert.equal(canApproveSeller({ sellerContacted: true }), false);
  assert.equal(canApproveSeller({ sellerRequested: true, sellerContacted: true }), true);
});
