import type { Localized } from "../types";

export interface MenuBookItem {
  id: string;
  name: Localized;
  description: Localized;
  ingredients: Localized;
  history: Localized;
  image: string;
  /** Leave undefined to show "price on request" until final prices are confirmed. */
  price?: Localized;
}

export const priceOnRequest: Localized = { bn: "দাম জানতে যোগাযোগ করুন", de: "Preis auf Anfrage" };
export const pricePerKgOnRequest: Localized = { bn: "কেজি প্রতি দাম: যোগাযোগ করুন", de: "Preis pro kg auf Anfrage" };

export const specialItems: MenuBookItem[] = [
  {
    id: "goru-aloo",
    name: { bn: "আলু দিয়ে গরু ভুনা", de: "Rindfleisch-Bhuna mit Kartoffeln" },
    description: { bn: "গরুর মাংস ও আলুর ঘন ঝোল-মশলা", de: "Rindfleisch-Bhuna mit Kartoffeln und Sauce" },
    ingredients: { bn: "গরুর মাংস, আলু, পেঁয়াজ, টমেটো, আদা-রসুন, ঘন মশলা, কাঁচা মরিচ ও ভোজ্য তেল", de: "Rindfleisch, Kartoffeln, Zwiebeln, Tomaten, Ingwer, Knoblauch, Gewürze und Speiseöl" },
    history: { bn: "আলু ও মাংসের একসঙ্গে রান্না বাংলার বড় টেবিলের জনপ্রিয় ঘরোয়া ধারা।", de: "Kartoffeln mit geschmortem Rindfleisch sind eine traditionelle bengalische Hausart." },
    image: "/images/menu/goru-bhuna.jpg",
  },
  {
    id: "goru-bhuna",
    name: { bn: "গরু ভুনা", de: "Rindfleisch-Bhuna" },
    description: { bn: "ধীরে কষানো ঝাল-মশলাদার গরুর মাংস", de: "Langsam geschmortes, würziges Rindfleisch" },
    ingredients: { bn: "গরুর মাংস, পেঁয়াজ, রসুন, আদা, টমেটো, লাল-হলুদ মশলা, কাঁচা মরিচ, সরিষার/ভোজ্য তেল", de: "Rindfleisch, Zwiebeln, Knoblauch, Ingwer, Tomaten, Gewürze, grüne Chilischoten und Speiseöl" },
    history: { bn: "বাংলাদেশের গ্রাম থেকে শহরের দাওয়াতে গরুর ভুনা উৎসবের গুরুত্বপূর্ণ পদ। পুরান ঢাকার ঘরানায় মাংস ধীরে কষে ঘন মশলা তৈরি হয়।", de: "Bhuna ist in Bangladesh auf Festtafeln und bei großen Einladungen beliebt. Im alt-dhakaiischen Stil wird das Fleisch langsam geschmort." },
    image: "/images/menu/goru-bhuna.jpg",
  },
  {
    id: "goru-aloo",
    name: { bn: "আলু দিয়ে গরু ভুনা", de: "Rindfleisch-Bhuna mit Kartoffeln" },
    description: { bn: "নরম আলু আর গরুর ঝোল মশলার এক দারুণ মিশেল", de: "Zart geschmortes Rindfleisch mit Kartoffeln und Sauce" },
    ingredients: { bn: "গরুর মাংস, আলু, পেঁয়াজ, টমেটো, আদা-রসুন, ঘন মশলা, কাঁচা মরিচ ও ভোজ্য তেল", de: "Rindfleisch, Kartoffeln, Zwiebeln, Tomaten, Ingwer, Knoblauch, Gewürze und Speiseöl" },
    history: { bn: "বাংলার ঘরোয়া রান্নায় আলু প্রায়ই মাংসের সঙ্গে রান্না হয়—স্বাদ বাড়ে, খাবারও বেশি মানুষ ভাগ করে খায়।", de: "Kartoffeln begleiten in bengalischen Haushalten häufig Fleischgerichte und machen die Soße besonders sättigend." },
    image: "/images/menu/goru-bhuna.jpg",
  },
  {
    id: "murgi-bhuna",
    name: { bn: "মুরগি ভুনা", de: "Hähnchen-Bhuna" },
    description: { bn: "ঘন মশলায় মাখানো দেশি স্টাইলের মুরগি", de: "Hähnchen in kräftiger Masala nach Hausart" },
    ingredients: { bn: "মুরগি, পেঁয়াজ, টমেটো, আদা-রসুন, হলুদ, মরিচ, গরম মশলা, কাঁচা মরিচ ও ভোজ্য তেল", de: "Hähnchen, Zwiebeln, Tomaten, Ingwer, Knoblauch, Gewürze und Speiseöl" },
    history: { bn: "ঘরোয়া আড্ডা, ছোট-বড় অনুষ্ঠান আর বৃষ্টির দিনে গরম রুটি-মুরগি ভুনা বাংলাদেশের পরিচিত খাবার।", de: "Hähnchen-Bhuna gehört zu Familientafeln und kleinen Feiern und wird gern mit frisch gebackenem Ruti serviert." },
    image: "/images/menu/murgi-bhuna.jpg",
  },
  {
    id: "hash-bhuna",
    name: { bn: "হাঁস ভুনা", de: "Enten-Bhuna" },
    description: { bn: "দাওয়াতের রাজা—ঝাল ঝাল হাঁসের মাংস", de: "Der Star jeder Einladung – würzige Ente" },
    ingredients: { bn: "হাঁসের মাংস, পেঁয়াজ, আদা-রসুন, টমেটো, গরম মশলা, কাঁচা মরিচ, ভাজা পেঁয়াজ ও তেল", de: "Entenfleisch, Zwiebeln, Ingwer, Knoblauch, Tomaten, Gewürze und Speiseöl" },
    history: { bn: "বাংলাদেশের গ্রাম ও বিয়ের দাওয়াতে হাঁসের ভুনা বিশেষ মর্যাদার পদ। ধীর রান্নায় মাংস নরম হয়।", de: "Enten-Bhuna gilt besonders in ländlichen Regionen und bei Hochzeiten als besonderes Festgericht." },
    image: "/images/menu/hash-bhuna.jpg",
  },
];

