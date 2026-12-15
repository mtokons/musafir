"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { AlertTriangle, Check, Plus, RefreshCw, Trash2 } from "lucide-react";
import { useApp } from "../context";
import { banglaFonts, settingLimits } from "../lib/site-settings";
import { feeForFinalPrice, platformFeeFor } from "../lib/platform-fee";
import { menuBookProducts } from "../lib/menu-products";
import { availabilityLabel, dishAvailability, dishAvailabilityOptions } from "../lib/dish-availability";
import { productSales, orderPriceCheck } from "../lib/sales-report";
import type { CommunityOrder, Dish } from "../types";

const euro = (value: number) => `€${value.toFixed(2)}`;
const fontPreview = "ফ্রি! রুটি + সালাদ · স্পেশাল চ্যাম্পিয়ন · ক্ষুধা · সমুসা (সমুচা) · ১২৩";

export function AppearanceSettings() {
  const { locale, siteSettings, updateSiteSettings } = useApp();
  const bn = locale === "bn";
  const [font, setFont] = useState(siteSettings.banglaFont);
  const [banglaScale, setBanglaScale] = useState(siteSettings.banglaScale);
  const [pageScale, setPageScale] = useState(siteSettings.pageScale);
  const [emailRelayUrl, setEmailRelayUrl] = useState(siteSettings.emailRelayUrl);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => { setFont(siteSettings.banglaFont); setBanglaScale(siteSettings.banglaScale); setPageScale(siteSettings.pageScale); setEmailRelayUrl(siteSettings.emailRelayUrl); }, [siteSettings]);

  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try { await updateSiteSettings({ banglaFont: font, banglaScale, pageScale, emailRelayUrl }); setMessage(bn ? "সবার জন্য সংরক্ষিত হয়েছে।" : "Für alle gespeichert."); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not save."); }
    finally { setBusy(false); }
  }

  return <section className="data-card admin-tool">
    <div className="board-head"><h2>{bn ? "ফন্ট ও লেখার আকার" : "Schrift & Schriftgröße"}</h2><span>Aa</span></div>
    <p>{bn ? "শুধু ইউনিকোড বাংলা ফন্ট—সব ডিভাইসে বানান ঠিক থাকে। পরিবর্তন সব ভিজিটরের জন্য প্রযোজ্য।" : "Nur Unicode-Bangla-Schriften – korrekte Darstellung auf allen Geräten. Gilt für alle Besucher."}</p>
    <form className="admin-form" onSubmit={save}>
      <div className="font-options" role="radiogroup" aria-label={bn ? "বাংলা ফন্ট" : "Bangla-Schrift"}>
        {banglaFonts.map(option => <label key={option.id} className={`font-option ${font === option.id ? "selected" : ""}`}>
          <input type="radio" name="bangla-font" value={option.id} checked={font === option.id} onChange={() => setFont(option.id)} />
          <span className="font-sample" style={{ fontFamily: `"preview-${option.id}"` }}>{fontPreview}</span>
          <small>{option.label} · {option.license}</small>
          <style>{`@font-face{font-family:"preview-${option.id}";src:url("${option.files[400]}");font-display:swap;}`}</style>
        </label>)}
      </div>
      <label className="range-field">{bn ? "বাংলা লেখার আকার" : "Größe der Bangla-Schrift"} <b>{banglaScale}%</b>
        <input type="range" min={settingLimits.banglaScale.min} max={settingLimits.banglaScale.max} step={1} value={banglaScale} onChange={event => setBanglaScale(Number(event.target.value))} />
      </label>
      <label className="range-field">{bn ? "পুরো সাইটের আকার" : "Gesamtgröße der Seite"} <b>{pageScale}%</b>
        <input type="range" min={settingLimits.pageScale.min} max={settingLimits.pageScale.max} step={1} value={pageScale} onChange={event => setPageScale(Number(event.target.value))} />
      </label>
      <label>{bn ? "Gmail অর্ডার ইমেইল রিলে URL (ঐচ্ছিক)" : "Gmail-Bestell-E-Mail-Relay-URL (optional)"}
        <input type="url" value={emailRelayUrl} onChange={event => setEmailRelayUrl(event.target.value)} placeholder="https://script.google.com/macros/s/.../exec" />
      </label>
      <button className="button button-dark" disabled={busy}>{bn ? "সংরক্ষণ করুন" : "Speichern"}<Check size={15} /></button>
      {message && <p role="status">{message}</p>}
    </form>
  </section>;
}

