"use client";

import { useMemo, useRef, useState } from "react";
import { CalendarDays, FileText, Printer, Users, X } from "lucide-react";
import { useApp } from "../context";
import { buildComplimentaryLines } from "../lib/package-bundles";
import { printElementClean } from "../lib/print-element";
import type { CartLine, CommunityOrder } from "../types";

const euro = (value: number) => `€${value.toFixed(2)}`;

interface CustomerDayBucket {
  customerKey: string;
  name: string;
  phone: string;
  address: string;
  orderCodes: string[];
  partLabels: string[];
  orders: CommunityOrder[];
  lines: CartLine[];
  totalAmount: number;
  totalQty: number;
  paymentStatuses: string[];
  notes: string[];
  fulfilments: string[];
}

export function DayWiseCustomerDelivery({
  onOpenDoc,
}: {
  onOpenDoc: (order: CommunityOrder) => void;
}) {
  const { locale, orders } = useApp();
  const bn = locale === "bn";
  const [selectedDate, setSelectedDate] = useState<string>("all");
  const [includeCompleted, setIncludeCompleted] = useState(false);
  const [packed, setPacked] = useState<Record<string, boolean>>({});
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewCols, setPreviewCols] = useState<1 | 2>(2);
  const sheetRef = useRef<HTMLElement | null>(null);
  const [dayNotes, setDayNotes] = useState<Record<string, string>>(() => {
    if (typeof window === "undefined") return {};
    try {
      return JSON.parse(localStorage.getItem("musafir-day-delivery-notes") || "{}") as Record<string, string>;
    } catch {
      return {};
    }
  });

  const updateDayNote = (dateKey: string, value: string) => {
    setDayNotes(prev => {
      const next = { ...prev, [dateKey]: value };
      if (typeof window !== "undefined") {
        localStorage.setItem("musafir-day-delivery-notes", JSON.stringify(next));
      }
      return next;
    });
  };

  // Group non-cancelled orders by deliveryDate -> customer
  const dayBuckets = useMemo(() => {
    const map = new Map<string, Map<string, CustomerDayBucket>>();

    for (const order of orders) {
      if (order.status === "cancelled") continue;
      if (!includeCompleted && order.status === "completed") continue;

      const hasStoredComp = order.items.some(l => l.isComplimentary);
      const expandedLines: CartLine[] = [];
      for (const line of order.items) {
        expandedLines.push(line);
        if (!hasStoredComp && !line.isComplimentary) {
          expandedLines.push(...buildComplimentaryLines(line));
        }
      }

      // Split this order's expanded lines by deliveryDate
      const linesByDate = new Map<string, CartLine[]>();
      for (const line of expandedLines) {
        const dk = line.deliveryDate || (order.requestedFor || order.date).slice(0, 10);
        const arr = linesByDate.get(dk) ?? [];
        arr.push(line);
        linesByDate.set(dk, arr);
      }

      const sortedOrderDates = [...linesByDate.keys()].sort((a, b) => a.localeCompare(b));
      const totalParts = sortedOrderDates.length;

      for (const [dk, dateLines] of linesByDate.entries()) {
        const dayMap = map.get(dk) ?? new Map<string, CustomerDayBucket>();
        const custKey = `${order.buyerName.trim().toLowerCase()}|${(order.buyerPhone || "").trim()}`;
        const existing = dayMap.get(custKey);
        const dateQty = dateLines.reduce((s, l) => s + l.quantity, 0);
        const partNumber = sortedOrderDates.indexOf(dk) + 1;
        const partLabel = totalParts > 1 ? `${order.code} · Part ${partNumber}/${totalParts}` : "";

        if (existing) {
          if (!existing.orderCodes.includes(order.code)) {
            existing.orderCodes.push(order.code);
            existing.orders.push(order);
            existing.totalAmount += order.total;
          }
          if (partLabel && !existing.partLabels.includes(partLabel)) existing.partLabels.push(partLabel);
          existing.lines.push(...dateLines);
          existing.totalQty += dateQty;
          if (!existing.paymentStatuses.includes(order.payment)) existing.paymentStatuses.push(order.payment);
          if (order.note && !existing.notes.includes(order.note)) existing.notes.push(order.note);
          if (!existing.fulfilments.includes(order.fulfilment)) existing.fulfilments.push(order.fulfilment);
          if (!existing.address && order.buyerAddress) existing.address = order.buyerAddress;
        } else {
          dayMap.set(custKey, {
            customerKey: custKey,
            name: order.buyerName,
            phone: order.buyerPhone || "—",
            address: order.buyerAddress || "",
            orderCodes: [order.code],
            partLabels: partLabel ? [partLabel] : [],
            orders: [order],
            lines: [...dateLines],
            totalAmount: order.total,
            totalQty: dateQty,
            paymentStatuses: [order.payment],
            notes: order.note ? [order.note] : [],
            fulfilments: [order.fulfilment],
          });
        }
        map.set(dk, dayMap);
      }
    }

    return [...map.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([dateKey, custMap]) => ({
        dateKey,
        customers: [...custMap.values()].sort((a, b) => a.name.localeCompare(b.name)),
      }));
  }, [orders, includeCompleted]);

  const availableDates = dayBuckets.map(d => d.dateKey);
  const visibleDays = selectedDate === "all"
    ? dayBuckets
    : dayBuckets.filter(d => d.dateKey === selectedDate);

  const togglePacked = (key: string) => {
    setPacked(prev => ({ ...prev, [key]: !prev[key] }));
  };

  return (
    <section className="ac-card customer-delivery-sheet">
      <div className="ac-order-head no-print" style={{ marginBottom: 12 }}>
        <div>
          <h2 style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
            <Users size={19} />
            {bn ? "দিনভিত্তিক গ্রাহক ডেলিভারি সারাংশ" : "Day-Wise Customer Delivery Summary"}
          </h2>
          <p className="ac-card-sub" style={{ marginBottom: 0 }}>
            {bn
              ? "প্রতিদিন কতজন গ্রাহক, কোন অর্ডার এবং কার জন্য কোন কোন খাবার ও ফ্রি প্যাকিং দিতে হবে—প্রিন্ট করে প্রতিটি ব্যাগ সাজিয়ে নিন।"
              : "See every customer per day, their orders, and exact packing elements (incl. complimentary items) ready to print."}
          </p>
        </div>
        <div className="ac-controls">
          <select value={selectedDate} onChange={e => setSelectedDate(e.target.value)} aria-label="Filter delivery date">
            <option value="all">{bn ? "সব তারিখ" : "All Dates"} ({availableDates.length})</option>
            {availableDates.map(d => (
              <option key={d} value={d}>{d}</option>
            ))}
          </select>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.78rem", color: "#cbd5e1", cursor: "pointer" }}>
            <input type="checkbox" checked={includeCompleted} onChange={e => setIncludeCompleted(e.target.checked)} />
            {bn ? "সম্পন্ন অর্ডারও" : "Incl. completed"}
          </label>
          <button type="button" className="ac-btn ac-btn-pink" onClick={() => setPreviewOpen(true)}>
            <Printer size={14} /> {bn ? "PDF প্রিভিউ / প্রিন্ট" : "PDF Preview / Print"}
          </button>
        </div>
      </div>

      {visibleDays.length === 0 ? (
        <p className="ac-card-sub">{bn ? "এই মুহূর্তে ডেলিভারির মতো কোনো অর্ডার নেই।" : "No customer deliveries found."}</p>
      ) : (
        <div className="cd-days-wrap" style={{ display: "grid", gap: 20 }}>
          {visibleDays.map(day => {
            const totalOrders = new Set(day.customers.flatMap(c => c.orderCodes)).size;
            const totalQty = day.customers.reduce((s, c) => s + c.totalQty, 0);
            const totalDue = day.customers.reduce((s, c) => s + c.totalAmount, 0);
            return (
              <div key={day.dateKey} className="cd-day-block">
                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 8,
                    padding: "10px 14px",
                    borderRadius: 12,
                    background: "linear-gradient(135deg, #14532d, #166534)",
                    color: "#fff",
                    marginBottom: 12,
                  }}
                >
                  <div style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: "1rem" }}>
                    <CalendarDays size={17} />
                    {bn ? `ডেলিভারির তারিখ: ${day.dateKey}` : `Delivery Date: ${day.dateKey}`}
                  </div>
                  <div style={{ display: "flex", flexWrap: "wrap", gap: 10, fontSize: "0.82rem", fontWeight: 600 }}>
                    <span>👥 {day.customers.length} {bn ? "জন গ্রাহক" : "customers"}</span>
                    <span>📦 {totalOrders} {bn ? "টি অর্ডার" : "orders"}</span>
                    <span>🍽 {totalQty} {bn ? "আইটেম" : "pcs"}</span>
                    <span>💶 {euro(totalDue)}</span>
                  </div>
                </div>

                <div className="cd-day-grid" style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))" }}>
                  {day.customers.map(cust => (
                    <article key={`${day.dateKey}-${cust.customerKey}`} className="ac-order-item cd-customer-card">
                      <div className="ac-order-head">
                        <div>
                          <b style={{ fontSize: "1rem", color: "#fff" }}>{cust.name}</b>
                          <small style={{ display: "block", color: "#cbd5e1", marginTop: 2 }}>
                            📞 {cust.phone}{cust.address ? ` · 📍 ${cust.address}` : ""}
                          </small>
                          <div style={{ display: "flex", flexWrap: "wrap", gap: 6, marginTop: 6 }}>
                            {cust.orderCodes.map(code => (
                              <span key={code} className="ac-chip ac-chip-blue">{code}</span>
                            ))}
                            {cust.partLabels.map(label => (
                              <span key={label} className="ac-chip ac-chip-green">{label}</span>
                            ))}
                            {cust.fulfilments.map(f => (
                              <span key={f} className="ac-chip ac-chip-amber">{f}</span>
                            ))}
                            {cust.paymentStatuses.map(p => (
                              <span key={p} className={`ac-chip ${p === "Completed" ? "ac-chip-green" : "ac-chip-pink"}`}>{p}</span>
                            ))}
                          </div>
                        </div>
                        <div style={{ textAlign: "right" }}>
                          <strong style={{ fontSize: "1.05rem", color: "#6ee7b7" }}>{euro(cust.totalAmount)}</strong>
                          {cust.orders[0] && (
                            <button
                              type="button"
                              className="ac-btn ac-btn-ghost no-print"
                              style={{ display: "flex", marginTop: 6, padding: "4px 8px", fontSize: "0.72rem" }}
                              onClick={() => onOpenDoc(cust.orders[0])}
                            >
                              <FileText size={12} /> PDF
                            </button>
                          )}
                        </div>
                      </div>

                      <div style={{ borderTop: "1px solid rgba(255,255,255,0.1)", paddingTop: 8, display: "grid", gap: 5 }}>
                        <small style={{ color: "#94a3b8", fontWeight: 600 }}>
                          {bn ? `প্যাকিং তালিকা (মোট ${cust.totalQty} পিস/ইউনিট):` : `Packing List (${cust.totalQty} units total):`}
                        </small>
                        {cust.lines.map((line, idx) => {
                          const chkKey = `${day.dateKey}-${cust.customerKey}-${idx}`;
                          return (
                            <label
                              key={chkKey}
                              style={{
                                display: "flex",
                                justifyContent: "space-between",
                                alignItems: "center",
                                gap: 8,
                                fontSize: "0.82rem",
                                cursor: "pointer",
                                textDecoration: packed[chkKey] ? "line-through" : "none",
                                opacity: packed[chkKey] ? 0.55 : 1,
                              }}
                            >
                              <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                                <input type="checkbox" checked={Boolean(packed[chkKey])} onChange={() => togglePacked(chkKey)} />
                                <span>
                                  {line.dish.title[locale]}
                                  {line.isComplimentary && (
                                    <small style={{ color: "#6ee7b7", marginLeft: 4 }}>({bn ? "ফ্রি" : "inkl."})</small>
                                  )}
                                </span>
                              </span>
                              <b style={{ whiteSpace: "nowrap" }}>{line.quantity}×</b>
                            </label>
                          );
                        })}
                        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.78rem", color: "#cbd5e1", borderTop: "1px dashed rgba(255,255,255,0.12)", paddingTop: 6, marginTop: 4 }}>
                          <span>☐ {bn ? "টিস্যু / ন্যাপকিন ও চামচ" : "Servietten & Besteck"}</span>
                          <span>☐ {bn ? "ব্যাগ রেডি" : "Beutel bereit"}</span>
                        </div>
                      </div>

                      {cust.notes.length > 0 && (
                        <small style={{ color: "#fcd34d" }}>📝 {cust.notes.join(" · ")}</small>
                      )}
                    </article>
                  ))}
                </div>
                <div className="cd-day-note" style={{ marginTop: 10, padding: "8px 12px", borderRadius: 10, background: "rgba(245,158,11,0.12)", border: "1px solid rgba(245,158,11,0.35)" }}>
                  <small style={{ display: "block", fontWeight: 700, color: "#fcd34d", marginBottom: 4 }}>
                    📝 {bn ? `এই দিনের ডেলিভারি নোট (${day.dateKey}):` : `Liefernotiz für ${day.dateKey}:`}
                  </small>
                  <textarea
                    className="no-print"
                    rows={2}
                    value={dayNotes[day.dateKey] ?? ""}
                    onChange={e => updateDayNote(day.dateKey, e.target.value)}
                    placeholder={bn ? "এই দিনের জন্য যেকোনো নোট লিখুন (যেমন: রাইডার, সময়, বিশেষ প্যাকিং নির্দেশনা)…" : "Notiz für diesen Tag hinzufügen (z. B. Fahrer, Zeit, Hinweise)…"}
                    style={{ width: "100%", borderRadius: 8, border: "1px solid rgba(255,255,255,0.2)", background: "#151933", color: "#fff", padding: "6px 10px", fontSize: "0.82rem" }}
                  />
                  {dayNotes[day.dateKey]?.trim() && (
                    <p className="cd-day-note-print" style={{ margin: 0, fontSize: "0.84rem", whiteSpace: "pre-wrap" }}>
                      {dayNotes[day.dateKey]}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Clean White A4 PDF Preview Modal (WYSIWYG — prints exactly what you see) */}
      {previewOpen && (
        <div className="modal-backdrop doc-modal-backdrop" onMouseDown={e => e.target === e.currentTarget && setPreviewOpen(false)}>
          <div className="doc-modal" style={{ width: "min(980px, 96vw)" }}>
            <div className="doc-toolbar no-print">
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                <b style={{ color: "#14532d", fontSize: "0.95rem" }}>
                  {bn ? "PDF প্রিভিউ — দিনভিত্তিক গ্রাহক ডেলিভারি" : "PDF Preview — Day-Wise Customer Delivery"}
                </b>
                <button
                  type="button"
                  className={`button ${previewCols === 2 ? "button-dark" : "admin-secondary"}`}
                  onClick={() => setPreviewCols(2)}
                >
                  {bn ? "২ কলাম" : "2 Columns"}
                </button>
                <button
                  type="button"
                  className={`button ${previewCols === 1 ? "button-dark" : "admin-secondary"}`}
                  onClick={() => setPreviewCols(1)}
                >
                  {bn ? "১ কলাম" : "1 Column"}
                </button>
              </div>
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <button type="button" className="button button-dark" onClick={() => printElementClean(sheetRef.current, "Musafir Customer Delivery Sheet")}>
                  <Printer size={15} /> {bn ? "প্রিন্ট / PDF সেভ" : "Print / Save PDF"}
                </button>
                <button type="button" className="icon-button" onClick={() => setPreviewOpen(false)} aria-label="Close">
                  <X size={18} />
                </button>
              </div>
            </div>

            <article ref={sheetRef} className="doc-sheet" style={{ padding: 18 }}>
              <header className="doc-header" style={{ marginBottom: 14 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
                  <img
                    src="/images/musafir-traveler-logo.png"
                    alt="Musafir Logo"
                    style={{ width: 44, height: 44, objectFit: "contain", borderRadius: 8 }}
                  />
                  <div>
                    <h2 style={{ fontSize: "1.1rem" }}>{bn ? "মুসাফির ক্যাফে, হামবুর্গ" : "Musafir Cafe, Hamburg"}</h2>
                    <p>{bn ? "দিনভিত্তিক গ্রাহক ডেলিভারি ও প্যাকিং তালিকা" : "Day-Wise Customer Delivery & Packing Sheet"}</p>
                  </div>
                </div>
                <div style={{ textAlign: "right", fontSize: "0.78rem", color: "#57534e" }}>
                  <b>{selectedDate === "all" ? (bn ? "সব তারিখ" : "All Dates") : selectedDate}</b>
                  <div>{new Date().toLocaleDateString(bn ? "bn-BD" : "de-DE")}</div>
                </div>
              </header>

              {visibleDays.map(day => {
                const totalOrders = new Set(day.customers.flatMap(c => c.orderCodes)).size;
                const totalQty = day.customers.reduce((s, c) => s + c.totalQty, 0);
                const totalDue = day.customers.reduce((s, c) => s + c.totalAmount, 0);
                return (
                  <div key={`pv-${day.dateKey}`} style={{ marginBottom: 18 }}>
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: 8,
                        background: "#14532d",
                        color: "#fff",
                        padding: "7px 12px",
                        borderRadius: 8,
                        marginBottom: 10,
                        fontSize: "0.85rem",
                        fontWeight: 700,
                      }}
                    >
                      <span>📅 {bn ? `তারিখ: ${day.dateKey}` : `Date: ${day.dateKey}`}</span>
                      <span>
                        {day.customers.length} {bn ? "জন গ্রাহক" : "customers"} · {totalOrders} {bn ? "অর্ডার" : "orders"} · {totalQty} {bn ? "পিস" : "pcs"} · {euro(totalDue)}
                      </span>
                    </div>

                    <div
                      className={previewCols === 2 ? "pv-cols-2" : "pv-cols-1"}
                      style={{
                        display: "grid",
                        gridTemplateColumns: previewCols === 2 ? "minmax(0, 1fr) minmax(0, 1fr)" : "minmax(0, 1fr)",
                        gap: "10px",
                        width: "100%",
                        boxSizing: "border-box",
                      }}
                    >
                      {day.customers.map(cust => (
                        <div
                          key={`pv-${day.dateKey}-${cust.customerKey}`}
                          style={{
                            breakInside: "avoid",
                            pageBreakInside: "avoid",
                            display: "block",
                            border: "1px solid #cbd5e1",
                            borderRadius: 10,
                            padding: "9px 11px",
                            background: "#ffffff",
                            color: "#1c1917",
                            fontSize: "0.78rem",
                            boxSizing: "border-box",
                            width: "100%",
                            minWidth: 0,
                            overflow: "hidden",
                          }}
                        >
                          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 8, borderBottom: "1px solid #e7e5e4", paddingBottom: 6, marginBottom: 6 }}>
                            <div>
                              <b style={{ fontSize: "0.9rem", color: "#14532d" }}>{cust.name}</b>
                              <div style={{ fontSize: "0.75rem", color: "#57534e" }}>
                                {cust.phone}{cust.address ? ` · ${cust.address}` : ""}
                              </div>
                              <div style={{ fontSize: "0.72rem", marginTop: 3, display: "flex", flexWrap: "wrap", gap: 4 }}>
                                {cust.orderCodes.map(code => (
                                  <span key={code} style={{ background: "#e0f2fe", color: "#0c4a6e", padding: "1px 6px", borderRadius: 999, fontWeight: 600 }}>{code}</span>
                                ))}
                                {cust.partLabels.map(label => (
                                  <span key={label} style={{ background: "#dcfce7", color: "#166534", padding: "1px 6px", borderRadius: 999, fontWeight: 700 }}>{label}</span>
                                ))}
                                {cust.fulfilments.map(f => (
                                  <span key={f} style={{ background: "#fef3c7", color: "#92400e", padding: "1px 6px", borderRadius: 999, fontWeight: 600 }}>{f}</span>
                                ))}
                              </div>
                            </div>
                            <div style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                              <b style={{ fontSize: "0.9rem", color: "#14532d" }}>{euro(cust.totalAmount)}</b>
                              <div style={{ fontSize: "0.7rem", color: "#78716c" }}>{cust.paymentStatuses.join(", ")}</div>
                            </div>
                          </div>

                          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.78rem", tableLayout: "fixed" }}>
                            <tbody>
                              {cust.lines.map((line, idx) => (
                                <tr key={`pv-l-${idx}`} style={{ borderBottom: "1px solid #f5f5f4" }}>
                                  <td style={{ padding: "3px 4px 3px 0", wordBreak: "break-word" }}>
                                    ☐ {line.dish.title[locale]}
                                    {line.isComplimentary && (
                                      <span style={{ color: "#166534", fontSize: "0.7rem", marginLeft: 4 }}>({bn ? "ফ্রি" : "inkl."})</span>
                                    )}
                                  </td>
                                  <td style={{ width: 38, padding: "3px 2px 3px 4px", textAlign: "right", fontWeight: 700, whiteSpace: "nowrap" }}>
                                    {line.quantity}×
                                  </td>
                                </tr>
                              ))}
                            </tbody>
                          </table>

                          <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.72rem", color: "#57534e", borderTop: "1px dashed #cbd5e1", paddingTop: 5, marginTop: 6 }}>
                            <span>☐ {bn ? "টিস্যু / চামচ" : "Servietten / Besteck"}</span>
                            <span>☐ {bn ? "ব্যাগ রেডি" : "Beutel bereit"}</span>
                          </div>

                          {cust.notes.length > 0 && (
                            <div style={{ marginTop: 5, fontSize: "0.74rem", color: "#92400e", background: "#fefce8", padding: "3px 6px", borderRadius: 4 }}>
                              📝 {cust.notes.join(" · ")}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {dayNotes[day.dateKey]?.trim() && (
                      <div style={{ marginTop: 6, padding: "6px 10px", borderRadius: 6, background: "#fefce8", border: "1px solid #eab308", fontSize: "0.78rem", color: "#1c1917", breakInside: "avoid" }}>
                        <b>📝 {bn ? `দিনের নোট (${day.dateKey}):` : `Tagesnotiz (${day.dateKey}):`}</b> {dayNotes[day.dateKey]}
                      </div>
                    )}
                  </div>
                );
              })}
            </article>
          </div>
        </div>
      )}
    </section>
  );
}
