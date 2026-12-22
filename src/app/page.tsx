"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import {
  ArrowDownRight, ArrowRight, BadgeCheck, Bell, Check, Clock3, CookingPot,
  HandHeart, Heart, Leaf, LogIn, LogOut, Menu as MenuIcon, MessageCircle,
  Minus, Plus, ShieldCheck, ShoppingBag, Sparkles, X,
} from "lucide-react";
import { useApp } from "../context";
import { isFirebaseConfigured } from "../lib/firebase";
import { cartTotalCents, unitPriceCents } from "../lib/pricing";
import { availabilityLabel, dishAvailability, dishAvailabilityOptions } from "../lib/dish-availability";
import { deliveryStatusLabel, deliveryStatuses, formatRequestedFor, validateRequestedFor } from "../lib/order-fulfilment";
import type { CommunityOrder, Dish, Tab } from "../types";
import { CustomMenuPage } from "../components/CustomMenuPage";
import { AppearanceSettings, OrderPriceFlag, PlatformFeeSettings, ProductManager, SalesMonitor } from "../components/AdminTools";
import { PhoneOrderPanel } from "../components/PhoneOrderPanel";
import { OrderDocumentsModal } from "../components/OrderDocuments";
import { OrderEditModal } from "../components/OrderEditModal";
import { ShoppingListPanel } from "../components/ShoppingListPanel";
import { DayWiseSummaryPanel } from "../components/DayWiseSummaryPanel";
import { MenuBook } from "../components/MenuBook";
import { DishDetailModal } from "../components/DishDetailModal";
import { PromoTicker, SpecialSpotlight } from "../components/SpecialSpotlight";
import { useScrollReveal } from "../lib/use-scroll-reveal";
import { BuyerOrders } from "../components/BuyerOrders";
import { SellerOrders } from "../components/SellerOrders";
import { makeMysteryBox } from "../data";
import { includedPlatformFee, platformFeeFor } from "../lib/platform-fee";

const categories = ["all", "curry", "biryani", "bread", "snack", "sweet"] as const;
const euro = (value: number) => `€${value.toFixed(2)}`;

