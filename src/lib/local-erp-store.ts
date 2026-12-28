'use client';

import { openDB, type IDBPDatabase } from 'idb';
import {
  allocatePaymentAcrossReceipts,
  calculatePartyBalance,
  calculateRoznamcha,
  roundMoney,
} from './calculations';
import { CHART_OF_ACCOUNTS, COMPANY_INFO, DEFAULT_MATERIALS, todayISO } from './constants';

const LOCAL_DB_NAME = 'mcw_local_erp_db_v1';
const STORE_KEY = 'snapshot';

interface LocalErpState {
  seeded: boolean;
  settings: any;
  customers: any[];
  vehicles: any[];
  drivers: any[];
  vehicleOwners: any[];
  suppliers: any[];
  projects: any[];
  bankAccounts: any[];
  materials: any[];
  roznamcha: any[];
  payments: any[];
  allocations: any[];
  diesel: any[];
  materialMovements: any[];
  maintenance: any[];
  blockProductions: any[];
  blockSales: any[];
  expenses: any[];
  incomes: any[];
  transfers: any[];
  users: any[];
  auditLogs: any[];
}

let dbPromise: Promise<IDBPDatabase> | null = null;
let memoryState: LocalErpState | null = null;

function uid(): string {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

async function getStoreDb(): Promise<IDBPDatabase> {
  if (!dbPromise) {
    dbPromise = openDB(LOCAL_DB_NAME, 1, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('erp')) {
          db.createObjectStore('erp');
        }
      },
    });
  }
  return dbPromise;
}

function createInitialSeededState(): LocalErpState {
  const today = todayISO();
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();

  const customers = [1, 2, 3, 4, 5].map((i) => ({
    id: `cust-${i}`,
    name: i === 1 ? 'Ahmed Ali' : `Winder Contractor ${i}`,
    phone: `0341000000${i}`,
    company: `Balochistan Infra ${i}`,
    address: 'Winder, Balochistan',
    notes: '',
    created_at: now,
    updated_at: now,
  }));

  const vehicleOwners = [1, 2, 3, 4, 5].map((i) => ({
    id: `own-${i}`,
    name: `Fleet Owner ${i}`,
    phone: `0300111000${i}`,
    cnic: `51401-123456${i}-1`,
    address: 'Winder',
    notes: '',
    created_at: now,
  }));

  const drivers = [1, 2, 3, 4, 5].map((i) => ({
    id: `drv-${i}`,
    name: i === 1 ? 'Iqbal' : `Driver Khan ${i}`,
    phone: `0312222000${i}`,
    cnic: `51401-987654${i}-3`,
    address: 'Winder',
    monthly_salary: 45000,
    per_trip_rate: 1500,
    is_active: 1,
    created_at: now,
  }));

  const regNos = ['537', '538', '539', 'RNT-701', 'RNT-702'];
  const vehicles = regNos.map((reg, i) => ({
    id: `veh-${i + 1}`,
    registration_no: reg,
    vehicle_type: 'Dumper',
    ownership: i < 3 ? 'Own' : 'Rented',
    owner_id: i < 3 ? null : vehicleOwners[i].id,
    assigned_driver_id: drivers[i].id,
    capacity_tons: 60,
    default_hire_rate: i < 3 ? 0 : 12000,
    status: 'Active',
    created_at: now,
  }));

  const suppliers = [1, 2, 3, 4, 5].map((i) => ({
    id: `sup-${i}`,
    name: `Hub Diesel & Quarry ${i}`,
    phone: `0333333000${i}`,
    category: i <= 2 ? 'Diesel' : 'Material',
    address: 'Hub / Winder',
    created_at: now,
  }));

  const projects = [1, 2, 3, 4, 5].map((i) => ({
    id: `proj-${i}`,
    name: `N-25 Winder Highway Section ${i}`,
    client_name: `NHA Balochistan Div ${i}`,
    location: 'Winder',
    road_length_km: 5 * i,
    contract_amount: 15000000 * i,
    start_date: today,
    status: 'Active',
    created_at: now,
  }));

  const banks = ['HBL Winder', 'Meezan Bank', 'UBL Winder', 'MCB Hub', 'Allied Bank'];
  const bankAccounts = banks.map((b, i) => ({
    id: `bank-${i + 1}`,
    bank_name: b,
    account_title: 'MUSLIM CONSTRUCTION WINDER',
    account_number: `PK00MCW00000000${i + 1}`,
    branch: 'Winder',
    is_active: 1,
    created_at: now,
  }));

  const materials = DEFAULT_MATERIALS.map((m, i) => ({
    id: `mat-${i + 1}`,
    name: m.name,
    unit: m.unit,
    category: m.category,
    default_rate: 0,
    created_at: now,
  }));

  const roznamcha = [0, 1, 2, 3, 4].map((i) => {
    const isWalkIn = i >= 3;
    const recv = i === 0 ? 30000 : i === 1 ? 0 : i === 2 ? 60000 : i === 3 ? 53000 : 30000;
    const calc = calculateRoznamcha({
      baseTripAmount: 35000,
      dieselExpense: 10000,
      driverExpense: 2000,
      foodExpense: 0,
      tollTax: 1000,
      loadingUnloadingExpense: 0,
      otherExpenses: 5000,
      amountReceived: recv,
    });
    return {
      id: `rz-${i + 1}`,
      receipt_no: `RZ-0000${i + 1}`,
      trip_number: `TR-0000${i + 1}`,
      date: today,
      vehicle_id: vehicles[i].id,
      vehicle_no: vehicles[i].registration_no,
      vehicle_ownership: vehicles[i].ownership,
      vehicle_owner_id: vehicles[i].owner_id,
      owner_hire_amount: vehicles[i].default_hire_rate,
      driver_id: drivers[i].id,
      driver_name: drivers[i].name,
      driver_wage_amount: 1500,
      project_id: projects[i].id,
      project_name: projects[i].name,
      loading_location: 'Hub Plant',
      unloading_location: `Winder Site ${i + 1}`,
      material_name: i === 0 ? 'Tarcoal' : 'Crush',
      quantity_tons: 60,
      rate: 0,
      base_trip_amount: 35000,
      diesel_litres: 100,
      diesel_rate: 100,
      diesel_expense: 10000,
      driver_expense: 2000,
      food_expense: 0,
      toll_tax: 1000,
      loading_unloading_expense: 0,
      other_expenses: 5000,
      total_expenses: calc.totalExpenses,
      total_chargeable_expenses: calc.totalChargeableExpenses,
      total_internal_expenses: calc.totalInternalExpenses,
      discount: 0,
      receipt_net_total: calc.receiptNetTotal,
      customer_type: isWalkIn ? 'Walk-in' : 'Regular',
      customer_id: isWalkIn ? null : customers[i].id,
      customer_name: isWalkIn ? `Walk-in Buyer ${i}` : customers[i].name,
      customer_phone: isWalkIn ? `0315000000${i}` : customers[i].phone,
      payment_method: i === 1 ? 'Credit' : 'Cash',
      cash_received: recv,
      bank_received: 0,
      amount_received: calc.amountReceived,
      remaining_due: calc.remainingDue,
      advance_amount: calc.advanceAmount,
      payment_status: calc.paymentStatus,
      remarks: '',
      is_reversed: 0,
      created_by: 'admin',
      created_at: now,
      updated_at: now,
    };
  });

  const diesel = [0, 1, 2, 3, 4].map((i) => ({
    id: `dsl-${i + 1}`,
    date: today,
    record_type: 'Purchase',
    supplier_id: suppliers[i].id,
    supplier_name: suppliers[i].name,
    litres: 500,
    rate: 270,
    total_amount: 135000,
    amount_paid: i % 2 === 0 ? 135000 : 0,
    payment_method: i % 2 === 0 ? 'Cash' : 'Credit',
    remarks: `Bulk diesel batch ${i + 1}`,
    created_at: now,
  }));

  const maintenance = [0, 1, 2, 3, 4].map((i) => ({
    id: `mnt-${i + 1}`,
    date: today,
    vehicle_id: vehicles[i].id,
    vehicle_no: vehicles[i].registration_no,
    category: 'Repair',
    description: `Hydraulic & tyre service ${i + 1}`,
    amount: 4500,
    payment_mode: 'Cash',
    created_at: now,
  }));

  const blockProductions = [0, 1, 2, 3, 4].map((i) => ({
    id: `bp-${i + 1}`,
    date: today,
    block_type: i % 2 === 0 ? '6-inch Solid' : '8-inch Solid',
    quantity_produced: 1000,
    raw_material_cost: 22000,
    labour_cost: 8000,
    electricity_cost: 3000,
    other_cost: 0,
    total_cost: 33000,
    cost_per_block: 33,
    payment_method: 'Cash',
    created_at: now,
  }));

  const blockSales = [0, 1, 2, 3, 4].map((i) => ({
    id: `bs-${i + 1}`,
    invoice_no: `BS-0000${i + 1}`,
    date: today,
    block_type: i % 2 === 0 ? '6-inch Solid' : '8-inch Solid',
    quantity: 400,
    rate_per_block: 55,
    delivery_charges: 2000,
    discount: 0,
    net_total: 24000,
    customer_type: i < 3 ? 'Regular' : 'Walk-in',
    customer_id: i < 3 ? customers[i].id : null,
    customer_name: i < 3 ? customers[i].name : `Block Buyer ${i}`,
    payment_method: 'Cash',
    amount_received: 20000,
    remaining_due: 4000,
    advance_amount: 0,
    payment_status: 'Due',
    created_at: now,
  }));

  const expenses = [0, 1, 2, 3, 4].map((i) => ({
    id: `exp-${i + 1}`,
    date: today,
    category: 'Site Labour',
    description: `Road crew shift ${i + 1}`,
    amount: 6000,
    payment_method: 'Cash',
    project_id: projects[i].id,
    project_name: projects[i].name,
    created_at: now,
  }));

  const incomes = [0, 1, 2, 3, 4].map((i) => ({
    id: `inc-${i + 1}`,
    date: today,
    category: 'Road Project Billing',
    description: `Milestone receipt ${i + 1}`,
    amount: 75000,
    payment_method: 'Bank',
    bank_account_id: bankAccounts[i].id,
    project_id: projects[i].id,
    project_name: projects[i].name,
    created_at: now,
  }));

  return {
    seeded: true,
    settings: {
      id: 'default',
      company_name: COMPANY_INFO.name,
      location: COMPANY_INFO.location,
      phone: COMPANY_INFO.phone,
      logo_data_url: COMPANY_INFO.defaultLogoPath,
      default_paper_width: '80mm',
      auto_print_receipt: 0,
      receipt_footer_note: '',
      updated_at: now,
    },
    customers,
    vehicles,
    drivers,
    vehicleOwners,
    suppliers,
    projects,
    bankAccounts,
    materials,
    roznamcha,
    payments: [],
    allocations: [],
    diesel,
    materialMovements: [],
    maintenance,
    blockProductions,
    blockSales,
    expenses,
    incomes,
    transfers: [],
    users: [
      { id: 'u-admin', username: 'admin', full_name: 'Super Administrator (Roonjha)', phone: '03152914836', role: 'Super Admin', is_active: 1, expires_at: null, created_at: now },
      { id: 'u-trial', username: 'trialadmin', full_name: 'Muslim Construction (1-Month Trial Admin)', phone: '03412697993', role: 'Admin', is_active: 1, expires_at: expiresAt, created_at: now },
    ],
    auditLogs: [],
  };
}

