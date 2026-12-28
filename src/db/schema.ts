import { sqliteTable, text, real, integer } from 'drizzle-orm/sqlite-core';

// 1. Company Settings (logo replaceable from Settings)
export const companySettings = sqliteTable('company_settings', {
  id: text('id').primaryKey(),
  companyName: text('company_name').notNull(),
  location: text('location').notNull(),
  phone: text('phone').notNull(),
  logoDataUrl: text('logo_data_url').notNull(),
  defaultPaperWidth: text('default_paper_width').notNull().default('80mm'),
  autoPrintReceipt: integer('auto_print_receipt').notNull().default(0),
  receiptFooterNote: text('receipt_footer_note').default(''),
  updatedAt: text('updated_at').notNull(),
});

// 2. Users & Roles
export const users = sqliteTable('users', {
  id: text('id').primaryKey(),
  username: text('username').notNull().unique(),
  fullName: text('full_name').notNull(),
  phone: text('phone').default(''),
  role: text('role').notNull().default('Operator'), // Super Admin | Admin | Accountant | Manager | Operator
  passwordHash: text('password_hash').notNull(),
  isActive: integer('is_active').notNull().default(1),
  expiresAt: text('expires_at'),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// 3. Audit Logs
export const auditLogs = sqliteTable('audit_logs', {
  id: text('id').primaryKey(),
  userId: text('user_id').notNull(),
  username: text('username').notNull(),
  action: text('action').notNull(),
  entityType: text('entity_type').notNull(),
  entityId: text('entity_id').notNull(),
  details: text('details').default(''),
  createdAt: text('created_at').notNull(),
});

// 4. Vehicle Owners (NO opening balance)
export const vehicleOwners = sqliteTable('vehicle_owners', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  phone: text('phone').default(''),
  cnic: text('cnic').default(''),
  address: text('address').default(''),
  notes: text('notes').default(''),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// 5. Drivers (NO opening balance)
export const drivers = sqliteTable('drivers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  cnic: text('cnic').default(''),
  phone: text('phone').default(''),
  address: text('address').default(''),
  monthlySalary: real('monthly_salary').notNull().default(0),
  perTripRate: real('per_trip_rate').notNull().default(0),
  isActive: integer('is_active').notNull().default(1),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// 6. Vehicles (Own & Rented Dumpers)
export const vehicles = sqliteTable('vehicles', {
  id: text('id').primaryKey(),
  registrationNo: text('registration_no').notNull().unique(),
  vehicleType: text('vehicle_type').notNull().default('Dumper'),
  ownership: text('ownership').notNull().default('Own'), // Own | Rented
  ownerId: text('owner_id'),
  assignedDriverId: text('assigned_driver_id'),
  capacityTons: real('capacity_tons').notNull().default(0),
  defaultHireRate: real('default_hire_rate').notNull().default(0),
  status: text('status').notNull().default('Active'), // Active | Maintenance | Inactive
  notes: text('notes').default(''),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// 7. Vehicle Maintenance & Repairs
export const vehicleMaintenance = sqliteTable('vehicle_maintenance', {
  id: text('id').primaryKey(),
  idempotencyKey: text('idempotency_key').unique(),
  date: text('date').notNull(),
  vehicleId: text('vehicle_id').notNull(),
  category: text('category').notNull(), // Repair | Tyres | Oil Change | Spare Parts | Service
  description: text('description').notNull(),
  amount: real('amount').notNull().default(0),
  paymentMode: text('payment_mode').notNull().default('Cash'), // Cash | Bank | Credit
  bankAccountId: text('bank_account_id'),
  supplierId: text('supplier_id'),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
});

// 8. Regular Customers (NO opening balance)
export const customers = sqliteTable('customers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  phone: text('phone').default(''),
  company: text('company').default(''),
  address: text('address').default(''),
  notes: text('notes').default(''),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// 9. Suppliers (NO opening balance)
export const suppliers = sqliteTable('suppliers', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  phone: text('phone').default(''),
  category: text('category').notNull().default('General'), // Diesel | Material | Spare Parts | General
  address: text('address').default(''),
  notes: text('notes').default(''),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// 10. Road Construction Projects
export const projects = sqliteTable('projects', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  clientName: text('client_name').notNull(),
  clientCustomerId: text('client_customer_id'),
  location: text('location').default(''),
  roadLengthKm: real('road_length_km').notNull().default(0),
  contractAmount: real('contract_amount').notNull().default(0),
  startDate: text('start_date').notNull(),
  endDate: text('end_date').default(''),
  status: text('status').notNull().default('Active'), // Active | Completed | On Hold
  notes: text('notes').default(''),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// 11. Bank Accounts (NO opening balance)
export const bankAccounts = sqliteTable('bank_accounts', {
  id: text('id').primaryKey(),
  bankName: text('bank_name').notNull(),
  accountTitle: text('account_title').notNull(),
  accountNumber: text('account_number').notNull(),
  branch: text('branch').default(''),
  isActive: integer('is_active').notNull().default(1),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// 12. Materials Catalog
export const materials = sqliteTable('materials', {
  id: text('id').primaryKey(),
  name: text('name').notNull().unique(),
  unit: text('unit').notNull().default('Tons'),
  category: text('category').notNull().default('Aggregate'),
  defaultRate: real('default_rate').notNull().default(0),
  createdAt: text('created_at').notNull(),
});

// 13. Material Stock Movements (Purchases, Sales, Usage)
export const materialMovements = sqliteTable('material_movements', {
  id: text('id').primaryKey(),
  idempotencyKey: text('idempotency_key').unique(),
  date: text('date').notNull(),
  materialId: text('material_id').notNull(),
  movementType: text('movement_type').notNull(), // Purchase | Sale | ProjectUse | FactoryUse
  quantity: real('quantity').notNull().default(0),
  rate: real('rate').notNull().default(0),
  totalAmount: real('total_amount').notNull().default(0),
  amountPaid: real('amount_paid').notNull().default(0),
  paymentMethod: text('payment_method').notNull().default('Cash'),
  bankAccountId: text('bank_account_id'),
  supplierId: text('supplier_id'),
  customerId: text('customer_id'),
  projectId: text('project_id'),
  remarks: text('remarks').default(''),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
});

// 14. Diesel Records (Purchases & Vehicle Issuance)
export const dieselRecords = sqliteTable('diesel_records', {
  id: text('id').primaryKey(),
  idempotencyKey: text('idempotency_key').unique(),
  date: text('date').notNull(),
  recordType: text('record_type').notNull(), // Purchase | Issue
  supplierId: text('supplier_id'),
  vehicleId: text('vehicle_id'),
  driverId: text('driver_id'),
  projectId: text('project_id'),
  roznamchaId: text('roznamcha_id'),
  litres: real('litres').notNull().default(0),
  rate: real('rate').notNull().default(0),
  totalAmount: real('total_amount').notNull().default(0),
  amountPaid: real('amount_paid').notNull().default(0),
  paymentMethod: text('payment_method').notNull().default('Cash'),
  bankAccountId: text('bank_account_id'),
  remarks: text('remarks').default(''),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
});

// 15. Daily Roznamcha (Core Module — Trips + Billable Expenses + Cash/Credit + Regular/Walk-in)
export const roznamchaEntries = sqliteTable('roznamcha_entries', {
  id: text('id').primaryKey(),
  idempotencyKey: text('idempotency_key').unique(),
  receiptNo: text('receipt_no').notNull().unique(),
  tripNumber: text('trip_number').notNull(),
  date: text('date').notNull(),
  vehicleId: text('vehicle_id'),
  vehicleNo: text('vehicle_no').notNull(),
  vehicleOwnership: text('vehicle_ownership').notNull().default('Own'), // Own | Rented
  vehicleOwnerId: text('vehicle_owner_id'),
  ownerHireAmount: real('owner_hire_amount').notNull().default(0),
  driverId: text('driver_id'),
  driverName: text('driver_name').notNull(),
  driverWageAmount: real('driver_wage_amount').notNull().default(0),
  projectId: text('project_id'),
  projectName: text('project_name').default(''),
  loadingLocation: text('loading_location').default(''),
  unloadingLocation: text('unloading_location').default(''),
  materialName: text('material_name').notNull(),
  quantityTons: real('quantity_tons').notNull().default(0),
  rate: real('rate').notNull().default(0),
  baseTripAmount: real('base_trip_amount').notNull().default(0),
  dieselLitres: real('diesel_litres').notNull().default(0),
  dieselRate: real('diesel_rate').notNull().default(0),
  dieselExpense: real('diesel_expense').notNull().default(0),
  driverExpense: real('driver_expense').notNull().default(0),
  foodExpense: real('food_expense').notNull().default(0),
  tollTax: real('toll_tax').notNull().default(0),
  loadingUnloadingExpense: real('loading_unloading_expense').notNull().default(0),
  otherExpenses: real('other_expenses').notNull().default(0),
  expenseBillingJson: text('expense_billing_json').notNull().default('{}'),
  totalExpenses: real('total_expenses').notNull().default(0),
  totalChargeableExpenses: real('total_chargeable_expenses').notNull().default(0),
  totalInternalExpenses: real('total_internal_expenses').notNull().default(0),
  discount: real('discount').notNull().default(0),
  receiptNetTotal: real('receipt_net_total').notNull().default(0),
  customerType: text('customer_type').notNull(), // Regular | Walk-in
  customerId: text('customer_id'),
  customerName: text('customer_name').default(''),
  customerPhone: text('customer_phone').default(''),
  paymentMethod: text('payment_method').notNull(), // Cash | Credit | Bank | Mixed
  bankAccountId: text('bank_account_id'),
  cashReceived: real('cash_received').notNull().default(0),
  bankReceived: real('bank_received').notNull().default(0),
  amountReceived: real('amount_received').notNull().default(0),
  remainingDue: real('remaining_due').notNull().default(0),
  advanceAmount: real('advance_amount').notNull().default(0),
  paymentStatus: text('payment_status').notNull().default('Due'), // Due | Advance | Settled
  remarks: text('remarks').default(''),
  isReversed: integer('is_reversed').notNull().default(0),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// 16. Payment Receipts & Payouts (Customers, Walk-ins, Suppliers, Drivers, Vehicle Owners)
export const paymentReceipts = sqliteTable('payment_receipts', {
  id: text('id').primaryKey(),
  idempotencyKey: text('idempotency_key').unique(),
  voucherNo: text('voucher_no').notNull().unique(),
  date: text('date').notNull(),
  partyType: text('party_type').notNull(), // Customer | Walk-in | Supplier | Driver | VehicleOwner
  partyId: text('party_id'),
  partyName: text('party_name').notNull(),
  partyPhone: text('party_phone').default(''),
  direction: text('direction').notNull(), // Receive | Pay
  amount: real('amount').notNull().default(0),
  paymentMethod: text('payment_method').notNull().default('Cash'), // Cash | Bank
  bankAccountId: text('bank_account_id'),
  referenceReceiptId: text('reference_receipt_id'),
  remarks: text('remarks').default(''),
  isReversed: integer('is_reversed').notNull().default(0),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
});

// 17. Payment Allocations (links one payment across multiple unpaid receipts/invoices)
export const paymentAllocations = sqliteTable('payment_allocations', {
  id: text('id').primaryKey(),
  paymentId: text('payment_id').notNull(),
  targetType: text('target_type').notNull(), // Roznamcha | BlockSale
  targetId: text('target_id').notNull(),
  targetRefNo: text('target_ref_no').notNull(),
  allocatedAmount: real('allocated_amount').notNull().default(0),
  createdAt: text('created_at').notNull(),
});

// 18. Block Factory Production
export const blockProductions = sqliteTable('block_productions', {
  id: text('id').primaryKey(),
  idempotencyKey: text('idempotency_key').unique(),
  date: text('date').notNull(),
  blockType: text('block_type').notNull(), // 6-inch Solid | 8-inch Solid | Hollow | Paver | Tuff Tile
  quantityProduced: integer('quantity_produced').notNull().default(0),
  rawMaterialCost: real('raw_material_cost').notNull().default(0),
  labourCost: real('labour_cost').notNull().default(0),
  electricityCost: real('electricity_cost').notNull().default(0),
  otherCost: real('other_cost').notNull().default(0),
  totalCost: real('total_cost').notNull().default(0),
  costPerBlock: real('cost_per_block').notNull().default(0),
  paymentMethod: text('payment_method').notNull().default('Cash'),
  bankAccountId: text('bank_account_id'),
  remarks: text('remarks').default(''),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
});

// 19. Block Factory Sales
export const blockSales = sqliteTable('block_sales', {
  id: text('id').primaryKey(),
  idempotencyKey: text('idempotency_key').unique(),
  invoiceNo: text('invoice_no').notNull().unique(),
  date: text('date').notNull(),
  blockType: text('block_type').notNull(),
  quantity: integer('quantity').notNull().default(0),
  ratePerBlock: real('rate_per_block').notNull().default(0),
  deliveryCharges: real('delivery_charges').notNull().default(0),
  discount: real('discount').notNull().default(0),
  netTotal: real('net_total').notNull().default(0),
  customerType: text('customer_type').notNull(), // Regular | Walk-in
  customerId: text('customer_id'),
  customerName: text('customer_name').default(''),
  customerPhone: text('customer_phone').default(''),
  paymentMethod: text('payment_method').notNull(), // Cash | Credit | Bank
  bankAccountId: text('bank_account_id'),
  amountReceived: real('amount_received').notNull().default(0),
  remainingDue: real('remaining_due').notNull().default(0),
  advanceAmount: real('advance_amount').notNull().default(0),
  paymentStatus: text('payment_status').notNull().default('Due'),
  remarks: text('remarks').default(''),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
});

// 20. General & Project Expenses
export const expenses = sqliteTable('expenses', {
  id: text('id').primaryKey(),
  idempotencyKey: text('idempotency_key').unique(),
  date: text('date').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull(),
  amount: real('amount').notNull().default(0),
  paymentMethod: text('payment_method').notNull().default('Cash'),
  bankAccountId: text('bank_account_id'),
  projectId: text('project_id'),
  vehicleId: text('vehicle_id'),
  driverId: text('driver_id'),
  supplierId: text('supplier_id'),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
});

// 21. Other Income & Project Receipts
export const incomes = sqliteTable('incomes', {
  id: text('id').primaryKey(),
  idempotencyKey: text('idempotency_key').unique(),
  date: text('date').notNull(),
  category: text('category').notNull(),
  description: text('description').notNull(),
  amount: real('amount').notNull().default(0),
  paymentMethod: text('payment_method').notNull().default('Cash'),
  bankAccountId: text('bank_account_id'),
  projectId: text('project_id'),
  customerId: text('customer_id'),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
});

// 22. Cash <-> Bank Transfers (Not Income!)
export const cashBankTransfers = sqliteTable('cash_bank_transfers', {
  id: text('id').primaryKey(),
  idempotencyKey: text('idempotency_key').unique(),
  date: text('date').notNull(),
  transferType: text('transfer_type').notNull(), // CashToBank | BankToCash | BankToBank
  fromBankAccountId: text('from_bank_account_id'),
  toBankAccountId: text('to_bank_account_id'),
  amount: real('amount').notNull().default(0),
  remarks: text('remarks').default(''),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
});

// 23. Chart of Accounts
export const accounts = sqliteTable('accounts', {
  code: text('code').primaryKey(),
  name: text('name').notNull(),
  type: text('type').notNull(), // Asset | Liability | Equity | Income | Expense
});

// 24. Double-Entry Journal Entries
export const journalEntries = sqliteTable('journal_entries', {
  id: text('id').primaryKey(),
  date: text('date').notNull(),
  referenceType: text('reference_type').notNull(),
  referenceId: text('reference_id').notNull(),
  description: text('description').notNull(),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
});

// 25. Double-Entry Journal Lines
export const journalLines = sqliteTable('journal_lines', {
  id: text('id').primaryKey(),
  journalEntryId: text('journal_entry_id').notNull(),
  accountCode: text('account_code').notNull(),
  debit: real('debit').notNull().default(0),
  credit: real('credit').notNull().default(0),
  memo: text('memo').default(''),
});

// 26. Backup & Sync History Logs
export const backupLogs = sqliteTable('backup_logs', {
  id: text('id').primaryKey(),
  backupType: text('backup_type').notNull(), // Manual | Automatic | Restore | OnlineSnapshot
  recordCount: integer('record_count').notNull().default(0),
  checksum: text('checksum').notNull(),
  createdBy: text('created_by').notNull(),
  createdAt: text('created_at').notNull(),
});