export default function HomePage() {
  const app = useApp();
  const { t, locale, setLocale, user, logout, dishes, cart, addToCart, removeFromCart, tab, setTab, demo } = app;
  const [category, setCategory] = useState<(typeof categories)[number]>("all");
  const [cartOpen, setCartOpen] = useState(false);
  const [authOpen, setAuthOpen] = useState(false);
  const [detail, setDetail] = useState<string | null>(null);
  const [selectedDish, setSelectedDish] = useState<Dish | null>(null);
  const [toast, setToast] = useState("");
  const [mobileMenu, setMobileMenu] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [budgetInput, setBudgetInput] = useState("6");
  const [budgetCents, setBudgetCents] = useState<number | null>(null);
  const [budgetError, setBudgetError] = useState("");
  const filtered = useMemo(() => dishes.filter(d => (category === "all" || d.category === category)
    && (budgetCents === null || (d.available && dishAvailability(d) === "available"
      && (d.variants?.length ? Math.min(...d.variants.map(option => Math.round(option.price * 100))) : Math.round(d.basePrice * 100) + Math.round(d.fee * 100)) <= budgetCents))), [dishes, category, budgetCents]);
  const sportsDishes = useMemo(() => dishes.filter(d => (d.category === "biryani" || d.category === "snack") && d.available && dishAvailability(d) === "available").slice(0, 6), [dishes]);
  const total = cartTotalCents(cart) / 100;
  const notify = (message: string) => { setToast(message); window.setTimeout(() => setToast(""), 3200); };
  const openMenuBook = () => { setTab("book"); setMobileMenu(false); window.scrollTo({ top: 0, behavior: "smooth" }); };
  const goHome = () => { setTab("menu"); setMobileMenu(false); window.scrollTo({ top: 0, behavior: "smooth" }); };
  useScrollReveal(tab);
  const nav: { id: Tab; label: string }[] = [
    { id: "menu", label: t("menu") },
    { id: "book", label: locale === "bn" ? "মেনু বুক" : "Menübuch" },
    { id: "custom", label: locale === "bn" ? "নিজের মেনু" : "Menü zusammenstellen" },
    { id: "wishlist", label: t("wishes") },
    ...(user?.role === "buyer" ? [{ id: "orders" as const, label: locale === "bn" ? "আমার অর্ডার" : "Meine Bestellungen" }] : []),
    { id: "seller", label: t("cookPortal") },
    ...(user?.role === "admin" ? [{ id: "admin" as const, label: t("admin") }] : []),
  ];

  return (
    <div className="site-shell">
      <header className="topbar">
        <a className="brand" href="/" onClick={(event) => { event.preventDefault(); goHome(); }} aria-label="Musafir Cafe homepage">
          <span className="brand-mark"><img src="/images/musafir-traveler-logo.png" alt="" width={48} height={48} /></span>
          <span><strong>{t("brand")}</strong><small>HAMBURG · COMMUNITY TABLE</small></span>
        </a>
        <nav className={`main-nav ${mobileMenu ? "nav-open" : ""}`} aria-label="Main navigation">
          {nav.map(item => <button key={item.id} className={tab === item.id ? "nav-link selected" : "nav-link"} onClick={() => { if (item.id === "menu") goHome(); else { setTab(item.id); setMobileMenu(false); window.scrollTo({ top: 0, behavior: "smooth" }); } }}>{item.label}{item.id === "book" && <i className="nav-new">NEW</i>}</button>)}
        </nav>
        <div className="top-actions">
          <button className="locale-switch" aria-label="Switch language" onClick={() => setLocale(locale === "bn" ? "de" : "bn")}>
            <span className={locale === "de" ? "locale-active" : ""}>DE</span><i /><span className={locale === "bn" ? "locale-active" : ""}>BN</span>
          </button>
          {user ? <button className="user-chip" onClick={() => void logout()} title={t("logout")}><span className="avatar">{user.name.slice(0, 1)}</span><span className="user-name">{user.name.split(" ")[0]}</span><LogOut size={15} /></button>
            : <button className="login-button" onClick={() => setAuthOpen(true)}><LogIn size={15} />{t("login")}</button>}
          {user && <div className="notification-wrap"><button className="notification-button" onClick={() => setNotificationsOpen(!notificationsOpen)} aria-label={locale === "bn" ? "বিজ্ঞপ্তি" : "Benachrichtigungen"}><Bell size={17} />{app.notifications.length > 0 && <b>{app.notifications.length}</b>}</button>{notificationsOpen && <div className="notification-popover"><div className="board-head"><h2>{locale === "bn" ? "আপডেট" : "Aktuelles"}</h2><span>{app.notifications.length.toString().padStart(2, "0")}</span></div>{app.notifications.length ? app.notifications.map((item, index) => <p key={`${item}-${index}`}>{item}</p>) : <p>{locale === "bn" ? "এখনো কোনো আপডেট নেই।" : "Noch keine Neuigkeiten."}</p>}</div>}</div>}
          <button className="cart-button" onClick={() => setCartOpen(true)} aria-label={`${t("cart")}, ${cart.length}`}>
            <ShoppingBag size={18} /><span className="cart-label">{t("cart")}</span>{cart.length > 0 && <b>{cart.length}</b>}
          </button>
          <button className="mobile-menu" onClick={() => setMobileMenu(!mobileMenu)} aria-label="Open menu"><MenuIcon size={20} /></button>
        </div>
      </header>
      <PromoTicker locale={locale} onOpen={openMenuBook} />

      {tab === "menu" && <>
        {demo && <div className="preview-notice">{locale === "bn" ? "এটি স্থানীয় ডেমো · খাবার ও দাম উদাহরণ মাত্র · বাস্তব অর্ডারের জন্য নয়" : "Lokale Demo · Gerichte und Preise sind Beispiele · Keine echten Bestellungen"}</div>}
        <section className="hero">
          <div className="hero-copy">
            <div className="eyebrow"><span className="eyebrow-dot" />{t("heroEyebrow")}</div>
            <h1>{t("heroTitle")}</h1>
            <p>{t("heroText")}</p>
            <div className="hero-actions"><button className="button button-dark hero-button" onClick={openMenuBook}>{t("browse")}<ArrowRight size={16} /></button><button className="hero-custom" onClick={() => setTab("custom")}>{locale === "bn" ? "নিজের মেনু সাজান" : "Menü selbst zusammenstellen"} <ArrowRight size={15} /></button></div>
            <div className="hero-note"><ShieldCheck size={15} />{t("halal")} <span />{t("offlineNote").split(".")[0]}</div>
          </div>
          <div className="hero-art">
            <img src="/images/dal-puri.jpg" alt="Shared home-cooked meal on a table" />
            <div className="hero-image-label"><span className="image-label-icon"><HandHeart size={16} /></span><span><b>{locale === "bn" ? "ভাগ করে খাই" : "Gemeinsam genießen"}</b><small>{locale === "bn" ? "একটু খাবার, অনেকটা আপন" : "Essen teilen, Nähe schaffen"}</small></span></div>
          </div>
          <div className="hero-bottom"><span>01 — 05</span><span className="hero-line" /><span>MADE WITH CARE IN HAMBURG</span></div>
        </section>
        <SpecialSpotlight locale={locale} onOpen={openMenuBook} />
        <section className="community-strip">
          <div><span className="strip-icon"><Leaf size={17} /></span><span><b>{locale === "bn" ? "ঘরে তৈরি" : "Hausgemacht"}</b><small>{locale === "bn" ? "পরিচিত রান্নার ঐতিহ্য" : "Traditionelle Rezepte"}</small></span></div>
          <div><span className="strip-icon"><BadgeCheck size={17} /></span><span><b>{locale === "bn" ? "হালাল ও সতেজ" : "Halal & frisch"}</b><small>{locale === "bn" ? "কুকদের নিশ্চয়তা" : "Von unseren Köchen bestätigt"}</small></span></div>
          <div><span className="strip-icon"><Heart size={17} /></span><span><b>{locale === "bn" ? "কমিউনিটির জন্য" : "Für die Community"}</b><small>{locale === "bn" ? "অলাভজনক উদ্যোগ" : "Nicht-kommerzielle Initiative"}</small></span></div>
          <div><span className="strip-icon"><MessageCircle size={17} /></span><span><b>{locale === "bn" ? "সরাসরি সমন্বয়" : "Persönliche Abstimmung"}</b><small>{locale === "bn" ? "পেমেন্ট অফলাইনে" : "Zahlung offline"}</small></span></div>
        </section>
        <section className="adda-section" aria-labelledby="adda-heading">
          <div className="adda-frame">
            <div className="adda-intro">
              <span className="adda-kicker"><span aria-hidden="true">✿</span> {locale === "bn" ? "খাবারের সাথে একটু আড্ডা" : "Essen verbindet"}</span>
              <h2 id="adda-heading">{locale === "bn" ? "এই কথাগুলো চেনা চেনা লাগে না?" : "Kommt Ihnen das bekannt vor?"}</h2>
              <p>{locale === "bn" ? "দেশের দোকান থেকে বাসার রান্নাঘর—খাবারের গল্পে এমন আবদার তো থাকবেই!" : "Von der Küche bis zum Esstisch: Kleine Wünsche gehören zum Essen einfach dazu."}</p>
              <span className="adda-example">{locale === "bn" ? "মজার ছলে বানানো আড্ডার কথা, গ্রাহক রিভিউ নয়।" : "Humorvolle Beispiele, keine Kundenbewertungen."}</span>
            </div>
            <div className="adda-quotes">
              <div className="adda-quote quote-student"><span aria-hidden="true">✳</span><p>{locale === "bn" ? "“ভাই, আমি তো স্টুডেন্ট—ডিসকাউন্ট দিবেন না?”" : "„Ich bin doch Student – gibt’s einen Rabatt?“"}</p><small>{locale === "bn" ? "স্টুডেন্টের চিরচেনা আবদার" : "Der Klassiker unter Studierenden"}</small></div>
              <div className="adda-quote quote-spice"><span aria-hidden="true">✿</span><p>{locale === "bn" ? "“ঝাল একটু বেশি দিলে ভালো হতো!”" : "„Ein bisschen schärfer wär’s perfekt!“"}</p><small>{locale === "bn" ? "ঝালপ্রেমীদের মনের কথা" : "Für alle, die Schärfe lieben"}</small></div>
              <div className="adda-quote quote-extra"><span aria-hidden="true">✦</span><p>{locale === "bn" ? "“সাথে ফ্রি কিছু দিবেন না?”" : "„Gibt’s noch eine Kleinigkeit dazu?“"}</p><small>{locale === "bn" ? "আবদার করতে তো দোষ নেই!" : "Fragen kostet ja nichts!"}</small></div>
              <div className="adda-quote quote-extra"><span aria-hidden="true">✻</span><p>{locale === "bn" ? "“ভাই, আরেকটু ঝোল হবে?”" : "„Ein bisschen mehr Soße, bitte?“"}</p><small>{locale === "bn" ? "ভাতের সাথে ঝোল চাই-ই চাই" : "Soße gehört für viele dazu"}</small></div>
              <div className="adda-quote quote-student"><span aria-hidden="true">✺</span><p>{locale === "bn" ? "“আন্টি, বাসার মতো স্বাদ হবে তো?”" : "„Schmeckt es auch wie zu Hause?“"}</p><small>{locale === "bn" ? "ঘরের খাবারের টান" : "Ein Stück Zuhause"}</small></div>
              <div className="adda-quote quote-spice"><span aria-hidden="true">✿</span><p>{locale === "bn" ? "“পেঁয়াজটা একটু আলাদা দিয়েন!”" : "„Die Zwiebeln bitte extra!“"}</p><small>{locale === "bn" ? "যার যেমন পছন্দ" : "Jede:r hat eigene Wünsche"}</small></div>
            </div>
            <div className="adda-foot"><span>{locale === "bn" ? "আপনারও আবদার আছে? কার্টের বিশেষ অনুরোধে লিখে দিন। ছাড় বা অতিরিক্ত কিছু নিশ্চিত নয়; পরে আলোচনা হবে।" : "Auch einen Wunsch? Schreiben Sie ihn bei der Bestellung dazu. Rabatte oder Extras sind nicht garantiert und werden später besprochen."}</span><button onClick={openMenuBook}>{locale === "bn" ? "চলুন, খাবার দেখি" : "Gerichte entdecken"} <ArrowRight size={15} /></button></div>
          </div>
        </section>
        <section className="sports-promo" aria-labelledby="sports-title">
          <div className="sports-sports-confetti" aria-hidden="true"><span /><span /><span /><span /><span /></div>
          <div className="sports-copy">
            <span className="sports-kicker">{locale === "bn" ? "🏏 ইনডোর ক্রিকেট · টিম আড্ডা" : "🏏 INDOOR-CRICKET · TEAM-WEITERVERKNÜPFUNG"}</span>
            <h2 id="sports-title">{locale === "bn" ? "খেলা জমুক, পেটও ভরুক!" : "Gemeinsam spielen, gemeinsam genießen!"}</h2>
            <p>{locale === "bn" ? "ম্যাটে মারলেন ছয়, পেতে ছক্কা খাবার; ম্যাচের পর বিরিয়ানি-কিচুরি স্পেশাল।" : "Nach dem Spiel gehört die Gemeinschaft an den Tisch – mit Biryani, Khichuri und Snacks."}</p>
            <div className="sports-menu">
              {sportsDishes.length ? sportsDishes.map(dish => <div key={dish.id}><span><b>{dish.title[locale]}</b>{dish.tradition?.[locale] && <small>{dish.tradition[locale]}</small>}</span><strong>{dish.variants?.length ? `${locale === "bn" ? "থেকে" : "ab"} ${euro(Math.min(...dish.variants.map(variant => variant.price)))}` : euro((Math.round(dish.basePrice * 100) + Math.round(dish.fee * 100)) / 100)}</strong></div>) : <p>{locale === "bn" ? "কোথাও খেলা চলুক, ওখানেই খাবারের আড্ডা!" : "Wo gespielt wird, darf das Essen nicht fehlen!"}</p>}
            </div>
            <small className="sports-note">{locale === "bn" ? "দলভিত্তিক অর্ডারের আগে পছন্দের পদ ও পরিমাণ জানালে আয়োজন সহজ হয়।" : "Für Teamveranstaltungen bitte Gerichte und Mengen vorab abstimmen."}</small>
            <div className="sports-actions"><button className="button button-dark" onClick={openMenuBook}>{locale === "bn" ? "টিম মেনু দেখুন" : "Team-Menü ansehen"}<ArrowRight size={16} /></button><a href="/images/indoor-cricket-menu.svg" download>{locale === "bn" ? "পোস্টার ডাউনলোড" : "Plakat herunterladen"}</a></div>
          </div>
          <div className="sports-poster-wrap">
            <span className="sports-ball sports-ball-one" aria-hidden="true" />
            <span className="sports-ball sports-ball-two" aria-hidden="true" />
            <a className="sports-poster" href="/images/indoor-cricket-menu.svg" download aria-label={locale === "bn" ? "ইনডোর ক্রিকেট মেনু পোস্টার ডাউনলোড" : "Indoor-Cricket-Menüplakat herunterladen"}><img src="/images/indoor-cricket-menu.svg" alt={locale === "bn" ? "ইনডোর ক্রিকেটের অ্যাকশন মেনু পোস্টার" : "Action-Poster für das Indoor-Cricket-Menü"} loading="lazy" /></a>
          </div>
        </section>
        <section className="how-it-works" aria-labelledby="how-title">
          <div className="how-intro"><span className="section-kicker">FROM OUR TABLE TO YOURS</span><h2 id="how-title">{locale === "bn" ? "খাবেন কীভাবে? একদম সহজ!" : "So einfach geht’s"}</h2><p>{locale === "bn" ? "পছন্দের পদ বেছে নিন, বাকিটা আমরা কথা বলে মিলিয়ে নেব।" : "Wählen Sie Ihr Essen, alles Weitere stimmen wir persönlich ab."}</p></div>
          <div className="how-steps"><div><span>০১</span><b>{locale === "bn" ? "খাবার বাছাই" : "Gericht wählen"}</b><small>{locale === "bn" ? "মেনু বা বাজেট দেখে নিন" : "Karte und Budget entdecken"}</small></div><div><span>০২</span><b>{locale === "bn" ? "অনুরোধ পাঠান" : "Vorbestellen"}</b><small>{locale === "bn" ? "পিকআপ বা ডেলিভারি বেছে নিন" : "Abholung oder Lieferung wählen"}</small></div><div><span>০৩</span><b>{locale === "bn" ? "কথা হবে সরাসরি" : "Persönlich abstimmen"}</b><small>{locale === "bn" ? "সময়, খরচ ও পেমেন্ট পরে ঠিক হবে" : "Zeit, Kosten und Zahlung persönlich klären"}</small></div></div>
          <button className="button button-dark" onClick={openMenuBook}>{locale === "bn" ? "চলুন মেনু বুক দেখি" : "Zum Menübuch"}<ArrowRight size={16} /></button>
        </section>
      </>}

      {tab === "wishlist" && <WishlistPage onLogin={() => setAuthOpen(true)} notify={notify} />}
      {tab === "book" && <MenuBook locale={locale} />}
      {tab === "custom" && <CustomMenuPage onCart={() => setCartOpen(true)} onWishlist={() => setTab("wishlist")} notify={notify} />}
      {tab === "orders" && <BuyerOrders onLogin={() => setAuthOpen(true)} onMenu={openMenuBook} />}
      {tab === "seller" && <SellerPage onLogin={() => setAuthOpen(true)} notify={notify} />}
      {tab === "admin" && <AdminPage onLogin={() => setAuthOpen(true)} notify={notify} />}

      <footer className="footer">
        <div className="footer-top"><a className="brand footer-brand" href="/" onClick={(event) => { event.preventDefault(); goHome(); }}><span className="brand-mark"><img src="/images/musafir-traveler-logo.png" alt="" width={48} height={48} /></span><span><strong>{t("brand")}</strong><small>HAMBURG · COMMUNITY TABLE</small></span></a><p>{t("tagline")}</p><a href="mailto:musafircafehh@gmail.com">musafircafehh@gmail.com <ArrowDownRight size={15} /></a></div>
        <div className="footer-bottom"><span>© {new Date().getFullYear()} MUSAfir cafe · HAMBURG</span><span>{locale === "bn" ? "কমিউনিটি উদ্যোগ · অনলাইন পেমেন্ট নেই · ব্যক্তিগত তথ্য সুরক্ষিত" : "Community-Initiative · Keine Online-Zahlung · Datenschutz zuerst"}</span><a href="https://lipighor.com/">Web font · Lipighor</a></div>
      </footer>

      {cartOpen && <CartPanel total={total} onClose={() => setCartOpen(false)} onLogin={() => { setCartOpen(false); setAuthOpen(true); }} notify={notify} />}
      {authOpen && <AuthModal onClose={() => setAuthOpen(false)} notify={notify} />}
      {selectedDish && <DishDetailModal dish={selectedDish} locale={locale} onClose={() => setSelectedDish(null)} notify={notify} />}
      {toast && <div className="toast"><Check size={16} />{toast}</div>}
    </div>
  );
}

