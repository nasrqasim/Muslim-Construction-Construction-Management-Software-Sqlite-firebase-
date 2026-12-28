import { createClient, type Client } from '@libsql/client';
import { drizzle } from 'drizzle-orm/libsql';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';
import * as schema from './schema';
import { CHART_OF_ACCOUNTS, COMPANY_INFO, DEFAULT_MATERIALS } from '@/lib/constants';

let clientInstance: Client | null = null;
let initPromise: Promise<void> | null = null;

export function getDatabaseMode(): { mode: 'turso' | 'local-sqlite' | 'ephemeral-vercel'; url: string } {
  const tursoUrl = process.env.TURSO_DATABASE_URL?.trim();
  if (tursoUrl) {
    return { mode: 'turso', url: tursoUrl };
  }
  if (process.env.VERCEL === '1') {
    return { mode: 'ephemeral-vercel', url: 'file:/tmp/muslim-construction.db' };
  }
  const localUrl = process.env.LOCAL_SQLITE_URL?.trim() || 'file:./data/muslim-construction.db';
  return { mode: 'local-sqlite', url: localUrl };
}

export function getLibsqlClient(): Client {
  if (clientInstance) return clientInstance;

  const { mode, url } = getDatabaseMode();
  if (mode === 'local-sqlite' && url.startsWith('file:')) {
    const filePath = url.replace(/^file:/, '');
    const dir = path.dirname(path.resolve(process.cwd(), filePath));
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }
  }

  clientInstance = createClient({
    url,
    authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined,
  });

  return clientInstance;
}

export function getDb() {
  return drizzle(getLibsqlClient(), { schema });
}

