import { NextResponse } from 'next/server';
import bcrypt from 'bcryptjs';
import { v4 as uuidv4 } from 'uuid';
import { ensureDatabaseInitialized, getLibsqlClient } from '@/db';
import { requireAuth } from '@/lib/auth';
import { writeAuditLog } from '@/lib/erp-engine';
import { handleApiError } from '@/lib/api-helpers';

export async function GET() {
  try {
    await requireAuth('canManageUsers');
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();
    const [usersRes, auditRes] = await Promise.all([
      client.execute(
        `SELECT id, username, full_name, phone, role, is_active, expires_at, created_at, updated_at FROM users ORDER BY created_at ASC`
      ),
      client.execute(`SELECT * FROM audit_logs ORDER BY created_at DESC LIMIT 150`),
    ]);
    return NextResponse.json({ users: usersRes.rows, auditLogs: auditRes.rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const actor = await requireAuth('canManageUsers');
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();
    const body = await req.json();

    if (!body.username || !body.password || !body.fullName) {
      return NextResponse.json(
        { error: 'Username, full name, and password are required.' },
        { status: 400 }
      );
    }

    const id = uuidv4();
    const hash = await bcrypt.hash(String(body.password), 10);
    const now = new Date().toISOString();

    await client.execute({
      sql: `INSERT INTO users (id, username, full_name, phone, role, password_hash, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)`,
      args: [
        id,
        String(body.username).trim().toLowerCase(),
        String(body.fullName).trim(),
        String(body.phone || '').trim(),
        String(body.role || 'Operator'),
        hash,
        now,
        now,
      ],
    });

    await writeAuditLog(client, {
      user: actor,
      action: 'CREATE_USER',
      entityType: 'users',
      entityId: id,
      details: `Created user ${body.username} (${body.role})`,
    });

    return NextResponse.json({ id, ok: true }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const actor = await requireAuth('canManageUsers');
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();
    const body = await req.json();

    if (!body.id) {
      return NextResponse.json({ error: 'User ID is required.' }, { status: 400 });
    }
    const now = new Date().toISOString();

    if (body.password) {
      const hash = await bcrypt.hash(String(body.password), 10);
      await client.execute({
        sql: `UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?`,
        args: [hash, now, body.id],
      });
    }
    if (body.role !== undefined || body.isActive !== undefined || body.fullName !== undefined) {
      await client.execute({
        sql: `UPDATE users SET full_name = COALESCE(?, full_name), role = COALESCE(?, role), is_active = COALESCE(?, is_active), updated_at = ? WHERE id = ?`,
        args: [
          body.fullName ?? null,
          body.role ?? null,
          body.isActive !== undefined ? (body.isActive ? 1 : 0) : null,
          now,
          body.id,
        ],
      });
    }
    if (body.expiresAt !== undefined) {
      await client.execute({
        sql: `UPDATE users SET expires_at = ?, updated_at = ? WHERE id = ?`,
        args: [body.expiresAt, now, body.id],
      });
    }

    await writeAuditLog(client, {
      user: actor,
      action: 'UPDATE_USER',
      entityType: 'users',
      entityId: body.id,
      details: `Updated user settings/role`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