function DishCard({ dish, index, locale, onAdd, onDetail, expanded, maxBudgetCents }: {
  dish: Dish; index: number; locale: "bn" | "de"; maxBudgetCents: number | null; onAdd: (addons: Dish["addons"], variantId?: string) => void; onDetail: () => void; expanded: boolean;
}) {
  const { t, user, messages, sendMessage } = useApp();
  const [selected, setSelected] = useState<string[]>([]);
  const [question, setQuestion] = useState("");
  const [variantId, setVariantId] = useState(dish.variants?.[0]?.id ?? "");
  const options = dish.variants?.filter(option => maxBudgetCents === null || Math.round(option.price * 100) <= maxBudgetCents);
  const variant = options?.find(option => option.id === variantId) ?? options?.[0];
  const spice = dish.spice === 1 ? t("mild") : dish.spice === 2 ? t("medium") : t("hot");
  const availability = dishAvailability(dish);
  const filteredAddons = selected.map(id => dish.addons.find(a => a.id === id)).filter((x): x is Dish["addons"][number] => Boolean(x));
  const thread = messages.filter(message => message.dishId === dish.id);
  return <article className="dish-card">
    <div className="dish-photo" onClick={onDetail} role="button" tabIndex={0} onKeyDown={e => e.key === "Enter" && onDetail()}>
      <img src={dish.image} alt={dish.title[locale]} loading={index > 1 ? "lazy" : "eager"} />
    </div>
    <div className="dish-info">
      <div className="dish-assurances"><span>{t("halal")}</span><span>{t("fresh")}</span><span>{dish.variants || dish.illustrative ? (locale === "bn" ? "প্রতীকী ছবি" : "Symbolbild") : t("aiVisual")}</span></div>
      <div className="dish-meta"><span>{t(dish.category)}</span>{!dish.variants && <span className="spice-meter"><i className={dish.spice >= 1 ? "on" : ""} /><i className={dish.spice >= 2 ? "on" : ""} /><i className={dish.spice >= 3 ? "on" : ""} /> {spice}</span>}</div>
      <button className="dish-title" onClick={onDetail}>{dish.title[locale]}<ArrowDownRight size={17} /></button>
      {!dish.variants && <span className="tradition-badge">{dish.tradition?.[locale] || (locale === "bn" ? "রেসিপির ধারা উল্লেখ নেই" : "Rezepttradition nicht angegeben")}</span>}
      <span className={`availability-badge ${availability}`}>{availabilityLabel(availability, locale)}</span>
      <p className="dish-desc">{dish.description[locale]}</p>
      {dish.variants && <><label className="variant-select">{locale === "bn" ? "বক্সের বাজেট বেছে নিন" : "Box-Budget auswählen"}<select value={variant?.id ?? ""} onChange={event => setVariantId(event.target.value)}>{options?.map(option => <option key={option.id} value={option.id}>{option.name[locale]} · {euro(option.price)}</option>)}</select></label><p className="allergy-notice">{dish.taste[locale]}</p></>}
      <div className="dish-bottom"><span className="dish-price">{(variant?.price ?? dish.basePrice + dish.fee) > 0 ? euro(variant?.price ?? dish.basePrice + dish.fee) : (locale === "bn" ? "দাম শীঘ্রই" : "Preis folgt")}<small> / {dish.unit ? dish.unit[locale] : (locale === "bn" ? "পরিবেশন" : "Portion")}{dish.minQuantity && dish.minQuantity > 1 ? ` · ${locale === "bn" ? "মিনিমাম" : "min."} ${dish.minQuantity}` : ""}</small></span><button className="add-button" disabled={availability !== "available" || !dish.available || Boolean(dish.variants && !variant)} onClick={() => onAdd(filteredAddons, variant?.id)}><Plus size={16} />{availability === "available" ? (locale === "bn" ? "যোগ করুন" : "Hinzufügen") : availabilityLabel(availability, locale)}</button></div>
      <div className="dish-time"><Clock3 size={13} />{dish.prep[locale]}</div>
      {expanded && <div className="dish-details">
        <div className="detail-columns"><div><h4>{t("history")}</h4><p>{dish.history[locale]}</p></div><div><h4>{t("taste")}</h4><p>{dish.taste[locale]}</p></div></div>
        {dish.addons.length > 0 && <div className="addon-list"><h4>{t("extras")}</h4>{dish.addons.map(addon => <label key={addon.id}><input type="checkbox" checked={selected.includes(addon.id)} onChange={e => setSelected(e.target.checked ? [...selected, addon.id] : selected.filter(id => id !== addon.id))} /><span>{addon.name[locale]}</span><b>+{euro(addon.price)}</b></label>)}</div>}
        <div className="mini-chat"><h4><MessageCircle size={14} />{t("chat")}</h4>{thread.map(message => <p key={message.id}><b>{message.from}:</b> {message.text}</p>)}{user && <form onSubmit={e => { e.preventDefault(); sendMessage(dish.id, question); setQuestion(""); }}><input value={question} onChange={e => setQuestion(e.target.value)} placeholder={t("ask")} /><button aria-label={t("send")}><ArrowRight size={15} /></button></form>}</div>
      </div>}
    </div>
  </article>;
}

