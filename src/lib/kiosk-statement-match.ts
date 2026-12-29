export type StatementSource = "PAYPAL" | "BANK";

export interface ParsedStatementTx {
  id: string;
  source: StatementSource;
  date: string;
  sender: string;
  note: string;
  txRef: string;
  amountCents: number;
}

export interface MatchableOrder {
  id: string;
  orderNumber: string;
  paymentMethod: string;
  paymentStatus: string;
  paymentRef?: string;
  totalCents: number;
  createdAt: string;
}

export interface StatementMatchRow {
  tx: ParsedStatementTx;
  status: "MATCHED_REF" | "MATCHED_AMOUNT" | "AMOUNT_MISMATCH" | "UNMATCHED_TX";
  order?: MatchableOrder;
  diffCents?: number;
}

/**
 * Quote-aware CSV line parser supporting comma or semicolon delimiters.
 */
function parseCsvRows(raw: string): string[][] {
  const clean = raw.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const firstLine = clean.split("\n").find(l => l.trim().length > 0) ?? "";
  const semiCount = (firstLine.match(/;/g) || []).length;
  const commaCount = (firstLine.match(/,/g) || []).length;
  const delimiter = semiCount > commaCount ? ";" : ",";

  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (ch === '"') {
      if (inQuotes && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else {
        inQuotes = !inQuotes;
      }
    } else if (ch === delimiter && !inQuotes) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" && !inQuotes) {
      row.push(cell.trim());
      if (row.some(c => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some(c => c.length > 0)) rows.push(row);
  return rows;
}

/**
 * Parses English ("1,234.56") and German ("1.234,56" / "12,50") currency strings into integer cents.
 */
function parseAmountToCents(raw: string): number | null {
  let s = raw.replace(/[\s€$£A-Za-z]/g, "").trim();
  if (!s) return null;
  const lastComma = s.lastIndexOf(",");
  const lastDot = s.lastIndexOf(".");
  if (lastComma > lastDot) {
    // German/EU format: 1.234,56
    s = s.replace(/\./g, "").replace(",", ".");
  } else if (lastDot > lastComma && lastComma !== -1) {
    // US/UK format: 1,234.56
    s = s.replace(/,/g, "");
  }
  const num = Number(s);
  if (!Number.isFinite(num)) return null;
  return Math.round(num * 100);
}

function findCol(headers: string[], candidates: string[]): number {
  const norm = headers.map(h => h.toLowerCase().trim());
  for (const c of candidates) {
    const exact = norm.indexOf(c.toLowerCase());
    if (exact >= 0) return exact;
  }
  for (const c of candidates) {
    const partial = norm.findIndex(h => h.includes(c.toLowerCase()));
    if (partial >= 0) return partial;
  }
  return -1;
}

export function parseStatementCsv(csvText: string, source: StatementSource): ParsedStatementTx[] {
  const rows = parseCsvRows(csvText);
  if (rows.length < 2) return [];

  // Find header row (handles bank statements with a few metadata lines at top)
  let headerIdx = 0;
  for (let i = 0; i < Math.min(rows.length, 6); i++) {
    const line = rows[i].join(" ").toLowerCase();
    if (
      (line.includes("date") || line.includes("datum") || line.includes("buchungstag")) &&
      (line.includes("amount") || line.includes("betrag") || line.includes("gross") || line.includes("brutto"))
    ) {
      headerIdx = i;
      break;
    }
  }

  const headers = rows[headerIdx];
  const dateIdx = findCol(headers, ["completed date", "started date", "date", "buchungstag", "datum", "valutadatum"]);
  const amountIdx = findCol(headers, ["gross", "brutto", "amount", "betrag", "net", "netto"]);
  const currIdx = findCol(headers, ["currency", "währung"]);
  const nameIdx = findCol(headers, ["name", "counterparty", "payee", "empfänger", "zahlungspflichtiger", "sender"]);
  const refIdx = findCol(headers, ["transaction id", "transaktionscode", "reference", "referenz", "id"]);
  const noteIdx = findCol(headers, ["note", "mitteilung", "verwendungszweck", "description", "beschreibung", "item title", "artikelbezeichnung"]);

  if (amountIdx < 0) return [];

  const txs: ParsedStatementTx[] = [];
  for (let i = headerIdx + 1; i < rows.length; i++) {
    const r = rows[i];
    const curr = currIdx >= 0 ? (r[currIdx] || "").toUpperCase() : "EUR";
    if (curr && curr !== "EUR") continue;

    const amountCents = parseAmountToCents(r[amountIdx] || "");
    if (amountCents === null || amountCents <= 0) continue; // Incoming positive payments only

    const noteParts = [
      noteIdx >= 0 ? r[noteIdx] || "" : "",
      nameIdx >= 0 && source === "BANK" ? r[nameIdx] || "" : "",
    ].filter(Boolean);

    txs.push({
      id: `${source.toLowerCase()}-${i}-${Date.now()}`,
      source,
      date: dateIdx >= 0 ? r[dateIdx] || "" : "",
      sender: nameIdx >= 0 ? r[nameIdx] || "" : "",
      note: noteParts.join(" · "),
      txRef: refIdx >= 0 ? r[refIdx] || "" : "",
      amountCents,
    });
  }
  return txs;
}

export function matchStatementToOrders(
  txs: ParsedStatementTx[],
  orders: MatchableOrder[],
): StatementMatchRow[] {
  const usedOrderIds = new Set<string>();
  const results: StatementMatchRow[] = new Array(txs.length);

  // Pass 1: Match by Order Number (MK-YYYYMMDD-####) or customer-entered paymentRef
  txs.forEach((tx, idx) => {
    const haystack = `${tx.note} ${tx.txRef} ${tx.sender}`.toUpperCase();
    const refMatch = orders.find(o => {
      if (usedOrderIds.has(o.id)) return false;
      const ordNum = o.orderNumber.toUpperCase();
      if (ordNum && haystack.includes(ordNum)) return true;
      const pRef = (o.paymentRef || "").trim().toUpperCase();
      return pRef.length >= 4 && haystack.includes(pRef);
    });
    if (refMatch) {
      usedOrderIds.add(refMatch.id);
      const diff = tx.amountCents - refMatch.totalCents;
      results[idx] = {
        tx,
        order: refMatch,
        status: diff === 0 ? "MATCHED_REF" : "AMOUNT_MISMATCH",
        diffCents: diff,
      };
    }
  });

  // Pass 2: Match remaining incoming payments by exact EUR amount (preferring unverified & matching method)
  txs.forEach((tx, idx) => {
    if (results[idx]) return;
    const preferredMethod = tx.source === "PAYPAL" ? "PAYPAL_FF" : "REVOLUT";
    const candidates = orders.filter(
      o => !usedOrderIds.has(o.id) && o.totalCents === tx.amountCents,
    );
    candidates.sort((a, b) => {
      const aUnver = a.paymentStatus === "AWAITING_VERIFICATION" ? 0 : 1;
      const bUnver = b.paymentStatus === "AWAITING_VERIFICATION" ? 0 : 1;
      if (aUnver !== bUnver) return aUnver - bUnver;
      const aMeth = a.paymentMethod === preferredMethod ? 0 : 1;
      const bMeth = b.paymentMethod === preferredMethod ? 0 : 1;
      return aMeth - bMeth;
    });
    const exactAmt = candidates[0];
    if (exactAmt) {
      usedOrderIds.add(exactAmt.id);
      results[idx] = {
        tx,
        order: exactAmt,
        status: "MATCHED_AMOUNT",
        diffCents: 0,
      };
    } else {
      results[idx] = { tx, status: "UNMATCHED_TX" };
    }
  });

  return results;
}
