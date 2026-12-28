'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  Users,
  Plus,
  Search,
  Wallet,
  FileText,
  Download,
  CheckCircle2,
  AlertTriangle,
  X,
  ArrowLeft,
  Pencil,
  Trash2,
} from 'lucide-react';
import { formatDateDisplay, formatPKR, todayISO } from '@/lib/constants';
import { erpFetch } from '@/lib/offline-sqlite';
import { exportTableToPDF } from '@/lib/export-utils';

interface CustomersModuleProps {
  companyName: string;
  companyPhone: string;
  companyLocation: string;
  onDataChanged?: () => void;
}

export default function CustomersModule({
  companyName,
  companyPhone,
  companyLocation,
  onDataChanged,
}: CustomersModuleProps) {
  const [customers, setCustomers] = useState<any[]>([]);
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  // Add / Edit customer modal (STRICTLY NO OPENING BALANCE FIELD!)
  const [showAdd, setShowAdd] = useState(false);
  const [editId, setEditId] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newCompany, setNewCompany] = useState('');
  const [newAddress, setNewAddress] = useState('');
  const [newNotes, setNewNotes] = useState('');
  const [initialBalanceType, setInitialBalanceType] = useState<'Settled' | 'Due' | 'Advance'>('Settled');
  const [initialBalanceAmount, setInitialBalanceAmount] = useState('');

  // Customer Ledger detail view
  const [selectedLedger, setSelectedLedger] = useState<any | null>(null);

  // Collect Payment modal
  const [payModalCustomer, setPayModalCustomer] = useState<any | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<'Cash' | 'Bank'>('Cash');
  const [payBankId, setPayBankId] = useState('');
  const [payDate, setPayDate] = useState(todayISO());
  const [payRemarks, setPayRemarks] = useState('');
  const [submittingPay, setSubmittingPay] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [cRes, bRes] = await Promise.all([
        erpFetch<{ customers: any[] }>('/api/customers'),
        erpFetch<{ bankAccounts: any[] }>('/api/parties?type=bank_accounts'),
      ]);
      setCustomers(cRes.data.customers || []);
      setBankAccounts(bRes.data.bankAccounts || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customers');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const openLedger = async (id: string) => {
    try {
      const res = await erpFetch<any>(`/api/customers?id=${id}`);
      setSelectedLedger(res.data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load customer ledger');
    }
  };

  const handleAddCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      await erpFetch('/api/customers', {
        method: editId ? 'PUT' : 'POST',
        body: {
          ...(editId ? { id: editId } : {}),
          name: newName,
          phone: newPhone,
          company: newCompany,
          address: newAddress,
          notes: newNotes,
          ...(!editId
            ? {
                initialBalanceType,
                initialBalanceAmount:
                  initialBalanceType === 'Settled' ? 0 : Number(initialBalanceAmount || 0),
              }
            : {}),
        },
        entityType: 'customer',
      });
      setShowAdd(false);
      setEditId(null);
      setNewName('');
      setNewPhone('');
      setNewCompany('');
      setNewAddress('');
      setNewNotes('');
      setInitialBalanceType('Settled');
      setInitialBalanceAmount('');
      setSuccess(
        editId
          ? 'Customer updated!'
          : initialBalanceType === 'Due' && Number(initialBalanceAmount) > 0
          ? `Regular customer created with Due: ${formatPKR(Number(initialBalanceAmount))}!`
          : initialBalanceType === 'Advance' && Number(initialBalanceAmount) > 0
          ? `Regular customer created with Advance: ${formatPKR(Number(initialBalanceAmount))}!`
          : 'Regular customer created (Settled).'
      );
      await loadData();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save customer');
    }
  };

  const handleDeleteCustomer = async (c: any) => {
    if (!window.confirm(`Delete customer "${c.name}"?`)) return;
    setError('');
    try {
      await erpFetch(`/api/customers?id=${c.id}`, { method: 'DELETE', entityType: 'customer_delete' });
      setSuccess(`Customer "${c.name}" deleted.`);
      await loadData();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete customer');
    }
  };

  const handleCollectPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!payModalCustomer) return;
    setError('');
    setSubmittingPay(true);
    try {
      const res = await erpFetch<any>('/api/payments', {
        method: 'POST',
        body: {
          partyType: 'Customer',
          customerId: payModalCustomer.id,
          date: payDate,
          amount: Number(payAmount || 0),
          paymentMethod: payMethod,
          bankAccountId: payMethod === 'Bank' ? payBankId || null : null,
          remarks: payRemarks,
        },
        entityType: 'customer_payment',
      });
      setPayModalCustomer(null);
      setPayAmount('');
      setPayRemarks('');
      setSuccess(
        res.offlineQueued
          ? 'Payment saved offline & queued for sync!'
          : `Payment ${res.data?.payment?.voucher_no || ''} collected & ledger updated!`
      );
      await loadData();
      if (selectedLedger && selectedLedger.customer.id === payModalCustomer.id) {
        await openLedger(payModalCustomer.id);
      }
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to collect payment');
    } finally {
      setSubmittingPay(false);
    }
  };

  const filtered = useMemo(() => {
    return customers.filter((c) => {
      if (statusFilter && c.status !== statusFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        if (
          !String(c.name).toLowerCase().includes(q) &&
          !String(c.phone || '').toLowerCase().includes(q)
        ) {
          return false;
        }
      }
      return true;
    });
  }, [customers, search, statusFilter]);

  const totalDue = customers.reduce((s, c) => s + Number(c.dueAmount || 0), 0);
  const totalAdv = customers.reduce((s, c) => s + Number(c.advanceAmount || 0), 0);

  if (selectedLedger) {
    const { customer, summary, roznamchaEntries, payments } = selectedLedger;
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSelectedLedger(null)}
              className="p-2 rounded-xl bg-white border border-slate-300 hover:bg-slate-50"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div>
              <h1 className="text-xl font-extrabold text-navy-900">{customer.name}</h1>
              <p className="text-xs text-slate-500">
                {customer.phone || 'No phone'} • {customer.address || 'Regular Customer Account'}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setPayModalCustomer(customer);
                setPayAmount(summary.dueAmount > 0 ? String(summary.dueAmount) : '');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl shadow-sm"
            >
              <Wallet className="w-4 h-4" /> Collect Payment
            </button>
            <button
              type="button"
              onClick={() =>
                exportTableToPDF({
                  title: `Customer Statement — ${customer.name}`,
                  subtitle: `Status: ${summary.status} | Due: ${formatPKR(summary.dueAmount)} | Advance: ${formatPKR(summary.advanceAmount)}`,
                  columns: ['Date', 'Receipt No', 'Vehicle', 'Material', 'Expenses Billed', 'Net Total', 'Received', 'Due', 'Status'],
                  rows: roznamchaEntries.map((r: any) => [
                    formatDateDisplay(r.date),
                    r.receipt_no,
                    r.vehicle_no,
                    `${r.material_name} (${r.quantity_tons}T)`,
                    formatPKR(r.total_chargeable_expenses),
                    formatPKR(r.receipt_net_total),
                    formatPKR(r.amount_received),
                    formatPKR(r.remaining_due),
                    r.payment_status,
                  ]),
                  filename: `Statement-${customer.name}-${todayISO()}.pdf`,
                  companyName,
                  companyPhone,
                  companyLocation,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 bg-navy-800 hover:bg-navy-700 text-white text-xs font-bold rounded-xl"
            >
              <Download className="w-4 h-4 text-gold-400" /> Statement PDF
            </button>
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="bg-white p-4 rounded-2xl border border-slate-200">
            <div className="text-xs text-slate-500">Total Charges</div>
            <div className="text-lg font-extrabold text-navy-900">{formatPKR(summary.totalCharges)}</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200">
            <div className="text-xs text-slate-500">Expenses Billed</div>
            <div className="text-lg font-extrabold text-amber-700">{formatPKR(summary.totalExpensesBilled)}</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-slate-200">
            <div className="text-xs text-slate-500">Total Payments</div>
            <div className="text-lg font-extrabold text-emerald-700">{formatPKR(summary.totalPayments)}</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-red-200 bg-red-50/40">
            <div className="text-xs text-red-700 font-semibold">Current Due</div>
            <div className="text-lg font-black text-red-700">{formatPKR(summary.dueAmount)}</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border border-emerald-200 bg-emerald-50/40">
            <div className="text-xs text-emerald-700 font-semibold">Advance / Status</div>
            <div className="text-lg font-black text-emerald-700">
              {summary.advanceAmount > 0 ? formatPKR(summary.advanceAmount) : summary.status}
            </div>
          </div>
        </div>

        {/* Invoices / Roznamcha History */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 font-bold text-sm text-navy-900">
            Billed Receipts ({roznamchaEntries.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
                <tr>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Receipt</th>
                  <th className="px-3 py-2.5">Vehicle / Material</th>
                  <th className="px-3 py-2.5 text-right">Net Total</th>
                  <th className="px-3 py-2.5 text-right">Received</th>
                  <th className="px-3 py-2.5 text-right">Remaining Due</th>
                  <th className="px-3 py-2.5 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {roznamchaEntries.map((r: any) => (
                  <tr key={r.id}>
                    <td className="px-3 py-2">{formatDateDisplay(r.date)}</td>
                    <td className="px-3 py-2 font-bold text-navy-900">{r.receipt_no}</td>
                    <td className="px-3 py-2">
                      {r.vehicle_no} — {r.material_name} ({r.quantity_tons}T)
                    </td>
                    <td className="px-3 py-2 text-right font-bold">{formatPKR(r.receipt_net_total)}</td>
                    <td className="px-3 py-2 text-right text-emerald-700 font-semibold">{formatPKR(r.amount_received)}</td>
                    <td className="px-3 py-2 text-right text-red-600 font-bold">{formatPKR(r.remaining_due)}</td>
                    <td className="px-3 py-2 text-center">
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
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Payment Receipts History */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 font-bold text-sm text-navy-900">
            Subsequent Payment Receipts ({payments.length})
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
                <tr>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-3 py-2.5">Voucher No</th>
                  <th className="px-3 py-2.5">Method</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                  <th className="px-3 py-2.5">Remarks</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {payments.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-6 text-center text-slate-400">
                      No separate payment vouchers recorded yet.
                    </td>
                  </tr>
                ) : (
                  payments.map((p: any) => (
                    <tr key={p.id}>
                      <td className="px-3 py-2">{formatDateDisplay(p.date)}</td>
                      <td className="px-3 py-2 font-bold text-navy-900">{p.voucher_no}</td>
                      <td className="px-3 py-2">{p.payment_method}</td>
                      <td className="px-3 py-2 text-right font-extrabold text-emerald-700">{formatPKR(p.amount)}</td>
                      <td className="px-3 py-2 text-slate-500">{p.remarks || '—'}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* Collect Payment Modal */}
        {payModalCustomer && (
          <CollectPaymentModal
            customer={payModalCustomer}
            bankAccounts={bankAccounts}
            payAmount={payAmount}
            setPayAmount={setPayAmount}
            payMethod={payMethod}
            setPayMethod={setPayMethod}
            payBankId={payBankId}
            setPayBankId={setPayBankId}
            payDate={payDate}
            setPayDate={setPayDate}
            payRemarks={payRemarks}
            setPayRemarks={setPayRemarks}
            submitting={submittingPay}
            onClose={() => setPayModalCustomer(null)}
            onSubmit={handleCollectPayment}
          />
        )}
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
            <Users className="w-6 h-6 text-gold-500" />
            Regular Customers & Ledgers
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Balances calculated strictly from actual transactions (No Opening Balance). Status: Advance, Due, or Settled.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAdd(true)}
          className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-navy-800 hover:bg-navy-700 text-white text-xs font-bold rounded-xl shadow-sm"
        >
          <Plus className="w-4 h-4 text-gold-400" /> Add Regular Customer
        </button>
      </div>

      {error && (
        <div className="flex items-center gap-2 bg-red-50 border border-red-200 text-red-700 text-xs px-4 py-3 rounded-xl">
          <AlertTriangle className="w-4 h-4 shrink-0" /> {error}
        </div>
      )}
      {success && (
        <div className="flex items-center gap-2 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-3 rounded-xl">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {success}
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="bg-white p-4 rounded-2xl border border-slate-200">
          <div className="text-xs text-slate-500">Registered Regular Customers</div>
          <div className="text-2xl font-black text-navy-900">{customers.length}</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-red-200">
          <div className="text-xs text-red-700 font-semibold">Total Customer Due (Receivable)</div>
          <div className="text-2xl font-black text-red-600">{formatPKR(totalDue)}</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border border-emerald-200">
          <div className="text-xs text-emerald-700 font-semibold">Total Customer Advances (Liability)</div>
          <div className="text-2xl font-black text-emerald-700">{formatPKR(totalAdv)}</div>
        </div>
      </div>

      {/* Filters & Table */}
      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden shadow-sm">
        <div className="p-4 border-b border-slate-200 flex flex-wrap gap-2 items-center justify-between">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search customer name or phone..."
              className="w-full pl-9 pr-3 py-2 text-xs border border-slate-300 rounded-xl"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 text-xs border border-slate-300 rounded-xl"
          >
            <option value="">All Statuses</option>
            <option value="Due">Due</option>
            <option value="Advance">Advance</option>
            <option value="Settled">Settled</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
              <tr>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3 text-right">Total Charges</th>
                <th className="px-4 py-3 text-right">Total Payments</th>
                <th className="px-4 py-3 text-right">Due</th>
                <th className="px-4 py-3 text-right">Advance</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    Loading customers...
                  </td>
                </tr>
              ) : filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-slate-400">
                    No customers found. Add your first regular customer above.
                  </td>
                </tr>
              ) : (
                filtered.map((c) => (
                  <tr key={c.id} className="hover:bg-slate-50/80">
                    <td className="px-4 py-3">
                      <div className="font-bold text-navy-900">{c.name}</div>
                      <div className="text-[11px] text-slate-500">
                        {c.phone || 'No phone'} {c.company ? `• ${c.company}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold">{formatPKR(c.totalCharges)}</td>
                    <td className="px-4 py-3 text-right text-emerald-700 font-semibold">{formatPKR(c.totalPayments)}</td>
                    <td className="px-4 py-3 text-right font-extrabold text-red-600">{formatPKR(c.dueAmount)}</td>
                    <td className="px-4 py-3 text-right font-extrabold text-emerald-700">{formatPKR(c.advanceAmount)}</td>
                    <td className="px-4 py-3 text-center">
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                          c.status === 'Due'
                            ? 'bg-red-100 text-red-700'
                            : c.status === 'Advance'
                            ? 'bg-emerald-100 text-emerald-800'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {c.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-center whitespace-nowrap">
                      <div className="inline-flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => openLedger(c.id)}
                          className="px-2.5 py-1.5 bg-navy-50 hover:bg-navy-100 text-navy-800 font-bold rounded-lg inline-flex items-center gap-1"
                        >
                          <FileText className="w-3.5 h-3.5" /> Ledger
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setPayModalCustomer(c);
                            setPayAmount(c.dueAmount > 0 ? String(c.dueAmount) : '');
                          }}
                          className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-lg inline-flex items-center gap-1"
                        >
                          <Wallet className="w-3.5 h-3.5" /> Collect
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setEditId(c.id);
                            setNewName(c.name || '');
                            setNewPhone(c.phone || '');
                            setNewCompany(c.company || '');
                            setNewAddress(c.address || '');
                            setNewNotes(c.notes || '');
                            setShowAdd(true);
                          }}
                          className="p-1.5 bg-amber-50 hover:bg-amber-100 text-amber-700 rounded-lg"
                          title="Edit Customer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteCustomer(c)}
                          className="p-1.5 bg-red-50 hover:bg-red-100 text-red-600 rounded-lg"
                          title="Delete Customer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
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

      {/* Add Customer Modal (ZERO Opening Balance!) */}
      {showAdd && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
          <form onSubmit={handleAddCustomer} className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
            <div className="bg-navy-800 text-white px-5 py-3.5 flex items-center justify-between">
              <h3 className="font-bold text-sm">{editId ? 'Edit Regular Customer' : 'Add Regular Customer'}</h3>
              <button type="button" onClick={() => { setShowAdd(false); setEditId(null); }}>
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Customer Name *</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Ahmed Ali"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Phone Number</label>
                <input
                  type="text"
                  value={newPhone}
                  onChange={(e) => setNewPhone(e.target.value)}
                  placeholder="03XX-XXXXXXX"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Company / Contractor</label>
                <input
                  type="text"
                  value={newCompany}
                  onChange={(e) => setNewCompany(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Address</label>
                <input
                  type="text"
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="Winder, Balochistan"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Notes</label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
              {!editId && (
                <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 space-y-2.5">
                  <label className="block text-xs font-bold text-navy-900">
                    Customer Balance (Due or Advance Money)
                  </label>
                  <div className="grid grid-cols-3 gap-1.5">
                    {(['Settled', 'Due', 'Advance'] as const).map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => {
                          setInitialBalanceType(t);
                          if (t === 'Settled') setInitialBalanceAmount('');
                        }}
                        className={`py-2 text-xs font-bold rounded-lg border transition ${
                          initialBalanceType === t
                            ? t === 'Due'
                              ? 'bg-red-600 text-white border-red-600'
                              : t === 'Advance'
                              ? 'bg-emerald-600 text-white border-emerald-600'
                              : 'bg-navy-800 text-white border-navy-800'
                            : 'bg-white text-slate-700 border-slate-200'
                        }`}
                      >
                        {t === 'Settled' ? 'Settled (0)' : t === 'Due' ? 'Due Money' : 'Advance'}
                      </button>
                    ))}
                  </div>
                  {initialBalanceType !== 'Settled' && (
                    <div>
                      <label className="block text-xs font-bold text-slate-700 mb-1">
                        {initialBalanceType === 'Due'
                          ? 'Due Amount (Customer Owes You — Rs.) *'
                          : 'Advance Amount (Customer Paid in Advance — Rs.) *'}
                      </label>
                      <input
                        type="number"
                        required
                        min="1"
                        step="any"
                        value={initialBalanceAmount}
                        onChange={(e) => setInitialBalanceAmount(e.target.value)}
                        placeholder="Enter amount in Rs."
                        className="w-full px-3 py-2 text-sm font-extrabold border-2 border-navy-300 rounded-xl bg-white"
                      />
                    </div>
                  )}
                </div>
              )}
              <div className="pt-2 flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdd(false)}
                  className="px-4 py-2 text-xs font-bold rounded-xl border border-slate-300"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 bg-navy-800 text-white text-xs font-bold rounded-xl"
                >
                  Save Customer
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Collect Payment Modal */}
      {payModalCustomer && (
        <CollectPaymentModal
          customer={payModalCustomer}
          bankAccounts={bankAccounts}
          payAmount={payAmount}
          setPayAmount={setPayAmount}
          payMethod={payMethod}
          setPayMethod={setPayMethod}
          payBankId={payBankId}
          setPayBankId={setPayBankId}
          payDate={payDate}
          setPayDate={setPayDate}
          payRemarks={payRemarks}
          setPayRemarks={setPayRemarks}
          submitting={submittingPay}
          onClose={() => setPayModalCustomer(null)}
          onSubmit={handleCollectPayment}
        />
      )}
    </div>
  );
}

function CollectPaymentModal({
  customer,
  bankAccounts,
  payAmount,
  setPayAmount,
  payMethod,
  setPayMethod,
  payBankId,
  setPayBankId,
  payDate,
  setPayDate,
  payRemarks,
  setPayRemarks,
  submitting,
  onClose,
  onSubmit,
}: any) {
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4">
      <form onSubmit={onSubmit} className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden">
        <div className="bg-emerald-700 text-white px-5 py-3.5 flex items-center justify-between">
          <div>
            <h3 className="font-bold text-sm">Collect Customer Payment</h3>
            <p className="text-[11px] text-emerald-100">{customer.name}</p>
          </div>
          <button type="button" onClick={onClose}>
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="p-5 space-y-3">
          {Number(customer.dueAmount || 0) > 0 && (
            <div className="bg-red-50 border border-red-200 rounded-xl px-3 py-2 text-xs text-red-800 font-bold">
              Current Outstanding Due: {formatPKR(customer.dueAmount)}
            </div>
          )}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Payment Date *</label>
            <input
              type="date"
              required
              value={payDate}
              onChange={(e) => setPayDate(e.target.value)}
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Amount Received (Rs.) *</label>
            <input
              type="number"
              required
              min="1"
              step="any"
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              placeholder="Enter amount collected"
              className="w-full px-3 py-2 text-sm font-extrabold border-2 border-emerald-400 rounded-xl"
            />
            <p className="text-[10px] text-slate-500 mt-1">
              Automatically allocated across unpaid receipts. Any excess is recorded as Customer Advance (Liability).
            </p>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Payment Method *</label>
            <div className="grid grid-cols-2 gap-2">
              {(['Cash', 'Bank'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPayMethod(m)}
                  className={`py-2 text-xs font-bold rounded-xl border-2 ${
                    payMethod === m ? 'bg-navy-800 text-white border-navy-800' : 'bg-white text-slate-700 border-slate-200'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          {payMethod === 'Bank' && (
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Bank Account</label>
              <select
                value={payBankId}
                onChange={(e) => setPayBankId(e.target.value)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              >
                <option value="">— Select Bank —</option>
                {bankAccounts.map((b: any) => (
                  <option key={b.id} value={b.id}>
                    {b.bank_name} — {b.account_title}
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Remarks</label>
            <input
              type="text"
              value={payRemarks}
              onChange={(e) => setPayRemarks(e.target.value)}
              placeholder="Reference / cheque / notes"
              className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
            />
          </div>
          <div className="pt-2 flex justify-end gap-2">
            <button type="button" onClick={onClose} className="px-4 py-2 text-xs font-bold rounded-xl border">
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl disabled:opacity-60"
            >
              {submitting ? 'Saving...' : 'Save Payment'}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
