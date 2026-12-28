import { NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { ensureDatabaseInitialized, getLibsqlClient } from '@/db';
import { requireAuth } from '@/lib/auth';
import { nextSequence, postJournalEntry, writeAuditLog } from '@/lib/erp-engine';
import { roundMoney, type DoubleEntryLine } from '@/lib/calculations';
import { handleApiError } from '@/lib/api-helpers';

export async function GET(req: Request) {
  try {
    await requireAuth();
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type');

    if (type === 'diesel') {
      const res = await client.execute(`
        SELECT dr.*, s.name as supplier_name, v.registration_no as vehicle_no, d.name as driver_name, p.name as project_name
        FROM diesel_records dr
        LEFT JOIN suppliers s ON s.id = dr.supplier_id
        LEFT JOIN vehicles v ON v.id = dr.vehicle_id
        LEFT JOIN drivers d ON d.id = dr.driver_id
        LEFT JOIN projects p ON p.id = dr.project_id
        ORDER BY dr.date DESC, dr.created_at DESC LIMIT 300
      `);
      const purchasedLitres = res.rows
        .filter((r) => r.record_type === 'Purchase')
        .reduce((s, r) => s + Number(r.litres || 0), 0);
      const issuedLitres = res.rows
        .filter((r) => r.record_type === 'Issue')
        .reduce((s, r) => s + Number(r.litres || 0), 0);
      return NextResponse.json({
        records: res.rows,
        summary: {
          purchasedLitres: roundMoney(purchasedLitres),
          issuedLitres: roundMoney(issuedLitres),
          stockLitres: roundMoney(purchasedLitres - issuedLitres),
        },
      });
    }

    if (type === 'material_movements') {
      const res = await client.execute(`
        SELECT mm.*, m.name as material_name, m.unit as material_unit,
               s.name as supplier_name, c.name as customer_name, p.name as project_name
        FROM material_movements mm
        LEFT JOIN materials m ON m.id = mm.material_id
        LEFT JOIN suppliers s ON s.id = mm.supplier_id
        LEFT JOIN customers c ON c.id = mm.customer_id
        LEFT JOIN projects p ON p.id = mm.project_id
        ORDER BY mm.date DESC, mm.created_at DESC LIMIT 300
      `);
      return NextResponse.json({ movements: res.rows });
    }

    if (type === 'vehicle_maintenance') {
      const res = await client.execute(`
        SELECT vm.*, v.registration_no as vehicle_no, s.name as supplier_name
        FROM vehicle_maintenance vm
        LEFT JOIN vehicles v ON v.id = vm.vehicle_id
        LEFT JOIN suppliers s ON s.id = vm.supplier_id
        ORDER BY vm.date DESC, vm.created_at DESC LIMIT 300
      `);
      return NextResponse.json({ records: res.rows });
    }

    if (type === 'blocks') {
      const [prodRes, saleRes] = await Promise.all([
        client.execute(`SELECT * FROM block_productions ORDER BY date DESC, created_at DESC LIMIT 300`),
        client.execute(`SELECT * FROM block_sales ORDER BY date DESC, created_at DESC LIMIT 300`),
      ]);
      const invMap = new Map<string, { produced: number; sold: number; stock: number }>();
      prodRes.rows.forEach((p) => {
        const k = String(p.block_type);
        const cur = invMap.get(k) || { produced: 0, sold: 0, stock: 0 };
        cur.produced += Number(p.quantity_produced || 0);
        cur.stock = cur.produced - cur.sold;
        invMap.set(k, cur);
      });
      saleRes.rows.forEach((s) => {
        const k = String(s.block_type);
        const cur = invMap.get(k) || { produced: 0, sold: 0, stock: 0 };
        cur.sold += Number(s.quantity || 0);
        cur.stock = cur.produced - cur.sold;
        invMap.set(k, cur);
      });
      return NextResponse.json({
        productions: prodRes.rows,
        sales: saleRes.rows,
        inventory: Array.from(invMap.entries()).map(([blockType, stats]) => ({ blockType, ...stats })),
      });
    }

    if (type === 'expenses') {
      const res = await client.execute(`
        SELECT e.*, p.name as project_name, v.registration_no as vehicle_no
        FROM expenses e
        LEFT JOIN projects p ON p.id = e.project_id
        LEFT JOIN vehicles v ON v.id = e.vehicle_id
        ORDER BY e.date DESC, e.created_at DESC LIMIT 300
      `);
      return NextResponse.json({ expenses: res.rows });
    }

    if (type === 'incomes') {
      const res = await client.execute(`
        SELECT i.*, p.name as project_name, c.name as customer_name
        FROM incomes i
        LEFT JOIN projects p ON p.id = i.project_id
        LEFT JOIN customers c ON c.id = i.customer_id
        ORDER BY i.date DESC, i.created_at DESC LIMIT 300
      `);
      return NextResponse.json({ incomes: res.rows });
    }

    if (type === 'transfers') {
      const res = await client.execute(`
        SELECT t.*, bf.bank_name as from_bank_name, bt.bank_name as to_bank_name
        FROM cash_bank_transfers t
        LEFT JOIN bank_accounts bf ON bf.id = t.from_bank_account_id
        LEFT JOIN bank_accounts bt ON bt.id = t.to_bank_account_id
        ORDER BY t.date DESC, t.created_at DESC LIMIT 300
      `);
      return NextResponse.json({ transfers: res.rows });
    }

    return NextResponse.json({ error: 'Invalid operation type.' }, { status: 400 });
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
    const { opType } = body;
    const id = body.id || uuidv4();
    const idempotencyKey = body.idempotencyKey || uuidv4();
    const now = new Date().toISOString();
    const date = String(body.date || now.split('T')[0]);

    if (opType === 'diesel') {
      const litres = roundMoney(Number(body.litres || 0));
      const rate = roundMoney(Number(body.rate || 0));
      const totalAmount = roundMoney(Number(body.totalAmount || litres * rate));
      const amountPaid = roundMoney(Number(body.amountPaid ?? (body.paymentMethod === 'Credit' ? 0 : totalAmount)));
      const remainingPayable = roundMoney(Math.max(0, totalAmount - amountPaid));
      const paymentMethod = String(body.paymentMethod || 'Cash');

      await client.execute({
        sql: `INSERT OR IGNORE INTO diesel_records (
          id, idempotency_key, date, record_type, supplier_id, vehicle_id, driver_id, project_id, roznamcha_id,
          litres, rate, total_amount, amount_paid, payment_method, bank_account_id, remarks, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          idempotencyKey,
          date,
          String(body.recordType || 'Purchase'),
          body.supplierId || null,
          body.vehicleId || null,
          body.driverId || null,
          body.projectId || null,
          litres,
          rate,
          totalAmount,
          amountPaid,
          paymentMethod,
          body.bankAccountId || null,
          String(body.remarks || ''),
          user.username,
          now,
        ],
      });

      if (body.recordType === 'Purchase' && totalAmount > 0) {
        const lines: DoubleEntryLine[] = [
          { accountCode: '1300', debit: totalAmount, credit: 0, memo: `Diesel purchase ${litres}L` },
        ];
        if (amountPaid > 0) {
          lines.push({
            accountCode: paymentMethod === 'Bank' ? '1010' : '1000',
            debit: 0,
            credit: amountPaid,
            memo: `Paid diesel purchase`,
          });
        }
        if (remainingPayable > 0) {
          lines.push({
            accountCode: '2000',
            debit: 0,
            credit: remainingPayable,
            memo: `Diesel supplier payable`,
          });
        }
        await postJournalEntry(client, {
          date,
          referenceType: 'DieselPurchase',
          referenceId: id,
          description: `Diesel Purchase (${litres}L @ Rs. ${rate})`,
          createdBy: user.username,
          lines,
        });
      } else if (body.recordType === 'Issue' && totalAmount > 0) {
        await postJournalEntry(client, {
          date,
          referenceType: 'DieselIssue',
          referenceId: id,
          description: `Diesel Issued (${litres}L)`,
          createdBy: user.username,
          lines: [
            { accountCode: '5000', debit: totalAmount, credit: 0, memo: `Diesel issued ${litres}L` },
            { accountCode: '1300', debit: 0, credit: totalAmount, memo: `Reduce diesel stock` },
          ],
        });
      }
      return NextResponse.json({ id, ok: true }, { status: 201 });
    }

    if (opType === 'material_movement') {
      const qty = roundMoney(Number(body.quantity || 0));
      const rate = roundMoney(Number(body.rate || 0));
      const totalAmount = roundMoney(Number(body.totalAmount || qty * rate));
      const paymentMethod = String(body.paymentMethod || 'Cash');
      const amountPaid = roundMoney(Number(body.amountPaid ?? (paymentMethod === 'Credit' ? 0 : totalAmount)));

      await client.execute({
        sql: `INSERT OR IGNORE INTO material_movements (
          id, idempotency_key, date, material_id, movement_type, quantity, rate, total_amount, amount_paid,
          payment_method, bank_account_id, supplier_id, customer_id, project_id, remarks, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          idempotencyKey,
          date,
          body.materialId,
          String(body.movementType || 'Purchase'),
          qty,
          rate,
          totalAmount,
          amountPaid,
          paymentMethod,
          body.bankAccountId || null,
          body.supplierId || null,
          body.customerId || null,
          body.projectId || null,
          String(body.remarks || ''),
          user.username,
          now,
        ],
      });

      if (body.movementType === 'Purchase' && totalAmount > 0) {
        const unpaid = roundMoney(Math.max(0, totalAmount - amountPaid));
        const lines: DoubleEntryLine[] = [{ accountCode: '1300', debit: totalAmount, credit: 0, memo: 'Material purchase' }];
        if (amountPaid > 0) {
          lines.push({ accountCode: paymentMethod === 'Bank' ? '1010' : '1000', debit: 0, credit: amountPaid, memo: 'Material payment' });
        }
        if (unpaid > 0) {
          lines.push({ accountCode: '2000', debit: 0, credit: unpaid, memo: 'Supplier payable' });
        }
        await postJournalEntry(client, {
          date,
          referenceType: 'MaterialPurchase',
          referenceId: id,
          description: `Material Purchase (${qty})`,
          createdBy: user.username,
          lines,
        });
      } else if (body.movementType === 'Sale' && totalAmount > 0) {
        const due = roundMoney(Math.max(0, totalAmount - amountPaid));
        const lines: DoubleEntryLine[] = [];
        if (amountPaid > 0) {
          lines.push({ accountCode: paymentMethod === 'Bank' ? '1010' : '1000', debit: amountPaid, credit: 0, memo: 'Material sale receipt' });
        }
        if (due > 0) {
          lines.push({ accountCode: '1100', debit: due, credit: 0, memo: 'Material sale receivable' });
        }
        lines.push({ accountCode: '4300', debit: 0, credit: totalAmount, memo: 'Material sales revenue' });
        await postJournalEntry(client, {
          date,
          referenceType: 'MaterialSale',
          referenceId: id,
          description: `Material Sale (${qty})`,
          createdBy: user.username,
          lines,
        });
      } else if ((body.movementType === 'ProjectUse' || body.movementType === 'FactoryUse') && totalAmount > 0) {
        const expAcct = body.movementType === 'ProjectUse' ? '5200' : '5100';
        await postJournalEntry(client, {
          date,
          referenceType: 'MaterialUsage',
          referenceId: id,
          description: `Material Issued to ${body.movementType}`,
          createdBy: user.username,
          lines: [
            { accountCode: expAcct, debit: totalAmount, credit: 0, memo: `Material usage` },
            { accountCode: '1300', debit: 0, credit: totalAmount, memo: `Inventory reduction` },
          ],
        });
      }
      return NextResponse.json({ id, ok: true }, { status: 201 });
    }

    if (opType === 'vehicle_maintenance') {
      const amount = roundMoney(Number(body.amount || 0));
      const paymentMode = String(body.paymentMode || 'Cash');
      await client.execute({
        sql: `INSERT OR IGNORE INTO vehicle_maintenance (
          id, idempotency_key, date, vehicle_id, category, description, amount, payment_mode, bank_account_id, supplier_id, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          idempotencyKey,
          date,
          body.vehicleId,
          String(body.category || 'Repair'),
          String(body.description || ''),
          amount,
          paymentMode,
          body.bankAccountId || null,
          body.supplierId || null,
          user.username,
          now,
        ],
      });
      if (amount > 0) {
        const creditAcct = paymentMode === 'Credit' ? '2000' : paymentMode === 'Bank' ? '1010' : '1000';
        await postJournalEntry(client, {
          date,
          referenceType: 'VehicleMaintenance',
          referenceId: id,
          description: `Vehicle Maintenance: ${body.category} - ${body.description}`,
          createdBy: user.username,
          lines: [
            { accountCode: '5030', debit: amount, credit: 0, memo: body.description },
            { accountCode: creditAcct, debit: 0, credit: amount, memo: `Paid via ${paymentMode}` },
          ],
        });
      }
      return NextResponse.json({ id, ok: true }, { status: 201 });
    }

    if (opType === 'block_production') {
      const qty = Math.max(1, Math.round(Number(body.quantityProduced || 0)));
      const rawCost = roundMoney(Number(body.rawMaterialCost || 0));
      const labourCost = roundMoney(Number(body.labourCost || 0));
      const elecCost = roundMoney(Number(body.electricityCost || 0));
      const otherCost = roundMoney(Number(body.otherCost || 0));
      const totalCost = roundMoney(rawCost + labourCost + elecCost + otherCost);
      const costPerBlock = roundMoney(totalCost / qty);
      const paymentMethod = String(body.paymentMethod || 'Cash');

      await client.execute({
        sql: `INSERT OR IGNORE INTO block_productions (
          id, idempotency_key, date, block_type, quantity_produced, raw_material_cost, labour_cost,
          electricity_cost, other_cost, total_cost, cost_per_block, payment_method, bank_account_id, remarks, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          idempotencyKey,
          date,
          String(body.blockType || '6-inch Solid'),
          qty,
          rawCost,
          labourCost,
          elecCost,
          otherCost,
          totalCost,
          costPerBlock,
          paymentMethod,
          body.bankAccountId || null,
          String(body.remarks || ''),
          user.username,
          now,
        ],
      });

      if (totalCost > 0) {
        await postJournalEntry(client, {
          date,
          referenceType: 'BlockProduction',
          referenceId: id,
          description: `Block Production: ${qty} x ${body.blockType}`,
          createdBy: user.username,
          lines: [
            { accountCode: '5100', debit: totalCost, credit: 0, memo: `Production cost ${body.blockType}` },
            { accountCode: paymentMethod === 'Bank' ? '1010' : '1000', debit: 0, credit: totalCost, memo: `Paid production cost` },
          ],
        });
      }
      return NextResponse.json({ id, ok: true }, { status: 201 });
    }

    if (opType === 'block_sale') {
      const qty = Math.max(1, Math.round(Number(body.quantity || 0)));
      const rate = roundMoney(Number(body.ratePerBlock || 0));
      const delivery = roundMoney(Number(body.deliveryCharges || 0));
      const discount = roundMoney(Number(body.discount || 0));
      const netTotal = roundMoney(Math.max(0, qty * rate + delivery - discount));
      const amountReceived = roundMoney(Math.max(0, Number(body.amountReceived || 0)));
      const diff = roundMoney(netTotal - amountReceived);
      const remainingDue = diff > 0 ? diff : 0;
      const advanceAmount = diff < 0 ? roundMoney(Math.abs(diff)) : 0;
      const paymentStatus = remainingDue > 0 ? 'Due' : advanceAmount > 0 ? 'Advance' : 'Settled';
      const customerType = String(body.customerType || 'Walk-in');
      const paymentMethod = String(body.paymentMethod || 'Cash');
      const invoiceNo = await nextSequence(client, 'block_sales', 'invoice_no', 'BS-', 5);

      let custName = String(body.customerName || 'Walk-in Customer').trim();
      let custPhone = String(body.customerPhone || '').trim();
      if (customerType === 'Regular' && body.customerId) {
        const c = await client.execute({ sql: `SELECT name, phone FROM customers WHERE id = ?`, args: [body.customerId] });
        if (c.rows.length > 0) {
          custName = String(c.rows[0].name);
          custPhone = String(c.rows[0].phone || '');
        }
      }

      await client.execute({
        sql: `INSERT OR IGNORE INTO block_sales (
          id, idempotency_key, invoice_no, date, block_type, quantity, rate_per_block, delivery_charges,
          discount, net_total, customer_type, customer_id, customer_name, customer_phone,
          payment_method, bank_account_id, amount_received, remaining_due, advance_amount, payment_status,
          remarks, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          idempotencyKey,
          invoiceNo,
          date,
          String(body.blockType || '6-inch Solid'),
          qty,
          rate,
          delivery,
          discount,
          netTotal,
          customerType,
          customerType === 'Regular' ? body.customerId || null : null,
          custName,
          custPhone,
          paymentMethod,
          body.bankAccountId || null,
          amountReceived,
          remainingDue,
          advanceAmount,
          paymentStatus,
          String(body.remarks || ''),
          user.username,
          now,
        ],
      });

      const lines: DoubleEntryLine[] = [];
      if (amountReceived > 0) {
        lines.push({
          accountCode: paymentMethod === 'Bank' ? '1010' : '1000',
          debit: amountReceived,
          credit: 0,
          memo: `Block sale ${invoiceNo}`,
        });
      }
      if (remainingDue > 0) {
        lines.push({
          accountCode: customerType === 'Regular' ? '1100' : '1110',
          debit: remainingDue,
          credit: 0,
          memo: `Block sale due ${invoiceNo}`,
        });
      }
      if (netTotal > 0) {
        lines.push({ accountCode: '4100', debit: 0, credit: netTotal, memo: `Block sales revenue ${invoiceNo}` });
      }
      if (advanceAmount > 0) {
        lines.push({ accountCode: '2100', debit: 0, credit: advanceAmount, memo: `Block sale advance ${invoiceNo}` });
      }

      await postJournalEntry(client, {
        date,
        referenceType: 'BlockSale',
        referenceId: id,
        description: `Block Sale ${invoiceNo} (${qty} x ${body.blockType}) - ${custName}`,
        createdBy: user.username,
        lines,
      });

      return NextResponse.json({ id, invoiceNo, ok: true }, { status: 201 });
    }

    if (opType === 'expense') {
      const amount = roundMoney(Number(body.amount || 0));
      const paymentMethod = String(body.paymentMethod || 'Cash');
      await client.execute({
        sql: `INSERT OR IGNORE INTO expenses (
          id, idempotency_key, date, category, description, amount, payment_method, bank_account_id,
          project_id, vehicle_id, driver_id, supplier_id, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          idempotencyKey,
          date,
          String(body.category || 'General'),
          String(body.description || ''),
          amount,
          paymentMethod,
          body.bankAccountId || null,
          body.projectId || null,
          body.vehicleId || null,
          body.driverId || null,
          body.supplierId || null,
          user.username,
          now,
        ],
      });
      if (amount > 0) {
        const expCode = body.projectId ? '5200' : '5300';
        await postJournalEntry(client, {
          date,
          referenceType: 'Expense',
          referenceId: id,
          description: `Expense: ${body.category} - ${body.description}`,
          createdBy: user.username,
          lines: [
            { accountCode: expCode, debit: amount, credit: 0, memo: body.description },
            { accountCode: paymentMethod === 'Bank' ? '1010' : '1000', debit: 0, credit: amount, memo: `Paid via ${paymentMethod}` },
          ],
        });
      }
      return NextResponse.json({ id, ok: true }, { status: 201 });
    }

    if (opType === 'income') {
      const amount = roundMoney(Number(body.amount || 0));
      const paymentMethod = String(body.paymentMethod || 'Cash');
      await client.execute({
        sql: `INSERT OR IGNORE INTO incomes (
          id, idempotency_key, date, category, description, amount, payment_method, bank_account_id,
          project_id, customer_id, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          idempotencyKey,
          date,
          String(body.category || 'Road Project'),
          String(body.description || ''),
          amount,
          paymentMethod,
          body.bankAccountId || null,
          body.projectId || null,
          body.customerId || null,
          user.username,
          now,
        ],
      });
      if (amount > 0) {
        const incCode = body.projectId ? '4200' : '4300';
        await postJournalEntry(client, {
          date,
          referenceType: 'Income',
          referenceId: id,
          description: `Income: ${body.category} - ${body.description}`,
          createdBy: user.username,
          lines: [
            { accountCode: paymentMethod === 'Bank' ? '1010' : '1000', debit: amount, credit: 0, memo: `Received via ${paymentMethod}` },
            { accountCode: incCode, debit: 0, credit: amount, memo: body.description },
          ],
        });
      }
      return NextResponse.json({ id, ok: true }, { status: 201 });
    }

    if (opType === 'transfer') {
      const amount = roundMoney(Number(body.amount || 0));
      const transferType = String(body.transferType || 'CashToBank');
      await client.execute({
        sql: `INSERT OR IGNORE INTO cash_bank_transfers (
          id, idempotency_key, date, transfer_type, from_bank_account_id, to_bank_account_id, amount, remarks, created_by, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          idempotencyKey,
          date,
          transferType,
          body.fromBankAccountId || null,
          body.toBankAccountId || null,
          amount,
          String(body.remarks || ''),
          user.username,
          now,
        ],
      });

      // Cash-to-Bank / Bank-to-Cash transfers are NOT income!
      if (amount > 0) {
        const lines: DoubleEntryLine[] =
          transferType === 'CashToBank'
            ? [
                { accountCode: '1010', debit: amount, credit: 0, memo: 'Cash deposited to Bank' },
                { accountCode: '1000', debit: 0, credit: amount, memo: 'Cash transferred out' },
              ]
            : transferType === 'BankToCash'
            ? [
                { accountCode: '1000', debit: amount, credit: 0, memo: 'Cash withdrawn from Bank' },
                { accountCode: '1010', debit: 0, credit: amount, memo: 'Bank transfer out' },
              ]
            : [
                { accountCode: '1010', debit: amount, credit: 0, memo: 'Bank-to-Bank transfer in' },
                { accountCode: '1010', debit: 0, credit: amount, memo: 'Bank-to-Bank transfer out' },
              ];
        await postJournalEntry(client, {
          date,
          referenceType: 'CashBankTransfer',
          referenceId: id,
          description: `${transferType} Transfer: Rs. ${amount}`,
          createdBy: user.username,
          lines,
        });
      }
      await writeAuditLog(client, {
        user,
        action: 'CASH_BANK_TRANSFER',
        entityType: 'cash_bank_transfers',
        entityId: id,
        details: `${transferType} Rs. ${amount}`,
      });
      return NextResponse.json({ id, ok: true }, { status: 201 });
    }

    return NextResponse.json({ error: 'Invalid opType.' }, { status: 400 });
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
    const opType = searchParams.get('opType');
    const id = searchParams.get('id');
    if (!opType || !id) {
      return NextResponse.json({ error: 'opType and id are required.' }, { status: 400 });
    }

    const tableMap: Record<string, string> = {
      diesel: 'diesel_records',
      material_movement: 'material_movements',
      vehicle_maintenance: 'vehicle_maintenance',
      block_production: 'block_productions',
      block_sale: 'block_sales',
      expense: 'expenses',
      income: 'incomes',
      transfer: 'cash_bank_transfers',
    };
    const table = tableMap[opType];
    if (!table) {
      return NextResponse.json({ error: 'Invalid opType.' }, { status: 400 });
    }

    // Remove linked double-entry journal lines cleanly
    const jeRes = await client.execute({
      sql: `SELECT id FROM journal_entries WHERE reference_id = ?`,
      args: [id],
    });
    for (const je of jeRes.rows) {
      await client.execute({ sql: `DELETE FROM journal_lines WHERE journal_entry_id = ?`, args: [String(je.id)] });
      await client.execute({ sql: `DELETE FROM journal_entries WHERE id = ?`, args: [String(je.id)] });
    }
    await client.execute({ sql: `DELETE FROM ${table} WHERE id = ?`, args: [id] });

    await writeAuditLog(client, {
      user,
      action: `DELETE_${opType.toUpperCase()}`,
      entityType: table,
      entityId: id,
      details: `Deleted ${opType} record ${id}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
