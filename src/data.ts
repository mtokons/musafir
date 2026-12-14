import type { Dish, LedgerRecord, Wish } from "./types";

const photos = {
  kalaBhuna: "/images/kala-bhuna.jpg",
  biryani: "/images/chicken-biryani.jpg",
  samosa: "/images/vegetable-samosa.jpg",
  paratha: "/images/paratha-dal.jpg",
  kheer: "/images/saffron-kheer.jpg",
};

export function makeMysteryBox(sellerId: string, alias: string, fee: number): Omit<Dish, "id"> {
  return {
    title: { bn: "মিস্ট্রি বক্স", de: "Überraschungsbox" },
    description: { bn: "কুক আপনার বেছে নেওয়া বাজেটে খাবার সাজাবেন। কী থাকবে, তা চমক!", de: "Die Küche stellt eine Überraschung passend zu Ihrem gewählten Budget zusammen." },
    history: { bn: "ঘরের রান্না ভাগ করে নেওয়ার একটি চমক।", de: "Eine Überraschung aus der Community-Küche." },
    taste: { bn: "খাবার ও ঝালের মাত্রা বদলাতে পারে। অ্যালার্জি বা খাবারের বিধিনিষেধ অর্ডারের নোটে জানান এবং নিশ্চিত হওয়ার পর গ্রহণ করুন।", de: "Inhalt und Schärfe variieren. Bitte Allergien und Ernährungseinschränkungen in der Bestellnotiz angeben und vor Annahme bestätigen lassen." },
    category: "snack", spice: 1, image: "/images/mystery-box.svg", basePrice: 6 - fee, fee,
    prep: { bn: "পিকআপ বা ডেলিভারির সময় পরে জানানো হবে", de: "Abholung oder Lieferung nach Absprache" },
    sellerId, alias, addons: [], available: true,
    variants: [
      { id: "small", name: { bn: "ছোট", de: "Klein" }, price: 6 },
      { id: "medium", name: { bn: "মাঝারি", de: "Mittel" }, price: 8 },
      { id: "large", name: { bn: "বড়", de: "Groß" }, price: 10 },
    ],
  };
}

