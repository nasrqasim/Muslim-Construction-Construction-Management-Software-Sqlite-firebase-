import { NextResponse } from 'next/server';
import { ensureDatabaseInitialized, getLibsqlClient } from '@/db';
import { requireAuth } from '@/lib/auth';
import { getTrialBalanceAndStatements } from '@/lib/erp-engine';
import { roundMoney } from '@/lib/calculations';
import { handleApiError } from '@/lib/api-helpers';

export async function GET(req: Request) {
  try {
    await requireAuth();
    await ensureDatabaseInitialized();
    const client = getLibsqlClient();
    const { searchParams } = new URL(req.url);
    const type = searchParams.get('type') || 'dashboard';
    const fromDate = searchParams.get('fromDate') || undefined;
    const toDate = searchParams.get('toDate') || undefined;

    if (type === 'dashboard') {
      const today = new Date().toISOString().split('T')[0];
      const [
        todayRz,
        allRz,
        walkInDue,
        statements,
        recentRz,
        dailyTrend,
        vehCount,
        custCount,
      ] = await Promise.all([
        client.execute({
          sql: `SELECT COUNT(*) as trips, COALESCE(SUM(receipt_net_total), 0) as billed,
                       COALESCE(SUM(total_expenses), 0) as expenses, COALESCE(SUM(amount_received), 0) as collected,
                       COALESCE(SUM(remaining_due), 0) as due
                FROM roznamcha_entries WHERE is_reversed = 0 AND date = ?`,
          args: [today],
        }),
        client.execute(
          `SELECT COUNT(*) as trips, COALESCE(SUM(receipt_net_total), 0) as billed,
                  COALESCE(SUM(total_expenses), 0) as expenses, COALESCE(SUM(remaining_due), 0) as due,
                  COALESCE(SUM(advance_amount), 0) as advance
           FROM roznamcha_entries WHERE is_reversed = 0`
        ),
        client.execute(
          `SELECT COUNT(*) as cnt, COALESCE(SUM(remaining_due), 0) as total_due
           FROM roznamcha_entries WHERE is_reversed = 0 AND customer_type = 'Walk-in' AND remaining_due > 0`
        ),
        getTrialBalanceAndStatements(),
        client.execute(
          `SELECT * FROM roznamcha_entries WHERE is_reversed = 0 ORDER BY date DESC, created_at DESC LIMIT 8`
        ),
        client.execute(
          `SELECT date, COUNT(*) as trips, COALESCE(SUM(receipt_net_total), 0) as revenue, COALESCE(SUM(total_expenses), 0) as expenses
           FROM roznamcha_entries WHERE is_reversed = 0
           GROUP BY date ORDER BY date DESC LIMIT 14`
        ),
        client.execute(`SELECT COUNT(*) as cnt FROM vehicles`),
        client.execute(`SELECT COUNT(*) as cnt FROM customers`),
      ]);

      const receivableBalance =
        (statements.trialBalance.find((a) => a.code === '1100')?.balance || 0) +
        (statements.trialBalance.find((a) => a.code === '1110')?.balance || 0);
      const advanceLiability = statements.trialBalance.find((a) => a.code === '2100')?.balance || 0;
      const payablesTotal =
        (statements.trialBalance.find((a) => a.code === '2000')?.balance || 0) +
        (statements.trialBalance.find((a) => a.code === '2010')?.balance || 0) +
        (statements.trialBalance.find((a) => a.code === '2020')?.balance || 0);

      return NextResponse.json({
        today: todayRz.rows[0],
        totals: allRz.rows[0],
        walkInOutstanding: walkInDue.rows[0],
        cashBalance: statements.cashBalance,
        bankBalance: statements.bankBalance,
        receivableBalance: roundMoney(receivableBalance),
        advanceLiability: roundMoney(advanceLiability),
        payablesTotal: roundMoney(payablesTotal),
        netProfit: statements.profitAndLoss.netProfit,
        totalIncome: statements.profitAndLoss.totalIncome,
        totalExpense: statements.profitAndLoss.totalExpense,
        vehicleCount: Number(vehCount.rows[0]?.cnt || 0),
        customerCount: Number(custCount.rows[0]?.cnt || 0),
        recentRoznamcha: recentRz.rows,
        dailyTrend: [...dailyTrend.rows].reverse(),
      });
    }

    if (type === 'statements' || type === 'accounts') {
      const statements = await getTrialBalanceAndStatements(fromDate, toDate);
      const journalRes = await client.execute(`
        SELECT je.id, je.date, je.reference_type, je.description, je.created_by,
               jl.account_code, a.name as account_name, jl.debit, jl.credit, jl.memo
        FROM journal_entries je
        INNER JOIN journal_lines jl ON jl.journal_entry_id = je.id
        LEFT JOIN accounts a ON a.code = jl.account_code
        ORDER BY je.date DESC, je.created_at DESC LIMIT 200
      `);
      return NextResponse.json({ ...statements, recentJournalLines: journalRes.rows });
    }

    if (type === 'cashbook' || type === 'bankbook') {
      const acctCode = type === 'cashbook' ? '1000' : '1010';
      const where: string[] = ['jl.account_code = ?'];
      const args: string[] = [acctCode];
      if (fromDate) {
        where.push('je.date >= ?');
        args.push(fromDate);
      }
      if (toDate) {
        where.push('je.date <= ?');
        args.push(toDate);
      }
      const res = await client.execute({
        sql: `SELECT je.date, je.reference_type, je.description, jl.debit, jl.credit, jl.memo, je.created_by
              FROM journal_lines jl
              INNER JOIN journal_entries je ON je.id = jl.journal_entry_id
              WHERE ${where.join(' AND ')}
              ORDER BY je.date ASC, je.created_at ASC`,
        args,
      });

      let running = 0;
      const entries = res.rows.map((r) => {
        const debit = roundMoney(Number(r.debit || 0));
        const credit = roundMoney(Number(r.credit || 0));
        running = roundMoney(running + debit - credit);
        return { ...r, debit, credit, runningBalance: running };
      });
      return NextResponse.json({ entries, closingBalance: running });
    }

    if (type === 'driver_report') {
      const res = await client.execute(`
        SELECT driver_name, COUNT(*) as trips, SUM(quantity_tons) as total_tons,
               SUM(base_trip_amount) as base_income, SUM(driver_expense) as driver_expenses,
               SUM(driver_wage_amount) as wages, SUM(receipt_net_total) as total_billed
        FROM roznamcha_entries WHERE is_reversed = 0
        GROUP BY driver_name ORDER BY trips DESC
      `);
      return NextResponse.json({ rows: res.rows });
    }

    if (type === 'vehicle_report') {
      const res = await client.execute(`
        SELECT vehicle_no, vehicle_ownership, COUNT(*) as trips, SUM(quantity_tons) as total_tons,
               SUM(base_trip_amount) as base_income, SUM(total_expenses) as total_expenses,
               SUM(receipt_net_total) as total_billed, SUM(diesel_litres) as diesel_litres,
               SUM(diesel_expense) as diesel_expense
        FROM roznamcha_entries WHERE is_reversed = 0
        GROUP BY vehicle_no, vehicle_ownership ORDER BY total_billed DESC
      `);
      return NextResponse.json({ rows: res.rows });
    }

    return NextResponse.json({ error: 'Unknown report type.' }, { status: 400 });
  } catch (err) {
    return handleApiError(err);
  }
}
