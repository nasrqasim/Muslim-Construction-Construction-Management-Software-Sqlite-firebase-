import { NextResponse } from 'next/server';
import crypto from 'crypto';
import { v4 as uuidv4 } from 'uuid';
import { ensureDatabaseInitialized, getDatabaseMode, getLibsqlClient } from '@/db';
import { requireAuth } from '@/lib/auth';
import { writeAuditLog } from '@/lib/erp-engine';
import { handleApiError } from '@/lib/api-helpers';

const BACKUP_TABLES = [
  'company_settings',
  'vehicle_owners',
  'drivers',
  'vehicles',
  'vehicle_maintenance',
  'customers',
  'suppliers',
  'projects',
  'bank_accounts',
  'materials',
  'material_movements',
  'diesel_records',
  'roznamcha_entries',
  'payment_receipts',
  'payment_allocations',
  'block_productions',
  'block_sales',
  'expenses',
  'incomes',
  'cash_bank_transfers',
  'accounts',
  'journal_entries',
  'journal_lines',
] as const;

export async function GET(req: Request) {
  try {
    const user = await requireAuth('canBackupRestore');
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();
    const { searchParams } = new URL(req.url);
    const mode = searchParams.get('mode') || 'logs';

    if (mode === 'logs') {
      const logs = await client.execute(`SELECT * FROM backup_logs ORDER BY created_at DESC LIMIT 50`);
      const dbInfo = getDatabaseMode();
      return NextResponse.json({ logs: logs.rows, dbMode: dbInfo.mode });
    }

    // Export full verified JSON snapshot
    const data: Record<string, unknown[]> = {};
    let totalRecords = 0;
    for (const table of BACKUP_TABLES) {
      const res = await client.execute(`SELECT * FROM ${table}`);
      data[table] = res.rows;
      totalRecords += res.rows.length;
    }

    const payload = {
      version: '1.0',
      application: 'MUSLIM CONSTRUCTION WINDER ERP',
      exportedAt: new Date().toISOString(),
      exportedBy: user.username,
      totalRecords,
      tables: data,
    };

    const checksum = crypto
      .createHash('sha256')
      .update(JSON.stringify(data))
      .digest('hex');

    await client.execute({
      sql: `INSERT INTO backup_logs (id, backup_type, record_count, checksum, created_by, created_at)
            VALUES (?, 'Manual', ?, ?, ?, ?)`,
      args: [uuidv4(), totalRecords, checksum, user.username, payload.exportedAt],
    });

    await writeAuditLog(client, {
      user,
      action: 'EXPORT_BACKUP',
      entityType: 'backup',
      entityId: checksum.slice(0, 12),
      details: `Exported ${totalRecords} records`,
    });

    return NextResponse.json({ ...payload, checksum });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth('canBackupRestore');
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();
    const body = await req.json();

    if (!body?.tables || !body?.checksum) {
      return NextResponse.json(
        { error: 'Invalid backup file format. Missing tables or checksum.' },
        { status: 400 }
      );
    }

    // Validate SHA-256 checksum BEFORE touching any existing data
    const expectedChecksum = crypto
      .createHash('sha256')
      .update(JSON.stringify(body.tables))
      .digest('hex');

    if (expectedChecksum !== body.checksum) {
      return NextResponse.json(
        { error: 'Backup validation failed: checksum mismatch. Restore aborted safely.' },
        { status: 400 }
      );
    }

    let restoredCount = 0;
    for (const table of BACKUP_TABLES) {
      const rows = body.tables[table];
      if (!Array.isArray(rows)) continue;

      for (const row of rows) {
        const cols = Object.keys(row);
        if (cols.length === 0) continue;
        const placeholders = cols.map(() => '?').join(', ');
        const values = cols.map((c) => row[c] ?? null);
        await client.execute({
          sql: `INSERT OR REPLACE INTO ${table} (${cols.join(', ')}) VALUES (${placeholders})`,
          args: values,
        });
        restoredCount += 1;
      }
    }

    const now = new Date().toISOString();
    await client.execute({
      sql: `INSERT INTO backup_logs (id, backup_type, record_count, checksum, created_by, created_at)
            VALUES (?, 'Restore', ?, ?, ?, ?)`,
      args: [uuidv4(), restoredCount, body.checksum, user.username, now],
    });

    await writeAuditLog(client, {
      user,
      action: 'RESTORE_BACKUP',
      entityType: 'backup',
      entityId: body.checksum.slice(0, 12),
      details: `Validated & restored ${restoredCount} records`,
    });

    return NextResponse.json({ ok: true, restoredCount });
  } catch (err) {
    return handleApiError(err);
  }
}
