import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { ensureDatabaseInitialized, getLibsqlClient } from '@/db';
import { setSessionCookie } from '@/lib/auth';
import { writeAuditLog } from '@/lib/erp-engine';
import { handleApiError } from '@/lib/api-helpers';
import type { UserRole } from '@/lib/constants';

export async function POST(req: Request) {
  try {
    await ensureDatabaseInitialized();
    const { username, password } = await req.json();
    if (!username || !password) {
      return NextResponse.json({ error: 'Username and password are required.' }, { status: 400 });
    }

    const client = getLibsqlClient();
    const res = await client.execute({
      sql: `SELECT * FROM users WHERE LOWER(username) = LOWER(?) LIMIT 1`,
      args: [String(username).trim()],
    });

    if (res.rows.length === 0) {
      return NextResponse.json({ error: 'Invalid username or password.' }, { status: 401 });
    }

    const row = res.rows[0];
    if (Number(row.is_active) !== 1) {
      return NextResponse.json({ error: 'This user account is deactivated.' }, { status: 403 });
    }

    if (row.expires_at && Date.now() > Date.parse(String(row.expires_at))) {
      return NextResponse.json(
        {
          error:
            'Your 1-month trial access has expired. Please contact Roonjha Developers (03152914836) to renew or grant permanent access.',
        },
        { status: 403 }
      );
    }

    const valid = await bcrypt.compare(String(password), String(row.password_hash));
    if (!valid) {
      return NextResponse.json({ error: 'Invalid username or password.' }, { status: 401 });
    }

    const sessionUser = {
      id: String(row.id),
      username: String(row.username),
      fullName: String(row.full_name),
      role: String(row.role) as UserRole,
      expiresAt: row.expires_at ? String(row.expires_at) : null,
    };

    await setSessionCookie(sessionUser);
    await writeAuditLog(client, {
      user: sessionUser,
      action: 'LOGIN',
      entityType: 'users',
      entityId: sessionUser.id,
      details: `User ${sessionUser.username} (${sessionUser.role}) logged in`,
    });

    return NextResponse.json({ user: sessionUser });
  } catch (err) {
    return handleApiError(err);
  }
}