export function PlatformFeeSettings() {
  const { locale, siteSettings, updateSiteSettings, applyFeeToAllDishes } = useApp();
  const bn = locale === "bn";
  const [percent, setPercent] = useState(String(siteSettings.feePercent));
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => setPercent(String(siteSettings.feePercent)), [siteSettings.feePercent]);
  return <section className="data-card admin-tool">
    <div className="board-head"><h2>{bn ? "প্ল্যাটফর্ম চার্জ" : "Plattformgebühr"}</h2><span>%</span></div>
    <p>{bn ? `প্রতিটি পণ্যের মূল দামের উপর স্বয়ংক্রিয়ভাবে ${siteSettings.feePercent}% যোগ হয়। চাইলে প্রতিটি পণ্যের চূড়ান্ত দাম নিচে নিজে ঠিক করতে পারবেন।` : `Auf jeden Grundpreis werden automatisch ${siteSettings.feePercent}% aufgeschlagen. Endpreise lassen sich unten einzeln anpassen.`}</p>
    <form className="expense-form" onSubmit={async event => {
      event.preventDefault(); setBusy(true); setMessage("");
      try { await updateSiteSettings({ feePercent: Number(percent) }); setMessage(bn ? "চার্জ সংরক্ষিত। নতুন পণ্যে প্রযোজ্য।" : "Gespeichert. Gilt für neue Produkte."); }
      catch (error) { setMessage(error instanceof Error ? error.message : "Could not save."); }
      finally { setBusy(false); }
    }}>
      <input aria-label={bn ? "চার্জ শতাংশ" : "Gebühr in Prozent"} type="number" min={settingLimits.feePercent.min} max={settingLimits.feePercent.max} step="0.5" value={percent} onChange={event => setPercent(event.target.value)} required />
      <button className="button button-dark" disabled={busy}>{bn ? "চার্জ সংরক্ষণ" : "Gebühr speichern"}<Check size={15} /></button>
    </form>
    <button type="button" className="button admin-secondary" disabled={busy} onClick={async () => {
      if (!window.confirm(bn ? `সব পণ্যের চার্জ ${siteSettings.feePercent}% এ রিসেট হবে (হাতে বসানো চূড়ান্ত দাম বাদ যাবে)। চালিয়ে যাবেন?` : `Alle Gebühren auf ${siteSettings.feePercent}% zurücksetzen (manuelle Endpreise gehen verloren)?`)) return;
      setBusy(true); setMessage("");
      try { const count = await applyFeeToAllDishes(); setMessage(bn ? `${count}টি পণ্যে প্রয়োগ হয়েছে।` : `Auf ${count} Produkte angewendet.`); }
      catch (error) { setMessage(error instanceof Error ? error.message : "Could not apply."); }
      finally { setBusy(false); }
    }}><RefreshCw size={15} />{bn ? `সব পণ্যে ${siteSettings.feePercent}% প্রয়োগ` : `${siteSettings.feePercent}% auf alle anwenden`}</button>
    {message && <p role="status">{message}</p>}
  </section>;
}

const productImages = [
  "/images/menu/goru-bhuna.jpg", "/images/menu/murgi-bhuna.jpg", "/images/menu/hash-bhuna.jpg", "/images/chicken-biryani.jpg",
  "/images/menu/chicken-khichuri.jpg", "/images/menu/plain-khichuri.jpg", "/images/menu/vegetable-khichuri.jpg",
  "/images/menu/beef-tehari.jpg", "/images/menu/singara.jpg", "/images/vegetable-samosa.jpg",
  "/images/menu/patties.jpg", "/images/menu/sandwich.jpg", "/images/menu/kalo-jam.jpg", "/images/paratha-dal.jpg",
  "/images/saffron-kheer.jpg", "/images/dal-puri.jpg",
];

