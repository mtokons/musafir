"use client";

import { ArrowRight, BookOpen, Truck } from "lucide-react";
import type { Locale } from "../types";
import { specialItems } from "../lib/menu-book";
import { menuItemPrice } from "../lib/menu-products";
import { useApp } from "../context";

export function PromoTicker({ locale, onOpen }: { locale: Locale; onOpen: () => void }) {
  const items = locale === "bn"
    ? ["স্পেশাল: গরু · মুরগি · হাঁস ভুনা", "রুটি + সালাদ একদম ফ্রি!", "৬০€+ অর্ডারে ফ্রি ডেলিভারি", "নতুন মেনু বুক—পাতা উল্টে দেখুন", "PDF মেনু ডাউনলোড করে বন্ধুদের পাঠান"]
    : ["Spezial: Rind · Hähnchen · Ente Bhuna", "Ruti + Salat gratis!", "Gratis-Lieferung ab 60 €", "Neues Menübuch zum Blättern", "PDF-Menü herunterladen & teilen"];
  return (
    <button type="button" className="promo-ticker" onClick={onOpen} aria-label={locale === "bn" ? "মেনু বুক খুলুন" : "Menübuch öffnen"}>
      <span className="ticker-track">
        {[...items, ...items].map((item, index) => <span key={index} aria-hidden={index >= items.length}>✦ {item}</span>)}
      </span>
    </button>
  );
}

export function SpecialSpotlight({ locale, onOpen }: { locale: Locale; onOpen: () => void }) {
  const bn = locale === "bn";
  const { dishes } = useApp();
  return (
    <section className="spotlight" aria-labelledby="spotlight-title">
      <div className="spotlight-glow" aria-hidden="true" />
      <div className="spotlight-head">
        <span className="spotlight-kicker">★ {bn ? "স্পেশাল ভুনা উৎসব" : "Bhuna-Spezial"} ★</span>
        <h2 id="spotlight-title">{bn ? "রুটি-মাংসের চ্যাম্পিয়ন হতে হবে!" : "Werde Ruti-&-Fleisch-Champion!"}</h2>
        <p>{bn ? "গরু, মুরগি বা হাঁস ভুনা—মিনিমাম ২ কেজি অর্ডারে সাথে রুটি আর সালাদ একদম ফ্রি!" : "Rind, Hähnchen oder Ente – ab 2 kg gibt’s Ruti und Salat gratis dazu!"}</p>
      </div>
      <div className="spotlight-grid">
        {specialItems.map(item => (
          <article className="spot-card" key={item.id}>
            <div className="spot-photo">
              <img src={item.image} alt={item.name[locale]} loading="lazy" />
              <span className="spot-free"><b>{bn ? "ফ্রি" : "GRATIS"}</b><small>{bn ? "রুটি + সালাদ" : "Ruti + Salat"}</small></span>
            </div>
            <div className="spot-body">
              <h3>{item.name[locale]}</h3>
              <p>{item.description[locale]}</p>
              {(() => { const live = menuItemPrice(dishes, item.id); return <b className="spot-price">{live ? `€${live.price.toFixed(2)} / ${live.unit?.[locale] ?? (bn ? "কেজি" : "kg")}` : (bn ? "দাম জানতে যোগাযোগ করুন" : "Preis auf Anfrage")}</b>; })()}
              <div className="spot-chips">
                <span>{bn ? "মিনিমাম ২ কেজি" : "ab 2 kg"}</span>
                <span className="chip-free">+ {bn ? "রুটি" : "Ruti"}</span>
                <span className="chip-free">+ {bn ? "সালাদ" : "Salat"}</span>
              </div>
            </div>
          </article>
        ))}
      </div>
      <div className="spotlight-foot">
        <span className="delivery-pill"><Truck size={20} />{bn ? "৬০€+ অর্ডারে ফ্রি ডেলিভারি" : "Gratis-Lieferung ab 60 €"}</span>
        <button type="button" onClick={onOpen}><BookOpen size={19} />{bn ? "পুরো মেনু বুক দেখুন" : "Ganzes Menübuch ansehen"}<ArrowRight size={18} /></button>
      </div>
    </section>
  );
}
