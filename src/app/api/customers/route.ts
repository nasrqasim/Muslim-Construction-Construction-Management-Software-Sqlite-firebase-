import { NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { ensureDatabaseInitialized, getLibsqlClient } from '@/db';
import { requireAuth } from '@/lib/auth';
import { getCustomerLedger, nextSequence, postJournalEntry, writeAuditLog } from '@/lib/erp-engine';
import { calculatePartyBalance, roundMoney } from '@/lib/calculations';
import { handleApiError } from '@/lib/api-helpers';

export async function GET(req: Request) {
  try {
    await requireAuth();
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');

    if (id) {
      const ledger = await getCustomerLedger(id);
      if (!ledger) {
        return NextResponse.json({ error: 'Customer not found.' }, { status: 404 });
      }
      return NextResponse.json(ledger);
    }

    // List all regular customers with live calculated Due / Advance / Settled (NO Opening Balance!)
    const custRes = await client.execute(`SELECT * FROM customers ORDER BY name ASC`);
    const rzRes = await client.execute(
      `SELECT customer_id, SUM(receipt_net_total) as charges, SUM(total_chargeable_expenses) as exp_billed, SUM(amount_received) as recv
       FROM roznamcha_entries WHERE customer_type = 'Regular' AND customer_id IS NOT NULL AND is_reversed = 0
       GROUP BY customer_id`
    );
    const bsRes = await client.execute(
      `SELECT customer_id, SUM(net_total) as charges, SUM(amount_received) as recv
       FROM block_sales WHERE customer_type = 'Regular' AND customer_id IS NOT NULL
       GROUP BY customer_id`
    );
    const payRes = await client.execute(
      `SELECT party_id, SUM(amount) as total_paid
       FROM payment_receipts WHERE party_type = 'Customer' AND is_reversed = 0
       GROUP BY party_id`
    );
    const allocRes = await client.execute(
      `SELECT pr.party_id, SUM(pa.allocated_amount) as allocated
       FROM payment_allocations pa
       INNER JOIN payment_receipts pr ON pr.id = pa.payment_id
       WHERE pr.party_type = 'Customer' AND pr.is_reversed = 0
       GROUP BY pr.party_id`
    );

    const rzMap = new Map(rzRes.rows.map((r) => [String(r.customer_id), r]));
    const bsMap = new Map(bsRes.rows.map((r) => [String(r.customer_id), r]));
    const payMap = new Map(payRes.rows.map((r) => [String(r.party_id), Number(r.total_paid || 0)]));
    const allocMap = new Map(allocRes.rows.map((r) => [String(r.party_id), Number(r.allocated || 0)]));

    const list = custRes.rows.map((c) => {
      const cid = String(c.id);
      const rz = rzMap.get(cid);
      const bs = bsMap.get(cid);
      const totalCharges = roundMoney(Number(rz?.charges || 0) + Number(bs?.charges || 0));
      const initialRecv = roundMoney(
        Number(rz?.recv || 0) + Number(bs?.recv || 0) - (allocMap.get(cid) || 0)
      );
      const totalPayments = roundMoney(initialRecv + (payMap.get(cid) || 0));
      const bal = calculatePartyBalance(totalCharges, totalPayments);

      return {
        ...c,
        totalCharges: bal.totalCharges,
        totalExpensesBilled: roundMoney(Number(rz?.exp_billed || 0)),
        totalPayments: bal.totalPayments,
        dueAmount: bal.dueAmount,
        advanceAmount: bal.advanceAmount,
        status: bal.status,
      };
    });

    return NextResponse.json({ customers: list });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth('canManageOperations');
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();
    const body = await req.json();

    if (!body.name || !String(body.name).trim()) {
      return NextResponse.json({ error: 'Customer name is required.' }, { status: 400 });
    }

    const id = body.id || uuidv4();
    const now = new Date().toISOString();

    await client.execute({
      sql: `INSERT INTO customers (id, name, phone, company, address, notes, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        id,
        String(body.name).trim(),
        String(body.phone || '').trim(),
        String(body.company || '').trim(),
        String(body.address || '').trim(),
        String(body.notes || '').trim(),
        now,
        now,
      ],
    });

    // Optional initial Due or Advance transaction (recorded as real double-entry transaction)
    const initType = body.initialBalanceType as 'Settled' | 'Due' | 'Advance' | undefined;
    const initAmt = roundMoney(Number(body.initialBalanceAmount || 0));
    const today = now.split('T')[0];

    if (initType === 'Due' && initAmt > 0) {
      const rzId = uuidv4();
      const receiptNo = await nextSequence(client, 'roznamcha_entries', 'receipt_no', 'RZ-', 5);
      const tripNo = await nextSequence(client, 'roznamcha_entries', 'trip_number', 'TR-', 5);
      await client.execute({
        sql: `INSERT INTO roznamcha_entries (
          id, idempotency_key, receipt_no, trip_number, date, vehicle_no, vehicle_ownership,
          driver_name, material_name, quantity_tons, rate, base_trip_amount,
          total_expenses, total_chargeable_expenses, total_internal_expenses, discount, receipt_net_total,
          customer_type, customer_id, customer_name, customer_phone, payment_method,
          amount_received, remaining_due, advance_amount, payment_status, remarks, is_reversed, created_by, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'ACCOUNT', 'Own', '-', 'Previous Due Balance', 0, 0, ?, 0, 0, 0, 0, ?, 'Regular', ?, ?, ?, 'Credit', 0, ?, 0, 'Due', 'Recorded customer due balance', 0, ?, ?, ?)`,
        args: [
          rzId,
          `init-due-${id}`,
          receiptNo,
          tripNo,
          today,
          initAmt,
          initAmt,
          id,
          String(body.name).trim(),
          String(body.phone || '').trim(),
          initAmt,
          user.username,
          now,
          now,
        ],
      });
      await postJournalEntry(client, {
        date: today,
        referenceType: 'CustomerDueEntry',
        referenceId: rzId,
        description: `Customer Due Balance - ${body.name} (${receiptNo})`,
        createdBy: user.username,
        lines: [
          { accountCode: '1100', debit: initAmt, credit: 0, memo: `Due from ${body.name}` },
          { accountCode: '3000', debit: 0, credit: initAmt, memo: `Equity offset for customer due` },
        ],
      });
    } else if (initType === 'Advance' && initAmt > 0) {
      const payId = uuidv4();
      const voucherNo = await nextSequence(client, 'payment_receipts', 'voucher_no', 'PV-', 5);
      await client.execute({
        sql: `INSERT INTO payment_receipts (
          id, idempotency_key, voucher_no, date, party_type, party_id, party_name, party_phone,
          direction, amount, payment_method, remarks, is_reversed, created_by, created_at
        ) VALUES (?, ?, ?, ?, 'Customer', ?, ?, ?, 'Receive', ?, 'Cash', 'Customer advance balance', 0, ?, ?)`,
        args: [
          payId,
          `init-adv-${id}`,
          voucherNo,
          today,
          id,
          String(body.name).trim(),
          String(body.phone || '').trim(),
          initAmt,
          user.username,
          now,
        ],
      });
      await postJournalEntry(client, {
        date: today,
        referenceType: 'CustomerAdvanceEntry',
        referenceId: payId,
        description: `Customer Advance Balance - ${body.name} (${voucherNo})`,
        createdBy: user.username,
        lines: [
          { accountCode: '1000', debit: initAmt, credit: 0, memo: `Advance received from ${body.name}` },
          { accountCode: '2100', debit: 0, credit: initAmt, memo: `Customer advance liability` },
        ],
      });
    }

    await writeAuditLog(client, {
      user,
      action: 'CREATE_CUSTOMER',
      entityType: 'customers',
      entityId: id,
      details: `Created Regular Customer: ${body.name}`,
    });

    const saved = await client.execute({ sql: `SELECT * FROM customers WHERE id = ?`, args: [id] });
    return NextResponse.json({ customer: saved.rows[0] }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: Request) {
  try {
    const user = await requireAuth('canManageOperations');
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();
    const body = await req.json();

    if (!body.id || !body.name) {
      return NextResponse.json({ error: 'Customer ID and name are required.' }, { status: 400 });
    }

    await client.execute({
      sql: `UPDATE customers SET name = ?, phone = ?, company = ?, address = ?, notes = ?, updated_at = ? WHERE id = ?`,
      args: [
        String(body.name).trim(),
        String(body.phone || '').trim(),
        String(body.company || '').trim(),
        String(body.address || '').trim(),
        String(body.notes || '').trim(),
        new Date().toISOString(),
        body.id,
      ],
    });

    await writeAuditLog(client, {
      user,
      action: 'UPDATE_CUSTOMER',
      entityType: 'customers',
      entityId: body.id,
      details: `Updated Customer: ${body.name}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireAuth('canManageOperations');
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Customer ID is required.' }, { status: 400 });
    }

    const txCheck = await client.execute({
      sql: `SELECT (
              (SELECT COUNT(*) FROM roznamcha_entries WHERE customer_id = ? AND is_reversed = 0) +
              (SELECT COUNT(*) FROM block_sales WHERE customer_id = ?) +
              (SELECT COUNT(*) FROM payment_receipts WHERE party_type = 'Customer' AND party_id = ? AND is_reversed = 0)
            ) as cnt`,
      args: [id, id, id],
    });
    if (Number(txCheck.rows[0]?.cnt || 0) > 0) {
      return NextResponse.json(
        { error: 'Cannot delete customer with active financial transactions. Reverse or clear transactions first.' },
        { status: 400 }
      );
    }

    await client.execute({ sql: `DELETE FROM customers WHERE id = ?`, args: [id] });
    await writeAuditLog(client, {
      user,
      action: 'DELETE_CUSTOMER',
      entityType: 'customers',
      entityId: id,
      details: `Deleted Customer ${id}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
