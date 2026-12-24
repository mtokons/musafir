"use client";

import { useState, type FormEvent } from "react";
import { Minus, PhoneCall, Plus, Trash2 } from "lucide-react";
import { useApp } from "../context";
import { calculateDiscountCents, unitPriceCents } from "../lib/pricing";
import { ADDITIONAL_ORDER_ITEMS } from "../lib/additional-items";
import { buildComplimentaryLines, complimentaryDiscountCents, isBhunaPackageDish, payableSubtotalCents } from "../lib/package-bundles";
import type { CartLine, CommunityOrder, Dish } from "../types";

const euro = (value: number) => `€${value.toFixed(2)}`;

export function PhoneOrderPanel({ onCreated }: { onCreated: (order: CommunityOrder) => void }) {
  const { locale, dishes, user, createPhoneOrder } = useApp();
  const bn = locale === "bn";
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [buyerAddress, setBuyerAddress] = useState("");
  const [fulfilment, setFulfilment] = useState<CommunityOrder["fulfilment"]>("delivery");
  const [requestedFor, setRequestedFor] = useState("");
  const [note, setNote] = useState("");
  const [selectedDishId, setSelectedDishId] = useState(dishes[0]?.id ?? "");
  const [selectedQty, setSelectedQty] = useState(1);
  const [selectedRowDate, setSelectedRowDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [customName, setCustomName] = useState("");
  const [customPrice, setCustomPrice] = useState("");
  const [customQty, setCustomQty] = useState(1);
  const [items, setItems] = useState<CartLine[]>([]);
  const [discountType, setDiscountType] = useState<"percent" | "fixed">("percent");
  const [discountValue, setDiscountValue] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const subtotalCents = payableSubtotalCents(items);
  const packageDiscountCents = complimentaryDiscountCents(items);
  const discountNum = Number(discountValue) || 0;
  const discountCents = calculateDiscountCents(subtotalCents, discountType, discountNum);
  const totalCents = Math.max(0, subtotalCents - discountCents);

  function addDishObject(dish: Dish, quantity = 1, rowDate?: string) {
    const minQty = isBhunaPackageDish(dish) ? Math.max(2, quantity) : quantity;
    const rowId = `row-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const mainLine: CartLine = {
      rowId,
      dish,
      addons: [],
      quantity: minQty,
      deliveryDate: rowDate || selectedRowDate || undefined,
      ...(dish.variants?.[0] ? { variant: dish.variants[0] } : {}),
    };
    const compLines = buildComplimentaryLines(mainLine);
    setItems(current => [...current, mainLine, ...compLines]);
  }

  function addExistingDish() {
    const dish = dishes.find(d => d.id === selectedDishId);
    if (!dish) return;
    addDishObject(dish, selectedQty, selectedRowDate);
    setSelectedQty(1);
  }

  function addCustomItem() {
    const price = Number(customPrice);
    if (!customName.trim() || !Number.isFinite(price) || price <= 0) {
      setError(bn ? "কাস্টম আইটেমের নাম ও সঠিক দাম লিখুন।" : "Bitte Namen und gültigen Preis für das Wunschgericht eingeben.");
      return;
    }
    setError("");
    const customDish: Dish = {
      id: `custom-${Date.now()}`,
      title: { bn: customName.trim(), de: customName.trim() },
      description: { bn: "কাস্টম ফোন অর্ডার আইটেম", de: "Individuelle Telefonbestellung" },
      history: { bn: "গ্রাহকের বিশেষ অনুরোধে তৈরি।", de: "Auf Kundenwunsch zubereitet." },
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
    setItems(current => [...current, { dish: customDish, addons: [], quantity: customQty }]);
    setCustomName("");
    setCustomPrice("");
    setCustomQty(1);
  }

  function updateQty(index: number, delta: number) {
    setItems(current => current.map((line, i) => i === index ? { ...line, quantity: Math.max(1, Math.min(99, line.quantity + delta)) } : line));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!items.length) {
      setError(bn ? "অন্তত একটি খাবার যোগ করুন।" : "Bitte mindestens ein Gericht hinzufügen.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const order = await createPhoneOrder({
        buyerName,
        buyerPhone,
        buyerAddress,
        fulfilment,
        requestedFor: requestedFor || undefined,
        note,
        items,
        discountType: discountNum > 0 ? discountType : undefined,
        discountValue: discountNum > 0 ? discountNum : undefined,
      });
      setBuyerName("");
      setBuyerPhone("");
      setBuyerAddress("");
      setRequestedFor("");
      setNote("");
      setItems([]);
      setDiscountValue("");
      onCreated(order);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save phone order.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="data-card admin-tool">
      <div className="board-head">
        <h2 style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <PhoneCall size={18} />
          {bn ? "ফোনে সহজ অর্ডার গ্রহণ (কাস্টম মেনু ও ডিসকাউন্ট)" : "Telefonbestellung erfassen (Individuell & Rabatt)"}
        </h2>
        <span>{bn ? "ফোন অর্ডার" : "Telefon"}</span>
      </div>
      <p>
        {bn
          ? "ফোনে পাওয়া অর্ডার সরাসরি এখান থেকে লিখুন—মেনুর খাবার বা যেকোনো কাস্টম আইটেম, পরিমাণ, ডেলিভারি নোট ও ডিসকাউন্ট যোগ করে সাথে সাথে ডেলিভারি নোট ও প্রি-বিল ইনভয়েস তৈরি করুন।"
          : "Telefonische Bestellungen direkt hier aufnehmen – inkl. individueller Gerichte, Mengen, Liefernotiz und Rabatt."}
      </p>
      <form className="admin-form" onSubmit={submit} style={{ marginTop: 14 }}>
        <div style={{ display: "grid", gap: 10, gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))" }}>
          <label>{bn ? "গ্রাহকের নাম *" : "Kundenname *"}
            <input value={buyerName} onChange={e => setBuyerName(e.target.value)} placeholder={bn ? "যেমন: রাশেদ ভাই" : "z. B. Rashed"} required />
          </label>
          <label>{bn ? "ফোন নম্বর *" : "Telefonnummer *"}
            <input type="tel" value={buyerPhone} onChange={e => setBuyerPhone(e.target.value)} placeholder="+49 176 ..." required />
          </label>
          <label>{bn ? "ঠিকানা / এলাকা" : "Adresse / Stadtteil"}
            <input value={buyerAddress} onChange={e => setBuyerAddress(e.target.value)} placeholder={bn ? "যেমন: Altona, রাস্তা ও বাসা নং" : "Straße, Hausnr., Stadtteil"} />
          </label>
          <label>{bn ? "গ্রহণ পদ্ধতি" : "Übergabeart"}
            <select value={fulfilment} onChange={e => setFulfilment(e.target.value as CommunityOrder["fulfilment"])}>
              <option value="delivery">{bn ? "কমিউনিটি ডেলিভারি" : "Lieferung"}</option>
              <option value="pickup">{bn ? "নিজে সংগ্রহ (পিকআপ)" : "Abholung"}</option>
            </select>
          </label>
          <label>{bn ? "পছন্দের সময় (ঐচ্ছিক)" : "Wunschtermin (optional)"}
            <input type="datetime-local" value={requestedFor} onChange={e => setRequestedFor(e.target.value)} />
          </label>
        </div>

        {/* Add from existing menu (multi-date row supported) */}
        <div style={{ display: "grid", gap: 8, gridTemplateColumns: "1fr 140px 80px auto", alignItems: "end", marginTop: 8 }}>
          <label>{bn ? "মেনু থেকে খাবার যোগ করুন (ভুনায় ফ্রি প্যাকেজ অটো)" : "Aus Speisekarte (Bhuna inkl. Gratis-Paket)"}
            <select value={selectedDishId} onChange={e => setSelectedDishId(e.target.value)}>
              {dishes.map(dish => (
                <option key={dish.id} value={dish.id}>
                  {dish.title[locale]} ({euro(dish.variants?.[0]?.price ?? (dish.basePrice + dish.fee))})
                </option>
              ))}
            </select>
          </label>
          <label>{bn ? "ডেলিভারির তারিখ" : "Lieferdatum"}
            <input type="date" value={selectedRowDate} onChange={e => setSelectedRowDate(e.target.value)} />
          </label>
          <label>{bn ? "পরিমাণ" : "Menge"}
            <input type="number" min={1} max={99} value={selectedQty} onChange={e => setSelectedQty(Math.max(1, Number(e.target.value) || 1))} />
          </label>
          <button type="button" className="button button-dark" onClick={addExistingDish}>
            <Plus size={15} />{bn ? "যোগ" : "Dazu"}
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
                onClick={() => addDishObject(item, 1)}
                style={{ fontSize: "0.78rem", padding: "5px 10px" }}
              >
                <Plus size={12} /> {item.title[locale]} · {euro(item.basePrice)}
              </button>
            ))}
          </div>
        </div>

        {/* Add custom menu item */}
        <div style={{ display: "grid", gap: 8, gridTemplateColumns: "1fr 100px 80px auto", alignItems: "end" }}>
          <label>{bn ? "কাস্টম আইটেমের নাম (মেনুর বাইরে)" : "Individuelles Gericht"}
            <input value={customName} onChange={e => setCustomName(e.target.value)} placeholder={bn ? "যেমন: স্পেশাল ইলিশ খিচুড়ি (১ কেজি)" : "z. B. Spezial-Box"} />
          </label>
          <label>{bn ? "দাম (€)" : "Preis (€)"}
            <input type="number" min="0.01" step="0.01" value={customPrice} onChange={e => setCustomPrice(e.target.value)} placeholder="12.00" />
          </label>
          <label>{bn ? "পরিমাণ" : "Menge"}
            <input type="number" min={1} max={99} value={customQty} onChange={e => setCustomQty(Math.max(1, Number(e.target.value) || 1))} />
          </label>
          <button type="button" className="button admin-secondary" onClick={addCustomItem}>
            <Plus size={15} />{bn ? "কাস্টম যোগ" : "Eigene"}
          </button>
        </div>

        {/* Selected items list */}
        {items.length > 0 && (
          <div style={{ border: "1px solid #e7e5e4", borderRadius: 12, padding: 12, background: "#faf8f5" }}>
            {items.map((line, index) => (
              <div key={`${line.rowId ?? line.dish.id}-${index}`} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "6px 0", borderBottom: index < items.length - 1 ? "1px solid #e7e5e4" : "none", opacity: line.isComplimentary ? 0.85 : 1 }}>
                <div style={{ flex: 1 }}>
                  <b>
                    {line.dish.title[locale]}
                    {line.deliveryDate && <small style={{ marginLeft: 6, color: "#14532d", fontWeight: 600 }}>[{line.deliveryDate}]</small>}
                    {line.isComplimentary && <small style={{ marginLeft: 6, color: "#166534", fontWeight: 700 }}>{bn ? "· ফ্রি প্যাকেজ" : "· Gratis-Paket"}</small>}
                  </b>
                  <small style={{ display: "block", color: "#57534e" }}>
                    {euro(unitPriceCents(line) / 100)} × {line.quantity}
                    {line.isComplimentary ? (bn ? " (১০০% প্যাকেজ ডিসকাউন্ট)" : " (100 % Paket-Rabatt)") : ""}
                  </small>
                </div>
                <div className="quantity-controls">
                  <button type="button" onClick={() => updateQty(index, -1)} aria-label="Decrease quantity"><Minus size={13} /></button>
                  <span>{line.quantity}</span>
                  <button type="button" onClick={() => updateQty(index, 1)} aria-label="Increase quantity"><Plus size={13} /></button>
                </div>
                <strong style={{ textDecoration: line.isComplimentary ? "line-through" : "none", color: line.isComplimentary ? "#166534" : undefined }}>
                  {euro(unitPriceCents(line) * line.quantity / 100)}
                </strong>
                <button type="button" className="icon-danger" onClick={() => setItems(current => current.filter((_, i) => i !== index))} aria-label="Remove item">
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Discount & Delivery Note */}
        <div style={{ display: "grid", gap: 10, gridTemplateColumns: "1fr 140px 140px", alignItems: "end" }}>
          <label>{bn ? "ডেলিভারি নোট / বিশেষ নির্দেশনা" : "Liefernotiz / Hinweise"}
            <input value={note} onChange={e => setNote(e.target.value)} placeholder={bn ? "যেমন: ঝাল কম, কলিংবেল বাজাবেন না" : "z. B. mild, bitte klingeln"} />
          </label>
          <label>{bn ? "ডিসকাউন্টের ধরন" : "Rabattart"}
            <select value={discountType} onChange={e => setDiscountType(e.target.value as "percent" | "fixed")}>
              <option value="percent">{bn ? "শতাংশ (%)" : "Prozent (%)"}</option>
              <option value="fixed">{bn ? "নির্দিষ্ট (€)" : "Betrag (€)"}</option>
            </select>
          </label>
          <label>{bn ? "ডিসকাউন্ট" : "Rabatt"}
            <input type="number" min="0" step="0.5" value={discountValue} onChange={e => setDiscountValue(e.target.value)} placeholder="0" />
          </label>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 12, paddingTop: 6 }}>
          <div style={{ fontSize: "0.9rem" }}>
            <span>{bn ? "সাবটোটাল" : "Zwischensumme"}: <b>{euro(subtotalCents / 100)}</b></span>
            {packageDiscountCents > 0 && <span style={{ marginLeft: 12, color: "#166534" }}>{bn ? "প্যাকেজ ছাড়" : "Paket-Rabatt"}: <b>−{euro(packageDiscountCents / 100)}</b></span>}
            {discountCents > 0 && <span style={{ marginLeft: 12, color: "#166534" }}>{bn ? "ডিসকাউন্ট" : "Rabatt"}: <b>−{euro(discountCents / 100)}</b></span>}
            <span style={{ marginLeft: 12, fontSize: "1.05rem" }}>{bn ? "মোট" : "Gesamt"}: <b>{euro(totalCents / 100)}</b></span>
          </div>
          <button className="button button-dark" disabled={busy}>
            {busy ? "…" : (bn ? "অর্ডার সংরক্ষণ ও ইনভয়েস তৈরি" : "Speichern & Beleg öffnen")}
          </button>
        </div>
        {error && <p className="form-error" role="alert">{error}</p>}
      </form>
    </section>
  );
}
