'use client';

import React, { useEffect, useState } from 'react';
import {
  Landmark,
  Receipt,
  TrendingUp,
  BookOpen,
  BarChart3,
  Download,
  FileSpreadsheet,
  ArrowLeftRight,
} from 'lucide-react';
import { formatDateDisplay, formatPKR, todayISO } from '@/lib/constants';
import { erpFetch } from '@/lib/offline-sqlite';
import { exportTableToExcel, exportTableToPDF } from '@/lib/export-utils';

interface FinanceProps {
  mode: 'cash-bank' | 'expenses' | 'income' | 'accounts' | 'reports';
  companyName: string;
  companyPhone: string;
  companyLocation: string;
  onDataChanged?: () => void;
}

export default function FinanceReportsModule({
  mode,
  companyName,
  companyPhone,
  companyLocation,
  onDataChanged,
}: FinanceProps) {
  const [cashBook, setCashBook] = useState<any>({ entries: [], closingBalance: 0 });
  const [bankBook, setBankBook] = useState<any>({ entries: [], closingBalance: 0 });
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  const [expenses, setExpenses] = useState<any[]>([]);
  const [incomes, setIncomes] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [statements, setStatements] = useState<any>(null);
  const [reportTab, setReportTab] = useState<string>('pnl');
  const [reportData, setReportData] = useState<any>(null);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [msg, setMsg] = useState('');

  // Forms
  const [bankForm, setBankForm] = useState({ bankName: '', accountTitle: '', accountNumber: '', branch: 'Winder' });
  const [trForm, setTrForm] = useState({ date: todayISO(), transferType: 'CashToBank', fromBankAccountId: '', toBankAccountId: '', amount: '', remarks: '' });
  const [expForm, setExpForm] = useState({ date: todayISO(), category: 'Office & Admin', description: '', amount: '', paymentMethod: 'Cash', projectId: '' });
  const [incForm, setIncForm] = useState({ date: todayISO(), category: 'Road Project Billing', description: '', amount: '', paymentMethod: 'Cash', projectId: '' });

  const load = async () => {
    const q = `${fromDate ? `&fromDate=${fromDate}` : ''}${toDate ? `&toDate=${toDate}` : ''}`;
    if (mode === 'cash-bank') {
      const [cb, bb, ba] = await Promise.all([
        erpFetch<any>(`/api/reports?type=cashbook${q}`),
        erpFetch<any>(`/api/reports?type=bankbook${q}`),
        erpFetch<any>('/api/parties?type=bank_accounts'),
      ]);
      setCashBook(cb.data);
      setBankBook(bb.data);
      setBankAccounts(ba.data.bankAccounts || []);
    } else if (mode === 'expenses') {
      const [eRes, pRes] = await Promise.all([
        erpFetch<any>('/api/operations?type=expenses'),
        erpFetch<any>('/api/parties?type=projects'),
      ]);
      setExpenses(eRes.data.expenses || []);
      setProjects(pRes.data.projects || []);
    } else if (mode === 'income') {
      const [iRes, pRes] = await Promise.all([
        erpFetch<any>('/api/operations?type=incomes'),
        erpFetch<any>('/api/parties?type=projects'),
      ]);
      setIncomes(iRes.data.incomes || []);
      setProjects(pRes.data.projects || []);
    } else if (mode === 'accounts') {
      const st = await erpFetch<any>(`/api/reports?type=accounts${q}`);
      setStatements(st.data);
    } else if (mode === 'reports') {
      const [st, cust, sup, own, veh, drv, walk, dsl, proj] = await Promise.all([
        erpFetch<any>(`/api/reports?type=statements${q}`),
        erpFetch<any>('/api/customers'),
        erpFetch<any>('/api/parties?type=suppliers'),
        erpFetch<any>('/api/parties?type=vehicle_owners'),
        erpFetch<any>('/api/reports?type=vehicle_report'),
        erpFetch<any>('/api/reports?type=driver_report'),
        erpFetch<any>('/api/roznamcha?onlyWalkInDue=1'),
        erpFetch<any>('/api/operations?type=diesel'),
        erpFetch<any>('/api/parties?type=projects'),
      ]);
      setReportData({
        statements: st.data,
        customers: cust.data.customers || [],
        suppliers: sup.data.suppliers || [],
        owners: own.data.vehicleOwners || [],
        vehicles: veh.data.rows || [],
        drivers: drv.data.rows || [],
        walkIns: walk.data.entries || [],
        diesel: dsl.data.records || [],
        projects: proj.data.projects || [],
      });
    }
  };

  useEffect(() => {
    load();
  }, [mode, fromDate, toDate]);

  const notify = (t: string) => {
    setMsg(t);
    setTimeout(() => setMsg(''), 4000);
    onDataChanged?.();
  };

  if (mode === 'cash-bank') {
    return (
      <div className="space-y-6">
        <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
          <Landmark className="w-6 h-6 text-gold-500" /> Cash Book, Bank Accounts & Transfers
        </h1>
        {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-xl">{msg}</div>}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="bg-white p-4 rounded-2xl border-l-4 border-l-emerald-600 border border-slate-200">
            <div className="text-xs text-slate-500">Cash in Hand (Daily Closing)</div>
            <div className="text-2xl font-black text-emerald-700">{formatPKR(cashBook.closingBalance)}</div>
          </div>
          <div className="bg-white p-4 rounded-2xl border-l-4 border-l-navy-800 border border-slate-200">
            <div className="text-xs text-slate-500">Total Bank Balance</div>
            <div className="text-2xl font-black text-navy-900">{formatPKR(bankBook.closingBalance)}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await erpFetch('/api/parties', { method: 'POST', body: { entityType: 'bank_account', ...bankForm }, entityType: 'bank_account' });
              setBankForm({ bankName: '', accountTitle: '', accountNumber: '', branch: 'Winder' });
              notify('Bank account added!');
              load();
            }}
            className="bg-white p-4 rounded-2xl border border-slate-200 space-y-2.5"
          >
            <div className="font-bold text-sm text-navy-900">Add Bank Account (No Opening Balance)</div>
            <div className="grid grid-cols-2 gap-2">
              <input required placeholder="Bank Name (e.g. HBL / Meezan) *" value={bankForm.bankName} onChange={(e) => setBankForm({ ...bankForm, bankName: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <input required placeholder="Account Title *" value={bankForm.accountTitle} onChange={(e) => setBankForm({ ...bankForm, accountTitle: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <input required placeholder="Account Number *" value={bankForm.accountNumber} onChange={(e) => setBankForm({ ...bankForm, accountNumber: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
              <input placeholder="Branch" value={bankForm.branch} onChange={(e) => setBankForm({ ...bankForm, branch: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
            </div>
            <button type="submit" className="px-4 py-2 bg-navy-800 text-white text-xs font-bold rounded-xl">Save Bank Account</button>
          </form>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await erpFetch('/api/operations', { method: 'POST', body: { opType: 'transfer', ...trForm }, entityType: 'transfer' });
              setTrForm({ date: todayISO(), transferType: 'CashToBank', fromBankAccountId: '', toBankAccountId: '', amount: '', remarks: '' });
              notify('Transfer posted (not counted as income)!');
              load();
            }}
            className="bg-white p-4 rounded-2xl border border-slate-200 space-y-2.5"
          >
            <div className="font-bold text-sm text-navy-900 flex items-center gap-1.5">
              <ArrowLeftRight className="w-4 h-4 text-gold-500" /> Cash ↔ Bank Transfer (Non-Income)
            </div>
            <div className="grid grid-cols-2 gap-2">
              <select value={trForm.transferType} onChange={(e) => setTrForm({ ...trForm, transferType: e.target.value })} className="px-3 py-2 text-xs border rounded-xl font-bold">
                <option value="CashToBank">Cash → Bank Deposit</option>
                <option value="BankToCash">Bank → Cash Withdrawal</option>
                <option value="BankToBank">Bank → Bank Transfer</option>
              </select>
              <input type="number" required placeholder="Amount (Rs.) *" value={trForm.amount} onChange={(e) => setTrForm({ ...trForm, amount: e.target.value })} className="px-3 py-2 text-xs border rounded-xl font-bold" />
              <select value={trForm.toBankAccountId} onChange={(e) => setTrForm({ ...trForm, toBankAccountId: e.target.value })} className="px-3 py-2 text-xs border rounded-xl">
                <option value="">Target Bank (if applicable)</option>
                {bankAccounts.map((b) => <option key={b.id} value={b.id}>{b.bank_name} — {b.account_title}</option>)}
              </select>
              <input placeholder="Remarks" value={trForm.remarks} onChange={(e) => setTrForm({ ...trForm, remarks: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
            </div>
            <button type="submit" className="px-4 py-2 bg-gold-500 text-navy-950 text-xs font-bold rounded-xl">Record Transfer</button>
          </form>
        </div>

        {/* Cash Book Table */}
        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b font-bold text-sm text-navy-900">Cash Book Ledger ({cashBook.entries.length})</div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
                <tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Description</th><th className="px-3 py-2 text-right">Cash In (Dr)</th><th className="px-3 py-2 text-right">Cash Out (Cr)</th><th className="px-3 py-2 text-right">Balance</th></tr>
              </thead>
              <tbody className="divide-y">
                {cashBook.entries.map((e: any, i: number) => (
                  <tr key={i}>
                    <td className="px-3 py-2 whitespace-nowrap">{formatDateDisplay(e.date)}</td>
                    <td className="px-3 py-2">{e.description}</td>
                    <td className="px-3 py-2 text-right text-emerald-700 font-bold">{e.debit > 0 ? formatPKR(e.debit) : '—'}</td>
                    <td className="px-3 py-2 text-right text-red-600 font-bold">{e.credit > 0 ? formatPKR(e.credit) : '—'}</td>
                    <td className="px-3 py-2 text-right font-black text-navy-900">{formatPKR(e.runningBalance)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'expenses' || mode === 'income') {
    const isExp = mode === 'expenses';
    return (
      <div className="space-y-6">
        <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
          {isExp ? <Receipt className="w-6 h-6 text-gold-500" /> : <TrendingUp className="w-6 h-6 text-gold-500" />}
          {isExp ? 'Business & Project Expenses' : 'Other Income & Project Receipts'}
        </h1>
        {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-xl">{msg}</div>}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await erpFetch('/api/operations', {
              method: 'POST',
              body: isExp ? { opType: 'expense', ...expForm } : { opType: 'income', ...incForm },
              entityType: isExp ? 'expense' : 'income',
            });
            if (isExp) setExpForm({ date: todayISO(), category: 'Office & Admin', description: '', amount: '', paymentMethod: 'Cash', projectId: '' });
            else setIncForm({ date: todayISO(), category: 'Road Project Billing', description: '', amount: '', paymentMethod: 'Cash', projectId: '' });
            notify(`${isExp ? 'Expense' : 'Income'} posted to double-entry ledger!`);
            load();
          }}
          className="bg-white p-4 rounded-2xl border border-slate-200 grid grid-cols-2 sm:grid-cols-3 gap-2.5"
        >
          <input type="date" value={isExp ? expForm.date : incForm.date} onChange={(e) => (isExp ? setExpForm({ ...expForm, date: e.target.value }) : setIncForm({ ...incForm, date: e.target.value }))} className="px-3 py-2 text-xs border rounded-xl" />
          <input required placeholder="Category *" value={isExp ? expForm.category : incForm.category} onChange={(e) => (isExp ? setExpForm({ ...expForm, category: e.target.value }) : setIncForm({ ...incForm, category: e.target.value }))} className="px-3 py-2 text-xs border rounded-xl" />
          <input type="number" required placeholder="Amount (Rs.) *" value={isExp ? expForm.amount : incForm.amount} onChange={(e) => (isExp ? setExpForm({ ...expForm, amount: e.target.value }) : setIncForm({ ...incForm, amount: e.target.value }))} className="px-3 py-2 text-xs border rounded-xl font-bold" />
          <input required placeholder="Description *" value={isExp ? expForm.description : incForm.description} onChange={(e) => (isExp ? setExpForm({ ...expForm, description: e.target.value }) : setIncForm({ ...incForm, description: e.target.value }))} className="px-3 py-2 text-xs border rounded-xl" />
          <select value={isExp ? expForm.projectId : incForm.projectId} onChange={(e) => (isExp ? setExpForm({ ...expForm, projectId: e.target.value }) : setIncForm({ ...incForm, projectId: e.target.value }))} className="px-3 py-2 text-xs border rounded-xl">
            <option value="">General (No Project)</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <button type="submit" className="px-4 py-2 bg-navy-800 text-white text-xs font-bold rounded-xl">Save {isExp ? 'Expense' : 'Income'}</button>
        </form>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
                <tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Category</th><th className="px-3 py-2">Description</th><th className="px-3 py-2">Project</th><th className="px-3 py-2">Method</th><th className="px-3 py-2 text-right">Amount</th></tr>
              </thead>
              <tbody className="divide-y">
                {(isExp ? expenses : incomes).map((item) => (
                  <tr key={item.id}>
                    <td className="px-3 py-2">{formatDateDisplay(item.date)}</td>
                    <td className="px-3 py-2 font-bold">{item.category}</td>
                    <td className="px-3 py-2">{item.description}</td>
                    <td className="px-3 py-2">{item.project_name || '—'}</td>
                    <td className="px-3 py-2">{item.payment_method}</td>
                    <td className={`px-3 py-2 text-right font-extrabold ${isExp ? 'text-red-600' : 'text-emerald-700'}`}>{formatPKR(item.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'accounts') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-gold-500" /> Double-Entry Accounting & Trial Balance
          </h1>
          {statements && (
            <span className={`px-3 py-1 rounded-full text-xs font-bold ${statements.isBalanced ? 'bg-emerald-100 text-emerald-800' : 'bg-red-100 text-red-700'}`}>
              {statements.isBalanced ? 'Trial Balance Verified ✓ (Dr = Cr)' : 'Unbalanced Warning!'}
            </span>
          )}
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b font-bold text-sm text-navy-900">Chart of Accounts — Trial Balance</div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
                <tr><th className="px-3 py-2.5">Code</th><th className="px-3 py-2.5">Account Name</th><th className="px-3 py-2.5">Type</th><th className="px-3 py-2.5 text-right">Total Debit</th><th className="px-3 py-2.5 text-right">Total Credit</th><th className="px-3 py-2.5 text-right">Balance</th></tr>
              </thead>
              <tbody className="divide-y">
                {(statements?.trialBalance || []).map((a: any) => (
                  <tr key={a.code}>
                    <td className="px-3 py-2 font-mono font-bold">{a.code}</td>
                    <td className="px-3 py-2 font-semibold text-navy-900">{a.name}</td>
                    <td className="px-3 py-2 text-slate-500">{a.type}</td>
                    <td className="px-3 py-2 text-right">{formatPKR(a.debit)}</td>
                    <td className="px-3 py-2 text-right">{formatPKR(a.credit)}</td>
                    <td className="px-3 py-2 text-right font-extrabold">{formatPKR(a.balance)}</td>
                  </tr>
                ))}
              </tbody>
              {statements && (
                <tfoot className="bg-navy-900 text-white font-bold">
                  <tr>
                    <td colSpan={3} className="px-3 py-2.5">TOTAL</td>
                    <td className="px-3 py-2.5 text-right">{formatPKR(statements.totalDebit)}</td>
                    <td className="px-3 py-2.5 text-right">{formatPKR(statements.totalCredit)}</td>
                    <td className="px-3 py-2.5 text-right text-gold-400">Balanced</td>
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </div>
    );
  }

  // REPORTS HUB (P&L, Balance Sheet, Customer Due/Advance, Walk-in Outstanding, Supplier, Owners, Vehicle, Driver, Diesel, Projects)
  const tabs = [
    { id: 'pnl', label: 'Profit & Loss' },
    { id: 'bs', label: 'Balance Sheet' },
    { id: 'cust_due', label: 'Customer Due & Advance' },
    { id: 'walkin_due', label: 'Walk-in Outstanding' },
    { id: 'suppliers', label: 'Supplier Due/Adv' },
    { id: 'owners', label: 'Vehicle Owner Payable' },
    { id: 'vehicles', label: 'Vehicle-wise Report' },
    { id: 'drivers', label: 'Driver-wise Report' },
    { id: 'projects', label: 'Project Profitability' },
  ];

  const exportCurrentReport = (fmt: 'pdf' | 'excel') => {
    if (!reportData) return;
    let title = 'Financial Report';
    let columns: string[] = [];
    let rows: Array<Array<string | number>> = [];

    if (reportTab === 'pnl') {
      title = 'Profit & Loss Statement';
      columns = ['Category', 'Account', 'Amount'];
      rows = [
        ...reportData.statements.profitAndLoss.incomeRows.map((r: any) => ['Income', r.name, r.balance]),
        ...reportData.statements.profitAndLoss.expenseRows.map((r: any) => ['Expense', r.name, r.balance]),
        ['SUMMARY', 'NET PROFIT', reportData.statements.profitAndLoss.netProfit],
      ];
    } else if (reportTab === 'cust_due') {
      title = 'Customer Due & Advance Report';
      columns = ['Customer', 'Phone', 'Total Charges', 'Total Payments', 'Due', 'Advance', 'Status'];
      rows = reportData.customers.map((c: any) => [c.name, c.phone || '-', c.totalCharges, c.totalPayments, c.dueAmount, c.advanceAmount, c.status]);
    } else if (reportTab === 'walkin_due') {
      title = 'Walk-in Customer Outstanding Report';
      columns = ['Receipt', 'Date', 'Name', 'Phone', 'Net Total', 'Received', 'Due'];
      rows = reportData.walkIns.map((w: any) => [w.receipt_no, w.date, w.customer_name, w.customer_phone || '-', w.receipt_net_total, w.amount_received, w.remaining_due]);
    } else if (reportTab === 'vehicles') {
      title = 'Vehicle-Wise Roznamcha Report';
      columns = ['Vehicle', 'Ownership', 'Trips', 'Tons', 'Base Income', 'Expenses', 'Net Billed'];
      rows = reportData.vehicles.map((v: any) => [v.vehicle_no, v.vehicle_ownership, v.trips, v.total_tons, v.base_income, v.total_expenses, v.total_billed]);
    } else {
      title = tabs.find((t) => t.id === reportTab)?.label || 'ERP Report';
      columns = ['Code', 'Account', 'Type', 'Balance'];
      rows = reportData.statements.trialBalance.map((a: any) => [a.code, a.name, a.type, a.balance]);
    }

    if (fmt === 'pdf') {
      exportTableToPDF({ title, columns, rows, filename: `${reportTab}-${todayISO()}.pdf`, companyName, companyPhone, companyLocation });
    } else {
      exportTableToExcel({ sheetName: title, title, columns, rows, filename: `${reportTab}-${todayISO()}.xlsx`, companyName, companyPhone });
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
          <BarChart3 className="w-6 h-6 text-gold-500" /> Financial & Operational Reports
        </h1>
        <div className="flex flex-wrap gap-2 items-center">
          <input type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} className="px-2.5 py-1.5 text-xs border rounded-xl bg-white" />
          <input type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} className="px-2.5 py-1.5 text-xs border rounded-xl bg-white" />
          <button type="button" onClick={() => exportCurrentReport('pdf')} className="px-3 py-1.5 bg-navy-800 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1"><Download className="w-3.5 h-3.5 text-gold-400" /> PDF</button>
          <button type="button" onClick={() => exportCurrentReport('excel')} className="px-3 py-1.5 bg-emerald-600 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1"><FileSpreadsheet className="w-3.5 h-3.5" /> Excel</button>
        </div>
      </div>

      {/* Report Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setReportTab(t.id)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition ${
              reportTab === t.id ? 'bg-navy-800 text-white' : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {!reportData ? (
        <div className="p-8 text-center text-slate-400 text-xs">Loading reports...</div>
      ) : reportTab === 'pnl' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border p-4 space-y-2">
            <h3 className="font-bold text-sm text-emerald-700 border-b pb-2">Revenue / Income</h3>
            {reportData.statements.profitAndLoss.incomeRows.map((r: any) => (
              <div key={r.code} className="flex justify-between text-xs py-1"><span>{r.name}</span><span className="font-bold">{formatPKR(r.balance)}</span></div>
            ))}
            <div className="flex justify-between text-sm font-black border-t pt-2"><span>Total Income</span><span className="text-emerald-700">{formatPKR(reportData.statements.profitAndLoss.totalIncome)}</span></div>
          </div>
          <div className="bg-white rounded-2xl border p-4 space-y-2">
            <h3 className="font-bold text-sm text-red-700 border-b pb-2">Expenses</h3>
            {reportData.statements.profitAndLoss.expenseRows.map((r: any) => (
              <div key={r.code} className="flex justify-between text-xs py-1"><span>{r.name}</span><span className="font-bold">{formatPKR(r.balance)}</span></div>
            ))}
            <div className="flex justify-between text-sm font-black border-t pt-2"><span>Total Expenses</span><span className="text-red-600">{formatPKR(reportData.statements.profitAndLoss.totalExpense)}</span></div>
          </div>
          <div className="md:col-span-2 bg-navy-900 text-white rounded-2xl p-4 flex items-center justify-between">
            <span className="font-extrabold text-base">NET PROFIT / (LOSS)</span>
            <span className="text-2xl font-black text-gold-400">{formatPKR(reportData.statements.profitAndLoss.netProfit)}</span>
          </div>
        </div>
      ) : reportTab === 'bs' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="bg-white rounded-2xl border p-4 space-y-2">
            <h3 className="font-bold text-sm text-navy-900 border-b pb-2">Assets</h3>
            {reportData.statements.balanceSheet.assetRows.map((r: any) => (
              <div key={r.code} className="flex justify-between text-xs py-1"><span>{r.name}</span><span className="font-bold">{formatPKR(r.balance)}</span></div>
            ))}
            <div className="flex justify-between text-sm font-black border-t pt-2"><span>Total Assets</span><span>{formatPKR(reportData.statements.balanceSheet.totalAssets)}</span></div>
          </div>
          <div className="bg-white rounded-2xl border p-4 space-y-2">
            <h3 className="font-bold text-sm text-navy-900 border-b pb-2">Liabilities & Equity</h3>
            {reportData.statements.balanceSheet.liabilityRows.map((r: any) => (
              <div key={r.code} className="flex justify-between text-xs py-1"><span>{r.name}</span><span className="font-bold">{formatPKR(r.balance)}</span></div>
            ))}
            <div className="flex justify-between text-xs py-1 text-emerald-700 font-bold"><span>Retained Net Profit</span><span>{formatPKR(reportData.statements.balanceSheet.retainedProfit)}</span></div>
            <div className="flex justify-between text-sm font-black border-t pt-2"><span>Total Liabilities & Equity</span><span>{formatPKR(reportData.statements.balanceSheet.totalLiabilities + reportData.statements.balanceSheet.totalEquity)}</span></div>
          </div>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
                <tr><th className="px-3 py-2.5">Name / Ref</th><th className="px-3 py-2.5">Details</th><th className="px-3 py-2.5 text-right">Amount / Due</th><th className="px-3 py-2.5 text-right">Advance / Profit</th></tr>
              </thead>
              <tbody className="divide-y">
                {reportTab === 'cust_due' && reportData.customers.map((c: any) => (
                  <tr key={c.id}><td className="px-3 py-2 font-bold">{c.name}</td><td className="px-3 py-2">{c.status}</td><td className="px-3 py-2 text-right text-red-600 font-bold">{formatPKR(c.dueAmount)}</td><td className="px-3 py-2 text-right text-emerald-700 font-bold">{formatPKR(c.advanceAmount)}</td></tr>
                ))}
                {reportTab === 'walkin_due' && reportData.walkIns.map((w: any) => (
                  <tr key={w.id}><td className="px-3 py-2 font-bold">{w.receipt_no} — {w.customer_name}</td><td className="px-3 py-2">{formatDateDisplay(w.date)} • {w.customer_phone}</td><td className="px-3 py-2 text-right text-red-600 font-bold">{formatPKR(w.remaining_due)}</td><td className="px-3 py-2 text-right">{formatPKR(w.receipt_net_total)}</td></tr>
                ))}
                {reportTab === 'suppliers' && reportData.suppliers.map((s: any) => (
                  <tr key={s.id}><td className="px-3 py-2 font-bold">{s.name}</td><td className="px-3 py-2">{s.category} • {s.status}</td><td className="px-3 py-2 text-right text-red-600 font-bold">{formatPKR(s.dueAmount)}</td><td className="px-3 py-2 text-right text-amber-700 font-bold">{formatPKR(s.advanceAmount)}</td></tr>
                ))}
                {reportTab === 'owners' && reportData.owners.map((o: any) => (
                  <tr key={o.id}><td className="px-3 py-2 font-bold">{o.name}</td><td className="px-3 py-2">{(o.vehicles || []).join(', ')}</td><td className="px-3 py-2 text-right text-red-600 font-bold">{formatPKR(o.dueAmount)}</td><td className="px-3 py-2 text-right text-amber-700 font-bold">{formatPKR(o.advanceAmount)}</td></tr>
                ))}
                {reportTab === 'vehicles' && reportData.vehicles.map((v: any) => (
                  <tr key={v.vehicle_no}><td className="px-3 py-2 font-bold">{v.vehicle_no}</td><td className="px-3 py-2">{v.vehicle_ownership} • {v.trips} trips • {v.total_tons}T</td><td className="px-3 py-2 text-right font-bold">{formatPKR(v.total_billed)}</td><td className="px-3 py-2 text-right text-amber-700">{formatPKR(v.total_expenses)} exp</td></tr>
                ))}
                {reportTab === 'drivers' && reportData.drivers.map((d: any) => (
                  <tr key={d.driver_name}><td className="px-3 py-2 font-bold">{d.driver_name}</td><td className="px-3 py-2">{d.trips} trips • {d.total_tons}T</td><td className="px-3 py-2 text-right font-bold">{formatPKR(d.total_billed)}</td><td className="px-3 py-2 text-right">{formatPKR(d.driver_expenses)} exp</td></tr>
                ))}
                {reportTab === 'projects' && reportData.projects.map((p: any) => (
                  <tr key={p.id}><td className="px-3 py-2 font-bold">{p.name}</td><td className="px-3 py-2">{p.client_name} • {p.road_length_km} KM</td><td className="px-3 py-2 text-right">{formatPKR(p.totalRevenue)} rev</td><td className="px-3 py-2 text-right font-bold text-emerald-700">{formatPKR(p.netProfit)} profit</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
