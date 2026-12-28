export const COMPANY_INFO = {
  name: 'MUSLIM CONSTRUCTION WINDER',
  location: 'Winder, Balochistan, Pakistan',
  shortLocation: 'Winder, Balochistan',
  phone: '03412697993',
  currency: 'PKR',
  currencySymbol: 'Rs.',
  defaultLogoPath: '/logo.svg',
} as const;

export const DEVELOPER_CREDIT = {
  name: 'Roonjha Developers',
  phone: '03152914836',
  fullLine: 'Software By Roonjha Developers : 03152914836',
} as const;

export type UserRole = 'Super Admin' | 'Admin' | 'Accountant' | 'Manager' | 'Operator';

export const USER_ROLES: UserRole[] = [
  'Super Admin',
  'Admin',
  'Accountant',
  'Manager',
  'Operator',
];

export const ROLE_PERMISSIONS: Record<UserRole, {
  canManageUsers: boolean;
  canEditSettings: boolean;
  canBackupRestore: boolean;
  canVoidOrReverse: boolean;
  canManageAccounting: boolean;
  canManageOperations: boolean;
  canViewReports: boolean;
}> = {
  'Super Admin': {
    canManageUsers: true,
    canEditSettings: true,
    canBackupRestore: true,
    canVoidOrReverse: true,
    canManageAccounting: true,
    canManageOperations: true,
    canViewReports: true,
  },
  Admin: {
    canManageUsers: true,
    canEditSettings: true,
    canBackupRestore: true,
    canVoidOrReverse: true,
    canManageAccounting: true,
    canManageOperations: true,
    canViewReports: true,
  },
  Accountant: {
    canManageUsers: false,
    canEditSettings: false,
    canBackupRestore: true,
    canVoidOrReverse: true,
    canManageAccounting: true,
    canManageOperations: true,
    canViewReports: true,
  },
  Manager: {
    canManageUsers: false,
    canEditSettings: false,
    canBackupRestore: false,
    canVoidOrReverse: false,
    canManageAccounting: false,
    canManageOperations: true,
    canViewReports: true,
  },
  Operator: {
    canManageUsers: false,
    canEditSettings: false,
    canBackupRestore: false,
    canVoidOrReverse: false,
    canManageAccounting: false,
    canManageOperations: true,
    canViewReports: false,
  },
};

export type BalanceStatus = 'Advance' | 'Due' | 'Settled';
export type PaymentMethod = 'Cash' | 'Credit' | 'Bank' | 'Mixed';
export type CustomerType = 'Regular' | 'Walk-in';
export type VehicleOwnership = 'Own' | 'Rented';
export type ExpenseBillingType = 'customer_billable' | 'internal_only';

export const DEFAULT_MATERIALS = [
  { name: 'Tarcoal / Bitumen', unit: 'Tons', category: 'Road Material' },
  { name: 'Sand', unit: 'Tons', category: 'Aggregate' },
  { name: 'Crush', unit: 'Tons', category: 'Aggregate' },
  { name: 'Gravel', unit: 'Tons', category: 'Aggregate' },
  { name: 'Soil', unit: 'Tons', category: 'Earthwork' },
  { name: 'Cement', unit: 'Bags', category: 'Binder' },
] as const;

