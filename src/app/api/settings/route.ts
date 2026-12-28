import { NextResponse } from 'next/server';
import { ensureDatabaseInitialized, getLibsqlClient } from '@/db';
import { requireAuth } from '@/lib/auth';
import { writeAuditLog } from '@/lib/erp-engine';
import { handleApiError } from '@/lib/api-helpers';

export async function GET() {
  try {
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();
    const res = await client.execute(`SELECT * FROM company_settings WHERE id = 'default' LIMIT 1`);
    return NextResponse.json({ settings: res.rows[0] || null });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: Request) {
  try {
    const user = await requireAuth('canEditSettings');
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();
    const body = await req.json();
    const now = new Date().toISOString();

    await client.execute({
      sql: `UPDATE company_settings
            SET company_name = COALESCE(?, company_name),
                location = COALESCE(?, location),
                phone = COALESCE(?, phone),
                logo_data_url = COALESCE(?, logo_data_url),
                default_paper_width = COALESCE(?, default_paper_width),
                auto_print_receipt = COALESCE(?, auto_print_receipt),
                receipt_footer_note = COALESCE(?, receipt_footer_note),
                updated_at = ?
            WHERE id = 'default'`,
      args: [
        body.companyName ?? null,
        body.location ?? null,
        body.phone ?? null,
        body.logoDataUrl ?? null,
        body.defaultPaperWidth ?? null,
        body.autoPrintReceipt !== undefined ? (body.autoPrintReceipt ? 1 : 0) : null,
        body.receiptFooterNote ?? null,
        now,
      ],
    });

    await writeAuditLog(client, {
      user,
      action: 'UPDATE_SETTINGS',
      entityType: 'company_settings',
      entityId: 'default',
      details: `Updated company branding/settings`,
    });

    const updated = await client.execute(`SELECT * FROM company_settings WHERE id = 'default' LIMIT 1`);
    return NextResponse.json({ settings: updated.rows[0] });
  } catch (err) {
    return handleApiError(err);
  }
}
