import assert from "node:assert/strict";
import test from "node:test";
import { deliveryStatusLabel, deliveryStatuses, formatRequestedFor, validateRequestedFor } from "../src/lib/order-fulfilment";

const now = new Date("2026-01-01T00:00:00Z");

test("requested times are optional and use Hamburg local time", () => {
  assert.equal(validateRequestedFor(undefined, now), undefined);
  assert.equal(validateRequestedFor("", now), undefined);
  assert.equal(validateRequestedFor("2026-07-15T18:30", now), "2026-07-15T18:30");
  assert.equal(validateRequestedFor("2026-01-02T18:30", now), "2026-01-02T18:30");
  assert.equal(formatRequestedFor("2026-07-15T18:30"), "2026-07-15 · 18:30 (Europe/Berlin)");
});

test("requested times reject invalid values, impossible dates and past times", () => {
  for (const value of [null, 123, "2026-01-02", "2026-02-30T12:00", "2026-13-01T12:00", "2025-12-31T23:59", "2026-01-01T01:00"]) {
    assert.throws(() => validateRequestedFor(value, now));
  }
  assert.equal(validateRequestedFor("2026-01-01T01:01", now), "2026-01-01T01:01");
});

test("Hamburg daylight-saving gaps and repeated times require another choice", () => {
  assert.throws(() => validateRequestedFor("2026-03-29T02:30", now));
  assert.throws(() => validateRequestedFor("2026-10-25T02:30", now));
  assert.equal(validateRequestedFor("2026-03-29T03:00", now), "2026-03-29T03:00");
  assert.equal(validateRequestedFor("2026-10-25T03:00", now), "2026-10-25T03:00");
});

test("manual delivery states have labels in both supported languages", () => {
  for (const status of deliveryStatuses) {
    assert.ok(deliveryStatusLabel(status, "bn"));
    assert.ok(deliveryStatusLabel(status, "de"));
  }
});