export const initialDishes: Dish[] = [
  { ...makeMysteryBox("cook-1", "Kitchen #HH-04", 1), id: "dish-mystery-box" },
  {
    id: "dish-kala-bhuna", title: { bn: "চট্টগ্রামের কালা ভুনা", de: "Chittagong Kala Bhuna" },
    tradition: { bn: "চট্টগ্রামের রন্ধন ঐতিহ্য", de: "Kochtradition aus Chittagong" },
    description: { bn: "ধীরে রান্না করা মশলাদার গরুর মাংস, ঘরোয়া স্বাদে।", de: "Langsam geschmortes Rindfleisch mit aromatischen Gewürzen." },
    history: { bn: "চট্টগ্রামের বিয়ের ভোজে কালা ভুনা এক বিশেষ পদ। মশলার সঙ্গে দীর্ঘক্ষণ কষিয়ে এর গাঢ় রং ও গভীর স্বাদ তৈরি হয়।", de: "Kala Bhuna ist ein Festtagsgericht aus Chittagong. Langsames Schmoren mit Gewürzen verleiht ihm seine dunkle Farbe und Tiefe." },
    taste: { bn: "গভীর, ধোঁয়াটে মশলার স্বাদ; ঝাল মাঝারি থেকে বেশি।", de: "Kräftig und würzig mit leichter Röstaromatik; mittel bis scharf." },
    category: "curry", spice: 3, image: photos.kalaBhuna, basePrice: 12.5, fee: 1,
    prep: { bn: "আজ সন্ধ্যা · পিকআপ ১৮:০০–২০:০০", de: "Heute Abend · Abholung 18:00–20:00" },
    sellerId: "cook-1", alias: "Kitchen #HH-04",
    addons: [{ id: "rice", name: { bn: "বাসমতি ভাত", de: "Basmatireis" }, price: 2.5 }, { id: "salad", name: { bn: "সালাদ", de: "Salat" }, price: 1 }],
    available: true,
  },
  {
    id: "dish-biryani", title: { bn: "ঘরোয়া চিকেন বিরিয়ানি", de: "Hausgemachtes Hähnchen-Biryani" },
    tradition: { bn: "ঢাকাই ঘরোয়া ধারা", de: "Hausgemachte Dhaka-Art" },
    description: { bn: "সুগন্ধি চাল, মুরগি ও আস্ত মশলার মেলবন্ধন।", de: "Duftender Reis mit zartem Hähnchen und ganzen Gewürzen." },
    history: { bn: "দক্ষিণ এশিয়ার নানা রান্নার ঐতিহ্য মিশে বিরিয়ানি আজ ঘরোয়া ও উৎসবের পরিচিত পদ।", de: "Biryani verbindet vielfältige südasiatische Kochtraditionen und gehört zu Alltag und Festen." },
    taste: { bn: "সুগন্ধি, মৃদু ঝাল, জাফরান ও এলাচের নোট।", de: "Duftend und mild-würzig, mit Noten von Safran und Kardamom." },
    category: "biryani", spice: 2, image: photos.biryani, basePrice: 10, fee: 1,
    prep: { bn: "আগামীকাল · ১২:০০–১৪:০০", de: "Morgen · 12:00–14:00" },
    sellerId: "cook-2", alias: "Kitchen #HH-02",
    addons: [{ id: "egg", name: { bn: "সেদ্ধ ডিম", de: "Gekochtes Ei" }, price: 1.2 }, { id: "raita", name: { bn: "রাইতা", de: "Raita" }, price: 1.5 }],
    available: true,
  },
  {
    id: "dish-biryani-sylhet", title: { bn: "ঘরোয়া চিকেন বিরিয়ানি", de: "Hausgemachtes Hähnchen-Biryani" },
    tradition: { bn: "সিলেটি ঘরোয়া ধারা", de: "Hausgemachte Sylhet-Art" },
    description: { bn: "সিলেটি ঘরোয়া ধারায় চিকেন বিরিয়ানির ডেমো উদাহরণ।", de: "Ein Demobeispiel für Hähnchen-Biryani nach Sylheter Hausart." },
    history: { bn: "ডেমোতে দুটি ঘরোয়া রেসিপির পার্থক্য দেখানোর জন্য এই উদাহরণ।", de: "Dieses Demobeispiel zeigt die Unterscheidung zweier Hausrezepte." },
    taste: { bn: "সুগন্ধি চাল ও মশলার ঘরোয়া স্বাদ।", de: "Duftender Reis und Gewürze nach Hausart." },
    category: "biryani", spice: 2, image: photos.biryani, basePrice: 11, fee: 1,
    prep: { bn: "আগামীকাল · ১৭:০০–১৯:০০", de: "Morgen · 17:00–19:00" },
    sellerId: "cook-3", alias: "Kitchen #HH-08",
    addons: [{ id: "raita", name: { bn: "রাইতা", de: "Raita" }, price: 1.5 }],
    available: true,
  },
  {
    id: "dish-samosa", title: { bn: "ঘরে তৈরি সবজি সামোসা", de: "Hausgemachte Gemüse-Samosas" },
    tradition: { bn: "দক্ষিণ এশীয় ঘরোয়া ধারা", de: "Südasiatische Hausart" },
    description: { bn: "মচমচে খোলসে আলু ও মশলার পুর।", de: "Knusprig gefüllt mit Kartoffeln und Gewürzen." },
    history: { bn: "মধ্য ও দক্ষিণ এশিয়ায় সামোসা বহুদিনের জনপ্রিয় পথখাবার; প্রতিটি পরিবারের রেসিপিতে রয়েছে নিজস্ব ছোঁয়া।", de: "Samosas sind ein beliebter Snack in Zentral- und Südasien – jede Familie hat ihre eigene Variante." },
    taste: { bn: "মচমচে, সুগন্ধি, হালকা ঝাল।", de: "Knusprig, aromatisch und mild gewürzt." },
    category: "snack", spice: 1, image: photos.samosa, basePrice: 4.5, fee: 0.5,
    prep: { bn: "আজ · ১৬:০০–১৮:০০", de: "Heute · 16:00–18:00" },
    sellerId: "cook-1", alias: "Kitchen #HH-04",
    addons: [{ id: "chutney", name: { bn: "তেঁতুল চাটনি", de: "Tamarinden-Chutney" }, price: 0.8 }],
    available: true,
  },
  {
    id: "dish-paratha", title: { bn: "পরোটা ও ডাল", de: "Paratha mit Linsen" },
    tradition: { bn: "বাংলার ঘরোয়া ধারা", de: "Bengalische Hausart" },
    description: { bn: "তাওয়া-গরম পরোটা, সঙ্গে মসুর ডাল।", de: "Frisch gebratenes Paratha mit roten Linsen." },
    history: { bn: "পরোটা উপমহাদেশের ঘরোয়া নাশতা ও খাবারের এক বহুমুখী অংশ।", de: "Paratha ist ein vielseitiger Bestandteil südasiatischer Hausmannskost." },
    taste: { bn: "মাখন-মাখন, তৃপ্তিদায়ক; ডালে মৃদু জিরার ঘ্রাণ।", de: "Buttrig und sättigend, Linsen mit mildem Kreuzkümmel." },
    category: "bread", spice: 1, image: photos.paratha, basePrice: 5.5, fee: 0.5,
    prep: { bn: "আজ সন্ধ্যা · ১৭:০০–১৯:০০", de: "Heute Abend · 17:00–19:00" },
    sellerId: "cook-3", alias: "Kitchen #HH-08",
    addons: [{ id: "pickle", name: { bn: "আচার", de: "Pickle" }, price: 0.7 }],
    available: true,
  },
  {
    id: "dish-kheer", title: { bn: "জাফরানি পায়েস", de: "Safran-Kheer" },
    tradition: { bn: "বাংলার ঘরোয়া ধারা", de: "Bengalische Hausart" },
    description: { bn: "দুধ, চাল ও এলাচে ধীরে রান্না করা মিষ্টি।", de: "Süße Milchreisspeise, langsam mit Kardamom gekocht." },
    history: { bn: "পায়েস বাংলা ঘরের উৎসব ও আনন্দের অবিচ্ছেদ্য মিষ্টি।", de: "Kheer ist eine festliche Süßspeise, die in bengalischen Haushalten geteilt wird." },
    taste: { bn: "মোলায়েম ও মিষ্টি; এলাচ, জাফরান ও বাদামের স্বাদ।", de: "Cremig und süß mit Kardamom, Safran und Nüssen." },
    category: "sweet", spice: 1, image: photos.kheer, basePrice: 4, fee: 0.5,
    prep: { bn: "আগামীকাল · ১৪:০০–১৭:০০", de: "Morgen · 14:00–17:00" },
    sellerId: "cook-2", alias: "Kitchen #HH-02", addons: [], available: true,
  },
  {
    id: "dish-dal-puri", title: { bn: "মচমচে ডাল পুরি", de: "Knuspriges Dal Puri" },
    tradition: { bn: "বাংলার নাশতার ধারা", de: "Bengalische Snacktradition" },
    description: { bn: "ডালের পুর দেওয়া সোনালি পুরি, ঘরোয়া আড্ডার সঙ্গী।", de: "Goldbraunes Fladenbrot mit Linsenfüllung." },
    history: { bn: "ডাল পুরি বাংলা ও দক্ষিণ এশিয়ার পরিচিত নাশতা।", de: "Dal Puri ist ein beliebter Snack in Bengalen und Südasien." },
    taste: { bn: "মচমচে, মসলাদার ডালের স্বাদ; ঝাল হালকা।", de: "Knusprig mit mild gewürzter Linsenfüllung." },
    category: "snack", spice: 1, image: "/images/dal-puri.jpg", basePrice: 5.5, fee: 0.5,
    prep: { bn: "সময় পরে জানানো হবে", de: "Termin nach Absprache" },
    sellerId: "cook-1", alias: "Kitchen #HH-04", addons: [], available: true, illustrative: true,
  },
  {
    id: "dish-beef-bhuna", title: { bn: "ঘরোয়া গরুর মাংস ভুনা", de: "Hausgemachtes Rindfleisch-Bhuna" },
    tradition: { bn: "বাংলার ঘরোয়া ধারা", de: "Bengalische Hausart" },
    description: { bn: "ধীরে কষানো গরুর মাংস ও মসলার ঘরোয়া আয়োজন।", de: "Langsam geschmortes Rindfleisch mit Gewürzen." },
    history: { bn: "ভুনা উপমহাদেশের ঘরোয়া রান্নার পরিচিত পদ্ধতি।", de: "Bhuna bezeichnet eine traditionelle Zubereitung mit geschmorten Gewürzen." },
    taste: { bn: "মসলার গভীর স্বাদ, মাঝারি ঝাল।", de: "Kräftig gewürzt und mittelscharf." },
    category: "curry", spice: 2, image: photos.kalaBhuna, basePrice: 10, fee: 1,
    prep: { bn: "সময় পরে জানানো হবে", de: "Termin nach Absprache" },
    sellerId: "cook-2", alias: "Kitchen #HH-02", addons: [], available: true, illustrative: true,
  },
  {
    id: "dish-cardamom-kheer", title: { bn: "এলাচি পায়েস", de: "Kardamom-Kheer" },
    tradition: { bn: "বাংলার মিষ্টির ধারা", de: "Bengalische Süßspeise" },
    description: { bn: "এলাচের সুবাসে দুধ-চালের মিষ্টি পায়েস।", de: "Süßer Milchreis mit Kardamom." },
    history: { bn: "পায়েস বাঙালি ঘরে আনন্দের অনুষ্ঠানে পরিবেশন করা হয়।", de: "Kheer wird in bengalischen Haushalten gern zu besonderen Anlässen serviert." },
    taste: { bn: "মোলায়েম, মিষ্টি ও এলাচের ঘ্রাণ।", de: "Cremig und süß mit Kardamom." },
    category: "sweet", spice: 1, image: photos.kheer, basePrice: 3.5, fee: 0.5,
    prep: { bn: "সময় পরে জানানো হবে", de: "Termin nach Absprache" },
    sellerId: "cook-2", alias: "Kitchen #HH-02", addons: [], available: true, illustrative: true,
  },
];

export const initialWishes: Wish[] = [
  { id: "wish-1", dish: "ইলিশ ভাপা / Ilish Bhapa", description: "কম ঝাল, ২ জনের জন্য", date: "শুক্রবার", status: "open" },
  { id: "wish-2", dish: "Vegetarisches Dal Puri", description: "Für 4 Personen", date: "Am Wochenende", status: "open" },
];

export const initialLedger: LedgerRecord[] = [
  { id: "ledger-1", kind: "sale", detail: "MCH-1042 · Kala Bhuna", amount: 13.5, payment: "Completed", cook: "Kitchen #HH-04" },
  { id: "ledger-2", kind: "fee", detail: "Service fee · MCH-1042", amount: 1, payment: "Completed", cook: "Kitchen #HH-04" },
  { id: "ledger-3", kind: "expense", detail: "Community packaging", amount: -8.5, payment: "Completed", cook: "Community" },
];