function CartPanel({ total, onClose, onLogin, notify }: { total: number; onClose: () => void; onLogin: () => void; notify: (message: string) => void }) {
  const { t, locale, cart, removeFromCart, setCartQuantity, user, placeOrder, setTab } = useApp();
  const [fulfilment, setFulfilment] = useState<CommunityOrder["fulfilment"]>("pickup");
  const [note, setNote] = useState("");
  const [requestedFor, setRequestedFor] = useState("");
  const [successCode, setSuccessCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  async function submitOrder() {
    setSubmitting(true); setSubmitError("");
    try {
      if (requestedFor) {
        try { validateRequestedFor(requestedFor); }
        catch { throw new Error(locale === "bn" ? "হামবুর্গ সময় অনুযায়ী একটি বৈধ ভবিষ্যৎ তারিখ ও সময় দিন। সময় পরিবর্তনের দিনে অস্পষ্ট সময় এড়িয়ে চলুন।" : "Bitte eine gültige zukünftige Zeit in Hamburg wählen. Mehrdeutige Zeiten bei der Zeitumstellung sind nicht möglich."); }
      }
      const order = await placeOrder(fulfilment, note, requestedFor);
      setSuccessCode(order.code);
    } catch (error) {
      setSubmitError(error instanceof Error ? error.message : (locale === "bn" ? "অর্ডার পাঠানো যায়নি। আবার চেষ্টা করুন।" : "Bestellung fehlgeschlagen. Bitte erneut versuchen."));
    } finally { setSubmitting(false); }
  }
  return <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}>
    <aside className="cart-panel">
      <div className="panel-head"><div><span className="section-kicker">{locale === "bn" ? "PRE-ORDER" : "VORBESTELLUNG"}</span><h2>{t("cart")} <i>{cart.length.toString().padStart(2, "0")}</i></h2></div><button className="icon-button" onClick={onClose} aria-label="Close"><X size={20} /></button></div>
      {successCode ? <div className="success-panel"><span className="success-icon"><Check size={24} /></span><h3>{t("orderSuccess")}</h3><b>{successCode}</b><p>{t("offlineNote")}</p><button className="button button-dark" onClick={() => { setTab("orders"); onClose(); }}>{locale === "bn" ? "অর্ডার দেখুন" : "Bestellung ansehen"}</button></div>
        : <>{cart.length === 0 ? <div className="cart-empty"><ShoppingBag size={29} /><p>{t("emptyCart")}</p></div> : <div className="cart-lines">{cart.map((line, i) => <div className="cart-line" key={`${line.dish.id}-${i}`}><img src={line.dish.image} alt="" /><div className="cart-line-info"><b>{line.dish.title[locale]}</b>{line.variant && <small>{line.variant.name[locale]} · {euro(line.variant.price)}</small>}{line.dish.tradition?.[locale] && <small className="tradition-text">{line.dish.tradition[locale]}</small>}<small>{line.addons.map(a => `${a.name[locale]} +${euro(a.price)}`).join(" · ") || line.dish.prep[locale]}</small><span>{euro(unitPriceCents(line) / 100)} × {line.quantity} = {euro(unitPriceCents(line) * line.quantity / 100)}</span><div className="quantity-controls"><button type="button" disabled={line.quantity === 1} aria-label={locale === "bn" ? "পরিমাণ কমান" : "Menge verringern"} onClick={() => setCartQuantity(i, line.quantity - 1)}><Minus size={13} /></button><span>{line.quantity}</span><button type="button" disabled={line.quantity === 99} aria-label={locale === "bn" ? "পরিমাণ বাড়ান" : "Menge erhöhen"} onClick={() => setCartQuantity(i, line.quantity + 1)}><Plus size={13} /></button></div></div><button className="remove-line" onClick={() => removeFromCart(i)} aria-label={locale === "bn" ? "সরান" : "Entfernen"}><X size={15} /></button></div>)}</div>}
      {cart.length > 0 && <div className="checkout">
        <div className="fulfil-choice"><span>{locale === "bn" ? "কীভাবে নেবেন" : "Übergabe"}</span><div><button className={fulfilment === "pickup" ? "active" : ""} onClick={() => setFulfilment("pickup")}>{t("pickup")}</button><button className={fulfilment === "delivery" ? "active" : ""} onClick={() => setFulfilment("delivery")}>{t("delivery")}</button></div></div>
        <label className="requested-time">{locale === "bn" ? "পছন্দের তারিখ ও সময় (ঐচ্ছিক)" : "Wunschtermin (optional)"}<input type="datetime-local" value={requestedFor} onChange={event => setRequestedFor(event.target.value)} /><small>{locale === "bn" ? "হামবুর্গের সময়। এটি অনুরোধ; নিশ্চিত সময় পরে জানানো হবে।" : "Hamburger Zeit. Dies ist ein Wunsch; der Termin wird später bestätigt."}</small></label>
        <textarea value={note} onChange={e => setNote(e.target.value)} aria-label={t("note")} placeholder={locale === "bn" ? "বিশেষ অনুরোধ? যেমন: ঝাল একটু বেশি, প্লিজ!" : "Besonderer Wunsch? Zum Beispiel: bitte etwas schärfer!"} rows={2} />
        <p className="request-hint">{locale === "bn" ? "স্টুডেন্ট ছাড় বা অন্য আবদারও লিখতে পারেন—সম্ভব কি না পরে জানানো হবে।" : "Auch nach Studierendenrabatt oder Extras können Sie fragen – wir klären später, was möglich ist."}</p>
        <div className="total-row"><span>{t("total")}</span><b>{euro(total)}</b></div>
        <p className="offline-hint"><ShieldCheck size={15} />{t("offlineNote")}</p>
        {submitError && <p className="form-error">{submitError}</p>}
        {user?.role === "buyer" ? <button className="button button-dark wide-button" disabled={submitting} onClick={() => void submitOrder()}>{submitting ? "…" : t("confirmOrder")}<ArrowRight size={16} /></button>
          : <button className="button button-dark wide-button" onClick={onLogin}>{t("login")}<ArrowRight size={16} /></button>}
      </div>}
      </>}
    </aside>
  </div>;
}

function AuthModal({ onClose, notify }: { onClose: () => void; notify: (message: string) => void }) {
  const { t, locale, login, resetPassword, demo, previewAdmin, setTab } = useApp();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [district, setDistrict] = useState("Altona");
  const [password, setPassword] = useState("");
  const [register, setRegister] = useState(false);
  const [error, setError] = useState("");
  const [resetView, setResetView] = useState(false);
  const [resetMessage, setResetMessage] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [onClose]);
  async function submit(e: FormEvent) {
    e.preventDefault(); setBusy(true); setError("");
    try { await login(email, password, name, phone, district, register); onClose(); notify(locale === "bn" ? "স্বাগতম!" : "Willkommen!"); }
    catch (err) {
      const message = err instanceof Error ? err.message : "";
      if (message.includes("invalid-credential") || message.includes("wrong-password") || message.includes("invalid-login-credentials")) {
        setError(locale === "bn" ? "ইমেইল বা পাসওয়ার্ড সঠিক নয়। আবার চেষ্টা করুন।" : "E-Mail oder Passwort ist nicht korrekt. Bitte versuchen Sie es erneut.");
      } else if (message.includes("user-not-found")) {
        setError(locale === "bn" ? "এই ইমেইল দিয়ে কোনো অ্যাকাউন্ট পাওয়া যায়নি।" : "Für diese E-Mail wurde kein Konto gefunden.");
      } else if (message.includes("too-many-requests")) {
        setError(locale === "bn" ? "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।" : "Zu viele Versuche. Bitte versuchen Sie es später erneut.");
      } else {
        setError(message || (locale === "bn" ? "প্রবেশ করা যায়নি। আবার চেষ্টা করুন।" : "Anmeldung fehlgeschlagen. Bitte erneut versuchen."));
      }
    }
    finally { setBusy(false); }
  }
  async function submitReset(e: FormEvent) {
    e.preventDefault(); setBusy(true); setResetMessage(""); setError("");
    try {
      await resetPassword(email);
      setResetMessage(locale === "bn" ? "পাসওয়ার্ড রিসেট লিংক আপনার ইমেইলে পাঠানো হয়েছে।" : "Der Link zum Zurücksetzen wurde per E-Mail gesendet.");
    } catch (err) {
      const message = err instanceof Error ? err.message : "";
      if (message.includes("invalid-email")) {
        setError(locale === "bn" ? "সঠিক ইমেইল ঠিকানা লিখুন।" : "Bitte geben Sie eine gültige E-Mail-Adresse ein.");
      } else if (message.includes("too-many-requests")) {
        setError(locale === "bn" ? "অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।" : "Zu viele Versuche. Bitte später erneut versuchen.");
      } else if (message.includes("Demo mode")) {
        setError(message);
      } else {
        setError(locale === "bn" ? "এই মুহূর্তে রিসেট ইমেইল পাঠানো যায়নি। কিছুক্ষণ পরে আবার চেষ্টা করুন।" : "Die Zurücksetzungs-E-Mail konnte jetzt nicht gesendet werden.");
      }
    } finally { setBusy(false); }
  }
  return <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}><div className="auth-modal">
    <button className="modal-close" onClick={onClose} aria-label="Close"><X size={18} /></button>
    <span className="section-kicker">MUSAFIR · HAMBURG</span>
    <h2>{resetView ? (locale === "bn" ? "পাসওয়ার্ড পুনরুদ্ধার" : "Passwort zurücksetzen") : register ? (locale === "bn" ? "অ্যাকাউন্ট তৈরি করুন" : "Konto erstellen") : (locale === "bn" ? "আবার স্বাগতম" : "Willkommen zurück")}</h2>
    <p>{resetView ? (locale === "bn" ? "নিবন্ধিত ইমেইলে নিরাপদ রিসেট লিংক পাঠানো হবে।" : "Wir senden einen sicheren Reset-Link an Ihre registrierte E-Mail.") : register ? (locale === "bn" ? "প্রথমে কমিউনিটি সদস্য হিসেবে নিবন্ধন করুন। কুক হতে পরে আবেদন করতে পারবেন।" : "Registrieren Sie sich als Mitglied. Für ein Kochkonto können Sie sich anschließend bewerben.") : (locale === "bn" ? "আপনার ক্রেতা, অনুমোদিত কুক বা অ্যাডমিন অ্যাকাউন্টে প্রবেশ করুন।" : "Melden Sie sich mit Ihrem Mitglieds-, freigegebenen Koch- oder Admin-Konto an.")}</p>
    {demo && <div className="demo-banner"><Sparkles size={14} />{t("demoMode")}</div>}
    {!resetView && <div className="auth-mode"><button type="button" className={!register ? "selected" : ""} onClick={() => { setRegister(false); setResetView(false); setResetMessage(""); setError(""); }}>{t("signIn")}</button><button type="button" className={register ? "selected" : ""} onClick={() => { setRegister(true); setResetView(false); setResetMessage(""); setError(""); }}>{t("register")}</button></div>}
    {resetView ? <form onSubmit={submitReset} className="form-stack reset-password-form">
      <label>{t("email")}<input type={demo ? "text" : "email"} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} placeholder="name@example.com" required /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      {resetMessage && <p className="auth-success" role="status">{resetMessage}</p>}
      <button className="button button-dark wide-button" disabled={busy}>{busy ? "…" : (locale === "bn" ? "রিসেট লিংক পাঠান" : "Reset-Link senden")}<ArrowRight size={16} /></button>
      <button type="button" className="auth-secondary" onClick={() => { setResetView(false); setResetMessage(""); setError(""); }}>{locale === "bn" ? "লগইন স্ক্রিনে ফিরুন" : "Zur Anmeldung zurück"}</button>
    </form> : <form onSubmit={submit} className="form-stack">
      {register && <label>{t("name")}<input value={name} onChange={e => setName(e.target.value)} placeholder={locale === "bn" ? "যেমন: আমিনা" : "z. B. Amina"} required /></label>}
      <label>{demo && !register ? (locale === "bn" ? "ইমেইল / ডেমো অ্যাডমিন আইডি" : "E-Mail / Demo-Admin-ID") : t("email")}<input type={demo && !register ? "text" : "email"} autoComplete="username" value={email} onChange={e => setEmail(e.target.value)} placeholder={demo && !register ? (locale === "bn" ? "ইমেইল বা ডেমো অ্যাডমিন আইডি" : "E-Mail oder Demo-Admin-ID") : "name@example.com"} required /></label>
      {register && <><label>{t("phone")}<input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="+49 ..." required /></label><label>{t("district")}<select value={district} onChange={e => setDistrict(e.target.value)}>{["Altona", "Eimsbüttel", "Wandsbek", "Hamburg-Mitte", "Harburg", "Bergedorf"].map(area => <option key={area}>{area}</option>)}</select></label></>}
      <label>{t("password")}<input type="password" autoComplete={register ? "new-password" : "current-password"} value={password} onChange={e => setPassword(e.target.value)} minLength={register ? 6 : undefined} required /></label>
      {!register && <button type="button" className="forgot-password" onClick={() => { setResetView(true); setResetMessage(""); setError(""); }}>{locale === "bn" ? "পাসওয়ার্ড ভুলে গেছেন?" : "Passwort vergessen?"}</button>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button button-dark wide-button" disabled={busy}>{busy ? "…" : register ? t("register") : t("signIn")}<ArrowRight size={16} /></button>
    </form>}
    <p className="auth-footnote">{demo ? (locale === "bn" ? "এটি নিরাপদ অ্যাকাউন্ট নয়; আসল ব্যক্তিগত তথ্য বা পাসওয়ার্ড ব্যবহার করবেন না।" : "Nur Vorschau, kein sicheres Konto. Keine echten persönlichen Daten oder Passwörter verwenden.") : (locale === "bn" ? "যোগাযোগের তথ্য শুধু অর্ডার সমন্বয়ের জন্য ব্যবহৃত হবে।" : "Kontaktdaten werden nur zur Abstimmung Ihrer Bestellung verwendet.")}</p>
    {demo && <button className="demo-admin-link" type="button" onClick={() => { previewAdmin(); setTab("admin"); onClose(); }}>{locale === "bn" ? "শুধু ডেমো: অ্যাডমিন প্রিভিউ" : "Nur Demo: Admin-Vorschau"}</button>}
  </div></div>;
}

