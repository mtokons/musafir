"use client";

import { useState, type FormEvent } from "react";
import { Minus, Plus, Save, Trash2, X } from "lucide-react";
import { useApp } from "../context";
import { calculateDiscountCents, unitPriceCents } from "../lib/pricing";
import { ADDITIONAL_ORDER_ITEMS } from "../lib/additional-items";
import { buildComplimentaryLines, complimentaryDiscountCents, isBhunaPackageDish, payableSubtotalCents } from "../lib/package-bundles";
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
  const [items, setItems] = useState<CartLine[]>(() =>
    order.items.map((line, i) => ({
      ...line,
      rowId: line.rowId || `row-${Date.now()}-${i}`,
      deliveryDate: line.deliveryDate || (order.requestedFor || order.date).slice(0, 10),
    })),
  );
  const [discountType, setDiscountType] = useState<"percent" | "fixed">(order.discountType ?? "percent");
  const [discountValue, setDiscountValue] = useState(String(order.discountValue ?? 0));

  const [selectedDishId, setSelectedDishId] = useState(dishes[0]?.id ?? "");
  const [newRowDate, setNewRowDate] = useState(() => (order.requestedFor || order.date).slice(0, 10));
  const [newRowQty, setNewRowQty] = useState(1);
  const [customName, setCustomName] = useState("");
  const [customPrice, setCustomPrice] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const subtotalCents = payableSubtotalCents(items);
  const packageDiscountCents = complimentaryDiscountCents(items);
  const discountNum = Number(discountValue) || 0;
  const discountCents = calculateDiscountCents(subtotalCents, discountType, discountNum);
  const totalCents = Math.max(0, subtotalCents - discountCents);

  // Always add as a SEPARATE row so the same product/additional item can appear on multiple dates
  function appendSeparateLine(dish: Dish, quantity = 1, dateOverride?: string) {
    const qty = isBhunaPackageDish(dish) ? Math.max(2, quantity) : Math.max(1, quantity);
    const rowId = `row-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    const mainLine: CartLine = {
      rowId,
      dish,
      addons: [],
      quantity: qty,
      deliveryDate: dateOverride || newRowDate || undefined,
      ...(dish.variants?.[0] ? { variant: dish.variants[0] } : {}),
    };
    const compLines = buildComplimentaryLines(mainLine);
    setItems(current => [...current, mainLine, ...compLines]);
  }

  function updateLine(index: number, updater: (line: CartLine) => CartLine) {
    setItems(current => current.map((line, i) => (i === index ? updater(line) : line)));
  }

  function changeQty(index: number, value: number) {
    const nextQty = Math.max(1, Math.min(99, value));
    updateLine(index, line => ({ ...line, quantity: nextQty }));
  }

  function swapLineProduct(index: number, dishId: string) {
    const found = [...dishes, ...ADDITIONAL_ORDER_ITEMS].find(d => d.id === dishId);
    if (!found) return;
    updateLine(index, line => ({
      ...line,
      dish: found,
      variant: found.variants?.[0],
      isComplimentary: false,
    }));
  }

  function renameLineProduct(index: number, newName: string) {
    updateLine(index, line => ({
      ...line,
      dish: {
        ...line.dish,
        title: {
          ...line.dish.title,
          [locale]: newName,
          ...(locale === "bn" ? { de: line.dish.title.de || newName } : { bn: line.dish.title.bn || newName }),
        },
      },
    }));
  }

  function changeLineUnitPrice(index: number, newPrice: number) {
    if (!Number.isFinite(newPrice) || newPrice < 0) return;
    updateLine(index, line => ({
      ...line,
      variant: line.variant ? { ...line.variant, price: newPrice } : undefined,
      dish: { ...line.dish, basePrice: newPrice, fee: line.variant ? line.dish.fee : 0 },
    }));
  }

  function addMenuDish() {
    const dish = dishes.find(d => d.id === selectedDishId);
    if (!dish) return;
    appendSeparateLine(dish, newRowQty, newRowDate);
    setNewRowQty(1);
  }

  function addCustomItem() {
    const price = Number(customPrice);
    if (!customName.trim() || !Number.isFinite(price) || price < 0) {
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
    appendSeparateLine(customDish, newRowQty, newRowDate);
    setCustomName("");
    setCustomPrice("");
    setNewRowQty(1);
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
      <div className="doc-modal" style={{ width: "min(1040px, 96vw)", color: "#1c1917" }}>
        <div className="doc-toolbar">
          <h2 style={{ margin: 0, fontSize: "1.12rem", color: "#14532d" }}>
            {bn ? `অর্ডার এডিট করুন · ${order.code}` : `Bestellung bearbeiten · ${order.code}`}
          </h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
            <X size={18} />
          </button>
        </div>

        <form className="admin-form" onSubmit={save} style={{ marginTop: 14, display: "grid", gap: 14 }}>
          {/* Customer Info */}
          <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}>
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

          {/* FULL EDITABLE ITEMS TABLE */}
          <div style={{ border: "1px solid #d6d3d1", borderRadius: 12, overflowX: "auto", background: "#fff" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.84rem", minWidth: 780 }}>
              <thead>
                <tr style={{ background: "#faf8f5", borderBottom: "1px solid #e7e5e4", textAlign: "left" }}>
                  <th style={{ padding: "10px 8px", width: 32 }}>#</th>
                  <th style={{ padding: "10px 8px" }}>{bn ? "পণ্যের নাম (দেখুন / বদলান)" : "Produktname (sehen / ändern)"}</th>
                  <th style={{ padding: "10px 8px", width: 150 }}>{bn ? "ডেলিভারির তারিখ" : "Lieferdatum"}</th>
                  <th style={{ padding: "10px 8px", width: 100 }}>{bn ? "একক দাম (€)" : "Preis (€)"}</th>
                  <th style={{ padding: "10px 8px", width: 130 }}>{bn ? "পরিমাণ (Qty)" : "Menge"}</th>
                  <th style={{ padding: "10px 8px", width: 95, textAlign: "right" }}>{bn ? "মোট" : "Gesamt"}</th>
                  <th style={{ padding: "10px 8px", width: 42 }}></th>
                </tr>
              </thead>
              <tbody>
                {items.map((line, index) => {
                  const unitPrice = unitPriceCents(line) / 100;
                  const lineTotal = unitPrice * line.quantity;
                  const isKnownSelect = [...dishes, ...ADDITIONAL_ORDER_ITEMS].some(d => d.id === line.dish.id);
                  return (
                    <tr
                      key={`${line.rowId ?? line.dish.id}-${index}`}
                      style={{
                        borderBottom: "1px solid #f5f5f4",
                        background: line.isComplimentary ? "#f0fdf4" : "#fff",
                      }}
                    >
                      <td style={{ padding: "8px", fontWeight: 600, color: "#78716c" }}>{index + 1}</td>
                      <td style={{ padding: "8px" }}>
                        <div style={{ display: "grid", gap: 4 }}>
                          <input
                            type="text"
                            value={line.dish.title[locale] || line.dish.title.bn || line.dish.title.de}
                            onChange={e => renameLineProduct(index, e.target.value)}
                            placeholder={bn ? "পণ্যের নাম লিখুন" : "Produktname"}
                            style={{ width: "100%", padding: "6px 8px", borderRadius: 6, border: "1px solid #d6d3d1", fontWeight: 600, fontSize: "0.84rem" }}
                          />
                          <div style={{ display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap" }}>
                            <select
                              value={isKnownSelect ? line.dish.id : ""}
                              onChange={e => e.target.value && swapLineProduct(index, e.target.value)}
                              style={{ padding: "3px 6px", fontSize: "0.75rem", borderRadius: 6, border: "1px solid #e7e5e4", color: "#57534e", maxWidth: 260 }}
                            >
                              <option value="">{bn ? "মেনু থেকে অন্য পণ্য বেছে নিন…" : "Produkt wechseln…"}</option>
                              <optgroup label={bn ? "মূল মেনু" : "Speisekarte"}>
                                {dishes.map(d => (
                                  <option key={d.id} value={d.id}>{d.title[locale]}</option>
                                ))}
                              </optgroup>
                              <optgroup label={bn ? "অতিরিক্ত ক্যাটাগরি" : "Zusätzlich"}>
                                {ADDITIONAL_ORDER_ITEMS.map(d => (
                                  <option key={d.id} value={d.id}>{d.title[locale]}</option>
                                ))}
                              </optgroup>
                            </select>
                            {line.isComplimentary && (
                              <span style={{ fontSize: "0.72rem", fontWeight: 700, color: "#166534", background: "#dcfce7", padding: "2px 6px", borderRadius: 999 }}>
                                {bn ? "ফ্রি প্যাকেজ (১০০% ছাড়)" : "Gratis-Paket"}
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: "8px" }}>
                        <input
                          type="date"
                          value={line.deliveryDate ?? ""}
                          onChange={e => updateLine(index, l => ({ ...l, deliveryDate: e.target.value }))}
                          style={{ width: "100%", padding: "6px 6px", borderRadius: 6, border: "1px solid #d6d3d1", fontSize: "0.8rem" }}
                        />
                      </td>
                      <td style={{ padding: "8px" }}>
                        <input
                          type="number"
                          min="0"
                          step="0.05"
                          value={unitPrice}
                          onChange={e => changeLineUnitPrice(index, Number(e.target.value))}
                          style={{ width: "100%", padding: "6px 6px", borderRadius: 6, border: "1px solid #d6d3d1", fontSize: "0.82rem" }}
                        />
                      </td>
                      <td style={{ padding: "8px" }}>
                        <div style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
                          <button type="button" onClick={() => changeQty(index, line.quantity - 1)} style={{ width: 26, height: 26, borderRadius: 6, border: "1px solid #d6d3d1", background: "#faf8f5", cursor: "pointer", display: "grid", placeItems: "center" }}>
                            <Minus size={12} />
                          </button>
                          <input
                            type="number"
                            min={1}
                            max={99}
                            value={line.quantity}
                            onChange={e => changeQty(index, Number(e.target.value) || 1)}
                            style={{ width: 46, textAlign: "center", padding: "4px", borderRadius: 6, border: "1px solid #d6d3d1", fontWeight: 700 }}
                          />
                          <button type="button" onClick={() => changeQty(index, line.quantity + 1)} style={{ width: 26, height: 26, borderRadius: 6, border: "1px solid #d6d3d1", background: "#faf8f5", cursor: "pointer", display: "grid", placeItems: "center" }}>
                            <Plus size={12} />
                          </button>
                        </div>
                      </td>
                      <td style={{ padding: "8px", textAlign: "right", fontWeight: 700, textDecoration: line.isComplimentary ? "line-through" : "none", color: line.isComplimentary ? "#166534" : "#1c1917" }}>
                        {euro(lineTotal)}
                      </td>
                      <td style={{ padding: "8px", textAlign: "center" }}>
                        <button
                          type="button"
                          className="icon-danger"
                          onClick={() => setItems(current => current.filter((_, i) => i !== index))}
                          aria-label="Remove item"
                        >
                          <Trash2 size={14} />
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* ADD NEW ROW BAR (always appends a separate row) */}
          <div style={{ border: "1px solid #e7e5e4", borderRadius: 12, padding: 12, background: "#faf8f5", display: "grid", gap: 10 }}>
            <small style={{ fontWeight: 700, color: "#14532d" }}>
              {bn ? "নতুন সারি যোগ করুন (একই পণ্য একাধিকবার নিলে আলাদা সারি হিসেবে যোগ হবে)" : "Neue Zeile hinzufügen (gleiche Produkte werden separat hinzugefügt)"}
            </small>
            <div style={{ display: "grid", gap: 8, gridTemplateColumns: "1fr 145px 80px auto", alignItems: "end" }}>
              <label>{bn ? "মেনু পণ্য" : "Menü-Produkt"}
                <select value={selectedDishId} onChange={e => setSelectedDishId(e.target.value)}>
                  {dishes.map(dish => (
                    <option key={dish.id} value={dish.id}>
                      {dish.title[locale]} ({euro(dish.variants?.[0]?.price ?? (dish.basePrice + dish.fee))})
                    </option>
                  ))}
                </select>
              </label>
              <label>{bn ? "তারিখ" : "Datum"}
                <input type="date" value={newRowDate} onChange={e => setNewRowDate(e.target.value)} />
              </label>
              <label>{bn ? "পরিমাণ" : "Menge"}
                <input type="number" min={1} max={99} value={newRowQty} onChange={e => setNewRowQty(Math.max(1, Number(e.target.value) || 1))} />
              </label>
              <button type="button" className="button button-dark" onClick={addMenuDish}>
                <Plus size={14} />{bn ? "সারি যোগ" : "Zeile"}
              </button>
            </div>

            {/* Additional Category Quick-Add (each click adds a SEPARATE line row) */}
            <div>
              <small style={{ display: "block", fontWeight: 600, color: "#57534e", marginBottom: 6 }}>
                {bn ? "অতিরিক্ত ক্যাটাগরি (প্রতিবার ক্লিকে আলাদা সারি যোগ হবে):" : "Zusätzliche Kategorie (jeder Klick fügt eine separate Zeile hinzu):"}
              </small>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                {ADDITIONAL_ORDER_ITEMS.map(item => (
                  <button
                    key={item.id}
                    type="button"
                    className="button admin-secondary"
                    onClick={() => appendSeparateLine(item, 1, newRowDate)}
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
                <input type="number" min="0" step="0.01" value={customPrice} onChange={e => setCustomPrice(e.target.value)} placeholder="10.00" />
              </label>
              <button type="button" className="button admin-secondary" onClick={addCustomItem}>
                <Plus size={14} />{bn ? "কাস্টম" : "Neu"}
              </button>
            </div>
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

          <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, paddingTop: 6, borderTop: "1px solid #e7e5e4" }}>
            <div style={{ fontSize: "0.9rem" }}>
              <span>{bn ? "সাবটোটাল:" : "Zwischensumme:"} <b>{euro(subtotalCents / 100)}</b></span>
              {packageDiscountCents > 0 && (
                <span style={{ marginLeft: 10, color: "#166534" }}>
                  {bn ? "প্যাকেজ ছাড়:" : "Paket-Rabatt:"} <b>−{euro(packageDiscountCents / 100)}</b>
                </span>
              )}
              {discountCents > 0 && (
                <span style={{ marginLeft: 10, color: "#166534" }}>
                  {bn ? "ডিসকাউন্ট:" : "Rabatt:"} <b>−{euro(discountCents / 100)}</b>
                </span>
              )}
              <span style={{ marginLeft: 10, fontSize: "1.08rem" }}>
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
