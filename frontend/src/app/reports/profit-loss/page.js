"use client";

import { useEffect, useState } from "react";
import Sidebar from "@/components/Sidebar";
import TopBar from "@/components/TopBar";
import StatCard from "@/components/StatCard";
import {
  TrendingUp,
  ArrowUpRight,
  ArrowDownRight,
  Activity,
  Briefcase,
  Layers,
  FileDown,
  Download,
  RefreshCw,
} from "lucide-react";

const PesoSign = ({ size }) => <span style={{ fontSize: size }} className="font-bold">₱</span>;
import { motion } from "framer-motion";
import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Title as ChartTitle,
  Tooltip,
  Legend,
  Filler,
} from "chart.js";
import { Line } from "react-chartjs-2";
import { exportToExcel } from "@/lib/excelExport";
import { showSuccess, showError } from "@/context/ModalContext";
import { apiUrl } from "@/lib/api";

ChartJS.register(
  CategoryScale, LinearScale, PointElement, LineElement, ChartTitle, Tooltip, Legend, Filler
);

export default function ProfitLossPage() {
  const [loading, setLoading] = useState(true);
  const [sales, setSales] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [purchases, setPurchases] = useState([]);

  const fetchData = async () => {
    setLoading(true);
    const token = sessionStorage.getItem("token");
    const headers = { Authorization: `Bearer ${token}` };
    try {
      const [salesRes, expenseRes, purchaseRes] = await Promise.all([
        fetch(apiUrl("/api/sales/history?days=90"), { headers }),
        fetch(apiUrl("/api/expenses"), { headers }),
        fetch(apiUrl("/api/restock-requests"), { headers }),
      ]);

      if (salesRes.ok) {
        const d = await salesRes.json();
        setSales(Array.isArray(d) ? d : d?.data ?? []);
      }
      if (expenseRes.ok) {
        const d = await expenseRes.json();
        setExpenses(Array.isArray(d) ? d : []);
      }
      if (purchaseRes.ok) {
        const d = await purchaseRes.json();
        setPurchases(Array.isArray(d) ? d : []);
      }
    } catch {
      showError("Failed to load financial data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // ── Compute KPIs ──────────────────────────────────────────────────────
  const totalRevenue = sales.reduce(
    (s, sale) => s + Number(sale.totalAmount || sale.total_amount || 0),
    0
  );

  const totalCOGS = purchases
    .filter((p) => p.status === "Approved")
    .reduce((s, p) => s + Number(p.cost_price || 0) * p.quantity, 0);

  const totalExpenses = expenses.reduce(
    (s, e) => s + Number(e.amount || 0),
    0
  );

  const grossProfit = totalRevenue - totalCOGS;
  const netIncome = grossProfit - totalExpenses;
  const profitMargin =
    totalRevenue > 0 ? ((netIncome / totalRevenue) * 100).toFixed(1) : 0;

  // ── Monthly Aggregation for Chart ────────────────────────────────────
  const monthlyMap = {};
  sales.forEach((s) => {
    const key = new Date(s.createdAt).toLocaleString("default", {
      month: "short",
      year: "2-digit",
    });
    if (!monthlyMap[key]) monthlyMap[key] = { revenue: 0, expenses: 0 };
    monthlyMap[key].revenue += Number(s.totalAmount || 0);
  });
  expenses.forEach((e) => {
    const key = new Date(e.expenseDate || e.createdAt).toLocaleString(
      "default",
      { month: "short", year: "2-digit" }
    );
    if (!monthlyMap[key]) monthlyMap[key] = { revenue: 0, expenses: 0 };
    monthlyMap[key].expenses += Number(e.amount || 0);
  });

  const sortedKeys = Object.keys(monthlyMap).sort(
    (a, b) => new Date("1 " + a) - new Date("1 " + b)
  );
  const chartLabels = sortedKeys;
  const chartRevenue = sortedKeys.map((k) => monthlyMap[k].revenue);
  const chartExpenses = sortedKeys.map((k) => monthlyMap[k].expenses);

  const trendData = {
    labels: chartLabels.length > 0 ? chartLabels : ["No Data"],
    datasets: [
      {
        label: "Revenue",
        data: chartRevenue.length > 0 ? chartRevenue : [0],
        borderColor: "#00F2FF",
        backgroundColor: "rgba(0,242,255,0.1)",
        borderWidth: 3,
        tension: 0.4,
        fill: true,
        pointRadius: 4,
        pointHoverRadius: 6,
        pointBackgroundColor: "#00F2FF",
      },
      {
        label: "Expenses",
        data: chartExpenses.length > 0 ? chartExpenses : [0],
        borderColor: "#D72638",
        backgroundColor: "rgba(215,38,56,0.08)",
        borderWidth: 2,
        tension: 0.4,
        fill: true,
        pointRadius: 3,
        pointHoverRadius: 5,
        pointBackgroundColor: "#D72638",
      },
    ],
  };

  const chartOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: {
        position: "top",
        labels: { color: "#94a3b8", font: { family: "DM Sans", size: 11 } },
      },
      tooltip: {
        backgroundColor: "rgba(10,10,10,0.9)",
        titleFont: { family: "Rajdhani", size: 12, weight: "bold" },
        bodyFont: { family: "DM Sans", size: 11 },
        padding: 12,
        borderRadius: 8,
        callbacks: {
          label: (c) => ` ₱${Number(c.parsed.y).toLocaleString()}`,
        },
      },
    },
    scales: {
      y: {
        grid: { color: "rgba(255,255,255,0.05)" },
        ticks: {
          color: "rgba(255,255,255,0.3)",
          font: { size: 10, family: "DM Sans" },
          callback: (v) =>
            v >= 1000 ? `₱${(v / 1000).toFixed(0)}k` : `₱${v}`,
        },
      },
      x: {
        grid: { display: false },
        ticks: {
          color: "rgba(255,255,255,0.3)",
          font: { size: 10, family: "DM Sans" },
        },
      },
    },
  };

  // ── Quarterly table from monthly data ────────────────────────────────
  const quarterlyRows = sortedKeys.map((k) => ({
    period: k,
    revenue: monthlyMap[k].revenue,
    expenses: monthlyMap[k].expenses,
    profit: monthlyMap[k].revenue - monthlyMap[k].expenses,
  }));

  const handleExport = () => {
    try {
      const exportData = [
        { Category: "Total Revenue", Amount: totalRevenue, Note: "Gross Money In" },
        { Category: "Cost of Goods Sold (COGS)", Amount: totalCOGS, Note: "Approved Restock Costs" },
        { Category: "Gross Profit", Amount: grossProfit, Note: "Revenue – COGS" },
        { Category: "Operating Expenses", Amount: totalExpenses, Note: "Logged Expenses" },
        { Category: "Net Income", Amount: netIncome, Note: "Final Earnings" },
        { Category: "Profit Margin", Amount: `${profitMargin}%`, Note: "Net / Revenue" },
      ];
      exportToExcel(exportData, "PCA_Profit_Loss_Report", "Financials");
      showSuccess("Excel Financial Data Exported");
    } catch {
      showError("Export failed");
    }
  };

  return (
    <div className="flex bg-brand-bgbase min-h-screen text-main font-dmsans transition-colors duration-300">
      <Sidebar />
      <main className="flex-1 flex flex-col h-screen overflow-hidden relative">
        <TopBar title="EARNINGS & EXPENSES" />
        <div className="flex-1 overflow-y-auto custom-scrollbar relative z-10 bg-brand-bgbase text-main">
          <div className="responsive-container">

            {/* Header */}
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-6 mb-6">
              <div>
                <h1 className="text-2xl font-rajdhani font-black uppercase mb-0">
                  FINANCIAL <span className="text-brand-neonblue">STATUS</span>
                </h1>
                <p className="text-[10px] text-muted font-black tracking-[2px] uppercase mt-1">
                  Branch-Scoped Profit & Loss · Last 90 Days
                </p>
              </div>
              <div className="flex gap-3 flex-wrap">
                <button
                  onClick={fetchData}
                  disabled={loading}
                  className="h-11 px-6 bg-brand-surface border border-border rounded-full flex items-center gap-2 text-[10px] font-black uppercase tracking-widest hover:border-brand-neonblue/40 transition-all text-muted hover:text-main disabled:opacity-50"
                >
                  <RefreshCw size={14} className={loading ? "animate-spin" : ""} />
                  Refresh
                </button>
                <button
                  onClick={handleExport}
                  className="h-11 px-6 bg-brand-surface border border-border rounded-full flex items-center gap-2 text-[10px] font-black uppercase tracking-widest hover:bg-brand-hover transition-all text-muted hover:text-main"
                >
                  <FileDown size={14} className="text-brand-neonblue" /> Export Excel
                </button>
                <button
                  onClick={() => window.print()}
                  className="h-11 px-6 bg-brand-surface border border-border rounded-full flex items-center gap-2 text-[10px] font-black uppercase tracking-widest hover:bg-brand-hover transition-all text-muted hover:text-main"
                >
                  <Download size={14} /> Print PDF
                </button>
              </div>
            </div>

            {loading ? (
              <div className="flex items-center justify-center py-32">
                <div className="w-10 h-10 border-2 border-border border-t-brand-neonblue rounded-full animate-spin" />
              </div>
            ) : (
              <>
                {/* KPI Cards */}
                <div className="responsive-grid mb-6">
                  <StatCard
                    title="Total Revenue"
                    value={`₱${totalRevenue.toLocaleString()}`}
                    subtext={`${sales.length} Transactions`}
                    icon={PesoSign}
                  />
                  <StatCard
                    title="Stock Costs (COGS)"
                    value={`₱${totalCOGS.toLocaleString()}`}
                    subtext="Approved Restocks"
                    icon={Briefcase}
                  />
                  <StatCard
                    title="Gross Profit"
                    value={`₱${grossProfit.toLocaleString()}`}
                    subtext="Revenue – COGS"
                    icon={Layers}
                  />
                  <StatCard
                    title="Net Income"
                    value={`₱${netIncome.toLocaleString()}`}
                    trend={`${profitMargin}% Margin`}
                    subtext="After All Expenses"
                    icon={Activity}
                  />
                </div>

                {/* Charts + Breakdown */}
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6 mb-10">
                  {/* Revenue vs Expense Trend */}
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="lg:col-span-2 bg-brand-surface border border-border rounded-[24px] p-6 shadow-sm"
                  >
                    <div className="flex items-center justify-between mb-6">
                      <div className="flex items-center gap-3">
                        <div className="w-1.5 h-6 bg-brand-neonblue rounded-full" />
                        <h3 className="text-sm font-rajdhani font-black uppercase text-main tracking-widest">
                          Revenue vs Expenses Trend
                        </h3>
                      </div>
                    </div>
                    <div className="h-64 w-full">
                      {chartLabels.length === 0 ? (
                        <div className="h-full flex items-center justify-center border border-dashed border-border/20 rounded-xl">
                          <p className="text-[10px] font-black uppercase tracking-[3px] text-muted/30">
                            No transaction data yet
                          </p>
                        </div>
                      ) : (
                        <Line data={trendData} options={chartOptions} />
                      )}
                    </div>
                  </motion.div>

                  {/* Financial Breakdown */}
                  <motion.div
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.1 }}
                    className="bg-brand-surface border border-border rounded-[24px] p-6 shadow-sm flex flex-col"
                  >
                    <div className="flex items-center gap-3 mb-6">
                      <div className="w-1.5 h-6 bg-brand-neonpurple rounded-full" />
                      <h3 className="text-sm font-rajdhani font-black uppercase text-main tracking-widest">
                        Financial Breakdown
                      </h3>
                    </div>
                    <div className="space-y-4 flex-1">
                      {[
                        { label: "Total Revenue", value: totalRevenue, color: "bg-brand-neonblue", pct: 100 },
                        { label: "COGS", value: totalCOGS, color: "bg-brand-crimson", pct: totalRevenue > 0 ? (totalCOGS / totalRevenue) * 100 : 0 },
                        { label: "Expenses", value: totalExpenses, color: "bg-amber-500", pct: totalRevenue > 0 ? (totalExpenses / totalRevenue) * 100 : 0 },
                        { label: "Net Income", value: netIncome, color: netIncome >= 0 ? "bg-emerald-500" : "bg-red-500", pct: totalRevenue > 0 ? Math.abs((netIncome / totalRevenue) * 100) : 0 },
                      ].map((row, i) => (
                        <div key={i} className="p-4 bg-brand-bgbase/40 border border-border rounded-2xl">
                          <div className="flex justify-between mb-2">
                            <p className="text-[10px] font-black text-muted uppercase tracking-[2px]">{row.label}</p>
                            <p className={`text-sm font-rajdhani font-black ${row.value < 0 ? "text-brand-crimson" : "text-main"}`}>
                              ₱{Math.abs(row.value).toLocaleString()}
                            </p>
                          </div>
                          <div className="h-1.5 bg-border rounded-full overflow-hidden">
                            <div
                              className={`h-full rounded-full ${row.color} transition-all duration-700`}
                              style={{ width: `${Math.min(100, Math.abs(row.pct)).toFixed(1)}%` }}
                            />
                          </div>
                          <p className="text-[9px] font-black text-muted mt-1 uppercase tracking-widest text-right">
                            {Math.abs(row.pct).toFixed(1)}% of Revenue
                          </p>
                        </div>
                      ))}
                    </div>
                  </motion.div>
                </div>

                {/* Monthly History Table */}
                <motion.div
                  initial={{ opacity: 0, scale: 0.98 }}
                  animate={{ opacity: 1, scale: 1 }}
                  transition={{ delay: 0.2 }}
                  className="bg-brand-surface border border-border rounded-[24px] overflow-hidden shadow-sm mb-6"
                >
                  <div className="p-6 border-b border-border flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-1.5 h-6 bg-green-500 rounded-full" />
                      <h3 className="text-sm font-rajdhani font-black uppercase text-main tracking-widest">
                        Monthly History
                      </h3>
                    </div>
                    <span className="text-[10px] font-black text-muted uppercase tracking-widest">
                      Branch Actuals — Last 90 Days
                    </span>
                  </div>
                  <div className="overflow-x-auto custom-scrollbar">
                    <table className="w-full text-left min-w-[600px]">
                      <thead>
                        <tr className="bg-brand-bgbase/50 text-[9px] font-black text-main/30 uppercase tracking-[2px]">
                          <th className="px-6 py-4">Month</th>
                          <th className="px-6 py-4">Total Revenue</th>
                          <th className="px-6 py-4">Total Expenses</th>
                          <th className="px-6 py-4">Net Profit</th>
                          <th className="px-6 py-4 text-right">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/40">
                        {quarterlyRows.length === 0 ? (
                          <tr>
                            <td colSpan={5} className="px-6 py-12 text-center text-[10px] font-black uppercase tracking-[3px] text-muted/40">
                              No data for the selected period
                            </td>
                          </tr>
                        ) : (
                          quarterlyRows.map((row, i) => (
                            <tr key={i} className="hover:bg-white/5 transition-colors">
                              <td className="px-6 py-4 font-bold text-main">{row.period}</td>
                              <td className="px-6 py-4 text-[13px] font-rajdhani font-black text-green-400">
                                ₱{row.revenue.toLocaleString()}
                              </td>
                              <td className="px-6 py-4 text-[13px] font-rajdhani font-black text-muted">
                                ₱{row.expenses.toLocaleString()}
                              </td>
                              <td className={`px-6 py-4 text-[13px] font-rajdhani font-black ${row.profit >= 0 ? "text-brand-neonblue" : "text-brand-crimson"}`}>
                                {row.profit < 0 ? "-" : ""}₱{Math.abs(row.profit).toLocaleString()}
                              </td>
                              <td className="px-6 py-4 text-right">
                                <span className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-widest ${
                                  row.profit >= 0
                                    ? "bg-green-500/10 text-green-500"
                                    : "bg-brand-crimson/10 text-brand-crimson"
                                }`}>
                                  {row.profit >= 0 ? "Profit" : "Loss"}
                                </span>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </motion.div>
              </>
            )}

          </div>
        </div>
      </main>
    </div>
  );
}
