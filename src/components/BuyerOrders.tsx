"use client";

import { ArrowRight, PackageCheck } from "lucide-react";
import { useApp } from "../context";
import { unitPriceCents } from "../lib/pricing";
import { cookStatus } from "../lib/order-validation";
import { deliveryStatusLabel, formatRequestedFor } from "../lib/order-fulfilment";

export function BuyerOrders({ onLogin, onMenu }: { onLogin: () => void; onMenu: () => void }) {
  const { user, locale, orders } = useApp();
  const bn = locale === "bn";
  if (!user || user.role !== "buyer") return <main className="access-wrap"><div className="access-card">
    <span className="access-icon"><PackageCheck size={23} /></span><h1>{bn ? "আমার অর্ডার" : "Meine Bestellungen"}</h1>
    <p>{bn ? "আপনার অর্ডার দেখতে ক্রেতা অ্যাকাউন্টে প্রবেশ করুন।" : "Melden Sie sich mit Ihrem Mitgliedskonto an, um Ihre Bestellungen zu sehen."}</p>
    <button className="button button-dark" onClick={onLogin}>{bn ? "প্রবেশ করুন" : "Anmelden"}<ArrowRight size={16} /></button>
  </div></main>;
  const ownOrders = orders.filter(order => order.buyerId === user.uid).slice().sort((a, b) => b.date.localeCompare(a.date));
  const statusText: Record<string, string> = bn
    ? { pending: "অপেক্ষমাণ", accepted: "গ্রহণ করা হয়েছে", preparing: "রান্না হচ্ছে", ready: "প্রস্তুত", completed: "সম্পন্ন", cancelled: "বাতিল" }
    : { pending: "Ausstehend", accepted: "Angenommen", preparing: "In Zubereitung", ready: "Bereit", completed: "Abgeschlossen", cancelled: "Storniert" };
  return <main className="interior-page buyer-orders"><div className="interior-heading">
    <span className="section-kicker">YOUR COMMUNITY TABLE</span><h1>{bn ? "আমার অর্ডার" : "Meine Bestellungen"}</h1>
    <p>{bn ? "আপনার অর্ডারের বিস্তারিত ও সর্বশেষ অবস্থা এখানে দেখুন।" : "Hier finden Sie Details und den aktuellen Status Ihrer Bestellungen."}</p>
  </div>
    {!ownOrders.length ? <div className="orders-empty"><PackageCheck size={30} /><h2>{bn ? "এখনো কোনো অর্ডার নেই" : "Noch keine Bestellungen"}</h2><p>{bn ? "পছন্দের খাবার খুঁজে আপনার প্রথম মেনু সাজান।" : "Entdecken Sie Ihr erstes Lieblingsgericht."}</p><button className="button button-dark" onClick={onMenu}>{bn ? "মেনু দেখুন" : "Speisekarte ansehen"}<ArrowRight size={16} /></button></div>
      : ownOrders.map(order => <article className="buyer-order" key={order.id}>
        <div className="buyer-order-header"><div><span className="section-kicker">{bn ? "অর্ডার" : "BESTELLUNG"}</span><h2>{order.code}</h2><small>{new Date(order.date).toLocaleDateString(locale === "bn" ? "bn-BD" : "de-DE")}</small></div><span className="order-status">{statusText[order.status] || order.status}</span></div>
        {order.items.map((line, index) => <div className="buyer-order-line" key={`${line.dish.id}-${index}`}><div><b>{line.quantity} × {line.dish.title[locale]}</b>{line.variant && <small>{line.variant.name[locale]} · €{line.variant.price.toFixed(2)}</small>}{line.dish.tradition?.[locale] && <small className="tradition-text">{line.dish.tradition[locale]}</small>}{line.addons.map(addon => <small key={addon.id}>+ {addon.name[locale]} (€{addon.price.toFixed(2)})</small>)}<small>{statusText[cookStatus(order, line.dish.sellerId)] || cookStatus(order, line.dish.sellerId)}</small></div><strong>€{(unitPriceCents(line) * line.quantity / 100).toFixed(2)}</strong></div>)}
        <div className="buyer-order-footer"><span>{order.fulfilment === "pickup" ? (bn ? "পিকআপ" : "Abholung") : (bn ? "ডেলিভারি" : "Lieferung")} · {bn ? "পেমেন্ট" : "Zahlung"}: {order.payment}</span><b>{bn ? "মোট" : "Gesamt"} €{order.total.toFixed(2)}</b></div>
        <p className="order-note">{bn ? "ফোনে নিশ্চিতকরণ" : "Telefonische Bestätigung"}: {order.status === "pending" ? (bn ? "প্রতীক্ষমাণ — নম্বর দিয়ে যোগাযোগ করা হবে" : "Ausstehend — wir melden uns telefonisch") : order.status === "cancelled" ? (bn ? "বাতিল" : "Storniert") : (bn ? "গ্রহণ করা হয়েছে" : "Bestätigt")}</p>
        {order.requestedFor && <p className="order-note">{bn ? "পছন্দের সময় (নিশ্চিত নয়)" : "Wunschtermin (nicht bestätigt)"}: {formatRequestedFor(order.requestedFor)}</p>}
        {order.fulfilment === "delivery" && <p className="order-note">{bn ? "ডেলিভারির অবস্থা" : "Lieferstatus"}: {deliveryStatusLabel(order.deliveryStatus ?? "awaiting_coordination", locale)} · {bn ? "প্রতিনিধির আপডেট, GPS নয়" : "Manuelles Update, kein GPS"}</p>}
        {order.note && <p className="order-note">{bn ? "নির্দেশনা" : "Hinweis"}: {order.note}</p>}
      </article>)}
  </main>;
}
