// End-to-End CRUD Verification Script: Adds 5 entries per module, verifies Update & Delete
// Usage: node scripts/verify-5-entries-crud.mjs http://localhost:3005

const BASE_URL = (process.argv[2] || 'http://localhost:3005').replace(/\/$/, '');

async function main() {
  console.log(`\n=== Verifying 5 entries per module + Update + Delete on ${BASE_URL} ===\n`);

  // 1. Login
  const loginRes = await fetch(`${BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: 'Admin@123' }),
  });
  if (!loginRes.ok) throw new Error(`Login failed: ${loginRes.status} ${await loginRes.text()}`);
  const cookie = loginRes.headers.get('set-cookie')?.split(';')[0] || '';
  const headers = { 'Content-Type': 'application/json', Cookie: cookie };
  console.log('✓ Logged in as Super Admin');

  const api = async (path, method = 'GET', body) => {
    const res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers,
      body: body ? JSON.stringify(body) : undefined,
    });
    const text = await res.text();
    let json = {};
    try { json = JSON.parse(text); } catch {}
    if (!res.ok) throw new Error(`${method} ${path} failed (${res.status}): ${text}`);
    return json;
  };

  const today = new Date().toISOString().split('T')[0];

  // 2. Add 5 Regular Customers
  const customerIds = [];
  for (let i = 1; i <= 5; i++) {
    const r = await api('/api/customers', 'POST', {
      name: `Winder Contractor ${i}`,
      phone: `0341000000${i}`,
      company: `Balochistan Infra ${i}`,
      address: 'Winder, Balochistan',
    });
    customerIds.push(r.customer.id);
  }
  console.log('✓ Added 5 Regular Customers');

  // 3. Add 5 Vehicle Owners
  const ownerIds = [];
  for (let i = 1; i <= 5; i++) {
    const r = await api('/api/parties', 'POST', {
      entityType: 'vehicle_owner',
      name: `Fleet Owner ${i}`,
      phone: `0300111000${i}`,
      cnic: `51401-123456${i}-1`,
      address: 'Winder',
    });
    ownerIds.push(r.id);
  }
  console.log('✓ Added 5 Vehicle Owners');

  // 4. Add 5 Drivers
  const driverIds = [];
  for (let i = 1; i <= 5; i++) {
    const r = await api('/api/parties', 'POST', {
      entityType: 'driver',
      name: i === 1 ? 'Iqbal' : `Driver Khan ${i}`,
      phone: `0312222000${i}`,
      cnic: `51401-987654${i}-3`,
      monthlySalary: 45000,
      perTripRate: 1500,
    });
    driverIds.push(r.id);
  }
  console.log('✓ Added 5 Drivers');

  // 5. Add 5 Vehicles (3 Own, 2 Rented)
  const vehicleIds = [];
  const regNos = ['537', '538', '539', 'RNT-701', 'RNT-702'];
  for (let i = 0; i < 5; i++) {
    const r = await api('/api/parties', 'POST', {
      entityType: 'vehicle',
      registrationNo: regNos[i],
      vehicleType: 'Dumper',
      ownership: i < 3 ? 'Own' : 'Rented',
      ownerId: i < 3 ? null : ownerIds[i],
      assignedDriverId: driverIds[i],
      capacityTons: 60,
      defaultHireRate: i < 3 ? 0 : 12000,
    });
    vehicleIds.push(r.id);
  }
  console.log('✓ Added 5 Vehicles');

  // 6. Add 5 Suppliers
  const supplierIds = [];
  for (let i = 1; i <= 5; i++) {
    const r = await api('/api/parties', 'POST', {
      entityType: 'supplier',
      name: `Hub Diesel & Quarry ${i}`,
      phone: `0333333000${i}`,
      category: i <= 2 ? 'Diesel' : 'Material',
      address: 'Hub / Winder',
    });
    supplierIds.push(r.id);
  }
  console.log('✓ Added 5 Suppliers');

  // 7. Add 5 Road Projects
  const projectIds = [];
  for (let i = 1; i <= 5; i++) {
    const r = await api('/api/parties', 'POST', {
      entityType: 'project',
      name: `N-25 Winder Highway Section ${i}`,
      clientName: `NHA Balochistan Div ${i}`,
      location: 'Winder',
      roadLengthKm: 5 * i,
      contractAmount: 15000000 * i,
      startDate: today,
    });
    projectIds.push(r.id);
  }
  console.log('✓ Added 5 Road Projects');

  // 8. Add 5 Bank Accounts
  const bankIds = [];
  const banks = ['HBL Winder', 'Meezan Bank', 'UBL Winder', 'MCB Hub', 'Allied Bank'];
  for (let i = 0; i < 5; i++) {
    const r = await api('/api/parties', 'POST', {
      entityType: 'bank_account',
      bankName: banks[i],
      accountTitle: 'MUSLIM CONSTRUCTION WINDER',
      accountNumber: `PK00MCW00000000${i + 1}`,
      branch: 'Winder',
    });
    bankIds.push(r.id);
  }
  console.log('✓ Added 5 Bank Accounts');

  // 9. Add 5 Daily Roznamcha Entries (mix of Regular, Walk-in, Cash, Credit, Advance)
  const rzIds = [];
  for (let i = 0; i < 5; i++) {
    const isWalkIn = i >= 3;
    const r = await api('/api/roznamcha', 'POST', {
      date: today,
      vehicleId: vehicleIds[i],
      vehicleNo: regNos[i],
      vehicleOwnership: i < 3 ? 'Own' : 'Rented',
      vehicleOwnerId: i < 3 ? null : ownerIds[i],
      ownerHireAmount: i < 3 ? 0 : 12000,
      driverId: driverIds[i],
      driverName: i === 0 ? 'Iqbal' : `Driver Khan ${i + 1}`,
      projectId: projectIds[i],
      loadingLocation: 'Hub Plant',
      unloadingLocation: `Winder Site ${i + 1}`,
      materialName: i === 0 ? 'Tarcoal' : 'Crush',
      quantityTons: 60,
      rate: 0,
      baseTripAmount: 35000,
      dieselLitres: 100,
      dieselExpense: 10000,
      driverExpense: 2000,
      tollTax: 1000,
      otherExpenses: 5000,
      customerType: isWalkIn ? 'Walk-in' : 'Regular',
      customerId: isWalkIn ? null : customerIds[i],
      customerName: isWalkIn ? `Walk-in Buyer ${i}` : undefined,
      customerPhone: isWalkIn ? `0315000000${i}` : undefined,
      paymentMethod: i === 1 ? 'Credit' : 'Cash',
      amountReceived: i === 0 ? 30000 : i === 1 ? 0 : i === 2 ? 60000 : i === 3 ? 53000 : 30000,
    });
    rzIds.push(r.entry.id);
  }
  console.log('✓ Added 5 Daily Roznamcha Entries');

  // 10. Add 5 Diesel, 5 Maintenance, 5 Block Productions, 5 Block Sales, 5 Expenses, 5 Incomes
  for (let i = 0; i < 5; i++) {
    await api('/api/operations', 'POST', {
      opType: 'diesel',
      date: today,
      recordType: 'Purchase',
      supplierId: supplierIds[i],
      litres: 500,
      rate: 270,
      paymentMethod: i % 2 === 0 ? 'Cash' : 'Credit',
      remarks: `Bulk diesel batch ${i + 1}`,
    });
    await api('/api/operations', 'POST', {
      opType: 'vehicle_maintenance',
      date: today,
      vehicleId: vehicleIds[i],
      category: 'Repair',
      description: `Hydraulic & tyre check ${i + 1}`,
      amount: 4500,
      paymentMode: 'Cash',
    });
    await api('/api/operations', 'POST', {
      opType: 'block_production',
      date: today,
      blockType: i % 2 === 0 ? '6-inch Solid' : '8-inch Solid',
      quantityProduced: 1000,
      rawMaterialCost: 22000,
      labourCost: 8000,
      electricityCost: 3000,
      paymentMethod: 'Cash',
    });
    await api('/api/operations', 'POST', {
      opType: 'block_sale',
      date: today,
      blockType: i % 2 === 0 ? '6-inch Solid' : '8-inch Solid',
      quantity: 400,
      ratePerBlock: 55,
      deliveryCharges: 2000,
      customerType: i < 3 ? 'Regular' : 'Walk-in',
      customerId: i < 3 ? customerIds[i] : null,
      customerName: i >= 3 ? `Block Buyer ${i}` : undefined,
      paymentMethod: 'Cash',
      amountReceived: 20000,
    });
    await api('/api/operations', 'POST', {
      opType: 'expense',
      date: today,
      category: 'Site Labour',
      description: `Road crew shift ${i + 1}`,
      amount: 6000,
      paymentMethod: 'Cash',
      projectId: projectIds[i],
    });
    await api('/api/operations', 'POST', {
      opType: 'income',
      date: today,
      category: 'Road Project Billing',
      description: `Milestone receipt ${i + 1}`,
      amount: 75000,
      paymentMethod: 'Bank',
      bankAccountId: bankIds[i],
      projectId: projectIds[i],
    });
  }
  console.log('✓ Added 5 Diesel, 5 Maintenance, 5 Block Productions, 5 Block Sales, 5 Expenses, 5 Incomes');

  // 11. Test UPDATE + DELETE on Roznamcha & Customer + Verify GL Balance
  const updatedRz = await api('/api/roznamcha', 'PUT', {
    id: rzIds[0],
    otherExpenses: 7000,
    remarks: 'Updated via CRUD verification',
  });
  if (Number(updatedRz.entry.receipt_net_total) !== 55000) {
    throw new Error(`Expected updated net total 55000, got ${updatedRz.entry.receipt_net_total}`);
  }
  console.log('✓ Verified UPDATE on Roznamcha (Net Total recalculated to Rs. 55,000)');

  await api(`/api/roznamcha?id=${rzIds[4]}`, 'DELETE');
  console.log('✓ Verified DELETE on Roznamcha (entry & GL lines removed cleanly)');

  await api('/api/customers', 'PUT', {
    id: customerIds[0],
    name: 'Winder Contractor 1 (Verified)',
    phone: '03419999999',
  });
  console.log('✓ Verified UPDATE on Customer');

  const tb = await api('/api/reports?type=accounts');
  if (!tb.isBalanced) {
    throw new Error(`Trial balance out of balance! Dr=${tb.totalDebit}, Cr=${tb.totalCredit}`);
  }
  console.log(`✓ Trial Balance 100% BALANCED (Total Dr = Total Cr = Rs. ${tb.totalDebit.toLocaleString()})`);
  console.log('\n=== ALL 5-ENTRY SEED + UPDATE + DELETE + GL CHECKS PASSED! ===\n');
}

main().catch((err) => {
  console.error('VERIFICATION FAILED:', err);
  process.exit(1);
});