export function ProductManager() {
  const { locale, user, dishes, siteSettings, addProduct } = useApp();
  const bn = locale === "bn";
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [nameBn, setNameBn] = useState(""); const [nameDe, setNameDe] = useState("");
  const [descBn, setDescBn] = useState(""); const [descDe, setDescDe] = useState("");
  const [ingredientsBn, setIngredientsBn] = useState(""); const [ingredientsDe, setIngredientsDe] = useState("");
  const [historyBn, setHistoryBn] = useState(""); const [historyDe, setHistoryDe] = useState("");
  const [category, setCategory] = useState<Dish["category"]>("curry");
  const [image, setImage] = useState(productImages[0]);
  const [base, setBase] = useState("");
  const [perKg, setPerKg] = useState(false);
  const missingMenuProducts = user ? menuBookProducts(user.uid).filter(product => !dishes.some(dish => dish.id === product.id)) : [];

  async function create(event: FormEvent) {
    event.preventDefault(); if (!user) return;
    const basePrice = Number(base);
    if (!Number.isFinite(basePrice) || basePrice <= 0) { setMessage(bn ? "সঠিক দাম লিখুন।" : "Bitte gültigen Preis eingeben."); return; }
    setBusy(true); setMessage("");
    try {
      await addProduct({
        id: `product-${Date.now()}`, title: { bn: nameBn.trim(), de: nameDe.trim() || nameBn.trim() },
        description: { bn: descBn.trim(), de: descDe.trim() || descBn.trim() },
        ingredients: { bn: ingredientsBn.trim(), de: ingredientsDe.trim() || ingredientsBn.trim() },
        history: { bn: historyBn.trim() || "মুসাফির ক্যাফের ঘরোয়া রান্না।", de: historyDe.trim() || "Hausgemacht vom Musafir Café." },
        taste: { bn: "ঝাল জানাতে অর্ডারের নোট লিখুন।", de: "Schärfewunsch bitte in der Notiz angeben." },
        category, spice: 2, image, basePrice, fee: platformFeeFor(basePrice, siteSettings.feePercent),
        prep: { bn: "অর্ডারের পর সময় জানানো হবে", de: "Termin nach Absprache" },
        sellerId: user.uid, alias: "Musafir Kitchen", addons: [], available: true, availability: "available",
        ...(perKg ? { minQuantity: 2, unit: { bn: "কেজি", de: "kg" } } : {}),
      });
      setNameBn(""); setNameDe(""); setDescBn(""); setDescDe(""); setIngredientsBn(""); setIngredientsDe(""); setHistoryBn(""); setHistoryDe(""); setBase("");
      setMessage(bn ? "নতুন পণ্য যোগ হয়েছে।" : "Produkt hinzugefügt.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Could not add product."); }
    finally { setBusy(false); }
  }

  return <section className="data-card admin-tool product-manager">
    <div className="board-head"><h2>{bn ? "পণ্য ব্যবস্থাপনা ও দাম" : "Produkte & Preise"}</h2><span>{dishes.length}</span></div>
    <p>{bn ? "মূল দাম দিন—চূড়ান্ত দাম স্বয়ংক্রিয়ভাবে প্ল্যাটফর্ম চার্জসহ হিসাব হয়। সুন্দর দেখাতে চূড়ান্ত দাম নিজেও বসাতে পারেন (যেমন €১০.৯০ → €১১.০০)।" : "Grundpreis eingeben – der Endpreis inkl. Plattformgebühr wird berechnet. Für runde Preise kann der Endpreis angepasst werden."}</p>
    {missingMenuProducts.length > 0 && <div className="seed-banner">
      <span>{bn ? `মেনু বুকের ${missingMenuProducts.length}টি খাবার এখনো পণ্য হিসেবে যোগ হয়নি।` : `${missingMenuProducts.length} Menübuch-Gerichte sind noch keine Produkte.`}</span>
      <button type="button" className="button button-dark" disabled={busy} onClick={async () => {
        setBusy(true); setMessage("");
        try { for (const product of missingMenuProducts) await addProduct(product); setMessage(bn ? "মেনু বুকের পণ্য যোগ হয়েছে। দাম বসিয়ে 'অর্ডার নেওয়া হচ্ছে' করুন।" : "Menübuch-Produkte angelegt. Preise setzen und verfügbar schalten."); }
        catch (error) { setMessage(error instanceof Error ? error.message : "Could not add products."); }
        finally { setBusy(false); }
      }}><Plus size={15} />{bn ? "মেনু বুক থেকে পণ্য যোগ করুন" : "Aus Menübuch anlegen"}</button>
    </div>}
    {message && <p role="status" className="admin-message">{message}</p>}
    <div className="product-rows">{dishes.map(dish => <ProductRow key={dish.id} dish={dish} />)}</div>
    <details className="add-product">
      <summary><Plus size={15} />{bn ? "নতুন পণ্য যোগ করুন" : "Neues Produkt anlegen"}</summary>
      <form className="admin-form product-form" onSubmit={create}>
        <label>{bn ? "নাম (বাংলা)" : "Name (Bangla)"}<input value={nameBn} onChange={event => setNameBn(event.target.value)} required /></label>
        <label>{bn ? "নাম (জার্মান)" : "Name (Deutsch)"}<input value={nameDe} onChange={event => setNameDe(event.target.value)} /></label>
        <label>{bn ? "বিবরণ (বাংলা)" : "Beschreibung (Bangla)"}<input value={descBn} onChange={event => setDescBn(event.target.value)} /></label>
        <label>{bn ? "বিবরণ (জার্মান)" : "Beschreibung (Deutsch)"}<input value={descDe} onChange={event => setDescDe(event.target.value)} /></label>
        <label>{bn ? "উপকরণ (বাংলা)" : "Zutaten (Bangla)"}<textarea value={ingredientsBn} onChange={event => setIngredientsBn(event.target.value)} rows={3} /></label>
        <label>{bn ? "উপকরণ (জার্মান)" : "Zutaten (Deutsch)"}<textarea value={ingredientsDe} onChange={event => setIngredientsDe(event.target.value)} rows={3} /></label>
        <label>{bn ? "ইতিহাস (বাংলা)" : "Geschichte (Bangla)"}<textarea value={historyBn} onChange={event => setHistoryBn(event.target.value)} rows={3} /></label>
        <label>{bn ? "ইতিহাস (জার্মান)" : "Geschichte (Deutsch)"}<textarea value={historyDe} onChange={event => setHistoryDe(event.target.value)} rows={3} /></label>
        <label>{bn ? "বিভাগ" : "Kategorie"}<select value={category} onChange={event => setCategory(event.target.value as Dish["category"])}>{(["curry", "biryani", "bread", "snack", "sweet"] as const).map(option => <option key={option} value={option}>{option}</option>)}</select></label>
        <label>{bn ? "ছবি" : "Bild"}<select value={image} onChange={event => setImage(event.target.value)}>{productImages.map(src => <option key={src} value={src}>{src.split("/").pop()}</option>)}</select></label>
        <label>{bn ? "মূল দাম (€)" : "Grundpreis (€)"}<input type="number" min="0.01" step="0.01" value={base} onChange={event => setBase(event.target.value)} required /></label>
        <label className="checkbox-field"><input type="checkbox" checked={perKg} onChange={event => setPerKg(event.target.checked)} />{bn ? "কেজি দরে (মিনিমাম ২ কেজি)" : "Pro kg (min. 2 kg)"}</label>
        <p className="price-preview">{bn ? "চূড়ান্ত দাম" : "Endpreis"}: <b>{euro((Number(base) || 0) + platformFeeFor(Number(base) || 0, siteSettings.feePercent))}</b> ({siteSettings.feePercent}%)</p>
        <button className="button button-dark" disabled={busy}>{bn ? "পণ্য যোগ করুন" : "Produkt anlegen"}<Plus size={15} /></button>
      </form>
    </details>
  </section>;
}