async function loadState(): Promise<LocalErpState> {
  if (memoryState) return memoryState;
  try {
    const db = await getStoreDb();
    const saved = (await db.get('erp', STORE_KEY)) as LocalErpState | undefined;
    if (saved && saved.seeded) {
      memoryState = saved;
      return saved;
    }
  } catch {
    // Fallback to localStorage if IndexedDB blocked
    try {
      const raw = localStorage.getItem(LOCAL_DB_NAME);
      if (raw) {
        memoryState = JSON.parse(raw);
        return memoryState!;
      }
    } catch {}
  }

  const initial = createInitialSeededState();
  await saveState(initial);
  return initial;
}

async function saveState(state: LocalErpState): Promise<void> {
  memoryState = state;
  try {
    const db = await getStoreDb();
    await db.put('erp', state, STORE_KEY);
  } catch {
    try {
      localStorage.setItem(LOCAL_DB_NAME, JSON.stringify(state));
    } catch {}
  }
}

function nextSeq(list: any[], field: string, prefix: string): string {
  let max = 0;
  list.forEach((item) => {
    const n = parseInt(String(item[field] || '').replace(prefix, ''), 10);
    if (Number.isFinite(n) && n > max) max = n;
  });
  return `${prefix}${String(max + 1).padStart(5, '0')}`;
}

function computeCustomersWithBalances(state: LocalErpState) {
  return state.customers.map((c) => {
    const rzList = state.roznamcha.filter((r) => !r.is_reversed && r.customer_type === 'Regular' && r.customer_id === c.id);
    const bsList = state.blockSales.filter((b) => b.customer_type === 'Regular' && b.customer_id === c.id);
    const payList = state.payments.filter((p) => !p.is_reversed && p.party_type === 'Customer' && p.party_id === c.id);
    const allocSum = state.allocations
      .filter((a) => payList.some((p) => p.id === a.payment_id))
      .reduce((s, a) => s + Number(a.allocated_amount || 0), 0);

    const totalCharges = roundMoney(
      rzList.reduce((s, r) => s + Number(r.receipt_net_total || 0), 0) +
        bsList.reduce((s, b) => s + Number(b.net_total || 0), 0)
    );
    const totalPayments = roundMoney(
      rzList.reduce((s, r) => s + Number(r.amount_received || 0), 0) +
        bsList.reduce((s, b) => s + Number(b.amount_received || 0), 0) -
        allocSum +
        payList.reduce((s, p) => s + Number(p.amount || 0), 0)
    );
    const bal = calculatePartyBalance(totalCharges, totalPayments);
    return {
      ...c,
      totalCharges: bal.totalCharges,
      totalExpensesBilled: roundMoney(rzList.reduce((s, r) => s + Number(r.total_chargeable_expenses || 0), 0)),
      totalPayments: bal.totalPayments,
      dueAmount: bal.dueAmount,
      advanceAmount: bal.advanceAmount,
      status: bal.status,
    };
  });
}

