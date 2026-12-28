'use client';

import React, { useEffect, useState } from 'react';
import {
  LayoutDashboard,
  ClipboardList,
  Truck,
  UserCheck,
  Route,
  Fuel,
  Layers,
  HardHat,
  Boxes,
  Users,
  UserRoundSearch,
  Building2,
  KeyRound,
  Landmark,
  Receipt,
  TrendingUp,
  BookOpen,
  BarChart3,
  ShieldCheck,
  Settings,
  DatabaseBackup,
  RefreshCw,
  Menu,
  X,
  LogOut,
  Wifi,
  WifiOff,
  ChevronLeft,
  ChevronRight,
  Printer,
} from 'lucide-react';
import {
  COMPANY_INFO,
  DEVELOPER_CREDIT,
  ROLE_PERMISSIONS,
  SIDEBAR_MODULES,
  type ModuleId,
} from '@/lib/constants';
import type { SessionUser } from '@/lib/auth';
import { flushSyncQueue, getOfflineStatus, initOfflineSqlite } from '@/lib/offline-sqlite';
import DashboardModule from './DashboardModule';
import RoznamchaModule from './RoznamchaModule';
import CustomersModule from './CustomersModule';
import WalkInsModule from './WalkInsModule';
import FleetAndOpsModule from './FleetAndOpsModule';
import ProjectsBlocksPartiesModule from './ProjectsBlocksPartiesModule';
import FinanceReportsModule from './FinanceReportsModule';
import AdminModules from './AdminModules';
import PwaInstallButton from './PwaInstallButton';

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  LayoutDashboard,
  ClipboardList,
  Truck,
  UserCheck,
  Route,
  Fuel,
  Layers,
  HardHat,
  Boxes,
  Users,
  UserRoundSearch,
  Building2,
  KeyRound,
  Landmark,
  Receipt,
  TrendingUp,
  BookOpen,
  BarChart3,
  ShieldCheck,
  Settings,
  DatabaseBackup,
  RefreshCw,
};

interface ErpShellProps {
  user: SessionUser;
  initialSettings: any;
  onLogout: () => void;
}

