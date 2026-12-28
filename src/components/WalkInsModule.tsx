'use client';

import React, { useEffect, useState } from 'react';
import {
  UserRoundSearch,
  Wallet,
  UserPlus,
  Download,
  CheckCircle2,
  AlertTriangle,
  X,
} from 'lucide-react';
import { formatDateDisplay, formatPKR, todayISO } from '@/lib/constants';
import { erpFetch } from '@/lib/offline-sqlite';
import { exportTableToPDF } from '@/lib/export-utils';

interface WalkInsModuleProps {
  companyName: string;
  companyPhone: string;
  companyLocation: string;
  onDataChanged?: () => void;
}

export default function WalkInsModule({
  companyName,
  companyPhone,
  companyLocation,
  onDataChanged,
}: WalkInsModuleProps) {
  const [entries, setEntries] = useState<any[]>([]);
  const [showOnlyDue, setShowOnlyDue] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Collect walk-in due modal
  const [payTarget, setPayTarget] = useState<any | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'Cash' | 'Bank'>('Cash');
  const [payDate, setPayDate] = useState(todayISO());
  const [payRemarks, setPayRemarks] = useState('');

  // Convert walk-in to regular customer modal
  const [convertTarget, setConvertTarget] = useState<any | null>(null);
  const [convertName, setConvertName] = useState('');
  const [convertPhone, setConvertPhone] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const url = showOnlyDue
        ? '/api/roznamcha?onlyWalkInDue=1'
        : '/api/roznamcha?customerType=Walk-in';
      const res = await erpFetch<{ entries: any[] }>(url);
      setEntries(res.data.entries || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load walk-in records');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [showOnlyDue]);

  const totalOutstanding = entries.reduce((s, e) => s + Number(e.remaining_due || 0), 0);

  const handleCollectWalkIn = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payTarget) return;
    setError('');
    try {
      await erpFetch('/api/payments', {
        method: 'POST',
        body: {
          partyType: 'Walk-in',
          referenceReceiptId: payTarget.id,
          date: payDate,
          amount: Number(payAmount || 0),
          paymentMethod: payMethod,
          remarks: payRemarks,
        },
        entityType: 'walkin_payment',
      });
      setPayTarget(null);
      setPayAmount('');
      setPayRemarks('');
      setSuccess(`Collected payment for walk-in receipt ${payTarget.receipt_no}!`);
      await loadData();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record payment');
    }
  };

  const handleConvert = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!convertTarget) return;
    setError('');
    try {
      await erpFetch('/api/walkins/convert', {
        method: 'POST',
        body: {
          roznamchaId: convertTarget.id,
          name: convertName,
          phone: convertPhone,
        },
        entityType: 'walkin_convert',
      });
      setConvertTarget(null);
      setSuccess(
        `Converted ${convertTarget.receipt_no} to Regular Customer "${convertName}" without duplicating debt!`
      );
      await loadData();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Conversion failed');
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
            <UserRoundSearch className="w-6 h-6 text-gold-500" />
            Walk-in Customers & Outstanding Report
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Track walk-in receipts separately from Regular Customers. Collect remaining dues or convert to Regular Customer without duplicating debt.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setShowOnlyDue(!showOnlyDue)}
            className="px-3.5 py-2 bg-white border border-slate-300 text-xs font-bold rounded-xl"
          >
            {showOnlyDue ? 'Showing: Outstanding Only' : 'Showing: All Walk-ins'}
          </button>
          <button
            type="button"
            onClick={() =>
              exportTableToPDF({
                title: 'Walk-in Customer Outstanding Report',
                subtitle: `Total Outstanding: ${formatPKR(totalOutstanding)}`,
                columns: ['Receipt', 'Date', 'Walk-in Name', 'Phone', 'Vehicle', 'Net Total', 'Received', 'Remaining Due', 'Status'],
                rows: entries.map((e) => [
                  e.receipt_no,
                  formatDateDisplay(e.date),
                  e.customer_name || 'Walk-in',
                  e.customer_phone || '-',
                  e.vehicle_no,
                  formatPKR(e.receipt_net_total),
                  formatPKR(e.amount_received),
                  formatPKR(e.remaining_due),
                  e.payment_status,
                ]),
                filename: `Walkin-Outstanding-${todayISO()}.pdf`,
                companyName,
                companyPhone,
                companyLocation,
              })
            }
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-navy-800 text-white text-xs font-bold rounded-xl"
          >
            <Download className="w-4 h-4 text-gold-400" /> Export PDF
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 text-xs px-4 py-3 rounded-xl">
          <AlertTriangle className="w-4 h-4" /> {error}
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-3 rounded-xl">
          <CheckCircle2 className="w-4 h-4" /> {success}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="text-xs text-slate-500">Walk-in Receipts Listed</div>
          <div className="text-2xl font-black text-navy-900">{entries.length}</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-red-200">
          <div className="text-xs text-red-700 font-semibold">Total Walk-in Remaining Due</div>
          <div className="text-2xl font-black text-red-600">{formatPKR(totalOutstanding)}</div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
              <tr>
                <th className="px-4 py-3">Receipt / Date</th>
                <th className="px-4 py-3">Walk-in Details</th>
                <th className="px-4 py-3">Vehicle / Material</th>
                <th className="px-4 py-3 text-right">Net Total</th>
                <th className="px-4 py-3 text-right">Received</th>
                <th className="px-4 py-3 text-right">Remaining Due</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Loading walk-in records...
                  </td>
                </tr>
              ) : entries.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No walk-in outstanding balances!
                  </td>
                </tr>
              ) : (
                entries.map((e) => (
                  <tr key={e.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-bold text-navy-900">{e.receipt_no}</div>
                      <div className="text-[11px] text-slate-500">{formatDateDisplay(e.date)}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-bold">{e.customer_name || 'Walk-in Customer'}</div>
                      <div className="text-[11px] text-slate-500">{e.customer_phone || 'No phone'}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div>{e.vehicle_no} • {e.material_name}</div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">{formatPKR(e.receipt_net_total)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700 font-semibold">{formatPKR(e.amount_received)}</td>
                    <td className="px-4 py-3 text-right font-black text-red-600">{formatPKR(e.remaining_due)}</td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <div className="inline-flex gap-1.5">
                        {Number(e.remaining_due) > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayTarget(e);
                              setPayAmount(String(e.remaining_due));
                            }}
                            className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg inline-flex items-center gap-1"
                          >
                            <Wallet className="w-3.5 h-3.5" /> Collect
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setConvertTarget(e);
                            setConvertName(e.customer_name === 'Walk-in Customer' ? '' : e.customer_name || '');
                            setConvertPhone(e.customer_phone || '');
                          }}
                          className="px-2.5 py-1.5 bg-navy-50 hover:bg-navy-100 text-navy-800 font-bold rounded-lg inline-flex items-center gap-1"
                        >
                          <UserPlus className="w-3.5 h-3.5" /> Convert
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Collect Walk-in Payment Modal */}
      {payTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form onSubmit={handleCollectWalkIn} className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-emerald-700 text-white px-5 py-3.5 flex items-center justify-between">
              <h3 className="font-bold text-sm">Collect Walk-in Due — {payTarget.receipt_no}</h3>
              <button type="button" onClick={() => setPayTarget(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-xs font-bold text-red-800">
                Remaining Due on {payTarget.receipt_no}: {formatPKR(payTarget.remaining_due)}
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Date</label>
                <input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-xl" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Amount Received (Rs.) *</label>
                <input type="number" required min="1" step="any" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="w-full px-3 py-2 text-sm font-bold border-2 border-emerald-400 rounded-xl" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Method</label>
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as 'Cash' | 'Bank')} className="w-full px-3 py-2 text-sm border rounded-xl">
                  <option value="Cash">Cash</option>
                  <option value="Bank">Bank</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Remarks</label>
                <input type="text" value={payRemarks} onChange={(e) => setPayRemarks(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-xl" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setPayTarget(null)} className="px-4 py-2 text-xs font-bold rounded-xl border">Cancel</button>
                <button type="submit" className="px-5 py-2 bg-emerald-600 text-white text-xs font-bold rounded-xl">Record Payment</button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Convert Walk-in to Regular Customer Modal */}
      {convertTarget && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form onSubmit={handleConvert} className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-navy-800 text-white px-5 py-3.5 flex items-center justify-between">
              <h3 className="font-bold text-sm">Convert to Regular Customer</h3>
              <button type="button" onClick={() => setConvertTarget(null)}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <p className="text-xs text-slate-600">
                Moves receipt <strong>{convertTarget.receipt_no}</strong> (Due: {formatPKR(convertTarget.remaining_due)}) into a permanent Regular Customer ledger without duplicating debt.
              </p>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Customer Full Name *</label>
                <input type="text" required value={convertName} onChange={(e) => setConvertName(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-xl" />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number</label>
                <input type="text" value={convertPhone} onChange={(e) => setConvertPhone(e.target.value)} className="w-full px-3 py-2 text-sm border rounded-xl" />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setConvertTarget(null)} className="px-4 py-2 text-xs font-bold rounded-xl border">Cancel</button>
                <button type="submit" className="px-5 py-2 bg-navy-800 text-white text-xs font-bold rounded-xl">Convert Customer</button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