function WishlistPage({ onLogin, notify }: { onLogin: () => void; notify: (message: string) => void }) {
  const { t, locale, user, wishes, addWish, acceptWish } = useApp();
  const [dish, setDish] = useState(""); const [description, setDescription] = useState(""); const [date, setDate] = useState("");
  const [error, setError] = useState(""); const [busy, setBusy] = useState(false);
  async function submit(e: FormEvent) { e.preventDefault(); if (!user || user.role !== "buyer") return onLogin(); setBusy(true); setError(""); try { await addWish(dish, description, date); setDish(""); setDescription(""); setDate(""); notify(locale === "bn" ? "আপনার অনুরোধ পৌঁছে গেছে।" : "Ihr Wunsch wurde übermittelt."); } catch (reason) { setError(reason instanceof Error ? reason.message : "Request failed."); } finally { setBusy(false); } }
  return <main className="interior-page"><div className="interior-heading"><span className="section-kicker">COMMUNITY WISH LIST</span><h1>{t("wishlistTitle")}</h1><p>{t("wishlistText")}</p></div>
    <div className="wish-layout"><form className="wish-form" onSubmit={submit}><p className="quote-notice">{locale === "bn" ? "এটি অর্ডার নয়। খাবার ও পরিমাণ আলোচনা করে দাম জানানো হবে; আপনার সম্মতি ছাড়া অর্ডার হবে না।" : "Dies ist noch keine Bestellung. Der Preis wird nach Absprache mitgeteilt; ohne Ihre Zustimmung wird nichts bestellt."}</p><label>{t("wishName")}<input value={dish} onChange={e => setDish(e.target.value)} placeholder={locale === "bn" ? "যেমন: ইলিশ ভাপা" : "z. B. Ilish Bhapa"} required /></label><label>{t("wishDetails")}<textarea value={description} onChange={e => setDescription(e.target.value)} placeholder={locale === "bn" ? "কতজনের জন্য, ঝাল কেমন…" : "Portionen, Schärfe …"} rows={3} /></label><label>{t("wishDate")}<input value={date} onChange={e => setDate(e.target.value)} placeholder={locale === "bn" ? "যেমন: শুক্রবার" : "z. B. Freitag"} /></label>{error && <p className="form-error" role="alert">{error}</p>}<button disabled={busy} className="button button-dark wide-button">{t("sendWish")}<ArrowRight size={16} /></button>{!user && <small className="muted-note">{t("login")}</small>}</form>
      <div className="wish-board"><div className="board-head"><h2>{locale === "bn" ? "কমিউনিটির ইচ্ছেগুলো" : "Wünsche aus der Community"}</h2><span>{wishes.length.toString().padStart(2, "0")}</span></div>{wishes.map(wish => <article className="wish-card" key={wish.id}><span className={`wish-status ${wish.status}`}>{wish.status === "open" ? t("open") : t("accepted")}</span><h3>{wish.dish}</h3><p>{wish.description || (locale === "bn" ? "বিশেষ কোনো নির্দেশনা নেই" : "Keine weiteren Angaben")}</p><div className="wish-card-bottom"><span>{wish.date || "—"}</span>{wish.alias && <span>{wish.alias}</span>}{user?.role === "seller" && wish.status === "open" && <button onClick={() => acceptWish(wish.id)}>{t("acceptWish")}<ArrowRight size={14} /></button>}</div></article>)}</div>
    </div>
  </main>;
}

