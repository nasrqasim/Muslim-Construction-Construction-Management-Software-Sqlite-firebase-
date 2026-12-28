import { NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { ensureDatabaseInitialized, getLibsqlClient } from '@/db';
import { requireAuth } from '@/lib/auth';
import {
  collectCustomerPayment,
  nextSequence,
  postJournalEntry,
  writeAuditLog,
} from '@/lib/erp-engine';
import { roundMoney } from '@/lib/calculations';
import { handleApiError } from '@/lib/api-helpers';

export async function GET(req: Request) {
  try {
    await requireAuth();
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();
    const { searchParams } = new URL(req.url);
    const partyType = searchParams.get('partyType');
    const partyId = searchParams.get('partyId');

    const where: string[] = ['is_reversed = 0'];
    const args: string[] = [];
    if (partyType) {
      where.push('party_type = ?');
      args.push(partyType);
    }
    if (partyId) {
      where.push('party_id = ?');
      args.push(partyId);
    }

    const res = await client.execute({
      sql: `SELECT * FROM payment_receipts WHERE ${where.join(' AND ')} ORDER BY date DESC, created_at DESC LIMIT 300`,
      args,
    });

    return NextResponse.json({ payments: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth('canManageOperations');
    const body = await req.json();

    // Customer & Walk-in receipt collection
    if (body.partyType === 'Customer' || body.partyType === 'Walk-in') {
      const result = await collectCustomerPayment(body, user);
      return NextResponse.json(result, { status: result.deduplicated ? 200 : 201 });
    }

    // Supplier, Driver, or VehicleOwner Payout
    if (['Supplier', 'Driver', 'VehicleOwner'].includes(body.partyType)) {
      await ensureDatabaseInitialized();
      const client = getLibsqlClient();

      const amount = roundMoney(Number(body.amount || 0));
      if (amount <= 0) {
        return NextResponse.json({ error: 'Payment amount must be greater than 0.' }, { status: 400 });
      }
      if (!body.partyId || !body.partyName) {
        return NextResponse.json({ error: 'Party selection is required.' }, { status: 400 });
      }

      const idempotencyKey = body.idempotencyKey || uuidv4();
      const dup = await client.execute({
        sql: `SELECT * FROM payment_receipts WHERE idempotency_key = ? LIMIT 1`,
        args: [idempotencyKey],
      });
      if (dup.rows.length > 0) {
        return NextResponse.json({ payment: dup.rows[0], deduplicated: true });
      }

      const paymentId = uuidv4();
      const voucherNo = await nextSequence(client, 'payment_receipts', 'voucher_no', 'PV-', 5);
      const now = new Date().toISOString();
      const cashOrBankCode = body.paymentMethod === 'Bank' ? '1010' : '1000';
      const payableAccount =
        body.partyType === 'Supplier'
          ? '2000'
          : body.partyType === 'VehicleOwner'
          ? '2010'
          : '2020';

      await client.execute({
        sql: `INSERT INTO payment_receipts (
          id, idempotency_key, voucher_no, date, party_type, party_id, party_name, party_phone,
          direction, amount, payment_method, bank_account_id, reference_receipt_id, remarks,
          is_reversed, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Pay', ?, ?, ?, NULL, ?, 0, ?, ?)`,
        args: [
          paymentId,
          idempotencyKey,
          voucherNo,
          body.date,
          body.partyType,
          body.partyId,
          body.partyName,
          body.partyPhone || '',
          amount,
          body.paymentMethod || 'Cash',
          body.bankAccountId || null,
          (body.remarks || '').trim(),
          user.username,
          now,
        ],
      });

      await postJournalEntry(client, {
        date: body.date,
        referenceType: 'PartyPayout',
        referenceId: paymentId,
        description: `Payout ${voucherNo} to ${body.partyType} ${body.partyName}`,
        createdBy: user.username,
        lines: [
          { accountCode: payableAccount, debit: amount, credit: 0, memo: `Paid ${body.partyName} (${voucherNo})` },
          { accountCode: cashOrBankCode, debit: 0, credit: amount, memo: `${body.paymentMethod} payout ${voucherNo}` },
        ],
      });

      await writeAuditLog(client, {
        user,
        action: 'PARTY_PAYOUT',
        entityType: 'payment_receipts',
        entityId: paymentId,
        details: `${voucherNo} | ${body.partyType}: ${body.partyName} | Rs. ${amount}`,
      });

      const saved = await client.execute({
        sql: `SELECT * FROM payment_receipts WHERE id = ? LIMIT 1`,
        args: [paymentId],
      });
      return NextResponse.json({ payment: saved.rows[0], deduplicated: false }, { status: 201 });
    }

    return NextResponse.json({ error: 'Invalid partyType.' }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}
