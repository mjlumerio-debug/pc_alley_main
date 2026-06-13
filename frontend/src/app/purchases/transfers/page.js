"use client";

import { useEffect, useState, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import {
  ArrowRight, Search, Package, Building2, CheckCircle2, Clock, RefreshCw,
  Truck, Info, ChevronDown, ChevronUp, SendHorizonal, PackageCheck,
  AlertCircle, ArrowUpRight, ArrowDownLeft, History, InboxIcon
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { apiFetch } from "@/lib/api";
import { showError, showSuccess, showConfirm } from "@/context/ModalContext";

/* ─── Status Config ─────────────────────────────────────────────────────── */
const STATUS = {
  "Pending":    { color: "text-orange-400",  bg: "bg-orange-400/10",  border: "border-orange-400/20",  icon: Clock,        label: "Awaiting Dispatch" },
  "In-Transit": { color: "text-amber-400",   bg: "bg-amber-400/10",   border: "border-amber-400/20",   icon: Truck,        label: "In Transit"        },
  "Completed":  { color: "text-emerald-500", bg: "bg-emerald-500/10", border: "border-emerald-500/20", icon: CheckCircle2, label: "Completed"         },
};

const fmt     = (d) => d ? new Date(d).toLocaleDateString("en-PH", { month:"short", day:"numeric", year:"numeric", hour:"2-digit", minute:"2-digit" }) : "—";
const fmtDate = (d) => d ? new Date(d).toLocaleDateString("en-PH", { month:"short", day:"numeric", year:"numeric" }) : "—";

/* ──────────────────────────────────────────────────────────────────────────
   DELIVER CARD  — compact action card for outgoing (source branch)
────────────────────────────────────────────────────────────────────────── */
function DeliverCard({ t, onDispatch, actionLoading, isSuperAdmin, isHighlighted }) {
  const [open, setOpen] = useState(false);
  const items = t.StockTransferItems || [];
  const totalUnits = items.reduce((s, i) => s + i.quantity, 0);
  const isDispatching = actionLoading === t.id + "-dispatch";

  return (
    <motion.div layout initial={{ opacity:0, y:6 }} animate={{ opacity:1, y:0 }}
      className={`bg-brand-surface border rounded-2xl overflow-hidden transition-all shadow-sm ${
        isHighlighted
          ? "border-orange-500 shadow-[0_0_20px_rgba(249,115,22,0.45)] ring-1 ring-orange-500"
          : "border-orange-500/20 hover:border-orange-500/40"
      }`}>
      {/* Top accent */}
      <div className="h-1 bg-gradient-to-r from-orange-500/60 to-orange-500/10" />

      <div className="p-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="font-mono text-[10px] font-black text-orange-400 bg-orange-400/10 px-2 py-0.5 rounded">
                TRF-{String(t.id).padStart(5,"0")}
              </span>
              <span className="text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded bg-orange-400/10 border border-orange-400/20 text-orange-400 flex items-center gap-1">
                <Clock size={8} /> Awaiting Dispatch
              </span>
            </div>
            {/* Destination */}
            <div className="flex items-center gap-2 mt-2">
              <SendHorizonal size={11} className="text-muted shrink-0" />
              <span className="text-[10px] text-muted">Deliver to:</span>
              <span className="flex items-center gap-1.5 text-xs font-black text-main">
                <Building2 size={11} className="text-orange-400" />
                {t.DestBranch?.name || "—"}
              </span>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-2xl font-rajdhani font-black text-orange-400">{totalUnits}</p>
            <p className="text-[9px] text-muted uppercase tracking-widest">units</p>
          </div>
        </div>

        {/* Products */}
        <div className="space-y-1.5 mb-4">
          {items.slice(0, 2).map((item, i) => (
            <div key={i} className="flex items-center gap-2 bg-brand-bgbase/60 rounded-lg px-3 py-2">
              <Package size={10} className="text-muted shrink-0" />
              <span className="text-[11px] font-bold text-main truncate flex-1">{item.Product?.name}</span>
              <span className="text-[10px] font-black text-orange-400 shrink-0">×{item.quantity}</span>
            </div>
          ))}
          {items.length > 2 && (
            <p className="text-[10px] text-muted pl-2">+{items.length - 2} more item{items.length > 3 ? "s" : ""}</p>
          )}
        </div>

        {/* CTA */}
        <button onClick={() => onDispatch(t)} disabled={!!actionLoading}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-orange-500 text-white text-[11px] font-black uppercase tracking-widest hover:bg-orange-600 active:scale-[0.98] transition-all disabled:opacity-50 shadow-md shadow-orange-500/25">
          {isDispatching ? <RefreshCw size={12} className="animate-spin" /> : <SendHorizonal size={12} />}
          {isDispatching ? "Processing..." : "Mark as Dispatched"}
        </button>

        {/* Expand */}
        <button onClick={() => setOpen(!open)}
          className="w-full flex items-center justify-center gap-1 mt-2 text-[10px] font-black uppercase tracking-widest text-muted hover:text-main transition-colors pt-2">
          {open ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
          {open ? "Hide" : "Details"}
        </button>
      </div>

      {/* Expanded detail */}
      <AnimatePresence>
        {open && (
          <motion.div initial={{ height:0, opacity:0 }} animate={{ height:"auto", opacity:1 }}
            exit={{ height:0, opacity:0 }} transition={{ duration:0.18 }}
            className="overflow-hidden border-t border-orange-500/10">
            <div className="p-4 bg-brand-bgbase/30 space-y-3">
              <div>
                <p className="text-[9px] font-black uppercase tracking-[3px] text-muted mb-2">All Items</p>
                {items.map((item, i) => (
                  <div key={i} className="flex items-center gap-3 px-3 py-2 bg-brand-surface border border-border rounded-xl mb-1.5">
                    <Package size={12} className="text-muted shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-main truncate">{item.Product?.name}</p>
                      <p className="text-[10px] text-muted font-mono">{item.Product?.sku}</p>
                    </div>
                    <span className="text-sm font-rajdhani font-black text-orange-400">×{item.quantity}</span>
                  </div>
                ))}
              </div>
              <div className="flex gap-3 text-[10px] text-muted">
                <span>Created: {fmtDate(t.createdAt)}</span>
                {t.notes && <span>·</span>}
              </div>
              {t.notes && (
                <div className="bg-brand-surface border border-border rounded-xl px-3 py-2">
                  <p className="text-[9px] text-muted font-black uppercase tracking-[2px] mb-1">Notes</p>
                  <p className="text-[11px] text-main/70 leading-relaxed">{t.notes}</p>
                </div>
              )}
              {/* Super admin force override */}
              {isSuperAdmin && (
                <button onClick={() => onDispatch(t)} disabled={!!actionLoading}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg bg-orange-500/10 border border-orange-500/30 text-orange-500 text-[10px] font-black uppercase tracking-widest hover:bg-orange-500 hover:text-white transition-all disabled:opacity-50">
                  <AlertCircle size={10} /> Force Dispatch (Admin Override)
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   RECEIVE CARD  — compact action card for incoming (destination branch)
────────────────────────────────────────────────────────────────────────── */
function ReceiveCard({ t, onReceive, actionLoading, isSuperAdmin, isHighlighted }) {
  const [open, setOpen] = useState(false);
  const items = t.StockTransferItems || [];
  const totalUnits = items.reduce((s, i) => s + i.quantity, 0);
  const isReceiving = actionLoading === t.id + "-receive";

  return (
    <motion.div layout initial={{ opacity:0, y:6 }} animate={{ opacity:1, y:0 }}
      className={`bg-brand-surface border rounded-2xl overflow-hidden transition-all shadow-sm ${
        isHighlighted
          ? "border-emerald-500 shadow-[0_0_20px_rgba(16,185,129,0.45)] ring-1 ring-emerald-500"
          : "border-emerald-500/20 hover:border-emerald-500/40"
      }`}>
      <div className="h-1 bg-gradient-to-r from-emerald-500/60 to-emerald-500/10" />

      <div className="p-4">
        <div className="flex items-start justify-between gap-3 mb-3">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="font-mono text-[10px] font-black text-emerald-400 bg-emerald-400/10 px-2 py-0.5 rounded">
                TRF-{String(t.id).padStart(5,"0")}
              </span>
              <span className="text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded bg-amber-400/10 border border-amber-400/20 text-amber-400 flex items-center gap-1">
                <Truck size={8} /> In Transit
              </span>
            </div>
            {/* Source */}
            <div className="flex items-center gap-2 mt-2">
              <ArrowDownLeft size={11} className="text-muted shrink-0" />
              <span className="text-[10px] text-muted">Coming from:</span>
              <span className="flex items-center gap-1.5 text-xs font-black text-main">
                <Building2 size={11} className="text-emerald-400" />
                {t.SourceBranch?.name || "—"}
              </span>
            </div>
          </div>
          <div className="text-right shrink-0">
            <p className="text-2xl font-rajdhani font-black text-emerald-400">{totalUnits}</p>
            <p className="text-[9px] text-muted uppercase tracking-widest">units</p>
          </div>
        </div>

        {/* Products */}
        <div className="space-y-1.5 mb-4">
          {items.slice(0, 2).map((item, i) => (
            <div key={i} className="flex items-center gap-2 bg-brand-bgbase/60 rounded-lg px-3 py-2">
              <Package size={10} className="text-muted shrink-0" />
              <span className="text-[11px] font-bold text-main truncate flex-1">{item.Product?.name}</span>
              <span className="text-[10px] font-black text-emerald-400 shrink-0">×{item.quantity}</span>
            </div>
          ))}
          {items.length > 2 && (
            <p className="text-[10px] text-muted pl-2">+{items.length - 2} more item{items.length > 3 ? "s" : ""}</p>
          )}
        </div>

        {/* CTA */}
        <button onClick={() => onReceive(t)} disabled={!!actionLoading}
          className="w-full flex items-center justify-center gap-2 py-3 rounded-xl bg-emerald-500 text-white text-[11px] font-black uppercase tracking-widest hover:bg-emerald-600 active:scale-[0.98] transition-all disabled:opacity-50 shadow-md shadow-emerald-500/25">
          {isReceiving ? <RefreshCw size={12} className="animate-spin" /> : <PackageCheck size={12} />}
          {isReceiving ? "Processing..." : "Confirm Receipt"}
        </button>

        <button onClick={() => setOpen(!open)}
          className="w-full flex items-center justify-center gap-1 mt-2 text-[10px] font-black uppercase tracking-widest text-muted hover:text-main transition-colors pt-2">
          {open ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
          {open ? "Hide" : "Details"}
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div initial={{ height:0, opacity:0 }} animate={{ height:"auto", opacity:1 }}
            exit={{ height:0, opacity:0 }} transition={{ duration:0.18 }}
            className="overflow-hidden border-t border-emerald-500/10">
            <div className="p-4 bg-brand-bgbase/30 space-y-3">
              <div>
                <p className="text-[9px] font-black uppercase tracking-[3px] text-muted mb-2">All Items</p>
                {items.map((item, i) => (
                  <div key={i} className="flex items-center gap-3 px-3 py-2 bg-brand-surface border border-border rounded-xl mb-1.5">
                    <Package size={12} className="text-muted shrink-0" />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-main truncate">{item.Product?.name}</p>
                      <p className="text-[10px] text-muted font-mono">{item.Product?.sku}</p>
                    </div>
                    <span className="text-sm font-rajdhani font-black text-emerald-400">×{item.quantity}</span>
                  </div>
                ))}
              </div>
              <div className="text-[10px] text-muted">Created: {fmtDate(t.createdAt)}</div>
              {t.notes && (
                <div className="bg-brand-surface border border-border rounded-xl px-3 py-2">
                  <p className="text-[9px] text-muted font-black uppercase tracking-[2px] mb-1">Notes</p>
                  <p className="text-[11px] text-main/70 leading-relaxed">{t.notes}</p>
                </div>
              )}
              {isSuperAdmin && (
                <button onClick={() => onReceive(t)} disabled={!!actionLoading}
                  className="flex items-center gap-2 px-3 py-2 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 text-[10px] font-black uppercase tracking-widest hover:bg-emerald-500 hover:text-white transition-all disabled:opacity-50">
                  <AlertCircle size={10} /> Force Complete (Admin Override)
                </button>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}

/* ──────────────────────────────────────────────────────────────────────────
   HISTORY ROW  — compact row for completed transfers
────────────────────────────────────────────────────────────────────────── */
function HistoryRow({ t, myBranchId, isHighlighted }) {
  const isSent     = myBranchId && parseInt(t.SourceBranch?.id) === myBranchId;
  const isReceived = myBranchId && parseInt(t.DestBranch?.id)   === myBranchId;
  const items      = t.StockTransferItems || [];
  const totalUnits = items.reduce((s, i) => s + i.quantity, 0);

  return (
    <div className={`flex items-center gap-4 px-5 py-3.5 border-b border-border/40 transition-colors last:border-0 ${
      isHighlighted ? "bg-brand-neonblue/5 border-l-2 border-l-brand-neonblue" : "hover:bg-brand-bgbase/30"
    }`}>
      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
        isSent ? "bg-orange-500/10 text-orange-400" : isReceived ? "bg-emerald-500/10 text-emerald-400" : "bg-brand-bgbase text-muted"
      }`}>
        {isSent ? <ArrowUpRight size={14} /> : isReceived ? <ArrowDownLeft size={14} /> : <Truck size={14} />}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-0.5">
          <span className="font-mono text-[10px] font-black text-brand-neonblue">TRF-{String(t.id).padStart(5,"0")}</span>
          <span className={`text-[10px] font-black ${isSent ? "text-orange-400" : isReceived ? "text-emerald-400" : "text-muted"}`}>
            {isSent ? `→ Sent to ${t.DestBranch?.name}` : isReceived ? `← Received from ${t.SourceBranch?.name}` : `${t.SourceBranch?.name} → ${t.DestBranch?.name}`}
          </span>
        </div>
        <p className="text-[10px] text-muted truncate">{items.map(i => `${i.quantity}× ${i.Product?.name}`).join(", ")}</p>
      </div>
      <div className="shrink-0 text-right">
        <span className="text-[9px] font-black uppercase tracking-widest px-2 py-1 rounded bg-emerald-500/10 border border-emerald-500/20 text-emerald-500 flex items-center gap-1">
          <CheckCircle2 size={8} /> Done
        </span>
        <p className="text-[9px] text-muted mt-1">{fmtDate(t.createdAt)} · {totalUnits} units</p>
      </div>
    </div>
  );
}

/* ══════════════════════════════════════════════════════════════════════════
   MAIN PAGE
══════════════════════════════════════════════════════════════════════════ */
function BranchTransfersPageContent() {
  const [transfers, setTransfers]     = useState([]);
  const [loading, setLoading]         = useState(true);
  const [actionLoading, setActionLoading] = useState(null);
  const [currentUser, setCurrentUser] = useState(null);
  const [historySearch, setHistorySearch] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const searchParams = useSearchParams();
  const [highlightedId, setHighlightedId] = useState(null);

  useEffect(() => {
    const u = sessionStorage.getItem("user");
    let parsed = null;
    if (u) { try { parsed = JSON.parse(u); setCurrentUser(parsed); } catch {} }
    fetchTransfers(parsed);
  }, []);

  useEffect(() => {
    const searchVal = searchParams.get("search") || searchParams.get("id");
    if (searchVal && transfers.length > 0) {
      let targetId = null;
      if (/^\d+$/.test(searchVal)) {
        targetId = parseInt(searchVal);
      } else {
        const match = searchVal.match(/TRF-0*(\d+)/i);
        if (match) {
          targetId = parseInt(match[1]);
        }
      }
      if (targetId) {
        setHighlightedId(targetId);
        const targetTransfer = transfers.find(t => t.id === targetId);
        if (targetTransfer) {
          if (targetTransfer.status === "Completed") {
            setHistorySearch(`TRF-${String(targetId).padStart(5, "0")}`);
            setShowHistory(true);
          }
        }
      }
    }
  }, [searchParams, transfers]);

  const fetchTransfers = async (userOverride) => {
    setLoading(true);
    try {
      const { ok, status, data } = await apiFetch("/api/stock-transfers");
      if (ok && Array.isArray(data)) setTransfers(data);
      else if (status === 0) showError("Cannot reach backend. Make sure server is running.");
      else showError(data?.message || "Failed to load transfers.");
    } catch { showError("Unexpected error."); }
    finally { setLoading(false); }
  };

  /* ─── Helpers ── */
  const isSuperAdmin   = currentUser?.role === "super_admin";
  const myBranchId     = parseInt(currentUser?.branch_id) || null;
  const isSourceBranch = (t) => myBranchId && parseInt(t.SourceBranch?.id) === myBranchId;
  const isDestBranch   = (t) => myBranchId && parseInt(t.DestBranch?.id)   === myBranchId;

  /* ─── Actions ── */
  const handleDispatch = async (t) => {
    const ok = await showConfirm(
      `Confirm dispatch of:\n\n${t.StockTransferItems?.map(i => `• ${i.quantity}× ${i.Product?.name}`).join("\n")}\n\nTo: ${t.DestBranch?.name}`,
      "Confirm Dispatch"
    );
    if (!ok) return;
    setActionLoading(t.id + "-dispatch");
    const { ok: success, data } = await apiFetch(`/api/stock-transfers/${t.id}/dispatch`, { method: "PATCH" });
    setActionLoading(null);
    if (success) { showSuccess("Dispatched! Destination branch has been notified."); fetchTransfers(currentUser); }
    else showError(data?.message || "Dispatch failed.");
  };

  const handleReceive = async (t) => {
    const ok = await showConfirm(
      `Confirm you have received all items:\n\n${t.StockTransferItems?.map(i => `• ${i.quantity}× ${i.Product?.name}`).join("\n")}\n\nFrom: ${t.SourceBranch?.name}`,
      "Confirm Receipt"
    );
    if (!ok) return;
    setActionLoading(t.id + "-receive");
    const { ok: success, data } = await apiFetch(`/api/stock-transfers/${t.id}/receive`, { method: "PATCH" });
    setActionLoading(null);
    if (success) { showSuccess("Receipt confirmed! Stock has been added to your inventory."); fetchTransfers(currentUser); }
    else showError(data?.message || "Receipt failed.");
  };

  /* ─── Filtered lists ── */
  // To Deliver: transfers WHERE I am source AND status is Pending (I need to dispatch)
  const toDeliver = transfers.filter(t =>
    t.status === "Pending" && (isSuperAdmin || isSourceBranch(t))
  );

  // To Receive: transfers WHERE I am destination AND status is In-Transit (I need to confirm)
  const toReceive = transfers.filter(t =>
    t.status === "In-Transit" && (isSuperAdmin || isDestBranch(t))
  );

  // Super admin active monitoring (all non-completed)
  const allActive = transfers.filter(t => t.status !== "Completed");

  // History
  const historyFiltered = transfers.filter(t => {
    if (t.status !== "Completed") return false;
    if (!historySearch) return true;
    const q = historySearch.toLowerCase();
    return (t.SourceBranch?.name || "").toLowerCase().includes(q)
      || (t.DestBranch?.name || "").toLowerCase().includes(q)
      || t.StockTransferItems?.some(i => (i.Product?.name || "").toLowerCase().includes(q));
  });

  /* ─── Stats ── */
  const stats = [
    { label: "To Deliver",  value: toDeliver.length,                             color: "text-orange-400" },
    { label: "To Receive",  value: toReceive.length,                             color: "text-emerald-400" },
    { label: "In Transit",  value: transfers.filter(t => t.status === "In-Transit").length, color: "text-amber-400" },
    { label: "Completed",   value: transfers.filter(t => t.status === "Completed").length,  color: "text-muted" },
  ];

  const superStats = [
    { label: "Total",        value: transfers.length,                             color: "text-main" },
    { label: "Pending",      value: transfers.filter(t => t.status === "Pending").length,    color: "text-orange-400" },
    { label: "In Transit",   value: transfers.filter(t => t.status === "In-Transit").length, color: "text-amber-400" },
    { label: "Completed",    value: transfers.filter(t => t.status === "Completed").length,  color: "text-emerald-500" },
  ];

  return (
    <div className="flex bg-brand-bgbase min-h-screen text-main font-dmsans">
      <Sidebar />
      <main className="flex-1 flex flex-col h-screen overflow-hidden">
        <TopBar title="BRANCH TRANSFERS" />

        <div className="flex-1 overflow-y-auto p-4 md:p-8 custom-scrollbar bg-brand-bgbase">

          {/* Page Header */}
          <div className="mb-6 flex items-center justify-between flex-wrap gap-4">
            <div>
              <p className="text-[10px] font-black tracking-[4px] uppercase text-main/40 mb-1">Inter-Branch Logistics</p>
              <h1 className="text-2xl font-rajdhani font-black uppercase">
                BRANCH <span className="text-brand-neonblue">TRANSFERS</span>
              </h1>
            </div>
            <button onClick={() => fetchTransfers(currentUser)}
              className="flex items-center gap-2 px-4 py-2 bg-brand-surface border border-border rounded-xl text-[11px] font-black uppercase tracking-widest text-muted hover:text-main hover:border-brand-neonblue/40 transition-all">
              <RefreshCw size={12} className={loading ? "animate-spin" : ""} /> Refresh
            </button>
          </div>

          {/* Stats */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-8">
            {(isSuperAdmin ? superStats : stats).map((s, i) => (
              <motion.div key={i} initial={{ opacity:0, y:6 }} animate={{ opacity:1, y:0 }} transition={{ delay: i*0.05 }}
                className="bg-brand-surface border border-border rounded-2xl p-4">
                <p className="text-[9px] font-black uppercase tracking-[3px] text-muted mb-1">{s.label}</p>
                <p className={`text-3xl font-rajdhani font-black ${s.color}`}>{s.value}</p>
              </motion.div>
            ))}
          </div>

          {loading ? (
            <div className="flex flex-col items-center justify-center py-24">
              <div className="w-10 h-10 border-2 border-border border-t-brand-neonblue rounded-full animate-spin mb-4" />
              <p className="text-[10px] font-black uppercase tracking-[4px] text-muted">Loading transfers...</p>
            </div>
          ) : (
            <>
              {/* ══════════════════════════════════════════════════════════
                  BRANCH ADMIN VIEW — Two-column action dashboard
                  Left = To Deliver (outgoing), Right = To Receive (incoming)
                  Both visible simultaneously — no tab switching needed
              ══════════════════════════════════════════════════════════ */}
              {!isSuperAdmin && (
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-8">

                  {/* ── LEFT: TO DELIVER ── */}
                  <div>
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-8 h-8 rounded-xl bg-orange-500/15 border border-orange-500/25 flex items-center justify-center">
                        <ArrowUpRight size={16} className="text-orange-400" />
                      </div>
                      <div>
                        <h2 className="text-sm font-black uppercase tracking-widest text-main">To Deliver</h2>
                        <p className="text-[10px] text-muted">Stock you need to dispatch</p>
                      </div>
                      {toDeliver.length > 0 && (
                        <span className="ml-auto text-[11px] font-black text-white bg-orange-500 rounded-full w-6 h-6 flex items-center justify-center animate-pulse">
                          {toDeliver.length}
                        </span>
                      )}
                    </div>

                    {toDeliver.length === 0 ? (
                      <div className="border border-dashed border-border rounded-2xl flex flex-col items-center justify-center py-12 bg-brand-surface/30">
                        <SendHorizonal size={32} className="text-main/10 mb-3" />
                        <p className="text-[11px] font-black uppercase tracking-[2px] text-muted">No outgoing deliveries</p>
                        <p className="text-[10px] text-muted/60 mt-1 text-center max-w-[200px]">
                          When Super Admin assigns stock from your branch, it will appear here.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {toDeliver.map(t => (
                          <DeliverCard key={t.id} t={t} onDispatch={handleDispatch}
                            actionLoading={actionLoading} isSuperAdmin={isSuperAdmin}
                            isHighlighted={t.id === highlightedId} />
                        ))}
                      </div>
                    )}
                  </div>

                  {/* ── RIGHT: TO RECEIVE ── */}
                  <div>
                    <div className="flex items-center gap-3 mb-4">
                      <div className="w-8 h-8 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center">
                        <ArrowDownLeft size={16} className="text-emerald-400" />
                      </div>
                      <div>
                        <h2 className="text-sm font-black uppercase tracking-widest text-main">To Receive</h2>
                        <p className="text-[10px] text-muted">Stock arriving at your branch</p>
                      </div>
                      {toReceive.length > 0 && (
                        <span className="ml-auto text-[11px] font-black text-white bg-emerald-500 rounded-full w-6 h-6 flex items-center justify-center animate-pulse">
                          {toReceive.length}
                        </span>
                      )}
                    </div>

                    {toReceive.length === 0 ? (
                      <div className="border border-dashed border-border rounded-2xl flex flex-col items-center justify-center py-12 bg-brand-surface/30">
                        <PackageCheck size={32} className="text-main/10 mb-3" />
                        <p className="text-[11px] font-black uppercase tracking-[2px] text-muted">Nothing to receive</p>
                        <p className="text-[10px] text-muted/60 mt-1 text-center max-w-[200px]">
                          Incoming transfers will appear here once the source branch dispatches them.
                        </p>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        {toReceive.map(t => (
                          <ReceiveCard key={t.id} t={t} onReceive={handleReceive}
                            actionLoading={actionLoading} isSuperAdmin={isSuperAdmin}
                            isHighlighted={t.id === highlightedId} />
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ══════════════════════════════════════════════════════════
                  SUPER ADMIN VIEW — monitoring all active transfers
              ══════════════════════════════════════════════════════════ */}
              {isSuperAdmin && allActive.length > 0 && (
                <div className="mb-8">
                  <div className="flex items-center gap-3 mb-4">
                    <div className="w-8 h-8 rounded-xl bg-brand-neonblue/10 border border-brand-neonblue/20 flex items-center justify-center">
                      <Truck size={15} className="text-brand-neonblue" />
                    </div>
                    <div>
                      <h2 className="text-sm font-black uppercase tracking-widest text-main">Active Transfers</h2>
                      <p className="text-[10px] text-muted">Monitoring all in-progress inter-branch movements</p>
                    </div>
                    <span className="ml-auto text-[11px] font-black text-brand-neonblue bg-brand-neonblue/10 border border-brand-neonblue/20 rounded-full px-2.5 py-1">
                      {allActive.length} active
                    </span>
                  </div>

                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                    {allActive.map(t => {
                      const cfg = STATUS[t.status] || STATUS["Pending"];
                      const StatusIcon = cfg.icon;
                      const items = t.StockTransferItems || [];
                      const isHighlighted = t.id === highlightedId;
                      const cardBorderClass = isHighlighted
                        ? "border-brand-neonblue shadow-[0_0_20px_rgba(0,242,255,0.45)] ring-1 ring-brand-neonblue"
                        : "border-border hover:border-brand-neonblue/20";
                      return (
                        <div key={t.id} className={`bg-brand-surface border rounded-2xl p-4 transition-all ${cardBorderClass}`}>
                          <div className="flex items-start justify-between gap-3 mb-3">
                            <div>
                              <div className="flex items-center gap-2 mb-2">
                                <span className="font-mono text-[10px] font-black text-brand-neonblue bg-brand-neonblue/10 px-2 py-0.5 rounded">
                                  TRF-{String(t.id).padStart(5,"0")}
                                </span>
                                <span className={`text-[9px] font-black uppercase tracking-widest px-2 py-0.5 rounded border flex items-center gap-1 ${cfg.color} ${cfg.bg} ${cfg.border}`}>
                                  <StatusIcon size={8} /> {cfg.label}
                                </span>
                              </div>
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-main">{t.SourceBranch?.name}</span>
                                <ArrowRight size={11} className="text-muted" />
                                <span className="text-xs font-bold text-main">{t.DestBranch?.name}</span>
                              </div>
                            </div>
                          </div>
                          <div className="flex flex-wrap gap-1.5 mb-3">
                            {items.map((item, i) => (
                              <span key={i} className="text-[10px] font-bold px-2 py-1 bg-brand-bgbase border border-border rounded-lg text-muted">
                                {item.Product?.name} ×{item.quantity}
                              </span>
                            ))}
                          </div>
                          <div className="flex gap-2">
                            {t.status === "Pending" && (
                              <button onClick={() => handleDispatch(t)} disabled={!!actionLoading}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-500/10 border border-orange-500/30 text-orange-500 hover:bg-orange-500 hover:text-white text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-50">
                                <AlertCircle size={9} /> Force Dispatch
                              </button>
                            )}
                            {t.status === "In-Transit" && (
                              <button onClick={() => handleReceive(t)} disabled={!!actionLoading}
                                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-emerald-500 hover:bg-emerald-500 hover:text-white text-[10px] font-black uppercase tracking-widest transition-all disabled:opacity-50">
                                <AlertCircle size={9} /> Force Complete
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {isSuperAdmin && allActive.length === 0 && (
                <div className="mb-8 border border-dashed border-border rounded-2xl flex flex-col items-center justify-center py-16">
                  <Truck size={40} className="text-main/10 mb-3" />
                  <p className="text-[11px] font-black uppercase tracking-[3px] text-muted">No Active Transfers</p>
                </div>
              )}

              {/* ══════════════════════════════════════════════════════════
                  TRANSFER HISTORY — collapsible, searchable, all roles
              ══════════════════════════════════════════════════════════ */}
              <div>
                <button onClick={() => setShowHistory(!showHistory)}
                  className="w-full flex items-center gap-3 py-3 border-t border-border hover:bg-brand-bgbase/30 transition-colors group">
                  <History size={14} className="text-muted group-hover:text-main transition-colors" />
                  <h2 className="text-[11px] font-black uppercase tracking-[3px] text-muted group-hover:text-main transition-colors">
                    Transfer History ({historyFiltered.length})
                  </h2>
                  <span className={`ml-auto transition-transform ${showHistory ? "rotate-180" : ""}`}>
                    <ChevronDown size={14} className="text-muted" />
                  </span>
                </button>

                <AnimatePresence>
                  {showHistory && (
                    <motion.div initial={{ height:0, opacity:0 }} animate={{ height:"auto", opacity:1 }}
                      exit={{ height:0, opacity:0 }} transition={{ duration:0.2 }} className="overflow-hidden">
                      <div className="pt-4 space-y-3">
                        <div className="relative w-full max-w-sm">
                          <Search size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                          <input type="text" value={historySearch} onChange={e => setHistorySearch(e.target.value)}
                            placeholder="Search history..."
                            className="w-full bg-brand-surface border border-border rounded-xl pl-8 pr-4 py-2 text-xs font-bold text-main outline-none focus:border-brand-neonblue/40 transition-colors" />
                        </div>

                        {historyFiltered.length === 0 ? (
                          <div className="flex flex-col items-center justify-center py-10 text-center">
                            <InboxIcon size={32} className="text-main/10 mb-3" />
                            <p className="text-[11px] font-black uppercase tracking-[2px] text-muted">No history yet</p>
                          </div>
                        ) : (
                          <div className="bg-brand-surface border border-border rounded-2xl overflow-hidden">
                            {historyFiltered.map(t => (
                              <HistoryRow key={t.id} t={t} myBranchId={myBranchId}
                                isHighlighted={t.id === highlightedId} />
                            ))}
                          </div>
                        )}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}

export default function BranchTransfersPage() {
  return (
    <Suspense fallback={
      <div className="flex items-center justify-center min-h-screen bg-brand-bgbase text-main">
        <div className="text-[10px] font-black uppercase tracking-[4px] animate-pulse">Loading Transfers...</div>
      </div>
    }>
      <BranchTransfersPageContent />
    </Suspense>
  );
}