function SellerPage({ onLogin, notify }: { onLogin: () => void; notify: (message: string) => void }) {
  const { t, locale, user, addDish, wishes, acceptWish, requestSeller, siteSettings } = useApp();
  const [applicationError, setApplicationError] = useState("");
  const [applicationBusy, setApplicationBusy] = useState(false);
  const [traditionBn, setTraditionBn] = useState("");
  const [traditionDe, setTraditionDe] = useState("");
  const [publishError, setPublishError] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [title, setTitle] = useState(""); const [titleDe, setTitleDe] = useState(""); const [description, setDescription] = useState(""); const [descriptionDe, setDescriptionDe] = useState(""); const [historyBn, setHistoryBn] = useState(""); const [historyDe, setHistoryDe] = useState(""); const [tasteBn, setTasteBn] = useState(""); const [tasteDe, setTasteDe] = useState(""); const [base, setBase] = useState("8"); const [prep, setPrep] = useState(locale === "bn" ? "আগামীকাল · ১২:০০–১৪:০০" : "Morgen · 12:00–14:00"); const [category, setCategory] = useState<Dish["category"]>("curry"); const [image, setImage] = useState("/images/kala-bhuna.jpg"); const [spice, setSpice] = useState<Dish["spice"]>(2); const [addonName, setAddonName] = useState(""); const [addonNameDe, setAddonNameDe] = useState(""); const [addonPrice, setAddonPrice] = useState("");
  const platformFee = platformFeeFor(Number(base || 0), siteSettings.feePercent);
  if (!user) return <AccessNotice title={t("sellerTitle")} body={t("sellerText")} onLogin={onLogin} />;
  if (user.role === "buyer") return <main className="interior-page"><div className="interior-heading"><span className="section-kicker">FOR OUR HOME COOKS</span><h1>{t("sellerTitle")}</h1><p>{t("sellerText")}</p></div><div className="application-card"><span className="access-icon"><HandHeart size={23} /></span><div><h2>{locale === "bn" ? "আপনার রান্না ভাগ করে নিন" : "Teilen Sie Ihre Küche"}</h2><p>{user.sellerRequested ? (locale === "bn" ? "আপনার আবেদন জমা হয়েছে। অ্যাডমিন আপনার দেওয়া যোগাযোগের মাধ্যমে কথা বলবেন। অনুমোদনের পর কুক পোর্টাল ব্যবহার করতে পারবেন।" : "Ihr Antrag ist eingegangen. Die Administration kontaktiert Sie über Ihre angegebenen Kontaktdaten. Nach Freigabe erhalten Sie Zugang.") : (locale === "bn" ? "কুক হিসেবে সরাসরি যোগ দেওয়া যায় না। আবেদন পাঠালে অ্যাডমিন আপনার সঙ্গে যোগাযোগ করবেন।" : "Ein direkter Beitritt als Koch ist nicht möglich. Nach Ihrer Bewerbung kontaktiert Sie die Administration.")}</p>{applicationError && <p className="form-error" role="alert">{applicationError}</p>}{!user.sellerRequested && <button className="button button-dark" disabled={applicationBusy} onClick={async () => { setApplicationBusy(true); setApplicationError(""); try { await requestSeller(); } catch (error) { setApplicationError(error instanceof Error ? error.message : "Request failed."); } finally { setApplicationBusy(false); } }}>{locale === "bn" ? "কুক হিসেবে আবেদন করুন" : "Kochkonto beantragen"}<ArrowRight size={16} /></button>}</div></div></main>;
  const seller = user;
  async function publish(e: FormEvent) {
    e.preventDefault();
    if (publishing) return;
    if (!traditionBn.trim() || !traditionDe.trim()) {
      setPublishError(locale === "bn" ? "রেসিপির এলাকা বা ধারাটি দুই ভাষায় লিখুন।" : "Bitte die Rezepttradition in beiden Sprachen angeben.");
      return;
    }
    if (addonName.trim() && !addonPrice) {
      notify(locale === "bn" ? "অতিরিক্ত আইটেমের মূল্য দিন।" : "Bitte den Preis für das Extra angeben.");
      return;
    }
    setPublishing(true); setPublishError("");
    try { await addDish({
      title: { bn: title, de: titleDe }, description: { bn: description, de: descriptionDe },
      tradition: { bn: traditionBn.trim(), de: traditionDe.trim() },
      history: { bn: historyBn, de: historyDe },
      taste: { bn: tasteBn, de: tasteDe }, category, spice,
      image, basePrice: Number(base), fee: platformFeeFor(Number(base), siteSettings.feePercent),
      prep: { bn: prep, de: prep }, sellerId: seller.uid, alias: seller.alias || "Kitchen #HH-01",
      addons: addonName.trim() ? [{ id: `addon-${Date.now()}`, name: { bn: addonName.trim(), de: addonNameDe.trim() || addonName.trim() }, price: Number(addonPrice) }] : [],
      available: true,
    });
    setTitle(""); setTitleDe(""); setDescription(""); setDescriptionDe(""); setHistoryBn(""); setHistoryDe(""); setTasteBn(""); setTasteDe(""); setAddonName(""); setAddonNameDe(""); setAddonPrice(""); setTraditionBn(""); setTraditionDe(""); notify(locale === "bn" ? "আপনার পদ মেনুতে প্রকাশিত হয়েছে।" : "Gericht wurde veröffentlicht.");
    } catch (error) {
      setPublishError(error instanceof Error ? error.message : "Could not publish the dish.");
    } finally { setPublishing(false); }
  }
  const openWishes = wishes.filter(w => w.status === "open");
  return <main className="interior-page"><div className="interior-heading"><span className="section-kicker">FOR OUR HOME COOKS</span><h1>{t("sellerTitle")}</h1><p>{t("sellerText")}</p><span className="alias-tag"><ShieldCheck size={14} />{user.alias || "Kitchen #HH-01"} · PRIVATE</span></div>
    <MysteryBoxPublisher />
    <section className="tradition-entry"><h2>{locale === "bn" ? "আপনার রেসিপির গল্প" : "Die Herkunft Ihres Rezepts"}</h2><p>{locale === "bn" ? "একই খাবারের আলাদা রেসিপি চিনতে যে অঞ্চল বা রন্ধন ধারা অনুসরণ করছেন তা লিখুন, যেমন ঢাকাই ঘরোয়া ধারা। নাম বা ফোন নম্বর লিখবেন না।" : "Geben Sie die Region oder Kochtradition an, um ähnliche Gerichte zu unterscheiden, z. B. Dhaka-Hausart. Bitte keinen Namen oder Telefonnummer angeben."}</p><div className="price-inputs"><label>বাংলা<input value={traditionBn} onChange={event => setTraditionBn(event.target.value)} placeholder="যেমন: ঢাকাই ঘরোয়া ধারা" /></label><label>Deutsch<input value={traditionDe} onChange={event => setTraditionDe(event.target.value)} placeholder="z. B. Dhaka-Hausart" /></label></div>{publishError && <p className="form-error" role="alert">{publishError}</p>}{publishing && <p>{locale === "bn" ? "সংরক্ষণ হচ্ছে…" : "Wird gespeichert…"}</p>}</section>
    <div className="seller-layout"><form className="publish-form" onSubmit={publish}><h2>{locale === "bn" ? "নতুন পদ যোগ করুন" : "Gericht hinzufügen"}</h2><label>বাংলা · {locale === "bn" ? "খাবারের নাম" : "Gerichtname"}<input value={title} onChange={e => setTitle(e.target.value)} required /></label><label>Deutsch · Gerichtname<input value={titleDe} onChange={e => setTitleDe(e.target.value)} required /></label><label>{locale === "bn" ? "সংক্ষিপ্ত বিবরণ" : "Kurzbeschreibung"} · বাংলা<textarea value={description} onChange={e => setDescription(e.target.value)} rows={2} /></label><label>Kurzbeschreibung · Deutsch<textarea value={descriptionDe} onChange={e => setDescriptionDe(e.target.value)} rows={2} /></label><label>{t("history")} · বাংলা<textarea value={historyBn} onChange={e => setHistoryBn(e.target.value)} rows={2} required /></label><label>{t("history")} · Deutsch<textarea value={historyDe} onChange={e => setHistoryDe(e.target.value)} rows={2} required /></label><label>{t("taste")} · বাংলা<textarea value={tasteBn} onChange={e => setTasteBn(e.target.value)} rows={2} required /></label><label>{t("taste")} · Deutsch<textarea value={tasteDe} onChange={e => setTasteDe(e.target.value)} rows={2} required /></label><label>{locale === "bn" ? "বিভাগ" : "Kategorie"}<select value={category} onChange={e => setCategory(e.target.value as Dish["category"])}>{categories.slice(1).map(cat => <option key={cat} value={cat}>{t(cat)}</option>)}</select></label><label>{locale === "bn" ? "ঝালের মাত্রা" : "Schärfe"}<select value={spice} onChange={e => setSpice(Number(e.target.value) as Dish["spice"])}><option value={1}>{t("mild")}</option><option value={2}>{t("medium")}</option><option value={3}>{t("hot")}</option></select></label><label>{locale === "bn" ? "খাবারের ছবি" : "Gerichtebild"}<select value={image} onChange={e => setImage(e.target.value)}><option value="/images/kala-bhuna.jpg">Kala Bhuna</option><option value="/images/chicken-biryani.jpg">Chicken Biryani</option><option value="/images/vegetable-samosa.jpg">Vegetable Samosa</option><option value="/images/paratha-dal.jpg">Paratha & Dal</option><option value="/images/saffron-kheer.jpg">Saffron Kheer</option><option value="/images/dal-puri.jpg">Dal Puri</option><option value="/images/menu/goru-bhuna.jpg">Goru Bhuna</option><option value="/images/menu/murgi-bhuna.jpg">Murgi Bhuna</option><option value="/images/menu/hash-bhuna.jpg">Hash Bhuna</option><option value="/images/menu/chicken-khichuri.jpg">Chicken Khichuri</option><option value="/images/menu/beef-tehari.jpg">Beef Tehari</option><option value="/images/menu/singara.jpg">Singara</option><option value="/images/menu/patties.jpg">Patties</option><option value="/images/menu/sandwich.jpg">Sandwich</option><option value="/images/menu/kalo-jam.jpg">Kalo Jam</option></select></label><label>{locale === "bn" ? "অতিরিক্ত আইটেম (ঐচ্ছিক)" : "Extra (optional)"}<input value={addonName} onChange={e => setAddonName(e.target.value)} placeholder="বাংলা নাম" /></label><label>Extra · Deutsch<input value={addonNameDe} onChange={e => setAddonNameDe(e.target.value)} /></label><label>{locale === "bn" ? "অতিরিক্ত মূল্য (€)" : "Aufpreis (€)"}<input type="number" min="0.01" step="0.01" value={addonPrice} onChange={e => setAddonPrice(e.target.value)} /></label><label>{t("basePrice")}<input type="number" min="0.5" step="0.5" value={base} onChange={e => setBase(e.target.value)} required /></label><div className="final-price-row"><span>{t("basePrice")} {euro(Number(base || 0))}<small> + {t("serviceFee")} {siteSettings.feePercent}% = {euro(platformFee)}</small></span><b>{t("finalPrice")} {euro(Number(base || 0) + platformFee)}</b></div><label>{t("orderTime")}<input value={prep} onChange={e => setPrep(e.target.value)} /></label><button className="button button-dark wide-button">{t("publish")}<ArrowRight size={16} /></button></form>
      <div className="seller-side"><section className="seller-tip"><span className="tip-icon"><HandHeart size={20} /></span><h3>{locale === "bn" ? "আপনার রান্নাই পরিচয়" : "Ihre Küche spricht für sich"}</h3><p>{locale === "bn" ? "ক্রেতাদের কাছে আপনার নাম বা ফোন নম্বর প্রকাশ করা হয় না। অর্ডার এলে কমিউনিটি প্রতিনিধি আপনার সঙ্গে সমন্বয় করবেন।" : "Name und Telefonnummer werden Käufer:innen nicht angezeigt. Bei einer Bestellung koordiniert unser Team die nächsten Schritte mit Ihnen."}</p></section><section className="wish-mini"><div className="board-head"><h2>{locale === "bn" ? "নতুন খাবারের অনুরোধ" : "Neue Essenswünsche"}</h2><span>{openWishes.length}</span></div>{openWishes.map(wish => <article key={wish.id} className="wish-mini-item"><div><b>{wish.dish}</b><small>{wish.description}</small></div><button onClick={() => { acceptWish(wish.id); notify(locale === "bn" ? "আপনি অনুরোধটি গ্রহণ করেছেন।" : "Wunsch übernommen."); }} aria-label={t("acceptWish")}><Check size={16} /></button></article>)}{openWishes.length === 0 && <p className="data-empty">{locale === "bn" ? "নতুন কোনো অনুরোধ নেই।" : "Keine neuen Wünsche."}</p>}</section>
        <SellerOrders />
      </div>
    </div>
  </main>;
}

