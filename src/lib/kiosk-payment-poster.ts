export interface PaymentPosterConfig {
  beneficiary: string;
  iban: string;
  bic: string;
  correspondentBic: string;
  bankAddress: string;
  paypalEmail: string;
  revolutTag?: string;
  paypalTag?: string;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function buildOpenAmountSepaPayload(beneficiary: string, iban: string, bic: string): string {
  const cleanIban = iban.replace(/\s+/g, "").toUpperCase();
  if (!cleanIban || !beneficiary.trim()) return "";
  return [
    "BCD", "002", "1", "SCT",
    bic.replace(/\s+/g, "").toUpperCase(),
    beneficiary.trim().slice(0, 70),
    cleanIban,
    "", // No fixed amount so any customer can scan & pay their order total
    "", "",
    "Musafir Kiosk Order",
  ].join("\n");
}

export function printKioskPaymentPoster(cfg: PaymentPosterConfig): void {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const sepaPayload = buildOpenAmountSepaPayload(cfg.beneficiary, cfg.iban, cfg.bic);
  const sepaQrUrl = sepaPayload
    ? `https://api.qrserver.com/v1/create-qr-code/?size=280x280&margin=8&data=${encodeURIComponent(sepaPayload)}`
    : "";
  const paypalQrUrl = `${origin}/images/paypal-qr.jpg`;
  const logoUrl = `${origin}/images/musafir-traveler-logo.png`;

  const win = window.open("", "_blank", "width=900,height=1050");
  if (!win) {
    alert("Please allow pop-ups to print or save the PDF.");
    return;
  }

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Musafir Cafe — Bank &amp; PayPal Payment QR</title>
  <style>
    @page { size: A4 portrait; margin: 14mm; }
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff;
      color: #1c1917;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
    .page {
      max-width: 760px;
      margin: 0 auto;
      padding: 18px 20px;
      background: #ffffff;
    }
    .toolbar {
      display: flex;
      justify-content: flex-end;
      gap: 8px;
      margin-bottom: 14px;
    }
    .btn {
      background: #14532d;
      color: #fff;
      border: none;
      border-radius: 8px;
      padding: 9px 18px;
      font-size: 14px;
      font-weight: 700;
      cursor: pointer;
    }
    .btn-outline {
      background: #fff;
      color: #14532d;
      border: 1.5px solid #14532d;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: center;
      gap: 14px;
      padding-bottom: 16px;
      border-bottom: 3px solid #14532d;
      margin-bottom: 20px;
      text-align: left;
    }
    .header img {
      width: 68px;
      height: 68px;
      object-fit: contain;
    }
    .header h1 {
      margin: 0;
      font-size: 28px;
      color: #14532d;
      letter-spacing: 0.3px;
    }
    .header p {
      margin: 4px 0 0;
      font-size: 14px;
      color: #57534e;
      font-weight: 600;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(2, minmax(0, 1fr));
      gap: 18px;
      align-items: stretch;
    }
    .card {
      border: 2px solid #d6cbb5;
      border-top: 6px solid #14532d;
      border-radius: 16px;
      padding: 18px 16px;
      background: #ffffff;
      display: flex;
      flex-direction: column;
      align-items: center;
      text-align: center;
    }
    .card.paypal {
      border-top-color: #0070ba;
    }
    .badge {
      display: inline-block;
      background: #f0fdf4;
      color: #14532d;
      border: 1px solid #86efac;
      border-radius: 999px;
      padding: 4px 12px;
      font-size: 12px;
      font-weight: 800;
      letter-spacing: 0.4px;
      text-transform: uppercase;
      margin-bottom: 8px;
    }
    .card.paypal .badge {
      background: #eff6ff;
      color: #005ea6;
      border-color: #93c5fd;
    }
    .card h2 {
      margin: 0 0 12px;
      font-size: 20px;
      color: #1c1917;
    }
    .qr-box {
      width: 215px;
      height: 215px;
      border: 1.5px solid #cbd5e1;
      border-radius: 14px;
      padding: 8px;
      background: #fff;
      display: flex;
      align-items: center;
      justify-content: center;
      margin-bottom: 10px;
    }
    .qr-box img {
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    .scan-hint {
      font-size: 12px;
      font-weight: 700;
      color: #14532d;
      margin-bottom: 14px;
    }
    .card.paypal .scan-hint {
      color: #005ea6;
    }
    .details {
      width: 100%;
      text-align: left;
      background: #faf8f5;
      border: 1px solid #e7e0d2;
      border-radius: 12px;
      padding: 12px;
      font-size: 12.5px;
      line-height: 1.5;
      display: grid;
      gap: 6px;
      margin-top: auto;
    }
    .row b {
      color: #1c1917;
    }
    .mono {
      font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
      font-size: 13px;
      font-weight: 700;
      color: #14532d;
      word-break: break-all;
    }
    .card.paypal .mono {
      color: #005ea6;
    }
    .note {
      margin-top: 20px;
      border: 1.5px dashed #b48a3e;
      background: #fefce8;
      border-radius: 12px;
      padding: 12px 16px;
      text-align: center;
      font-size: 13.5px;
      color: #713f12;
      font-weight: 600;
    }
    .footer {
      margin-top: 16px;
      text-align: center;
      font-size: 11.5px;
      color: #78716c;
    }
    @media print {
      .toolbar { display: none !important; }
      .page { padding: 0; max-width: 100%; }
    }
  </style>
</head>
<body>
  <div class="page">
    <div class="toolbar">
      <button class="btn" onclick="window.print()">Print / Save as PDF</button>
      <button class="btn btn-outline" onclick="window.close()">Close</button>
    </div>

    <div class="header">
      <img src="${logoUrl}" alt="Musafir Cafe Logo" />
      <div>
        <h1>Musafir Cafe · Hamburg</h1>
        <p>Cashless Payment Details — Scan QR to Pay (EUR)</p>
      </div>
    </div>

    <div class="grid">
      <div class="card">
        <span class="badge">SEPA Bank Transfer · Revolut</span>
        <h2>Bank Transfer (EUR)</h2>
        ${sepaQrUrl ? `<div class="qr-box"><img src="${sepaQrUrl}" alt="SEPA GiroCode QR" /></div>` : ""}
        <div class="scan-hint">Scan with your banking app (GiroCode QR)</div>
        <div class="details">
          <div class="row"><b>Beneficiary:</b><br/>${escapeHtml(cfg.beneficiary)}</div>
          <div class="row"><b>IBAN:</b><br/><span class="mono">${escapeHtml(cfg.iban)}</span></div>
          <div class="row"><b>BIC / SWIFT:</b> <span class="mono">${escapeHtml(cfg.bic)}</span></div>
          <div class="row"><b>Correspondent BIC:</b> <span class="mono">${escapeHtml(cfg.correspondentBic)}</span></div>
          <div class="row" style="font-size:11.5px;color:#57534e;"><b>Bank Name &amp; Address:</b><br/>${escapeHtml(cfg.bankAddress)}</div>
        </div>
      </div>

      <div class="card paypal">
        <span class="badge">PayPal · Friends &amp; Family</span>
        <h2>PayPal Payment</h2>
        <div class="qr-box"><img src="${paypalQrUrl}" alt="PayPal QR Code" /></div>
        <div class="scan-hint">Scan with the PayPal app or camera</div>
        <div class="details">
          <div class="row"><b>Receiver Email:</b><br/><span class="mono">${escapeHtml(cfg.paypalEmail)}</span></div>
          <div class="row"><b>Payment Type:</b><br/>Please select <b>Friends &amp; Family</b></div>
          <div class="row"><b>Currency:</b> EUR (€)</div>
          <div class="row" style="font-size:11.5px;color:#57534e;">
            Open PayPal → Send → enter amount → add your <b>Order Bill #</b> in the note.
          </div>
        </div>
      </div>
    </div>

    <div class="note">
      Important: Please enter your <b>POS Bill # (e.g. MK-YYYYMMDD-####)</b> as the payment reference / note so we can confirm your order quickly.
    </div>

    <div class="footer">
      Musafir Cafe Hamburg · Community Halal Food Kiosk
    </div>
  </div>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}
