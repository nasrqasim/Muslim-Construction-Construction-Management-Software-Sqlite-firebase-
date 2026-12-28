import { v4 as uuidv4 } from 'uuid';
import type { Client } from '@libsql/client';
import { ensureDatabaseInitialized, getLibsqlClient } from '@/db';
import {
  allocatePaymentAcrossReceipts,
  buildRoznamchaJournalLines,
  calculatePartyBalance,
  calculateRoznamcha,
  roundMoney,
  verifyJournalBalance,
  type DoubleEntryLine,
} from './calculations';
import type {
  BalanceStatus,
  CustomerType,
  ExpenseBillingType,
  PaymentMethod,
  VehicleOwnership,
} from './constants';
import type { SessionUser } from './auth';

export async function nextSequence(
  client: Client,
  table: string,
  column: string,
  prefix: string,
  padLength = 5
): Promise<string> {
  const res = await client.execute(
    `SELECT ${column} as val FROM ${table} WHERE ${column} LIKE '${prefix}%' ORDER BY ${column} DESC LIMIT 1`
  );
  let nextNum = 1;
  if (res.rows.length > 0 && res.rows[0].val) {
    const raw = String(res.rows[0].val).replace(prefix, '');
    const parsed = parseInt(raw, 10);
    if (Number.isFinite(parsed) && parsed > 0) {
      nextNum = parsed + 1;
    }
  }
  return `${prefix}${String(nextNum).padStart(padLength, '0')}`;
}

export async function postJournalEntry(
  client: Client,
  params: {
    date: string;
    referenceType: string;
    referenceId: string;
    description: string;
    createdBy: string;
    lines: DoubleEntryLine[];
  }
): Promise<string> {
  const nonZeroLines = params.lines.filter((l) => l.debit > 0 || l.credit > 0);
  if (nonZeroLines.length === 0) return '';

  verifyJournalBalance(nonZeroLines);

  const entryId = uuidv4();
  const now = new Date().toISOString();

  await client.execute({
    sql: `INSERT INTO journal_entries (id, date, reference_type, reference_id, description, created_by, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)`,
    args: [
      entryId,
      params.date,
      params.referenceType,
      params.referenceId,
      params.description,
      params.createdBy,
      now,
    ],
  });

  for (const line of nonZeroLines) {
    await client.execute({
      sql: `INSERT INTO journal_lines (id, journal_entry_id, account_code, debit, credit, memo)
            VALUES (?, ?, ?, ?, ?, ?)`,
      args: [
        uuidv4(),
        entryId,
        line.accountCode,
        roundMoney(line.debit),
        roundMoney(line.credit),
        line.memo || '',
      ],
    });
  }

  return entryId;
}

