import type { BalanceStatus, CustomerType, ExpenseBillingType, PaymentMethod } from './constants';

export interface RoznamchaCalcInput {
  baseTripAmount: number;
  dieselExpense: number;
  driverExpense: number;
  foodExpense: number;
  tollTax: number;
  loadingUnloadingExpense: number;
  otherExpenses: number;
  discount?: number;
  amountReceived: number;
  expenseBilling?: {
    diesel?: ExpenseBillingType;
    driver?: ExpenseBillingType;
    food?: ExpenseBillingType;
    toll?: ExpenseBillingType;
    loadingUnloading?: ExpenseBillingType;
    other?: ExpenseBillingType;
  };
}

export interface RoznamchaCalcResult {
  baseTripAmount: number;
  totalExpenses: number;
  totalChargeableExpenses: number;
  totalInternalExpenses: number;
  discount: number;
  receiptNetTotal: number;
  amountReceived: number;
  remainingDue: number;
  advanceAmount: number;
  paymentStatus: BalanceStatus;
}

export function roundMoney(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

/**
 * Mandatory Roznamcha calculation engine:
 * - Total Expenses = sum of all 6 expense lines.
 * - All expenses default to 'customer_billable' unless explicitly marked 'internal_only'.
 * - Receipt Net Total = Base Trip Amount + Total Chargeable Expenses - Discount.
 * - Remaining Due = max(0, Receipt Net Total - Amount Received).
 * - Advance = max(0, Amount Received - Receipt Net Total).
 * - Payment Status = 'Due' | 'Advance' | 'Settled'.
 */
export function calculateRoznamcha(input: RoznamchaCalcInput): RoznamchaCalcResult {
  const baseTripAmount = roundMoney(Math.max(0, Number(input.baseTripAmount || 0)));
  const diesel = roundMoney(Math.max(0, Number(input.dieselExpense || 0)));
  const driver = roundMoney(Math.max(0, Number(input.driverExpense || 0)));
  const food = roundMoney(Math.max(0, Number(input.foodExpense || 0)));
  const toll = roundMoney(Math.max(0, Number(input.tollTax || 0)));
  const loading = roundMoney(Math.max(0, Number(input.loadingUnloadingExpense || 0)));
  const other = roundMoney(Math.max(0, Number(input.otherExpenses || 0)));
  const discount = roundMoney(Math.max(0, Number(input.discount || 0)));
  const amountReceived = roundMoney(Math.max(0, Number(input.amountReceived || 0)));

  const billing = input.expenseBilling || {};
  const lines: Array<{ amount: number; type: ExpenseBillingType }> = [
    { amount: diesel, type: billing.diesel ?? 'customer_billable' },
    { amount: driver, type: billing.driver ?? 'customer_billable' },
    { amount: food, type: billing.food ?? 'customer_billable' },
    { amount: toll, type: billing.toll ?? 'customer_billable' },
    { amount: loading, type: billing.loadingUnloading ?? 'customer_billable' },
    { amount: other, type: billing.other ?? 'customer_billable' },
  ];

  const totalExpenses = roundMoney(lines.reduce((s, l) => s + l.amount, 0));
  const totalChargeableExpenses = roundMoney(
    lines.filter((l) => l.type === 'customer_billable').reduce((s, l) => s + l.amount, 0)
  );
  const totalInternalExpenses = roundMoney(
    lines.filter((l) => l.type === 'internal_only').reduce((s, l) => s + l.amount, 0)
  );

  const receiptNetTotal = roundMoney(Math.max(0, baseTripAmount + totalChargeableExpenses - discount));
  const diff = roundMoney(receiptNetTotal - amountReceived);

  let remainingDue = 0;
  let advanceAmount = 0;
  let paymentStatus: BalanceStatus = 'Settled';

  if (diff > 0) {
    remainingDue = diff;
    paymentStatus = 'Due';
  } else if (diff < 0) {
    advanceAmount = roundMoney(Math.abs(diff));
    paymentStatus = 'Advance';
  }

  return {
    baseTripAmount,
    totalExpenses,
    totalChargeableExpenses,
    totalInternalExpenses,
    discount,
    receiptNetTotal,
    amountReceived,
    remainingDue,
    advanceAmount,
    paymentStatus,
  };
}

export interface PartyBalance {
  totalCharges: number;
  totalPayments: number;
  dueAmount: number;
  advanceAmount: number;
  status: BalanceStatus;
}

/**
 * Pure balance calculation with NO Opening Balance.
 * For customers: totalCharges = sum of invoices, totalPayments = sum of payments received.
 * For suppliers / drivers / vehicle owners: totalCharges = sum of bills/earnings, totalPayments = sum of payments made.
 * In both cases:
 *   net = totalCharges - totalPayments
 *   net > 0 => Due
 *   net < 0 => Advance
 *   net === 0 => Settled
 */
export function calculatePartyBalance(totalCharges: number, totalPayments: number): PartyBalance {
  const charges = roundMoney(totalCharges);
  const payments = roundMoney(totalPayments);
  const net = roundMoney(charges - payments);

  if (net > 0) {
    return {
      totalCharges: charges,
      totalPayments: payments,
      dueAmount: net,
      advanceAmount: 0,
      status: 'Due',
    };
  }
  if (net < 0) {
    return {
      totalCharges: charges,
      totalPayments: payments,
      dueAmount: 0,
      advanceAmount: roundMoney(Math.abs(net)),
      status: 'Advance',
    };
  }
  return {
    totalCharges: charges,
    totalPayments: payments,
    dueAmount: 0,
    advanceAmount: 0,
    status: 'Settled',
  };
}

export interface DoubleEntryLine {
  accountCode: string;
  debit: number;
  credit: number;
  memo?: string;
}

/**
 * Generates strictly balanced double-entry journal lines for a Roznamcha receipt.
 * - Customer Advances are posted to Liability (2100), NEVER Revenue.
 * - Chargeable expenses are posted to Chargeable Expense Recovery (4010) so expenses are not double-counted.
 * - Internal-only expenses (if any) are recorded as Debit Expense (5020) / Credit Cash (1000).
 */
export function buildRoznamchaJournalLines(params: {
  calc: RoznamchaCalcResult;
  customerType: CustomerType;
  paymentMethod: PaymentMethod;
  cashReceived?: number;
  bankReceived?: number;
  receiptNo: string;
}): DoubleEntryLine[] {
  const { calc, customerType, paymentMethod, receiptNo } = params;
  const lines: DoubleEntryLine[] = [];

  const receivableCode = customerType === 'Regular' ? '1100' : '1110';
  const netBaseRevenue = roundMoney(Math.max(0, calc.baseTripAmount - calc.discount));

  // Debits: Cash / Bank / Receivable
  if (calc.amountReceived > 0) {
    if (paymentMethod === 'Bank') {
      lines.push({ accountCode: '1010', debit: calc.amountReceived, credit: 0, memo: `Bank received ${receiptNo}` });
    } else if (paymentMethod === 'Mixed') {
      const cashPart = roundMoney(params.cashReceived ?? calc.amountReceived);
      const bankPart = roundMoney(params.bankReceived ?? Math.max(0, calc.amountReceived - cashPart));
      if (cashPart > 0) {
        lines.push({ accountCode: '1000', debit: cashPart, credit: 0, memo: `Cash received ${receiptNo}` });
      }
      if (bankPart > 0) {
        lines.push({ accountCode: '1010', debit: bankPart, credit: 0, memo: `Bank received ${receiptNo}` });
      }
    } else {
      lines.push({ accountCode: '1000', debit: calc.amountReceived, credit: 0, memo: `Cash received ${receiptNo}` });
    }
  }

  if (calc.remainingDue > 0) {
    lines.push({
      accountCode: receivableCode,
      debit: calc.remainingDue,
      credit: 0,
      memo: `Receivable ${receiptNo}`,
    });
  }

  // Credits: Base Trip Revenue + Chargeable Expense Recovery + Customer Advance Liability
  if (netBaseRevenue > 0) {
    lines.push({
      accountCode: '4000',
      debit: 0,
      credit: netBaseRevenue,
      memo: `Trip revenue ${receiptNo}`,
    });
  }

  if (calc.totalChargeableExpenses > 0) {
    lines.push({
      accountCode: '4010',
      debit: 0,
      credit: calc.totalChargeableExpenses,
      memo: `Billable expenses ${receiptNo}`,
    });
  }

  if (calc.advanceAmount > 0) {
    lines.push({
      accountCode: '2100',
      debit: 0,
      credit: calc.advanceAmount,
      memo: `Customer advance ${receiptNo}`,
    });
  }

  // Internal-only expenses (company-borne, not billed to customer)
  if (calc.totalInternalExpenses > 0) {
    lines.push({
      accountCode: '5020',
      debit: calc.totalInternalExpenses,
      credit: 0,
      memo: `Internal trip expense ${receiptNo}`,
    });
    lines.push({
      accountCode: '1000',
      debit: 0,
      credit: calc.totalInternalExpenses,
      memo: `Cash paid internal expense ${receiptNo}`,
    });
  }

  verifyJournalBalance(lines);
  return lines;
}

export function verifyJournalBalance(lines: DoubleEntryLine[]): void {
  const totalDebit = roundMoney(lines.reduce((s, l) => s + l.debit, 0));
  const totalCredit = roundMoney(lines.reduce((s, l) => s + l.credit, 0));
  if (Math.abs(totalDebit - totalCredit) > 0.01) {
    throw new Error(`Unbalanced journal entry: Debit ${totalDebit} !== Credit ${totalCredit}`);
  }
}

export interface OutstandingReceiptItem {
  id: string;
  receiptNo: string;
  remainingDue: number;
}

export interface PaymentAllocationResult {
  allocations: Array<{ receiptId: string; receiptNo: string; allocatedAmount: number; newRemainingDue: number }>;
  unallocatedAdvance: number;
}

/**
 * Allocates a single payment across one or more outstanding receipts (FIFO or user-selected order).
 * Any excess becomes customer Advance (Liability).
 */
export function allocatePaymentAcrossReceipts(
  paymentAmount: number,
  receipts: OutstandingReceiptItem[]
): PaymentAllocationResult {
  let remaining = roundMoney(Math.max(0, paymentAmount));
  const allocations: PaymentAllocationResult['allocations'] = [];

  for (const r of receipts) {
    if (remaining <= 0) break;
    const due = roundMoney(Math.max(0, r.remainingDue));
    if (due <= 0) continue;
    const applied = roundMoney(Math.min(remaining, due));
    allocations.push({
      receiptId: r.id,
      receiptNo: r.receiptNo,
      allocatedAmount: applied,
      newRemainingDue: roundMoney(due - applied),
    });
    remaining = roundMoney(remaining - applied);
  }

  return {
    allocations,
    unallocatedAdvance: remaining,
  };
}
