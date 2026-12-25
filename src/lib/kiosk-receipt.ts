import { formatEuroFromCents } from "./kiosk-pricing";

export interface KioskReceiptData {
  orderNumber: string;
  eventName: string;
  createdAt: string;
  paymentMethod: string;
  paymentStatus: string;
  cashierName: string;
  memberCode?: string;
  memberName?: string;
  outstandingAfterCents?: number;
  items: { name: string; qtyLabel: string; lineTotalCents: number }[];
  subtotalCents: number;
  discountCents: number;
  taxCents: number;
  totalCents: number;
  notes?: string;
}

/** Opens an isolated pure-white digital receipt window ready for Print / Save PDF. */
export function printKioskReceipt(receipt: KioskReceiptData) {
  const win = window.open("", "_blank", "width=460,height=700");
  if (!win) {
    window.print();
    return;
  }

  const rowsHtml = receipt.items
    .map(
      i => `
      <tr>
        <td style="padding:5px 0;border-bottom:1px solid #e7e5e4;">
          <div style="font-weight:600;">${i.name}</div>
          <div style="font-size:11px;color:#57534e;">${i.qtyLabel}</div>
        </td>
        <td style="padding:5px 0;border-bottom:1px solid #e7e5e4;text-align:right;font-weight:600;">
          ${formatEuroFromCents(i.lineTotalCents)}
        </td>
      </tr>`,
    )
    .join("");

  win.document.open();
  win.document.write(`<!doctype html>
<html><head><meta charset="utf-8"><title>${receipt.orderNumber}</title>
<style>
  @page { size: auto; margin: 8mm; }
  body { font-family: system-ui, -apple-system, "Noto Sans Bengali", sans-serif; color: #1c1917; background: #fff; margin: 0; padding: 12px; }
  .box { max-width: 340px; margin: 0 auto; }
  h1 { margin: 0; font-size: 18px; color: #14532d; letter-spacing: 0.02em; }
  .sub { font-size: 11px; color: #57534e; margin-top: 2px; }
  .divider { border-top: 2px solid #14532d; margin: 10px 0; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  .totals { margin-top: 10px; font-size: 12px; }
  .totals div { display: flex; justify-content: space-between; margin: 3px 0; }
  .grand { border-top: 2px solid #1c1917; padding-top: 6px; margin-top: 6px; font-size: 15px; font-weight: 700; color: #14532d; }
  .meta { font-size: 11px; color: #44403c; margin: 6px 0; }
  .foot { margin-top: 14px; font-size: 10px; color: #78716c; text-align: center; }
</style></head>
<body><div class="box">
  <h1>MUSAFIR KIOSK</h1>
  <div class="sub">Musafir Cafe Hamburg · ${receipt.eventName}</div>
  <div class="divider"></div>
  <div class="meta">
    <div><b>Order:</b> ${receipt.orderNumber}</div>
    <div><b>Date:</b> ${new Date(receipt.createdAt).toLocaleString()}</div>
    <div><b>Cashier:</b> ${receipt.cashierName}</div>
    <div><b>Payment:</b> ${receipt.paymentMethod} (${receipt.paymentStatus})</div>
    ${receipt.memberCode ? `<div><b>Member:</b> ${receipt.memberCode} — ${receipt.memberName ?? ""}</div>` : ""}
  </div>
  <table>${rowsHtml}</table>
  <div class="totals">
    <div><span>Subtotal</span><span>${formatEuroFromCents(receipt.subtotalCents)}</span></div>
    ${receipt.discountCents > 0 ? `<div style="color:#166534;"><span>Discount</span><span>-${formatEuroFromCents(receipt.discountCents)}</span></div>` : ""}
    ${receipt.taxCents > 0 ? `<div><span>Tax (incl.)</span><span>${formatEuroFromCents(receipt.taxCents)}</span></div>` : ""}
    <div class="grand"><span>TOTAL</span><span>${formatEuroFromCents(receipt.totalCents)}</span></div>
    ${receipt.outstandingAfterCents !== undefined ? `<div style="margin-top:6px;color:#92400e;"><span>Outstanding Balance</span><b>${formatEuroFromCents(receipt.outstandingAfterCents)}</b></div>` : ""}
  </div>
  ${receipt.notes ? `<div class="meta" style="margin-top:10px;background:#faf8f5;padding:6px;border-radius:4px;"><b>Note:</b> ${receipt.notes}</div>` : ""}
  <div class="foot">Thank you for supporting Musafir Community.<br/>Pilot digital receipt — not a TSE fiscalized invoice.</div>
</div><script>window.onload=()=>setTimeout(()=>window.print(),200);</script></body></html>`);
  win.document.close();
}
