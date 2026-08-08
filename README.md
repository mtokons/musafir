# 🍲 Musafir — A Community on a Halal Food Mission

A graphically rich, **bilingual (বাংলা default / English)** web platform that connects diaspora
home cooks and buyers through **complete platform-mediated anonymity**. Every interaction is
branded strictly under **Musafir**, masking cook and buyer identities from one another.

> Tagline: *A Community on a Halal Food Mission* — *হালাল খাবার মিশনে একটি কমিউনিটি*

---

## 1. Solution Architecture

| Layer | Choice | Why |
|-------|--------|-----|
| **Frontend** | Static multi-page (HTML/CSS/JS), zero build step | Runs instantly in any browser, no tooling/npm dependency |
| **Design system** | Custom CSS tokens (`style.css`) | Heritage green + saffron gold palette, glassmorphism, motion |
| **Language** | Runtime i18n engine (`i18n.js`) | Bangla default, English secondary, instant toggle, `localStorage` persistence |
| **Typography** | Hind Siliguri (Bangla) + Plus Jakarta Sans (English) | Authentic bilingual readability |
| **Data** | Demo JS store (`data.js`) | Menu, orders, masked identity codes |

### Anonymity model
- Buyers and cooks **never see each other's identity**.
- Cooks appear as `CK-###`, buyers as `BY-###`, orders as `MU-####`.
- The **Identity Mapping Ledger** (Admin only) is the single place linking real orders to masked codes.

---

## 2. Pages & User Flows

| Page | File | Purpose |
|------|------|---------|
| **Landing / Pre-Validation** | [index.html](index.html) | Brand story, trust indicators, dual waitlist CTAs (Cook / Taste) |
| **Buyer Dashboard & Menu** | [buyer.html](buyer.html) | Category browse, authentic-photo dish cards, cart & secure checkout → anonymous pickup code |
| **Cook Portal** | [cook.html](cook.html) | Secure login → daily menu submission with **live/unedited photo upload**, anonymity notice |
| **Admin & Quality Control** | [admin.html](admin.html) | Fulfillment pipeline, Identity Mapping Ledger, feedback/quality log |

**Flow A — Buyer:** Land → Browse authentic menu → Order via Musafir → Receive anonymous pickup code → Rate.
**Flow B — Cook:** Vetted onboarding → Secure login → Post dish + authentic photo → Prepare → Handover by tracking ID → Platform payout.

---

## 3. Run it

No build required. Open [index.html](index.html) directly, or serve locally:

```powershell
# from the project folder
python -m http.server 5500
# then open http://localhost:5500
```

### Demo credentials
- **Cook Portal:** ID `CK-207`, password `demo123`
- **Admin Panel:** ID `admin`, password `admin123`

---

## 4. Project structure

```
Musafir/
├─ index.html          # Landing & pre-validation
├─ buyer.html          # Buyer dashboard & menu catalog
├─ cook.html           # Cook portal (login + menu submission)
├─ admin.html          # Admin & quality control panel
└─ assets/
   ├─ css/style.css    # Design system
   └─ js/
      ├─ i18n.js        # Bilingual engine + shared header/footer/toast
      └─ data.js        # Demo menu & order data
```

*Photos use real, unedited food photography as placeholders. In production, the platform
enforces live-camera / unedited uploads and blocks stock imagery.*
