"use client";

import { useMemo, useState } from "react";
import { CalendarDays, ClipboardCopy, Layers } from "lucide-react";
import { useApp } from "../context";
import { buildShoppingList, formatShoppingText } from "../lib/shopping-list";
import type { CommunityOrder } from "../types";

const euro = (value: number) => `€${value.toFixed(2)}`;

function orderDateKey(order: CommunityOrder): string {
  const source = order.requestedFor || order.date;
  const parsed = new Date(source);
  if (Number.isNaN(parsed.getTime())) return "unknown";
  return parsed.toISOString().slice(0, 10);
}

function formatDateHeading(key: string, bn: boolean): string {
  if (key === "unknown") return bn ? "তারিখ অজানা" : "Unbekanntes Datum";
  const parsed = new Date(`${key}T12:00:00Z`);
  return parsed.toLocaleDateString(bn ? "bn-BD" : "de-DE", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

export function DayWiseSummaryPanel({ notify }: { notify: (message: string) => void }) {
  const { locale, orders } = useApp();
  const bn = locale === "bn";
  const [includeCompleted, setIncludeCompleted] = useState(false);
  const [selectedDates, setSelectedDates] = useState<string[]>([]);

  const eligibleOrders = useMemo(() => {
    return orders.filter(order => {
      if (order.status === "cancelled") return false;
      return includeCompleted ? true : order.status !== "completed";
    });
  }, [orders, includeCompleted]);

  const groupedByDate = useMemo(() => {
    const map = new Map<string, CommunityOrder[]>();
    for (const order of eligibleOrders) {
      const key = orderDateKey(order);
      const list = map.get(key) ?? [];
      list.push(order);
      map.set(key, list);
    }
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [eligibleOrders]);

  const allDateKeys = useMemo(() => groupedByDate.map(([key]) => key), [groupedByDate]);

  // If user hasn't manually filtered, combine all visible dates
  const activeDates = useMemo(() => {
    const valid = selectedDates.filter(d => allDateKeys.includes(d));
    return valid.length ? valid : allDateKeys;
  }, [selectedDates, allDateKeys]);

  const combinedOrders = useMemo(
    () => eligibleOrders.filter(o => activeDates.includes(orderDateKey(o))),
    [eligibleOrders, activeDates],
  );

  const combinedSummary = useMemo(() => buildShoppingList(combinedOrders), [combinedOrders]);
  const combinedTotal = useMemo(
    () => combinedOrders.reduce((sum, o) => sum + o.total, 0),
    [combinedOrders],
  );

  const toggleDate = (key: string) => {
    setSelectedDates(prev => {
      const valid = prev.filter(d => allDateKeys.includes(d));
      return valid.includes(key) ? valid.filter(d => d !== key) : [...valid, key];
    });
  };

  const copyCombined = async () => {
    const header = bn
      ? `তারিখসমূহ: ${activeDates.map(d => formatDateHeading(d, true)).join(", ")}\nমোট অর্ডার: ${combinedSummary.orderCount} · মোট মূল্য: ${euro(combinedTotal)}\n`
      : `Daten: ${activeDates.map(d => formatDateHeading(d, false)).join(", ")}\nBestellungen: ${combinedSummary.orderCount} · Gesamt: ${euro(combinedTotal)}\n`;
    const body = formatShoppingText(combinedSummary, locale);
    try {
      await navigator.clipboard.writeText(`${header}\n${body}`);
      notify(bn ? "দিনভিত্তিক সারাংশ ও উপকরণের তালিকা কপি হয়েছে।" : "Tagesübersicht & Zutatenliste kopiert.");
    } catch {
      notify(bn ? "কপি করা যায়নি।" : "Kopieren fehlgeschlagen.");
    }
  };

  return (
    <section className="data-card admin-tool">
      <div className="board-head">
        <h2 style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <CalendarDays size={18} />
          {bn ? "দিনভিত্তিক অর্ডার সারাংশ ও উপকরণ তালিকা" : "Tagesübersicht & Zutatenliste"}
        </h2>
        <span>{groupedByDate.length} {bn ? "দিন" : "Tage"}</span>
      </div>
      <p>
        {bn
          ? "প্রতিদিনের অর্ডার ও খাবারের পরিমাণ দেখুন। এক বা একাধিক তারিখ বেছে নিলে মোট অর্ডার সারাংশ ও প্রয়োজনীয় উপকরণের বিস্তারিত তালিকা একসাথে তৈরি হবে।"
          : "Sehen Sie Bestellungen und Mengen pro Tag. Wählen Sie ein oder mehrere Daten für eine kombinierte Gesamt- und Zutatenliste."}
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between", margin: "12px 0" }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
          <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.84rem", cursor: "pointer" }}>
            <input type="checkbox" checked={includeCompleted} onChange={e => setIncludeCompleted(e.target.checked)} />
            {bn ? "সম্পন্ন অর্ডারও দেখান" : "Abgeschlossene einschließen"}
          </label>
          {selectedDates.length > 0 && (
            <button type="button" className="button admin-secondary" onClick={() => setSelectedDates([])}>
              {bn ? "সব তারিখ" : "Alle Daten"}
            </button>
          )}
        </div>
        <button type="button" className="button button-dark" onClick={() => void copyCombined()} disabled={combinedOrders.length === 0}>
          <ClipboardCopy size={15} />
          {bn ? "সারাংশ ও উপকরণ কপি" : "Übersicht & Zutaten kopieren"}
        </button>
      </div>

      {groupedByDate.length === 0 ? (
        <p className="data-empty">
          {bn ? "দেখানোর মতো কোনো অর্ডার নেই।" : "Keine Bestellungen vorhanden."}
        </p>
      ) : (
        <>
          {/* Day-wise Cards */}
          <div style={{ display: "grid", gap: 12, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))", marginBottom: 16 }}>
            {groupedByDate.map(([dateKey, dayOrders]) => {
              const daySummary = buildShoppingList(dayOrders);
              const dayRevenue = dayOrders.reduce((s, o) => s + o.total, 0);
              const isSelected = activeDates.includes(dateKey);
              return (
                <div
                  key={dateKey}
                  style={{
                    border: isSelected ? "2px solid #14532d" : "1px solid #e7e5e4",
                    borderRadius: 12,
                    padding: 12,
                    background: isSelected ? "#f0fdf4" : "#fff",
                  }}
                >
                  <label style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, cursor: "pointer", marginBottom: 8 }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 8, fontWeight: 700, fontSize: "0.9rem" }}>
                      <input type="checkbox" checked={isSelected} onChange={() => toggleDate(dateKey)} />
                      {formatDateHeading(dateKey, bn)}
                    </span>
                    <b style={{ color: "#14532d", fontSize: "0.86rem" }}>{euro(dayRevenue)}</b>
                  </label>
                  <small style={{ display: "block", color: "#57534e", marginBottom: 6 }}>
                    {dayOrders.length} {bn ? "টি অর্ডার" : "Best."} · ≈{daySummary.totalPortions} {bn ? "জন" : "Port."}
                  </small>
                  <div style={{ display: "grid", gap: 4, fontSize: "0.83rem" }}>
                    {daySummary.dishes.map(d => (
                      <div key={d.key} style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                        <span>{bn ? d.nameBn : d.nameDe}</span>
                        <b>{d.quantity} {bn ? d.unitBn : d.unitDe}</b>
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Multi-date Combined Summary & Detailed Ingredients */}
          <div style={{ border: "1px solid #d6d3d1", borderRadius: 14, padding: 14, background: "#faf8f5" }}>
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 8, marginBottom: 12 }}>
              <h3 style={{ margin: 0, fontSize: "0.98rem", display: "inline-flex", alignItems: "center", gap: 6, color: "#14532d" }}>
                <Layers size={16} />
                {bn
                  ? `নির্বাচিত ${activeDates.length} দিনের মোট সারাংশ (${combinedSummary.orderCount}টি অর্ডার)`
                  : `Kombinierte Übersicht: ${activeDates.length} Tag(e) (${combinedSummary.orderCount} Best.)`}
              </h3>
              <strong style={{ fontSize: "1rem", color: "#14532d" }}>{euro(combinedTotal)}</strong>
            </div>

            <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(230px, 1fr))" }}>
              <div>
                <b style={{ fontSize: "0.84rem", display: "block", marginBottom: 6 }}>
                  {bn ? "মোট খাবার (Products)" : "Gesamtprodukte"}
                </b>
                <div style={{ display: "grid", gap: 4, fontSize: "0.83rem" }}>
                  {combinedSummary.dishes.map(d => (
                    <div key={d.key} style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                      <span>{bn ? d.nameBn : d.nameDe}</span>
                      <b>{d.quantity} {bn ? d.unitBn : d.unitDe}</b>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <b style={{ fontSize: "0.84rem", display: "block", marginBottom: 6 }}>
                  {bn ? "বিস্তারিত উপকরণ (Ingredients)" : "Zutaten im Detail"}
                </b>
                <div style={{ display: "grid", gap: 4, fontSize: "0.83rem" }}>
                  {combinedSummary.ingredients.map(i => (
                    <div key={i.id} style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                      <span>{bn ? i.nameBn : i.nameDe}</span>
                      <b>{i.quantity} {bn ? i.unitBn : i.unitDe}</b>
                    </div>
                  ))}
                </div>
              </div>

              <div>
                <b style={{ fontSize: "0.84rem", display: "block", marginBottom: 6 }}>
                  {bn ? "ওয়ান-টাইম ও প্যাকিং" : "Einweg & Verpackung"}
                </b>
                <div style={{ display: "grid", gap: 4, fontSize: "0.83rem" }}>
                  {combinedSummary.packing.map(p => (
                    <div key={p.id} style={{ display: "flex", justifyContent: "space-between", gap: 6 }}>
                      <span>{bn ? p.nameBn : p.nameDe}</span>
                      <b>{p.quantity} {bn ? p.unitBn : p.unitDe}</b>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </>
      )}
    </section>
  );
}
