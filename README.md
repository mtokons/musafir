# Musafir Cafe Hamburg

মুসাফির ক্যাফে is a Bengali-first, Bengali/German community food-sharing app for Hamburg. It is designed for community coordination, not online restaurant checkout: there are no payment gateways. Orders are pre-orders, and a community representative coordinates pickup/delivery and offline payment with the buyer.

## Run locally

Requirements: Node.js 20+ and npm.

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Without Firebase credentials the app runs in **local demo mode**. Sign up as a demo member, then sign in separately. The sign-in dialog offers an explicitly labelled admin preview for reviewing applications. Demo data stays in this browser, is not secure or shared, and is unsuitable for real orders, passwords, or personal data.

In the admin preview, use **Demo admin login setup** to choose an ID and password for this browser. The demo preview remains accessible without credentials, so this is not security and must not be used for real data. Firebase mode instead uses the administrator's own Firebase email and password; no default admin credentials are provided.

Admins can set each dish to available, coming soon, or out of stock, and manage prices in **Admin → Products & prices**. A platform charge (default **10%**, configurable under **Platform charge**) is added automatically to each product's base price; the admin can override the final price per product (e.g. round €10.89 to €11.00), and **Apply to all** resets every product to the current percentage. Mystery-box prices remain fixed (€6/€8/€10, fee included). All statuses remain visible on the public menu, but only available dishes with a price can be ordered. Per-kg specials (গরু/মুরগি/হাঁস ভুনা) carry a 2 kg minimum that the cart and order validation enforce.

**Admin → Products & prices** can create every menu-book dish as a product in one click. Those products start unpriced and "coming soon"; set a base price and switch them to available to start selling. The menu book, its PDF and the homepage special section then show the live price automatically. **Admin → Sales per product** reports quantity, revenue, platform charge and paid revenue for every product across all non-cancelled orders.

The menu's budget finder shows currently available individual dishes whose listed price, including the service charge, is within the entered euro amount. Optional extras and delivery costs are not included.

The sports-event section highlights available biryani and snack listings using their current regular prices and links to a downloadable promotional poster. It does not configure event dates, special discounts, or separate event inventory.

Bangla text uses Unicode fonts with full OpenType shaping (correct যুক্তাক্ষর and র-ফলা such as "ফ্রি" on every device). The admin chooses the font, the Bangla text size and the overall page size in **Admin → Font & text size**; the choice is stored in Firestore `settings/site` and applies to all visitors. The bundled options are SIL Open Font License fonts self-hosted from `public/fonts/bangla/` (Hind Siliguri – default, Noto Sans/Serif Bengali, Tiro Bangla, Baloo Da 2, Anek Bangla, Galada) plus Li Hasan Iccheghuri, used with permission from its provider, Lipighor (the required link appears in the footer). ANSI/Bijoy-encoded fonts are not used because they render wrong on devices without that font. FontBD and other Lipighor fonts in the local `BDFont/` folder are not published: their licences forbid uploading the font files to a website without an extended/web licence, so that folder is git-ignored. To add a licensed font, place its `.woff2`/`.ttf` in `public/fonts/bangla/` and register it in `src/lib/site-settings.ts`.

The mystery box is one listing with €6, €8 and €10 size options, including the service charge. The cook selects its contents for the chosen budget; buyers must disclose allergies and dietary restrictions in the order note and confirm suitability before accepting it. Approved cooks can publish their own box from the cook portal. Demo listings are illustrative; on Firebase, a real approved cook must publish a box for it to be orderable.

Members can request to cook from the cook page; an admin must contact the applicant and record that contact before approving access. The buyer's **My orders** page displays their submitted orders. For a custom menu, select dishes, quantities and optional extras; the total is the sum of their individual prices. An off-menu wish is only a request: its price is agreed separately and it is not automatically an order.

At checkout, members may request a specific pickup or delivery date and time in Hamburg local time. It is a request, not a confirmed appointment; a representative must confirm it. Invalid, past, and ambiguous daylight-saving transition times are rejected. Admins can manually update delivery status for buyers to see in their order history; this is not GPS tracking. Older orders without a delivery status appear as awaiting coordination.

Cooks identify each new listing by its recipe's region or culinary tradition in Bengali and German, rather than their own identity. Dishes with the same name retain their individual prices and recipe labels in the cart and order snapshot. Older listings remain usable without a label. The two biryani styles in the seed menu are illustrative demo examples, not claims about particular cooks or authentic recipes.

## Firebase free-tier setup

Firebase is optional for the preview. To enable shared accounts and Firestore:

