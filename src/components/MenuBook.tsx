"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, ArrowRight, Eye, Printer, X } from "lucide-react";
import type { Locale } from "../types";
import { menuSheets } from "./MenuSheets";
import { MenuDetailModal } from "./MenuDetailModal";
import type { MenuBookItem } from "../lib/menu-book";

export function MenuBook({ locale }: { locale: Locale }) {
  const bn = locale === "bn";
  const total = menuSheets.length;
  const [page, setPage] = useState(0);
  const [wide, setWide] = useState(false);
  const [direction, setDirection] = useState<"next" | "prev">("next");
  const [previewOpen, setPreviewOpen] = useState(false);
  const [detailItem, setDetailItem] = useState<MenuBookItem | null>(null);
  const touchStart = useRef<number | null>(null);
  const step = wide ? 2 : 1;
  const start = wide ? page - (page % 2) : page;

  useEffect(() => {
    const query = window.matchMedia("(min-width: 900px)");
    const update = () => setWide(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    const openDetail = (event: Event) => {
      const item = (event as CustomEvent<MenuBookItem>).detail;
      if (item) setDetailItem(item);
    };
    window.addEventListener("musafir-menu-detail", openDetail);
    return () => window.removeEventListener("musafir-menu-detail", openDetail);
  }, []);

  const go = useCallback((target: number) => {
    const clamped = Math.max(0, Math.min(total - 1, target));
    const targetStart = wide ? clamped - (clamped % 2) : clamped;
    if (targetStart === start) return;
    setDirection(targetStart > start ? "next" : "prev");
    setPage(clamped);
  }, [start, total, wide]);

  const canPrev = start > 0;
  const canNext = start + step < total;
  const next = useCallback(() => go(start + step), [go, start, step]);
  const prev = useCallback(() => go(start - step), [go, start, step]);
  const closePreview = useCallback(() => setPreviewOpen(false), []);

  useEffect(() => {
    if (previewOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "ArrowRight") next();
      if (event.key === "ArrowLeft") prev();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [next, prev, previewOpen]);

  const visible = menuSheets.slice(start, start + step);

  return (
    <main className="interior-page menu-book-page">
      <div className="book-intro">
        <div>
          <span className="section-kicker">NEW · MUSAFIR MENU BOOK</span>
          <h1>{bn ? "পাতা উল্টান, খিদে বাড়ান!" : "Blättern Sie – und bekommen Sie Hunger!"}</h1>
          <p>{bn ? "আমাদের পুরো মেনু এক বইয়ে। পছন্দ হলে PDF প্রিভিউ দেখে প্রিন্ট করুন বা সেভ করে বন্ধুদের পাঠান।" : "Unsere ganze Karte in einem Buch. Vorschau ansehen, drucken oder als PDF speichern und teilen."}</p>
        </div>
        <button type="button" className="pdf-open-button" onClick={() => setPreviewOpen(true)}>
          <Eye size={19} />{bn ? "PDF প্রিভিউ ও ডাউনলোড" : "PDF-Vorschau & Download"}
        </button>
      </div>

      <div
        className="book-stage"
        onTouchStart={event => { touchStart.current = event.touches[0].clientX; }}
        onTouchEnd={event => {
          if (touchStart.current === null) return;
          const delta = event.changedTouches[0].clientX - touchStart.current;
          touchStart.current = null;
          if (delta < -50) next();
          if (delta > 50) prev();
        }}
      >
        <button type="button" className="book-nav book-nav-prev" onClick={prev} disabled={!canPrev} aria-label={bn ? "আগের পাতা" : "Vorherige Seite"}><ArrowLeft size={22} /></button>
        <div className={`book ${wide ? "book-spread" : "book-single"}`} data-direction={direction} key={`${start}-${wide}`}>
          {visible.map(({ id, Component }, index) => (
            <div key={id} className={`book-page ${wide ? (index === 0 ? "book-page-left" : "book-page-right") : "book-page-single"}`}>
              <Component />
            </div>
          ))}
        </div>
        <button type="button" className="book-nav book-nav-next" onClick={next} disabled={!canNext} aria-label={bn ? "পরের পাতা" : "Nächste Seite"}><ArrowRight size={22} /></button>
      </div>

      <nav className="book-tabs" aria-label={bn ? "মেনুর পাতা" : "Menüseiten"}>
        {menuSheets.map(({ id, label }, index) => (
          <button type="button" key={id} className={index >= start && index < start + step ? "active" : ""} onClick={() => go(index)}>
            <i>{index + 1}</i>{label[locale]}
          </button>
        ))}
      </nav>
      <p className="book-hint">{bn ? "← → কী চাপুন বা মোবাইলে সোয়াইপ করুন" : "Mit ← → blättern oder auf dem Handy wischen"}</p>

      {previewOpen && <PdfPreview bn={bn} onClose={closePreview} />}
      {detailItem && <MenuDetailModal item={detailItem} onClose={() => setDetailItem(null)} />}
    </main>
  );
}

function PdfPreview({ bn, onClose }: { bn: boolean; onClose: () => void }) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
    document.body.classList.add("pdf-open");
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.classList.remove("pdf-open");
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);

  if (!mounted) return null;

  return createPortal(
    <div className="pdf-preview" role="dialog" aria-modal="true" aria-label={bn ? "PDF মেনু প্রিভিউ" : "PDF-Menüvorschau"}>
      <div className="pdf-toolbar">
        <div>
          <b>{bn ? "PDF প্রিভিউ" : "PDF-Vorschau"}</b>
          <small>{bn ? `${menuSheets.length} পাতা · A4 · প্রিন্ট বা সেভ করার আগে দেখে নিন` : `${menuSheets.length} Seiten · A4 · vor dem Drucken prüfen`}</small>
        </div>
        <div className="pdf-actions">
          <button type="button" className="pdf-print" onClick={() => window.print()}><Printer size={18} />{bn ? "প্রিন্ট / PDF সেভ" : "Drucken / PDF speichern"}</button>
          <button type="button" className="pdf-close" onClick={onClose} aria-label={bn ? "বন্ধ করুন" : "Schließen"}><X size={20} /></button>
        </div>
      </div>
      <p className="pdf-hint">{bn ? "টিপস: প্রিন্ট উইন্ডোতে “Save as PDF” বেছে নিন এবং “Background graphics” চালু রাখুন।" : "Tipp: Im Druckdialog „Als PDF speichern“ wählen und „Hintergrundgrafiken“ aktivieren."}</p>
      <div className="pdf-sheets">
        {menuSheets.map(({ id, Component }, index) => (
          <div className="pdf-sheet-wrap" key={id}>
            <Component />
            <span className="pdf-page-label">{bn ? "পাতা" : "Seite"} {index + 1} / {menuSheets.length}</span>
          </div>
        ))}
      </div>
    </div>,
    document.body,
  );
}