const CREATE_TABLES_SQL = [
  `CREATE TABLE IF NOT EXISTS company_settings (
    id TEXT PRIMARY KEY,
    company_name TEXT NOT NULL,
    location TEXT NOT NULL,
    phone TEXT NOT NULL,
    logo_data_url TEXT NOT NULL,
    default_paper_width TEXT NOT NULL DEFAULT '80mm',
    auto_print_receipt INTEGER NOT NULL DEFAULT 0,
    receipt_footer_note TEXT DEFAULT '',
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT NOT NULL UNIQUE,
    full_name TEXT NOT NULL,
    phone TEXT DEFAULT '',
    role TEXT NOT NULL DEFAULT 'Operator',
    password_hash TEXT NOT NULL,
    is_active INTEGER NOT NULL DEFAULT 1,
    expires_at TEXT DEFAULT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS audit_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    username TEXT NOT NULL,
    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id TEXT NOT NULL,
    details TEXT DEFAULT '',
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS vehicle_owners (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT DEFAULT '',
    cnic TEXT DEFAULT '',
    address TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS drivers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    cnic TEXT DEFAULT '',
    phone TEXT DEFAULT '',
    address TEXT DEFAULT '',
    monthly_salary REAL NOT NULL DEFAULT 0,
    per_trip_rate REAL NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS vehicles (
    id TEXT PRIMARY KEY,
    registration_no TEXT NOT NULL UNIQUE,
    vehicle_type TEXT NOT NULL DEFAULT 'Dumper',
    ownership TEXT NOT NULL DEFAULT 'Own',
    owner_id TEXT,
    assigned_driver_id TEXT,
    capacity_tons REAL NOT NULL DEFAULT 0,
    default_hire_rate REAL NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'Active',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS vehicle_maintenance (
    id TEXT PRIMARY KEY,
    idempotency_key TEXT UNIQUE,
    date TEXT NOT NULL,
    vehicle_id TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    payment_mode TEXT NOT NULL DEFAULT 'Cash',
    bank_account_id TEXT,
    supplier_id TEXT,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS customers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT DEFAULT '',
    company TEXT DEFAULT '',
    address TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS suppliers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    phone TEXT DEFAULT '',
    category TEXT NOT NULL DEFAULT 'General',
    address TEXT DEFAULT '',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    client_name TEXT NOT NULL,
    client_customer_id TEXT,
    location TEXT DEFAULT '',
    road_length_km REAL NOT NULL DEFAULT 0,
    contract_amount REAL NOT NULL DEFAULT 0,
    start_date TEXT NOT NULL,
    end_date TEXT DEFAULT '',
    status TEXT NOT NULL DEFAULT 'Active',
    notes TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS bank_accounts (
    id TEXT PRIMARY KEY,
    bank_name TEXT NOT NULL,
    account_title TEXT NOT NULL,
    account_number TEXT NOT NULL,
    branch TEXT DEFAULT '',
    is_active INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS materials (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    unit TEXT NOT NULL DEFAULT 'Tons',
    category TEXT NOT NULL DEFAULT 'Aggregate',
    default_rate REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS material_movements (
    id TEXT PRIMARY KEY,
    idempotency_key TEXT UNIQUE,
    date TEXT NOT NULL,
    material_id TEXT NOT NULL,
    movement_type TEXT NOT NULL,
    quantity REAL NOT NULL DEFAULT 0,
    rate REAL NOT NULL DEFAULT 0,
    total_amount REAL NOT NULL DEFAULT 0,
    amount_paid REAL NOT NULL DEFAULT 0,
    payment_method TEXT NOT NULL DEFAULT 'Cash',
    bank_account_id TEXT,
    supplier_id TEXT,
    customer_id TEXT,
    project_id TEXT,
    remarks TEXT DEFAULT '',
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS diesel_records (
    id TEXT PRIMARY KEY,
    idempotency_key TEXT UNIQUE,
    date TEXT NOT NULL,
    record_type TEXT NOT NULL,
    supplier_id TEXT,
    vehicle_id TEXT,
    driver_id TEXT,
    project_id TEXT,
    roznamcha_id TEXT,
    litres REAL NOT NULL DEFAULT 0,
    rate REAL NOT NULL DEFAULT 0,
    total_amount REAL NOT NULL DEFAULT 0,
    amount_paid REAL NOT NULL DEFAULT 0,
    payment_method TEXT NOT NULL DEFAULT 'Cash',
    bank_account_id TEXT,
    remarks TEXT DEFAULT '',
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS roznamcha_entries (
    id TEXT PRIMARY KEY,
    idempotency_key TEXT UNIQUE,
    receipt_no TEXT NOT NULL UNIQUE,
    trip_number TEXT NOT NULL,
    date TEXT NOT NULL,
    vehicle_id TEXT,
    vehicle_no TEXT NOT NULL,
    vehicle_ownership TEXT NOT NULL DEFAULT 'Own',
    vehicle_owner_id TEXT,
    owner_hire_amount REAL NOT NULL DEFAULT 0,
    driver_id TEXT,
    driver_name TEXT NOT NULL,
    driver_wage_amount REAL NOT NULL DEFAULT 0,
    project_id TEXT,
    project_name TEXT DEFAULT '',
    loading_location TEXT DEFAULT '',
    unloading_location TEXT DEFAULT '',
    material_name TEXT NOT NULL,
    quantity_tons REAL NOT NULL DEFAULT 0,
    rate REAL NOT NULL DEFAULT 0,
    base_trip_amount REAL NOT NULL DEFAULT 0,
    diesel_litres REAL NOT NULL DEFAULT 0,
    diesel_rate REAL NOT NULL DEFAULT 0,
    diesel_expense REAL NOT NULL DEFAULT 0,
    driver_expense REAL NOT NULL DEFAULT 0,
    food_expense REAL NOT NULL DEFAULT 0,
    toll_tax REAL NOT NULL DEFAULT 0,
    loading_unloading_expense REAL NOT NULL DEFAULT 0,
    other_expenses REAL NOT NULL DEFAULT 0,
    expense_billing_json TEXT NOT NULL DEFAULT '{}',
    total_expenses REAL NOT NULL DEFAULT 0,
    total_chargeable_expenses REAL NOT NULL DEFAULT 0,
    total_internal_expenses REAL NOT NULL DEFAULT 0,
    discount REAL NOT NULL DEFAULT 0,
    receipt_net_total REAL NOT NULL DEFAULT 0,
    customer_type TEXT NOT NULL,
    customer_id TEXT,
    customer_name TEXT DEFAULT '',
    customer_phone TEXT DEFAULT '',
    payment_method TEXT NOT NULL,
    bank_account_id TEXT,
    cash_received REAL NOT NULL DEFAULT 0,
    bank_received REAL NOT NULL DEFAULT 0,
    amount_received REAL NOT NULL DEFAULT 0,
    remaining_due REAL NOT NULL DEFAULT 0,
    advance_amount REAL NOT NULL DEFAULT 0,
    payment_status TEXT NOT NULL DEFAULT 'Due',
    remarks TEXT DEFAULT '',
    is_reversed INTEGER NOT NULL DEFAULT 0,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS payment_receipts (
    id TEXT PRIMARY KEY,
    idempotency_key TEXT UNIQUE,
    voucher_no TEXT NOT NULL UNIQUE,
    date TEXT NOT NULL,
    party_type TEXT NOT NULL,
    party_id TEXT,
    party_name TEXT NOT NULL,
    party_phone TEXT DEFAULT '',
    direction TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    payment_method TEXT NOT NULL DEFAULT 'Cash',
    bank_account_id TEXT,
    reference_receipt_id TEXT,
    remarks TEXT DEFAULT '',
    is_reversed INTEGER NOT NULL DEFAULT 0,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS payment_allocations (
    id TEXT PRIMARY KEY,
    payment_id TEXT NOT NULL,
    target_type TEXT NOT NULL,
    target_id TEXT NOT NULL,
    target_ref_no TEXT NOT NULL,
    allocated_amount REAL NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS block_productions (
    id TEXT PRIMARY KEY,
    idempotency_key TEXT UNIQUE,
    date TEXT NOT NULL,
    block_type TEXT NOT NULL,
    quantity_produced INTEGER NOT NULL DEFAULT 0,
    raw_material_cost REAL NOT NULL DEFAULT 0,
    labour_cost REAL NOT NULL DEFAULT 0,
    electricity_cost REAL NOT NULL DEFAULT 0,
    other_cost REAL NOT NULL DEFAULT 0,
    total_cost REAL NOT NULL DEFAULT 0,
    cost_per_block REAL NOT NULL DEFAULT 0,
    payment_method TEXT NOT NULL DEFAULT 'Cash',
    bank_account_id TEXT,
    remarks TEXT DEFAULT '',
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS block_sales (
    id TEXT PRIMARY KEY,
    idempotency_key TEXT UNIQUE,
    invoice_no TEXT NOT NULL UNIQUE,
    date TEXT NOT NULL,
    block_type TEXT NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0,
    rate_per_block REAL NOT NULL DEFAULT 0,
    delivery_charges REAL NOT NULL DEFAULT 0,
    discount REAL NOT NULL DEFAULT 0,
    net_total REAL NOT NULL DEFAULT 0,
    customer_type TEXT NOT NULL,
    customer_id TEXT,
    customer_name TEXT DEFAULT '',
    customer_phone TEXT DEFAULT '',
    payment_method TEXT NOT NULL,
    bank_account_id TEXT,
    amount_received REAL NOT NULL DEFAULT 0,
    remaining_due REAL NOT NULL DEFAULT 0,
    advance_amount REAL NOT NULL DEFAULT 0,
    payment_status TEXT NOT NULL DEFAULT 'Due',
    remarks TEXT DEFAULT '',
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS expenses (
    id TEXT PRIMARY KEY,
    idempotency_key TEXT UNIQUE,
    date TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    payment_method TEXT NOT NULL DEFAULT 'Cash',
    bank_account_id TEXT,
    project_id TEXT,
    vehicle_id TEXT,
    driver_id TEXT,
    supplier_id TEXT,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS incomes (
    id TEXT PRIMARY KEY,
    idempotency_key TEXT UNIQUE,
    date TEXT NOT NULL,
    category TEXT NOT NULL,
    description TEXT NOT NULL,
    amount REAL NOT NULL DEFAULT 0,
    payment_method TEXT NOT NULL DEFAULT 'Cash',
    bank_account_id TEXT,
    project_id TEXT,
    customer_id TEXT,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS cash_bank_transfers (
    id TEXT PRIMARY KEY,
    idempotency_key TEXT UNIQUE,
    date TEXT NOT NULL,
    transfer_type TEXT NOT NULL,
    from_bank_account_id TEXT,
    to_bank_account_id TEXT,
    amount REAL NOT NULL DEFAULT 0,
    remarks TEXT DEFAULT '',
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS accounts (
    code TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS journal_entries (
    id TEXT PRIMARY KEY,
    date TEXT NOT NULL,
    reference_type TEXT NOT NULL,
    reference_id TEXT NOT NULL,
    description TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS journal_lines (
    id TEXT PRIMARY KEY,
    journal_entry_id TEXT NOT NULL,
    account_code TEXT NOT NULL,
    debit REAL NOT NULL DEFAULT 0,
    credit REAL NOT NULL DEFAULT 0,
    memo TEXT DEFAULT ''
  )`,
  `CREATE TABLE IF NOT EXISTS backup_logs (
    id TEXT PRIMARY KEY,
    backup_type TEXT NOT NULL,
    record_count INTEGER NOT NULL DEFAULT 0,
    checksum TEXT NOT NULL,
    created_by TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_roznamcha_date ON roznamcha_entries(date)`,
  `CREATE INDEX IF NOT EXISTS idx_roznamcha_customer ON roznamcha_entries(customer_id)`,
  `CREATE INDEX IF NOT EXISTS idx_roznamcha_walkin ON roznamcha_entries(customer_type, remaining_due)`,
  `CREATE INDEX IF NOT EXISTS idx_journal_lines_entry ON journal_lines(journal_entry_id)`,
  `CREATE INDEX IF NOT EXISTS idx_journal_lines_acct ON journal_lines(account_code)`,
];