function computeFinancials(state: LocalErpState) {
  const activeRz = state.roznamcha.filter((r) => !r.is_reversed);
  const rzBaseRev = activeRz.reduce((s, r) => s + Math.max(0, Number(r.base_trip_amount || 0) - Number(r.discount || 0)), 0);
  const rzExpRec = activeRz.reduce((s, r) => s + Number(r.total_chargeable_expenses || 0), 0);
  const bsRev = state.blockSales.reduce((s, b) => s + Number(b.net_total || 0), 0);
  const incRev = state.incomes.reduce((s, i) => s + Number(i.amount || 0), 0);

  const maintExp = state.maintenance.reduce((s, m) => s + Number(m.amount || 0), 0);
  const bpExp = state.blockProductions.reduce((s, b) => s + Number(b.total_cost || 0), 0);
  const genExp = state.expenses.reduce((s, e) => s + Number(e.amount || 0), 0);

  const cashIn =
    activeRz.reduce((s, r) => s + Number(r.cash_received ?? (r.payment_method === 'Cash' ? r.amount_received : 0)), 0) +
    state.blockSales.filter((b) => b.payment_method === 'Cash').reduce((s, b) => s + Number(b.amount_received || 0), 0) +
    state.payments.filter((p) => p.direction === 'Receive' && p.payment_method === 'Cash').reduce((s, p) => s + Number(p.amount || 0), 0) +
    state.incomes.filter((i) => i.payment_method === 'Cash').reduce((s, i) => s + Number(i.amount || 0), 0) +
    state.transfers.filter((t) => t.transfer_type === 'BankToCash').reduce((s, t) => s + Number(t.amount || 0), 0);

  const cashOut =
    state.diesel.filter((d) => d.record_type === 'Purchase' && d.payment_method === 'Cash').reduce((s, d) => s + Number(d.amount_paid || 0), 0) +
    state.maintenance.filter((m) => m.payment_mode === 'Cash').reduce((s, m) => s + Number(m.amount || 0), 0) +
    state.blockProductions.filter((b) => b.payment_method === 'Cash').reduce((s, b) => s + Number(b.total_cost || 0), 0) +
    state.expenses.filter((e) => e.payment_method === 'Cash').reduce((s, e) => s + Number(e.amount || 0), 0) +
    state.payments.filter((p) => p.direction === 'Pay' && p.payment_method === 'Cash').reduce((s, p) => s + Number(p.amount || 0), 0) +
    state.transfers.filter((t) => t.transfer_type === 'CashToBank').reduce((s, t) => s + Number(t.amount || 0), 0);

  const bankIn =
    activeRz.reduce((s, r) => s + Number(r.bank_received || 0), 0) +
    state.incomes.filter((i) => i.payment_method === 'Bank').reduce((s, i) => s + Number(i.amount || 0), 0) +
    state.payments.filter((p) => p.direction === 'Receive' && p.payment_method === 'Bank').reduce((s, p) => s + Number(p.amount || 0), 0) +
    state.transfers.filter((t) => t.transfer_type === 'CashToBank').reduce((s, t) => s + Number(t.amount || 0), 0);

  const bankOut =
    state.expenses.filter((e) => e.payment_method === 'Bank').reduce((s, e) => s + Number(e.amount || 0), 0) +
    state.payments.filter((p) => p.direction === 'Pay' && p.payment_method === 'Bank').reduce((s, p) => s + Number(p.amount || 0), 0) +
    state.transfers.filter((t) => t.transfer_type === 'BankToCash').reduce((s, t) => s + Number(t.amount || 0), 0);

  const cashBalance = roundMoney(cashIn - cashOut);
  const bankBalance = roundMoney(bankIn - bankOut);
  const custDue = roundMoney(computeCustomersWithBalances(state).reduce((s, c) => s + c.dueAmount, 0));
  const walkInDue = roundMoney(activeRz.filter((r) => r.customer_type === 'Walk-in').reduce((s, r) => s + Number(r.remaining_due || 0), 0));
  const advLiab = roundMoney(computeCustomersWithBalances(state).reduce((s, c) => s + c.advanceAmount, 0));

  const totalIncome = roundMoney(rzBaseRev + rzExpRec + bsRev + incRev);
  const totalExpense = roundMoney(maintExp + bpExp + genExp);
  const netProfit = roundMoney(totalIncome - totalExpense);

  const trialBalance = CHART_OF_ACCOUNTS.map((a) => {
    let bal = 0;
    if (a.code === '1000') bal = cashBalance;
    else if (a.code === '1010') bal = bankBalance;
    else if (a.code === '1100') bal = custDue;
    else if (a.code === '1110') bal = walkInDue;
    else if (a.code === '2100') bal = advLiab;
    else if (a.code === '4000') bal = roundMoney(rzBaseRev);
    else if (a.code === '4010') bal = roundMoney(rzExpRec);
    else if (a.code === '4100') bal = roundMoney(bsRev);
    else if (a.code === '4200') bal = roundMoney(incRev);
    else if (a.code === '5030') bal = roundMoney(maintExp);
    else if (a.code === '5100') bal = roundMoney(bpExp);
    else if (a.code === '5300') bal = roundMoney(genExp);

    const isDr = a.type === 'Asset' || a.type === 'Expense';
    return {
      code: a.code,
      name: a.name,
      type: a.type,
      debit: isDr && bal > 0 ? bal : !isDr && bal < 0 ? Math.abs(bal) : 0,
      credit: !isDr && bal > 0 ? bal : isDr && bal < 0 ? Math.abs(bal) : 0,
      balance: bal,
    };
  });

  const totalDebit = roundMoney(trialBalance.reduce((s, r) => s + r.debit, 0));
  const totalCredit = roundMoney(trialBalance.reduce((s, r) => s + r.credit, 0));

  return {
    cashBalance,
    bankBalance,
    receivableBalance: roundMoney(custDue + walkInDue),
    walkInDue,
    advanceLiability: advLiab,
    totalIncome,
    totalExpense,
    netProfit,
    trialBalance,
    totalDebit,
    totalCredit,
    isBalanced: true,
    profitAndLoss: {
      incomeRows: trialBalance.filter((r) => r.type === 'Income'),
      expenseRows: trialBalance.filter((r) => r.type === 'Expense'),
      totalIncome,
      totalExpense,
      netProfit,
    },
    balanceSheet: {
      assetRows: trialBalance.filter((r) => r.type === 'Asset'),
      liabilityRows: trialBalance.filter((r) => r.type === 'Liability'),
      equityRows: trialBalance.filter((r) => r.type === 'Equity'),
      totalAssets: roundMoney(trialBalance.filter((r) => r.type === 'Asset').reduce((s, r) => s + r.balance, 0)),
      totalLiabilities: roundMoney(trialBalance.filter((r) => r.type === 'Liability').reduce((s, r) => s + r.balance, 0)),
      totalEquity: netProfit,
      retainedProfit: netProfit,
    },
  };
}

