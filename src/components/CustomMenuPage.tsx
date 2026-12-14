"use client";

import { useState } from "react";
import { ArrowRight, Plus, ShoppingBag } from "lucide-react";
import { useApp } from "../context";
import { cartTotalCents, unitPriceCents } from "../lib/pricing";
import { dishAvailability } from "../lib/dish-availability";
import type { CartLine } from "../types";

const euro = (cents: number) => `€${(cents / 100).toFixed(2)}`;

export function CustomMenuPage({ onCart, onWishlist, notify }: {
  onCart: () => void;
  onWishlist: () => void;
  notify: (message: string) => void;
}) {
  const { locale, dishes, addToCart } = useApp();
  const [lines, setLines] = useState<CartLine[]>([]);
  const [error, setError] = useState("");
  const bn = locale === "bn";
  const changeQuantity = (dishId: string, value: number) => {
    if (!Number.isInteger(value) || value < 0 || value > 99) return;
    const dish = dishes.find(item => item.id === dishId && item.available && dishAvailability(item) === "available");
    if (!dish) return;
    setLines(current => {
      const existing = current.find(line => line.dish.id === dishId);
      if (value === 0) return current.filter(line => line.dish.id !== dishId);
      return existing
        ? current.map(line => line.dish.id === dishId ? { ...line, quantity: value } : line)
        : [...current, { dish, addons: [], quantity: value, ...(dish.variants?.[0] ? { variant: dish.variants[0] } : {}) }];
    });
  };
  const toggleAddon = (dishId: string, addonId: string) => {
    setLines(current => current.map(line => {
      if (line.dish.id !== dishId) return line;
      const addon = line.dish.addons.find(item => item.id === addonId);
      if (!addon) return line;
      return { ...line, addons: line.addons.some(item => item.id === addonId)
        ? line.addons.filter(item => item.id !== addonId)
        : [...line.addons, addon] };
    }));
  };
  const addSelection = () => {
    if (lines.some(line => !dishes.some(dish => dish.id === line.dish.id && dish.available && dishAvailability(dish) === "available"
      && (dish.variants ? dish.variants.some(option => option.id === line.variant?.id) : !line.variant)))) {
      setError(bn ? "কোনো একটি পদ এখন পাওয়া যাচ্ছে না। বাছাই সরিয়ে আবার চেষ্টা করুন।" : "Ein Gericht ist nicht mehr verfügbar. Bitte entfernen Sie es aus Ihrer Auswahl.");
      return;
    }
    setError("");
    lines.forEach(line => addToCart(line.dish, line.addons, line.quantity, line.variant?.id));
    setLines([]);
    notify(bn ? "আপনার মেনু কার্টে যোগ হয়েছে।" : "Ihr Menü wurde zum Warenkorb hinzugefügt.");
    onCart();
  };

  return <main className="interior-page custom-page">
    <div className="interior-heading">
      <span className="section-kicker">MAKE IT YOURS · নিজের মতো করে</span>
      <h1>{bn ? "সাজিয়ে নিন নিজের মেনু" : "Stellen Sie Ihr Menü zusammen"}</h1>
      <p>{bn ? "প্রতিটি পদের নিজস্ব দাম। পছন্দের পরিমাণ ও অতিরিক্ত খাবার বেছে নিন—মোট দাম সঙ্গে সঙ্গেই দেখুন।" : "Jedes Gericht hat seinen eigenen Preis. Wählen Sie Mengen und Extras und sehen Sie den Gesamtpreis sofort."}</p>
    </div>
    <div className="custom-layout">
      <div className="custom-list">
        {dishes.filter(dish => dish.available && dishAvailability(dish) === "available").map(dish => {
          const line = lines.find(item => item.dish.id === dish.id);
          const base = Math.round(dish.basePrice * 100) + Math.round(dish.fee * 100);
          return <article className="custom-item" key={dish.id}>
            <img src={dish.image} alt="" />
            <div className="custom-item-body">
              <span className="custom-category">{dish.variants ? (bn ? "কুকের চমক" : "Überraschung der Küche") : dish.tradition?.[locale] || (bn ? "রেসিপির ধারা উল্লেখ নেই" : "Rezepttradition nicht angegeben")}</span>
              <h2>{dish.title[locale]}</h2><p>{dish.description[locale]}</p>
              <strong>{euro(line?.variant ? Math.round(line.variant.price * 100) : base)} <small>/ {bn ? "পরিবেশন" : "Portion"}</small></strong>
              {line && dish.variants && <><label className="variant-select">{bn ? "বক্সের বাজেট" : "Box-Budget"}<select value={line.variant?.id ?? ""} onChange={event => {
                const variant = dish.variants?.find(option => option.id === event.target.value);
                if (variant) setLines(current => current.map(item => item.dish.id === dish.id ? { ...item, variant } : item));
              }}>{dish.variants.map(option => <option key={option.id} value={option.id}>{option.name[locale]} · {euro(Math.round(option.price * 100))}</option>)}</select></label><p className="allergy-notice">{dish.taste[locale]}</p></>}
              {line && dish.addons.length > 0 && <div className="custom-extras">
                {dish.addons.map(addon => <label key={addon.id}><input type="checkbox" checked={line.addons.some(item => item.id === addon.id)} onChange={() => toggleAddon(dish.id, addon.id)} /> {addon.name[locale]} <b>+{euro(Math.round(addon.price * 100))}</b></label>)}
              </div>}
            </div>
            <label className="custom-quantity"><span>{bn ? "পরিমাণ" : "Menge"}</span><input type="number" min="0" max="99" value={line?.quantity ?? 0} onChange={event => changeQuantity(dish.id, Number(event.target.value))} aria-label={`${dish.title[locale]} ${dish.tradition?.[locale] || ""} ${bn ? "পরিমাণ" : "Menge"}`} /></label>
          </article>;
        })}
        <div className="off-menu"><div><b>{bn ? "পছন্দের পদটি মেনুতে নেই?" : "Ihr Wunschgericht fehlt?"}</b><p>{bn ? "বিশেষ খাবারের অনুরোধ পাঠান। পরিমাণ ও প্রস্তুতি অনুযায়ী দাম পরে জানানো হবে।" : "Senden Sie einen Sonderwunsch. Den Preis teilen wir nach Klärung von Menge und Zubereitung mit."}</p></div><button onClick={onWishlist}>{bn ? "অনুরোধ করুন" : "Wunsch senden"} <ArrowRight size={15} /></button></div>
      </div>
      <aside className="custom-summary">
        <span className="section-kicker">YOUR SELECTION</span>
        <h2>{bn ? "আপনার বাছাই" : "Ihre Auswahl"}</h2>
        {lines.length === 0 ? <p>{bn ? "পছন্দের খাবারের পরিমাণ বেছে নিন।" : "Wählen Sie Ihre Gerichte und Mengen."}</p> : lines.map(line => <div className="summary-line" key={line.dish.id}>
          <div><b>{line.quantity} × {line.dish.title[locale]}</b>{line.variant && <small>{line.variant.name[locale]} · {euro(Math.round(line.variant.price * 100))}</small>}{line.dish.tradition?.[locale] && <small>{line.dish.tradition[locale]}</small>}<small>{euro(unitPriceCents(line))} / {bn ? "পরিবেশন" : "Portion"}</small>{line.addons.map(addon => <small key={addon.id}>+ {addon.name[locale]} {euro(Math.round(addon.price * 100))}</small>)}</div>
          <strong>{euro(unitPriceCents(line) * line.quantity)}</strong>
          <button type="button" className="summary-remove" onClick={() => { setLines(current => current.filter(item => item.dish.id !== line.dish.id)); setError(""); }} aria-label={`${bn ? "সরান" : "Entfernen"} ${line.dish.title[locale]}`}>×</button>
        </div>)}
        <div className="total-row"><span>{bn ? "মোট" : "Gesamt"}</span><b>{euro(cartTotalCents(lines))}</b></div>
        <p>{bn ? "অনলাইনে পেমেন্ট নেই। ডেলিভারির ব্যবস্থা ও সম্ভাব্য খরচ পরে জানানো হবে।" : "Keine Online-Zahlung. Lieferung und mögliche Kosten werden persönlich abgestimmt."}</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-dark wide-button" disabled={!lines.length} onClick={addSelection}><ShoppingBag size={16} />{bn ? "কার্টে যোগ করুন" : "Zum Warenkorb"}<Plus size={15} /></button>
      </aside>
    </div>
  </main>;
}
