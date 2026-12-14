"use client";

import { useState } from "react";
import { useApp } from "../context";
import { cookStatus } from "../lib/order-validation";
import { unitPriceCents } from "../lib/pricing";
import { formatRequestedFor } from "../lib/order-fulfilment";
import type { CookOrderStatus } from "../types";

export function SellerOrders() {
  const { user, locale, orders, updateCookOrderStatus } = useApp();
  const [error, setError] = useState("");
  const [updating, setUpdating] = useState<string | null>(null);
  if (!user || user.role !== "seller") return null;
  const bn = locale === "bn";
  const assigned = orders.filter(order => order.items.some(line => line.dish.sellerId === user.uid));
  const statuses: { value: CookOrderStatus; label: string }[] = [
    { value: "pending", label: bn ? "অপেক্ষমাণ" : "Ausstehend" },
    { value: "accepted", label: bn ? "গ্রহণ করা হয়েছে" : "Angenommen" },
    { value: "preparing", label: bn ? "রান্না হচ্ছে" : "In Zubereitung" },
    { value: "ready", label: bn ? "প্রস্তুত" : "Bereit" },
    { value: "completed", label: bn ? "সম্পন্ন" : "Abgeschlossen" },
    { value: "cancelled", label: bn ? "বাতিল" : "Storniert" },
  ];
  return <section className="wish-mini">
    <div className="board-head"><h2>{bn ? "আপনার অর্ডার" : "Ihre Bestellungen"}</h2><span>{assigned.length}</span></div>
    {error && <p className="form-error" role="alert">{error}</p>}
    {assigned.length === 0 && <p className="data-empty">{bn ? "এখনো আপনার কোনো অর্ডার নেই।" : "Noch keine Bestellungen für Ihre Küche."}</p>}
    {assigned.map(order => {
      const ownLines = order.items.filter(line => line.dish.sellerId === user.uid);
      const ownTotal = ownLines.reduce((sum, line) => sum + unitPriceCents(line) * line.quantity, 0);
      return <article className="cook-order-card" key={order.id}>
        <div className="seller-order"><div><b>{order.code} · €{(ownTotal / 100).toFixed(2)}</b><small>{order.buyerName} · {order.buyerPhone || "—"}</small><small>{order.fulfilment === "pickup" ? (bn ? "পিকআপ" : "Abholung") : (bn ? "ডেলিভারি" : "Lieferung")}</small></div>
          <label><span className="sr-only">{bn ? "আপনার পদের অবস্থা" : "Status Ihrer Gerichte"}</span><select value={cookStatus(order, user.uid)} disabled={updating === order.id} onChange={async event => {
            setUpdating(order.id); setError("");
            try { await updateCookOrderStatus(order.id, event.target.value as CookOrderStatus); }
            catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update order status."); }
            finally { setUpdating(null); }
          }}>{statuses.map(status => <option value={status.value} key={status.value}>{status.label}</option>)}</select></label>
        </div>
        {order.requestedFor && <p className="order-note">{bn ? "পছন্দের সময় (নিশ্চিত নয়)" : "Wunschtermin (nicht bestätigt)"}: {formatRequestedFor(order.requestedFor)}</p>}
        {ownLines.map((line, index) => <div className="cook-order-line" key={`${line.dish.id}-${index}`}><div><b>{line.quantity} × {line.dish.title[locale]}</b>{line.variant && <small>{line.variant.name[locale]} · €{line.variant.price.toFixed(2)}</small>}{line.dish.tradition?.[locale] && <small className="tradition-text">{line.dish.tradition[locale]}</small>}{line.addons.map(addon => <small key={addon.id}>+ {addon.name[locale]} (€{addon.price.toFixed(2)} / {bn ? "পরিবেশন" : "Portion"})</small>)}</div><strong>€{(unitPriceCents(line) * line.quantity / 100).toFixed(2)}</strong></div>)}
        {order.note && <p className="order-note">{bn ? "বিশেষ নির্দেশনা" : "Besondere Hinweise"}: {order.note}</p>}
      </article>;
    })}
  </section>;
}
