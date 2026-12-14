import assert from "node:assert/strict";
import test from "node:test";
import { cartFeeCents, cartTotalCents, unitPriceCents } from "../src/lib/pricing";
import type { CartLine, Dish } from "../src/types";

const dish: Dish = {
  id: "dish", title: { bn: "খাবার", de: "Gericht" },
  description: { bn: "", de: "" }, history: { bn: "", de: "" }, taste: { bn: "", de: "" },
  category: "curry", spice: 1, image: "", basePrice: 10.1, fee: 0.2,
  prep: { bn: "", de: "" }, sellerId: "seller", alias: "kitchen", addons: [], available: true,
};

test("custom selections use each dish's price, extras, and quantity in cents", () => {
  const first: CartLine = { dish, quantity: 3, addons: [{ id: "extra", name: { bn: "ভাত", de: "Reis" }, price: 0.3 }] };
  const second: CartLine = { dish: { ...dish, id: "other", basePrice: 4.25, fee: 0.5 }, quantity: 2, addons: [] };
  assert.equal(unitPriceCents(first), 1060);
  assert.equal(cartTotalCents([first, second]), 4130);
  assert.equal(cartFeeCents([first, second]), 160);
});

test("an empty custom selection has no cost or service fee", () => {
  assert.equal(cartTotalCents([]), 0);
  assert.equal(cartFeeCents([]), 0);
});
