"use client";

import { Fragment, useRef, useState } from "react";
import { FileText, Printer, Truck, X } from "lucide-react";
import { useApp } from "../context";
import { cartTotalCents, unitPriceCents } from "../lib/pricing";
import { formatRequestedFor } from "../lib/order-fulfilment";
import { buildComplimentaryLines, complimentaryDiscountCents } from "../lib/package-bundles";
import { printElementClean } from "../lib/print-element";
import type { CartLine, CommunityOrder } from "../types";

const euro = (value: number) => `€${value.toFixed(2)}`;

const FragmentGroup = Fragment;

export function OrderDocumentsModal({
  order,
  onClose,
}: {
  order: CommunityOrder;
  onClose: () => void;
}) {
  const { locale, orders, applyOrderDiscount } = useApp();
  const liveOrder = orders.find(o => o.id === order.id) ?? order;
  const bn = locale === "bn";
  const [view, setView] = useState<"delivery" | "invoice">("invoice");
  const [discountType, setDiscountType] = useState<"percent" | "fixed">(liveOrder.discountType ?? "percent");
  const [discountValue, setDiscountValue] = useState(String(liveOrder.discountValue ?? 0));
  const [whatsappNumber, setWhatsappNumber] = useState(() => {
    if (typeof window === "undefined") return "";
    const saved = localStorage.getItem("musafir-club-whatsapp") || "";
    return saved.includes("4916096887026") ? "" : saved;
  });
  const [saving, setSaving] = useState(false);
  const sheetRef = useRef<HTMLElement | null>(null);

  const updateWhatsapp = (value: string) => {
    setWhatsappNumber(value);
    if (typeof window !== "undefined") localStorage.setItem("musafir-club-whatsapp", value);
  };

  // Auto-expand complimentary Bhuna package lines on existing orders that don't already store them
  const hasStoredComplimentary = liveOrder.items.some(line => line.isComplimentary);
  const displayItems: CartLine[] = [];
  for (const line of liveOrder.items) {
    displayItems.push(line);
    if (!hasStoredComplimentary && !line.isComplimentary) {
      displayItems.push(...buildComplimentaryLines(line));
    }
  }

  // Group displayItems chronologically by deliveryDate for crisp date-separated PDF sections
  const groupedByDate = (() => {
    const map = new Map<string, CartLine[]>();
    for (const line of displayItems) {
      const key = line.deliveryDate || (liveOrder.requestedFor || liveOrder.date).slice(0, 10);
      const list = map.get(key) ?? [];
      list.push(line);
      map.set(key, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  })();

  // Aggregate total deliverable count (included + additional) so the preparer sees exact totals
  const rutiIncluded = displayItems
    .filter(l => l.isComplimentary && /ruti|রুটি/.test(`${l.dish.id} ${l.dish.title.bn}`.toLowerCase()))
    .reduce((s, l) => s + l.quantity, 0);
  const rutiAdditional = displayItems
    .filter(l => !l.isComplimentary && /ruti|রুটি/.test(`${l.dish.id} ${l.dish.title.bn}`.toLowerCase()))
    .reduce((s, l) => s + l.quantity, 0);
  const plateIncluded = displayItems
    .filter(l => l.isComplimentary && /plate|প্লেট/.test(`${l.dish.id} ${l.dish.title.bn}`.toLowerCase()))
    .reduce((s, l) => s + l.quantity, 0);
  const plateAdditional = displayItems
    .filter(l => !l.isComplimentary && /plate|প্লেট/.test(`${l.dish.id} ${l.dish.title.bn}`.toLowerCase()))
    .reduce((s, l) => s + l.quantity, 0);
  const glassIncluded = displayItems
    .filter(l => l.isComplimentary && /glass|গ্লাস/.test(`${l.dish.id} ${l.dish.title.bn}`.toLowerCase()))
    .reduce((s, l) => s + l.quantity, 0);
  const glassAdditional = displayItems
    .filter(l => !l.isComplimentary && /glass|গ্লাস/.test(`${l.dish.id} ${l.dish.title.bn}`.toLowerCase()))
    .reduce((s, l) => s + l.quantity, 0);
  const saladIncluded = displayItems
    .filter(l => l.isComplimentary && /salad|সালাদ/.test(`${l.dish.id} ${l.dish.title.bn}`.toLowerCase()))
    .reduce((s, l) => s + l.quantity, 0);
  const saladAdditional = displayItems
    .filter(l => !l.isComplimentary && /salad|সালাদ/.test(`${l.dish.id} ${l.dish.title.bn}`.toLowerCase()))
    .reduce((s, l) => s + l.quantity, 0);
  const hasBundleSummary = rutiIncluded > 0 || plateIncluded > 0 || glassIncluded > 0 || saladIncluded > 0;

  const subtotal = liveOrder.subtotal ?? cartTotalCents(liveOrder.items) / 100;
  const packageDiscount = (liveOrder.packageDiscountAmount ?? 0) > 0
    ? (liveOrder.packageDiscountAmount ?? 0)
    : complimentaryDiscountCents(displayItems) / 100;
  const discountAmount = liveOrder.discountAmount ?? Math.max(0, subtotal - liveOrder.total);
  const totalQty = displayItems.reduce((sum, line) => sum + line.quantity, 0);

  async function saveDiscount() {
    setSaving(true);
    try {
      await applyOrderDiscount(liveOrder.id, discountType, Number(discountValue) || 0);
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="modal-backdrop doc-modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="doc-modal">
        <div className="doc-toolbar no-print">
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button
              type="button"
              className={`button ${view === "delivery" ? "button-dark" : "admin-secondary"}`}
              onClick={() => setView("delivery")}
            >
              <Truck size={15} />
              {bn ? "ডেলিভারি নোট" : "Lieferschein"}
            </button>
            <button
              type="button"
              className={`button ${view === "invoice" ? "button-dark" : "admin-secondary"}`}
              onClick={() => setView("invoice")}
            >
              <FileText size={15} />
              {bn ? "প্রি-বিল ইনভয়েস" : "Vorabrechnung"}
            </button>
          </div>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button type="button" className="button button-dark" onClick={() => printElementClean(sheetRef.current, `Musafir ${liveOrder.code}`)}>
              <Printer size={15} />
              {bn ? "প্রিন্ট / PDF" : "Drucken / PDF"}
            </button>
            <button type="button" className="icon-button" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Inline discount control for admin */}
        <div className="doc-discount-bar no-print">
          <b>{bn ? "ডিসকাউন্ট:" : "Rabatt:"}</b>
          <select value={discountType} onChange={e => setDiscountType(e.target.value as "percent" | "fixed")}>
            <option value="percent">{bn ? "শতাংশ (%)" : "Prozent (%)"}</option>
            <option value="fixed">{bn ? "নির্দিষ্ট (€)" : "Betrag (€)"}</option>
          </select>
          <input
            type="number"
            min="0"
            step="0.5"
            value={discountValue}
            onChange={e => setDiscountValue(e.target.value)}
            style={{ width: 85 }}
          />
          <button type="button" className="button button-dark" disabled={saving} onClick={() => void saveDiscount()}>
            {saving ? "…" : (bn ? "প্রয়োগ করুন" : "Anwenden")}
          </button>
          <span style={{ marginLeft: "auto", display: "inline-flex", alignItems: "center", gap: 6 }}>
            <b>WhatsApp:</b>
            <input
              type="tel"
              value={whatsappNumber}
              onChange={e => updateWhatsapp(e.target.value)}
              placeholder="+49 176 ..."
              style={{ width: 150 }}
            />
          </span>
        </div>

        {/* Printable Document */}
        <article ref={sheetRef} className="doc-sheet">
          <header className="doc-header">
            <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
              <img
                src="/images/musafir-traveler-logo.png"
                alt="Musafir Cafe Club Logo"
                style={{ width: 52, height: 52, objectFit: "contain", borderRadius: 10 }}
              />
              <div>
                <h2>{bn ? "মুসাফির ক্যাফে, হামবুর্গ" : "Musafir Cafe, Hamburg"}</h2>
                <p>{bn ? "কমিউনিটি হালাল ও ঘরের খাবার · musafircafehh@gmail.com" : "Community Halal & Hausmannskost · musafircafehh@gmail.com"}</p>
                {whatsappNumber.trim() && (
                  <p style={{ fontWeight: 600, color: "#14532d" }}>
                    WhatsApp:{" "}
                    <a
                      href={`https://wa.me/${whatsappNumber.replace(/[^0-9]/g, "")}`}
                      target="_blank"
                      rel="noreferrer"
                      style={{ color: "inherit", textDecoration: "none" }}
                    >
                      {whatsappNumber.trim()}
                    </a>
                  </p>
                )}
              </div>
            </div>
            <div style={{ textAlign: "right" }}>
              <strong style={{ fontSize: "1.05rem" }}>
                {view === "delivery"
                  ? (bn ? "ডেলিভারি নোট" : "LIEFERSCHEIN")
                  : (bn ? "প্রি-বিল ইনভয়েস" : "VORABRECHNUNG")}
              </strong>
              <p>{liveOrder.code}</p>
              <small>{new Date(liveOrder.date).toLocaleString(bn ? "bn-BD" : "de-DE")}</small>
            </div>
          </header>

          <section className="doc-meta-grid">
            <div>
              <small>{bn ? "গ্রাহকের তথ্য" : "Empfänger"}</small>
              <p><b>{liveOrder.buyerName}</b></p>
              <p>{liveOrder.buyerPhone}</p>
              {liveOrder.buyerAddress && <p>{liveOrder.buyerAddress}</p>}
            </div>
            <div>
              <small>{bn ? "ডেলিভারি ও অর্ডার বিবরণ" : "Details"}</small>
              <p>{bn ? "মাধ্যম:" : "Art:"} <b>{liveOrder.fulfilment === "delivery" ? (bn ? "ডেলিভারি" : "Lieferung") : (bn ? "পিকআপ" : "Abholung")}</b></p>
              <p>{bn ? "মোট আইটেম সংখ্যা:" : "Gesamtmenge:"} <b>{totalQty}</b></p>
              {liveOrder.requestedFor && <p>{bn ? "সময়:" : "Termin:"} {formatRequestedFor(liveOrder.requestedFor)}</p>}
              {liveOrder.source === "phone" && <p>{bn ? "উৎস: ফোন অর্ডার" : "Quelle: Telefonbestellung"}</p>}
            </div>
          </section>

          <table className="doc-table">
            <thead>
              <tr>
                <th>#</th>
                <th>{bn ? "খাবারের নাম" : "Gericht"}</th>
                <th style={{ textAlign: "center" }}>{bn ? "ডেলিভারির তারিখ" : "Lieferdatum"}</th>
                <th style={{ textAlign: "center" }}>{bn ? "পরিমাণ (Qty)" : "Menge"}</th>
                {view === "invoice" && <th style={{ textAlign: "right" }}>{bn ? "একক দাম" : "Einzelpreis"}</th>}
                {view === "invoice" && <th style={{ textAlign: "right" }}>{bn ? "মোট" : "Gesamt"}</th>}
              </tr>
            </thead>
            <tbody>
              {groupedByDate.map(([dateKey, dateLines], dateIdx) => {
                const dateQty = dateLines.reduce((s, l) => s + l.quantity, 0);
                const datePayable = dateLines
                  .filter(l => !l.isComplimentary)
                  .reduce((s, l) => s + (unitPriceCents(l) * l.quantity) / 100, 0);
                const colSpan = view === "invoice" ? 6 : 4;
                const partBadge = groupedByDate.length > 1 ? `Part ${dateIdx + 1}/${groupedByDate.length} · ` : "";
                return (
                  <FragmentGroup key={dateKey}>
                    <tr style={{ background: "#14532d", color: "#fff" }}>
                      <td colSpan={colSpan} style={{ padding: "7px 10px", fontWeight: 700, fontSize: "0.84rem" }}>
                        📅 {partBadge}{bn ? `ডেলিভারির তারিখ: ${dateKey}` : `Lieferdatum: ${dateKey}`}
                        <span style={{ marginLeft: 12, fontWeight: 500, opacity: 0.9 }}>
                          ({dateLines.length} {bn ? "আইটেম" : "Pos."} · {bn ? "মোট পরিমাণ:" : "Menge:"} {dateQty})
                        </span>
                        {view === "invoice" && (
                          <span style={{ float: "right", fontWeight: 700 }}>
                            {bn ? "এই দিনের মূল্য:" : "Tageswert:"} {euro(datePayable)}
                          </span>
                        )}
                      </td>
                    </tr>
                    {dateLines.map((line, index) => {
                      const unit = unitPriceCents(line) / 100;
                      return (
                        <tr key={`${dateKey}-${line.rowId ?? line.dish.id}-${index}`} style={line.isComplimentary ? { background: "#f0fdf4" } : undefined}>
                          <td>{index + 1}</td>
                          <td>
                            <b>{line.dish.title[locale]}</b>
                            {line.isComplimentary ? (
                              <small style={{ display: "inline-block", marginLeft: 6, color: "#166534", fontWeight: 700 }}>
                                ({bn ? "প্যাকেজে অন্তর্ভুক্ত · ফ্রি" : "Im Paket inklusive"})
                              </small>
                            ) : line.dish.id.startsWith("additional-") ? (
                              <small style={{ display: "inline-block", marginLeft: 6, color: "#92400e", fontWeight: 600 }}>
                                ({bn ? "অতিরিক্ত অর্ডার" : "Zusätzlich bestellt"})
                              </small>
                            ) : null}
                            {line.variant && <small style={{ display: "block" }}>{line.variant.name[locale]}</small>}
                            {line.addons.length > 0 && (
                              <small style={{ display: "block" }}>
                                + {line.addons.map(a => a.name[locale]).join(", ")}
                              </small>
                            )}
                            {line.paidQuantity !== undefined && (
                              <small style={{ display: "block", color: "#92400e" }}>
                                {bn ? `পেইড: ${line.paidQuantity} · বাকি: ${Math.max(0, line.quantity - line.paidQuantity)}` : `Bezahlt: ${line.paidQuantity} · Offen: ${Math.max(0, line.quantity - line.paidQuantity)}`}
                              </small>
                            )}
                          </td>
                          <td style={{ textAlign: "center", whiteSpace: "nowrap", fontWeight: 600 }}>{dateKey}</td>
                          <td style={{ textAlign: "center", fontWeight: 700, fontSize: "1rem" }}>{line.quantity}</td>
                          {view === "invoice" && <td style={{ textAlign: "right" }}>{euro(unit)}</td>}
                          {view === "invoice" && (
                            <td style={{ textAlign: "right", fontWeight: 600, textDecoration: line.isComplimentary ? "line-through" : "none", color: line.isComplimentary ? "#166534" : undefined }}>
                              {euro(unit * line.quantity)}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </FragmentGroup>
                );
              })}
            </tbody>
          </table>

          {hasBundleSummary && (
            <div className="doc-bundle-summary" style={{ marginTop: 14, padding: 12, borderRadius: 10, background: "#f0fdf4", border: "1px solid #bbf7d0", fontSize: "0.86rem" }}>
              <b style={{ display: "block", color: "#14532d", marginBottom: 6 }}>
                {bn ? "মোট ডেলিভারি সারাংশ (প্যাকেজে ফ্রি + অতিরিক্ত অর্ডার):" : "Gesamtlieferung (Inklusive + Zusätzlich bestellt):"}
              </b>
              <div style={{ display: "grid", gap: 4, gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))" }}>
                {rutiIncluded + rutiAdditional > 0 && (
                  <span>
                    • {bn ? "রুটি (Ruti):" : "Ruti:"} <b>{rutiIncluded + rutiAdditional} pcs</b>
                    <small style={{ color: "#166534", marginLeft: 4 }}>
                      ({rutiIncluded} {bn ? "ফ্রি" : "inkl."}{rutiAdditional > 0 ? ` + ${rutiAdditional} ${bn ? "অতিরিক্ত" : "extra"}` : ""})
                    </small>
                  </span>
                )}
                {plateIncluded + plateAdditional > 0 && (
                  <span>
                    • {bn ? "ওয়ান-টাইম প্লেট:" : "Einwegteller:"} <b>{plateIncluded + plateAdditional} pcs</b>
                    <small style={{ color: "#166534", marginLeft: 4 }}>
                      ({plateIncluded} {bn ? "ফ্রি" : "inkl."}{plateAdditional > 0 ? ` + ${plateAdditional} ${bn ? "অতিরিক্ত" : "extra"}` : ""})
                    </small>
                  </span>
                )}
                {glassIncluded + glassAdditional > 0 && (
                  <span>
                    • {bn ? "ওয়ান-টাইম গ্লাস:" : "Einwegbecher:"} <b>{glassIncluded + glassAdditional} pcs</b>
                    <small style={{ color: "#166534", marginLeft: 4 }}>
                      ({glassIncluded} {bn ? "ফ্রি" : "inkl."}{glassAdditional > 0 ? ` + ${glassAdditional} ${bn ? "অতিরিক্ত" : "extra"}` : ""})
                    </small>
                  </span>
                )}
                {saladIncluded + saladAdditional > 0 && (
                  <span>
                    • {bn ? "সালাদ (৪ জনের প্যাক):" : "Salat:"} <b>{saladIncluded + saladAdditional}</b>
                    <small style={{ color: "#166534", marginLeft: 4 }}>
                      ({saladIncluded} {bn ? "ফ্রি" : "inkl."}{saladAdditional > 0 ? ` + ${saladAdditional} ${bn ? "অতিরিক্ত" : "extra"}` : ""})
                    </small>
                  </span>
                )}
              </div>
            </div>
          )}

          {liveOrder.note && (
            <div className="doc-note">
              <b>{bn ? "ডেলিভারি / বিশেষ নোট:" : "Hinweis / Liefernotiz:"}</b> {liveOrder.note}
            </div>
          )}

          {view === "invoice" && (
            <div className="doc-totals">
              <div><span>{bn ? "সাবটোটাল" : "Zwischensumme"}</span><b>{euro(subtotal)}</b></div>
              {packageDiscount > 0 && (
                <div style={{ color: "#166534" }}>
                  <span>{bn ? "প্যাকেজ ডিসকাউন্ট (ফ্রি আইটেম)" : "Paket-Rabatt (inklusive)"}</span>
                  <b>−{euro(packageDiscount)}</b>
                </div>
              )}
              {discountAmount > 0 && (
                <div style={{ color: "#166534" }}>
                  <span>
                    {bn ? "ডিসকাউন্ট" : "Rabatt"}
                    {liveOrder.discountType === "percent" && liveOrder.discountValue ? ` (${liveOrder.discountValue}%)` : ""}
                  </span>
                  <b>−{euro(discountAmount)}</b>
                </div>
              )}
              <div className="doc-grand">
                <span>{bn ? "সর্বমোট (অফলাইন পেমেন্ট)" : "Gesamtbetrag (Offline-Zahlung)"}</span>
                <b>{euro(liveOrder.total)}</b>
              </div>
              <small>
                {bn ? "পেমেন্ট অবস্থা:" : "Zahlungsstatus:"} <b>{liveOrder.payment}</b> · {bn ? "এটি প্রি-বিল ইনভয়েস; কোনো অনলাইন পেমেন্ট নেওয়া হয়নি।" : "Vorabrechnung – keine Online-Zahlung."}
              </small>
            </div>
          )}

          {view === "delivery" && (
            <div className="doc-totals">
              <div className="doc-grand">
                <span>{bn ? "সর্বমোট প্রদেয় (অফলাইন)" : "Zu zahlen (offline)"}</span>
                <b>{euro(liveOrder.total)}</b>
              </div>
              <small>{bn ? "গ্রহণকারীর স্বাক্ষর: ______________________" : "Unterschrift Empfänger: ______________________"}</small>
            </div>
          )}
        </article>
      </div>
    </div>
  );
}
