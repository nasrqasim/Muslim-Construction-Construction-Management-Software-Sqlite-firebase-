import { NextResponse } from 'next/server';
import { ensureDatabaseInitialized, getLibsqlClient } from '@/db';
import { requireAuth } from '@/lib/auth';
import { createRoznamchaEntry, postJournalEntry, writeAuditLog } from '@/lib/erp-engine';
import { handleApiError } from '@/lib/api-helpers';

export async function GET(req: Request) {
  try {
    await requireAuth();
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();

    const { searchParams } = new URL(req.url);
    const fromDate = searchParams.get('fromDate');
    const toDate = searchParams.get('toDate');
    const vehicleNo = searchParams.get('vehicleNo');
    const customerType = searchParams.get('customerType');
    const status = searchParams.get('status');
    const search = searchParams.get('search');
    const onlyWalkInDue = searchParams.get('onlyWalkInDue') === '1';

    const where: string[] = ['is_reversed = 0'];
    const args: Array<string | number> = [];

    if (fromDate) {
      where.push('date >= ?');
      args.push(fromDate);
    }
    if (toDate) {
      where.push('date <= ?');
      args.push(toDate);
    }
    if (vehicleNo) {
      where.push('vehicle_no = ?');
      args.push(vehicleNo);
    }
    if (customerType) {
      where.push('customer_type = ?');
      args.push(customerType);
    }
    if (status) {
      where.push('payment_status = ?');
      args.push(status);
    }
    if (onlyWalkInDue) {
      where.push(`customer_type = 'Walk-in' AND remaining_due > 0`);
    }
    if (search) {
      where.push(
        '(receipt_no LIKE ? OR trip_number LIKE ? OR vehicle_no LIKE ? OR driver_name LIKE ? OR customer_name LIKE ? OR material_name LIKE ?)'
      );
      const q = `%${search}%`;
      args.push(q, q, q, q, q, q);
    }

    const res = await client.execute({
      sql: `SELECT * FROM roznamcha_entries WHERE ${where.join(' AND ')} ORDER BY date DESC, created_at DESC LIMIT 500`,
      args,
    });

    return NextResponse.json({ entries: res.rows });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: Request) {
  try {
    const user = await requireAuth('canManageOperations');
    const body = await req.json();
    const result = await createRoznamchaEntry(body, user);
    return NextResponse.json(result, { status: result.deduplicated ? 200 : 201 });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: Request) {
  try {
    const user = await requireAuth('canVoidOrReverse');
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();
    const { id, reason } = await req.json();
    if (!id) {
      return NextResponse.json({ error: 'Entry ID is required.' }, { status: 400 });
    }

    const rzRes = await client.execute({
      sql: `SELECT * FROM roznamcha_entries WHERE id = ? AND is_reversed = 0 LIMIT 1`,
      args: [id],
    });
    if (rzRes.rows.length === 0) {
      return NextResponse.json({ error: 'Roznamcha entry not found or already reversed.' }, { status: 404 });
    }
    const rz = rzRes.rows[0];

    // Fetch original journal lines and create an exact reversing entry (preserves audit history!)
    const jeRes = await client.execute({
      sql: `SELECT jl.account_code, jl.debit, jl.credit, jl.memo
            FROM journal_lines jl
            INNER JOIN journal_entries je ON je.id = jl.journal_entry_id
            WHERE je.reference_type = 'Roznamcha' AND je.reference_id = ?`,
      args: [id],
    });

    const reverseLines = jeRes.rows.map((l) => ({
      accountCode: String(l.account_code),
      debit: Number(l.credit || 0),
      credit: Number(l.debit || 0),
      memo: `Reversal of ${rz.receipt_no}: ${reason || 'Reversed'}`,
    }));

    if (reverseLines.length > 0) {
      await postJournalEntry(client, {
        date: new Date().toISOString().split('T')[0],
        referenceType: 'RoznamchaReversal',
        referenceId: id,
        description: `Reversal of Roznamcha ${rz.receipt_no} (${reason || 'Authorized reversal'})`,
        createdBy: user.username,
        lines: reverseLines,
      });
    }

    await client.execute({
      sql: `UPDATE roznamcha_entries SET is_reversed = 1, updated_at = ? WHERE id = ?`,
      args: [new Date().toISOString(), id],
    });

    await writeAuditLog(client, {
      user,
      action: 'REVERSE_ROZNAMCHA',
      entityType: 'roznamcha_entries',
      entityId: id,
      details: `Reversed ${rz.receipt_no}. Reason: ${reason || 'N/A'}`,
    });

    return NextResponse.json({ ok: true });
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
    if (!body.id) {
      return NextResponse.json({ error: 'Roznamcha ID is required.' }, { status: 400 });
    }

    const existingRes = await client.execute({
      sql: `SELECT * FROM roznamcha_entries WHERE id = ? AND is_reversed = 0 LIMIT 1`,
      args: [body.id],
    });
    if (existingRes.rows.length === 0) {
      return NextResponse.json({ error: 'Roznamcha entry not found.' }, { status: 404 });
    }
    const existing = existingRes.rows[0];

    const { calculateRoznamcha, buildRoznamchaJournalLines, roundMoney } = await import('@/lib/calculations');
    const dieselExpense = roundMoney(Number(body.dieselExpense ?? existing.diesel_expense ?? 0));
    const driverExpense = roundMoney(Number(body.driverExpense ?? existing.driver_expense ?? 0));
    const foodExpense = roundMoney(Number(body.foodExpense ?? existing.food_expense ?? 0));
    const tollTax = roundMoney(Number(body.tollTax ?? existing.toll_tax ?? 0));
    const loadingUnloadingExpense = roundMoney(
      Number(body.loadingUnloadingExpense ?? existing.loading_unloading_expense ?? 0)
    );
    const otherExpenses = roundMoney(Number(body.otherExpenses ?? existing.other_expenses ?? 0));
    const baseTripAmount = roundMoney(Number(body.baseTripAmount ?? existing.base_trip_amount ?? 0));
    const discount = roundMoney(Number(body.discount ?? existing.discount ?? 0));
    const amountReceived = roundMoney(Number(body.amountReceived ?? existing.amount_received ?? 0));
    const expenseBilling = body.expenseBilling || JSON.parse(String(existing.expense_billing_json || '{}'));

    const calc = calculateRoznamcha({
      baseTripAmount,
      dieselExpense,
      driverExpense,
      foodExpense,
      tollTax,
      loadingUnloadingExpense,
      otherExpenses,
      discount,
      amountReceived,
      expenseBilling,
    });

    const paymentMethod = (body.paymentMethod || existing.payment_method) as 'Cash' | 'Credit' | 'Bank' | 'Mixed';
    const customerType = (body.customerType || existing.customer_type) as 'Regular' | 'Walk-in';
    const now = new Date().toISOString();

    await client.execute({
      sql: `UPDATE roznamcha_entries
            SET date = ?, trip_number = ?, vehicle_no = ?, vehicle_ownership = ?, driver_name = ?,
                project_name = ?, loading_location = ?, unloading_location = ?,
                material_name = ?, quantity_tons = ?, rate = ?,
                base_trip_amount = ?, diesel_litres = ?, diesel_rate = ?,
                diesel_expense = ?, driver_expense = ?, food_expense = ?,
                toll_tax = ?, loading_unloading_expense = ?, other_expenses = ?,
                total_expenses = ?, total_chargeable_expenses = ?, total_internal_expenses = ?,
                discount = ?, receipt_net_total = ?,
                customer_type = ?, customer_name = ?, customer_phone = ?,
                payment_method = ?,
                amount_received = ?, remaining_due = ?, advance_amount = ?, payment_status = ?,
                remarks = ?, updated_at = ?
            WHERE id = ?`,
      args: [
        body.date || String(existing.date),
        String(body.tripNumber ?? existing.trip_number).trim(),
        String(body.vehicleNo ?? existing.vehicle_no).trim(),
        String(body.vehicleOwnership ?? existing.vehicle_ownership),
        String(body.driverName ?? existing.driver_name).trim(),
        String(body.projectName ?? existing.project_name ?? '').trim(),
        String(body.loadingLocation ?? existing.loading_location ?? '').trim(),
        String(body.unloadingLocation ?? existing.unloading_location ?? '').trim(),
        String(body.materialName ?? existing.material_name).trim(),
        roundMoney(Number(body.quantityTons ?? existing.quantity_tons ?? 0)),
        roundMoney(Number(body.rate ?? existing.rate ?? 0)),
        calc.baseTripAmount,
        roundMoney(Number(body.dieselLitres ?? existing.diesel_litres ?? 0)),
        roundMoney(Number(body.dieselRate ?? existing.diesel_rate ?? 0)),
        dieselExpense,
        driverExpense,
        foodExpense,
        tollTax,
        loadingUnloadingExpense,
        otherExpenses,
        calc.totalExpenses,
        calc.totalChargeableExpenses,
        calc.totalInternalExpenses,
        calc.discount,
        calc.receiptNetTotal,
        customerType,
        String(body.customerName ?? existing.customer_name ?? '').trim(),
        String(body.customerPhone ?? existing.customer_phone ?? '').trim(),
        paymentMethod,
        calc.amountReceived,
        calc.remainingDue,
        calc.advanceAmount,
        calc.paymentStatus,
        String(body.remarks ?? existing.remarks ?? ''),
        now,
        body.id,
      ],
    });

    // Replace original journal lines cleanly so Trial Balance stays 100% accurate
    const oldJe = await client.execute({
      sql: `SELECT id FROM journal_entries WHERE reference_type = 'Roznamcha' AND reference_id = ?`,
      args: [body.id],
    });
    for (const je of oldJe.rows) {
      await client.execute({ sql: `DELETE FROM journal_lines WHERE journal_entry_id = ?`, args: [String(je.id)] });
      await client.execute({ sql: `DELETE FROM journal_entries WHERE id = ?`, args: [String(je.id)] });
    }

    const newLines = buildRoznamchaJournalLines({
      calc,
      customerType,
      paymentMethod,
      receiptNo: String(existing.receipt_no),
    });
    await postJournalEntry(client, {
      date: body.date || String(existing.date),
      referenceType: 'Roznamcha',
      referenceId: body.id,
      description: `Updated Roznamcha ${existing.receipt_no} - Veh ${body.vehicleNo ?? existing.vehicle_no}`,
      createdBy: user.username,
      lines: newLines,
    });

    await writeAuditLog(client, {
      user,
      action: 'UPDATE_ROZNAMCHA',
      entityType: 'roznamcha_entries',
      entityId: body.id,
      details: `Updated ${existing.receipt_no} | Net: Rs. ${calc.receiptNetTotal} | Due: Rs. ${calc.remainingDue}`,
    });

    const updated = await client.execute({ sql: `SELECT * FROM roznamcha_entries WHERE id = ?`, args: [body.id] });
    return NextResponse.json({ entry: updated.rows[0] });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: Request) {
  try {
    const user = await requireAuth('canVoidOrReverse');
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id');
    if (!id) {
      return NextResponse.json({ error: 'Entry ID is required.' }, { status: 400 });
    }

    const rzRes = await client.execute({
      sql: `SELECT * FROM roznamcha_entries WHERE id = ? LIMIT 1`,
      args: [id],
    });
    if (rzRes.rows.length === 0) {
      return NextResponse.json({ error: 'Roznamcha entry not found.' }, { status: 404 });
    }
    const rz = rzRes.rows[0];

    // Remove linked journal entries & lines so cash/receivable/P&L stay 100% consistent
    const jeRes = await client.execute({
      sql: `SELECT id FROM journal_entries WHERE reference_id = ?`,
      args: [id],
    });
    for (const je of jeRes.rows) {
      await client.execute({ sql: `DELETE FROM journal_lines WHERE journal_entry_id = ?`, args: [String(je.id)] });
      await client.execute({ sql: `DELETE FROM journal_entries WHERE id = ?`, args: [String(je.id)] });
    }
    await client.execute({ sql: `DELETE FROM diesel_records WHERE roznamcha_id = ?`, args: [id] });
    await client.execute({ sql: `DELETE FROM roznamcha_entries WHERE id = ?`, args: [id] });

    await writeAuditLog(client, {
      user,
      action: 'DELETE_ROZNAMCHA',
      entityType: 'roznamcha_entries',
      entityId: id,
      details: `Deleted Roznamcha ${rz.receipt_no} (Net Rs. ${rz.receipt_net_total})`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