function MysteryBoxPublisher() {
  const { user, locale, dishes, siteSettings, addDish } = useApp();
  const platformFee = includedPlatformFee(6, siteSettings.feePercent);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const published = dishes.some(dish => dish.sellerId === user?.uid && dish.variants?.some(variant => variant.id === "small") && dish.title.bn === "মিস্ট্রি বক্স");
  return <section className="tradition-entry"><h2>{locale === "bn" ? "মিস্ট্রি বক্স রান্না করবেন?" : "Eine Überraschungsbox anbieten?"}</h2><p>{locale === "bn" ? "€৬, €৮ বা €১০—ক্রেতা বাজেট বেছে নেবেন, আপনি সেই বাজেটে খাবার ঠিক করবেন। অ্যালার্জি ও খাবারের বিধিনিষেধ আগে নিশ্চিত করুন। এই দামেই সার্ভিস চার্জ অন্তর্ভুক্ত।" : "Kund:innen wählen 6 €, 8 € oder 10 €; Sie stellen das Essen passend zum Budget zusammen. Allergien und Einschränkungen vorher abklären. Die Servicegebühr ist enthalten."}</p>
    <button className="button button-dark" disabled={busy || published} onClick={async () => {
      if (!user || busy) return;
      setMessage("");
      if (platformFee > 6) { setMessage(locale === "bn" ? "সার্ভিস চার্জ €৬-এর বেশি হলে বক্স প্রকাশ করা যাবে না।" : "Die Servicegebühr darf für diese Box nicht über 6 € liegen."); return; }
      setBusy(true);
      try { await addDish(makeMysteryBox(user.uid, user.alias || "Community kitchen", platformFee)); setMessage(locale === "bn" ? "মিস্ট্রি বক্স প্রকাশিত হয়েছে।" : "Überraschungsbox veröffentlicht."); }
      catch (error) { setMessage(error instanceof Error ? error.message : "Could not publish mystery box."); }
      finally { setBusy(false); }
    }}>{published ? (locale === "bn" ? "আপনার বক্স প্রকাশিত" : "Ihre Box ist veröffentlicht") : (locale === "bn" ? "মিস্ট্রি বক্স মেনুতে দিন" : "Überraschungsbox anbieten")}</button>{message && <p role="status">{message}</p>}
  </section>;
}

