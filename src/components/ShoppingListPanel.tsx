"use client";

import { useMemo, useState } from "react";
import { Check, ClipboardCopy, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { useApp } from "../context";
import { buildShoppingList, formatShoppingText } from "../lib/shopping-list";

interface ExtraItem {
  id: string;
  label: string;
  qty: string;
}

export function ShoppingListPanel({ notify }: { notify: (message: string) => void }) {
  const { locale, orders } = useApp();
  const bn = locale === "bn";
  const [scope, setScope] = useState<"pending" | "active">("active");
  const [checked, setChecked] = useState<Record<string, boolean>>({});
  const [extras, setExtras] = useState<ExtraItem[]>([]);
  const [extraLabel, setExtraLabel] = useState("");
  const [extraQty, setExtraQty] = useState("1");

  const filteredOrders = useMemo(() => {
    return orders.filter(order => {
      if (scope === "pending") return order.status === "pending";
      return ["pending", "accepted", "preparing"].includes(order.status);
    });
  }, [orders, scope]);

  const summary = useMemo(() => buildShoppingList(filteredOrders), [filteredOrders]);

  const toggleCheck = (id: string) => {
    setChecked(prev => ({ ...prev, [id]: !prev[id] }));
  };

  const addExtra = () => {
    if (!extraLabel.trim()) return;
    setExtras(prev => [...prev, { id: `extra-${Date.now()}`, label: extraLabel.trim(), qty: extraQty.trim() || "1" }]);
    setExtraLabel("");
    setExtraQty("1");
  };

  const copyList = async () => {
    let text = formatShoppingText(summary, locale);
    if (extras.length) {
      text += `\n\n${bn ? "▸ অতিরিক্ত (Extra):" : "▸ Zusätzlich:"}\n` + extras.map(e => `  [ ] ${e.label} — ${e.qty}`).join("\n");
    }
    try {
      await navigator.clipboard.writeText(text);
      notify(bn ? "বাজারের তালিকা কপি হয়েছে—WhatsApp বা নোটে পেস্ট করুন।" : "Einkaufsliste kopiert.");
    } catch {
      notify(bn ? "কপি করা যায়নি।" : "Kopieren fehlgeschlagen.");
    }
  };

  return (
    <section className="data-card admin-tool shopping-list-panel">
      <div className="board-head">
        <h2 style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
          <ShoppingCart size={18} />
          {bn ? "পেন্ডিং অর্ডার বাজারের ও প্যাকিং তালিকা" : "Einkaufs- & Verpackungsliste (Offene Bestellungen)"}
        </h2>
        <span>{summary.orderCount} {bn ? "অর্ডার" : "Best."}</span>
      </div>
      <p>
        {bn
          ? "পেন্ডিং/চলমান অর্ডার অনুযায়ী প্রয়োজনীয় মাংস, রুটি, সালাদ, ওয়ান-টাইম প্লেট, গ্লাস এবং প্যাকিং সামগ্রীর হিসাব (যেমন: ১ কেজি মুরগি = ৮টি রুটি, সালাদ, ৪টি ওয়ান-টাইম প্লেট ও ৪টি গ্লাস)।"
          : "Automatische Bedarfsliste für Zutaten, Einwegteller, Becher und Verpackung aus allen offenen Bestellungen (z. B. 1 kg Hähnchen = 8 Ruti, Salat, 4 Teller, 4 Becher)."}
      </p>

      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", justifyContent: "space-between", margin: "12px 0" }}>
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button
            type="button"
            className={`button ${scope === "active" ? "button-dark" : "admin-secondary"}`}
            onClick={() => setScope("active")}
          >
            {bn ? "সব চলমান অর্ডার" : "Alle aktiven"}
          </button>
          <button
            type="button"
            className={`button ${scope === "pending" ? "button-dark" : "admin-secondary"}`}
            onClick={() => setScope("pending")}
          >
            {bn ? "শুধু পেন্ডিং" : "Nur ausstehend"}
          </button>
        </div>
        <button type="button" className="button button-dark" onClick={() => void copyList()} disabled={summary.orderCount === 0}>
          <ClipboardCopy size={15} />
          {bn ? "তালিকা কপি করুন" : "Liste kopieren"}
        </button>
      </div>

      {summary.orderCount === 0 ? (
        <p className="data-empty">
          {bn ? "এই মুহূর্তে কোনো পেন্ডিং অর্ডার নেই।" : "Derzeit keine offenen Bestellungen."}
        </p>
      ) : (
        <div style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(260px, 1fr))" }}>
          {/* Ingredients */}
          <div style={{ border: "1px solid #e7e5e4", borderRadius: 12, padding: 14, background: "#faf8f5" }}>
            <h3 style={{ margin: "0 0 10px", fontSize: "0.95rem", color: "#14532d" }}>
              {bn ? "১. খাবারের উপকরণ (Ingredients)" : "1. Zutaten"}
            </h3>
            <div style={{ display: "grid", gap: 6 }}>
              {summary.ingredients.map(item => (
                <label key={item.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: "0.86rem", cursor: "pointer", textDecoration: checked[item.id] ? "line-through" : "none", opacity: checked[item.id] ? 0.55 : 1 }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <input type="checkbox" checked={Boolean(checked[item.id])} onChange={() => toggleCheck(item.id)} />
                    {bn ? item.nameBn : item.nameDe}
                  </span>
                  <b>{item.quantity} {bn ? item.unitBn : item.unitDe}</b>
                </label>
              ))}
            </div>
          </div>

          {/* Packing & Disposables */}
          <div style={{ border: "1px solid #e7e5e4", borderRadius: 12, padding: 14, background: "#faf8f5" }}>
            <h3 style={{ margin: "0 0 10px", fontSize: "0.95rem", color: "#14532d" }}>
              {bn ? "২. ওয়ান-টাইম ও প্যাকিং সামগ্রী" : "2. Einweg & Verpackung"}
            </h3>
            <div style={{ display: "grid", gap: 6 }}>
              {summary.packing.map(item => (
                <label key={item.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 8, fontSize: "0.86rem", cursor: "pointer", textDecoration: checked[item.id] ? "line-through" : "none", opacity: checked[item.id] ? 0.55 : 1 }}>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <input type="checkbox" checked={Boolean(checked[item.id])} onChange={() => toggleCheck(item.id)} />
                    {bn ? item.nameBn : item.nameDe}
                  </span>
                  <b>{item.quantity} {bn ? item.unitBn : item.unitDe}</b>
                </label>
              ))}
            </div>
          </div>

          {/* Dish Totals */}
          <div style={{ border: "1px solid #e7e5e4", borderRadius: 12, padding: 14, background: "#fff" }}>
            <h3 style={{ margin: "0 0 10px", fontSize: "0.95rem", color: "#1c1917" }}>
              {bn ? `৩. মোট অর্ডার সারাংশ (≈${summary.totalPortions} জন)` : `3. Bestellübersicht (≈${summary.totalPortions} Port.)`}
            </h3>
            <div style={{ display: "grid", gap: 6, fontSize: "0.86rem" }}>
              {summary.dishes.map(d => (
                <div key={d.key} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                  <span>{bn ? d.nameBn : d.nameDe}</span>
                  <b>{d.quantity} {bn ? d.unitBn : d.unitDe}</b>
                </div>
              ))}
            </div>
            {extras.length > 0 && (
              <div style={{ marginTop: 12, paddingTop: 10, borderTop: "1px solid #e7e5e4", display: "grid", gap: 6 }}>
                <small style={{ color: "#78716c" }}>{bn ? "অতিরিক্ত যোগ করা হয়েছে:" : "Manuell hinzugefügt:"}</small>
                {extras.map(ex => (
                  <div key={ex.id} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 6, fontSize: "0.85rem" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <Check size={13} color="#166534" />
                      {ex.label} — <b>{ex.qty}</b>
                    </span>
                    <button type="button" className="icon-danger" onClick={() => setExtras(prev => prev.filter(item => item.id !== ex.id))} aria-label="Remove">
                      <Trash2 size={13} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add Extra Manual Item */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 14, alignItems: "center" }}>
        <input
          value={extraLabel}
          onChange={e => setExtraLabel(e.target.value)}
          placeholder={bn ? "অতিরিক্ত কিছু যোগ করুন (যেমন: পানির বোতল, টিস্যু রোল)" : "Extra hinzufügen (z. B. Wasser, Alufolie)"}
          style={{ flex: "1 1 220px", padding: "8px 12px", borderRadius: 10, border: "1px solid #d6d3d1", fontSize: "0.85rem" }}
        />
        <input
          value={extraQty}
          onChange={e => setExtraQty(e.target.value)}
          placeholder={bn ? "পরিমাণ" : "Menge"}
          style={{ width: 90, padding: "8px 10px", borderRadius: 10, border: "1px solid #d6d3d1", fontSize: "0.85rem" }}
        />
        <button type="button" className="button admin-secondary" onClick={addExtra}>
          <Plus size={15} />
          {bn ? "যোগ করুন" : "Dazu"}
        </button>
      </div>
    </section>
  );
}
