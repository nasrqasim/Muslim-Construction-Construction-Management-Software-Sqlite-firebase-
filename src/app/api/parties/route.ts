import { NextResponse } from 'next/server';
import { v4 as uuidv4 } from 'uuid';
import { ensureDatabaseInitialized, getLibsqlClient } from '@/db';
import { requireAuth } from '@/lib/auth';
import { writeAuditLog } from '@/lib/erp-engine';
import { calculatePartyBalance, roundMoney } from '@/lib/calculations';
import { handleApiError } from '@/lib/api-helpers';

export async function GET(req: Request) {
  try {
    await requireAuth();
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type') || 'all';

    if (type === 'vehicles' || type === 'all') {
      const vehiclesRes = await client.execute(`
        SELECT v.*, vo.name as owner_name, d.name as driver_name
        FROM vehicles v
        LEFT JOIN vehicle_owners vo ON vo.id = v.owner_id
        LEFT JOIN drivers d ON d.id = v.assigned_driver_id
        ORDER BY v.registration_no ASC
      `);
      const rzStats = await client.execute(`
        SELECT vehicle_no, COUNT(*) as trip_count,
               SUM(base_trip_amount) as base_income,
               SUM(receipt_net_total) as total_billed,
               SUM(total_expenses) as trip_expenses,
               SUM(owner_hire_amount) as hire_cost
        FROM roznamcha_entries WHERE is_reversed = 0
        GROUP BY vehicle_no
      `);
      const maintStats = await client.execute(`
        SELECT vehicle_id, SUM(amount) as maintenance_cost
        FROM vehicle_maintenance GROUP BY vehicle_id
      `);
      const rzMap = new Map(rzStats.rows.map((r) => [String(r.vehicle_no), r]));
      const maintMap = new Map(maintStats.rows.map((r) => [String(r.vehicle_id), Number(r.maintenance_cost || 0)]));

      const vehicles = vehiclesRes.rows.map((v) => {
        const s = rzMap.get(String(v.registration_no));
        const maint = maintMap.get(String(v.id)) || 0;
        const baseIncome = roundMoney(Number(s?.base_income || 0));
        const hireCost = roundMoney(Number(s?.hire_cost || 0));
        const vehicleProfit = roundMoney(baseIncome - hireCost - maint);
        return {
          ...v,
          tripCount: Number(s?.trip_count || 0),
          baseIncome,
          totalBilled: roundMoney(Number(s?.total_billed || 0)),
          tripExpenses: roundMoney(Number(s?.trip_expenses || 0)),
          maintenanceCost: roundMoney(maint),
          hireCost,
          vehicleProfit,
        };
      });

      if (type === 'vehicles') return NextResponse.json({ vehicles });

      // If 'all', load all master entities in one fast call for forms & dropdowns
      const [driversRes, ownersRes, suppliersRes, projectsRes, banksRes, materialsRes] =
        await Promise.all([
          client.execute(`SELECT * FROM drivers ORDER BY name ASC`),
          client.execute(`SELECT * FROM vehicle_owners ORDER BY name ASC`),
          client.execute(`SELECT * FROM suppliers ORDER BY name ASC`),
          client.execute(`SELECT * FROM projects ORDER BY created_at DESC`),
          client.execute(`SELECT * FROM bank_accounts ORDER BY bank_name ASC`),
          client.execute(`SELECT * FROM materials ORDER BY name ASC`),
        ]);

      return NextResponse.json({
        vehicles,
        drivers: driversRes.rows,
        vehicleOwners: ownersRes.rows,
        suppliers: suppliersRes.rows,
        projects: projectsRes.rows,
        bankAccounts: banksRes.rows,
        materials: materialsRes.rows,
      });
    }

    if (type === 'drivers') {
      const driversRes = await client.execute(`SELECT * FROM drivers ORDER BY name ASC`);
      const earnRes = await client.execute(`
        SELECT driver_id, COUNT(*) as trips, SUM(driver_wage_amount) as wages, SUM(driver_expense) as trip_allowance
        FROM roznamcha_entries WHERE is_reversed = 0 AND driver_id IS NOT NULL
        GROUP BY driver_id
      `);
      const payRes = await client.execute(`
        SELECT party_id, SUM(amount) as paid
        FROM payment_receipts WHERE party_type = 'Driver' AND is_reversed = 0
        GROUP BY party_id
      `);
      const vehRes = await client.execute(`SELECT assigned_driver_id, registration_no FROM vehicles WHERE assigned_driver_id IS NOT NULL`);
      const earnMap = new Map(earnRes.rows.map((r) => [String(r.driver_id), r]));
      const payMap = new Map(payRes.rows.map((r) => [String(r.party_id), Number(r.paid || 0)]));
      const vehMap = new Map(vehRes.rows.map((r) => [String(r.assigned_driver_id), String(r.registration_no)]));

      const drivers = driversRes.rows.map((d) => {
        const id = String(d.id);
        const e = earnMap.get(id);
        const earned = roundMoney(Number(e?.wages || 0));
        const paid = roundMoney(payMap.get(id) || 0);
        const bal = calculatePartyBalance(earned, paid);
        return {
          ...d,
          assignedVehicleNo: vehMap.get(id) || '',
          tripCount: Number(e?.trips || 0),
          totalEarned: bal.totalCharges,
          totalPaid: bal.totalPayments,
          dueAmount: bal.dueAmount,
          advanceAmount: bal.advanceAmount,
          status: bal.status,
        };
      });
      return NextResponse.json({ drivers });
    }

    if (type === 'suppliers') {
      const supRes = await client.execute(`SELECT * FROM suppliers ORDER BY name ASC`);
      const dieselBuy = await client.execute(`
        SELECT supplier_id, SUM(total_amount) as billed, SUM(amount_paid) as paid_direct
        FROM diesel_records WHERE record_type = 'Purchase' AND supplier_id IS NOT NULL
        GROUP BY supplier_id
      `);
      const matBuy = await client.execute(`
        SELECT supplier_id, SUM(total_amount) as billed, SUM(amount_paid) as paid_direct
        FROM material_movements WHERE movement_type = 'Purchase' AND supplier_id IS NOT NULL
        GROUP BY supplier_id
      `);
      const maintBuy = await client.execute(`
        SELECT supplier_id, SUM(amount) as billed,
               SUM(CASE WHEN payment_mode = 'Credit' THEN 0 ELSE amount END) as paid_direct
        FROM vehicle_maintenance WHERE supplier_id IS NOT NULL
        GROUP BY supplier_id
      `);
      const payouts = await client.execute(`
        SELECT party_id, SUM(amount) as paid
        FROM payment_receipts WHERE party_type = 'Supplier' AND is_reversed = 0
        GROUP BY party_id
      `);

      const dMap = new Map(dieselBuy.rows.map((r) => [String(r.supplier_id), r]));
      const mMap = new Map(matBuy.rows.map((r) => [String(r.supplier_id), r]));
      const mtMap = new Map(maintBuy.rows.map((r) => [String(r.supplier_id), r]));
      const pMap = new Map(payouts.rows.map((r) => [String(r.party_id), Number(r.paid || 0)]));

      const suppliers = supRes.rows.map((s) => {
        const id = String(s.id);
        const d = dMap.get(id);
        const m = mMap.get(id);
        const mt = mtMap.get(id);
        const totalBilled = roundMoney(
          Number(d?.billed || 0) + Number(m?.billed || 0) + Number(mt?.billed || 0)
        );
        const totalPaid = roundMoney(
          Number(d?.paid_direct || 0) +
            Number(m?.paid_direct || 0) +
            Number(mt?.paid_direct || 0) +
            (pMap.get(id) || 0)
        );
        const bal = calculatePartyBalance(totalBilled, totalPaid);
        return {
          ...s,
          totalPurchases: bal.totalCharges,
          totalPaid: bal.totalPayments,
          dueAmount: bal.dueAmount,
          advanceAmount: bal.advanceAmount,
          status: bal.status,
        };
      });
      return NextResponse.json({ suppliers });
    }

    if (type === 'vehicle_owners') {
      const ownersRes = await client.execute(`SELECT * FROM vehicle_owners ORDER BY name ASC`);
      const vehRes = await client.execute(`SELECT owner_id, registration_no FROM vehicles WHERE owner_id IS NOT NULL`);
      const hireRes = await client.execute(`
        SELECT vehicle_owner_id, COUNT(*) as trips, SUM(owner_hire_amount) as total_hire
        FROM roznamcha_entries WHERE is_reversed = 0 AND vehicle_owner_id IS NOT NULL
        GROUP BY vehicle_owner_id
      `);
      const payRes = await client.execute(`
        SELECT party_id, SUM(amount) as paid
        FROM payment_receipts WHERE party_type = 'VehicleOwner' AND is_reversed = 0
        GROUP BY party_id
      `);

      const hireMap = new Map(hireRes.rows.map((r) => [String(r.vehicle_owner_id), r]));
      const payMap = new Map(payRes.rows.map((r) => [String(r.party_id), Number(r.paid || 0)]));

      const vehicleOwners = ownersRes.rows.map((o) => {
        const id = String(o.id);
        const h = hireMap.get(id);
        const vehiclesList = vehRes.rows
          .filter((v) => String(v.owner_id) === id)
          .map((v) => String(v.registration_no));
        const totalHire = roundMoney(Number(h?.total_hire || 0));
        const totalPaid = roundMoney(payMap.get(id) || 0);
        const bal = calculatePartyBalance(totalHire, totalPaid);
        return {
          ...o,
          vehicles: vehiclesList,
          tripCount: Number(h?.trips || 0),
          totalHire: bal.totalCharges,
          totalPaid: bal.totalPayments,
          dueAmount: bal.dueAmount,
          advanceAmount: bal.advanceAmount,
          status: bal.status,
        };
      });
      return NextResponse.json({ vehicleOwners });
    }

    if (type === 'projects') {
      const projRes = await client.execute(`SELECT * FROM projects ORDER BY created_at DESC`);
      const rzProj = await client.execute(`
        SELECT project_id, COUNT(*) as trips, SUM(receipt_net_total) as trip_rev, SUM(total_expenses) as trip_exp
        FROM roznamcha_entries WHERE is_reversed = 0 AND project_id IS NOT NULL
        GROUP BY project_id
      `);
      const expProj = await client.execute(`
        SELECT project_id, SUM(amount) as direct_exp FROM expenses WHERE project_id IS NOT NULL GROUP BY project_id
      `);
      const incProj = await client.execute(`
        SELECT project_id, SUM(amount) as direct_inc FROM incomes WHERE project_id IS NOT NULL GROUP BY project_id
      `);
      const matProj = await client.execute(`
        SELECT project_id, SUM(total_amount) as mat_cost FROM material_movements WHERE movement_type = 'ProjectUse' AND project_id IS NOT NULL GROUP BY project_id
      `);

      const rzMap = new Map(rzProj.rows.map((r) => [String(r.project_id), r]));
      const expMap = new Map(expProj.rows.map((r) => [String(r.project_id), Number(r.direct_exp || 0)]));
      const incMap = new Map(incProj.rows.map((r) => [String(r.project_id), Number(r.direct_inc || 0)]));
      const matMap = new Map(matProj.rows.map((r) => [String(r.project_id), Number(r.mat_cost || 0)]));

      const projects = projRes.rows.map((p) => {
        const id = String(p.id);
        const rz = rzMap.get(id);
        const directInc = incMap.get(id) || 0;
        const tripRev = Number(rz?.trip_rev || 0);
        const totalRevenue = roundMoney(directInc + tripRev);
        const totalCost = roundMoney(
          (expMap.get(id) || 0) + (matMap.get(id) || 0) + Number(rz?.trip_exp || 0)
        );
        return {
          ...p,
          tripCount: Number(rz?.trips || 0),
          totalRevenue,
          totalCost,
          netProfit: roundMoney(totalRevenue - totalCost),
        };
      });
      return NextResponse.json({ projects });
    }

    if (type === 'bank_accounts') {
      const banksRes = await client.execute(`SELECT * FROM bank_accounts ORDER BY bank_name ASC`);
      // Compute bank-wise balance strictly from transactions (NO opening balance)
      const [rzBank, payBank, expBank, incBank, trOut, trIn, dieselBank, matBank, bsBank, bpBank, maintBank] =
        await Promise.all([
          client.execute(`SELECT bank_account_id, SUM(bank_received) as amt FROM roznamcha_entries WHERE is_reversed = 0 AND bank_account_id IS NOT NULL GROUP BY bank_account_id`),
          client.execute(`SELECT bank_account_id, direction, SUM(amount) as amt FROM payment_receipts WHERE is_reversed = 0 AND payment_method = 'Bank' AND bank_account_id IS NOT NULL GROUP BY bank_account_id, direction`),
          client.execute(`SELECT bank_account_id, SUM(amount) as amt FROM expenses WHERE payment_method = 'Bank' AND bank_account_id IS NOT NULL GROUP BY bank_account_id`),
          client.execute(`SELECT bank_account_id, SUM(amount) as amt FROM incomes WHERE payment_method = 'Bank' AND bank_account_id IS NOT NULL GROUP BY bank_account_id`),
          client.execute(`SELECT from_bank_account_id as bid, SUM(amount) as amt FROM cash_bank_transfers WHERE from_bank_account_id IS NOT NULL GROUP BY from_bank_account_id`),
          client.execute(`SELECT to_bank_account_id as bid, SUM(amount) as amt FROM cash_bank_transfers WHERE to_bank_account_id IS NOT NULL GROUP BY to_bank_account_id`),
          client.execute(`SELECT bank_account_id, SUM(amount_paid) as amt FROM diesel_records WHERE payment_method = 'Bank' AND bank_account_id IS NOT NULL GROUP BY bank_account_id`),
          client.execute(`SELECT bank_account_id, movement_type, SUM(amount_paid) as amt FROM material_movements WHERE payment_method = 'Bank' AND bank_account_id IS NOT NULL GROUP BY bank_account_id, movement_type`),
          client.execute(`SELECT bank_account_id, SUM(amount_received) as amt FROM block_sales WHERE payment_method = 'Bank' AND bank_account_id IS NOT NULL GROUP BY bank_account_id`),
          client.execute(`SELECT bank_account_id, SUM(total_cost) as amt FROM block_productions WHERE payment_method = 'Bank' AND bank_account_id IS NOT NULL GROUP BY bank_account_id`),
          client.execute(`SELECT bank_account_id, SUM(amount) as amt FROM vehicle_maintenance WHERE payment_mode = 'Bank' AND bank_account_id IS NOT NULL GROUP BY bank_account_id`),
        ]);

      const balMap = new Map<string, number>();
      const add = (id: unknown, delta: number) => {
        if (!id) return;
        const k = String(id);
        balMap.set(k, roundMoney((balMap.get(k) || 0) + delta));
      };
      rzBank.rows.forEach((r) => add(r.bank_account_id, Number(r.amt || 0)));
      payBank.rows.forEach((r) =>
        add(r.bank_account_id, r.direction === 'Receive' ? Number(r.amt || 0) : -Number(r.amt || 0))
      );
      expBank.rows.forEach((r) => add(r.bank_account_id, -Number(r.amt || 0)));
      incBank.rows.forEach((r) => add(r.bank_account_id, Number(r.amt || 0)));
      trOut.rows.forEach((r) => add(r.bid, -Number(r.amt || 0)));
      trIn.rows.forEach((r) => add(r.bid, Number(r.amt || 0)));
      dieselBank.rows.forEach((r) => add(r.bank_account_id, -Number(r.amt || 0)));
      matBank.rows.forEach((r) =>
        add(r.bank_account_id, r.movement_type === 'Sale' ? Number(r.amt || 0) : -Number(r.amt || 0))
      );
      bsBank.rows.forEach((r) => add(r.bank_account_id, Number(r.amt || 0)));
      bpBank.rows.forEach((r) => add(r.bank_account_id, -Number(r.amt || 0)));
      maintBank.rows.forEach((r) => add(r.bank_account_id, -Number(r.amt || 0)));

      const bankAccounts = banksRes.rows.map((b) => ({
        ...b,
        balance: balMap.get(String(b.id)) || 0,
      }));
      return NextResponse.json({ bankAccounts });
    }

    if (type === 'materials') {
      const matRes = await client.execute(`SELECT * FROM materials ORDER BY name ASC`);
      const movRes = await client.execute(`
        SELECT material_id,
               SUM(CASE WHEN movement_type = 'Purchase' THEN quantity ELSE 0 END) as purchased_qty,
               SUM(CASE WHEN movement_type IN ('Sale','ProjectUse','FactoryUse') THEN quantity ELSE 0 END) as out_qty
        FROM material_movements GROUP BY material_id
      `);
      const movMap = new Map(movRes.rows.map((r) => [String(r.material_id), r]));
      const materials = matRes.rows.map((m) => {
        const mv = movMap.get(String(m.id));
        const inQty = roundMoney(Number(mv?.purchased_qty || 0));
        const outQty = roundMoney(Number(mv?.out_qty || 0));
        return {
          ...m,
          purchasedQty: inQty,
          outQty,
          stockQty: roundMoney(inQty - outQty),
        };
      });
      return NextResponse.json({ materials });
    }

    return NextResponse.json({ error: 'Unknown party/master type.' }, { status: 400 });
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
    const { entityType } = body;
    const id = body.id || uuidv4();
    const now = new Date().toISOString();

    if (entityType === 'vehicle') {
      await client.execute({
        sql: `INSERT INTO vehicles (id, registration_no, vehicle_type, ownership, owner_id, assigned_driver_id, capacity_tons, default_hire_rate, status, notes, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          String(body.registrationNo || '').trim(),
          String(body.vehicleType || 'Dumper'),
          String(body.ownership || 'Own'),
          body.ownerId || null,
          body.assignedDriverId || null,
          Number(body.capacityTons || 0),
          Number(body.defaultHireRate || 0),
          String(body.status || 'Active'),
          String(body.notes || ''),
          now,
          now,
        ],
      });
    } else if (entityType === 'driver') {
      await client.execute({
        sql: `INSERT INTO drivers (id, name, cnic, phone, address, monthly_salary, per_trip_rate, is_active, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)`,
        args: [
          id,
          String(body.name || '').trim(),
          String(body.cnic || ''),
          String(body.phone || ''),
          String(body.address || ''),
          Number(body.monthlySalary || 0),
          Number(body.perTripRate || 0),
          now,
          now,
        ],
      });
    } else if (entityType === 'vehicle_owner') {
      await client.execute({
        sql: `INSERT INTO vehicle_owners (id, name, phone, cnic, address, notes, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          String(body.name || '').trim(),
          String(body.phone || ''),
          String(body.cnic || ''),
          String(body.address || ''),
          String(body.notes || ''),
          now,
          now,
        ],
      });
    } else if (entityType === 'supplier') {
      await client.execute({
        sql: `INSERT INTO suppliers (id, name, phone, category, address, notes, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          String(body.name || '').trim(),
          String(body.phone || ''),
          String(body.category || 'General'),
          String(body.address || ''),
          String(body.notes || ''),
          now,
          now,
        ],
      });
    } else if (entityType === 'project') {
      await client.execute({
        sql: `INSERT INTO projects (id, name, client_name, client_customer_id, location, road_length_km, contract_amount, start_date, end_date, status, notes, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          String(body.name || '').trim(),
          String(body.clientName || '').trim(),
          body.clientCustomerId || null,
          String(body.location || ''),
          Number(body.roadLengthKm || 0),
          Number(body.contractAmount || 0),
          String(body.startDate || now.split('T')[0]),
          String(body.endDate || ''),
          String(body.status || 'Active'),
          String(body.notes || ''),
          now,
          now,
        ],
      });
    } else if (entityType === 'bank_account') {
      await client.execute({
        sql: `INSERT INTO bank_accounts (id, bank_name, account_title, account_number, branch, is_active, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, 1, ?, ?)`,
        args: [
          id,
          String(body.bankName || '').trim(),
          String(body.accountTitle || '').trim(),
          String(body.accountNumber || '').trim(),
          String(body.branch || ''),
          now,
          now,
        ],
      });
    } else if (entityType === 'material') {
      await client.execute({
        sql: `INSERT INTO materials (id, name, unit, category, default_rate, created_at)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [
          id,
          String(body.name || '').trim(),
          String(body.unit || 'Tons'),
          String(body.category || 'Aggregate'),
          Number(body.defaultRate || 0),
          now,
        ],
      });
    } else {
      return NextResponse.json({ error: 'Invalid entityType.' }, { status: 400 });
    }

    await writeAuditLog(client, {
      user,
      action: `CREATE_${String(entityType).toUpperCase()}`,
      entityType,
      entityId: id,
      details: JSON.stringify(body).slice(0, 200),
    });

    return NextResponse.json({ id, ok: true }, { status: 201 });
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
    const entityType = searchParams.get('entityType');
    const id = searchParams.get('id');
    if (!entityType || !id) {
      return NextResponse.json({ error: 'entityType and id are required.' }, { status: 400 });
    }

    const tableMap: Record<string, string> = {
      vehicle: 'vehicles',
      driver: 'drivers',
      vehicle_owner: 'vehicle_owners',
      supplier: 'suppliers',
      project: 'projects',
      bank_account: 'bank_accounts',
      material: 'materials',
    };
    const table = tableMap[entityType];
    if (!table) {
      return NextResponse.json({ error: 'Invalid entityType.' }, { status: 400 });
    }

    await client.execute({ sql: `DELETE FROM ${table} WHERE id = ?`, args: [id] });
    await writeAuditLog(client, {
      user,
      action: `DELETE_${entityType.toUpperCase()}`,
      entityType: table,
      entityId: id,
      details: `Deleted ${entityType} ${id}`,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