export const riceItems: MenuBookItem[] = [
  {
    id: "chicken-biryani",
    name: { bn: "চিকেন বিরিয়ানি", de: "Chicken Biryani" },
    description: { bn: "সুগন্ধি চালে মুরগির জাদু", de: "Duftender Reis mit zartem Hähnchen" },
    ingredients: { bn: "বাসমতী বা সুগন্ধি চাল, মুরগি, পেঁয়াজ, দই, আদা-রসুন, এলাচ, দারুচিনি, জায়ফল, ঘি/তেল ও আচারের সঙ্গে অর্ধেক ডিম", de: "Duftender Reis, Hähnchen, Joghurt, Zwiebeln, Gewürze, Speiseöl und ein halbes Ei" },
    history: { bn: "বিরিয়ানি দক্ষিণ এশিয়ার দরবারী রান্না থেকে দেশি উৎসব ও পরিবারের খাবারে জনপ্রিয়। ঢাকায় এটিকে আতিথেয়তার একটি পরিচিত চিহ্ন মনে করা হয়।", de: "Biryani entwickelte sich aus Hofküchen Südasiens und wurde später zum festen Festgericht in Familien und bei Einladungen." },
    image: "/images/chicken-biryani.jpg",
  },
  {
    id: "chicken-khichuri",
    name: { bn: "চিকেন খিচুড়ি", de: "Chicken Khichuri" },
    description: { bn: "বৃষ্টি হোক বা না হোক—খিচুড়ি চলবেই", de: "Reis-Linsen-Klassiker mit Hähnchen" },
    ingredients: { bn: "চাল, ডাল, মুরগি, টমেটো, আদা-রসুন, হলুদ, গরম মশলা, অর্ধেক ডিম ও সালাদ", de: "Reis, Linsen, Hähnchen, Gewürze, ein halbes Ei und Salat" },
    history: { bn: "খিচুড়ি বাংলাদেশের দীর্ঘদিনের ছুটির ও বৃষ্টির দিনের আরামদায়ক খাবার। চিকেন খিচুড়ি আজ জনপ্রিয় উৎসবের রান্নাও।", de: "Khichuri ist in Bangladesch ein traditionelles Trost- und Feieressen, besonders an regnerischen Tagen." },
    image: "/images/menu/chicken-khichuri.jpg",
  },
  {
    id: "plain-khichuri",
    name: { bn: "সাদা খিচুড়ি", de: "Khichuri" },
    description: { bn: "চাল-ডালের সহজ অর্ধেক ডিম ও সালাদের খিচুড়ি", de: "Einfache Reis-Linsen-Khichuri mit Ei und Salat" },
    ingredients: { bn: "চাল, ডাল, পেঁয়াজ, আদা, হলুদ, মশলা, অর্ধেক ডিম ও সালাদ", de: "Reis, Linsen, Zwiebeln, Ingwer, Kurkuma, Gewürze, Ei und Salat" },
    history: { bn: "বৃষ্টি ও ছুটির দিনে বাংলার সাদা খিচুড়ি একটি ধ্রুপদী আরামদায়ক খাবার।", de: "Khichuri ist in Bangladesch ein klassisches Trostessen bei Regen und Feiertagen." },
    image: "/images/menu/chicken-khichuri.jpg",
  },
  {
    id: "vegetable-khichuri",
    name: { bn: "সবজি খিচুড়ি", de: "Vegetarisches Khichuri" },
    description: { bn: "শাকসবজি ও ডালের নরম খিচুড়ি", de: "Cremige Reis-Linsen-Khichuri mit Gemüse" },
    ingredients: { bn: "চাল, ডাল, আলু, ফুলকপি, গাজর, মটর, পেঁয়াজ ও মশলা", de: "Reis, Linsen, Kartoffeln, Blumenkohl, Karotten, Erbsen und Gewürze" },
    history: { bn: "সবজি খিচুড়ি বাংলা পরিবারের সহজ, পুষ্টিকর ও বৃষ্টির দিনের খাবার।", de: "Gemüse-Khichuri ist eine traditionelle vegetarische Variante in Bengalen." },
    image: "/images/menu/chicken-khichuri.jpg",
  },
  {
    id: "plain-khichuri",
    name: { bn: "সাদা খিচুড়ি", de: "Khichuri" },
    description: { bn: "চাল-ডালের সহজ, মোলায়েম ঘরোয়া খিচুড়ি", de: "Einfache cremige Reis-Linsen-Kost" },
    ingredients: { bn: "চাল, মুগডাল, আদা, হলুদ, টমেটো, পেঁয়াজ, মশলা, ঘি/তেল, অর্ধেক ডিম ও সালাদ", de: "Reis, Mung-Dal, Ingwer, Kurkuma, Zwiebeln, Gewürze, ein halbes Ei und Salat" },
    history: { bn: "বাংলার সহজ খিচুড়ি এক ধরনের কমন ঘরোয়া ও ভক্তিমূলক আহার। বৃষ্টি, পূজা বা অসুস্থতার সময় জনপ্রিয়।", de: "Khichuri gehört zur einfachen Hausküche Bengalens und wird traditionell auch bei Festlichkeiten serviert." },
    image: "/images/menu/chicken-khichuri.jpg",
  },
  {
    id: "vegetable-khichuri",
    name: { bn: "সবজি খিচুড়ি", de: "Vegetarisches Khichuri" },
    description: { bn: "শাকসবজি আর ডালের নরম, স্বাস্থ্যকর খিচুড়ি", de: "Cremiges Reis-Linsen-Gericht mit Gemüse" },
    ingredients: { bn: "চাল, ডাল, আলু, ফুলকপি, গাজর, মটর, পেঁয়াজ, আদা, হলুদ ও গরম মশলা", de: "Reis, Linsen, Kartoffeln, Blumenkohl, Karotten, Erbsen, Zwiebeln und Gewürze" },
    history: { bn: "বাংলার পরিবারে বোরহানি বা তরকারির পাশাপাশি সবজি খিচুড়ি বৃষ্টির দিনে একটি ঘরোয়া খাবার।", de: "Gemüse-Khichuri ist eine vegetarische Variante der bengalischen Reis-Linsen-Tradition." },
    image: "/images/menu/chicken-khichuri.jpg",
  },
  {
    id: "beef-tehari",
    name: { bn: "বিফ তেহারি", de: "Beef Tehari" },
    description: { bn: "পুরান ঢাকার স্বাদে সরিষার তেলের তেহারি", de: "Würziger Rindfleisch-Reis nach Alt-Dhaka-Art" },
    ingredients: { bn: "মাংস, আতপ/সুগন্ধি চাল, পেঁয়াজ, সরিষার তেল, কাঁচা মরিচ, আদা-রসুন, টমেটো ও গরম মশলা", de: "Rindfleisch, Reis, Zwiebeln, Senföl, grüne Chilischoten, Ingwer, Knoblauch und Gewürze" },
    history: { bn: "পুরান ঢাকার তেহারি শহরের পোশাকি খাবার হলেও সরিষার তেল ও ছোট মাংসের টুকরোয় অনন্য স্থানীয় স্বাদ।", de: "Tehari wird vor allem mit der Küche Alt-Dhakas verbunden und ist für seinen kräftigen Senfölgeschmack bekannt." },
    image: "/images/menu/beef-tehari.jpg",
  },
];

