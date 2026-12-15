export interface BanglaFontOption {
  id: string;
  label: string;
  /** Files served from /public; weight 700 is optional. */
  files: { 400: string; 700?: string };
  license: string;
}

/** Only Unicode fonts with proper Bangla shaping (যুক্তাক্ষর, র-ফলা) and a licence that allows web use. */
export const banglaFonts: BanglaFontOption[] = [
  { id: "hind-siliguri", label: "Hind Siliguri", files: { 400: "/fonts/bangla/hind-siliguri-400.woff2", 700: "/fonts/bangla/hind-siliguri-700.woff2" }, license: "SIL OFL" },
  { id: "noto-sans-bengali", label: "Noto Sans Bengali", files: { 400: "/fonts/bangla/noto-sans-bengali-400.woff2", 700: "/fonts/bangla/noto-sans-bengali-700.woff2" }, license: "SIL OFL" },
  { id: "noto-serif-bengali", label: "Noto Serif Bengali", files: { 400: "/fonts/bangla/noto-serif-bengali-400.woff2", 700: "/fonts/bangla/noto-serif-bengali-700.woff2" }, license: "SIL OFL" },
  { id: "tiro-bangla", label: "Tiro Bangla", files: { 400: "/fonts/bangla/tiro-bangla-400.woff2" }, license: "SIL OFL" },
  { id: "baloo-da-2", label: "Baloo Da 2", files: { 400: "/fonts/bangla/baloo-da-2-400.woff2", 700: "/fonts/bangla/baloo-da-2-700.woff2" }, license: "SIL OFL" },
  { id: "anek-bangla", label: "Anek Bangla", files: { 400: "/fonts/bangla/anek-bangla-400.woff2", 700: "/fonts/bangla/anek-bangla-700.woff2" }, license: "SIL OFL" },
  { id: "galada", label: "Galada (display)", files: { 400: "/fonts/bangla/galada-400.woff2" }, license: "SIL OFL" },
  { id: "hasan-iccheghuri", label: "Li Hasan Iccheghuri (Lipighor)", files: { 400: "/fonts/LiHasanIccheghuriUnicode-Regular.ttf" }, license: "Lipighor web-font permission" },
];

export interface SiteSettings {
  banglaFont: string;
  /** Percent applied to Bangla glyphs only (font-face size-adjust). */
  banglaScale: number;
  /** Percent zoom for the whole page. */
  pageScale: number;
  /** Platform charge added on top of each product's base price. */
  feePercent: number;
  /** Optional Google Apps Script relay that sends Gmail confirmations after checkout. */
  emailRelayUrl: string;
}

export const defaultSiteSettings: SiteSettings = { banglaFont: "hind-siliguri", banglaScale: 112, pageScale: 100, feePercent: 10, emailRelayUrl: "" };

export const settingLimits = {
  banglaScale: { min: 90, max: 150 },
  pageScale: { min: 85, max: 125 },
  feePercent: { min: 0, max: 50 },
} as const;

const clamp = (value: unknown, min: number, max: number, fallback: number) =>
  typeof value === "number" && Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;

export function normalizeSiteSettings(raw: unknown): SiteSettings {
  const value = (raw && typeof raw === "object" ? raw : {}) as Partial<SiteSettings>;
  return {
    banglaFont: banglaFonts.some(font => font.id === value.banglaFont) ? value.banglaFont as string : defaultSiteSettings.banglaFont,
    banglaScale: clamp(value.banglaScale, settingLimits.banglaScale.min, settingLimits.banglaScale.max, defaultSiteSettings.banglaScale),
    pageScale: clamp(value.pageScale, settingLimits.pageScale.min, settingLimits.pageScale.max, defaultSiteSettings.pageScale),
    feePercent: clamp(value.feePercent, settingLimits.feePercent.min, settingLimits.feePercent.max, defaultSiteSettings.feePercent),
    emailRelayUrl: typeof value.emailRelayUrl === "string" ? value.emailRelayUrl.trim().slice(0, 500) : "",
  };
}

const BANGLA_RANGE = "U+0980-09FF, U+200C-200D, U+25CC";

/** @font-face rules for the selected Bangla font; Latin text keeps the site's default fonts. */
export function banglaFontCss(settings: SiteSettings): string {
  const font = banglaFonts.find(option => option.id === settings.banglaFont) ?? banglaFonts[0];
  const format = (file: string) => (file.endsWith(".woff2") ? "woff2" : "truetype");
  return ([400, 700] as const).map(weight => {
    const file = font.files[weight] ?? font.files[400];
    return `@font-face{font-family:"Musafir Bangla";src:url("${file}") format("${format(file)}");font-weight:${weight};font-style:normal;font-display:swap;size-adjust:${settings.banglaScale}%;unicode-range:${BANGLA_RANGE};}`;
  }).join("") + `:root{--page-zoom:${settings.pageScale / 100};}`;
}