export default function ErpShell({ user, initialSettings, onLogout }: ErpShellProps) {
  const [activeModule, setActiveModule] = useState<ModuleId>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [settings, setSettings] = useState<any>(initialSettings);
  const [isOnline, setIsOnline] = useState(true);
  const [pendingSync, setPendingSync] = useState(0);

  const perms = ROLE_PERMISSIONS[user.role] || ROLE_PERMISSIONS.Operator;

  const logoUrl = settings?.logo_data_url || COMPANY_INFO.defaultLogoPath;
  const companyName = settings?.company_name || COMPANY_INFO.name;
  const companyLocation = settings?.location || COMPANY_INFO.location;
  const companyPhone = settings?.phone || COMPANY_INFO.phone;

  const refreshSyncBadge = async () => {
    try {
      const st = await getOfflineStatus();
      setIsOnline(st.online);
      setPendingSync(st.pendingCount + st.failedCount);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    initOfflineSqlite().then(refreshSyncBadge).catch(() => {});

    const handleOnline = async () => {
      setIsOnline(true);
      await flushSyncQueue();
      await refreshSyncBadge();
    };
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const handleSelectModule = (mod: ModuleId) => {
    setActiveModule(mod);
    setMobileMenuOpen(false);
  };

  const handleLogout = async () => {
    try {
      localStorage.removeItem('mcw_offline_user');
      await fetch('/api/auth/logout', { method: 'POST' });
    } catch {}
    onLogout();
  };

  const handlePrintA4Ledger = () => {
    const mainEl = document.querySelector('main');
    if (!mainEl) return;
    const tables = Array.from(mainEl.querySelectorAll('table'));
    if (tables.length === 0) {
      window.alert('No data table is currently displayed on this page to print.');
      return;
    }

    const existingRoot = document.getElementById('a4-ledger-print-root');
    if (existingRoot) existingRoot.remove();

    const root = document.createElement('div');
    root.id = 'a4-ledger-print-root';

    const pageTitle = SIDEBAR_MODULES.find((m) => m.id === activeModule)?.label || 'Ledger Report';

    // Build A4 Header with Logo + Company Info
    const headerHtml = `
      <div style="display:flex;align-items:center;justify-content:space-between;border-bottom:2px solid #0F2544;padding-bottom:8px;margin-bottom:12px;">
        <div style="display:flex;align-items:center;gap:12px;">
          <img src="${logoUrl}" alt="${companyName}" style="width:48px;height:48px;object-fit:contain;" />
          <div>
            <div style="font-size:16px;font-weight:900;color:#0F2544;letter-spacing:0.5px;">${companyName}</div>
            <div style="font-size:11px;color:#334155;">${companyLocation} • Phone: ${companyPhone}</div>
          </div>
        </div>
        <div style="text-align:right;">
          <div style="font-size:14px;font-weight:800;color:#0F2544;text-transform:uppercase;">${pageTitle} — A4 Ledger</div>
          <div style="font-size:10px;color:#475569;">Printed: ${new Date().toLocaleString('en-PK')}</div>
        </div>
      </div>
    `;
    root.innerHTML = headerHtml;

    // Clone ONLY tables and strip Action/Controls columns
    tables.forEach((tbl) => {
      const clone = tbl.cloneNode(true) as HTMLTableElement;
      const headerCells = Array.from(clone.querySelectorAll('thead tr th'));
      const dropIndices: number[] = [];
      headerCells.forEach((th, idx) => {
        const txt = (th.textContent || '').trim().toLowerCase();
        if (txt === 'actions' || txt === 'action' || txt === 'controls') {
          dropIndices.push(idx);
        }
      });

      if (dropIndices.length > 0) {
        clone.querySelectorAll('tr').forEach((tr) => {
          const cells = Array.from(tr.children);
          for (let i = dropIndices.length - 1; i >= 0; i--) {
            const c = cells[dropIndices[i]];
            if (c) c.remove();
          }
        });
      }

      // Remove any remaining buttons inside table cells
      clone.querySelectorAll('button').forEach((btn) => btn.remove());
      root.appendChild(clone);
    });

    // Mandatory Developer Credit Footer
    const footer = document.createElement('div');
    footer.style.cssText =
      'margin-top:14px;padding-top:6px;border-top:1px solid #94a3b8;display:flex;justify-content:space-between;font-size:10px;font-weight:700;color:#0F2544;';
    footer.innerHTML = `<span>${DEVELOPER_CREDIT.fullLine}</span><span>${companyName} • ${companyPhone}</span>`;
    root.appendChild(footer);

    document.body.appendChild(root);
    document.body.classList.add('print-a4-ledger');

    const cleanup = () => {
      document.body.classList.remove('print-a4-ledger');
      root.remove();
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    window.print();
  };

  const renderModule = () => {
    switch (activeModule) {
      case 'dashboard':
        return (
          <DashboardModule
            logoUrl={logoUrl}
            companyName={companyName}
            companyPhone={companyPhone}
            onNavigate={handleSelectModule}
          />
        );
      case 'roznamcha':
        return (
          <RoznamchaModule
            logoUrl={logoUrl}
            companyName={companyName}
            companyLocation={companyLocation}
            companyPhone={companyPhone}
            canVoid={perms.canVoidOrReverse}
            onDataChanged={refreshSyncBadge}
          />
        );
      case 'customers':
        return (
          <CustomersModule
            companyName={companyName}
            companyPhone={companyPhone}
            companyLocation={companyLocation}
            onDataChanged={refreshSyncBadge}
          />
        );
      case 'walkins':
        return (
          <WalkInsModule
            companyName={companyName}
            companyPhone={companyPhone}
            companyLocation={companyLocation}
            onDataChanged={refreshSyncBadge}
          />
        );
      case 'vehicles':
      case 'drivers':
      case 'trips':
      case 'diesel':
      case 'materials':
        return <FleetAndOpsModule mode={activeModule} onDataChanged={refreshSyncBadge} />;
      case 'projects':
      case 'blocks':
      case 'suppliers':
      case 'vehicle-owners':
        return <ProjectsBlocksPartiesModule mode={activeModule} onDataChanged={refreshSyncBadge} />;
      case 'cash-bank':
      case 'expenses':
      case 'income':
      case 'accounts':
      case 'reports':
        return (
          <FinanceReportsModule
            mode={activeModule}
            companyName={companyName}
            companyPhone={companyPhone}
            companyLocation={companyLocation}
            onDataChanged={refreshSyncBadge}
          />
        );
      case 'users':
      case 'settings':
      case 'backup':
      case 'sync':
        return (
          <AdminModules
            mode={activeModule}
            settings={settings}
            onSettingsUpdated={(s) => setSettings(s)}
          />
        );
      default:
        return null;
    }
  };

  const SidebarNav = ({ mobile = false }: { mobile?: boolean }) => (
    <div className="flex flex-col h-full bg-navy-900 text-white select-none">
      {/* Brand Header */}
      <div className="px-3.5 py-3.5 border-b border-navy-700/80 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-white p-0.5 shrink-0 shadow">
            <img src={logoUrl} alt={companyName} className="w-full h-full object-contain rounded-lg" />
          </div>
          {(!sidebarCollapsed || mobile) && (
            <div className="min-w-0">
              <div className="text-xs font-black tracking-wide text-white truncate">{companyName}</div>
              <div className="text-[10px] text-gold-400 font-semibold truncate">{companyPhone}</div>
            </div>
          )}
        </div>
        {mobile ? (
          <button
            type="button"
            onClick={() => setMobileMenuOpen(false)}
            className="p-1.5 rounded-lg hover:bg-navy-800 text-navy-200"
          >
            <X className="w-5 h-5" />
          </button>
        ) : (
          <button
            type="button"
            onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
            className="p-1.5 rounded-lg hover:bg-navy-800 text-navy-200 hidden lg:block"
            title={sidebarCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
          >
            {sidebarCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        )}
      </div>

      {/* 22 Sidebar Modules */}
      <nav className="flex-1 overflow-y-auto px-2 py-2.5 space-y-0.5">
        {SIDEBAR_MODULES.map((item) => {
          const Icon = ICON_MAP[item.icon] || LayoutDashboard;
          const active = activeModule === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelectModule(item.id)}
              title={item.label}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition ${
                active
                  ? 'bg-gold-400 text-navy-950 font-extrabold shadow-sm'
                  : 'text-navy-100 hover:bg-navy-800 hover:text-white'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-navy-950' : 'text-gold-400/90'}`} />
              {(!sidebarCollapsed || mobile) && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </nav>

      {/* Sidebar Footer */}
      {(!sidebarCollapsed || mobile) && (
        <div className="p-3 border-t border-navy-800 bg-navy-950/60 text-[10px] text-navy-200 space-y-1">
          <div className="font-bold text-gold-400 truncate">{DEVELOPER_CREDIT.name}</div>
          <div>Dev Contact: {DEVELOPER_CREDIT.phone}</div>
        </div>
      )}
    </div>
  );

  return (
    <div className="min-h-screen flex bg-slate-100 overflow-x-hidden">
      {/* Desktop / Laptop Collapsible Left Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 transition-all duration-200 sticky top-0 h-screen ${
          sidebarCollapsed ? 'w-16' : 'w-64'
        }`}
      >
        <SidebarNav />
      </aside>

      {/* Mobile Slide-Out Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-72 max-w-[85vw] h-full shadow-2xl">
            <SidebarNav mobile />
          </div>
          <div
            className="flex-1 bg-slate-900/60 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
          />
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white border-b border-slate-200 px-3 sm:px-6 py-2.5 flex items-center justify-between gap-2 shadow-xs">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-xl bg-navy-800 text-white hover:bg-navy-700"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <img src={logoUrl} alt={companyName} className="w-8 h-8 rounded-lg object-contain lg:hidden" />
            <div className="min-w-0">
              <div className="text-xs sm:text-sm font-black text-navy-900 truncate">
                {SIDEBAR_MODULES.find((m) => m.id === activeModule)?.label || 'Dashboard'}
              </div>
              <div className="text-[10px] text-slate-500 hidden sm:block">
                {companyName} • {companyPhone}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrintA4Ledger}
              className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-navy-800 hover:bg-navy-700 text-white font-bold text-xs shadow-sm transition"
              title="Print A4 Ledger (Tables Only)"
            >
              <Printer className="w-3.5 h-3.5 text-gold-400" />
              <span className="hidden sm:inline">A4 Ledger Print</span>
              <span className="sm:hidden">A4</span>
            </button>

            <PwaInstallButton compact />

            {/* Online / Offline Sync Pill */}
            <button
              type="button"
              onClick={() => handleSelectModule('sync')}
              className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                isOnline
                  ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                  : 'bg-red-50 text-red-700 border-red-200'
              }`}
            >
              {isOnline ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isOnline ? 'Online' : 'Offline'}</span>
              {pendingSync > 0 && (
                <span className="ml-1 px-1.5 py-0.2 bg-amber-500 text-white rounded-full text-[10px]">
                  {pendingSync}
                </span>
              )}
            </button>

            {/* User Badge */}
            <div className="hidden md:flex flex-col text-right leading-tight">
              <span className="text-xs font-bold text-navy-900">{user.fullName}</span>
              <span className="text-[10px] text-slate-500">{user.role}</span>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              className="p-2 rounded-xl bg-slate-100 hover:bg-red-50 text-slate-600 hover:text-red-600 transition"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Active Module Workspace */}
        <main className="flex-1 p-3 sm:p-5 lg:p-6 pb-20 lg:pb-6 max-w-[1600px] w-full mx-auto">
          {renderModule()}
        </main>

        {/* Mobile Bottom Quick Navigation Bar */}
        <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 grid grid-cols-5 py-1.5 px-1 shadow-lg">
          {(
            [
              { id: 'dashboard', label: 'Home', icon: LayoutDashboard },
              { id: 'roznamcha', label: 'Roznamcha', icon: ClipboardList },
              { id: 'customers', label: 'Customers', icon: Users },
              { id: 'cash-bank', label: 'Cash/Bank', icon: Landmark },
              { id: 'reports', label: 'Reports', icon: BarChart3 },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = activeModule === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => handleSelectModule(tab.id)}
                className={`flex flex-col items-center justify-center py-1 rounded-lg text-[10px] font-bold ${
                  active ? 'text-navy-900' : 'text-slate-400'
                }`}
              >
                <Icon className={`w-4 h-4 mb-0.5 ${active ? 'text-gold-500' : 'text-slate-400'}`} />
                {tab.label}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
