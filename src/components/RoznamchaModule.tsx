'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  PlusCircle,
  Printer,
  Search,
  Download,
  FileSpreadsheet,
  Truck,
  Calculator,
  CheckCircle2,
  AlertTriangle,
  Wallet,
  CreditCard,
  UserCheck,
  UserRound,
  RotateCcw,
  Pencil,
  Trash2,
} from 'lucide-react';
import { calculateRoznamcha } from '@/lib/calculations';
import {
  formatDateDisplay,
  formatPKR,
  todayISO,
  type CustomerType,
  type ExpenseBillingType,
  type PaymentMethod,
  type VehicleOwnership,
} from '@/lib/constants';
import { erpFetch } from '@/lib/offline-sqlite';
import { exportTableToExcel, exportTableToPDF } from '@/lib/export-utils';
import ThermalReceiptModal, { type RoznamchaReceiptData } from './ThermalReceiptModal';

interface RoznamchaModuleProps {
  logoUrl: string;
  companyName: string;
  companyLocation: string;
  companyPhone: string;
  canVoid?: boolean;
  onDataChanged?: () => void;
}

export default function RoznamchaModule({
  logoUrl,
  companyName,
  companyLocation,
  companyPhone,
  canVoid = false,
  onDataChanged,
}: RoznamchaModuleProps) {
  const [entries, setEntries] = useState<RoznamchaReceiptData[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [vehicles, setVehicles] = useState<any[]>([]);
  const [drivers, setDrivers] = useState<any[]>([]);
  const [projects, setProjects] = useState<any[]>([]);
  const [materials, setMaterials] = useState<any[]>([]);
  const [bankAccounts, setBankAccounts] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');
  const [activeReceipt, setActiveReceipt] = useState<RoznamchaReceiptData | null>(null);
  const [editingEntry, setEditingEntry] = useState<RoznamchaReceiptData | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [filterDate, setFilterDate] = useState('');
  const [filterStatus, setFilterStatus] = useState('');

  // Form state
  const [date, setDate] = useState(todayISO());
  const [vehicleId, setVehicleId] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [vehicleOwnership, setVehicleOwnership] = useState<VehicleOwnership>('Own');
  const [vehicleOwnerId, setVehicleOwnerId] = useState('');
  const [ownerHireAmount, setOwnerHireAmount] = useState('');
  const [driverId, setDriverId] = useState('');
  const [driverName, setDriverName] = useState('');
  const [driverWageAmount, setDriverWageAmount] = useState('');
  const [projectId, setProjectId] = useState('');
  const [projectName, setProjectName] = useState('');
  const [tripNumber, setTripNumber] = useState('');
  const [loadingLocation, setLoadingLocation] = useState('');
  const [unloadingLocation, setUnloadingLocation] = useState('');
  const [materialName, setMaterialName] = useState('Tarcoal / Bitumen');
  const [quantityTons, setQuantityTons] = useState('');
  const [rate, setRate] = useState('');
  const [baseTripAmount, setBaseTripAmount] = useState('');

  // Expenses (all default to customer_billable!)
  const [dieselLitres, setDieselLitres] = useState('');
  const [dieselRate, setDieselRate] = useState('');
  const [dieselExpense, setDieselExpense] = useState('');
  const [driverExpense, setDriverExpense] = useState('');
  const [foodExpense, setFoodExpense] = useState('');
  const [tollTax, setTollTax] = useState('');
  const [loadingUnloadingExpense, setLoadingUnloadingExpense] = useState('');
  const [otherExpenses, setOtherExpenses] = useState('');
  const [discount, setDiscount] = useState('');
  const [expenseBilling, setExpenseBilling] = useState<Record<string, ExpenseBillingType>>({
    diesel: 'customer_billable',
    driver: 'customer_billable',
    food: 'customer_billable',
    toll: 'customer_billable',
    loadingUnloading: 'customer_billable',
    other: 'customer_billable',
  });

  // MANDATORY Customer Type & Payment Method (never blindly assumed)
  const [customerType, setCustomerType] = useState<CustomerType>('Regular');
  const [customerId, setCustomerId] = useState('');
  const [customerSearch, setCustomerSearch] = useState('');
  const [walkInName, setWalkInName] = useState('');
  const [walkInPhone, setWalkInPhone] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | ''>('');
  const [bankAccountId, setBankAccountId] = useState('');
  const [cashReceived, setCashReceived] = useState('');
  const [bankReceived, setBankReceived] = useState('');
  const [amountReceived, setAmountReceived] = useState('');
  const [remarks, setRemarks] = useState('');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [rzRes, custRes, partiesRes] = await Promise.all([
        erpFetch<{ entries: RoznamchaReceiptData[] }>('/api/roznamcha'),
        erpFetch<{ customers: any[] }>('/api/customers'),
        erpFetch<any>('/api/parties?type=all'),
      ]);
      setEntries(rzRes.data.entries || []);
      setCustomers(custRes.data.customers || []);
      setVehicles(partiesRes.data.vehicles || []);
      setDrivers(partiesRes.data.drivers || []);
      setProjects(partiesRes.data.projects || []);
      setMaterials(partiesRes.data.materials || []);
      setBankAccounts(partiesRes.data.bankAccounts || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load Roznamcha data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === customerId),
    [customers, customerId]
  );

  const filteredCustomerOptions = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter(
      (c) =>
        String(c.name).toLowerCase().includes(q) ||
        String(c.phone || '').toLowerCase().includes(q)
    );
  }, [customers, customerSearch]);

  // Live exact calculation
  const calc = useMemo(
    () =>
      calculateRoznamcha({
        baseTripAmount: Number(baseTripAmount || 0),
        dieselExpense: Number(dieselExpense || 0),
        driverExpense: Number(driverExpense || 0),
        foodExpense: Number(foodExpense || 0),
        tollTax: Number(tollTax || 0),
        loadingUnloadingExpense: Number(loadingUnloadingExpense || 0),
        otherExpenses: Number(otherExpenses || 0),
        discount: Number(discount || 0),
        amountReceived:
          paymentMethod === 'Mixed'
            ? Number(cashReceived || 0) + Number(bankReceived || 0)
            : Number(amountReceived || 0),
        expenseBilling,
      }),
    [
      baseTripAmount,
      dieselExpense,
      driverExpense,
      foodExpense,
      tollTax,
      loadingUnloadingExpense,
      otherExpenses,
      discount,
      amountReceived,
      cashReceived,
      bankReceived,
      paymentMethod,
      expenseBilling,
    ]
  );

  const handleVehicleSelect = (vId: string) => {
    setVehicleId(vId);
    const v = vehicles.find((x) => x.id === vId);
    if (v) {
      setVehicleNo(v.registration_no);
      setVehicleOwnership(v.ownership as VehicleOwnership);
      setVehicleOwnerId(v.owner_id || '');
      if (v.ownership === 'Rented' && v.default_hire_rate) {
        setOwnerHireAmount(String(v.default_hire_rate));
      } else {
        setOwnerHireAmount('');
      }
      if (v.assigned_driver_id) {
        const d = drivers.find((dr) => dr.id === v.assigned_driver_id);
        if (d) {
          setDriverId(d.id);
          setDriverName(d.name);
          if (d.per_trip_rate) setDriverWageAmount(String(d.per_trip_rate));
        }
      }
    }
  };

  const handleDriverSelect = (dId: string) => {
    setDriverId(dId);
    const d = drivers.find((x) => x.id === dId);
    if (d) {
      setDriverName(d.name);
      if (d.per_trip_rate) setDriverWageAmount(String(d.per_trip_rate));
    }
  };

  const handleQtyOrRateChange = (nextQty: string, nextRate: string) => {
    setQuantityTons(nextQty);
    setRate(nextRate);
    const q = Number(nextQty || 0);
    const r = Number(nextRate || 0);
    if (q > 0 && r > 0) {
      setBaseTripAmount(String(Math.round(q * r * 100) / 100));
    }
  };

  const handleDieselQtyOrRateChange = (nextL: string, nextR: string) => {
    setDieselLitres(nextL);
    setDieselRate(nextR);
    const l = Number(nextL || 0);
    const r = Number(nextR || 0);
    if (l > 0 && r > 0) {
      setDieselExpense(String(Math.round(l * r * 100) / 100));
    }
  };

  const toggleBilling = (key: string) => {
    setExpenseBilling((prev) => ({
      ...prev,
      [key]: prev[key] === 'internal_only' ? 'customer_billable' : 'internal_only',
    }));
  };

  const resetForm = () => {
    setTripNumber('');
    setLoadingLocation('');
    setUnloadingLocation('');
    setQuantityTons('');
    setRate('');
    setBaseTripAmount('');
    setDieselLitres('');
    setDieselRate('');
    setDieselExpense('');
    setDriverExpense('');
    setFoodExpense('');
    setTollTax('');
    setLoadingUnloadingExpense('');
    setOtherExpenses('');
    setDiscount('');
    setPaymentMethod('');
    setAmountReceived('');
    setCashReceived('');
    setBankReceived('');
    setWalkInName('');
    setWalkInPhone('');
    setRemarks('');
    setExpenseBilling({
      diesel: 'customer_billable',
      driver: 'customer_billable',
      food: 'customer_billable',
      toll: 'customer_billable',
      loadingUnloading: 'customer_billable',
      other: 'customer_billable',
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccessMsg('');

    if (!vehicleNo.trim()) {
      setError('Please select or enter a Vehicle Number.');
      return;
    }
    if (!driverName.trim()) {
      setError('Please select or enter a Driver Name.');
      return;
    }
    if (!paymentMethod) {
      setError('Please explicitly select Payment Method (Cash, Credit, Bank, or Mixed).');
      return;
    }
    if (customerType === 'Regular' && !customerId) {
      setError('Please select an existing Regular Customer.');
      return;
    }

    const effectiveReceived =
      paymentMethod === 'Mixed'
        ? Number(cashReceived || 0) + Number(bankReceived || 0)
        : Number(amountReceived || 0);

    if (
      customerType === 'Walk-in' &&
      calc.receiptNetTotal - effectiveReceived > 0 &&
      !walkInName.trim()
    ) {
      setError(
        'Walk-in customer has Remaining Due. Please enter at least Walk-in Customer Name (and phone if available) to recover payment later.'
      );
      return;
    }

    setSaving(true);
    try {
      const payload = {
        date,
        vehicleId: vehicleId || null,
        vehicleNo: vehicleNo.trim(),
        vehicleOwnership,
        vehicleOwnerId: vehicleOwnerId || null,
        ownerHireAmount: Number(ownerHireAmount || 0),
        driverId: driverId || null,
        driverName: driverName.trim(),
        driverWageAmount: Number(driverWageAmount || 0),
        projectId: projectId || null,
        projectName: projectName || projects.find((p) => p.id === projectId)?.name || '',
        tripNumber: tripNumber.trim() || undefined,
        loadingLocation: loadingLocation.trim(),
        unloadingLocation: unloadingLocation.trim(),
        materialName: materialName.trim(),
        quantityTons: Number(quantityTons || 0),
        rate: Number(rate || 0),
        baseTripAmount: Number(baseTripAmount || 0),
        dieselLitres: Number(dieselLitres || 0),
        dieselRate: Number(dieselRate || 0),
        dieselExpense: Number(dieselExpense || 0),
        driverExpense: Number(driverExpense || 0),
        foodExpense: Number(foodExpense || 0),
        tollTax: Number(tollTax || 0),
        loadingUnloadingExpense: Number(loadingUnloadingExpense || 0),
        otherExpenses: Number(otherExpenses || 0),
        expenseBilling,
        discount: Number(discount || 0),
        customerType,
        customerId: customerType === 'Regular' ? customerId : null,
        customerName: customerType === 'Walk-in' ? walkInName.trim() : selectedCustomer?.name || '',
        customerPhone: customerType === 'Walk-in' ? walkInPhone.trim() : selectedCustomer?.phone || '',
        paymentMethod,
        bankAccountId: bankAccountId || null,
        cashReceived: paymentMethod === 'Mixed' ? Number(cashReceived || 0) : paymentMethod === 'Cash' ? effectiveReceived : 0,
        bankReceived: paymentMethod === 'Mixed' ? Number(bankReceived || 0) : paymentMethod === 'Bank' ? effectiveReceived : 0,
        amountReceived: effectiveReceived,
        remarks: remarks.trim(),
      };

      const res = await erpFetch<{ entry?: RoznamchaReceiptData; queued?: boolean }>('/api/roznamcha', {
        method: 'POST',
        body: payload,
        entityType: 'roznamcha',
      });

      if (res.offlineQueued) {
        setSuccessMsg('Saved offline in local SQLite & queued for automatic sync when online!');
      } else if (res.data.entry) {
        setSuccessMsg(`Roznamcha ${res.data.entry.receipt_no} saved & posted to double-entry ledger!`);
        setActiveReceipt(res.data.entry);
      }

      resetForm();
      await loadAll();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save Roznamcha entry.');
    } finally {
      setSaving(false);
    }
  };

  const handleReverse = async (id: string, receiptNo: string) => {
    const reason = window.prompt(`Reverse Roznamcha ${receiptNo}? Enter reason (audit trail preserved):`);
    if (!reason) return;
    try {
      await erpFetch('/api/roznamcha', {
        method: 'PATCH',
        body: { id, reason },
        entityType: 'roznamcha_reversal',
      });
      setSuccessMsg(`Roznamcha ${receiptNo} reversed with audit trail.`);
      await loadAll();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reversal failed');
    }
  };

  const handleDelete = async (id: string, receiptNo: string) => {
    if (!window.confirm(`Permanently delete Roznamcha ${receiptNo} and remove its journal postings?`)) return;
    try {
      await erpFetch(`/api/roznamcha?id=${id}`, { method: 'DELETE', entityType: 'roznamcha_delete' });
      setSuccessMsg(`Roznamcha ${receiptNo} deleted permanently.`);
      await loadAll();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingEntry) return;
    setSaving(true);
    setError('');
    try {
      const res = await erpFetch<{ entry: RoznamchaReceiptData }>('/api/roznamcha', {
        method: 'PUT',
        body: {
          id: editingEntry.id,
          date: editingEntry.date,
          tripNumber: editingEntry.trip_number,
          vehicleNo: editingEntry.vehicle_no,
          vehicleOwnership: editingEntry.vehicle_ownership,
          driverName: editingEntry.driver_name,
          projectName: editingEntry.project_name || '',
          loadingLocation: editingEntry.loading_location || '',
          unloadingLocation: editingEntry.unloading_location || '',
          materialName: editingEntry.material_name,
          quantityTons: Number(editingEntry.quantity_tons || 0),
          rate: Number(editingEntry.rate || 0),
          baseTripAmount: Number(editingEntry.base_trip_amount || 0),
          dieselLitres: Number(editingEntry.diesel_litres || 0),
          dieselRate: Number(editingEntry.diesel_rate || 0),
          dieselExpense: Number(editingEntry.diesel_expense || 0),
          driverExpense: Number(editingEntry.driver_expense || 0),
          foodExpense: Number(editingEntry.food_expense || 0),
          tollTax: Number(editingEntry.toll_tax || 0),
          loadingUnloadingExpense: Number(editingEntry.loading_unloading_expense || 0),
          otherExpenses: Number(editingEntry.other_expenses || 0),
          discount: Number(editingEntry.discount || 0),
          customerType: editingEntry.customer_type,
          customerName: editingEntry.customer_name || '',
          customerPhone: editingEntry.customer_phone || '',
          paymentMethod: editingEntry.payment_method,
          amountReceived: Number(editingEntry.amount_received || 0),
          remarks: editingEntry.remarks || '',
        },
        entityType: 'roznamcha_update',
      });
      setEditingEntry(null);
      setSuccessMsg(`Roznamcha ${res.data.entry.receipt_no} updated & double-entry ledger recalculated!`);
      await loadAll();
      onDataChanged?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed');
    } finally {
      setSaving(false);
    }
  };

  const filteredEntries = useMemo(() => {
    return entries.filter((e) => {
      if (filterDate && e.date !== filterDate) return false;
      if (filterStatus && e.payment_status !== filterStatus) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${e.receipt_no} ${e.trip_number} ${e.vehicle_no} ${e.driver_name} ${e.customer_name} ${e.material_name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [entries, filterDate, filterStatus, search]);

  const handleExportPDF = () => {
    exportTableToPDF({
      title: 'Daily Roznamcha Register',
      subtitle: filterDate ? `Date: ${formatDateDisplay(filterDate)}` : 'All Entries',
      columns: ['Receipt', 'Date', 'Vehicle', 'Driver', 'Customer', 'Material', 'Base', 'Expenses', 'Net Total', 'Received', 'Due', 'Status'],
      rows: filteredEntries.map((e) => [
        e.receipt_no,
        formatDateDisplay(e.date),
        e.vehicle_no,
        e.driver_name,
        `${e.customer_name} (${e.customer_type})`,
        `${e.material_name} (${e.quantity_tons}T)`,
        formatPKR(e.base_trip_amount),
        formatPKR(e.total_expenses),
        formatPKR(e.receipt_net_total),
        formatPKR(e.amount_received),
        formatPKR(e.remaining_due),
        e.payment_status,
      ]),
      filename: `Daily-Roznamcha-${todayISO()}.pdf`,
      companyName,
      companyPhone,
      companyLocation,
    });
  };

  const handleExportExcel = () => {
    exportTableToExcel({
      sheetName: 'Daily Roznamcha',
      title: 'Daily Roznamcha Register',
      columns: ['Receipt No', 'Trip No', 'Date', 'Vehicle', 'Driver', 'Customer', 'Type', 'Material', 'Tons', 'Base Amount', 'Total Expenses', 'Net Total', 'Method', 'Received', 'Due', 'Advance', 'Status'],
      rows: filteredEntries.map((e) => [
        e.receipt_no,
        e.trip_number,
        e.date,
        e.vehicle_no,
        e.driver_name,
        e.customer_name,
        e.customer_type,
        e.material_name,
        e.quantity_tons,
        e.base_trip_amount,
        e.total_expenses,
        e.receipt_net_total,
        e.payment_method,
        e.amount_received,
        e.remaining_due,
        e.advance_amount,
        e.payment_status,
      ]),
      filename: `Daily-Roznamcha-${todayISO()}.xlsx`,
      companyName,
      companyPhone,
    });
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
            <Truck className="w-6 h-6 text-gold-500" />
            Daily Roznamcha
          </h1>
          <p className="text-xs sm:text-sm text-slate-500">
            Fast trip entry, automatic billable expense calculation, Cash/Credit selection & thermal receipt printing.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExportPDF}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl shadow-sm"
          >
            <Download className="w-4 h-4 text-navy-700" /> Export PDF
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 px-3 py-2 bg-white border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold rounded-xl shadow-sm"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-600" /> Export Excel
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-xl">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{error}</span>
        </div>
      )}
      {successMsg && (
        <div className="flex items-start gap-2.5 bg-emerald-50 border border-emerald-200 text-emerald-800 text-sm px-4 py-3 rounded-xl">
          <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* FAST ENTRY FORM */}
      <form onSubmit={handleSubmit} className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="bg-navy-800 px-4 sm:px-6 py-3 flex items-center justify-between">
          <span className="text-sm font-bold text-white flex items-center gap-2">
            <PlusCircle className="w-4 h-4 text-gold-400" />
            New Daily Roznamcha Entry
          </span>
          <span className="text-[11px] text-gold-300 font-semibold">
            Multiple trips per vehicle/day supported
          </span>
        </div>

        <div className="p-4 sm:p-6 space-y-6">
          {/* Section 1: Trip & Vehicle Details */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Date *</label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl focus:ring-2 focus:ring-navy-600"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Vehicle Number *</label>
              <div className="flex gap-1.5">
                <select
                  value={vehicleId}
                  onChange={(e) => handleVehicleSelect(e.target.value)}
                  className="w-1/2 px-2 py-2 text-xs border border-slate-300 rounded-xl bg-slate-50"
                >
                  <option value="">Select Fleet</option>
                  {vehicles.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.registration_no} ({v.ownership})
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={vehicleNo}
                  onChange={(e) => setVehicleNo(e.target.value)}
                  placeholder="e.g. 537"
                  required
                  className="w-1/2 px-3 py-2 text-sm border border-slate-300 rounded-xl font-bold"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Vehicle Ownership</label>
              <select
                value={vehicleOwnership}
                onChange={(e) => setVehicleOwnership(e.target.value as VehicleOwnership)}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              >
                <option value="Own">Own Dumper</option>
                <option value="Rented">Rented (Third-Party)</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Driver *</label>
              <div className="flex gap-1.5">
                <select
                  value={driverId}
                  onChange={(e) => handleDriverSelect(e.target.value)}
                  className="w-1/2 px-2 py-2 text-xs border border-slate-300 rounded-xl bg-slate-50"
                >
                  <option value="">Select Driver</option>
                  {drivers.map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={driverName}
                  onChange={(e) => setDriverName(e.target.value)}
                  placeholder="e.g. Iqbal"
                  required
                  className="w-1/2 px-3 py-2 text-sm border border-slate-300 rounded-xl"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Project / Site</label>
              <select
                value={projectId}
                onChange={(e) => {
                  setProjectId(e.target.value);
                  setProjectName(projects.find((p) => p.id === e.target.value)?.name || '');
                }}
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              >
                <option value="">— General / Direct Transport —</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Trip Number (Auto if blank)</label>
              <input
                type="text"
                value={tripNumber}
                onChange={(e) => setTripNumber(e.target.value)}
                placeholder="Auto e.g. TR-00001"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Loading Location</label>
              <input
                type="text"
                value={loadingLocation}
                onChange={(e) => setLoadingLocation(e.target.value)}
                placeholder="e.g. Hub Plant / Crusher"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Unloading Location</label>
              <input
                type="text"
                value={unloadingLocation}
                onChange={(e) => setUnloadingLocation(e.target.value)}
                placeholder="e.g. Winder Highway Site"
                className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl"
              />
            </div>
          </div>

          {/* Section 2: Material, Quantity & Base Amount */}
          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="text-xs font-extrabold text-navy-800 uppercase tracking-wider mb-3">
              Material & Base Trip Amount
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Material *</label>
                <input
                  list="materials-list"
                  value={materialName}
                  onChange={(e) => setMaterialName(e.target.value)}
                  required
                  placeholder="Tarcoal, Sand, Crush..."
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                />
                <datalist id="materials-list">
                  {materials.map((m) => (
                    <option key={m.id} value={m.name} />
                  ))}
                  <option value="Tarcoal" />
                </datalist>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Quantity (Tons)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={quantityTons}
                  onChange={(e) => handleQtyOrRateChange(e.target.value, rate)}
                  placeholder="e.g. 60"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Rate (Rs./Ton)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={rate}
                  onChange={(e) => handleQtyOrRateChange(quantityTons, e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-navy-800 mb-1">Base Trip Amount (Rs.) *</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  required
                  value={baseTripAmount}
                  onChange={(e) => setBaseTripAmount(e.target.value)}
                  placeholder="e.g. 35000"
                  className="w-full px-3 py-2 text-sm font-extrabold border-2 border-navy-300 rounded-xl bg-white text-navy-900"
                />
              </div>
            </div>
            {vehicleOwnership === 'Rented' && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-200">
                <div>
                  <label className="block text-xs font-bold text-amber-800 mb-1">
                    Rented Vehicle Owner Hire Payable (Rs.)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={ownerHireAmount}
                    onChange={(e) => setOwnerHireAmount(e.target.value)}
                    placeholder="Amount payable to vehicle owner"
                    className="w-full px-3 py-2 text-sm border border-amber-300 rounded-xl bg-amber-50/40"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">
                    Driver Per-Trip Wage Accrual (Rs.)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={driverWageAmount}
                    onChange={(e) => setDriverWageAmount(e.target.value)}
                    placeholder="Optional driver trip wage"
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Section 3: Expenses (Included in Receipt Net Total by Default!) */}
          <div className="bg-amber-50/50 p-4 rounded-xl border border-gold-300/70">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <span className="text-xs font-extrabold text-navy-900 uppercase tracking-wider flex items-center gap-1.5">
                <Calculator className="w-4 h-4 text-gold-600" />
                Trip Expenses (Added to Receipt Net Total by Default)
              </span>
              <span className="text-[11px] text-slate-600">
                Click tag on any expense to switch between Billable & Internal-Only
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Diesel Litres</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={dieselLitres}
                  onChange={(e) => handleDieselQtyOrRateChange(e.target.value, dieselRate)}
                  placeholder="e.g. 100"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">Diesel Rate (Rs./L)</label>
                <input
                  type="number"
                  step="any"
                  min="0"
                  value={dieselRate}
                  onChange={(e) => handleDieselQtyOrRateChange(dieselLitres, e.target.value)}
                  placeholder="Optional"
                  className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                />
              </div>

              {[
                { key: 'diesel', label: 'Diesel Expense (Rs.)', value: dieselExpense, set: setDieselExpense, placeholder: 'e.g. 10000' },
                { key: 'driver', label: 'Driver Expense (Rs.)', value: driverExpense, set: setDriverExpense, placeholder: 'e.g. 2000' },
                { key: 'food', label: 'Food Expense (Rs.)', value: foodExpense, set: setFoodExpense, placeholder: '0' },
                { key: 'toll', label: 'Toll Tax (Rs.)', value: tollTax, set: setTollTax, placeholder: 'e.g. 1000' },
                { key: 'loadingUnloading', label: 'Loading/Unloading (Rs.)', value: loadingUnloadingExpense, set: setLoadingUnloadingExpense, placeholder: '0' },
                { key: 'other', label: 'Other Expenses (Rs.)', value: otherExpenses, set: setOtherExpenses, placeholder: 'e.g. 5000' },
              ].map((item) => (
                <div key={item.key}>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold text-slate-700">{item.label}</label>
                    <button
                      type="button"
                      onClick={() => toggleBilling(item.key)}
                      className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                        expenseBilling[item.key] === 'internal_only'
                          ? 'bg-slate-200 text-slate-700'
                          : 'bg-emerald-100 text-emerald-800'
                      }`}
                    >
                      {expenseBilling[item.key] === 'internal_only' ? 'Internal' : 'Billable'}
                    </button>
                  </div>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={item.value}
                    onChange={(e) => item.set(e.target.value)}
                    placeholder={item.placeholder}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  />
                </div>
              ))}
            </div>
          </div>

          {/* Section 4: MANDATORY Customer Type (Regular vs Walk-in) & Payment Selection (Cash vs Credit) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Customer Type Card */}
            <div className="p-4 rounded-xl border-2 border-navy-200 bg-navy-50/30 space-y-3">
              <div className="text-xs font-extrabold text-navy-900 uppercase tracking-wider">
                Customer Type (Mandatory)
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCustomerType('Regular')}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border-2 transition ${
                    customerType === 'Regular'
                      ? 'bg-navy-800 text-white border-navy-800 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-navy-300'
                  }`}
                >
                  <UserCheck className="w-4 h-4 text-gold-400" />
                  Regular Customer
                </button>
                <button
                  type="button"
                  onClick={() => setCustomerType('Walk-in')}
                  className={`py-2.5 px-3 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 border-2 transition ${
                    customerType === 'Walk-in'
                      ? 'bg-navy-800 text-white border-navy-800 shadow-sm'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-navy-300'
                  }`}
                >
                  <UserRound className="w-4 h-4 text-gold-400" />
                  Walk-in Customer
                </button>
              </div>

              {customerType === 'Regular' ? (
                <div className="space-y-2">
                  <input
                    type="text"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    placeholder="Search regular customer by name or phone..."
                    className="w-full px-3 py-2 text-xs border border-slate-300 rounded-xl bg-white"
                  />
                  <select
                    value={customerId}
                    onChange={(e) => setCustomerId(e.target.value)}
                    required
                    className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl bg-white font-semibold"
                  >
                    <option value="">— Select Regular Customer —</option>
                    {filteredCustomerOptions.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} {c.phone ? `(${c.phone})` : ''} —{' '}
                        {c.status === 'Due'
                          ? `Due: ${formatPKR(c.dueAmount)}`
                          : c.status === 'Advance'
                          ? `Advance: ${formatPKR(c.advanceAmount)}`
                          : 'Settled'}
                      </option>
                    ))}
                  </select>
                  {selectedCustomer && (
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-white px-3 py-2 rounded-lg border border-slate-200 text-xs">
                      <span className="font-bold text-navy-900">
                        {selectedCustomer.name} {selectedCustomer.phone && `• ${selectedCustomer.phone}`}
                      </span>
                      <span
                        className={`font-bold px-2 py-0.5 rounded-full ${
                          selectedCustomer.status === 'Due'
                            ? 'bg-red-100 text-red-700'
                            : selectedCustomer.status === 'Advance'
                            ? 'bg-emerald-100 text-emerald-700'
                            : 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {selectedCustomer.status === 'Due'
                          ? `Current Due: ${formatPKR(selectedCustomer.dueAmount)}`
                          : selectedCustomer.status === 'Advance'
                          ? `Current Advance: ${formatPKR(selectedCustomer.advanceAmount)}`
                          : 'Settled'}
                      </span>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      Walk-in Name (Optional if paid)
                    </label>
                    <input
                      type="text"
                      value={walkInName}
                      onChange={(e) => setWalkInName(e.target.value)}
                      placeholder="Walk-in customer name"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">
                      Mobile Number (Optional)
                    </label>
                    <input
                      type="text"
                      value={walkInPhone}
                      onChange={(e) => setWalkInPhone(e.target.value)}
                      placeholder="03XX-XXXXXXX"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                    />
                  </div>
                  <p className="sm:col-span-2 text-[11px] text-slate-500">
                    Walk-in customers are never forced into the Regular Customer database. Any unpaid balance stays traceable in Walk-in Outstanding Report.
                  </p>
                </div>
              )}
            </div>

            {/* Payment Method & Received Card */}
            <div className="p-4 rounded-xl border-2 border-gold-400/70 bg-gold-50/40 space-y-3">
              <div className="text-xs font-extrabold text-navy-900 uppercase tracking-wider">
                Payment Method (Mandatory Selection)
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { id: 'Cash', label: 'Cash', icon: Wallet },
                    { id: 'Credit', label: 'Credit', icon: CreditCard },
                    { id: 'Bank', label: 'Bank', icon: CreditCard },
                    { id: 'Mixed', label: 'Mixed', icon: Calculator },
                  ] as const
                ).map((pm) => {
                  const Icon = pm.icon;
                  return (
                    <button
                      key={pm.id}
                      type="button"
                      onClick={() => {
                        setPaymentMethod(pm.id);
                        if (pm.id === 'Credit' && amountReceived === '') {
                          setAmountReceived('0');
                        }
                      }}
                      className={`py-2 px-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1 border-2 transition ${
                        paymentMethod === pm.id
                          ? 'bg-navy-800 text-white border-navy-800 shadow-sm'
                          : 'bg-white text-slate-700 border-slate-200 hover:border-gold-500'
                      }`}
                    >
                      <Icon className="w-3.5 h-3.5 text-gold-400" />
                      {pm.label}
                    </button>
                  );
                })}
              </div>

              {(paymentMethod === 'Bank' || paymentMethod === 'Mixed') && (
                <div>
                  <label className="block text-xs font-bold text-slate-600 mb-1">Bank Account</label>
                  <select
                    value={bankAccountId}
                    onChange={(e) => setBankAccountId(e.target.value)}
                    className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                  >
                    <option value="">— Select Bank Account —</option>
                    {bankAccounts.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.bank_name} — {b.account_title}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {paymentMethod === 'Mixed' ? (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Cash Received (Rs.)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={cashReceived}
                      onChange={(e) => setCashReceived(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-bold border border-slate-300 rounded-xl bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">Bank Received (Rs.)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={bankReceived}
                      onChange={(e) => setBankReceived(e.target.value)}
                      className="w-full px-3 py-2 text-sm font-bold border border-slate-300 rounded-xl bg-white"
                    />
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-xs font-bold text-slate-700 mb-1">
                      Actual Amount Received (Rs.) *
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={amountReceived}
                      onChange={(e) => setAmountReceived(e.target.value)}
                      placeholder="Enter actual cash/bank received"
                      className="w-full px-3 py-2 text-sm font-extrabold border-2 border-navy-300 rounded-xl bg-white"
                    />
                    <div className="flex gap-1.5 mt-1.5">
                      <button
                        type="button"
                        onClick={() => setAmountReceived(String(calc.receiptNetTotal))}
                        className="text-[10px] font-bold px-2 py-0.5 bg-emerald-100 text-emerald-800 rounded hover:bg-emerald-200"
                      >
                        Full ({formatPKR(calc.receiptNetTotal)})
                      </button>
                      <button
                        type="button"
                        onClick={() => setAmountReceived('0')}
                        className="text-[10px] font-bold px-2 py-0.5 bg-slate-200 text-slate-700 rounded hover:bg-slate-300"
                      >
                        Rs. 0 (Credit)
                      </button>
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 mb-1">Discount (Rs.)</label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={discount}
                      onChange={(e) => setDiscount(e.target.value)}
                      placeholder="0"
                      className="w-full px-3 py-2 text-sm border border-slate-300 rounded-xl bg-white"
                    />
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Live Calculation Summary Bar */}
          <div className="bg-navy-900 text-white rounded-2xl p-4 grid grid-cols-2 sm:grid-cols-5 gap-3 items-center">
            <div>
              <div className="text-[11px] text-navy-200">Base Trip Amount</div>
              <div className="text-base font-extrabold">{formatPKR(calc.baseTripAmount)}</div>
            </div>
            <div>
              <div className="text-[11px] text-navy-200">Total Expenses</div>
              <div className="text-base font-extrabold text-gold-400">{formatPKR(calc.totalExpenses)}</div>
            </div>
            <div>
              <div className="text-[11px] text-navy-200">Receipt Net Total</div>
              <div className="text-lg font-black text-white">{formatPKR(calc.receiptNetTotal)}</div>
            </div>
            <div>
              <div className="text-[11px] text-navy-200">Amount Received</div>
              <div className="text-base font-extrabold text-emerald-400">{formatPKR(calc.amountReceived)}</div>
            </div>
            <div>
              <div className="text-[11px] text-navy-200">
                {calc.advanceAmount > 0 ? 'Customer Advance' : 'Remaining Due'}
              </div>
              <div className="flex items-center gap-2">
                <span
                  className={`text-lg font-black ${
                    calc.remainingDue > 0
                      ? 'text-red-400'
                      : calc.advanceAmount > 0
                      ? 'text-emerald-400'
                      : 'text-gold-300'
                  }`}
                >
                  {calc.advanceAmount > 0
                    ? formatPKR(calc.advanceAmount)
                    : formatPKR(calc.remainingDue)}
                </span>
                <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-white/15">
                  {calc.paymentStatus}
                </span>
              </div>
            </div>
          </div>

          {/* Remarks & Save Button */}
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
            <div className="flex-1">
              <label className="block text-xs font-bold text-slate-600 mb-1">Remarks (English / اردو)</label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Any notes or Urdu remarks..."
                className="w-full px-3 py-2.5 text-sm border border-slate-300 rounded-xl"
              />
            </div>
            <button
              type="submit"
              disabled={saving}
              className="px-6 py-3 bg-navy-800 hover:bg-navy-700 text-white font-extrabold text-sm rounded-xl shadow-md flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <Printer className="w-4 h-4 text-gold-400" />
              {saving ? 'Saving...' : 'Save & Generate Thermal Receipt'}
            </button>
          </div>
        </div>
      </form>

      {/* DAILY ROZNAMCHA REGISTER */}
      <div className="bg-white rounded-2xl shadow-sm border border-slate-200 overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
          <h2 className="font-extrabold text-navy-900 text-base">
            Roznamcha Register ({filteredEntries.length})
          </h2>
          <div className="flex flex-wrap gap-2">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search receipt, vehicle, driver..."
                className="w-full pl-9 pr-3 py-1.5 text-xs border border-slate-300 rounded-xl"
              />
            </div>
            <input
              type="date"
              value={filterDate}
              onChange={(e) => setFilterDate(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-xl"
            />
            <select
              value={filterStatus}
              onChange={(e) => setFilterStatus(e.target.value)}
              className="px-2.5 py-1.5 text-xs border border-slate-300 rounded-xl"
            >
              <option value="">All Status</option>
              <option value="Due">Due</option>
              <option value="Settled">Settled</option>
              <option value="Advance">Advance</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs text-left">
            <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b border-slate-200">
              <tr>
                <th className="px-3 py-3">Receipt / Date</th>
                <th className="px-3 py-3">Vehicle & Driver</th>
                <th className="px-3 py-3">Customer</th>
                <th className="px-3 py-3">Material</th>
                <th className="px-3 py-3 text-right">Base</th>
                <th className="px-3 py-3 text-right">Expenses</th>
                <th className="px-3 py-3 text-right">Net Total</th>
                <th className="px-3 py-3 text-right">Received</th>
                <th className="px-3 py-3 text-right">Due / Adv</th>
                <th className="px-3 py-3 text-center">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {loading ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                    Loading Daily Roznamcha...
                  </td>
                </tr>
              ) : filteredEntries.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-slate-400">
                    No Roznamcha entries found. Create your first entry above!
                  </td>
                </tr>
              ) : (
                filteredEntries.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/80">
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="font-extrabold text-navy-900">{row.receipt_no}</div>
                      <div className="text-[11px] text-slate-500">{formatDateDisplay(row.date)}</div>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div className="font-bold">{row.vehicle_no}</div>
                      <div className="text-[11px] text-slate-500">{row.driver_name}</div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="font-semibold text-slate-800">{row.customer_name}</div>
                      <span
                        className={`text-[10px] font-bold px-1.5 py-0.5 rounded ${
                          row.customer_type === 'Regular'
                            ? 'bg-navy-100 text-navy-800'
                            : 'bg-amber-100 text-amber-800'
                        }`}
                      >
                        {row.customer_type}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 whitespace-nowrap">
                      <div>{row.material_name}</div>
                      <div className="text-[11px] text-slate-500">{row.quantity_tons} Tons</div>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">{formatPKR(row.base_trip_amount)}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap text-amber-700 font-semibold">
                      {formatPKR(row.total_expenses)}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap font-extrabold text-navy-900">
                      {formatPKR(row.receipt_net_total)}
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap text-emerald-700 font-bold">
                      {formatPKR(row.amount_received)}
                      <div className="text-[10px] text-slate-500 font-normal">{row.payment_method}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap">
                      {Number(row.remaining_due) > 0 ? (
                        <span className="font-extrabold text-red-600">{formatPKR(row.remaining_due)} Due</span>
                      ) : Number(row.advance_amount) > 0 ? (
                        <span className="font-extrabold text-emerald-600">{formatPKR(row.advance_amount)} Adv</span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 font-bold text-[10px]">
                          Settled
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-center whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setActiveReceipt(row)}
                          className="p-1.5 rounded-lg bg-navy-50 hover:bg-navy-100 text-navy-800"
                          title="View / Print Thermal Receipt"
                        >
                          <Printer className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingEntry({ ...row })}
                          className="p-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700"
                          title="Edit Roznamcha Entry"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        {canVoid && (
                          <>
                            <button
                              type="button"
                              onClick={() => handleReverse(row.id, row.receipt_no)}
                              className="p-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700"
                              title="Reverse Entry (Audit Trail Preserved)"
                            >
                              <RotateCcw className="w-4 h-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDelete(row.id, row.receipt_no)}
                              className="p-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-600"
                              title="Delete Entry"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Edit Roznamcha Modal (ALL fields from Roznamcha form!) */}
      {editingEntry && (
        <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-2 sm:p-4 overflow-y-auto">
          <form onSubmit={handleSaveEdit} className="bg-white rounded-2xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
            <div className="bg-navy-800 text-white px-5 py-3.5 flex items-center justify-between shrink-0">
              <h3 className="font-bold text-sm">Edit Full Roznamcha — {editingEntry.receipt_no}</h3>
              <button type="button" onClick={() => setEditingEntry(null)} className="text-navy-200 hover:text-white text-sm font-bold px-2">✕</button>
            </div>
            <div className="p-4 sm:p-5 overflow-y-auto grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-xs">
              <div>
                <label className="block font-bold text-slate-600 mb-1">Date</label>
                <input type="date" value={editingEntry.date} onChange={(e) => setEditingEntry({ ...editingEntry, date: e.target.value })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Trip Number</label>
                <input value={editingEntry.trip_number || ''} onChange={(e) => setEditingEntry({ ...editingEntry, trip_number: e.target.value })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Vehicle No</label>
                <input value={editingEntry.vehicle_no} onChange={(e) => setEditingEntry({ ...editingEntry, vehicle_no: e.target.value })} className="w-full px-3 py-2 border rounded-xl font-bold" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Vehicle Ownership</label>
                <select value={editingEntry.vehicle_ownership || 'Own'} onChange={(e) => setEditingEntry({ ...editingEntry, vehicle_ownership: e.target.value })} className="w-full px-3 py-2 border rounded-xl">
                  <option value="Own">Own Dumper</option>
                  <option value="Rented">Rented Dumper</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Driver</label>
                <input value={editingEntry.driver_name} onChange={(e) => setEditingEntry({ ...editingEntry, driver_name: e.target.value })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Project / Site</label>
                <input value={editingEntry.project_name || ''} onChange={(e) => setEditingEntry({ ...editingEntry, project_name: e.target.value })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Loading Location</label>
                <input value={editingEntry.loading_location || ''} onChange={(e) => setEditingEntry({ ...editingEntry, loading_location: e.target.value })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Unloading Location</label>
                <input value={editingEntry.unloading_location || ''} onChange={(e) => setEditingEntry({ ...editingEntry, unloading_location: e.target.value })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Material</label>
                <input value={editingEntry.material_name} onChange={(e) => setEditingEntry({ ...editingEntry, material_name: e.target.value })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Quantity (Tons)</label>
                <input type="number" step="any" value={editingEntry.quantity_tons || 0} onChange={(e) => setEditingEntry({ ...editingEntry, quantity_tons: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Rate (Rs./Ton)</label>
                <input type="number" step="any" value={editingEntry.rate || 0} onChange={(e) => setEditingEntry({ ...editingEntry, rate: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-navy-900 mb-1">Base Trip Amount (Rs.)</label>
                <input type="number" step="any" value={editingEntry.base_trip_amount} onChange={(e) => setEditingEntry({ ...editingEntry, base_trip_amount: Number(e.target.value) })} className="w-full px-3 py-2 border-2 border-navy-300 rounded-xl font-bold" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Diesel Litres</label>
                <input type="number" step="any" value={editingEntry.diesel_litres || 0} onChange={(e) => setEditingEntry({ ...editingEntry, diesel_litres: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Diesel Rate (Rs./L)</label>
                <input type="number" step="any" value={editingEntry.diesel_rate || 0} onChange={(e) => setEditingEntry({ ...editingEntry, diesel_rate: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Diesel Expense (Rs.)</label>
                <input type="number" step="any" value={editingEntry.diesel_expense || 0} onChange={(e) => setEditingEntry({ ...editingEntry, diesel_expense: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Driver Expense (Rs.)</label>
                <input type="number" step="any" value={editingEntry.driver_expense || 0} onChange={(e) => setEditingEntry({ ...editingEntry, driver_expense: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Food Expense (Rs.)</label>
                <input type="number" step="any" value={editingEntry.food_expense || 0} onChange={(e) => setEditingEntry({ ...editingEntry, food_expense: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Toll Tax (Rs.)</label>
                <input type="number" step="any" value={editingEntry.toll_tax || 0} onChange={(e) => setEditingEntry({ ...editingEntry, toll_tax: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Loading/Unloading (Rs.)</label>
                <input type="number" step="any" value={editingEntry.loading_unloading_expense || 0} onChange={(e) => setEditingEntry({ ...editingEntry, loading_unloading_expense: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Other Expenses (Rs.)</label>
                <input type="number" step="any" value={editingEntry.other_expenses || 0} onChange={(e) => setEditingEntry({ ...editingEntry, other_expenses: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Discount (Rs.)</label>
                <input type="number" step="any" value={editingEntry.discount || 0} onChange={(e) => setEditingEntry({ ...editingEntry, discount: Number(e.target.value) })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Customer Type</label>
                <select value={editingEntry.customer_type} onChange={(e) => setEditingEntry({ ...editingEntry, customer_type: e.target.value })} className="w-full px-3 py-2 border rounded-xl font-bold">
                  <option value="Regular">Regular Customer</option>
                  <option value="Walk-in">Walk-in Customer</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Customer Name</label>
                <input value={editingEntry.customer_name || ''} onChange={(e) => setEditingEntry({ ...editingEntry, customer_name: e.target.value })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Customer Phone</label>
                <input value={editingEntry.customer_phone || ''} onChange={(e) => setEditingEntry({ ...editingEntry, customer_phone: e.target.value })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Payment Method</label>
                <select value={editingEntry.payment_method} onChange={(e) => setEditingEntry({ ...editingEntry, payment_method: e.target.value })} className="w-full px-3 py-2 border rounded-xl font-bold">
                  <option value="Cash">Cash</option>
                  <option value="Credit">Credit</option>
                  <option value="Bank">Bank</option>
                  <option value="Mixed">Mixed</option>
                </select>
              </div>
              <div>
                <label className="block font-bold text-emerald-700 mb-1">Amount Received (Rs.)</label>
                <input type="number" step="any" value={editingEntry.amount_received} onChange={(e) => setEditingEntry({ ...editingEntry, amount_received: Number(e.target.value) })} className="w-full px-3 py-2 border-2 border-emerald-400 rounded-xl font-bold" />
              </div>
              <div>
                <label className="block font-bold text-slate-600 mb-1">Remarks</label>
                <input value={editingEntry.remarks || ''} onChange={(e) => setEditingEntry({ ...editingEntry, remarks: e.target.value })} className="w-full px-3 py-2 border rounded-xl" />
              </div>
            </div>
            <div className="px-5 py-3 bg-slate-50 border-t flex justify-end gap-2 shrink-0">
              <button type="button" onClick={() => setEditingEntry(null)} className="px-4 py-2 border rounded-xl font-bold text-xs">Cancel</button>
              <button type="submit" disabled={saving} className="px-5 py-2 bg-navy-800 text-white rounded-xl font-bold text-xs">Save All Changes</button>
            </div>
          </form>
        </div>
      )}

      {/* Thermal Receipt Modal */}
      <ThermalReceiptModal
        receipt={activeReceipt}
        logoUrl={logoUrl}
        companyName={companyName}
        companyLocation={companyLocation}
        companyPhone={companyPhone}
        onClose={() => setActiveReceipt(null)}
      />
    </div>
  );
}
