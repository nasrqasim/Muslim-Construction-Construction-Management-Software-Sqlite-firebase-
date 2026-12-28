'use client';

import React, { useEffect, useState } from 'react';
import {
  TrendingUp,
  Truck,
  Wallet,
  Landmark,
  Users,
  AlertCircle,
  ClipboardList,
  ArrowUpRight,
  Printer,
  RefreshCw,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from 'recharts';
import { formatDateDisplay, formatPKR, type ModuleId } from '@/lib/constants';
import { erpFetch } from '@/lib/offline-sqlite';

interface DashboardModuleProps {
  logoUrl: string;
  companyName: string;
  companyPhone: string;
  onNavigate: (mod: ModuleId) => void;
}

export default function DashboardModule({
  logoUrl,
  companyName,
  companyPhone,
  onNavigate,
}: DashboardModuleProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = async () => {
    setLoading(true);
    try {
      const res = await erpFetch<any>('/api/reports?type=dashboard');
      setData(res.data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  if (loading && !data) {
    return (
      <div className="p-8 text-center text-slate-400 text-sm">Loading ERP Dashboard...</div>
    );
  }

  const kpis = [
    {
      label: "Today's Billed (Roznamcha)",
      value: formatPKR(data?.today?.billed || 0),
      sub: `${data?.today?.trips || 0} trips today`,
      icon: ClipboardList,
      accent: 'border-l-navy-800',
      iconBg: 'bg-navy-50 text-navy-800',
    },
    {
      label: 'Cash in Hand',
      value: formatPKR(data?.cashBalance || 0),
      sub: 'Live Cash Book balance',
      icon: Wallet,
      accent: 'border-l-emerald-600',
      iconBg: 'bg-emerald-50 text-emerald-700',
    },
    {
      label: 'Bank Balance',
      value: formatPKR(data?.bankBalance || 0),
      sub: 'All bank accounts combined',
      icon: Landmark,
      accent: 'border-l-blue-600',
      iconBg: 'bg-blue-50 text-blue-700',
    },
    {
      label: 'Customer Receivables (Due)',
      value: formatPKR(data?.receivableBalance || 0),
      sub: `Walk-in Due: ${formatPKR(data?.walkInOutstanding?.total_due || 0)}`,
      icon: AlertCircle,
      accent: 'border-l-red-600',
      iconBg: 'bg-red-50 text-red-600',
    },
    {
      label: 'Customer Advances (Liability)',
      value: formatPKR(data?.advanceLiability || 0),
      sub: 'Not counted as revenue',
      icon: Users,
      accent: 'border-l-gold-500',
      iconBg: 'bg-gold-50 text-gold-700',
    },
    {
      label: 'Net Profit (P&L)',
      value: formatPKR(data?.netProfit || 0),
      sub: `Income ${formatPKR(data?.totalIncome || 0)}`,
      icon: TrendingUp,
      accent: 'border-l-emerald-700',
      iconBg: 'bg-emerald-50 text-emerald-800',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Brand Welcome Banner */}
      <div className="bg-gradient-to-r from-navy-900 via-navy-800 to-navy-700 text-white rounded-2xl p-4 sm:p-6 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-white p-1 shrink-0 shadow">
            <img src={logoUrl} alt={companyName} className="w-full h-full object-contain rounded-xl" />
          </div>
          <div>
            <h1 className="text-lg sm:text-2xl font-black tracking-wide">{companyName}</h1>
            <p className="text-xs sm:text-sm text-navy-200">
              Winder, Balochistan, Pakistan • Contact: <span className="text-gold-400 font-bold">{companyPhone}</span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => onNavigate('roznamcha')}
            className="px-4 py-2.5 bg-gold-400 hover:bg-gold-500 text-navy-950 font-extrabold text-xs rounded-xl shadow flex items-center gap-1.5"
          >
            <Printer className="w-4 h-4" /> New Daily Roznamcha
          </button>
          <button
            type="button"
            onClick={() => onNavigate('customers')}
            className="px-4 py-2.5 bg-white/15 hover:bg-white/25 text-white font-bold text-xs rounded-xl flex items-center gap-1.5"
          >
            <Wallet className="w-4 h-4 text-gold-400" /> Collect Payment
          </button>
          <button
            type="button"
            onClick={loadDashboard}
            className="p-2.5 bg-white/10 hover:bg-white/20 text-white rounded-xl"
            title="Refresh Dashboard"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
        {kpis.map((kpi) => {
          const Icon = kpi.icon;
          return (
            <div
              key={kpi.label}
              className={`bg-white rounded-2xl p-4 shadow-sm border border-slate-200 border-l-4 ${kpi.accent} flex items-start justify-between gap-3`}
            >
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-500 truncate">{kpi.label}</div>
                <div className="text-xl sm:text-2xl font-black text-navy-900 mt-1">{kpi.value}</div>
                <div className="text-[11px] text-slate-500 mt-1">{kpi.sub}</div>
              </div>
              <div className={`p-2.5 rounded-xl shrink-0 ${kpi.iconBg}`}>
                <Icon className="w-5 h-5" />
              </div>
            </div>
          );
        })}
      </div>

      {/* Chart + Quick Operational Stats */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-extrabold text-navy-900 text-sm sm:text-base">
              Daily Roznamcha Trend (Billed vs Expenses)
            </h2>
            <span className="text-xs text-slate-500">Last 14 active days</span>
          </div>
          <div className="h-64 w-full">
            {data?.dailyTrend?.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.dailyTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} />
                  <YAxis tick={{ fontSize: 10 }} />
                  <Tooltip formatter={(v: any) => formatPKR(Number(v))} />
                  <Legend wrapperStyle={{ fontSize: 11 }} />
                  <Bar dataKey="revenue" name="Net Billed" fill="#0F2544" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="expenses" name="Expenses" fill="#F5B82E" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Save your first Daily Roznamcha entry to view live charts.
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-3">
          <h2 className="font-extrabold text-navy-900 text-sm sm:text-base">Quick Modules</h2>
          <div className="grid grid-cols-2 gap-2.5">
            {(
              [
                { id: 'roznamcha', label: 'Roznamcha', sub: `${data?.totals?.trips || 0} Trips` },
                { id: 'vehicles', label: 'Vehicles', sub: `${data?.vehicleCount || 0} Dumpers` },
                { id: 'customers', label: 'Customers', sub: `${data?.customerCount || 0} Regular` },
                { id: 'walkins', label: 'Walk-ins', sub: `${data?.walkInOutstanding?.cnt || 0} Due` },
                { id: 'projects', label: 'Road Projects', sub: 'P&L Tracking' },
                { id: 'blocks', label: 'Block Factory', sub: 'Production & Sales' },
                { id: 'cash-bank', label: 'Cash & Bank', sub: 'Daily Closing' },
                { id: 'reports', label: 'Reports', sub: 'PDF & Excel' },
              ] as Array<{ id: ModuleId; label: string; sub: string }>
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className="p-3 rounded-xl bg-slate-50 hover:bg-navy-50 border border-slate-200 text-left transition group"
              >
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-navy-900">{item.label}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-slate-400 group-hover:text-navy-700" />
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">{item.sub}</div>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Roznamcha Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
          <h2 className="font-extrabold text-navy-900 text-sm flex items-center gap-2">
            <Truck className="w-4 h-4 text-gold-500" /> Recent Daily Roznamcha Entries
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('roznamcha')}
            className="text-xs font-bold text-navy-700 hover:underline"
          >
            View All →
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
              <tr>
                <th className="px-4 py-2.5">Receipt</th>
                <th className="px-4 py-2.5">Date</th>
                <th className="px-4 py-2.5">Vehicle / Driver</th>
                <th className="px-4 py-2.5">Customer</th>
                <th className="px-4 py-2.5 text-right">Net Total</th>
                <th className="px-4 py-2.5 text-right">Received</th>
                <th className="px-4 py-2.5 text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(data?.recentRoznamcha || []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No entries yet. Click &ldquo;New Daily Roznamcha&rdquo; to record your first trip.
                  </td>
                </tr>
              ) : (
                data.recentRoznamcha.map((r: any) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-bold text-navy-900">{r.receipt_no}</td>
                    <td className="px-4 py-2.5">{formatDateDisplay(r.date)}</td>
                    <td className="px-4 py-2.5">
                      {r.vehicle_no} • {r.driver_name}
                    </td>
                    <td className="px-4 py-2.5">
                      {r.customer_name} <span className="text-[10px] text-slate-400">({r.customer_type})</span>
                    </td>
                    <td className="px-4 py-2.5 text-right font-bold">{formatPKR(r.receipt_net_total)}</td>
                    <td className="px-4 py-2.5 text-right text-emerald-700 font-semibold">
                      {formatPKR(r.amount_received)}
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          r.payment_status === 'Due'
                            ? 'bg-red-100 text-red-700'
                            : r.payment_status === 'Advance'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {r.payment_status}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