export const CHART_OF_ACCOUNTS = [
  { code: '1000', name: 'Cash in Hand', type: 'Asset' },
  { code: '1010', name: 'Bank Accounts', type: 'Asset' },
  { code: '1100', name: 'Customer Receivables', type: 'Asset' },
  { code: '1110', name: 'Walk-in Customer Receivables', type: 'Asset' },
  { code: '1200', name: 'Supplier Advances', type: 'Asset' },
  { code: '1210', name: 'Driver Advances', type: 'Asset' },
  { code: '1220', name: 'Vehicle Owner Advances', type: 'Asset' },
  { code: '1300', name: 'Diesel & Material Inventory', type: 'Asset' },
  { code: '1310', name: 'Block Factory Inventory', type: 'Asset' },
  { code: '2000', name: 'Supplier Payables', type: 'Liability' },
  { code: '2010', name: 'Vehicle Owner Payables', type: 'Liability' },
  { code: '2020', name: 'Driver Payables', type: 'Liability' },
  { code: '2100', name: 'Customer Advances', type: 'Liability' },
  { code: '3000', name: 'Owner Equity', type: 'Equity' },
  { code: '4000', name: 'Transport & Trip Revenue', type: 'Income' },
  { code: '4010', name: 'Chargeable Expense Recovery', type: 'Income' },
  { code: '4100', name: 'Block Factory Sales Revenue', type: 'Income' },
  { code: '4200', name: 'Road Project Revenue', type: 'Income' },
  { code: '4300', name: 'Material Sales & Other Income', type: 'Income' },
  { code: '5000', name: 'Diesel Expense', type: 'Expense' },
  { code: '5010', name: 'Driver Expense & Wages', type: 'Expense' },
  { code: '5020', name: 'Trip Operational Expenses', type: 'Expense' },
  { code: '5030', name: 'Vehicle Maintenance & Repair', type: 'Expense' },
  { code: '5040', name: 'Rented Vehicle Hire Expense', type: 'Expense' },
  { code: '5100', name: 'Block Factory Production Cost', type: 'Expense' },
  { code: '5200', name: 'Road Project Direct Costs', type: 'Expense' },
  { code: '5300', name: 'General & Administrative Expense', type: 'Expense' },
] as const;

export const SIDEBAR_MODULES = [
  { id: 'dashboard', label: 'Dashboard', icon: 'LayoutDashboard', group: 'Core' },
  { id: 'roznamcha', label: 'Daily Roznamcha', icon: 'ClipboardList', group: 'Core' },
  { id: 'vehicles', label: 'Vehicles', icon: 'Truck', group: 'Fleet & Operations' },
  { id: 'drivers', label: 'Drivers', icon: 'UserCheck', group: 'Fleet & Operations' },
  { id: 'trips', label: 'Trips', icon: 'Route', group: 'Fleet & Operations' },
  { id: 'diesel', label: 'Diesel', icon: 'Fuel', group: 'Fleet & Operations' },
  { id: 'materials', label: 'Materials', icon: 'Layers', group: 'Fleet & Operations' },
  { id: 'projects', label: 'Road Projects', icon: 'HardHat', group: 'Projects & Factory' },
  { id: 'blocks', label: 'Block Factory', icon: 'Boxes', group: 'Projects & Factory' },
  { id: 'customers', label: 'Customers', icon: 'Users', group: 'Parties' },
  { id: 'walkins', label: 'Walk-in Customers', icon: 'UserRoundSearch', group: 'Parties' },
  { id: 'suppliers', label: 'Suppliers', icon: 'Building2', group: 'Parties' },
  { id: 'vehicle-owners', label: 'Vehicle Owners', icon: 'KeyRound', group: 'Parties' },
  { id: 'cash-bank', label: 'Cash & Bank', icon: 'Landmark', group: 'Finance' },
  { id: 'expenses', label: 'Expenses', icon: 'Receipt', group: 'Finance' },
  { id: 'income', label: 'Income', icon: 'TrendingUp', group: 'Finance' },
  { id: 'accounts', label: 'Accounts', icon: 'BookOpen', group: 'Finance' },
  { id: 'reports', label: 'Reports', icon: 'BarChart3', group: 'Finance' },
  { id: 'users', label: 'Users', icon: 'ShieldCheck', group: 'Administration' },
  { id: 'settings', label: 'Settings', icon: 'Settings', group: 'Administration' },
  { id: 'backup', label: 'Backup & Restore', icon: 'DatabaseBackup', group: 'Administration' },
  { id: 'sync', label: 'Sync Status', icon: 'RefreshCw', group: 'Administration' },
] as const;

export type ModuleId = (typeof SIDEBAR_MODULES)[number]['id'];

export function formatPKR(amount: number | null | undefined): string {
  const num = Number(amount || 0);
  const rounded = Math.round(num * 100) / 100;
  return `Rs. ${rounded.toLocaleString('en-PK', {
    minimumFractionDigits: rounded % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatDateDisplay(isoDate: string): string {
  if (!isoDate) return '';
  const parts = isoDate.split('T')[0].split('-');
  if (parts.length === 3) {
    return `${parts[2]}-${parts[1]}-${parts[0]}`;
  }
  return isoDate;
}

export function todayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}