export async function ensureDatabaseInitialized(): Promise<void> {
  if (initPromise) return initPromise;

  initPromise = (async () => {
    const client = getLibsqlClient();
    for (const sql of CREATE_TABLES_SQL) {
      await client.execute(sql);
    }

    const now = new Date().toISOString();

    // Seed company settings
    await client.execute({
      sql: `INSERT OR IGNORE INTO company_settings (id, company_name, location, phone, logo_data_url, default_paper_width, auto_print_receipt, receipt_footer_note, updated_at)
            VALUES ('default', ?, ?, ?, ?, '80mm', 0, '', ?)`,
      args: [
        COMPANY_INFO.name,
        COMPANY_INFO.location,
        COMPANY_INFO.phone,
        COMPANY_INFO.defaultLogoPath,
        now,
      ],
    });

    // Seed Chart of Accounts
    for (const acc of CHART_OF_ACCOUNTS) {
      await client.execute({
        sql: `INSERT OR IGNORE INTO accounts (code, name, type) VALUES (?, ?, ?)`,
        args: [acc.code, acc.name, acc.type],
      });
    }

    // Seed default materials
    for (const mat of DEFAULT_MATERIALS) {
      await client.execute({
        sql: `INSERT OR IGNORE INTO materials (id, name, unit, category, default_rate, created_at)
              VALUES (?, ?, ?, ?, 0, ?)`,
        args: [uuidv4(), mat.name, mat.unit, mat.category, now],
      });
    }

    // Ensure expires_at column exists on upgraded databases
    try {
      await client.execute(`ALTER TABLE users ADD COLUMN expires_at TEXT DEFAULT NULL`);
    } catch {
      // Column already exists
    }

    // Seed default Super Admin if no users exist
    const existingUsers = await client.execute(`SELECT COUNT(*) as cnt FROM users`);
    const count = Number(existingUsers.rows[0]?.cnt || 0);
    if (count === 0) {
      const hash = await bcrypt.hash('Admin@123', 10);
      await client.execute({
        sql: `INSERT INTO users (id, username, full_name, phone, role, password_hash, is_active, expires_at, created_at, updated_at)
              VALUES (?, 'admin', 'Super Administrator (Roonjha)', '03152914836', 'Super Admin', ?, 1, NULL, ?, ?)`,
        args: [uuidv4(), hash, now, now],
      });
    }

    // Seed 1-Month Trial Admin account (full Admin access for 30 days, then locked until Super Admin renews)
    const trialExists = await client.execute({
      sql: `SELECT id FROM users WHERE LOWER(username) = 'trialadmin' LIMIT 1`,
      args: [],
    });
    if (trialExists.rows.length === 0) {
      const trialHash = await bcrypt.hash('Trial@2026', 10);
      const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
      await client.execute({
        sql: `INSERT INTO users (id, username, full_name, phone, role, password_hash, is_active, expires_at, created_at, updated_at)
              VALUES (?, 'trialadmin', 'Muslim Construction (1-Month Trial Admin)', '03412697993', 'Admin', ?, 1, ?, ?, ?)`,
        args: [uuidv4(), trialHash, expiresAt, now, now],
      });
    }
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}

export function resetClientForTests(customClient?: Client): void {
  clientInstance = customClient ?? null;
  initPromise = null;
}
