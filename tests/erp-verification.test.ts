import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { createClient } from '@libsql/client';
import fs from 'fs';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import { ensureDatabaseInitialized, getLibsqlClient, resetClientForTests } from '@/db';
import {
  collectCustomerPayment,
  convertWalkInToRegularCustomer,
  createRoznamchaEntry,
  getCustomerLedger,
  getTrialBalanceAndStatements,
} from '@/lib/erp-engine';
import { COMPANY_INFO, DEVELOPER_CREDIT } from '@/lib/constants';
import type { SessionUser } from '@/lib/auth';

const TEST_DB_PATH = path.resolve(process.cwd(), 'data', 'test-verification.db');
const TEST_USER: SessionUser = {
  id: 'test-admin-id',
  username: 'admin',
  fullName: 'Test Super Admin',
  role: 'Super Admin',
};

describe('MUSLIM CONSTRUCTION WINDER ERP — Mandatory Verification Tests A–I', () => {
  beforeAll(async () => {
    if (fs.existsSync(TEST_DB_PATH)) {
      fs.unlinkSync(TEST_DB_PATH);
    }
    fs.mkdirSync(path.dirname(TEST_DB_PATH), { recursive: true });
    const client = createClient({ url: `file:${TEST_DB_PATH}` });
    resetClientForTests(client);
    await ensureDatabaseInitialized();
  });

  afterAll(() => {
    resetClientForTests();
    if (fs.existsSync(TEST_DB_PATH)) {
      try {
        fs.unlinkSync(TEST_DB_PATH);
      } catch {
        // Windows file handle cleanup
      }
    }
  });

  async function createTestCustomer(name: string, phone = '03001234567'): Promise<string> {
    const client = getLibsqlClient();
    const id = uuidv4();
    const now = new Date().toISOString();
    await client.execute({
      sql: `INSERT INTO customers (id, name, phone, company, address, notes, created_at, updated_at)
            VALUES (?, ?, ?, '', 'Winder', '', ?, ?)`,
      args: [id, name, phone, now, now],
    });
    return id;
  }

  it('Test A & Test B — Roznamcha Expense Calculation (Rs. 18,000) + Walk-in Cash Full Payment (Rs. 53,000)', async () => {
    const before = await getTrialBalanceAndStatements();
    const cashBefore = before.cashBalance;

    const { entry } = await createRoznamchaEntry(
      {
        date: '2026-12-26',
        vehicleNo: '537',
        vehicleOwnership: 'Own',
        driverName: 'Iqbal',
        materialName: 'Tarcoal',
        quantityTons: 60,
        rate: 0,
        baseTripAmount: 35000,
        dieselLitres: 100,
        dieselExpense: 10000,
        driverExpense: 2000,
        tollTax: 1000,
        otherExpenses: 5000,
        customerType: 'Walk-in',
        customerName: 'Cash Walk-in Buyer',
        paymentMethod: 'Cash',
        amountReceived: 53000,
      },
      TEST_USER
    );

    // Test A assertions
    expect(Number(entry.total_expenses)).toBe(18000);
    expect(Number(entry.receipt_net_total)).toBe(53000);

    // Test B assertions
    expect(Number(entry.remaining_due)).toBe(0);
    expect(String(entry.payment_status)).toBe('Settled');

    const after = await getTrialBalanceAndStatements();
    expect(after.cashBalance - cashBefore).toBe(53000);
    expect(after.isBalanced).toBe(true);

    // Walk-in must NOT be forced into Regular Customers table
    const custCount = await getLibsqlClient().execute(`SELECT COUNT(*) as cnt FROM customers`);
    expect(Number(custCount.rows[0].cnt)).toBe(0);
  });

  it('Test C — Walk-in Partial Payment (Net 53,000, Received 30,000 => Due 23,000 attached to receipt)', async () => {
    const { entry } = await createRoznamchaEntry(
      {
        date: '2026-12-26',
        vehicleNo: '537',
        vehicleOwnership: 'Own',
        driverName: 'Iqbal',
        materialName: 'Tarcoal',
        quantityTons: 60,
        rate: 0,
        baseTripAmount: 35000,
        dieselExpense: 10000,
        driverExpense: 2000,
        tollTax: 1000,
        otherExpenses: 5000,
        customerType: 'Walk-in',
        customerName: 'Tariq Walk-in',
        customerPhone: '03112223344',
        paymentMethod: 'Cash',
        amountReceived: 30000,
      },
      TEST_USER
    );

    expect(Number(entry.receipt_net_total)).toBe(53000);
    expect(Number(entry.amount_received)).toBe(30000);
    expect(Number(entry.remaining_due)).toBe(23000);
    expect(String(entry.payment_status)).toBe('Due');

    // Verify Walk-in Outstanding query shows Rs. 23,000 attached to this receipt
    const walkInRes = await getLibsqlClient().execute(
      `SELECT * FROM roznamcha_entries WHERE id = ? AND customer_type = 'Walk-in' AND remaining_due > 0`,
      [String(entry.id)]
    );
    expect(walkInRes.rows.length).toBe(1);
    expect(Number(walkInRes.rows[0].remaining_due)).toBe(23000);
  });

  it('Test D — Regular Customer Full Credit (Ahmed Ali, Net 53,000, Credit, Received 0 => Due 53,000)', async () => {
    const ahmedId = await createTestCustomer('Ahmed Ali', '03451112233');

    const { entry } = await createRoznamchaEntry(
      {
        date: '2026-12-26',
        vehicleNo: '537',
        vehicleOwnership: 'Own',
        driverName: 'Iqbal',
        materialName: 'Tarcoal',
        quantityTons: 60,
        rate: 0,
        baseTripAmount: 35000,
        dieselExpense: 10000,
        driverExpense: 2000,
        tollTax: 1000,
        otherExpenses: 5000,
        customerType: 'Regular',
        customerId: ahmedId,
        paymentMethod: 'Credit',
        amountReceived: 0,
      },
      TEST_USER
    );

    expect(Number(entry.remaining_due)).toBe(53000);
    expect(String(entry.payment_status)).toBe('Due');

    const ledger = await getCustomerLedger(ahmedId);
    expect(ledger?.summary.totalCharges).toBe(53000);
    expect(ledger?.summary.dueAmount).toBe(53000);
    expect(ledger?.summary.status).toBe('Due');
  });

  it('Test E & Test G — Regular Customer Partial Payment (Due 23,000) + Collect Remaining Due (10,000 => Due 13,000)', async () => {
    const bilalId = await createTestCustomer('Bilal Contractor');

    // Test E: Net 53,000, Received 30,000 => Due 23,000
    const { entry } = await createRoznamchaEntry(
      {
        date: '2026-12-26',
        vehicleNo: '537',
        vehicleOwnership: 'Own',
        driverName: 'Iqbal',
        materialName: 'Tarcoal',
        quantityTons: 60,
        rate: 0,
        baseTripAmount: 35000,
        dieselExpense: 10000,
        driverExpense: 2000,
        tollTax: 1000,
        otherExpenses: 5000,
        customerType: 'Regular',
        customerId: bilalId,
        paymentMethod: 'Cash',
        amountReceived: 30000,
      },
      TEST_USER
    );

    expect(Number(entry.amount_received)).toBe(30000);
    expect(Number(entry.remaining_due)).toBe(23000);
    expect(String(entry.payment_status)).toBe('Due');

    const ledgerBefore = await getCustomerLedger(bilalId);
    expect(ledgerBefore?.summary.dueAmount).toBe(23000);

    // Test G: Collect Rs. 10,000 Cash against existing Due Rs. 23,000 => Due Rs. 13,000
    const cashBefore = (await getTrialBalanceAndStatements()).cashBalance;
    await collectCustomerPayment(
      {
        date: '2026-12-26',
        partyType: 'Customer',
        customerId: bilalId,
        amount: 10000,
        paymentMethod: 'Cash',
        remarks: 'Partial due collection',
      },
      TEST_USER
    );
    const cashAfter = (await getTrialBalanceAndStatements()).cashBalance;
    expect(cashAfter - cashBefore).toBe(10000);

    const ledgerAfter = await getCustomerLedger(bilalId);
    expect(ledgerAfter?.summary.totalCharges).toBe(53000);
    expect(ledgerAfter?.summary.totalPayments).toBe(40000);
    expect(ledgerAfter?.summary.dueAmount).toBe(13000);
    expect(ledgerAfter?.summary.status).toBe('Due');
  });

  it('Test F — Customer Advance (Receipt 53,000, Pays 60,000 => Due 0, Advance 7,000 as Liability)', async () => {
    const salmanId = await createTestCustomer('Salman Builders');

    const { entry } = await createRoznamchaEntry(
      {
        date: '2026-12-26',
        vehicleNo: '537',
        vehicleOwnership: 'Own',
        driverName: 'Iqbal',
        materialName: 'Tarcoal',
        quantityTons: 60,
        rate: 0,
        baseTripAmount: 35000,
        dieselExpense: 10000,
        driverExpense: 2000,
        tollTax: 1000,
        otherExpenses: 5000,
        customerType: 'Regular',
        customerId: salmanId,
        paymentMethod: 'Cash',
        amountReceived: 60000,
      },
      TEST_USER
    );

    expect(Number(entry.remaining_due)).toBe(0);
    expect(Number(entry.advance_amount)).toBe(7000);
    expect(String(entry.payment_status)).toBe('Advance');

    const ledger = await getCustomerLedger(salmanId);
    expect(ledger?.summary.dueAmount).toBe(0);
    expect(ledger?.summary.advanceAmount).toBe(7000);
    expect(ledger?.summary.status).toBe('Advance');

    // Verify Advance is posted as Liability (2100), NOT revenue!
    const statements = await getTrialBalanceAndStatements();
    const advAcct = statements.trialBalance.find((a) => a.code === '2100');
    expect(advAcct?.balance).toBeGreaterThanOrEqual(7000);
  });

  it('Test H — Branding, Logo Asset & Mandatory Developer Credit Verification', () => {
    expect(COMPANY_INFO.name).toBe('MUSLIM CONSTRUCTION WINDER');
    expect(COMPANY_INFO.phone).toBe('03412697993');
    expect(DEVELOPER_CREDIT.phone).toBe('03152914836');
    expect(DEVELOPER_CREDIT.fullLine).toBe('Software By Roonjha Developers : 03152914836');
    expect(COMPANY_INFO.phone).not.toBe(DEVELOPER_CREDIT.phone);

    // Verify actual generated logo asset exists in public/
    const logoPath = path.resolve(process.cwd(), 'public', 'logo.svg');
    expect(fs.existsSync(logoPath)).toBe(true);
    const svg = fs.readFileSync(logoPath, 'utf-8');
    expect(svg).toContain('MUSLIM CONSTRUCTION');
    expect(svg).toContain('WINDER');
  });

  it('Test I — Data Integrity: Idempotency (No Duplicate Receipts/Payments), Walk-in Conversion & Balanced GL', async () => {
    const idempKey = 'fixed-roznamcha-idempotency-key-001';
    const first = await createRoznamchaEntry(
      {
        idempotencyKey: idempKey,
        date: '2026-12-26',
        vehicleNo: '537',
        vehicleOwnership: 'Own',
        driverName: 'Iqbal',
        materialName: 'Sand',
        quantityTons: 30,
        rate: 500,
        baseTripAmount: 15000,
        dieselExpense: 5000,
        customerType: 'Walk-in',
        customerName: 'Convertible Walk-in',
        customerPhone: '03009998877',
        paymentMethod: 'Credit',
        amountReceived: 0,
      },
      TEST_USER
    );
    const second = await createRoznamchaEntry(
      {
        idempotencyKey: idempKey,
        date: '2026-12-26',
        vehicleNo: '537',
        vehicleOwnership: 'Own',
        driverName: 'Iqbal',
        materialName: 'Sand',
        quantityTons: 30,
        rate: 500,
        baseTripAmount: 15000,
        dieselExpense: 5000,
        customerType: 'Walk-in',
        customerName: 'Convertible Walk-in',
        customerPhone: '03009998877',
        paymentMethod: 'Credit',
        amountReceived: 0,
      },
      TEST_USER
    );
    expect(second.deduplicated).toBe(true);
    expect(second.entry.id).toBe(first.entry.id);

    // Convert Walk-in to Regular Customer WITHOUT duplicating Rs. 20,000 debt
    const converted = await convertWalkInToRegularCustomer(
      String(first.entry.id),
      { name: 'Converted Regular Buyer', phone: '03009998877' },
      TEST_USER
    );
    expect(converted.remainingDue).toBe(20000);
    const convLedger = await getCustomerLedger(converted.customerId);
    expect(convLedger?.summary.dueAmount).toBe(20000);
    expect(convLedger?.summary.totalCharges).toBe(20000);

    // Payment idempotency check
    const payKey = 'fixed-payment-idempotency-key-001';
    const p1 = await collectCustomerPayment(
      {
        idempotencyKey: payKey,
        date: '2026-12-26',
        partyType: 'Customer',
        customerId: converted.customerId,
        amount: 5000,
        paymentMethod: 'Cash',
      },
      TEST_USER
    );
    const p2 = await collectCustomerPayment(
      {
        idempotencyKey: payKey,
        date: '2026-12-26',
        partyType: 'Customer',
        customerId: converted.customerId,
        amount: 5000,
        paymentMethod: 'Cash',
      },
      TEST_USER
    );
    expect(p2.deduplicated).toBe(true);
    expect(p2.payment.id).toBe(p1.payment.id);

    const afterPayLedger = await getCustomerLedger(converted.customerId);
    expect(afterPayLedger?.summary.dueAmount).toBe(15000);

    // Double-Entry Trial Balance strictly balanced across ALL transactions!
    const statements = await getTrialBalanceAndStatements();
    expect(statements.isBalanced).toBe(true);
    expect(statements.totalDebit).toBe(statements.totalCredit);
  });
});
