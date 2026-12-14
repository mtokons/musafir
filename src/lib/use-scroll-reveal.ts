"use client";

import { useEffect } from "react";

const revealSelectors = [
  ".hero-copy", ".hero-art", ".spotlight-head", ".spot-card", ".spotlight-foot", ".sports-promo",
  ".community-strip > div", ".adda-intro", ".adda-quote", ".how-it-works", ".section-heading",
  ".budget-finder", ".dish-card", ".interior-heading", ".book-intro", ".custom-item", ".wish-card",
].join(", ");

/** Fades sections in as they scroll into view; re-scans whenever `trigger` changes (e.g. tab switch). */
export function useScrollReveal(trigger: unknown) {
  useEffect(() => {
    const elements = Array.from(document.querySelectorAll<HTMLElement>(revealSelectors))
      .filter(element => !element.classList.contains("is-visible"));
    if (!("IntersectionObserver" in window)) return;
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add("is-visible");
        observer.unobserve(entry.target);
      }
    }, { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    elements.forEach((element, index) => {
      element.style.setProperty("--reveal-delay", `${(index % 4) * 90}ms`);
      element.classList.add("reveal");
      observer.observe(element);
    });
    return () => observer.disconnect();
  }, [trigger]);
}
