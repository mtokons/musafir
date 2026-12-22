"use client";

import { useState, type FormEvent } from "react";
import { Minus, Plus, Save, Trash2, X } from "lucide-react";
import { useApp } from "../context";
import { calculateDiscountCents, cartTotalCents, unitPriceCents } from "../lib/pricing";
import { ADDITIONAL_ORDER_ITEMS } from "../lib/additional-items";
import type { CartLine, CommunityOrder, Dish, PaymentStatus } from "../types";

const euro = (value: number) => `€${value.toFixed(2)}`;

export function OrderEditModal({
  order,
  onClose,
  onSaved,
}: {
  order: CommunityOrder;
  onClose: () => void;
  onSaved: () => void;
}) {
  const { locale, dishes, user, updateOrder } = useApp();
  const bn = locale === "bn";

  const [buyerName, setBuyerName] = useState(order.buyerName);
  const [buyerPhone, setBuyerPhone] = useState(order.buyerPhone);
  const [buyerAddress, setBuyerAddress] = useState(order.buyerAddress ?? "");
  const [fulfilment, setFulfilment] = useState<CommunityOrder["fulfilment"]>(order.fulfilment);
  const [requestedFor, setRequestedFor] = useState(order.requestedFor ?? "");
  const [note, setNote] = useState(order.note);
  const [status, setStatus] = useState(order.status);
  const [payment, setPayment] = useState<PaymentStatus>(order.payment);
  const [items, setItems] = useState<CartLine[]>(order.items);
  const [discountType, setDiscountType] = useState<"percent" | "fixed">(order.discountType ?? "percent");
  const [discountValue, setDiscountValue] = useState(String(order.discountValue ?? 0));

  const [selectedDishId, setSelectedDishId] = useState(dishes[0]?.id ?? "");
  const [customName, setCustomName] = useState("");
  const [customPrice, setCustomPrice] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const subtotalCents = cartTotalCents(items);
  const discountNum = Number(discountValue) || 0;
  const discountCents = calculateDiscountCents(subtotalCents, discountType, discountNum);
  const totalCents = Math.max(0, subtotalCents - discountCents);

  function changeQty(index: number, delta: number) {
    setItems(current =>
      current.map((line, i) =>
        i === index ? { ...line, quantity: Math.max(1, Math.min(99, line.quantity + delta)) } : line,
      ),
    );
  }

  function addDishObject(dish: Dish) {
    setItems(current => {
      const idx = current.findIndex(line => line.dish.id === dish.id);
      if (idx >= 0) {
        return current.map((line, i) =>
          i === idx ? { ...line, quantity: Math.min(99, line.quantity + 1) } : line,
        );
      }
      return [
        ...current,
        { dish, addons: [], quantity: 1, ...(dish.variants?.[0] ? { variant: dish.variants[0] } : {}) },
      ];
    });
  }

  function addMenuDish() {
    const dish = dishes.find(d => d.id === selectedDishId);
    if (!dish) return;
    addDishObject(dish);
  }

  function addCustomItem() {
    const price = Number(customPrice);
    if (!customName.trim() || !Number.isFinite(price) || price <= 0) {
      setError(bn ? "কাস্টম আইটেমের নাম ও সঠিক দাম লিখুন।" : "Bitte Namen und Preis eingeben.");
      return;
    }
    setError("");
    const customDish: Dish = {
      id: `custom-${Date.now()}`,
      title: { bn: customName.trim(), de: customName.trim() },
      description: { bn: "কাস্টম আইটেম", de: "Individuelles Gericht" },
      history: { bn: "গ্রাহকের অনুরোধে যোগ করা হয়েছে।", de: "Auf Wunsch hinzugefügt." },
      taste: { bn: "বিশেষ নির্দেশনা অনুযায়ী।", de: "Nach Absprache." },
      category: "curry",
      spice: 2,
      image: "/images/dal-puri.jpg",
      basePrice: price,
      fee: 0,
      prep: { bn: "সমন্বয় অনুযায়ী", de: "Nach Absprache" },
      sellerId: user?.uid || "admin",
      alias: "Musafir Kitchen",
      addons: [],
      available: true,
    };
    setItems(current => [...current, { dish: customDish, addons: [], quantity: 1 }]);
    setCustomName("");
    setCustomPrice("");
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!items.length) {
      setError(bn ? "অর্ডারে অন্তত একটি আইটেম থাকতে হবে।" : "Mindestens ein Artikel erforderlich.");
      return;
    }
    setSaving(true);
    setError("");
    try {
      await updateOrder(order.id, {
        buyerName: buyerName.trim(),
        buyerPhone: buyerPhone.trim(),
        buyerAddress: buyerAddress.trim(),
        fulfilment,
        requestedFor: requestedFor || undefined,
        note: note.trim(),
        items,
        discountType,
        discountValue: discountNum,
        status,
        payment,
      });
      onSaved();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not update order.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop doc-modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="doc-modal">
        <div className="doc-toolbar">
          <h2 style={{ margin: 0, fontSize: "1.1rem" }}>
            {bn ? `অর্ডার এডিট করুন · ${order.code}` : `Bestellung bearbeiten · ${order.code}`}
          </h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form className="admin-form" onSubmit={save} style={{ marginTop: 14 }}>
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
            <label>{bn ? "গ্রাহকের নাম *" : "Kundenname *"}
              <input value={buyerName} onChange={e => setBuyerName(e.target.value)} required />
            </label>
            <label>{bn ? "ফোন নম্বর *" : "Telefonnummer *"}
              <input type="tel" value={buyerPhone} onChange={e => setBuyerPhone(e.target.value)} required />
            </label>
            <label>{bn ? "ঠিকানা / এলাকা" : "Adresse / Stadtteil"}
              <input value={buyerAddress} onChange={e => setBuyerAddress(e.target.value)} />
            </label>
            <label>{bn ? "গ্রহণ পদ্ধতি" : "Übergabeart"}
              <select value={fulfilment} onChange={e => setFulfilment(e.target.value as CommunityOrder["fulfilment"])}>
                <option value="delivery">{bn ? "ডেলিভারি" : "Lieferung"}</option>
                <option value="pickup">{bn ? "পিকআপ" : "Abholung"}</option>
              </select>
            </label>
            <label>{bn ? "পছন্দের সময়" : "Wunschtermin"}
              <input type="datetime-local" value={requestedFor} onChange={e => setRequestedFor(e.target.value)} />
            </label>
            <label>{bn ? "অর্ডার অবস্থা" : "Status"}
              <select value={status} onChange={e => setStatus(e.target.value)}>
                <option value="pending">{bn ? "অপেক্ষমাণ" : "Ausstehend"}</option>
                <option value="accepted">{bn ? "গ্রহণ করা হয়েছে" : "Angenommen"}</option>
                <option value="preparing">{bn ? "রান্না হচ্ছে" : "In Zubereitung"}</option>
                <option value="ready">{bn ? "প্রস্তুত" : "Bereit"}</option>
                <option value="completed">{bn ? "সম্পন্ন" : "Abgeschlossen"}</option>
                <option value="cancelled">{bn ? "বাতিল" : "Storniert"}</option>
              </select>
            </label>
            <label>{bn ? "পেমেন্ট অবস্থা" : "Zahlung"}
              <select value={payment} onChange={e => setPayment(e.target.value as PaymentStatus)}>
                <option value="Pending">Pending</option>
                <option value="Completed">Completed</option>
                <option value="Cancelled">Cancelled</option>
              </select>
            </label>
          </div>

          {/* Items List */}
          <div style={{ border: "1px solid #e7e5e4", borderRadius: 12, padding: 12, background: "#faf8f5" }}>
            <b style={{ display: "block", fontSize: "0.86rem", marginBottom: 6 }}>
              {bn ? "অর্ডারের খাবার ও পরিমাণ" : "Artikel & Mengen"}
            </b>
            {items.map((line, index) => (
              <div
                key={`${line.dish.id}-${index}`}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 10,
                  padding: "6px 0",
                  borderBottom: index < items.length - 1 ? "1px solid #e7e5e4" : "none",
                }}
              >
                <div style={{ flex: 1 }}>
                  <b>{line.dish.title[locale]}</b>
                  <small style={{ display: "block", color: "#57534e" }}>
                    {euro(unitPriceCents(line) / 100)} × {line.quantity}
                  </small>
                </div>
                <div className="quantity-controls">
                  <button type="button" onClick={() => changeQty(index, -1)} aria-label="Decrease">
                    <Minus size={13} />
                  </button>
                  <span>{line.quantity}</span>
                  <button type="button" onClick={() => changeQty(index, 1)} aria-label="Increase">
                    <Plus size={13} />
                  </button>
                </div>
                <strong>{euro(unitPriceCents(line) * line.quantity / 100)}</strong>
                <button
                  type="button"
                  className="icon-danger"
                  onClick={() => setItems(current => current.filter((_, i) => i !== index))}
                  aria-label="Remove item"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>

          {/* Add Dish / Custom Item */}
          <div style={{ display: "grid", gap: 8, gridTemplateColumns: "1fr auto", alignItems: "end" }}>
            <label>{bn ? "মেনু থেকে খাবার যোগ" : "Aus Speisekarte hinzufügen"}
              <select value={selectedDishId} onChange={e => setSelectedDishId(e.target.value)}>
                {dishes.map(dish => (
                  <option key={dish.id} value={dish.id}>
                    {dish.title[locale]} ({euro(dish.variants?.[0]?.price ?? (dish.basePrice + dish.fee))})
                  </option>
                ))}
              </select>
            </label>
            <button type="button" className="button admin-secondary" onClick={addMenuDish}>
              <Plus size={14} />{bn ? "যোগ" : "Dazu"}
            </button>
          </div>

          {/* Quick-Add Additional Category Items */}
          <div style={{ border: "1px solid #e7e5e4", borderRadius: 12, padding: 10, background: "#faf8f5" }}>
            <small style={{ display: "block", fontWeight: 600, color: "#14532d", marginBottom: 6 }}>
              {bn ? "অতিরিক্ত ক্যাটাগরি (ক্লিক করে যোগ করুন)" : "Zusätzliche Artikel (Klicken zum Hinzufügen)"}
            </small>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
              {ADDITIONAL_ORDER_ITEMS.map(item => (
                <button
                  key={item.id}
                  type="button"
                  className="button admin-secondary"
                  onClick={() => addDishObject(item)}
                  style={{ fontSize: "0.78rem", padding: "5px 10px" }}
                >
                  <Plus size={12} /> {item.title[locale]} · {euro(item.basePrice)}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: "grid", gap: 8, gridTemplateColumns: "1fr 110px auto", alignItems: "end" }}>
            <label>{bn ? "কাস্টম আইটেম" : "Eigenes Gericht"}
              <input value={customName} onChange={e => setCustomName(e.target.value)} placeholder={bn ? "আইটেমের নাম" : "Name"} />
            </label>
            <label>{bn ? "দাম (€)" : "Preis (€)"}
              <input type="number" min="0.01" step="0.01" value={customPrice} onChange={e => setCustomPrice(e.target.value)} placeholder="10.00" />
            </label>
            <button type="button" className="button admin-secondary" onClick={addCustomItem}>
              <Plus size={14} />{bn ? "কাস্টম" : "Neu"}
            </button>
          </div>

          {/* Note & Discount */}
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "1fr 130px 110px", alignItems: "end" }}>
            <label>{bn ? "ডেলিভারি / বিশেষ নোট" : "Notiz"}
              <input value={note} onChange={e => setNote(e.target.value)} />
            </label>
            <label>{bn ? "ডিসকাউন্ট ধরন" : "Rabattart"}
              <select value={discountType} onChange={e => setDiscountType(e.target.value as "percent" | "fixed")}>
                <option value="percent">%</option>
                <option value="fixed">€</option>
              </select>
            </label>
            <label>{bn ? "মান" : "Wert"}
              <input type="number" min="0" step="0.5" value={discountValue} onChange={e => setDiscountValue(e.target.value)} />
            </label>
          </div>

          {error && <p className="form-error" role="alert">{error}</p>}

          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, paddingTop: 6 }}>
            <div style={{ fontSize: "0.9rem" }}>
              <span>{bn ? "সাবটোটাল:" : "Zwischensumme:"} <b>{euro(subtotalCents / 100)}</b></span>
              {discountCents > 0 && (
                <span style={{ marginLeft: 10, color: "#166534" }}>
                  {bn ? "ডিসকাউন্ট:" : "Rabatt:"} <b>−{euro(discountCents / 100)}</b>
                </span>
              )}
              <span style={{ marginLeft: 10, fontSize: "1.05rem" }}>
                {bn ? "মোট:" : "Gesamt:"} <b>{euro(totalCents / 100)}</b>
              </span>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button type="button" className="button admin-secondary" onClick={onClose}>
                {bn ? "বাতিল" : "Abbrechen"}
              </button>
              <button type="submit" className="button button-dark" disabled={saving}>
                <Save size={15} />
                {saving ? "…" : (bn ? "পরিবর্তন সংরক্ষণ" : "Speichern")}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