function AdminPage({ onLogin, notify }: { onLogin: () => void; notify: (message: string) => void }) {
  const { t, locale, user, orders, ledger, dishes, updatePayment, updateOrderStatus, addExpense, sellerApplicants, markSellerContacted, approveSeller } = useApp();
  const [applicationError, setApplicationError] = useState("");
  const [expense, setExpense] = useState(""); const [amount, setAmount] = useState("");
  const [docOrder, setDocOrder] = useState<CommunityOrder | null>(null);
  const [editOrder, setEditOrder] = useState<CommunityOrder | null>(null);
  if (!user || user.role !== "admin") return <AccessNotice title={t("adminTitle")} body={locale === "bn" ? "এই অংশটি শুধু কমিউনিটি অ্যাডমিনদের জন্য।" : "Dieser Bereich ist nur für Administrator:innen."} onLogin={onLogin} />;
  const reportLedger = isFirebaseConfigured ? [
    ...ledger.filter(row => row.kind === "expense"),
    ...orders.flatMap(order => [
      { id: `${order.id}-sale`, kind: "sale" as const, detail: `${order.code} · ${order.items.map(line => line.dish.title[locale]).join(", ")}`, amount: order.total, payment: order.payment, cook: order.items[0]?.dish.alias || "Community" },
      { id: `${order.id}-fee`, kind: "fee" as const, detail: `Service fee · ${order.code}`, amount: order.feeTotal, payment: order.payment, cook: order.items[0]?.dish.alias || "Community" },
    ]),
  ] : ledger;
  const sales = reportLedger.filter(row => row.kind === "sale" && row.payment === "Completed").reduce((n, row) => n + row.amount, 0);
  const fees = reportLedger.filter(row => row.kind === "fee" && row.payment === "Completed").reduce((n, row) => n + row.amount, 0);
  const costs = Math.abs(reportLedger.filter(row => row.kind === "expense").reduce((n, row) => n + row.amount, 0));
  function saveExpense(e: FormEvent) { e.preventDefault(); addExpense(expense, Number(amount)); setExpense(""); setAmount(""); notify(locale === "bn" ? "খরচ যোগ হয়েছে।" : "Ausgabe hinzugefügt."); }
  const bn = locale === "bn";
  return <main className="interior-page admin-page"><div className="interior-heading"><span className="section-kicker">INTERNAL · ADMIN</span><h1>{t("adminTitle")}</h1><p>{bn ? "কমিউনিটির অর্ডার, এডিট, বাজারের তালিকা, দিনভিত্তিক সারাংশ ও হিসাব।" : "Bestellungen bearbeiten, Einkaufsliste, Tagesübersicht & Finanzen."}</p></div>
    <div className="metric-grid"><Metric label={bn ? "সম্পন্ন বিক্রি" : "Abgeschlossene Verkäufe"} value={euro(sales)} /><Metric label={bn ? "সার্ভিস চার্জ" : "Servicegebühren"} value={euro(fees)} /><Metric label={bn ? "কমিউনিটি খরচ" : "Community-Ausgaben"} value={euro(costs)} /><Metric label="P&L" value={euro(fees - costs)} /></div>
    <nav aria-label="Admin sections" style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "16px 0 20px", padding: "10px 12px", background: "#fff", border: "1px solid #e7e5e4", borderRadius: 14 }}>
      <a className="button admin-secondary" href="#admin-orders">{bn ? "অর্ডার ও এডিট" : "Bestellungen"}</a>
      <a className="button admin-secondary" href="#admin-phone">{bn ? "ফোন অর্ডার" : "Telefon"}</a>
      <a className="button admin-secondary" href="#admin-shopping">{bn ? "বাজারের তালিকা" : "Einkaufsliste"}</a>
      <a className="button admin-secondary" href="#admin-daywise">{bn ? "দিনভিত্তিক সারাংশ" : "Tagesübersicht"}</a>
      <a className="button admin-secondary" href="#admin-delivery">{bn ? "ডেলিভারি" : "Lieferung"}</a>
      <a className="button admin-secondary" href="#admin-products">{bn ? "পণ্য ও দাম" : "Produkte"}</a>
      <a className="button admin-secondary" href="#admin-finance">{bn ? "বিক্রি ও হিসাব" : "Finanzen"}</a>
      <a className="button admin-secondary" href="#admin-settings">{bn ? "সেটিংস" : "Einstellungen"}</a>
    </nav>
    {!isFirebaseConfigured && <DemoAdminCredentials />}
    <div id="admin-orders" className="admin-columns" style={{ marginBottom: 20 }}><section className="data-card" style={{ gridColumn: "1 / -1" }}><div className="board-head"><h2>{t("orders")} ({bn ? "এডিট ও ইনভয়েস" : "Bearbeiten & Beleg"})</h2><span>{orders.length.toString().padStart(2, "0")}</span></div>{orders.length === 0 ? <p className="data-empty">{bn ? "এখনো কোনো অর্ডার আসেনি।" : "Noch keine Bestellungen."}</p> : orders.map(order => <div className="order-row" key={order.id}><div><b>{order.code}</b>{order.source === "phone" && <small style={{ marginLeft: 6, color: "#166534", fontWeight: 600 }}>{bn ? "[ফোন]" : "[Tel]"}</small>}<small>{order.buyerName} · {order.buyerPhone || "—"}{order.buyerAddress ? ` · ${order.buyerAddress}` : ""}</small><small>{order.items.map(x => `${x.quantity} × ${x.dish.title[locale]}${x.variant ? ` (${x.variant.name[locale]} · ${euro(x.variant.price)})` : ""}`).join(", ")}</small>{order.discountAmount ? <small style={{ color: "#166534" }}>{bn ? "ডিসকাউন্ট:" : "Rabatt:"} −{euro(order.discountAmount)}</small> : null}{order.requestedFor && <small>{bn ? "পছন্দের সময় (নিশ্চিত নয়)" : "Wunschtermin (nicht bestätigt)"}: {formatRequestedFor(order.requestedFor)}</small>}{order.note && <small>{order.note}</small>}<OrderPriceFlag order={order} /></div><strong>{euro(order.total)}</strong><div className="order-selects"><select aria-label="Order status" value={order.status} onChange={e => updateOrderStatus(order.id, e.target.value)}><option value="pending">{t("pending")}</option><option value="accepted">{bn ? "গ্রহণ করা হয়েছে" : "Angenommen"}</option><option value="preparing">{bn ? "রান্না হচ্ছে" : "In Zubereitung"}</option><option value="ready">{bn ? "প্রস্তুত" : "Bereit"}</option><option value="completed">{t("completed")}</option><option value="cancelled">{t("cancelled")}</option></select><select aria-label={t("payment")} value={order.payment} onChange={e => updatePayment(order.id, e.target.value as CommunityOrder["payment"])}><option>Pending</option><option>Completed</option><option>Cancelled</option></select><button type="button" className="button button-dark" onClick={() => setEditOrder(order)}>{bn ? "এডিট" : "Bearbeiten"}</button><button type="button" className="button admin-secondary" onClick={() => setDocOrder(order)}>{bn ? "ডেলিভারি নোট / ইনভয়েস" : "Beleg / Lieferschein"}</button></div></div>)}</section></div>
    <div id="admin-phone"><PhoneOrderPanel onCreated={order => { setDocOrder(order); notify(bn ? `ফোন অর্ডার ${order.code} সংরক্ষিত হয়েছে।` : `Telefonbestellung ${order.code} gespeichert.`); }} /></div>
    <div id="admin-shopping"><ShoppingListPanel notify={notify} /></div>
    <div id="admin-daywise"><DayWiseSummaryPanel notify={notify} /></div>
    <div id="admin-delivery"><DeliveryManagement /></div>
    <section className="application-list"><div className="board-head"><h2>{bn ? "কুক হওয়ার আবেদন" : "Kochkonto-Anträge"}</h2><span>{sellerApplicants.length.toString().padStart(2, "0")}</span></div>{applicationError && <p className="form-error" role="alert">{applicationError}</p>}{sellerApplicants.length === 0 ? <p className="data-empty">{bn ? "নতুন কোনো আবেদন নেই।" : "Keine offenen Anträge."}</p> : sellerApplicants.map(applicant => <div className="application-row" key={applicant.uid}><div><b>{applicant.name}</b><small>{applicant.email} · {applicant.phone} · {applicant.district}</small><small>{applicant.sellerContacted ? (bn ? "যোগাযোগ করা হয়েছে" : "Kontaktiert") : (bn ? "যোগাযোগের অপেক্ষায়" : "Kontakt ausstehend")}</small></div>{!applicant.sellerContacted ? <button className="button button-dark" onClick={async () => { setApplicationError(""); try { await markSellerContacted(applicant.uid); } catch (error) { setApplicationError(error instanceof Error ? error.message : "Update failed."); } }}>{bn ? "যোগাযোগ করেছি" : "Kontakt erfolgt"}<Check size={14} /></button> : <button className="button button-dark" onClick={async () => { setApplicationError(""); try { await approveSeller(applicant.uid); } catch (error) { setApplicationError(error instanceof Error ? error.message : "Approval failed."); } }}>{bn ? "অনুমোদন" : "Freigeben"}<Check size={14} /></button>}</div>)}</section>
    <div id="admin-products"><ProductManager /></div>
    <div id="admin-finance">
      <SalesMonitor />
      <div className="admin-side" style={{ display: "grid", gap: 16, gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", marginTop: 16 }}>
        <section className="data-card"><div className="board-head"><h2>{t("compare")}</h2><span>{dishes.length}</span></div><div className="comparison-table"><div className="comparison-head"><span>{bn ? "পদ / কিচেন" : "Gericht / Küche"}</span><span>{bn ? "মূল" : "Basis"}</span><span>Fee</span><span>{bn ? "মোট" : "Gesamt"}</span></div>{dishes.map(dish => <div className="comparison-row" key={dish.id}><span><b>{dish.title[locale]}</b><small>{dish.alias}</small></span><span>{euro(dish.basePrice)}</span><span>{euro(dish.fee)}</span><strong>{euro(dish.basePrice + dish.fee)}</strong></div>)}</div></section>
        <section className="data-card"><div className="board-head"><h2>{t("addExpense")}</h2><span>€</span></div><form className="expense-form" onSubmit={saveExpense}><input value={expense} onChange={e => setExpense(e.target.value)} placeholder={bn ? "খরচের বিবরণ" : "Beschreibung"} required /><input type="number" min="0.01" step="0.01" value={amount} onChange={e => setAmount(e.target.value)} placeholder={t("amount")} required /><button className="button button-dark">{t("addExpense")}<Plus size={15} /></button></form></section>
      </div>
      <section className="ledger-card" style={{ marginTop: 16 }}><div className="board-head"><h2>{t("ledger")}</h2><span>{reportLedger.length.toString().padStart(2, "0")}</span></div>{reportLedger.map(row => <div className="ledger-row" key={row.id}><span className={`ledger-dot ${row.kind}`} /><span className="ledger-detail"><b>{row.detail}</b><small>{row.cook}</small></span><span>{row.payment}</span><strong className={row.kind === "expense" ? "expense-value" : ""}>{row.kind === "expense" ? "−" : "+"}{euro(Math.abs(row.amount))}</strong></div>)}</section>
    </div>
    <div id="admin-settings" className="admin-tools-grid" style={{ marginTop: 16 }}><PlatformFeeSettings /><AppearanceSettings /></div>
    {docOrder && <OrderDocumentsModal order={docOrder} onClose={() => setDocOrder(null)} />}
    {editOrder && <OrderEditModal order={editOrder} onClose={() => setEditOrder(null)} onSaved={() => { setEditOrder(null); notify(bn ? "অর্ডার আপডেট হয়েছে।" : "Bestellung aktualisiert."); }} />}
  </main>;
}


function DeliveryManagement() {
  const { orders, locale, updateDeliveryStatus } = useApp();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const deliveries = orders.filter(order => order.fulfilment === "delivery");
  return <section className="data-card delivery-management"><div className="board-head"><h2>{locale === "bn" ? "ডেলিভারির অবস্থা" : "Lieferstatus"}</h2><span>{deliveries.length}</span></div><p>{locale === "bn" ? "প্রতিনিধি যোগাযোগের পর অবস্থা নিজে আপডেট করবেন; এটি GPS ট্র্যাকিং নয়।" : "Status nach persönlicher Abstimmung manuell aktualisieren; keine GPS-Verfolgung."}</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    {deliveries.length === 0 && <p>{locale === "bn" ? "এখনো ডেলিভারি অর্ডার নেই।" : "Noch keine Lieferbestellungen."}</p>}
    {deliveries.map(order => <div className="dish-status-row" key={order.id}><div><b>{order.code}</b><small>{order.requestedFor ? `${locale === "bn" ? "পছন্দের সময়" : "Wunschtermin"}: ${formatRequestedFor(order.requestedFor)}` : (locale === "bn" ? "নির্দিষ্ট সময় চাওয়া হয়নি" : "Kein Wunschtermin")}</small></div><select aria-label={`${order.code} ${locale === "bn" ? "ডেলিভারির অবস্থা" : "Lieferstatus"}`} value={order.deliveryStatus ?? "awaiting_coordination"} disabled={busy !== null} onChange={async event => {
      const status = deliveryStatuses.find(item => item === event.target.value);
      if (!status) { setError("Invalid delivery status."); return; }
      setBusy(order.id); setError("");
      try { await updateDeliveryStatus(order.id, status); }
      catch (reason) { setError(reason instanceof Error ? reason.message : "Could not update delivery status."); }
      finally { setBusy(null); }
    }}>{deliveryStatuses.map(status => <option key={status} value={status}>{deliveryStatusLabel(status, locale)}</option>)}</select></div>)}
  </section>;
}

function DemoAdminCredentials() {
  const { locale, setDemoAdminCredentials } = useApp();
  const [id, setId] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  return <section className="data-card demo-credentials"><div className="board-head"><h2>{locale === "bn" ? "ডেমো অ্যাডমিন লগইন তৈরি" : "Demo-Admin-Anmeldung einrichten"}</h2></div>
    <p>{locale === "bn" ? "শুধু এই ব্রাউজারের অসুরক্ষিত ডেমোর জন্য। আসল পাসওয়ার্ড বা ব্যক্তিগত তথ্য ব্যবহার করবেন না।" : "Nur für diese unsichere Browser-Demo. Keine echten Passwörter oder persönlichen Daten verwenden."}</p>
    <form className="demo-credentials-form" onSubmit={async event => {
      event.preventDefault(); setBusy(true); setMessage("");
      try { await setDemoAdminCredentials(id, password); setPassword(""); setMessage(locale === "bn" ? "ডেমো লগইন সংরক্ষিত হয়েছে।" : "Demo-Anmeldung gespeichert."); }
      catch (error) { setMessage(error instanceof Error ? error.message : "Could not save demo credentials."); }
      finally { setBusy(false); }
    }}><label>{locale === "bn" ? "ডেমো আইডি" : "Demo-ID"}<input value={id} onChange={event => setId(event.target.value)} required autoComplete="off" /></label><label>{locale === "bn" ? "ডেমো পাসওয়ার্ড" : "Demo-Passwort"}<input type="password" value={password} onChange={event => setPassword(event.target.value)} required autoComplete="new-password" /></label><button className="button button-dark" disabled={busy}>{locale === "bn" ? "ডেমো লগইন সংরক্ষণ" : "Demo-Anmeldung speichern"}</button></form>
    {message && <p role="status">{message}</p>}
  </section>;
}



function Metric({ label, value }: { label: string; value: string }) {
  return <article className="metric-card"><span>{label}</span><b>{value}</b><ArrowDownRight size={16} /></article>;
}

function AccessNotice({ title, body, onLogin }: { title: string; body: string; onLogin: () => void }) {
  const { locale } = useApp();
  return <main className="access-wrap"><div className="access-card"><span className="access-icon"><ShieldCheck size={23} /></span><span className="section-kicker">COMMUNITY ACCOUNT</span><h1>{title}</h1><p>{body}</p><button className="button button-dark" onClick={onLogin}>{locale === "bn" ? "প্রবেশ করুন" : "Anmelden"}<ArrowRight size={16} /></button><small>{locale === "bn" ? "কুক হতে প্রথমে সদস্য হিসেবে নিবন্ধন করে আবেদন করুন।" : "Für ein Kochkonto zuerst registrieren und bewerben."}</small></div></main>;
}
