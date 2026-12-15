"use client";

import type { ComponentType, ReactNode } from "react";
import { useApp } from "../context";
import { menuItemPrice } from "../lib/menu-products";
import type { Localized } from "../types";
import {
  priceOnRequest, pricePerKgOnRequest, riceItems, snackItems, specialItems, sweetItems, type MenuBookItem,
} from "../lib/menu-book";

const total = 6;
const bnDigits = (value: number) => value.toString().padStart(2, "0").replace(/\d/g, digit => "০১২৩৪৫৬৭৮৯"[Number(digit)]);

function Sheet({ className, page, children }: { className: string; page: number; children: ReactNode }) {
  return (
    <article className={`menu-sheet ${className}`}>
      <div className="sheet-inner">
        {children}
        <footer className="sheet-foot"><span>MUSAFIR CAFÉ · HAMBURG</span><span>{bnDigits(page)} / {bnDigits(total)}</span></footer>
      </div>
    </article>
  );
}

function SheetHead({ kicker, title, sub }: { kicker: string; title: Localized; sub: Localized }) {
  return (
    <header className="sheet-head">
      <span className="sheet-kicker">{kicker}</span>
      <h2>{title.bn}</h2>
      <p className="sheet-sub">{sub.bn}</p>
      <p className="sheet-de">{title.de} · {sub.de}</p>
    </header>
  );
}

function Price({ item, fallback = priceOnRequest }: { item: MenuBookItem; fallback?: Localized }) {
  const { dishes } = useApp();
  const live = menuItemPrice(dishes, item.id);
  if (live) {
    const amount = `€${live.price.toFixed(2)}`;
    return <b className="sheet-price sheet-price-live">{amount}{live.unit ? ` / ${live.unit.bn}` : ""}<small>{live.unit ? `${amount} pro ${live.unit.de}` : "inkl. Servicegebühr"}</small></b>;
  }
  const price = item.price ?? fallback;
  return <b className="sheet-price">{price.bn}<small>{price.de}</small></b>;
}

function PhotoCard({ item, className = "" }: { item: MenuBookItem; className?: string }) {
  return (
    <button type="button" className={`photo-card ${className}`} onClick={() => window.dispatchEvent(new CustomEvent("musafir-menu-detail", { detail: item }))} aria-label={`${item.name.bn} — বিস্তারিত`}>
      <img src={item.image} alt={`${item.name.bn} – ${item.name.de}`} />
      <div className="photo-card-text">
        <h3><span className="menu-code">{item.code}</span>{item.name.bn}<small>{item.name.de}</small></h3>
        <p>{item.description.bn}</p>
        <Price item={item} />
      </div>
    </button>
  );
}

export function CoverSheet() {
  return (
    <Sheet className="sheet-cover" page={1}>
      <div className="cover-collage" aria-hidden="true">
        {["/images/menu/goru-bhuna.jpg", "/images/chicken-biryani.jpg", "/images/menu/murgi-bhuna.jpg", "/images/menu/kalo-jam.jpg"].map(src => <img key={src} src={src} alt="" />)}
      </div>
      <div className="cover-content">
        <img className="cover-logo" src="/images/musafir-traveler-logo.png" alt="Musafir Café" />
        <span className="cover-kicker">MUSAFIR CAFÉ · HAMBURG</span>
        <h1>মুসাফির<br />মেনু বুক</h1>
        <p className="cover-de">Speisekarte · Hausgemacht &amp; Halal</p>
        <p className="cover-tag">ঘরের স্বাদ, হামবুর্গের টেবিলে</p>
        <div className="cover-special"><b>নতুন! ভুনা স্পেশাল</b><span>রুটি + সালাদ একদম ফ্রি</span></div>
        <div className="cover-badges"><span>হালাল</span><span>ঘরে তৈরি</span><span>৬০€+ ফ্রি ডেলিভারি</span></div>
      </div>
    </Sheet>
  );
}

export function SpecialSheet() {
  return (
    <Sheet className="sheet-special" page={2}>
      <div className="free-stamp" aria-label="Ruti und Salat gratis"><b>ফ্রি!</b><span>রুটি + সালাদ</span><small>GRATIS</small></div>
      <SheetHead
        kicker="★ স্পেশাল মেনু · SPECIAL ★"
        title={{ bn: "রুটি-মাংসের চ্যাম্পিয়ন হতে হবে!", de: "Werde Ruti-&-Fleisch-Champion!" }}
        sub={{ bn: "পেট ভরে খাই, বাকিটা পরে ভাবি।", de: "Erst satt essen, dann weiterdenken." }}
      />
      <div className="special-list">
        {specialItems.map((item, index) => (
          <button type="button" className={`special-row ${index % 2 ? "special-row-flip" : ""}`} key={item.id} onClick={() => window.dispatchEvent(new CustomEvent("musafir-menu-detail", { detail: item }))} aria-label={`${item.name.bn} — বিস্তারিত`}>
            <div className="special-photo"><img src={item.image} alt={`${item.name.bn} – ${item.name.de}`} /></div>
            <div className="special-text">
              <h3><span className="menu-code">{item.code}</span>{item.name.bn}<small>{item.name.de}</small></h3>
              <p>{item.description.bn}</p>
              <p className="sheet-de-line">{item.description.de}</p>
              <div className="special-chips">
                <span>মিনিমাম ২ কেজি · min. 2 kg</span>
                <span>তুর্কি ফ্ল্যাট ব্রেড · ৪ জন · Turkish flat bread</span>
                <span className="chip-free">+ রুটি ফ্রি</span>
                <span className="chip-free">+ সালাদ ফ্রি</span>
              </div>
              <Price item={item} fallback={pricePerKgOnRequest} />
            </div>
          </button>
        ))}
      </div>
      <div className="delivery-strip"><b>৬০€+ অর্ডারে ফ্রি ডেলিভারি</b><span>Gratis-Lieferung ab 60 € Bestellwert</span></div>
    </Sheet>
  );
}