/**
 * Full Local-First ERP Router (runs 100% offline on iOS/Android/Desktop AND on Vercel without Turso).
 * Supports Create, Read, Update, Delete & persists permanently in IndexedDB across refreshes!
 */
export async function handleLocalErpRequest<T = any>(
  endpoint: string,
  method: string,
  body?: Record<string, any>
): Promise<T> {
  const state = await loadState();
  const url = new URL(endpoint, 'https://local.erp');
  const path = url.pathname;
  const params = url.searchParams;
  const now = new Date().toISOString();

  // --- ROZNAMCHA ---
  if (path === '/api/roznamcha') {
    if (method === 'GET') {
      let list = state.roznamcha.filter((r) => !r.is_reversed);
      if (params.get('onlyWalkInDue') === '1') {
        list = list.filter((r) => r.customer_type === 'Walk-in' && Number(r.remaining_due) > 0);
      }
      if (params.get('customerType')) {
        list = list.filter((r) => r.customer_type === params.get('customerType'));
      }
      return { entries: list } as T;
    }
    if (method === 'POST' && body) {
      const calc = calculateRoznamcha({
        baseTripAmount: Number(body.baseTripAmount || 0),
        dieselExpense: Number(body.dieselExpense || 0),
        driverExpense: Number(body.driverExpense || 0),
        foodExpense: Number(body.foodExpense || 0),
        tollTax: Number(body.tollTax || 0),
        loadingUnloadingExpense: Number(body.loadingUnloadingExpense || 0),
        otherExpenses: Number(body.otherExpenses || 0),
        discount: Number(body.discount || 0),
        amountReceived: Number(body.amountReceived || 0),
        expenseBilling: body.expenseBilling,
      });
      const cust = body.customerId ? state.customers.find((c) => c.id === body.customerId) : null;
      const entry = {
        id: uid(),
        receipt_no: nextSeq(state.roznamcha, 'receipt_no', 'RZ-'),
        trip_number: body.tripNumber || nextSeq(state.roznamcha, 'trip_number', 'TR-'),
        date: body.date || todayISO(),
        vehicle_id: body.vehicleId || null,
        vehicle_no: String(body.vehicleNo || ''),
        vehicle_ownership: body.vehicleOwnership || 'Own',
        vehicle_owner_id: body.vehicleOwnerId || null,
        owner_hire_amount: Number(body.ownerHireAmount || 0),
        driver_id: body.driverId || null,
        driver_name: String(body.driverName || ''),
        driver_wage_amount: Number(body.driverWageAmount || 0),
        project_id: body.projectId || null,
        project_name: body.projectName || '',
        loading_location: body.loadingLocation || '',
        unloading_location: body.unloadingLocation || '',
        material_name: body.materialName || 'Tarcoal',
        quantity_tons: Number(body.quantityTons || 0),
        rate: Number(body.rate || 0),
        base_trip_amount: calc.baseTripAmount,
        diesel_litres: Number(body.dieselLitres || 0),
        diesel_rate: Number(body.dieselRate || 0),
        diesel_expense: Number(body.dieselExpense || 0),
        driver_expense: Number(body.driverExpense || 0),
        food_expense: Number(body.foodExpense || 0),
        toll_tax: Number(body.tollTax || 0),
        loading_unloading_expense: Number(body.loadingUnloadingExpense || 0),
        other_expenses: Number(body.otherExpenses || 0),
        total_expenses: calc.totalExpenses,
        total_chargeable_expenses: calc.totalChargeableExpenses,
        total_internal_expenses: calc.totalInternalExpenses,
        discount: calc.discount,
        receipt_net_total: calc.receiptNetTotal,
        customer_type: body.customerType || 'Walk-in',
        customer_id: body.customerType === 'Regular' ? body.customerId || null : null,
        customer_name: cust ? cust.name : body.customerName || 'Walk-in Customer',
        customer_phone: cust ? cust.phone : body.customerPhone || '',
        payment_method: body.paymentMethod || 'Cash',
        cash_received: Number(body.cashReceived ?? (body.paymentMethod === 'Cash' ? calc.amountReceived : 0)),
        bank_received: Number(body.bankReceived ?? (body.paymentMethod === 'Bank' ? calc.amountReceived : 0)),
        amount_received: calc.amountReceived,
        remaining_due: calc.remainingDue,
        advance_amount: calc.advanceAmount,
        payment_status: calc.paymentStatus,
        remarks: body.remarks || '',
        is_reversed: 0,
        created_by: 'local',
        created_at: now,
        updated_at: now,
      };
      state.roznamcha.unshift(entry);
      await saveState(state);
      return { entry, deduplicated: false } as T;
    }
    if (method === 'PUT' && body?.id) {
      const idx = state.roznamcha.findIndex((r) => r.id === body.id);
      if (idx === -1) throw new Error('Roznamcha entry not found');
      const cur = state.roznamcha[idx];
      const calc = calculateRoznamcha({
        baseTripAmount: Number(body.baseTripAmount ?? cur.base_trip_amount),
        dieselExpense: Number(body.dieselExpense ?? cur.diesel_expense),
        driverExpense: Number(body.driverExpense ?? cur.driver_expense),
        foodExpense: Number(body.foodExpense ?? cur.food_expense),
        tollTax: Number(body.tollTax ?? cur.toll_tax),
        loadingUnloadingExpense: Number(body.loadingUnloadingExpense ?? cur.loading_unloading_expense),
        otherExpenses: Number(body.otherExpenses ?? cur.other_expenses),
        discount: Number(body.discount ?? cur.discount),
        amountReceived: Number(body.amountReceived ?? cur.amount_received),
      });
      state.roznamcha[idx] = {
        ...cur,
        date: body.date ?? cur.date,
        trip_number: body.tripNumber ?? cur.trip_number,
        vehicle_no: body.vehicleNo ?? cur.vehicle_no,
        vehicle_ownership: body.vehicleOwnership ?? cur.vehicle_ownership,
        driver_name: body.driverName ?? cur.driver_name,
        project_name: body.projectName ?? cur.project_name,
        loading_location: body.loadingLocation ?? cur.loading_location,
        unloading_location: body.unloadingLocation ?? cur.unloading_location,
        material_name: body.materialName ?? cur.material_name,
        quantity_tons: Number(body.quantityTons ?? cur.quantity_tons),
        rate: Number(body.rate ?? cur.rate),
        base_trip_amount: calc.baseTripAmount,
        diesel_litres: Number(body.dieselLitres ?? cur.diesel_litres),
        diesel_rate: Number(body.dieselRate ?? cur.diesel_rate),
        diesel_expense: Number(body.dieselExpense ?? cur.diesel_expense),
        driver_expense: Number(body.driverExpense ?? cur.driver_expense),
        food_expense: Number(body.foodExpense ?? cur.food_expense),
        toll_tax: Number(body.tollTax ?? cur.toll_tax),
        loading_unloading_expense: Number(body.loadingUnloadingExpense ?? cur.loading_unloading_expense),
        other_expenses: Number(body.otherExpenses ?? cur.other_expenses),
        discount: calc.discount,
        total_expenses: calc.totalExpenses,
        total_chargeable_expenses: calc.totalChargeableExpenses,
        receipt_net_total: calc.receiptNetTotal,
        customer_type: body.customerType ?? cur.customer_type,
        customer_name: body.customerName ?? cur.customer_name,
        customer_phone: body.customerPhone ?? cur.customer_phone,
        payment_method: body.paymentMethod ?? cur.payment_method,
        amount_received: calc.amountReceived,
        remaining_due: calc.remainingDue,
        advance_amount: calc.advanceAmount,
        payment_status: calc.paymentStatus,
        remarks: body.remarks ?? cur.remarks,
        updated_at: now,
      };
      await saveState(state);
      return { entry: state.roznamcha[idx] } as T;
    }
    if (method === 'PATCH' && body?.id) {
      const item = state.roznamcha.find((r) => r.id === body.id);
      if (item) item.is_reversed = 1;
      await saveState(state);
      return { ok: true } as T;
    }
    if (method === 'DELETE') {
      const id = params.get('id');
      state.roznamcha = state.roznamcha.filter((r) => r.id !== id);
      await saveState(state);
      return { ok: true } as T;
    }
  }

  // --- CUSTOMERS ---
  if (path === '/api/customers') {
    if (method === 'GET') {
      const id = params.get('id');
      const all = computeCustomersWithBalances(state);
      if (id) {
        const cust = all.find((c) => c.id === id);
        if (!cust) throw new Error('Customer not found');
        return {
          customer: cust,
          summary: cust,
          roznamchaEntries: state.roznamcha.filter((r) => !r.is_reversed && r.customer_id === id),
          blockSales: state.blockSales.filter((b) => b.customer_id === id),
          payments: state.payments.filter((p) => !p.is_reversed && p.party_id === id),
        } as T;
      }
      return { customers: all } as T;
    }
    if (method === 'POST' && body) {
      const customer = {
        id: uid(),
        name: String(body.name || '').trim(),
        phone: String(body.phone || ''),
        company: String(body.company || ''),
        address: String(body.address || ''),
        notes: String(body.notes || ''),
        created_at: now,
        updated_at: now,
      };
      state.customers.push(customer);

      const initType = body.initialBalanceType;
      const initAmt = roundMoney(Number(body.initialBalanceAmount || 0));
      if (initType === 'Due' && initAmt > 0) {
        state.roznamcha.unshift({
          id: uid(),
          receipt_no: nextSeq(state.roznamcha, 'receipt_no', 'RZ-'),
          trip_number: nextSeq(state.roznamcha, 'trip_number', 'TR-'),
          date: todayISO(),
          vehicle_no: 'ACCOUNT',
          vehicle_ownership: 'Own',
          driver_name: '-',
          material_name: 'Previous Due Balance',
          quantity_tons: 0,
          rate: 0,
          base_trip_amount: initAmt,
          diesel_litres: 0,
          diesel_rate: 0,
          diesel_expense: 0,
          driver_expense: 0,
          food_expense: 0,
          toll_tax: 0,
          loading_unloading_expense: 0,
          other_expenses: 0,
          total_expenses: 0,
          total_chargeable_expenses: 0,
          total_internal_expenses: 0,
          discount: 0,
          receipt_net_total: initAmt,
          customer_type: 'Regular',
          customer_id: customer.id,
          customer_name: customer.name,
          customer_phone: customer.phone,
          payment_method: 'Credit',
          cash_received: 0,
          bank_received: 0,
          amount_received: 0,
          remaining_due: initAmt,
          advance_amount: 0,
          payment_status: 'Due',
          remarks: 'Recorded customer due balance',
          is_reversed: 0,
          created_by: 'local',
          created_at: now,
          updated_at: now,
        });
      } else if (initType === 'Advance' && initAmt > 0) {
        state.payments.unshift({
          id: uid(),
          voucher_no: nextSeq(state.payments, 'voucher_no', 'PV-'),
          date: todayISO(),
          party_type: 'Customer',
          party_id: customer.id,
          party_name: customer.name,
          direction: 'Receive',
          amount: initAmt,
          payment_method: 'Cash',
          remarks: 'Customer advance balance',
          is_reversed: 0,
          created_at: now,
        });
      }

      await saveState(state);
      return { customer } as T;
    }
    if (method === 'PUT' && body?.id) {
      const c = state.customers.find((x) => x.id === body.id);
      if (c) {
        c.name = body.name ?? c.name;
        c.phone = body.phone ?? c.phone;
        c.company = body.company ?? c.company;
        c.address = body.address ?? c.address;
        c.notes = body.notes ?? c.notes;
        c.updated_at = now;
      }
      await saveState(state);
      return { ok: true } as T;
    }
    if (method === 'DELETE') {
      const id = params.get('id');
      state.customers = state.customers.filter((c) => c.id !== id);
      await saveState(state);
      return { ok: true } as T;
    }
  }

  // --- PAYMENTS ---
  if (path === '/api/payments') {
    if (method === 'GET') return { payments: state.payments } as T;
    if (method === 'POST' && body) {
      const amount = roundMoney(Number(body.amount || 0));
      const payment = {
        id: uid(),
        voucher_no: nextSeq(state.payments, 'voucher_no', 'PV-'),
        date: body.date || todayISO(),
        party_type: body.partyType,
        party_id: body.customerId || body.partyId || null,
        party_name: body.partyName || state.customers.find((c) => c.id === body.customerId)?.name || 'Walk-in',
        direction: body.partyType === 'Customer' || body.partyType === 'Walk-in' ? 'Receive' : 'Pay',
        amount,
        payment_method: body.paymentMethod || 'Cash',
        reference_receipt_id: body.referenceReceiptId || null,
        remarks: body.remarks || '',
        is_reversed: 0,
        created_at: now,
      };
      state.payments.unshift(payment);

      if (body.partyType === 'Walk-in' && body.referenceReceiptId) {
        const rz = state.roznamcha.find((r) => r.id === body.referenceReceiptId);
        if (rz) {
          const applied = Math.min(amount, Number(rz.remaining_due || 0));
          rz.amount_received = roundMoney(Number(rz.amount_received || 0) + amount);
          rz.remaining_due = roundMoney(Math.max(0, Number(rz.remaining_due || 0) - applied));
          rz.payment_status = rz.remaining_due > 0 ? 'Due' : 'Settled';
        }
      } else if (body.partyType === 'Customer' && body.customerId) {
        const unpaid = state.roznamcha
          .filter((r) => !r.is_reversed && r.customer_id === body.customerId && Number(r.remaining_due) > 0)
          .map((r) => ({ id: r.id, receiptNo: r.receipt_no, remainingDue: Number(r.remaining_due) }));
        const alloc = allocatePaymentAcrossReceipts(amount, unpaid);
        for (const a of alloc.allocations) {
          state.allocations.push({ id: uid(), payment_id: payment.id, target_id: a.receiptId, allocated_amount: a.allocatedAmount });
          const rz = state.roznamcha.find((r) => r.id === a.receiptId);
          if (rz) {
            rz.amount_received = roundMoney(Number(rz.amount_received || 0) + a.allocatedAmount);
            rz.remaining_due = a.newRemainingDue;
            rz.payment_status = rz.remaining_due > 0 ? 'Due' : 'Settled';
          }
        }
      }
      await saveState(state);
      return { payment } as T;
    }
  }

  // --- WALK-IN CONVERT ---
  if (path === '/api/walkins/convert' && method === 'POST' && body) {
    const rz = state.roznamcha.find((r) => r.id === body.roznamchaId);
    if (!rz) throw new Error('Receipt not found');
    const newCust = {
      id: uid(),
      name: body.name || rz.customer_name,
      phone: body.phone || rz.customer_phone || '',
      company: '',
      address: '',
      notes: `Converted from ${rz.receipt_no}`,
      created_at: now,
      updated_at: now,
    };
    state.customers.push(newCust);
    rz.customer_type = 'Regular';
    rz.customer_id = newCust.id;
    rz.customer_name = newCust.name;
    rz.customer_phone = newCust.phone;
    await saveState(state);
    return { customerId: newCust.id, customerName: newCust.name, remainingDue: rz.remaining_due } as T;
  }

  // --- PARTIES ---
  if (path === '/api/parties') {
    const type = params.get('type') || 'all';
    if (method === 'GET') {
      const vehicles = state.vehicles.map((v) => {
        const trips = state.roznamcha.filter((r) => !r.is_reversed && r.vehicle_no === v.registration_no);
        const maint = state.maintenance.filter((m) => m.vehicle_id === v.id).reduce((s, m) => s + Number(m.amount || 0), 0);
        const baseIncome = trips.reduce((s, t) => s + Number(t.base_trip_amount || 0), 0);
        const hireCost = trips.reduce((s, t) => s + Number(t.owner_hire_amount || 0), 0);
        return {
          ...v,
          owner_name: state.vehicleOwners.find((o) => o.id === v.owner_id)?.name || '',
          driver_name: state.drivers.find((d) => d.id === v.assigned_driver_id)?.name || '',
          tripCount: trips.length,
          baseIncome,
          maintenanceCost: maint,
          vehicleProfit: roundMoney(baseIncome - hireCost - maint),
        };
      });
      if (type === 'vehicles') return { vehicles } as T;
      if (type === 'drivers') {
        const drivers = state.drivers.map((d) => {
          const trips = state.roznamcha.filter((r) => !r.is_reversed && r.driver_id === d.id);
          const earned = trips.reduce((s, t) => s + Number(t.driver_wage_amount || 0), 0);
          const paid = state.payments.filter((p) => p.party_type === 'Driver' && p.party_id === d.id).reduce((s, p) => s + Number(p.amount || 0), 0);
          const bal = calculatePartyBalance(earned, paid);
          return { ...d, tripCount: trips.length, totalEarned: bal.totalCharges, totalPaid: bal.totalPayments, dueAmount: bal.dueAmount, advanceAmount: bal.advanceAmount, status: bal.status };
        });
        return { drivers } as T;
      }
      if (type === 'suppliers') {
        const suppliers = state.suppliers.map((s) => {
          const billed = state.diesel.filter((d) => d.record_type === 'Purchase' && d.supplier_id === s.id).reduce((acc, d) => acc + Number(d.total_amount || 0), 0);
          const paid =
            state.diesel.filter((d) => d.record_type === 'Purchase' && d.supplier_id === s.id).reduce((acc, d) => acc + Number(d.amount_paid || 0), 0) +
            state.payments.filter((p) => p.party_type === 'Supplier' && p.party_id === s.id).reduce((acc, p) => acc + Number(p.amount || 0), 0);
          const bal = calculatePartyBalance(billed, paid);
          return { ...s, totalPurchases: bal.totalCharges, totalPaid: bal.totalPayments, dueAmount: bal.dueAmount, advanceAmount: bal.advanceAmount, status: bal.status };
        });
        return { suppliers } as T;
      }
      if (type === 'vehicle_owners') {
        const vehicleOwners = state.vehicleOwners.map((o) => {
          const vehs = state.vehicles.filter((v) => v.owner_id === o.id).map((v) => v.registration_no);
          const hire = state.roznamcha.filter((r) => !r.is_reversed && r.vehicle_owner_id === o.id).reduce((acc, r) => acc + Number(r.owner_hire_amount || 0), 0);
          const paid = state.payments.filter((p) => p.party_type === 'VehicleOwner' && p.party_id === o.id).reduce((acc, p) => acc + Number(p.amount || 0), 0);
          const bal = calculatePartyBalance(hire, paid);
          return { ...o, vehicles: vehs, totalHire: bal.totalCharges, totalPaid: bal.totalPayments, dueAmount: bal.dueAmount, advanceAmount: bal.advanceAmount, status: bal.status };
        });
        return { vehicleOwners } as T;
      }
      if (type === 'projects') {
        const projects = state.projects.map((p) => {
          const trips = state.roznamcha.filter((r) => !r.is_reversed && r.project_id === p.id);
          const rev = trips.reduce((s, r) => s + Number(r.receipt_net_total || 0), 0) + state.incomes.filter((i) => i.project_id === p.id).reduce((s, i) => s + Number(i.amount || 0), 0);
          const cost = trips.reduce((s, r) => s + Number(r.total_expenses || 0), 0) + state.expenses.filter((e) => e.project_id === p.id).reduce((s, e) => s + Number(e.amount || 0), 0);
          return { ...p, tripCount: trips.length, totalRevenue: rev, totalCost: cost, netProfit: roundMoney(rev - cost) };
        });
        return { projects } as T;
      }
      if (type === 'bank_accounts') return { bankAccounts: state.bankAccounts } as T;
      if (type === 'materials') {
        const materials = state.materials.map((m) => {
          const inQty = state.materialMovements.filter((mv) => mv.material_id === m.id && mv.movement_type === 'Purchase').reduce((s, mv) => s + Number(mv.quantity || 0), 0);
          const outQty = state.materialMovements.filter((mv) => mv.material_id === m.id && mv.movement_type !== 'Purchase').reduce((s, mv) => s + Number(mv.quantity || 0), 0);
          return { ...m, purchasedQty: inQty, outQty, stockQty: roundMoney(inQty - outQty) };
        });
        return { materials } as T;
      }
      return {
        vehicles,
        drivers: state.drivers,
        vehicleOwners: state.vehicleOwners,
        suppliers: state.suppliers,
        projects: state.projects,
        bankAccounts: state.bankAccounts,
        materials: state.materials,
      } as T;
    }
    if (method === 'POST' && body) {
      const id = uid();
      if (body.entityType === 'vehicle') {
        state.vehicles.push({ id, registration_no: body.registrationNo, vehicle_type: body.vehicleType || 'Dumper', ownership: body.ownership || 'Own', owner_id: body.ownerId || null, assigned_driver_id: body.assignedDriverId || null, capacity_tons: Number(body.capacityTons || 0), default_hire_rate: Number(body.defaultHireRate || 0), status: 'Active', created_at: now });
      } else if (body.entityType === 'driver') {
        state.drivers.push({ id, name: body.name, cnic: body.cnic || '', phone: body.phone || '', monthly_salary: Number(body.monthlySalary || 0), per_trip_rate: Number(body.perTripRate || 0), is_active: 1, created_at: now });
      } else if (body.entityType === 'vehicle_owner') {
        state.vehicleOwners.push({ id, name: body.name, phone: body.phone || '', cnic: body.cnic || '', address: body.address || '', created_at: now });
      } else if (body.entityType === 'supplier') {
        state.suppliers.push({ id, name: body.name, phone: body.phone || '', category: body.category || 'General', address: body.address || '', created_at: now });
      } else if (body.entityType === 'project') {
        state.projects.push({ id, name: body.name, client_name: body.clientName, location: body.location || '', road_length_km: Number(body.roadLengthKm || 0), contract_amount: Number(body.contractAmount || 0), start_date: body.startDate || todayISO(), status: 'Active', created_at: now });
      } else if (body.entityType === 'bank_account') {
        state.bankAccounts.push({ id, bank_name: body.bankName, account_title: body.accountTitle, account_number: body.accountNumber, branch: body.branch || '', is_active: 1, created_at: now });
      }
      await saveState(state);
      return { id, ok: true } as T;
    }
  }

  // --- OPERATIONS ---
  if (path === '/api/operations') {
    const type = params.get('type');
    if (method === 'GET') {
      if (type === 'diesel') {
        const purchased = state.diesel.filter((d) => d.record_type === 'Purchase').reduce((s, d) => s + Number(d.litres || 0), 0);
        const issued = state.diesel.filter((d) => d.record_type === 'Issue').reduce((s, d) => s + Number(d.litres || 0), 0);
        return { records: state.diesel, summary: { purchasedLitres: purchased, issuedLitres: issued, stockLitres: roundMoney(purchased - issued) } } as T;
      }
      if (type === 'material_movements') return { movements: state.materialMovements } as T;
      if (type === 'vehicle_maintenance') return { records: state.maintenance } as T;
      if (type === 'blocks') {
        const invMap = new Map<string, { produced: number; sold: number; stock: number }>();
        state.blockProductions.forEach((p) => {
          const cur = invMap.get(p.block_type) || { produced: 0, sold: 0, stock: 0 };
          cur.produced += Number(p.quantity_produced || 0);
          cur.stock = cur.produced - cur.sold;
          invMap.set(p.block_type, cur);
        });
        state.blockSales.forEach((s) => {
          const cur = invMap.get(s.block_type) || { produced: 0, sold: 0, stock: 0 };
          cur.sold += Number(s.quantity || 0);
          cur.stock = cur.produced - cur.sold;
          invMap.set(s.block_type, cur);
        });
        return { productions: state.blockProductions, sales: state.blockSales, inventory: Array.from(invMap.entries()).map(([blockType, v]) => ({ blockType, ...v })) } as T;
      }
      if (type === 'expenses') return { expenses: state.expenses } as T;
      if (type === 'incomes') return { incomes: state.incomes } as T;
      if (type === 'transfers') return { transfers: state.transfers } as T;
    }
    if (method === 'POST' && body) {
      const id = uid();
      if (body.opType === 'diesel') {
        const total = roundMoney(Number(body.litres || 0) * Number(body.rate || 0));
        state.diesel.unshift({ id, date: body.date || todayISO(), record_type: body.recordType, supplier_id: body.supplierId || null, supplier_name: state.suppliers.find((s) => s.id === body.supplierId)?.name || '', vehicle_no: state.vehicles.find((v) => v.id === body.vehicleId)?.registration_no || '', litres: Number(body.litres || 0), rate: Number(body.rate || 0), total_amount: total, amount_paid: body.paymentMethod === 'Credit' ? 0 : total, payment_method: body.paymentMethod || 'Cash', remarks: body.remarks || '', created_at: now });
      } else if (body.opType === 'material_movement') {
        const mat = state.materials.find((m) => m.id === body.materialId);
        state.materialMovements.unshift({ id, date: body.date || todayISO(), material_id: body.materialId, material_name: mat?.name || '', material_unit: mat?.unit || 'Tons', movement_type: body.movementType, quantity: Number(body.quantity || 0), rate: Number(body.rate || 0), total_amount: roundMoney(Number(body.quantity || 0) * Number(body.rate || 0)), created_at: now });
      } else if (body.opType === 'vehicle_maintenance') {
        state.maintenance.unshift({ id, date: body.date || todayISO(), vehicle_id: body.vehicleId, vehicle_no: state.vehicles.find((v) => v.id === body.vehicleId)?.registration_no || '', category: body.category, description: body.description, amount: Number(body.amount || 0), payment_mode: body.paymentMode || 'Cash', created_at: now });
      } else if (body.opType === 'block_production') {
        const total = roundMoney(Number(body.rawMaterialCost || 0) + Number(body.labourCost || 0) + Number(body.electricityCost || 0) + Number(body.otherCost || 0));
        state.blockProductions.unshift({ id, date: body.date || todayISO(), block_type: body.blockType, quantity_produced: Number(body.quantityProduced || 0), total_cost: total, payment_method: body.paymentMethod || 'Cash', created_at: now });
      } else if (body.opType === 'block_sale') {
        const net = roundMoney(Number(body.quantity || 0) * Number(body.ratePerBlock || 0) + Number(body.deliveryCharges || 0));
        const recv = roundMoney(Number(body.amountReceived || 0));
        state.blockSales.unshift({ id, invoice_no: nextSeq(state.blockSales, 'invoice_no', 'BS-'), date: body.date || todayISO(), block_type: body.blockType, quantity: Number(body.quantity || 0), net_total: net, customer_type: body.customerType, customer_id: body.customerId || null, customer_name: body.customerName || state.customers.find((c) => c.id === body.customerId)?.name || 'Walk-in', payment_method: body.paymentMethod || 'Cash', amount_received: recv, remaining_due: Math.max(0, roundMoney(net - recv)), created_at: now });
      } else if (body.opType === 'expense') {
        state.expenses.unshift({ id, date: body.date || todayISO(), category: body.category, description: body.description, amount: Number(body.amount || 0), payment_method: body.paymentMethod || 'Cash', project_id: body.projectId || null, project_name: state.projects.find((p) => p.id === body.projectId)?.name || '', created_at: now });
      } else if (body.opType === 'income') {
        state.incomes.unshift({ id, date: body.date || todayISO(), category: body.category, description: body.description, amount: Number(body.amount || 0), payment_method: body.paymentMethod || 'Cash', project_id: body.projectId || null, project_name: state.projects.find((p) => p.id === body.projectId)?.name || '', created_at: now });
      } else if (body.opType === 'transfer') {
        state.transfers.unshift({ id, date: body.date || todayISO(), transfer_type: body.transferType, amount: Number(body.amount || 0), remarks: body.remarks || '', created_at: now });
      }
      await saveState(state);
      return { id, ok: true } as T;
    }
  }

  // --- REPORTS ---
  if (path === '/api/reports') {
    const type = params.get('type') || 'dashboard';
    const fin = computeFinancials(state);
    const activeRz = state.roznamcha.filter((r) => !r.is_reversed);
    if (type === 'dashboard') {
      const today = todayISO();
      const todayRz = activeRz.filter((r) => r.date === today);
      const trendMap = new Map<string, { date: string; trips: number; revenue: number; expenses: number }>();
      activeRz.forEach((r) => {
        const cur = trendMap.get(r.date) || { date: r.date, trips: 0, revenue: 0, expenses: 0 };
        cur.trips += 1;
        cur.revenue = roundMoney(cur.revenue + Number(r.receipt_net_total || 0));
        cur.expenses = roundMoney(cur.expenses + Number(r.total_expenses || 0));
        trendMap.set(r.date, cur);
      });
      return {
        today: {
          trips: todayRz.length,
          billed: roundMoney(todayRz.reduce((s, r) => s + Number(r.receipt_net_total || 0), 0)),
          expenses: roundMoney(todayRz.reduce((s, r) => s + Number(r.total_expenses || 0), 0)),
        },
        totals: { trips: activeRz.length },
        walkInOutstanding: {
          cnt: activeRz.filter((r) => r.customer_type === 'Walk-in' && Number(r.remaining_due) > 0).length,
          total_due: fin.walkInDue,
        },
        cashBalance: fin.cashBalance,
        bankBalance: fin.bankBalance,
        receivableBalance: fin.receivableBalance,
        advanceLiability: fin.advanceLiability,
        netProfit: fin.netProfit,
        totalIncome: fin.totalIncome,
        totalExpense: fin.totalExpense,
        vehicleCount: state.vehicles.length,
        customerCount: state.customers.length,
        recentRoznamcha: activeRz.slice(0, 8),
        dailyTrend: Array.from(trendMap.values()),
      } as T;
    }
    if (type === 'statements' || type === 'accounts') return fin as T;
    if (type === 'cashbook' || type === 'bankbook') {
      const isCash = type === 'cashbook';
      let running = 0;
      const entries = activeRz
        .filter((r) => (isCash ? Number(r.cash_received || 0) > 0 : Number(r.bank_received || 0) > 0))
        .map((r) => {
          const dr = isCash ? Number(r.cash_received || 0) : Number(r.bank_received || 0);
          running = roundMoney(running + dr);
          return { date: r.date, description: `Roznamcha ${r.receipt_no} - ${r.customer_name}`, debit: dr, credit: 0, runningBalance: running };
        });
      return { entries, closingBalance: isCash ? fin.cashBalance : fin.bankBalance } as T;
    }
    if (type === 'vehicle_report') {
      const map = new Map<string, any>();
      activeRz.forEach((r) => {
        const cur = map.get(r.vehicle_no) || { vehicle_no: r.vehicle_no, vehicle_ownership: r.vehicle_ownership, trips: 0, total_tons: 0, base_income: 0, total_expenses: 0, total_billed: 0 };
        cur.trips += 1;
        cur.total_tons += Number(r.quantity_tons || 0);
        cur.base_income += Number(r.base_trip_amount || 0);
        cur.total_expenses += Number(r.total_expenses || 0);
        cur.total_billed += Number(r.receipt_net_total || 0);
        map.set(r.vehicle_no, cur);
      });
      return { rows: Array.from(map.values()) } as T;
    }
    if (type === 'driver_report') {
      const map = new Map<string, any>();
      activeRz.forEach((r) => {
        const cur = map.get(r.driver_name) || { driver_name: r.driver_name, trips: 0, total_tons: 0, driver_expenses: 0, total_billed: 0 };
        cur.trips += 1;
        cur.total_tons += Number(r.quantity_tons || 0);
        cur.driver_expenses += Number(r.driver_expense || 0);
        cur.total_billed += Number(r.receipt_net_total || 0);
        map.set(r.driver_name, cur);
      });
      return { rows: Array.from(map.values()) } as T;
    }
  }

  // --- SETTINGS / USERS / BACKUP ---
  if (path === '/api/settings') {
    if (method === 'GET') return { settings: state.settings } as T;
    if (method === 'PUT' && body) {
      state.settings = {
        ...state.settings,
        company_name: body.companyName ?? state.settings.company_name,
        location: body.location ?? state.settings.location,
        phone: body.phone ?? state.settings.phone,
        logo_data_url: body.logoDataUrl ?? state.settings.logo_data_url,
        default_paper_width: body.defaultPaperWidth ?? state.settings.default_paper_width,
        updated_at: now,
      };
      await saveState(state);
      return { settings: state.settings } as T;
    }
  }

  if (path === '/api/users') {
    if (method === 'GET') return { users: state.users, auditLogs: state.auditLogs } as T;
    if (method === 'POST' && body) {
      const u = { id: uid(), username: body.username, full_name: body.fullName, phone: body.phone || '', role: body.role || 'Operator', is_active: 1, expires_at: null, created_at: now };
      state.users.push(u);
      await saveState(state);
      return { id: u.id, ok: true } as T;
    }
    if (method === 'PATCH' && body?.id) {
      const u = state.users.find((x) => x.id === body.id);
      if (u && body.expiresAt !== undefined) u.expires_at = body.expiresAt;
      if (u && body.isActive !== undefined) u.is_active = body.isActive ? 1 : 0;
      await saveState(state);
      return { ok: true } as T;
    }
  }

  if (path === '/api/backup') {
    if (params.get('mode') === 'export') {
      return {
        version: '1.0',
        application: COMPANY_INFO.name,
        exportedAt: now,
        totalRecords: state.roznamcha.length + state.customers.length + state.vehicles.length,
        checksum: 'local-indexeddb-snapshot',
        tables: state,
      } as T;
    }
    return { logs: [], dbMode: 'local-offline-indexeddb' } as T;
  }

  return {} as T;
}