export async function writeAuditLog(
  client: Client,
  params: {
    user: Pick<SessionUser, 'id' | 'username'>;
    action: string;
    entityType: string;
    entityId: string;
    details?: string;
  }
): Promise<void> {
  await client.execute({
    sql: `INSERT INTO audit_logs (id, user_id, username, action, entity_type, entity_id, details, created_at)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      uuidv4(),
      params.user.id,
      params.user.username,
      params.action,
      params.entityType,
      params.entityId,
      params.details || '',
      new Date().toISOString(),
    ],
  });
}

export interface CreateRoznamchaInput {
  id?: string;
  idempotencyKey?: string;
  date: string;
  vehicleId?: string | null;
  vehicleNo: string;
  vehicleOwnership: VehicleOwnership;
  vehicleOwnerId?: string | null;
  ownerHireAmount?: number;
  driverId?: string | null;
  driverName: string;
  driverWageAmount?: number;
  projectId?: string | null;
  projectName?: string;
  tripNumber?: string;
  loadingLocation?: string;
  unloadingLocation?: string;
  materialName: string;
  quantityTons: number;
  rate: number;
  baseTripAmount: number;
  dieselLitres?: number;
  dieselRate?: number;
  dieselExpense?: number;
  driverExpense?: number;
  foodExpense?: number;
  tollTax?: number;
  loadingUnloadingExpense?: number;
  otherExpenses?: number;
  expenseBilling?: {
    diesel?: ExpenseBillingType;
    driver?: ExpenseBillingType;
    food?: ExpenseBillingType;
    toll?: ExpenseBillingType;
    loadingUnloading?: ExpenseBillingType;
    other?: ExpenseBillingType;
  };
  discount?: number;
  customerType: CustomerType;
  customerId?: string | null;
  customerName?: string;
  customerPhone?: string;
  paymentMethod: PaymentMethod;
  bankAccountId?: string | null;
  cashReceived?: number;
  bankReceived?: number;
  amountReceived: number;
  remarks?: string;
}

export async function createRoznamchaEntry(
  input: CreateRoznamchaInput,
  user: SessionUser
) {
  await ensureDatabaseInitialized();
  const client = getLibsqlClient();

  const idempotencyKey = input.idempotencyKey || uuidv4();
  const existing = await client.execute({
    sql: `SELECT * FROM roznamcha_entries WHERE idempotency_key = ? LIMIT 1`,
    args: [idempotencyKey],
  });
  if (existing.rows.length > 0) {
    return { entry: existing.rows[0], deduplicated: true };
  }

  if (!input.paymentMethod) {
    throw new Error('Payment method (Cash, Credit, Bank, or Mixed) must be explicitly selected.');
  }
  if (!input.customerType) {
    throw new Error('Customer type (Regular or Walk-in) must be explicitly selected.');
  }

  let resolvedCustomerName = (input.customerName || '').trim();
  let resolvedCustomerPhone = (input.customerPhone || '').trim();
  let resolvedCustomerId: string | null = null;

  if (input.customerType === 'Regular') {
    if (!input.customerId) {
      throw new Error('Please select an existing Regular Customer.');
    }
    const custRes = await client.execute({
      sql: `SELECT id, name, phone FROM customers WHERE id = ? LIMIT 1`,
      args: [input.customerId],
    });
    if (custRes.rows.length === 0) {
      throw new Error('Selected Regular Customer not found.');
    }
    resolvedCustomerId = String(custRes.rows[0].id);
    resolvedCustomerName = String(custRes.rows[0].name);
    resolvedCustomerPhone = String(custRes.rows[0].phone || '');
  } else {
    // Walk-in customer: NEVER insert into regular customers table
    resolvedCustomerId = null;
    if (!resolvedCustomerName) {
      resolvedCustomerName = 'Walk-in Customer';
    }
  }

  // Resolve diesel expense: use explicitly entered amount, or litres * rate if not provided
  const dieselLitres = roundMoney(Number(input.dieselLitres || 0));
  const dieselRate = roundMoney(Number(input.dieselRate || 0));
  const dieselExpense =
    input.dieselExpense !== undefined && input.dieselExpense !== null
      ? roundMoney(Number(input.dieselExpense))
      : roundMoney(dieselLitres * dieselRate);

  const calc = calculateRoznamcha({
    baseTripAmount: Number(input.baseTripAmount || 0),
    dieselExpense,
    driverExpense: Number(input.driverExpense || 0),
    foodExpense: Number(input.foodExpense || 0),
    tollTax: Number(input.tollTax || 0),
    loadingUnloadingExpense: Number(input.loadingUnloadingExpense || 0),
    otherExpenses: Number(input.otherExpenses || 0),
    discount: Number(input.discount || 0),
    amountReceived: Number(input.amountReceived || 0),
    expenseBilling: input.expenseBilling,
  });

  // Validate walk-in credit has identifying info if unpaid (soft warning allowed, but encourage name/phone)
  let cashReceived = 0;
  let bankReceived = 0;
  if (calc.amountReceived > 0) {
    if (input.paymentMethod === 'Bank') {
      bankReceived = calc.amountReceived;
    } else if (input.paymentMethod === 'Mixed') {
      cashReceived = roundMoney(Number(input.cashReceived || 0));
      bankReceived = roundMoney(Number(input.bankReceived || Math.max(0, calc.amountReceived - cashReceived)));
    } else {
      cashReceived = calc.amountReceived;
    }
  }

  const id = input.id || uuidv4();
  const receiptNo = await nextSequence(client, 'roznamcha_entries', 'receipt_no', 'RZ-', 5);
  const tripNumber =
    (input.tripNumber || '').trim() ||
    (await nextSequence(client, 'roznamcha_entries', 'trip_number', 'TR-', 5));
  const now = new Date().toISOString();

  await client.execute({
    sql: `INSERT INTO roznamcha_entries (
      id, idempotency_key, receipt_no, trip_number, date,
      vehicle_id, vehicle_no, vehicle_ownership, vehicle_owner_id, owner_hire_amount,
      driver_id, driver_name, driver_wage_amount,
      project_id, project_name, loading_location, unloading_location,
      material_name, quantity_tons, rate, base_trip_amount,
      diesel_litres, diesel_rate, diesel_expense, driver_expense, food_expense,
      toll_tax, loading_unloading_expense, other_expenses, expense_billing_json,
      total_expenses, total_chargeable_expenses, total_internal_expenses,
      discount, receipt_net_total,
      customer_type, customer_id, customer_name, customer_phone,
      payment_method, bank_account_id, cash_received, bank_received,
      amount_received, remaining_due, advance_amount, payment_status,
      remarks, is_reversed, created_by, created_at, updated_at
    ) VALUES (
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?,
      ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, ?, ?, ?,
      ?, 0, ?, ?, ?
    )`,
    args: [
      id,
      idempotencyKey,
      receiptNo,
      tripNumber,
      input.date,
      input.vehicleId || null,
      input.vehicleNo.trim(),
      input.vehicleOwnership || 'Own',
      input.vehicleOwnerId || null,
      roundMoney(Number(input.ownerHireAmount || 0)),
      input.driverId || null,
      input.driverName.trim(),
      roundMoney(Number(input.driverWageAmount || 0)),
      input.projectId || null,
      (input.projectName || '').trim(),
      (input.loadingLocation || '').trim(),
      (input.unloadingLocation || '').trim(),
      input.materialName.trim(),
      roundMoney(Number(input.quantityTons || 0)),
      roundMoney(Number(input.rate || 0)),
      calc.baseTripAmount,
      dieselLitres,
      dieselRate,
      dieselExpense,
      roundMoney(Number(input.driverExpense || 0)),
      roundMoney(Number(input.foodExpense || 0)),
      roundMoney(Number(input.tollTax || 0)),
      roundMoney(Number(input.loadingUnloadingExpense || 0)),
      roundMoney(Number(input.otherExpenses || 0)),
      JSON.stringify(input.expenseBilling || {}),
      calc.totalExpenses,
      calc.totalChargeableExpenses,
      calc.totalInternalExpenses,
      calc.discount,
      calc.receiptNetTotal,
      input.customerType,
      resolvedCustomerId,
      resolvedCustomerName,
      resolvedCustomerPhone,
      input.paymentMethod,
      input.bankAccountId || null,
      cashReceived,
      bankReceived,
      calc.amountReceived,
      calc.remainingDue,
      calc.advanceAmount,
      calc.paymentStatus,
      (input.remarks || '').trim(),
      user.username,
      now,
      now,
    ],
  });

  // Post Double-Entry Journal for Roznamcha Receipt
  const journalLines = buildRoznamchaJournalLines({
    calc,
    customerType: input.customerType,
    paymentMethod: input.paymentMethod,
    cashReceived,
    bankReceived,
    receiptNo,
  });

  // Rented vehicle owner payable accrual (if hire amount specified)
  const ownerHire = roundMoney(Number(input.ownerHireAmount || 0));
  if (input.vehicleOwnership === 'Rented' && ownerHire > 0) {
    journalLines.push(
      { accountCode: '5040', debit: ownerHire, credit: 0, memo: `Rented dumper hire ${receiptNo}` },
      { accountCode: '2010', debit: 0, credit: ownerHire, memo: `Vehicle owner payable ${receiptNo}` }
    );
  }

  // Driver per-trip wage accrual (if specified)
  const driverWage = roundMoney(Number(input.driverWageAmount || 0));
  if (driverWage > 0) {
    journalLines.push(
      { accountCode: '5010', debit: driverWage, credit: 0, memo: `Driver trip wage ${receiptNo}` },
      { accountCode: '2020', debit: 0, credit: driverWage, memo: `Driver payable ${receiptNo}` }
    );
  }

  await postJournalEntry(client, {
    date: input.date,
    referenceType: 'Roznamcha',
    referenceId: id,
    description: `Daily Roznamcha ${receiptNo} - Veh ${input.vehicleNo} - ${resolvedCustomerName}`,
    createdBy: user.username,
    lines: journalLines,
  });

  // Record diesel issuance if litres > 0 (for consumption tracking without double-posting journal)
  if (dieselLitres > 0) {
    await client.execute({
      sql: `INSERT OR IGNORE INTO diesel_records (
        id, idempotency_key, date, record_type, vehicle_id, driver_id, project_id, roznamcha_id,
        litres, rate, total_amount, amount_paid, payment_method, remarks, created_by, created_at
      ) VALUES (?, ?, ?, 'Issue', ?, ?, ?, ?, ?, ?, ?, 0, 'Roznamcha', ?, ?, ?)`,
      args: [
        uuidv4(),
        `diesel-rz-${id}`,
        input.date,
        input.vehicleId || null,
        input.driverId || null,
        input.projectId || null,
        id,
        dieselLitres,
        dieselRate,
        dieselExpense,
        `Issued via Roznamcha ${receiptNo} (${input.vehicleNo})`,
        user.username,
        now,
      ],
    });
  }

  await writeAuditLog(client, {
    user,
    action: 'CREATE_ROZNAMCHA',
    entityType: 'roznamcha_entries',
    entityId: id,
    details: `${receiptNo} | Net: Rs. ${calc.receiptNetTotal} | Recv: Rs. ${calc.amountReceived} | Due: Rs. ${calc.remainingDue} | Status: ${calc.paymentStatus}`,
  });

  const saved = await client.execute({
    sql: `SELECT * FROM roznamcha_entries WHERE id = ? LIMIT 1`,
    args: [id],
  });

  return { entry: saved.rows[0], deduplicated: false };
}

export interface CollectPaymentInput {
  idempotencyKey?: string;
  date: string;
  partyType: 'Customer' | 'Walk-in';
  customerId?: string | null;
  referenceReceiptId?: string | null; // required for Walk-in or optional target for Customer
  selectedReceiptIds?: string[]; // optional specific receipts to allocate first
  amount: number;
  paymentMethod: 'Cash' | 'Bank';
  bankAccountId?: string | null;
  remarks?: string;
}

export async function collectCustomerPayment(
  input: CollectPaymentInput,
  user: SessionUser
) {
  await ensureDatabaseInitialized();
  const client = getLibsqlClient();

  const amount = roundMoney(Number(input.amount || 0));
  if (amount <= 0) {
    throw new Error('Payment amount must be greater than 0.');
  }

  const idempotencyKey = input.idempotencyKey || uuidv4();
  const dup = await client.execute({
    sql: `SELECT * FROM payment_receipts WHERE idempotency_key = ? LIMIT 1`,
    args: [idempotencyKey],
  });
  if (dup.rows.length > 0) {
    return { payment: dup.rows[0], deduplicated: true };
  }

  const now = new Date().toISOString();
  const paymentId = uuidv4();
  const voucherNo = await nextSequence(client, 'payment_receipts', 'voucher_no', 'PV-', 5);
  const cashOrBankCode = input.paymentMethod === 'Bank' ? '1010' : '1000';

  if (input.partyType === 'Walk-in') {
    if (!input.referenceReceiptId) {
      throw new Error('Walk-in payment must reference an outstanding receipt.');
    }
    const rzRes = await client.execute({
      sql: `SELECT * FROM roznamcha_entries WHERE id = ? AND is_reversed = 0 LIMIT 1`,
      args: [input.referenceReceiptId],
    });
    if (rzRes.rows.length === 0) {
      throw new Error('Referenced walk-in receipt not found.');
    }
    const rz = rzRes.rows[0];
    const currentDue = roundMoney(Number(rz.remaining_due || 0));
    const appliedToDue = roundMoney(Math.min(amount, currentDue));
    const excessAdvance = roundMoney(Math.max(0, amount - currentDue));
    const newAmountReceived = roundMoney(Number(rz.amount_received || 0) + amount);
    const newRemainingDue = roundMoney(Math.max(0, currentDue - appliedToDue));
    const newAdvance = roundMoney(Number(rz.advance_amount || 0) + excessAdvance);
    const newStatus: BalanceStatus =
      newRemainingDue > 0 ? 'Due' : newAdvance > 0 ? 'Advance' : 'Settled';

    await client.execute({
      sql: `INSERT INTO payment_receipts (
        id, idempotency_key, voucher_no, date, party_type, party_id, party_name, party_phone,
        direction, amount, payment_method, bank_account_id, reference_receipt_id, remarks,
        is_reversed, created_by, created_at
      ) VALUES (?, ?, ?, ?, 'Walk-in', NULL, ?, ?, 'Receive', ?, ?, ?, ?, ?, 0, ?, ?)`,
      args: [
        paymentId,
        idempotencyKey,
        voucherNo,
        input.date,
        String(rz.customer_name || 'Walk-in Customer'),
        String(rz.customer_phone || ''),
        amount,
        input.paymentMethod,
        input.bankAccountId || null,
        String(rz.id),
        (input.remarks || '').trim(),
        user.username,
        now,
      ],
    });

    if (appliedToDue > 0) {
      await client.execute({
        sql: `INSERT INTO payment_allocations (id, payment_id, target_type, target_id, target_ref_no, allocated_amount, created_at)
              VALUES (?, ?, 'Roznamcha', ?, ?, ?, ?)`,
        args: [uuidv4(), paymentId, String(rz.id), String(rz.receipt_no), appliedToDue, now],
      });
    }

    await client.execute({
      sql: `UPDATE roznamcha_entries
            SET amount_received = ?, remaining_due = ?, advance_amount = ?, payment_status = ?, updated_at = ?
            WHERE id = ?`,
      args: [newAmountReceived, newRemainingDue, newAdvance, newStatus, now, String(rz.id)],
    });

    const lines: DoubleEntryLine[] = [
      { accountCode: cashOrBankCode, debit: amount, credit: 0, memo: `Walk-in receipt ${voucherNo}` },
    ];
    if (appliedToDue > 0) {
      lines.push({
        accountCode: '1110',
        debit: 0,
        credit: appliedToDue,
        memo: `Clear walk-in due ${rz.receipt_no}`,
      });
    }
    if (excessAdvance > 0) {
      lines.push({
        accountCode: '2100',
        debit: 0,
        credit: excessAdvance,
        memo: `Walk-in advance ${voucherNo}`,
      });
    }

    await postJournalEntry(client, {
      date: input.date,
      referenceType: 'PaymentReceipt',
      referenceId: paymentId,
      description: `Walk-in Payment ${voucherNo} for ${rz.receipt_no}`,
      createdBy: user.username,
      lines,
    });

    await writeAuditLog(client, {
      user,
      action: 'COLLECT_WALKIN_PAYMENT',
      entityType: 'payment_receipts',
      entityId: paymentId,
      details: `${voucherNo} | Receipt ${rz.receipt_no} | Paid Rs. ${amount} | New Due Rs. ${newRemainingDue}`,
    });

    const saved = await client.execute({
      sql: `SELECT * FROM payment_receipts WHERE id = ? LIMIT 1`,
      args: [paymentId],
    });
    return {
      payment: saved.rows[0],
      newRemainingDue,
      deduplicated: false,
    };
  }

  // Regular Customer Payment Collection with Multi-Receipt Allocation
  if (!input.customerId) {
    throw new Error('Customer is required.');
  }
  const custRes = await client.execute({
    sql: `SELECT * FROM customers WHERE id = ? LIMIT 1`,
    args: [input.customerId],
  });
  if (custRes.rows.length === 0) {
    throw new Error('Customer not found.');
  }
  const customer = custRes.rows[0];

  // Fetch unpaid Roznamcha entries + unpaid Block Sales for this customer
  const unpaidRz = await client.execute({
    sql: `SELECT id, receipt_no as ref_no, remaining_due, amount_received, advance_amount, 'Roznamcha' as target_type
          FROM roznamcha_entries
          WHERE customer_id = ? AND is_reversed = 0 AND remaining_due > 0
          ORDER BY date ASC, created_at ASC`,
    args: [input.customerId],
  });
  const unpaidBs = await client.execute({
    sql: `SELECT id, invoice_no as ref_no, remaining_due, amount_received, advance_amount, 'BlockSale' as target_type
          FROM block_sales
          WHERE customer_id = ? AND remaining_due > 0
          ORDER BY date ASC, created_at ASC`,
    args: [input.customerId],
  });

  let targets = [...unpaidRz.rows, ...unpaidBs.rows].map((r) => ({
    id: String(r.id),
    receiptNo: String(r.ref_no),
    remainingDue: roundMoney(Number(r.remaining_due || 0)),
    amountReceived: roundMoney(Number(r.amount_received || 0)),
    advanceAmount: roundMoney(Number(r.advance_amount || 0)),
    targetType: String(r.target_type) as 'Roznamcha' | 'BlockSale',
  }));

  if (input.selectedReceiptIds && input.selectedReceiptIds.length > 0) {
    const selectedSet = new Set(input.selectedReceiptIds);
    const prioritized = targets.filter((t) => selectedSet.has(t.id));
    const rest = targets.filter((t) => !selectedSet.has(t.id));
    targets = [...prioritized, ...rest];
  }

  const allocationResult = allocatePaymentAcrossReceipts(amount, targets);
  const totalAllocated = roundMoney(
    allocationResult.allocations.reduce((s, a) => s + a.allocatedAmount, 0)
  );
  const unallocatedAdvance = allocationResult.unallocatedAdvance;

  await client.execute({
    sql: `INSERT INTO payment_receipts (
      id, idempotency_key, voucher_no, date, party_type, party_id, party_name, party_phone,
      direction, amount, payment_method, bank_account_id, reference_receipt_id, remarks,
      is_reversed, created_by, created_at
    ) VALUES (?, ?, ?, ?, 'Customer', ?, ?, ?, 'Receive', ?, ?, ?, ?, ?, 0, ?, ?)`,
    args: [
      paymentId,
      idempotencyKey,
      voucherNo,
      input.date,
      String(customer.id),
      String(customer.name),
      String(customer.phone || ''),
      amount,
      input.paymentMethod,
      input.bankAccountId || null,
      input.referenceReceiptId || null,
      (input.remarks || '').trim(),
      user.username,
      now,
    ],
  });

  for (const alloc of allocationResult.allocations) {
    const target = targets.find((t) => t.id === alloc.receiptId)!;
    await client.execute({
      sql: `INSERT INTO payment_allocations (id, payment_id, target_type, target_id, target_ref_no, allocated_amount, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)`,
      args: [
        uuidv4(),
        paymentId,
        target.targetType,
        target.id,
        target.receiptNo,
        alloc.allocatedAmount,
        now,
      ],
    });

    const updatedReceived = roundMoney(target.amountReceived + alloc.allocatedAmount);
    const updatedDue = alloc.newRemainingDue;
    const updatedStatus: BalanceStatus = updatedDue > 0 ? 'Due' : 'Settled';

    if (target.targetType === 'Roznamcha') {
      await client.execute({
        sql: `UPDATE roznamcha_entries SET amount_received = ?, remaining_due = ?, payment_status = ?, updated_at = ? WHERE id = ?`,
        args: [updatedReceived, updatedDue, updatedStatus, now, target.id],
      });
    } else {
      await client.execute({
        sql: `UPDATE block_sales SET amount_received = ?, remaining_due = ?, payment_status = ? WHERE id = ?`,
        args: [updatedReceived, updatedDue, updatedStatus, target.id],
      });
    }
  }

  const lines: DoubleEntryLine[] = [
    { accountCode: cashOrBankCode, debit: amount, credit: 0, memo: `Customer payment ${voucherNo}` },
  ];
  if (totalAllocated > 0) {
    lines.push({
      accountCode: '1100',
      debit: 0,
      credit: totalAllocated,
      memo: `Customer receivable settlement ${voucherNo}`,
    });
  }
  if (unallocatedAdvance > 0) {
    lines.push({
      accountCode: '2100',
      debit: 0,
      credit: unallocatedAdvance,
      memo: `Customer advance liability ${voucherNo}`,
    });
  }

  await postJournalEntry(client, {
    date: input.date,
    referenceType: 'PaymentReceipt',
    referenceId: paymentId,
    description: `Payment ${voucherNo} from ${customer.name}`,
    createdBy: user.username,
    lines,
  });

  await writeAuditLog(client, {
    user,
    action: 'COLLECT_CUSTOMER_PAYMENT',
    entityType: 'payment_receipts',
    entityId: paymentId,
    details: `${voucherNo} | ${customer.name} | Amount Rs. ${amount} | Allocated Rs. ${totalAllocated} | Advance Rs. ${unallocatedAdvance}`,
  });

  const saved = await client.execute({
    sql: `SELECT * FROM payment_receipts WHERE id = ? LIMIT 1`,
    args: [paymentId],
  });

  return {
    payment: saved.rows[0],
    allocations: allocationResult.allocations,
    unallocatedAdvance,
    deduplicated: false,
  };
}

export async function convertWalkInToRegularCustomer(
  roznamchaId: string,
  targetCustomer: { existingCustomerId?: string; name?: string; phone?: string },
  user: SessionUser
) {
  await ensureDatabaseInitialized();
  const client = getLibsqlClient();

  const rzRes = await client.execute({
    sql: `SELECT * FROM roznamcha_entries WHERE id = ? AND customer_type = 'Walk-in' LIMIT 1`,
    args: [roznamchaId],
  });
  if (rzRes.rows.length === 0) {
    throw new Error('Walk-in Roznamcha entry not found.');
  }
  const rz = rzRes.rows[0];
  const now = new Date().toISOString();

  let customerId = targetCustomer.existingCustomerId || '';
  let customerName = (targetCustomer.name || String(rz.customer_name || '')).trim();
  let customerPhone = (targetCustomer.phone || String(rz.customer_phone || '')).trim();

  if (customerId) {
    const existing = await client.execute({
      sql: `SELECT * FROM customers WHERE id = ? LIMIT 1`,
      args: [customerId],
    });
    if (existing.rows.length === 0) throw new Error('Target customer not found.');
    customerName = String(existing.rows[0].name);
    customerPhone = String(existing.rows[0].phone || '');
  } else {
    if (!customerName || customerName === 'Walk-in Customer') {
      throw new Error('Please provide a valid customer name to convert to a Regular Customer.');
    }
    customerId = uuidv4();
    await client.execute({
      sql: `INSERT INTO customers (id, name, phone, company, address, notes, created_at, updated_at)
            VALUES (?, ?, ?, '', '', 'Converted from Walk-in Receipt ${rz.receipt_no}', ?, ?)`,
      args: [customerId, customerName, customerPhone, now, now],
    });
  }

  // Update the original receipt without duplicating the debt!
  await client.execute({
    sql: `UPDATE roznamcha_entries
          SET customer_type = 'Regular', customer_id = ?, customer_name = ?, customer_phone = ?, updated_at = ?
          WHERE id = ?`,
    args: [customerId, customerName, customerPhone, now, roznamchaId],
  });

  // Also link any walk-in payment receipts made against this receipt to the regular customer
  await client.execute({
    sql: `UPDATE payment_receipts
          SET party_type = 'Customer', party_id = ?, party_name = ?, party_phone = ?
          WHERE reference_receipt_id = ? AND party_type = 'Walk-in'`,
    args: [customerId, customerName, customerPhone, roznamchaId],
  });

  // Reclassify remaining due in GL from Walk-in Receivables (1110) to Regular Customer Receivables (1100)
  const remainingDue = roundMoney(Number(rz.remaining_due || 0));
  if (remainingDue > 0) {
    await postJournalEntry(client, {
      date: now.split('T')[0],
      referenceType: 'WalkInConversion',
      referenceId: roznamchaId,
      description: `Reclassify Walk-in ${rz.receipt_no} to Regular Customer ${customerName}`,
      createdBy: user.username,
      lines: [
        { accountCode: '1100', debit: remainingDue, credit: 0, memo: `Transfer from Walk-in ${rz.receipt_no}` },
        { accountCode: '1110', debit: 0, credit: remainingDue, memo: `Clear Walk-in receivable ${rz.receipt_no}` },
      ],
    });
  }

  await writeAuditLog(client, {
    user,
    action: 'CONVERT_WALKIN_TO_REGULAR',
    entityType: 'customers',
    entityId: customerId,
    details: `Converted ${rz.receipt_no} to Regular Customer ${customerName} (Due: Rs. ${remainingDue})`,
  });

  return { customerId, customerName, remainingDue };
}

export async function getCustomerLedger(customerId: string) {
  await ensureDatabaseInitialized();
  const client = getLibsqlClient();

  const custRes = await client.execute({
    sql: `SELECT * FROM customers WHERE id = ? LIMIT 1`,
    args: [customerId],
  });
  if (custRes.rows.length === 0) return null;
  const customer = custRes.rows[0];

  const rzRes = await client.execute({
    sql: `SELECT * FROM roznamcha_entries WHERE customer_id = ? AND is_reversed = 0 ORDER BY date DESC, created_at DESC`,
    args: [customerId],
  });

  const bsRes = await client.execute({
    sql: `SELECT * FROM block_sales WHERE customer_id = ? ORDER BY date DESC, created_at DESC`,
    args: [customerId],
  });

  const payRes = await client.execute({
    sql: `SELECT * FROM payment_receipts WHERE party_type = 'Customer' AND party_id = ? AND is_reversed = 0 ORDER BY date DESC, created_at DESC`,
    args: [customerId],
  });

  const rzCharges = rzRes.rows.reduce((s, r) => s + Number(r.receipt_net_total || 0), 0);
  const rzExpensesBilled = rzRes.rows.reduce((s, r) => s + Number(r.total_chargeable_expenses || 0), 0);
  const bsCharges = bsRes.rows.reduce((s, r) => s + Number(r.net_total || 0), 0);

  // Payments include initial cash/bank collected on Roznamcha & BlockSales PLUS subsequent PaymentReceipts
  // Wait: When subsequent PaymentReceipts are allocated to Roznamcha, roznamcha.amount_received is updated!
  // So to NEVER double-count payments:
  // Total payments = sum(initial received on Roznamcha & BlockSales) + sum(payment_receipts)
  // OR cleanly: sum(allocations from payment_receipts) was already added to amount_received, so:
  // initialReceivedOnRz = rz.amount_received - sum(allocations for that rz)
  const allocRes = await client.execute({
    sql: `SELECT pa.* FROM payment_allocations pa
          INNER JOIN payment_receipts pr ON pr.id = pa.payment_id
          WHERE pr.party_type = 'Customer' AND pr.party_id = ? AND pr.is_reversed = 0`,
    args: [customerId],
  });
  const totalAllocatedViaPayments = allocRes.rows.reduce(
    (s, a) => s + Number(a.allocated_amount || 0),
    0
  );

  const rzAmountReceivedSum = rzRes.rows.reduce((s, r) => s + Number(r.amount_received || 0), 0);
  const bsAmountReceivedSum = bsRes.rows.reduce((s, r) => s + Number(r.amount_received || 0), 0);
  const paymentReceiptsSum = payRes.rows.reduce((s, p) => s + Number(p.amount || 0), 0);

  // Exact non-duplicated total payments:
  // (rzAmountReceivedSum + bsAmountReceivedSum - totalAllocatedViaPayments) is the initial payment at invoice time,
  // plus paymentReceiptsSum is all subsequent payments collected (including any unallocated advance).
  const totalCharges = roundMoney(rzCharges + bsCharges);
  const totalPayments = roundMoney(
    rzAmountReceivedSum + bsAmountReceivedSum - totalAllocatedViaPayments + paymentReceiptsSum
  );

  const balance = calculatePartyBalance(totalCharges, totalPayments);

  return {
    customer,
    summary: {
      ...balance,
      totalExpensesBilled: roundMoney(rzExpensesBilled),
      unpaidReceiptsCount:
        rzRes.rows.filter((r) => Number(r.remaining_due || 0) > 0).length +
        bsRes.rows.filter((r) => Number(r.remaining_due || 0) > 0).length,
      settledReceiptsCount:
        rzRes.rows.filter((r) => Number(r.remaining_due || 0) <= 0).length +
        bsRes.rows.filter((r) => Number(r.remaining_due || 0) <= 0).length,
    },
    roznamchaEntries: rzRes.rows,
    blockSales: bsRes.rows,
    payments: payRes.rows,
  };
}

export async function getTrialBalanceAndStatements(fromDate?: string, toDate?: string) {
  await ensureDatabaseInitialized();
  const client = getLibsqlClient();

  const whereParts: string[] = [];
  const args: string[] = [];
  if (fromDate) {
    whereParts.push('je.date >= ?');
    args.push(fromDate);
  }
  if (toDate) {
    whereParts.push('je.date <= ?');
    args.push(toDate);
  }
  const whereClause = whereParts.length > 0 ? `WHERE ${whereParts.join(' AND ')}` : '';

  const res = await client.execute({
    sql: `SELECT a.code, a.name, a.type,
                 COALESCE(SUM(jl.debit), 0) as total_debit,
                 COALESCE(SUM(jl.credit), 0) as total_credit
          FROM accounts a
          LEFT JOIN journal_lines jl ON jl.account_code = a.code
          LEFT JOIN journal_entries je ON je.id = jl.journal_entry_id
          ${whereClause ? `AND ${whereParts.join(' AND ')}` : ''}
          GROUP BY a.code, a.name, a.type
          ORDER BY a.code ASC`,
    args,
  });

  // Note: When date filtering with LEFT JOIN, filter inside subquery for accuracy
  const filteredRes = whereClause
    ? await client.execute({
        sql: `SELECT a.code, a.name, a.type,
                     COALESCE(t.total_debit, 0) as total_debit,
                     COALESCE(t.total_credit, 0) as total_credit
              FROM accounts a
              LEFT JOIN (
                SELECT jl.account_code, SUM(jl.debit) as total_debit, SUM(jl.credit) as total_credit
                FROM journal_lines jl
                INNER JOIN journal_entries je ON je.id = jl.journal_entry_id
                ${whereClause}
                GROUP BY jl.account_code
              ) t ON t.account_code = a.code
              ORDER BY a.code ASC`,
        args,
      })
    : res;

  const rows = filteredRes.rows.map((r) => {
    const debit = roundMoney(Number(r.total_debit || 0));
    const credit = roundMoney(Number(r.total_credit || 0));
    const type = String(r.type);
    const balance =
      type === 'Asset' || type === 'Expense'
        ? roundMoney(debit - credit)
        : roundMoney(credit - debit);
    return {
      code: String(r.code),
      name: String(r.name),
      type,
      debit,
      credit,
      balance,
    };
  });

  const totalDebit = roundMoney(rows.reduce((s, r) => s + r.debit, 0));
  const totalCredit = roundMoney(rows.reduce((s, r) => s + r.credit, 0));

  const incomeRows = rows.filter((r) => r.type === 'Income');
  const expenseRows = rows.filter((r) => r.type === 'Expense');
  const totalIncome = roundMoney(incomeRows.reduce((s, r) => s + r.balance, 0));
  const totalExpense = roundMoney(expenseRows.reduce((s, r) => s + r.balance, 0));
  const netProfit = roundMoney(totalIncome - totalExpense);

  const assetRows = rows.filter((r) => r.type === 'Asset');
  const liabilityRows = rows.filter((r) => r.type === 'Liability');
  const equityRows = rows.filter((r) => r.type === 'Equity');
  const totalAssets = roundMoney(assetRows.reduce((s, r) => s + r.balance, 0));
  const totalLiabilities = roundMoney(liabilityRows.reduce((s, r) => s + r.balance, 0));
  const totalEquity = roundMoney(equityRows.reduce((s, r) => s + r.balance, 0) + netProfit);

  const cashBalance = rows.find((r) => r.code === '1000')?.balance ?? 0;
  const bankBalance = rows.find((r) => r.code === '1010')?.balance ?? 0;

  return {
    trialBalance: rows,
    totalDebit,
    totalCredit,
    isBalanced: Math.abs(totalDebit - totalCredit) < 0.01,
    profitAndLoss: {
      incomeRows,
      expenseRows,
      totalIncome,
      totalExpense,
      netProfit,
    },
    balanceSheet: {
      assetRows,
      liabilityRows,
      equityRows,
      totalAssets,
      totalLiabilities,
      totalEquity,
      retainedProfit: netProfit,
    },
    cashBalance,
    bankBalance,
  };
}
