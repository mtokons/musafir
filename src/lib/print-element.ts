/**
 * Prints any HTML element in a clean, isolated white A4 window so parent
 * dark-mode/admin/modal stylesheets can never duplicate pages or break margins.
 */
export function printElementClean(el: HTMLElement | null, title = "Musafir Cafe Print") {
  if (!el) return;
  const win = window.open("", "_blank", "width=960,height=720");
  if (!win) {
    // Fallback if popup blocker prevents opening a new tab
    window.print();
    return;
  }

  const html = `<!doctype html>
<html lang="bn">
<head>
  <meta charset="utf-8" />
  <title>${title}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    html, body {
      margin: 0;
      padding: 0;
      background: #ffffff !important;
      color: #1c1917 !important;
      font-family: system-ui, -apple-system, "Noto Sans Bengali", "Hind Siliguri", sans-serif;
    }
    .doc-sheet { width: 100%; background: #ffffff !important; padding: 0 !important; margin: 0 !important; border: none !important; }
    .doc-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; border-bottom: 2px solid #14532d; padding-bottom: 10px; margin-bottom: 12px; }
    .doc-header h2 { margin: 0; font-size: 16px; color: #14532d; }
    .doc-header p { margin: 2px 0 0; font-size: 11px; color: #57534e; }
    .doc-meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 10px 0; padding: 10px; background: #faf8f5; border-radius: 8px; font-size: 11px; }
    .doc-meta-grid p { margin: 2px 0; }
    .doc-table { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 8px; }
    .doc-table th, .doc-table td { padding: 6px 6px; border-bottom: 1px solid #e7e5e4; text-align: left; vertical-align: top; }
    .doc-table th { background: #faf8f5; font-size: 10px; color: #57534e; }
    .doc-table thead { display: table-header-group; }
    .doc-table tr, .doc-totals, .doc-note, .doc-bundle-summary { break-inside: avoid; page-break-inside: avoid; }
    .doc-note { margin-top: 10px; padding: 8px 10px; border-left: 3px solid #b48a3e; background: #fefce8; font-size: 11px; }
    .doc-totals { margin-top: 12px; margin-left: auto; max-width: 300px; font-size: 11px; display: grid; gap: 4px; }
    .doc-totals > div { display: flex; justify-content: space-between; }
    .doc-totals .doc-grand { border-top: 2px solid #1c1917; padding-top: 6px; margin-top: 4px; font-size: 13px; }
    .no-print { display: none !important; }
    img { max-width: 100%; }
  </style>
</head>
<body>
  ${el.outerHTML}
  <script>
    window.addEventListener('load', () => {
      setTimeout(() => { window.print(); }, 250);
    });
  </script>
</body>
</html>`;

  win.document.open();
  win.document.write(html);
  win.document.close();
}
