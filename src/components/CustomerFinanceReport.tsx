"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import { ChevronDown, ChevronRight, Download, FileText, Printer, Search } from "lucide-react";
import { useApp } from "../context";
import type { CommunityOrder } from "../types";
import { downloadKioskCsv } from "../lib/kiosk-csv";
import { printCustomerFinanceInvoice } from "../lib/customer-invoice";

const euro = (cents: number) => `€${(cents / 100).toFixed(2)}`;

interface CustomerFinRow {
  key: string;
  name: string;
  phone: string;
  orders: CommunityOrder[];
  totalCents: number;
  paidCents: number;
  pendingCents: number;
  cancelledCents: number;
}

interface VendorPayRecord {
  paidCents: number;
  note: string;
}

const VENDOR_PAY_LS_KEY = "musafir-customer-vendor-payments";

export function CustomerFinanceReport({ onOpenDoc }: { onOpenDoc: (order: CommunityOrder) => void }) {
  const { orders, locale } = useApp();
  const bn = locale === "bn";
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "DUE" | "PAID">("ALL");
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [vendorPays, setVendorPays] = useState<Record<string, VendorPayRecord>>({});

  useEffect(() => {
    try {
      const raw = localStorage.getItem(VENDOR_PAY_LS_KEY);
      if (raw) setVendorPays(JSON.parse(raw) as Record<string, VendorPayRecord>);
    } catch {
      // ignore storage errors
    }
  }, []);

  const updateVendorPay = (key: string, patch: Partial<VendorPayRecord>) => {
    setVendorPays(prev => {
      const cur = prev[key] ?? { paidCents: 0, note: "" };
      const next = { ...prev, [key]: { ...cur, ...patch } };
      try {
        localStorage.setItem(VENDOR_PAY_LS_KEY, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  const rows = useMemo<CustomerFinRow[]>(() => {
    const map = new Map<string, CustomerFinRow>();
    orders.forEach(o => {
      const name = (o.buyerName || "Unknown Customer").trim();
      const phone = (o.buyerPhone || "").trim();
      const key = `${name.toLowerCase()}|${phone.replace(/\s+/g, "")}`;
      const existing = map.get(key) ?? {
        key,
        name,
        phone,
        orders: [],
        totalCents: 0,
        paidCents: 0,
        pendingCents: 0,
        cancelledCents: 0,
      };
      existing.orders.push(o);
      const amt = Math.round((Number(o.total) || 0) * 100);
      if (o.payment === "Cancelled") {
        existing.cancelledCents += amt;
      } else {
        existing.totalCents += amt;
        if (o.payment === "Completed") existing.paidCents += amt;
        else existing.pendingCents += amt;
      }
      map.set(key, existing);
    });
    return Array.from(map.values()).sort((a, b) => b.pendingCents - a.pendingCents || b.totalCents - a.totalCents);
  }, [orders]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rows.filter(r => {
      if (statusFilter === "DUE" && r.pendingCents <= 0) return false;
      if (statusFilter === "PAID" && r.pendingCents > 0) return false;
      if (!q) return true;
      return r.name.toLowerCase().includes(q) || r.phone.toLowerCase().includes(q);
    });
  }, [rows, search, statusFilter]);

  const grandTotalCents = filtered.reduce((s, r) => s + r.totalCents, 0);
  const grandPaidCents = filtered.reduce((s, r) => s + r.paidCents, 0);
  const grandPendingCents = filtered.reduce((s, r) => s + r.pendingCents, 0);
  const grandCancelledCents = filtered.reduce((s, r) => s + r.cancelledCents, 0);
  const grandPaidToVendorCents = filtered.reduce((s, r) => s + (vendorPays[r.key]?.paidCents ?? 0), 0);

  const exportCsv = () => {
    downloadKioskCsv(
      "musafir-customer-finance-report.csv",
      ["Customer", "Phone", "Orders", "Total EUR", "Paid EUR", "Pending Due EUR", "Cancelled EUR", "Paid to Vendor EUR", "Vendor Payment Note"],
      filtered.map(r => {
        const vp = vendorPays[r.key] ?? { paidCents: 0, note: "" };
        return [
          r.name,
          r.phone,
          String(r.orders.length),
          (r.totalCents / 100).toFixed(2),
          (r.paidCents / 100).toFixed(2),
          (r.pendingCents / 100).toFixed(2),
          (r.cancelledCents / 100).toFixed(2),
          (vp.paidCents / 100).toFixed(2),
          vp.note,
        ];
      }),
    );
  };

  const openStatement = (r: CustomerFinRow) => {
    const dateTag = new Date().toISOString().slice(0, 10).replace(/-/g, "");
    const nameTag = r.name.replace(/[^A-Za-z0-9]/g, "").slice(0, 6).toUpperCase() || "CUST";
    printCustomerFinanceInvoice({
      customerName: r.name,
      customerPhone: r.phone,
      orders: r.orders,
      totalCents: r.totalCents,
      paidCents: r.paidCents,
      pendingCents: r.pendingCents,
      cancelledCents: r.cancelledCents,
      invoiceNumber: `CINV-${dateTag}-${nameTag}`,
      issuedAt: new Date().toLocaleDateString(),
    });
  };

  return (
    <section className="data-card" style={{ display: "grid", gap: 12 }}>
      <div className="board-head" style={{ flexWrap: "wrap", gap: 8 }}>
        <div>
          <h2 style={{ margin: 0 }}>{bn ? "গ্রাহকভিত্তিক আর্থিক রিপোর্ট ও ইনভয়েস" : "Customer-Wise Financial Report & Invoices"}</h2>
          <small style={{ color: "#57534e" }}>
            {filtered.length} {bn ? "জন গ্রাহক" : "customer(s)"} · {bn ? "মোট বাকি:" : "Total Due:"}{" "}
            <b style={{ color: "#b91c1c" }}>{euro(grandPendingCents)}</b>
          </small>
        </div>
        <button type="button" className="button button-dark" style={{ fontSize: "0.78rem", padding: "6px 12px" }} onClick={exportCsv}>
          <Download size={14} /> {bn ? "গ্রাহক CSV" : "Export CSV"}
        </button>
      </div>

      {/* Filters */}
      <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
        <div style={{ display: "flex", alignItems: "center", gap: 6, background: "#faf8f5", border: "1px solid #d6cbb5", borderRadius: 999, padding: "5px 12px", flex: "1 1 200px", maxWidth: 300 }}>
          <Search size={14} color="#78716c" />
          <input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder={bn ? "গ্রাহকের নাম বা ফোন…" : "Search customer or phone..."}
            style={{ border: "none", outline: "none", width: "100%", fontSize: "0.82rem", background: "transparent" }}
          />
        </div>
        {(["ALL", "DUE", "PAID"] as const).map(st => (
          <button
            key={st}
            type="button"
            onClick={() => setStatusFilter(st)}
            className={`button ${statusFilter === st ? "button-dark" : "admin-secondary"}`}
            style={{ padding: "5px 12px", fontSize: "0.75rem" }}
          >
            {st === "ALL" ? (bn ? "সব" : "All") : st === "DUE" ? (bn ? "বাকি আছে" : "Has Due") : (bn ? "পরিশোধিত" : "Fully Paid")}
          </button>
        ))}
      </div>

      {/* KPI Summary */}
      <div style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}>
        <div style={{ background: "#faf8f5", border: "1px solid #e7e0d2", borderRadius: 10, padding: "8px 10px" }}>
          <small style={{ color: "#57534e" }}>{bn ? "মোট অর্ডার মূল্য" : "Total Order Value"}</small>
          <b style={{ display: "block", fontSize: "1.1rem", color: "#1c1917" }}>{euro(grandTotalCents)}</b>
        </div>
        <div style={{ background: "#f0fdf4", border: "1px solid #bbf7d0", borderRadius: 10, padding: "8px 10px" }}>
          <small style={{ color: "#166534" }}>{bn ? "পরিশোধিত" : "Paid / Completed"}</small>
          <b style={{ display: "block", fontSize: "1.1rem", color: "#14532d" }}>{euro(grandPaidCents)}</b>
        </div>
        <div style={{ background: "#fef2f2", border: "1px solid #fecaca", borderRadius: 10, padding: "8px 10px" }}>
          <small style={{ color: "#991b1b" }}>{bn ? "মোট বকেয়া" : "Pending / Due"}</small>
          <b style={{ display: "block", fontSize: "1.1rem", color: "#b91c1c" }}>{euro(grandPendingCents)}</b>
        </div>
        <div style={{ background: "#faf5ff", border: "1px solid #d8b4fe", borderRadius: 10, padding: "8px 10px" }}>
          <small style={{ color: "#6b21a8" }}>{bn ? "ভেন্ডরকে পরিশোধিত" : "Paid to Vendor"}</small>
          <b style={{ display: "block", fontSize: "1.1rem", color: "#7e22ce" }}>{euro(grandPaidToVendorCents)}</b>
        </div>
        <div style={{ background: "#f8fafc", border: "1px solid #cbd5e1", borderRadius: 10, padding: "8px 10px" }}>
          <small style={{ color: "#475569" }}>{bn ? "বাতিল" : "Cancelled"}</small>
          <b style={{ display: "block", fontSize: "1.1rem", color: "#64748b" }}>{euro(grandCancelledCents)}</b>
        </div>
      </div>

      {filtered.length === 0 ? (
        <p className="data-empty">{bn ? "কোনো গ্রাহক পাওয়া যায়নি।" : "No matching customers found."}</p>
      ) : (
        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
            <thead>
              <tr style={{ borderBottom: "1.5px solid #14532d", textAlign: "left", color: "#14532d", background: "#f0fdf4" }}>
                <th style={{ padding: "7px 6px" }}>{bn ? "গ্রাহক" : "Customer"}</th>
                <th style={{ padding: "7px 6px", textAlign: "right" }}>{bn ? "অর্ডার" : "Orders"}</th>
                <th style={{ padding: "7px 6px", textAlign: "right" }}>{bn ? "মোট" : "Total"}</th>
                <th style={{ padding: "7px 6px", textAlign: "right" }}>{bn ? "পরিশোধিত" : "Paid"}</th>
                <th style={{ padding: "7px 6px", textAlign: "right" }}>{bn ? "বকেয়া" : "Due"}</th>
                <th style={{ padding: "7px 6px", minWidth: 165 }}>{bn ? "ভেন্ডরকে পরিশোধ ও নোট" : "Paid to Vendor & Note"}</th>
                <th style={{ padding: "7px 6px", textAlign: "center" }}>{bn ? "ইনভয়েস" : "Invoice"}</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(r => {
                const isOpen = expandedKey === r.key;
                const vp = vendorPays[r.key] ?? { paidCents: 0, note: "" };
                const vpStatus =
                  vp.paidCents >= r.totalCents && r.totalCents > 0
                    ? { label: bn ? "পরিশোধিত" : "Paid", bg: "#dcfce7", fg: "#166534" }
                    : vp.paidCents > 0
                      ? { label: bn ? "আংশিক" : "Partial", bg: "#fef3c7", fg: "#92400e" }
                      : { label: bn ? "বাকি" : "Unpaid", bg: "#f1f5f9", fg: "#64748b" };
                return (
                  <Fragment key={r.key}>
                    <tr style={{ borderBottom: "1px solid #e7e0d2" }}>
                      <td style={{ padding: "7px 6px" }}>
                        <button
                          type="button"
                          onClick={() => setExpandedKey(isOpen ? null : r.key)}
                          style={{ border: "none", background: "transparent", padding: 0, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 4, fontWeight: 700, color: "#1c1917", textAlign: "left" }}
                        >
                          {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                          <span>
                            {r.name}
                            {r.phone && <small style={{ display: "block", color: "#78716c", fontWeight: 400 }}>{r.phone}</small>}
                          </span>
                        </button>
                      </td>
                      <td style={{ padding: "7px 6px", textAlign: "right" }}>{r.orders.length}</td>
                      <td style={{ padding: "7px 6px", textAlign: "right", fontWeight: 700 }}>{euro(r.totalCents)}</td>
                      <td style={{ padding: "7px 6px", textAlign: "right", color: "#166534", fontWeight: 700 }}>{euro(r.paidCents)}</td>
                      <td style={{ padding: "7px 6px", textAlign: "right", color: r.pendingCents > 0 ? "#b91c1c" : "#166534", fontWeight: 800 }}>
                        {euro(r.pendingCents)}
                      </td>
                      <td style={{ padding: "6px 6px" }}>
                        <div style={{ display: "grid", gap: 4 }}>
                          <div style={{ display: "flex", alignItems: "center", gap: 5 }}>
                            <input
                              key={`${r.key}-vp-${vp.paidCents}`}
                              type="number"
                              min={0}
                              step={0.5}
                              defaultValue={(vp.paidCents / 100).toFixed(2)}
                              onBlur={e => {
                                const nextCents = Math.max(0, Math.round((Number(e.target.value) || 0) * 100));
                                if (nextCents !== vp.paidCents) updateVendorPay(r.key, { paidCents: nextCents });
                              }}
                              onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                              style={{ width: 74, padding: "3px 6px", borderRadius: 6, border: "1px solid #d8b4fe", textAlign: "right", fontWeight: 700, color: "#6b21a8", background: "#fff", fontSize: "0.78rem" }}
                              title="Amount paid to vendor (€)"
                            />
                            <span style={{ fontSize: "0.66rem", fontWeight: 800, background: vpStatus.bg, color: vpStatus.fg, borderRadius: 999, padding: "1px 6px", whiteSpace: "nowrap" }}>
                              {vpStatus.label}
                            </span>
                          </div>
                          <input
                            key={`${r.key}-vn-${vp.note}`}
                            type="text"
                            defaultValue={vp.note}
                            placeholder={bn ? "নোট (যেমন: আংশিক পেইড…)" : "Note (e.g. partial paid...)"}
                            onBlur={e => {
                              const nextNote = e.target.value.trim();
                              if (nextNote !== vp.note) updateVendorPay(r.key, { note: nextNote });
                            }}
                            onKeyDown={e => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }}
                            style={{ width: "100%", minWidth: 140, padding: "3px 6px", borderRadius: 6, border: "1px solid #cbd5e1", background: "#fff", fontSize: "0.72rem" }}
                          />
                        </div>
                      </td>
                      <td style={{ padding: "7px 6px", textAlign: "center", whiteSpace: "nowrap" }}>
                        <button
                          type="button"
                          onClick={() => openStatement(r)}
                          className="button button-dark"
                          style={{ padding: "4px 10px", fontSize: "0.72rem", display: "inline-flex", alignItems: "center", gap: 4 }}
                        >
                          <Printer size={12} /> {bn ? "ইনভয়েস PDF" : "Invoice PDF"}
                        </button>
                      </td>
                    </tr>
                    {isOpen && (
                      <tr key={`${r.key}-detail`} style={{ background: "#faf8f5" }}>
                        <td colSpan={7} style={{ padding: "8px 14px" }}>
                          <div style={{ display: "grid", gap: 5 }}>
                            {r.orders.map(o => (
                              <div key={o.id} style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: 6, fontSize: "0.78rem", borderBottom: "1px dashed #d6cbb5", paddingBottom: 4 }}>
                                <span>
                                  <b>{o.code}</b> · {o.date} · <b style={{ color: o.payment === "Completed" ? "#166534" : o.payment === "Cancelled" ? "#991b1b" : "#b45309" }}>{o.payment}</b>
                                </span>
                                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                                  <b>€{Number(o.total || 0).toFixed(2)}</b>
                                  <button type="button" className="button admin-secondary" style={{ padding: "2px 8px", fontSize: "0.7rem" }} onClick={() => onOpenDoc(o)}>
                                    <FileText size={11} /> Pre-bill
                                  </button>
                                </span>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
              <tr style={{ borderTop: "2px solid #14532d", fontWeight: 800, background: "#dcfce7" }}>
                <td style={{ padding: "7px 6px", color: "#14532d" }}>{bn ? "সর্বমোট" : "Total"}</td>
                <td style={{ padding: "7px 6px", textAlign: "right" }}>{filtered.reduce((s, r) => s + r.orders.length, 0)}</td>
                <td style={{ padding: "7px 6px", textAlign: "right" }}>{euro(grandTotalCents)}</td>
                <td style={{ padding: "7px 6px", textAlign: "right", color: "#166534" }}>{euro(grandPaidCents)}</td>
                <td style={{ padding: "7px 6px", textAlign: "right", color: "#b91c1c" }}>{euro(grandPendingCents)}</td>
                <td style={{ padding: "7px 6px", color: "#7e22ce" }}>{euro(grandPaidToVendorCents)}</td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