function ProductRow({ dish }: { dish: Dish }) {
  const { locale, siteSettings, updateDishPricing, updateDishAvailability, deleteDish } = useApp();
  const bn = locale === "bn";
  const fixed = Boolean(dish.variants?.length);
  const [base, setBase] = useState(String(dish.basePrice));
  const [final, setFinal] = useState((dish.basePrice + dish.fee).toFixed(2));
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  useEffect(() => { setBase(String(dish.basePrice)); setFinal((dish.basePrice + dish.fee).toFixed(2)); }, [dish.basePrice, dish.fee]);
  const baseValue = Number(base) || 0;
  const autoFinal = baseValue + platformFeeFor(baseValue, siteSettings.feePercent);
  const finalValue = Number(final) || 0;
  const effectivePercent = baseValue > 0 ? ((finalValue - baseValue) / baseValue) * 100 : 0;

  async function save(event: FormEvent) {
    event.preventDefault(); setBusy(true); setMessage("");
    try { await updateDishPricing(dish.id, baseValue, feeForFinalPrice(baseValue, finalValue)); setMessage(bn ? "সংরক্ষিত" : "Gespeichert"); }
    catch (error) { setMessage(error instanceof Error ? error.message : "Could not save."); }
    finally { setBusy(false); }
  }

  return <form className="product-row" onSubmit={save}>
    <img src={dish.image} alt="" />
    <div className="product-info"><b>{dish.code ? `${dish.code} · ` : ""}{dish.title[locale]}</b><small>{dish.alias}{dish.unit ? ` · / ${dish.unit[locale]}` : ""}{dish.minQuantity ? ` · min. ${dish.minQuantity}` : ""}</small>
      <select aria-label={`${dish.title[locale]} status`} value={dishAvailability(dish)} disabled={busy} onChange={async event => {
        const status = dishAvailabilityOptions.find(option => option === event.target.value);
        if (!status) return;
        if (status === "available" && dish.basePrice + dish.fee <= 0) { setMessage(bn ? "আগে দাম সংরক্ষণ করুন।" : "Bitte zuerst einen Preis speichern."); return; }
        setBusy(true); setMessage("");
        try { await updateDishAvailability(dish.id, status); } catch (error) { setMessage(error instanceof Error ? error.message : "Could not update."); } finally { setBusy(false); }
      }}>{dishAvailabilityOptions.map(status => <option key={status} value={status}>{availabilityLabel(status, locale)}</option>)}</select>
    </div>
    {fixed ? <p className="product-fixed">{bn ? "নির্দিষ্ট দাম (€৬/৮/১০)" : "Festpreise (6/8/10 €)"}</p> : <>
      <label>{bn ? "মূল দাম" : "Grundpreis"}<input type="number" min="0" step="0.01" value={base} onChange={event => { setBase(event.target.value); const value = Number(event.target.value) || 0; setFinal((value + platformFeeFor(value, siteSettings.feePercent)).toFixed(2)); }} required /></label>
      <label>{bn ? "চূড়ান্ত দাম" : "Endpreis"}<input type="number" min="0" step="0.01" value={final} onChange={event => setFinal(event.target.value)} required /></label>
      <div className="product-fee"><small>{bn ? "চার্জ" : "Gebühr"} {euro(Math.max(0, finalValue - baseValue))} · {effectivePercent.toFixed(1)}%</small>
        {Math.abs(finalValue - autoFinal) > 0.004 && <button type="button" className="link-button" onClick={() => setFinal(autoFinal.toFixed(2))}>{bn ? `অটো ${siteSettings.feePercent}%` : `Auto ${siteSettings.feePercent}%`}</button>}
      </div>
      <button className="button button-dark" disabled={busy}><Check size={14} /></button>
    </>}
    <button type="button" className="icon-danger" aria-label={bn ? "পণ্য মুছুন" : "Produkt löschen"} disabled={busy} onClick={async () => {
      if (!window.confirm(bn ? `"${dish.title.bn}" মুছে ফেলবেন?` : `"${dish.title.de}" löschen?`)) return;
      setBusy(true);
      try { await deleteDish(dish.id); } catch (error) { setMessage(error instanceof Error ? error.message : "Could not delete."); setBusy(false); }
    }}><Trash2 size={15} /></button>
    {message && <small className="product-message" role="status">{message}</small>}
  </form>;
}

