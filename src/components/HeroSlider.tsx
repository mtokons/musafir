"use client";

import { useEffect, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, HandHeart, ShieldCheck, Sparkles } from "lucide-react";
import type { Locale } from "../types";

interface Slide {
  id: string;
  eyebrowBn: string;
  eyebrowDe: string;
  titleBn: string;
  titleDe: string;
  bodyBn: string;
  bodyDe: string;
  highlightsBn: string[];
  highlightsDe: string[];
  image: string;
  badgeBn: string;
  badgeDe: string;
}

const SLIDES: Slide[] = [
  {
    id: "empowerment",
    eyebrowBn: "নারী ক্ষমতায়ন ও কমিউনিটি মিশন",
    eyebrowDe: "Frauenstärkung & Community-Mission",
    titleBn: "ঘরের রাঁধুনি আপুদের হাতের স্বাদ, সম্মানের উপার্জন",
    titleDe: "Traditionelle Küche unserer Mütter & Schwestern – fair und anonym",
    bodyBn:
      "হামবুর্গের যেসব মা, ভাবি ও আপুরা বাইরে চাকরি করেন না, তাঁদের অসাধারণ রান্নার দক্ষতা দিয়েই গড়ে উঠেছে মুসাফির। ক্রেতাদের কাছে তাঁদের পরিচয় সবসময় গোপন থাকে—অথচ তাঁদের পরিবারে পৌঁছে যায় সম্মানের বাড়তি আয়।",
    bodyDe:
      "Frauen aus unserer Community, die nicht außer Haus arbeiten, kochen authentische Halal-Gerichte mit Liebe. Ihre Identität bleibt gegenüber Gästen stets geheim – zugleich erhalten sie ein faires Einkommen.",
    highlightsBn: ["পরিচয় সবসময় গোপন", "১০০% হালাল ও ঘরোয়া", "নারী উদ্যোক্তাদের সহায়তা"],
    highlightsDe: ["Identität immer geheim", "100 % Halal & hausgemacht", "Frauen direkt stärken"],
    image: "/images/dal-puri.jpg",
    badgeBn: "আমাদের গল্প",
    badgeDe: "Unsere Geschichte",
  },
  {
    id: "murgi-bhuna",
    eyebrowBn: "স্টার আইটেম ০১ · মিনিমাম ২ কেজি",
    eyebrowDe: "Star-Gericht 01 · min. 2 kg",
    titleBn: "ঘরোয়া মুরগি ভুনা (প্যাকেজ)",
    titleDe: "Hausgemachtes Murgi Bhuna (Paket)",
    bodyBn:
      "ধীর আঁচে দেশি মশলায় ভুনা করা মুরগি। প্রতি ১ কেজির সাথে সম্পূর্ণ ফ্রি কমপ্লিমেন্টারি প্যাকেজ—যার আসল মূল্য ও ১০০% প্যাকেজ ডিসকাউন্ট ইনভয়েসে স্বচ্ছভাবে দেখানো থাকে।",
    bodyDe:
      "Langsam geschmortes Hähnchen in traditionellen Gewürzen. Pro kg ist ein komplettes Inklusivpaket enthalten – transparent auf der Rechnung ausgewiesen.",
    highlightsBn: ["৮ পিস রুটি ফ্রি/কেজি", "৪টি প্লেট ও ৪টি গ্লাস ফ্রি/কেজি", "৪ জনের সালাদ ফ্রি/কেজি"],
    highlightsDe: ["8 Ruti inkl./kg", "4 Teller & 4 Becher inkl./kg", "Salat für 4 Pers. inkl./kg"],
    image: "/images/menu/murgi-bhuna.jpg",
    badgeBn: "স্টার ডিশ",
    badgeDe: "Star-Gericht",
  },
  {
    id: "hash-bhuna",
    eyebrowBn: "স্টার আইটেম ০২ · মিনিমাম ২ কেজি",
    eyebrowDe: "Star-Gericht 02 · min. 2 kg",
    titleBn: "ঐতিহ্যবাহী হাঁস ভুনা (প্যাকেজ)",
    titleDe: "Traditionelles Hash Bhuna / Ente (Paket)",
    bodyBn:
      "শীতের আড্ডা কিংবা পারিবারিক দাওয়াতের সেরা পছন্দ হাঁস ভুনা। প্রতি কেজির সাথে রুটি, ওয়ান-টাইম প্লেট, গ্লাস ও সালাদ একদম কমপ্লিমেন্টারি।",
    bodyDe:
      "Herzhaft geschmorte Ente nach Familienrezept – perfekt für Treffen und Feste. Pro kg mit Ruti, Einwegtellern, Bechern und Salat inklusive.",
    highlightsBn: ["মিনিমাম অর্ডার ২ কেজি", "৮ পিস রুটি ফ্রি/কেজি", "৪ জনের সালাদ ও ক্রোকারি ফ্রি"],
    highlightsDe: ["Min. 2 kg Bestellung", "8 Ruti inkl./kg", "Salat & Geschirr inklusive"],
    image: "/images/menu/hash-bhuna.jpg",
    badgeBn: "স্টার ডিশ",
    badgeDe: "Star-Gericht",
  },
  {
    id: "goru-bhuna",
    eyebrowBn: "স্টার আইটেম ০৩ · মিনিমাম ২ কেজি",
    eyebrowDe: "Star-Gericht 03 · min. 2 kg",
    titleBn: "স্পেশাল গরু ভুনা (প্যাকেজ)",
    titleDe: "Spezial Goru Bhuna / Rind (Paket)",
    bodyBn:
      "খাঁটি সরিষার তেল ও ভাজা মশলায় দীর্ঘক্ষণ কষানো গরু ভুনা। প্রতি ১ কেজির সাথে ৮ পিস রুটি, ৪টি প্লেট, ৪টি গ্লাস ও ৪ জনের সালাদ প্যাকেজের সাথে অন্তর্ভুক্ত।",
    bodyDe:
      "Aromatisch geschmortes Rindfleisch. Jedes Kilogramm enthält 8 Ruti, 4 Teller, 4 Becher und Salat für 4 Personen ohne Aufpreis.",
    highlightsBn: ["মিনিমাম অর্ডার ২ কেজি", "৮ পিস রুটি ফ্রি/কেজি", "স্বচ্ছ প্রি-বিল ইনভয়েস"],
    highlightsDe: ["Min. 2 kg Bestellung", "8 Ruti inkl./kg", "Transparente Vorabrechnung"],
    image: "/images/menu/goru-bhuna.jpg",
    badgeBn: "স্টার ডিশ",
    badgeDe: "Star-Gericht",
  },
  {
    id: "transparency",
    eyebrowBn: "স্বচ্ছতা ও ভরসা",
    eyebrowDe: "Transparenz & Vertrauen",
    titleBn: "অর্ডার থেকে ডেলিভারি—প্রতিটি ধাপে চেকলিস্ট ও স্বচ্ছ হিসাব",
    titleDe: "Von der Bestellung bis zur Lieferung – mit Checkliste & Transparenz",
    bodyBn:
      "ফোনে বা ওয়েবে অর্ডার করলে আমরা প্রতিটি আইটেম, ফ্রি প্যাকেজ, অতিরিক্ত চাহিদা ও ডেলিভারির তারিখ আলাদা করে দেখাই—পাশাপাশি প্রতিটি উপকরণ ও প্যাকিং সামগ্রীর তালিকা থাকে স্বচ্ছ।",
    bodyDe:
      "Jede Bestellung enthält Lieferdatum pro Artikel, Inklusivpakete, optionale Extras und eine transparente Zutaten- und Packliste.",
    highlightsBn: ["একাধিক তারিখে স্প্লিট অর্ডার", "ফোন ও ওয়েব অর্ডার সুবিধা", "কোনো অনলাইন পেমেন্ট নেই"],
    highlightsDe: ["Mehrere Lieferdaten", "Telefon- & Webbestellung", "Keine Online-Zahlung"],
    image: "/images/chicken-biryani.jpg",
    badgeBn: "আমাদের প্রক্রিয়া",
    badgeDe: "Unser Ablauf",
  },
];

