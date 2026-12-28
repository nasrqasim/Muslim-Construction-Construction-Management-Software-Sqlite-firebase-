import { NextResponse } from 'next/server';
import { ensureDatabaseInitialized, getDatabaseMode, getLibsqlClient } from '@/db';
import { getSessionUser } from '@/lib/auth';
import { handleApiError } from '@/lib/api-helpers';

export async function GET() {
  try {
    await ensureDatabaseInitialized();
    const user = await getSessionUser();
    const client = getLibsqlClient();
    const settingsRes = await client.execute(`SELECT * FROM company_settings WHERE id = 'default' LIMIT 1`);
    const dbMode = getDatabaseMode();

    return NextResponse.json({
      user,
      settings: settingsRes.rows[0] || null,
      dbMode: dbMode.mode,
    });
  } catch (err) {
    return handleApiError(err);
  }
}