1. Create a Firebase project on the Spark (no-cost) plan. Enable **Authentication → Email/Password** and **Cloud Firestore**.
2. Create `.env.local` in the project root and fill in the web-app configuration values:

   ```dotenv
   NEXT_PUBLIC_FIREBASE_API_KEY=
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=
   NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
   NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
   NEXT_PUBLIC_FIREBASE_APP_ID=
   ```

3. (No server credentials are needed: the site is a static export and talks to Firebase directly from the browser.)
4. Publish the rules with `firebase deploy --only firestore:rules` (see [`firestore.rules`](./firestore.rules)). Buyers may create only their own order, and only as `pending` with payment `Pending` and a fixed set of fields; they cannot change it afterwards. Buyer profiles and orders are limited to their owner, cook access to orders for their own dishes, and finance records, settings and role changes to admins.
5. Create an initial buyer account from the app. In Firestore, update `users/{uid}` to set `role: "admin"` and `approved: true` for the trusted administrator. Admins can approve cook applications in the dashboard after recording contact. Do not assign admin roles to untrusted accounts.
6. Restart `npm run dev`. Register/login as a buyer; buyers can apply to become a cook. An admin-approved cook receives a masked kitchen alias. Do not use the Firebase project’s legacy rules in `legacy/firestore.rules`.

The app stores documents in these Firestore collections: `users`, `menus`, `wishlist`, `orders`, `ledger`, `messages`, and `notifications`. User documents contain private contact information; menu documents expose only a kitchen alias. Order documents are readable only by the buyer, relevant cook(s), and admin. Each cook updates only their own status on multi-cook orders. Offline payment reconciliation is tracked as `Pending`, `Completed`, or `Cancelled`.

The site runs on the free Spark plan as static files, so there is no order server. When a buyer checks out, the browser re-reads the current product prices from Firestore, validates the cart, and writes the order together with in-app notifications in one atomic batch. Because a browser can be manipulated, the admin dashboard re-prices every **pending** order against the current catalogue and flags any mismatch ("দাম মেলেনি—যাচাই করুন" / "Preis weicht ab"); always check flagged orders before accepting them. No online payment is taken, so payment is only ever confirmed offline by the admin. Documents in the old (legacy static site) order format are ignored by the dashboard.

Email delivery is not configured. Order updates use Firestore-backed in-app notifications; actual WhatsApp coordination is performed manually by the community representative.

## Local Firebase integration test

With the Firebase CLI and Java 21+ installed, run `npm run test:firebase`. It uses the `demo-musafir` Authentication and Firestore emulators with synthetic accounts and no live project. It checks that browser-written orders are restricted by the rules (no orders for other buyers, no self-approved status or payment, no extra fields), notifications, buyer and seller access restrictions, and an admin delivery-status update. This does not test the browser checkout UI, live credentials, or hosting.

## Project layout

- `src/app/` — Next.js application and responsive UI
- `src/context.tsx` — auth, demo persistence, Firestore subscriptions, and community workflows
- `src/data.ts` — local demo menu, wishes, and ledger
- `src/locales/bn.json`, `src/locales/de.json` — Bengali and German interface strings
- `src/types.ts` — shared application data types
- `src/lib/pricing.ts` — shared custom-menu and cart calculations in cents
- `firestore.rules` — Firebase role and document access controls
- `legacy/` — archived original static website and its old Firebase configuration

## Important

This is a community service scaffold, not a production-ready ordering system or legal or food-safety advice. Firebase security rules, credentials and role workflows must be tested against a configured project before deployment. Community operators should verify applicable German food-safety, allergen, tax, privacy, and liability requirements before handling real orders. Never put seller phone numbers or private buyer details in public menu documents.

## Deploy (Firebase Hosting, Spark plan)

The live site is https://musafir-3bfe5.web.app (project `musafir-3bfe5`, see `.firebaserc`). `next.config.ts` uses `output: "export"`, so `npm run build` writes a static site to `out/`.

```bash
npm test                      # unit tests
npm run build                 # static export to out/ (needs .env.local with the web config)
firebase deploy --only firestore:rules,hosting
```

`firebase.json` also enables the Email/Password sign-in provider (`firebase deploy --only auth`). The administrator account is a normal Firebase Authentication user whose `users/{uid}` document has `role: "admin"`; change its password via Firebase Console → Authentication or the password-reset flow. Never commit passwords.

Delivery coordination is manual, not a dispatch or live-tracking service. The browser demo (no `.env.local`) is restricted to loopback hosts (`localhost` and loopback IPs); an unconfigured app on another host displays a configuration error instead of accepting local-only orders.