export const snackItems: MenuBookItem[] = [
  {
    id: "singara",
    name: { bn: "সিঙ্গারা", de: "Singara" },
    description: { bn: "আলুর পুরে মচমচে ত্রিকোণ", de: "Knusprig mit Kartoffelfüllung" },
    ingredients: { bn: "ময়দা, আলু, মটরশুঁটি/কিমা, পেঁয়াজ, আদা, মরিচ, চাট মশলা ও ভাজার তেল", de: "Weizenmehl, Kartoffeln, Erbsen/Hack, Zwiebeln, Ingwer, Gewürze und Bratöl" },
    history: { bn: "সমুচার সঙ্গে সিঙ্গারা দক্ষিণ এশিয়ার পুরোনো চায়ের নাশতা। বাংলাদেশে তেলেভাজা নাশতার দোকানে জনপ্রিয়।", de: "Singara ist ein traditionsreicher Tee-Snack Südasien und in Bangladesch besonders als Straßenimbiss beliebt." },
    image: "/images/menu/singara.jpg",
  },
  {
    id: "somusa",
    name: { bn: "সমুসা (সমুচা)", de: "Somusa (Samosa)" },
    description: { bn: "চায়ের কাপের সেরা সঙ্গী", de: "Der beste Begleiter zum Tee" },
    ingredients: { bn: "ময়দা, আলু, পেঁয়াজ, কাঁচামরিচ, আদা-রসুন, গোলমরিচ, লবণ, তেল ও চাটনি", de: "Mehl, Kartoffeln, Zwiebeln, Chilischoten, Ingwer, Knoblauch, Salz, Öl und Chutney" },
    history: { bn: "বাংলায় সমুসা বা সমুচা আর পশ্চিমবঙ্গে সিঙাড়া দুই নামেই পরিচিত। ত্রিকোণাকার ময়দার খোলস এখন দক্ষিণ এশিয়ার ক্লাসিক নাশতা।", de: "In Bangladesch heißt die Dreieckspastete Somusa/Somucha, in Westbengalen Singara. Sie ist ein klassischer südasiatischer Snack." },
    image: "/images/vegetable-samosa.jpg",
  },
  {
    id: "patties",
    name: { bn: "প্যাটিস", de: "Patties" },
    description: { bn: "ফ্লেকি পেস্ট্রিতে ঝাল পুর", de: "Blätterteig mit würziger Füllung" },
    ingredients: { bn: "পেস্ট্রি বা ময়দা, মুরগি/সবজি, পেঁয়াজ, গোলমরিচ, লবণ এবং ভাজা মশলা", de: "Blätterteig, Hähnchen/Gemüse, Zwiebeln, Pfeffer, Salz und Gewürze" },
    history: { bn: "ব্রিটিশ আমলের বাইরে থেকে আসা পেস্ট্রি নাশতা বাংলার বেকারি সংস্কৃতিতে স্থান করে নিয়েছে।", de: "Patties kamen über die Kolonialzeit in die Region und sind heute Teil der bengalischen Bäckereikultur." },
    image: "/images/menu/patties.jpg",
  },
  {
    id: "chicken-sandwich",
    name: { bn: "চিকেন স্যান্ডউইচ", de: "Chicken-Sandwich" },
    description: { bn: "নরম পাউরুটি, মুরগি ও তাজা সবজি", de: "Weiches Brot mit Hähnchen und frischem Gemüse" },
    ingredients: { bn: "স্যান্ডউইচ পাউরুটি, রান্না মুরগি, শাক, টমেটো, শসা, মেয়োনিজ/সস ও মরিচ", de: "Sandwichbrot, Hähnchen, Salat, Tomate, Gurke, Mayo/Sauce und Pfeffer" },
    history: { bn: "আধুনিক ক্যাফে সংস্কৃতিতে স্যান্ডউইচ জনপ্রিয় নাস্তা, যা বাংলাদেশের আলোচনার সঙ্গে সহজে ভাগ করা যায়।", de: "Das Sandwich ist ein moderner Café-Snack und lässt sich leicht für Teepausen oder kleine Mahlzeiten teilen." },
    image: "/images/menu/sandwich.jpg",
  },
  {
    id: "vegetable-sandwich",
    name: { bn: "সবজি স্যান্ডউইচ", de: "Gemüse-Sandwich" },
    description: { bn: "নরম পাউরুটি, শাক ও শীতল সবজির মিশেল", de: "Weiches Brot mit Gemüse und frischem Salat" },
    ingredients: { bn: "স্যান্ডউইচ পাউরুটি, শসা, টমেটো, শাক, গাজর, মটর/মেয়োনিজ ও মরিচ", de: "Sandwichbrot, Gurke, Tomate, Salat, Karotte, Mayo und Pfeffer" },
    history: { bn: "স্যান্ডউইচ বাংলাদেশের আধুনিক স্কুল, অফিস ও চা-ক্যাফের সহজ নাশতা।", de: "Gemüse-Sandwiches sind ein beliebter moderner Snack für Schule, Büro und Café." },
    image: "/images/menu/sandwich.jpg",
  },
  {
    id: "vegetable-sandwich",
    name: { bn: "সবজি স্যান্ডউইচ", de: "Gemüse-Sandwich" },
    description: { bn: "নরম পাউরুটি, শাক ও শীতল সবজির মিশেল", de: "Weiches Brot mit Gemüse und frischem Salat" },
    ingredients: { bn: "স্যান্ডউইচ পাউরুটি, শসা, টমেটো, শাক, গাজর, মটর/মেয়োনিজ ও মরিচ", de: "Sandwichbrot, Gurke, Tomate, Salat, Karotte, Mayo und Pfeffer" },
    history: { bn: "স্যান্ডউইচ বাংলাদেশের আধুনিক স্কুল, অফিস ও চা-ক্যাফের সহজ শাকসেদ্ধ খাবার।", de: "Gemüse-Sandwiches sind in Bengalen ein beliebter moderner Snack für Schule, Büro und Café." },
    image: "/images/menu/sandwich.jpg",
  },
];

export const sweetItems: MenuBookItem[] = [
  {
    id: "kalo-jam",
    name: { bn: "কালো জাম", de: "Kalo Jam" },
    description: { bn: "দেখতে কালো, স্বাদে মন ভোলানো রসের মিষ্টি", de: "Dunkle Milchbällchen in Zuckersirup" },
    ingredients: { bn: "খরার ক্ষীর/খইয়া, ময়দা, দুধ, গুড়/চিনি সিরাপ, এলাচ ও ঘি", de: "Milchkuchen/Khoya, Mehl, Milch, Zuckersirup, Kardamom und Ghee" },
    history: { bn: "কালো জাম বাংলার পরিচিত পুরোনো মিষ্টি, কোলাপাতি ও গুলাবজামের গাঢ় তেজি রূপ। উৎসব ও অতিথি আপ্যায়নে খুব জনপ্রিয়।", de: "Kalo Jam ist eine tief gebratene bengalische Variante eines Milch-Milchpulver-Süßgebäcks und wird bei Festen serviert." },
    image: "/images/menu/kalo-jam.jpg",
  },
];
