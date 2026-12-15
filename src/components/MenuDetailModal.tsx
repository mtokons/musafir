"use client";

import { useEffect, useState } from "react";
import { Plus, ShoppingBag, X } from "lucide-react";
import { useApp } from "../context";
import type { MenuBookItem } from "../lib/menu-book";
import { menuProductId } from "../lib/menu-products";

export function MenuDetailModal({ item, onClose }: { item: MenuBookItem; onClose: () => void }) {
  const { locale, dishes, addToCart } = useApp();
  const bn = locale === "bn";
  const [quantity, setQuantity] = useState(1);
  const dish = dishes.find(candidate => candidate.id === menuProductId(item.id));
  const available = Boolean(dish?.available && dish.availability !== "out_of_stock");
  const minimum = dish?.minQuantity ?? 1;

  useEffect(() => {
    setQuantity(minimum);
  }, [minimum, item.id]);

  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);

  const add = () => {
    if (!dish || !available) return;
    addToCart(dish, [], Math.max(quantity, minimum));
  };

  return (
    <div className="menu-detail-backdrop" role="presentation" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <article className="menu-detail-modal" role="dialog" aria-modal="true" aria-label={item.name[locale]}>
        <button type="button" className="menu-detail-close" onClick={onClose} aria-label={bn ? "বন্ধ করুন" : "Schließen"}><X size={20} /></button>
        <div className="menu-detail-photo"><img src={item.image} alt={item.name[locale]} /></div>
        <div className="menu-detail-copy">
          <span className="section-kicker">MUSAFIR · {bn ? "খাবারের বিস্তারিত" : "Gerichtdetails"}</span>
          <h2>{item.name[locale]}</h2>
          <p className="menu-detail-lead">{item.description[locale]}</p>
          <div className="menu-detail-columns">
            <section><h3>{bn ? "উপকরণ" : "Zutaten"}</h3><p>{item.ingredients[locale]}</p></section>
            <section><h3>{bn ? "ইতিহাস ও প্রসঙ্গ" : "Geschichte & Bedeutung"}</h3><p>{item.history[locale]}</p></section>
          </div>
          {dish && <div className="menu-detail-price">
            <strong>{dish.basePrice + dish.fee > 0 ? `€${(dish.basePrice + dish.fee).toFixed(2)}` : (bn ? "দাম পরে" : "Preis folgt")}</strong>
            <span>{dish.unit ? `/ ${dish.unit[locale]}` : bn ? "/ পরিবেশন" : "/ Portion"}{minimum > 1 ? ` · ${bn ? "মিনিমাম" : "min."} ${minimum}` : ""}</span>
          </div>}
          {dish && available && <div className="menu-detail-actions">
            <label>{bn ? "পরিমাণ" : "Menge"}<input type="number" min={minimum} max={99} value={quantity} onChange={event => setQuantity(Math.max(minimum, Number(event.target.value) || minimum))} /></label>
            <button type="button" className="button button-dark" onClick={add}><ShoppingBag size={17} />{bn ? "কার্টে যোগ করুন" : "Zum Warenkorb"}<Plus size={16} /></button>
          </div>}
          {(!dish || !available) && <p className="menu-detail-unavailable">{bn ? "এই পদটিতে এখন অর্ডার নেওয়া হচ্ছে না।" : "Für dieses Gericht werden derzeit keine Bestellungen angenommen."}</p>}
        </div>
      </article>
    </div>
  );
}
