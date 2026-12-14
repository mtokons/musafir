import type { Localized } from "../types";

export interface MenuBookItem {
  id: string;
  name: Localized;
  description: Localized;
  image: string;
  /** Leave undefined to show "price on request" until final prices are confirmed. */
  price?: Localized;
}

export const priceOnRequest: Localized = { bn: "দাম জানতে যোগাযোগ করুন", de: "Preis auf Anfrage" };
export const pricePerKgOnRequest: Localized = { bn: "কেজি প্রতি দাম: যোগাযোগ করুন", de: "Preis pro kg auf Anfrage" };

export const specialItems: MenuBookItem[] = [
  {
    id: "goru-bhuna",
    name: { bn: "গরু ভুনা", de: "Rindfleisch-Bhuna" },
    description: { bn: "ধীরে কষানো ঝাল-মশলাদার গরুর মাংস", de: "Langsam geschmortes, würziges Rindfleisch" },
    image: "/images/menu/goru-bhuna.jpg",
  },
  {
    id: "murgi-bhuna",
    name: { bn: "মুরগি ভুনা", de: "Hähnchen-Bhuna" },
    description: { bn: "ঘন মশলায় মাখানো দেশি স্টাইলের মুরগি", de: "Hähnchen in kräftiger Masala nach Hausart" },
    image: "/images/menu/murgi-bhuna.jpg",
  },
  {
    id: "hash-bhuna",
    name: { bn: "হাঁস ভুনা", de: "Enten-Bhuna" },
    description: { bn: "দাওয়াতের রাজা—ঝাল ঝাল হাঁসের মাংস", de: "Der Star jeder Einladung – würzige Ente" },
    image: "/images/menu/hash-bhuna.jpg",
  },
];

export const riceItems: MenuBookItem[] = [
  {
    id: "chicken-biryani",
    name: { bn: "চিকেন বিরিয়ানি", de: "Chicken Biryani" },
    description: { bn: "সুগন্ধি চালে মুরগির জাদু", de: "Duftender Reis mit zartem Hähnchen" },
    image: "/images/chicken-biryani.jpg",
  },
  {
    id: "chicken-khichuri",
    name: { bn: "চিকেন খিচুড়ি", de: "Chicken Khichuri" },
    description: { bn: "বৃষ্টি হোক বা না হোক—খিচুড়ি চলবেই", de: "Reis-Linsen-Klassiker mit Hähnchen" },
    image: "/images/menu/chicken-khichuri.jpg",
  },
  {
    id: "beef-tehari",
    name: { bn: "বিফ তেহারি", de: "Beef Tehari" },
    description: { bn: "পুরান ঢাকার স্বাদে সরিষার তেলের তেহারি", de: "Würziger Rindfleisch-Reis nach Alt-Dhaka-Art" },
    image: "/images/menu/beef-tehari.jpg",
  },
];

export const snackItems: MenuBookItem[] = [
  {
    id: "singara",
    name: { bn: "সিঙ্গারা", de: "Singara" },
    description: { bn: "আলুর পুরে মচমচে ত্রিকোণ", de: "Knusprig mit Kartoffelfüllung" },
    image: "/images/menu/singara.jpg",
  },
  {
    id: "chomocha",
    name: { bn: "চমুচা", de: "Chomucha" },
    description: { bn: "চায়ের কাপের সেরা সঙ্গী", de: "Der beste Begleiter zum Tee" },
    image: "/images/vegetable-samosa.jpg",
  },
  {
    id: "patties",
    name: { bn: "প্যাটিস", de: "Patties" },
    description: { bn: "ফ্লেকি পেস্ট্রিতে ঝাল পুর", de: "Blätterteig mit würziger Füllung" },
    image: "/images/menu/patties.jpg",
  },
  {
    id: "sandwich",
    name: { bn: "স্যান্ডউইচ", de: "Sandwich" },
    description: { bn: "নরম পাউরুটি, তাজা পুর", de: "Weiches Brot, frische Füllung" },
    image: "/images/menu/sandwich.jpg",
  },
];

export const sweetItems: MenuBookItem[] = [
  {
    id: "kalo-jam",
    name: { bn: "কালো জাম", de: "Kalo Jam" },
    description: { bn: "দেখতে কালো, স্বাদে মন ভোলানো রসের মিষ্টি", de: "Dunkle Milchbällchen in Zuckersirup" },
    image: "/images/menu/kalo-jam.jpg",
  },
];
