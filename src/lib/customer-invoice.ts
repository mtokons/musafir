import type { CommunityOrder } from "../types";
import { unitPriceCents } from "./pricing";

export interface CustomerInvoiceData {
  customerName: string;
  customerPhone: string;
  orders: CommunityOrder[];
  totalCents: number;
  paidCents: number;
  pendingCents: number;
  cancelledCents: number;
  invoiceNumber: string;
  issuedAt: string;
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function eur(cents: number): string {
  return `€${(cents / 100).toFixed(2)}`;
}

export function printCustomerFinanceInvoice(data: CustomerInvoiceData): void {
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const logoUrl = `${origin}/images/musafir-traveler-logo.png`;

  const win = window.open("", "_blank", "width=900,height=1050");
  if (!win) {
    alert("Please allow pop-ups to print or save the Customer Invoice PDF.");
    return;
  }

  const statusText =
    data.pendingCents === 0 && data.paidCents > 0
      ? "PAID"
      : data.paidCents > 0 && data.pendingCents > 0
        ? "PARTIAL PAID"
        : "DUE / PENDING";
  const statusBg = statusText === "PAID" ? "#dcfce7" : statusText === "PARTIAL PAID" ? "#fef3c7" : "#fee2e2";
  const statusFg = statusText === "PAID" ? "#166534" : statusText === "PARTIAL PAID" ? "#92400e" : "#991b1b";

  const orderBlocksHtml = data.orders
    .map(order => {
      const itemsHtml = order.items
        .map(item => {
          const itemTitle = item.dish?.title?.bn || item.dish?.title?.de || "Item";
          const unitCents = item.isComplimentary ? 0 : unitPriceCents(item);
          const lineCents = item.isComplimentary ? 0 : unitCents * (item.quantity || 1);
          const dateStr = item.deliveryDate ? ` (${escapeHtml(item.deliveryDate)})` : "";
          const compTag = item.isComplimentary ? ` <small style="color:#166534;">[Included]</small>` : "";
          return `
            <tr>
              <td>${escapeHtml(itemTitle)}${dateStr}${compTag}</td>
              <td style="text-align:center;">${item.quantity || 1}</td>
              <td style="text-align:right;">${item.isComplimentary ? "Included" : eur(unitCents)}</td>
              <td style="text-align:right;font-weight:700;">${eur(lineCents)}</td>
            </tr>`;
        })
        .join("");
      const payBadgeColor =
        order.payment === "Completed"
          ? "#166534"
          : order.payment === "Cancelled"
            ? "#991b1b"
            : "#b45309";
      return `
        <div class="order-card">
          <div class="order-head">
            <span><b>${escapeHtml(order.code)}</b> · ${escapeHtml(order.date || "")} · ${escapeHtml(order.fulfilment)}</span>
            <span style="font-weight:800;color:${payBadgeColor};">${escapeHtml(order.payment)} · €${Number(order.total || 0).toFixed(2)}</span>
          </div>
          <table>
            <thead>
              <tr>
                <th style="text-align:left;">Item (Delivery Date)</th>
                <th style="width:62px;text-align:center;">Qty</th>
                <th style="width:90px;text-align:right;">Unit Price</th>
                <th style="width:95px;text-align:right;">Total</th>
              </tr>
            </thead>
            <tbody>${itemsHtml}</tbody>
          </table>
        </div>`;
    })
    .join("");

  const html = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Customer Statement — ${escapeHtml(data.customerName)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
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
    .page { max-width: 750px; margin: 0 auto; padding: 14px 16px; background: #fff; }
    .toolbar { display: flex; justify-content: flex-end; gap: 8px; margin-bottom: 12px; }
    .btn { background: #14532d; color: #fff; border: none; border-radius: 8px; padding: 8px 16px; font-size: 13px; font-weight: 700; cursor: pointer; }
    .btn-outline { background: #fff; color: #14532d; border: 1.5px solid #14532d; }
    .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #14532d; padding-bottom: 12px; margin-bottom: 16px; gap: 14px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand img { width: 56px; height: 56px; object-fit: contain; }
    .brand h1 { margin: 0; font-size: 22px; color: #14532d; }
    .brand p { margin: 3px 0 0; font-size: 12px; color: #57534e; font-weight: 600; }
    .meta { text-align: right; font-size: 12px; line-height: 1.55; }
    .status { display: inline-block; padding: 2px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; background: ${statusBg}; color: ${statusFg}; }
    .cust-box { background: #faf8f5; border: 1.5px solid #d6cbb5; border-radius: 12px; padding: 12px 14px; margin-bottom: 16px; display: flex; justify-content: space-between; align-items: center; font-size: 13px; }
    .order-card { border: 1px solid #d6cbb5; border-radius: 10px; margin-bottom: 12px; overflow: hidden; break-inside: avoid; page-break-inside: avoid; }
    .order-head { display: flex; justify-content: space-between; align-items: center; background: #f0fdf4; padding: 7px 10px; font-size: 12px; border-bottom: 1px solid #bbf7d0; }
    table { width: 100%; border-collapse: collapse; font-size: 12px; }
    th, td { border-bottom: 1px solid #e7e0d2; padding: 6px 8px; }
    th { background: #faf8f5; color: #44403c; font-weight: 700; }
    .summary { margin-top: 16px; margin-left: auto; width: 320px; border: 1.5px solid #14532d; border-radius: 12px; overflow: hidden; font-size: 13px; break-inside: avoid; }
    .summary-row { display: flex; justify-content: space-between; padding: 8px 12px; border-bottom: 1px solid #e7e0d2; }
    .summary-row.total { background: #14532d; color: #fff; font-size: 15px; font-weight: 800; border-bottom: none; padding: 11px 12px; }
    .footer { margin-top: 22px; text-align: center; font-size: 11px; color: #78716c; border-top: 1px dashed #d6cbb5; padding-top: 10px; }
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
          <p>Customer Financial Statement &amp; Consolidated Invoice</p>
        </div>
      </div>
      <div class="meta">
        <div><b>Statement #:</b> ${escapeHtml(data.invoiceNumber)}</div>
        <div><b>Issued:</b> ${escapeHtml(data.issuedAt)}</div>
        <div><b>Orders:</b> ${data.orders.length}</div>
        <div style="margin-top:4px;"><span class="status">${statusText}</span></div>
      </div>
    </div>

    <div class="cust-box">
      <div>
        <div style="font-size:11px;color:#57534e;font-weight:700;text-transform:uppercase;">Bill To (Customer)</div>
        <div style="font-size:18px;font-weight:800;color:#14532d;margin-top:2px;">${escapeHtml(data.customerName)}</div>
        ${data.customerPhone ? `<div style="font-size:12px;color:#44403c;">${escapeHtml(data.customerPhone)}</div>` : ""}
      </div>
      <div style="text-align:right;font-size:12px;color:#57534e;">
        Total Due / Pending:<br/>
        <b style="font-size:18px;color:${data.pendingCents > 0 ? "#b91c1c" : "#166534"};">${eur(data.pendingCents)}</b>
      </div>
    </div>

    ${orderBlocksHtml}

    <div class="summary">
      <div class="summary-row"><span>Total Order Value</span><b>${eur(data.totalCents)}</b></div>
      <div class="summary-row"><span>Paid / Completed</span><b style="color:#166534;">${eur(data.paidCents)}</b></div>
      ${data.cancelledCents > 0 ? `<div class="summary-row"><span>Cancelled</span><b style="color:#991b1b;">${eur(data.cancelledCents)}</b></div>` : ""}
      <div class="summary-row total"><span>Balance Due</span><span>${eur(data.pendingCents)}</span></div>
    </div>

    <div class="footer">
      Musafir Cafe Hamburg · Community Halal Food Service
    </div>
  </div>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}
