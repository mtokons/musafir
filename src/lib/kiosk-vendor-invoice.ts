export interface VendorInvoiceLine {
  product: string;
  qtyLabel: string;
  amountCents: number;
}

export interface VendorInvoiceWastageLine {
  product: string;
  type: "UNSOLD" | "WASTAGE" | "DAMAGED" | "RETURNED";
  qtyLabel: string;
  valueCents: number;
  note?: string;
}

export interface VendorInvoiceData {
  vendor: string;
  periodLabel: string;
  invoiceNumber: string;
  issuedAt: string;
  grossCents: number;
  discountCents: number;
  netCents: number;
  receivedCents: number;
  commPct: number;
  commissionCents: number;
  adjustmentCents: number;
  payableCents: number;
  paidStatus: string;
  salesLines: VendorInvoiceLine[];
  wastageLines: VendorInvoiceWastageLine[];
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function eur(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  return `${sign}€${(Math.abs(cents) / 100).toFixed(2)}`;
}

export function printVendorPaymentInvoice(data: VendorInvoiceData): void {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const logoUrl = `${origin}/images/musafir-traveler-logo.png`;

  const win = window.open("", "_blank", "width=880,height=1020");
  if (!win) {
    alert("Please allow pop-ups to print or save the Vendor Invoice PDF.");
    return;
  }

  const salesRowsHtml = data.salesLines.length
    ? data.salesLines
        .map(
          (l, i) => `
      <tr>
        <td style="text-align:center;">${i + 1}</td>
        <td><b>${escapeHtml(l.product)}</b></td>
        <td style="text-align:right;">${escapeHtml(l.qtyLabel)}</td>
        <td style="text-align:right;font-weight:700;">${eur(l.amountCents)}</td>
      </tr>`,
        )
        .join("")
    : `<tr><td colspan="4" style="text-align:center;color:#78716c;padding:12px;">No sales recorded for this period.</td></tr>`;

  const wastageSectionHtml = data.wastageLines.length
    ? `
    <div style="margin-top:18px;">
      <h3 style="margin:0 0 8px;font-size:14px;color:#991b1b;">Unsold / Wastage Log (For Stock Reconciliation)</h3>
      <table>
        <thead>
          <tr style="background:#fef2f2;color:#991b1b;">
            <th style="text-align:left;">Product</th>
            <th style="text-align:center;">Type</th>
            <th style="text-align:right;">Qty</th>
            <th style="text-align:right;">Est. Value</th>
          </tr>
        </thead>
        <tbody>
          ${data.wastageLines
            .map(
              w => `
            <tr>
              <td><b>${escapeHtml(w.product)}</b>${w.note ? `<div style="font-size:11px;color:#57534e;">${escapeHtml(w.note)}</div>` : ""}</td>
              <td style="text-align:center;font-weight:700;color:#991b1b;">${escapeHtml(w.type)}</td>
              <td style="text-align:right;">${escapeHtml(w.qtyLabel)}</td>
              <td style="text-align:right;">${eur(w.valueCents)}</td>
            </tr>`,
            )
            .join("")}
        </tbody>
      </table>
    </div>`
    : "";

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Vendor Payment Invoice — ${escapeHtml(data.vendor)} (${escapeHtml(data.periodLabel)})</title>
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
    .page { max-width: 740px; margin: 0 auto; padding: 16px 18px; }
    .toolbar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 12px; }
    .btn { background: #14532d; color: #fff; border: none; border-radius: 8px; padding: 8px 16px; font-size: 13px; font-weight: 700; cursor: pointer; }
    .btn-outline { background: #fff; color: #14532d; border: 1.5px solid #14532d; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #14532d; padding-bottom: 14px; margin-bottom: 18px; gap: 14px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand img { width: 56px; height: 56px; object-fit: contain; }
    .brand h1 { margin: 0; font-size: 22px; color: #14532d; }
    .brand p { margin: 3px 0 0; font-size: 12px; color: #57534e; font-weight: 600; }
    .meta { text-align: right; font-size: 12px; line-height: 1.55; }
    .status { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; background: ${data.paidStatus.startsWith("PAID") ? "#dcfce7" : "#fef3c7"}; color: ${data.paidStatus.startsWith("PAID") ? "#166534" : "#92400e"}; border: 1px solid ${data.paidStatus.startsWith("PAID") ? "#86efac" : "#fcd34d"}; }
    .vendor-box { background: #faf8f5; border: 1.5px solid #d6cbb5; border-radius: 12px; padding: 12px 14px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: center; font-size: 13px; }
    table { width: 100%; border-collapse: collapse; font-size: 12.5px; }
    th, td { border: 1px solid #d6cbb5; padding: 8px 10px; }
    thead tr { background: #f0fdf4; color: #14532d; }
    .summary { margin-top: 18px; margin-left: auto; width: 320px; border: 1.5px solid #14532d; border-radius: 12px; overflow: hidden; font-size: 13px; }
    .summary-row { display: flex; justify-content: space-between; padding: 8px 12px; border-bottom: 1px solid #e7e0d2; }
    .summary-row.total { background: #14532d; color: #fff; font-size: 15px; font-weight: 800; border-bottom: none; padding: 11px 12px; }
    .signatures { display: grid; grid-template-columns: 1fr 1fr; gap: 36px; margin-top: 42px; font-size: 12px; color: #57534e; }
    .sig-line { border-top: 1px solid #78716c; padding-top: 6px; text-align: center; }
    .footer { margin-top: 24px; text-align: center; font-size: 11px; color: #78716c; border-top: 1px dashed #d6cbb5; padding-top: 10px; }
    @media print { .toolbar { display: none !important; } .page { padding: 0; max-width: 100%; } }
  </style>
</head>
<body>
  <div class="page">
    <div class="toolbar">
      <button class="btn" onclick="window.print()">Print / Save as PDF</button>
      <button class="btn btn-outline" onclick="window.close()">Close</button>
    </div>

    <div class="header">
      <div class="brand">
        <img src="${logoUrl}" alt="Musafir Cafe Logo" />
        <div>
          <h1>Musafir Cafe · Hamburg</h1>
          <p>Vendor Payment &amp; Settlement Invoice</p>
        </div>
      </div>
      <div class="meta">
        <div><b>Invoice #:</b> ${escapeHtml(data.invoiceNumber)}</div>
        <div><b>Issued:</b> ${escapeHtml(data.issuedAt)}</div>
        <div><b>Period:</b> ${escapeHtml(data.periodLabel)}</div>
        <div style="margin-top:4px;"><span class="status">${escapeHtml(data.paidStatus)}</span></div>
      </div>
    </div>

    <div class="vendor-box">
      <div>
        <div style="font-size:11px;color:#57534e;font-weight:700;text-transform:uppercase;">Payable To (Vendor)</div>
        <div style="font-size:18px;font-weight:800;color:#14532d;margin-top:2px;">${escapeHtml(data.vendor)}</div>
      </div>
      <div style="text-align:right;font-size:12px;color:#57534e;">
        Actual Received (Paid Orders):<br/>
        <b style="font-size:15px;color:#166534;">${eur(data.receivedCents)}</b>
      </div>
    </div>

    <h3 style="margin:0 0 8px;font-size:14px;color:#14532d;">Actual Sales Breakdown</h3>
    <table>
      <thead>
        <tr>
          <th style="width:42px;text-align:center;">#</th>
          <th style="text-align:left;">Product</th>
          <th style="width:110px;text-align:right;">Total Qty</th>
          <th style="width:120px;text-align:right;">Actual Sales</th>
        </tr>
      </thead>
      <tbody>
        ${salesRowsHtml}
      </tbody>
    </table>

    ${wastageSectionHtml}

    <div class="summary">
      <div class="summary-row"><span>Gross Actual Sales</span><b>${eur(data.grossCents)}</b></div>
      <div class="summary-row"><span>Less: Discount Share</span><b style="color:#b45309;">−${eur(data.discountCents)}</b></div>
      <div class="summary-row"><span>Net Sales</span><b>${eur(data.netCents)}</b></div>
      <div class="summary-row"><span>Less: Platform Commission (${data.commPct}%)</span><b style="color:#1d4ed8;">−${eur(data.commissionCents)}</b></div>
      ${data.adjustmentCents !== 0 ? `<div class="summary-row"><span>Manual Adjustment</span><b>${data.adjustmentCents > 0 ? "+" : ""}${eur(data.adjustmentCents)}</b></div>` : ""}
      <div class="summary-row total"><span>Payable to Vendor</span><span>${eur(data.payableCents)}</span></div>
    </div>

    <div class="signatures">
      <div class="sig-line">Musafir Cafe Admin Signature</div>
      <div class="sig-line">Vendor Signature (${escapeHtml(data.vendor)})</div>
    </div>

    <div class="footer">
      Musafir Cafe Hamburg · Community Halal Food Kiosk · Confidential Internal Vendor Settlement
    </div>
  </div>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}