export function SalesMonitor() {
  const { locale, orders, dishes } = useApp();
  const bn = locale === "bn";
  const rows = useMemo(() => productSales(orders, locale), [orders, locale]);
  const flagged = useMemo(() => orders.map(order => ({ order, check: orderPriceCheck(order, dishes) })).filter(item => !item.check.ok), [orders, dishes]);
  const totals = rows.reduce((sum, row) => ({ qty: sum.qty + row.quantity, gross: sum.gross + row.gross, fee: sum.fee + row.fee, paid: sum.paid + row.paidGross }), { qty: 0, gross: 0, fee: 0, paid: 0 });
  return <section className="data-card admin-tool sales-monitor">
    <div className="board-head"><h2>{bn ? "পণ্যভিত্তিক বিক্রি" : "Verkäufe pro Produkt"}</h2><span>{rows.length}</span></div>
    <p>{bn ? "বাতিল ছাড়া সব অর্ডার থেকে স্বয়ংক্রিয় হিসাব। 'পরিশোধিত' = পেমেন্ট Completed।" : "Automatisch aus allen nicht stornierten Bestellungen. „Bezahlt“ = Zahlung Completed."}</p>
    {flagged.length > 0 && <div className="price-alert" role="alert"><AlertTriangle size={17} /><div><b>{bn ? "দাম যাচাই প্রয়োজন" : "Preisprüfung nötig"}</b>{flagged.map(({ order, check }) => <small key={order.id}>{order.code}: {bn ? "অর্ডারে" : "Bestellt"} {euro(order.total)} · {bn ? "বর্তমান দামে" : "Aktuell"} {check.expected === null ? "?" : euro(check.expected)}</small>)}</div></div>}
    {rows.length === 0 ? <p className="data-empty">{bn ? "এখনো কোনো বিক্রি নেই।" : "Noch keine Verkäufe."}</p> : <div className="sales-table">
      <div className="sales-head"><span>{bn ? "পণ্য" : "Produkt"}</span><span>{bn ? "পরিমাণ" : "Menge"}</span><span>{bn ? "বিক্রি" : "Umsatz"}</span><span>{bn ? "চার্জ" : "Gebühr"}</span><span>{bn ? "পরিশোধিত" : "Bezahlt"}</span></div>
      {rows.map(row => <div className="sales-row" key={row.id}><span><b>{row.name}</b><small>{row.orders} {bn ? "অর্ডার" : "Bestellungen"}</small></span><span>{row.quantity}</span><span>{euro(row.gross)}</span><span>{euro(row.fee)}</span><span>{euro(row.paidGross)}</span></div>)}
      <div className="sales-row sales-total"><span><b>{bn ? "মোট" : "Gesamt"}</b></span><span>{totals.qty}</span><span>{euro(totals.gross)}</span><span>{euro(totals.fee)}</span><span>{euro(totals.paid)}</span></div>
    </div>}
  </section>;
}

export function OrderPriceFlag({ order }: { order: CommunityOrder }) {
  const { dishes, locale } = useApp();
  const check = orderPriceCheck(order, dishes);
  if (check.ok) return null;
  return <small className="order-flag"><AlertTriangle size={13} />{locale === "bn" ? "দাম মেলেনি—যাচাই করুন" : "Preis weicht ab – prüfen"}</small>;
}