export function HeroSlider({
  locale,
  onBrowse,
  onCustom,
}: {
  locale: Locale;
  onBrowse: () => void;
  onCustom: () => void;
}) {
  const bn = locale === "bn";
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (paused) return;
    const timer = window.setInterval(() => {
      setIndex(prev => (prev + 1) % SLIDES.length);
    }, 6000);
    return () => window.clearInterval(timer);
  }, [paused]);

  const slide = SLIDES[index];
  const prev = () => setIndex(i => (i - 1 + SLIDES.length) % SLIDES.length);
  const next = () => setIndex(i => (i + 1) % SLIDES.length);

  return (
    <section
      className="hero"
      aria-roledescription="carousel"
      aria-label="Musafir Cafe Story & Star Dishes"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      style={{ position: "relative" }}
    >
      <div className="hero-copy">
        <div className="eyebrow">
          <span className="eyebrow-dot" />
          {bn ? slide.eyebrowBn : slide.eyebrowDe}
        </div>
        <h1>{bn ? slide.titleBn : slide.titleDe}</h1>
        <p>{bn ? slide.bodyBn : slide.bodyDe}</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, margin: "14px 0 18px" }}>
          {(bn ? slide.highlightsBn : slide.highlightsDe).map(tag => (
            <span
              key={tag}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 5,
                fontSize: "0.78rem",
                fontWeight: 600,
                padding: "5px 11px",
                borderRadius: 999,
                background: "rgba(20, 83, 45, 0.08)",
                color: "#14532d",
                border: "1px solid rgba(20, 83, 45, 0.16)",
              }}
            >
              <Sparkles size={12} /> {tag}
            </span>
          ))}
        </div>
        <div className="hero-actions">
          <button className="button button-dark hero-button" onClick={onBrowse}>
            {bn ? "মেনু বুক দেখুন" : "Menübuch ansehen"} <ArrowRight size={16} />
          </button>
          <button className="hero-custom" onClick={onCustom}>
            {bn ? "নিজের মেনু সাজান" : "Menü zusammenstellen"} <ArrowRight size={15} />
          </button>
        </div>
        <div className="hero-note">
          <ShieldCheck size={15} />
          {bn ? "কুকদের পরিচয় ১০০% গোপন" : "Köche bleiben 100 % anonym"} <span />
          {bn ? "অনলাইনে কোনো পেমেন্ট নয়" : "Keine Online-Zahlung"}
        </div>
      </div>

      <div className="hero-art">
        <img
          key={slide.id}
          src={slide.image}
          alt={bn ? slide.titleBn : slide.titleDe}
          style={{ transition: "opacity 0.4s ease" }}
        />
        <div className="hero-image-label">
          <span className="image-label-icon">
            <HandHeart size={16} />
          </span>
          <span>
            <b>{bn ? slide.badgeBn : slide.badgeDe}</b>
            <small>
              {bn ? "হামবুর্গ কমিউনিটি কিচেন" : "Hamburger Community-Küche"}
            </small>
          </span>
        </div>
      </div>

      <div className="hero-bottom" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <button
            type="button"
            onClick={prev}
            aria-label="Previous slide"
            style={{ width: 32, height: 32, borderRadius: "50%", border: "1px solid #d6d3d1", background: "#fff", display: "grid", placeItems: "center", cursor: "pointer" }}
          >
            <ChevronLeft size={16} />
          </button>
          <span>{String(index + 1).padStart(2, "0")} — {String(SLIDES.length).padStart(2, "0")}</span>
          <button
            type="button"
            onClick={next}
            aria-label="Next slide"
            style={{ width: 32, height: 32, borderRadius: "50%", border: "1px solid #d6d3d1", background: "#fff", display: "grid", placeItems: "center", cursor: "pointer" }}
          >
            <ChevronRight size={16} />
          </button>
        </div>

        <div style={{ display: "flex", gap: 6 }}>
          {SLIDES.map((s, i) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setIndex(i)}
              aria-label={`Go to slide ${i + 1}`}
              style={{
                width: i === index ? 24 : 8,
                height: 8,
                borderRadius: 999,
                border: "none",
                background: i === index ? "#14532d" : "#d6d3d1",
                transition: "all 0.25s ease",
                cursor: "pointer",
              }}
            />
          ))}
        </div>

        <span>{bn ? "মুসাফির ক্যাফে · হামবুর্গ" : "MUSAFIR CAFE · HAMBURG"}</span>
      </div>
    </section>
  );
}
