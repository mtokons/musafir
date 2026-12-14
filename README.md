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

Admins can set each dish to available, coming soon, or out of stock, and edit its base price and service charge. Mystery-box prices remain fixed. All statuses remain visible on the public menu, but only available dishes can be ordered. The server rechecks availability and prices when an order is submitted, including items already in a cart. Existing listings without a status use their previous availability setting.

The menu's budget finder shows currently available individual dishes whose listed price, including the service charge, is within the entered euro amount. Optional extras and delivery costs are not included.

The sports-event section highlights available biryani and snack listings using their current regular prices and links to a downloadable promotional poster. It does not configure event dates, special discounts, or separate event inventory.

The Bengali interface uses the supplied Hasan Iccheghuri Unicode font with permission from its provider, Lipighor. The required provider link appears in the footer; see the supplied font's license before redistributing it.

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

3. Configure the **server**, not the browser, with Firebase Admin application-default credentials. For local development, set `GOOGLE_APPLICATION_CREDENTIALS` to the absolute path of a service-account JSON file stored outside the project. Set `FIREBASE_PROJECT_ID` to the same project ID. Never expose the service account in a `NEXT_PUBLIC_` variable, source control, or client bundle. On a Google-hosted server, use its service identity instead. The identity requires Firestore read/write access. The Next.js app must run on a Node.js server; static hosting cannot process orders.
4. Publish [`firestore.rules`](./firestore.rules) in Firebase Console → Firestore Database → Rules. Order creation is denied to browser clients and allowed only through the trusted server endpoint. It limits buyer profiles and orders to their owner, limits cook access to orders for their own dishes, and reserves finance records and role changes for admins.
5. Create an initial buyer account from the app. In Firestore, update `users/{uid}` to set `role: "admin"` and `approved: true` for the trusted administrator. Admins can approve cook applications in the dashboard after recording contact. Do not assign admin roles to untrusted accounts.
6. Restart `npm run dev`. Register/login as a buyer; buyers can apply to become a cook. An admin-approved cook receives a masked kitchen alias. Do not use the Firebase project’s legacy rules in `legacy/firestore.rules`.

The app stores documents in these Firestore collections: `users`, `menus`, `wishlist`, `orders`, `ledger`, `messages`, and `notifications`. User documents contain private contact information; menu documents expose only a kitchen alias. Order documents are readable only by the buyer, relevant cook(s), and admin. Each cook updates only their own status on multi-cook orders. Offline payment reconciliation is tracked as `Pending`, `Completed`, or `Cancelled`.

The order endpoint verifies the buyer's Firebase ID token, reads current dishes and add-on prices from Firestore, and calculates totals on the server. If the total no longer matches the cart, the buyer must review it again. It writes the order and in-app notifications together; no online payment is taken.

Email delivery is not configured. Order updates use Firestore-backed in-app notifications; actual WhatsApp coordination is performed manually by the community representative.

## Local Firebase integration test

With the Firebase CLI and Java installed, run `npm run test:firebase`. It uses the `demo-musafir` Authentication and Firestore emulators with synthetic accounts and no live project. It checks scheduled order creation, notifications, buyer and seller access restrictions, and an admin delivery-status update. This does not test the browser checkout, live credentials, deployed rules, or hosting.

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

No hosting target is configured in `firebase.json`. Firebase App Hosting for the Node.js order endpoint requires the Blaze billing plan, although it includes no-cost quotas; see [Firebase App Hosting costs](https://firebase.google.com/docs/app-hosting/costs). Do not deploy the local demo or rely on its browser-stored administrator account for real orders. Delivery coordination is currently manual, not a dispatch or live-tracking service.

The browser demo is restricted to loopback hosts (`localhost` and loopback IPs). An unconfigured app on another host displays a configuration error instead of accepting local-only orders; this safeguard is not a substitute for testing the full production configuration.