export function RiceSheet() {
  return (
    <Sheet className="sheet-rice" page={3}>
      <SheetHead
        kicker="অধ্যায় ২ · ভাতের আয়োজন"
        title={{ bn: "ভাত ছাড়া কি আর জমে?", de: "Ohne Reis? Niemals!" }}
        sub={{ bn: "চামচ রেডি, প্লেট রেডি—এবার শুধু খাওয়া!", de: "Löffel bereit, Teller bereit – los geht’s!" }}
      />
      <div className="rice-grid">{riceItems.map(item => <PhotoCard item={item} key={item.id} />)}</div>
    </Sheet>
  );
}

export function SnackSheet() {
  return (
    <Sheet className="sheet-snacks" page={4}>
      <SheetHead
        kicker="অধ্যায় ৩ · নাশতা"
        title={{ bn: "চায়ের কাপে ঝড়, প্লেটে নাশতা", de: "Snacks zur Teepause" }}
        sub={{ bn: "আড্ডা জমাতে একটা সিঙ্গারা তো লাগবেই!", de: "Ohne Snack keine richtige Plauderrunde!" }}
      />
      <div className="photo-grid">{snackItems.map(item => <PhotoCard item={item} key={item.id} />)}</div>
    </Sheet>
  );
}

export function SweetSheet() {
  const [item] = sweetItems;
  return (
    <Sheet className="sheet-sweets" page={5}>
      <SheetHead
        kicker="অধ্যায় ৪ · মিষ্টিমুখ"
        title={{ bn: "শেষ পাতে মিষ্টি না হলে চলে?", de: "Ohne Süßes kein Ende!" }}
        sub={{ bn: "খাওয়া শেষ, এবার একটু মিষ্টি হাসি।", de: "Zum Abschluss etwas Süßes." }}
      />
      <button type="button" className="sweet-feature" onClick={() => window.dispatchEvent(new CustomEvent("musafir-menu-detail", { detail: item }))} aria-label={`${item.name.bn} — বিস্তারিত`}>
        <div className="sweet-photo"><img src={item.image} alt={`${item.name.bn} – ${item.name.de}`} /></div>
        <div className="sweet-text">
          <h3><span className="menu-code">{item.code}</span>{item.name.bn}<small>{item.name.de}</small></h3>
          <p>{item.description.bn}</p>
          <p className="sheet-de-line">{item.description.de}</p>
          <Price item={item} />
        </div>
      </button>
      <div className="order-steps">
        <h3>কীভাবে অর্ডার করবেন? <small>So bestellen Sie</small></h3>
        <ol>
          <li><b>১</b><span>পছন্দের খাবার বাছাই করুন<small>Gericht auswählen</small></span></li>
          <li><b>২</b><span>ওয়েবসাইটে অর্ডার বা মেসেজ পাঠান<small>Online vorbestellen</small></span></li>
          <li><b>৩</b><span>সময় ও ডেলিভারি কথা বলে ঠিক<small>Termin persönlich abstimmen</small></span></li>
        </ol>
      </div>
    </Sheet>
  );
}

export function BackSheet() {
  return (
    <Sheet className="sheet-back" page={6}>
      <div className="back-content">
        <img className="cover-logo" src="/images/musafir-traveler-logo.png" alt="Musafir Café" />
        <h2>খাবেন তো?<br />তাহলে অর্ডার দিন!</h2>
        <p className="cover-de">Hunger? Dann jetzt bestellen!</p>
        <div className="back-highlights">
          <div><b>গরু · মুরগি · হাঁস ভুনা</b><span>মিনিমাম ২ কেজি + রুটি ও সালাদ ফ্রি</span></div>
          <div><b>৬০€+ অর্ডারে ফ্রি ডেলিভারি</b><span>Gratis-Lieferung ab 60 €</span></div>
          <div><b>বড় দাওয়াত বা অনুষ্ঠান?</b><span>আগে থেকে জানালে বিশেষ আয়োজন</span></div>
        </div>
        <div className="back-contact">
          <span>অর্ডার ও যোগাযোগ · Bestellung &amp; Kontakt</span>
          <b>musafircafehh@gmail.com</b>
          <small>অথবা ওয়েবসাইটের মেনু থেকে অর্ডার করুন</small>
        </div>
        <p className="back-note">ছবি প্রতীকী · দাম ও প্রাপ্যতা আলোচনা সাপেক্ষে · হালাল<br />Abbildungen ähnlich · Preise &amp; Verfügbarkeit nach Absprache</p>
      </div>
    </Sheet>
  );
}

export const menuSheets: { id: string; label: Localized; Component: ComponentType }[] = [
  { id: "cover", label: { bn: "প্রচ্ছদ", de: "Titel" }, Component: CoverSheet },
  { id: "special", label: { bn: "ভুনা স্পেশাল", de: "Bhuna-Spezial" }, Component: SpecialSheet },
  { id: "rice", label: { bn: "ভাত", de: "Reis" }, Component: RiceSheet },
  { id: "snacks", label: { bn: "নাশতা", de: "Snacks" }, Component: SnackSheet },
  { id: "sweets", label: { bn: "মিষ্টি", de: "Süßes" }, Component: SweetSheet },
  { id: "back", label: { bn: "যোগাযোগ", de: "Kontakt" }, Component: BackSheet },
];
