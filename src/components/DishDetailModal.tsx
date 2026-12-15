"use client";

import { useEffect, useState } from "react";
import { Plus, ShoppingBag, X } from "lucide-react";
import type { Dish } from "../types";
import { useApp } from "../context";

export function DishDetailModal({ dish, locale, onClose, notify }: {
  dish: Dish;
  locale: "bn" | "de";
  onClose: () => void;
  notify: (message: string) => void;
}) {
  const { addToCart } = useApp();
  const bn = locale === "bn";
  const [quantity, setQuantity] = useState(dish.minQuantity ?? 1);
  useEffect(() => setQuantity(dish.minQuantity ?? 1), [dish.id, dish.minQuantity]);
  useEffect(() => {
    const close = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown", close);
  }, [onClose]);
  const add = () => {
    addToCart(dish, [], Math.max(quantity, dish.minQuantity ?? 1));
    notify(bn ? `${dish.title.bn} কার্টে যোগ হয়েছে` : `${dish.title.de} wurde hinzugefügt`);
  };
  return (
    <div className="menu-detail-backdrop" role="presentation" onMouseDown={event => event.target === event.currentTarget && onClose()}>
      <article className="menu-detail-modal" role="dialog" aria-modal="true" aria-label={dish.title[locale]}>
        <button type="button" className="menu-detail-close" onClick={onClose} aria-label={bn ? "বন্ধ করুন" : "Schließen"}><X size={20} /></button>
        <div className="menu-detail-photo"><img src={dish.image} alt={dish.title[locale]} /></div>
        <div className="menu-detail-copy">
          <span className="section-kicker">MUSAFIR · {bn ? "খাবারের বিস্তারিত" : "Gerichtdetails"}</span>
          <h2>{dish.title[locale]}</h2>
          <p className="menu-detail-lead">{dish.description[locale]}</p>
          <div className="menu-detail-columns">
            <section><h3>{bn ? "উপকরণ" : "Zutaten"}</h3><p>{dish.ingredients?.[locale] || (bn ? "বর্তমান উপকরণ তালিকা অ্যাডমিন পরে যোগ করবেন।" : "Die aktuelle Zutatenliste wird vom Admin ergänzt.")}</p></section>
            <section><h3>{bn ? "ইতিহাস ও প্রসঙ্গ" : "Geschichte & Bedeutung"}</h3><p>{dish.history[locale]}</p></section>
          </div>
          <div className="menu-detail-price"><strong>€{(dish.basePrice + dish.fee).toFixed(2)}</strong><span>{dish.unit ? `/ ${dish.unit[locale]}` : bn ? "/ পরিবেশন" : "/ Portion"}{dish.minQuantity ? ` · ${bn ? "মিনিমাম" : "min."} ${dish.minQuantity}` : ""}</span></div>
          {dish.available && <div className="menu-detail-actions">
            <label>{bn ? "পরিমাণ" : "Menge"}<input type="number" min={dish.minQuantity ?? 1} max={99} value={quantity} onChange={event => setQuantity(Math.max(dish.minQuantity ?? 1, Number(event.target.value) || (dish.minQuantity ?? 1)))} /></label>
            <button type="button" className="button button-dark" onClick={add}><ShoppingBag size={17} />{bn ? "কার্টে যোগ করুন" : "Zum Warenkorb"}<Plus size={16} /></button>
          </div>}
        </div>
      </article>
    </div>
  );
}
