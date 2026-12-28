'use client';

import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Settings,
  DatabaseBackup,
  RefreshCw,
  Upload,
  Download,
  Wifi,
  WifiOff,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { DEVELOPER_CREDIT, USER_ROLES, formatDateDisplay, todayISO } from '@/lib/constants';
import {
  erpFetch,
  exportLocalSqliteFile,
  flushSyncQueue,
  getOfflineStatus,
  getSyncQueue,
  type OfflineStatus,
  type SyncQueueItem,
} from '@/lib/offline-sqlite';

interface AdminProps {
  mode: 'users' | 'settings' | 'backup' | 'sync';
  settings: any;
  onSettingsUpdated?: (newSettings: any) => void;
}

export default function AdminModules({ mode, settings, onSettingsUpdated }: AdminProps) {
  const [users, setUsers] = useState<any[]>([]);
  const [auditLogs, setAuditLogs] = useState<any[]>([]);
  const [backupLogs, setBackupLogs] = useState<any[]>([]);
  const [dbMode, setDbMode] = useState('local-sqlite');
  const [offlineStatus, setOfflineStatus] = useState<OfflineStatus | null>(null);
  const [syncQueue, setSyncQueue] = useState<SyncQueueItem[]>([]);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  // Forms
  const [uForm, setUForm] = useState({ username: '', fullName: '', phone: '', role: 'Operator', password: '' });
  const [sForm, setSForm] = useState({
    companyName: settings?.company_name || 'MUSLIM CONSTRUCTION WINDER',
    location: settings?.location || 'Winder, Balochistan, Pakistan',
    phone: settings?.phone || '03412697993',
    logoDataUrl: settings?.logo_data_url || '/logo.svg',
    defaultPaperWidth: settings?.default_paper_width || '80mm',
  });

  const load = async () => {
    setErr('');
    try {
      if (mode === 'users') {
        const res = await erpFetch<any>('/api/users');
        setUsers(res.data.users || []);
        setAuditLogs(res.data.auditLogs || []);
      } else if (mode === 'backup') {
        const res = await erpFetch<any>('/api/backup?mode=logs');
        setBackupLogs(res.data.logs || []);
        setDbMode(res.data.dbMode || 'local-sqlite');
      } else if (mode === 'sync') {
        const [st, q] = await Promise.all([getOfflineStatus(), getSyncQueue()]);
        setOfflineStatus(st);
        setSyncQueue(q);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : 'Failed to load section');
    }
  };

  useEffect(() => {
    load();
  }, [mode]);

  const notify = (t: string) => {
    setMsg(t);
    setTimeout(() => setMsg(''), 5000);
  };

  if (mode === 'users') {
    return (
      <div className="space-y-6">
        <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
          <ShieldCheck className="w-6 h-6 text-gold-500" /> Users, Roles & Audit Logs
        </h1>
        {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-xl">{msg}</div>}
        {err && <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-4 py-2.5 rounded-xl">{err}</div>}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await erpFetch('/api/users', { method: 'POST', body: uForm, entityType: 'user' });
            setUForm({ username: '', fullName: '', phone: '', role: 'Operator', password: '' });
            notify('User created with hashed password!');
            load();
          }}
          className="bg-white p-4 rounded-2xl border border-slate-200 grid grid-cols-2 sm:grid-cols-3 gap-2.5"
        >
          <input required placeholder="Username *" value={uForm.username} onChange={(e) => setUForm({ ...uForm, username: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
          <input required placeholder="Full Name *" value={uForm.fullName} onChange={(e) => setUForm({ ...uForm, fullName: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
          <input placeholder="Phone" value={uForm.phone} onChange={(e) => setUForm({ ...uForm, phone: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
          <select value={uForm.role} onChange={(e) => setUForm({ ...uForm, role: e.target.value })} className="px-3 py-2 text-xs border rounded-xl font-bold">
            {USER_ROLES.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
          <input type="password" required placeholder="Password *" value={uForm.password} onChange={(e) => setUForm({ ...uForm, password: e.target.value })} className="px-3 py-2 text-xs border rounded-xl" />
          <button type="submit" className="px-4 py-2 bg-navy-800 text-white text-xs font-bold rounded-xl">Create User</button>
        </form>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b font-bold text-sm text-navy-900">Active ERP Users ({users.length})</div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
                <tr><th className="px-3 py-2">Username</th><th className="px-3 py-2">Full Name</th><th className="px-3 py-2">Role</th><th className="px-3 py-2">Access / Trial Expiry</th><th className="px-3 py-2 text-right">Controls</th></tr>
              </thead>
              <tbody className="divide-y">
                {users.map((u) => {
                  const isExpired = u.expires_at && Date.now() > Date.parse(u.expires_at);
                  return (
                    <tr key={u.id}>
                      <td className="px-3 py-2 font-mono font-bold">{u.username}</td>
                      <td className="px-3 py-2">{u.full_name}</td>
                      <td className="px-3 py-2 font-bold text-navy-800">{u.role}</td>
                      <td className="px-3 py-2">
                        {u.expires_at ? (
                          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${isExpired ? 'bg-red-100 text-red-700' : 'bg-amber-100 text-amber-800'}`}>
                            {isExpired ? 'EXPIRED' : `Trial until ${formatDateDisplay(u.expires_at)}`}
                          </span>
                        ) : (
                          <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">Permanent</span>
                        )}
                      </td>
                      <td className="px-3 py-2 text-right whitespace-nowrap">
                        {u.username !== 'admin' && (
                          <div className="inline-flex gap-1">
                            <button
                              type="button"
                              onClick={async () => {
                                const next30 = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
                                await erpFetch('/api/users', { method: 'PATCH', body: { id: u.id, expiresAt: next30, isActive: true } });
                                notify(`Extended ${u.username} trial by +30 days!`);
                                load();
                              }}
                              className="px-2 py-1 bg-amber-100 hover:bg-amber-200 text-amber-900 text-[10px] font-bold rounded-lg"
                            >
                              +30 Days
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await erpFetch('/api/users', { method: 'PATCH', body: { id: u.id, expiresAt: null, isActive: true } });
                                notify(`Granted permanent access to ${u.username}!`);
                                load();
                              }}
                              className="px-2 py-1 bg-emerald-100 hover:bg-emerald-200 text-emerald-800 text-[10px] font-bold rounded-lg"
                            >
                              Permanent
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                await erpFetch('/api/users', { method: 'PATCH', body: { id: u.id, expiresAt: new Date(Date.now() - 1000).toISOString() } });
                                notify(`Locked ${u.username} immediately!`);
                                load();
                              }}
                              className="px-2 py-1 bg-red-100 hover:bg-red-200 text-red-700 text-[10px] font-bold rounded-lg"
                            >
                              Lock
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b font-bold text-sm text-navy-900">Security & Financial Audit Trail</div>
          <div className="overflow-x-auto max-h-72">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b sticky top-0">
                <tr><th className="px-3 py-2">Time</th><th className="px-3 py-2">User</th><th className="px-3 py-2">Action</th><th className="px-3 py-2">Details</th></tr>
              </thead>
              <tbody className="divide-y">
                {auditLogs.map((a) => (
                  <tr key={a.id}>
                    <td className="px-3 py-2 whitespace-nowrap text-slate-500">{new Date(a.created_at).toLocaleString('en-PK')}</td>
                    <td className="px-3 py-2 font-bold">{a.username}</td>
                    <td className="px-3 py-2 font-mono text-[11px]">{a.action}</td>
                    <td className="px-3 py-2 text-slate-600">{a.details}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  if (mode === 'settings') {
    const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setSForm((prev) => ({ ...prev, logoDataUrl: reader.result as string }));
        }
      };
      reader.readAsDataURL(file);
    };

    return (
      <div className="space-y-6 max-w-2xl">
        <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
          <Settings className="w-6 h-6 text-gold-500" /> Company Branding & Settings
        </h1>
        {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-xl flex items-center gap-2"><CheckCircle2 className="w-4 h-4" /> {msg}</div>}

        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const res = await erpFetch<any>('/api/settings', { method: 'PUT', body: sForm, entityType: 'settings' });
            if (res.data?.settings) onSettingsUpdated?.(res.data.settings);
            notify('Company branding & settings updated!');
          }}
          className="bg-white p-5 rounded-2xl border border-slate-200 space-y-4"
        >
          <div className="flex items-center gap-4">
            <img src={sForm.logoDataUrl} alt="Company Logo" className="w-20 h-20 rounded-2xl border p-1 object-contain bg-slate-50" />
            <div>
              <label className="inline-flex items-center gap-1.5 px-3 py-2 bg-navy-50 hover:bg-navy-100 text-navy-800 text-xs font-bold rounded-xl cursor-pointer">
                <Upload className="w-4 h-4" /> Replace Company Logo
                <input type="file" accept="image/*" onChange={handleLogoUpload} className="hidden" />
              </label>
              <p className="text-[11px] text-slate-500 mt-1">Updates logo on Login, Sidebar, Dashboard, Thermal Receipts & PDFs.</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Company Name</label>
              <input value={sForm.companyName} onChange={(e) => setSForm({ ...sForm, companyName: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-xl font-bold" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Company Phone</label>
              <input value={sForm.phone} onChange={(e) => setSForm({ ...sForm, phone: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-xl" />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-bold text-slate-600 mb-1">Location</label>
              <input value={sForm.location} onChange={(e) => setSForm({ ...sForm, location: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-xl" />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">Default Thermal Paper Width</label>
              <select value={sForm.defaultPaperWidth} onChange={(e) => setSForm({ ...sForm, defaultPaperWidth: e.target.value })} className="w-full px-3 py-2 text-sm border rounded-xl">
                <option value="80mm">80mm Thermal</option>
                <option value="58mm">58mm Thermal</option>
                <option value="A4">A4 Invoice</option>
              </select>
            </div>
          </div>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-xs text-slate-600">
            <strong>Mandatory Developer Credit (Locked on Receipts & Reports):</strong>
            <div className="font-bold text-navy-900 mt-0.5">{DEVELOPER_CREDIT.fullLine}</div>
          </div>

          <button type="submit" className="px-5 py-2.5 bg-navy-800 text-white text-xs font-bold rounded-xl">Save Settings</button>
        </form>
      </div>
    );
  }

  if (mode === 'backup') {
    const handleDownloadOnlineBackup = async () => {
      const res = await erpFetch<any>('/api/backup?mode=export');
      const blob = new Blob([JSON.stringify(res.data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `MCW-ERP-Verified-Backup-${todayISO()}.json`;
      a.click();
      URL.revokeObjectURL(url);
      notify(`Verified backup exported (${res.data.totalRecords} records, SHA-256 validated)!`);
      load();
    };

    const handleDownloadLocalSqlite = async () => {
      const bytes = await exportLocalSqliteFile();
      const blob = new Blob([bytes as unknown as BlobPart], { type: 'application/x-sqlite3' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `MCW-Local-OPFS-${todayISO()}.sqlite`;
      a.click();
      URL.revokeObjectURL(url);
      notify('Local OPFS SQLite binary (.sqlite) downloaded!');
    };

    const handleRestore = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const json = JSON.parse(text);
        const res = await erpFetch<any>('/api/backup', { method: 'POST', body: json, entityType: 'restore' });
        notify(`Backup checksum verified & restored ${res.data.restoredCount} records!`);
        load();
      } catch (ex) {
        setErr(ex instanceof Error ? ex.message : 'Backup restore failed validation.');
      }
    };

    return (
      <div className="space-y-6">
        <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
          <DatabaseBackup className="w-6 h-6 text-gold-500" /> Backup & Restore
        </h1>
        {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-xl">{msg}</div>}
        {err && <div className="bg-red-50 border border-red-200 text-red-700 text-xs px-4 py-2.5 rounded-xl flex items-center gap-2"><AlertTriangle className="w-4 h-4" /> {err}</div>}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
            <div className="font-bold text-sm text-navy-900">1. Online / Master DB Backup</div>
            <p className="text-xs text-slate-500">Exports all tables with SHA-256 integrity checksum. Active DB: <strong>{dbMode}</strong></p>
            <button type="button" onClick={handleDownloadOnlineBackup} className="w-full py-2.5 bg-navy-800 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5">
              <Download className="w-4 h-4 text-gold-400" /> Download Verified JSON Backup
            </button>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
            <div className="font-bold text-sm text-navy-900">2. Local SQLite OPFS Backup</div>
            <p className="text-xs text-slate-500">Exports your browser&apos;s local offline SQLite WASM `.sqlite` database file.</p>
            <button type="button" onClick={handleDownloadLocalSqlite} className="w-full py-2.5 bg-gold-500 text-navy-950 text-xs font-bold rounded-xl flex items-center justify-center gap-1.5">
              <Download className="w-4 h-4" /> Download Local .sqlite
            </button>
          </div>
          <div className="bg-white p-5 rounded-2xl border border-slate-200 space-y-3">
            <div className="font-bold text-sm text-navy-900">3. Validated Restore</div>
            <p className="text-xs text-slate-500">Verifies SHA-256 checksum before restoring so corrupted files never overwrite valid data.</p>
            <label className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer">
              <Upload className="w-4 h-4" /> Upload & Validate Backup
              <input type="file" accept=".json" onChange={handleRestore} className="hidden" />
            </label>
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
          <div className="px-4 py-3 bg-slate-50 border-b font-bold text-sm text-navy-900">Backup & Recovery History</div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-slate-50 text-slate-600 font-bold uppercase border-b">
                <tr><th className="px-3 py-2">Date</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Records</th><th className="px-3 py-2">SHA-256 Checksum</th><th className="px-3 py-2">By</th></tr>
              </thead>
              <tbody className="divide-y">
                {backupLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="px-3 py-2">{formatDateDisplay(l.created_at)}</td>
                    <td className="px-3 py-2 font-bold">{l.backup_type}</td>
                    <td className="px-3 py-2">{l.record_count}</td>
                    <td className="px-3 py-2 font-mono text-[10px]">{String(l.checksum).slice(0, 24)}...</td>
                    <td className="px-3 py-2">{l.created_by}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    );
  }

  // Sync Status Module
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <h1 className="text-xl sm:text-2xl font-extrabold text-navy-900 flex items-center gap-2">
          <RefreshCw className="w-6 h-6 text-gold-500" /> Offline SQLite & Multi-Computer Sync Status
        </h1>
        <button
          type="button"
          onClick={async () => {
            const res = await flushSyncQueue();
            notify(`Sync complete: ${res.synced} synced, ${res.failed} failed.`);
            load();
          }}
          className="px-4 py-2 bg-navy-800 text-white text-xs font-bold rounded-xl inline-flex items-center gap-1.5"
        >
          <RefreshCw className="w-4 h-4 text-gold-400" /> Sync Now
        </button>
      </div>
      {msg && <div className="bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs px-4 py-2.5 rounded-xl">{msg}</div>}

      <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
        <div className="bg-white p-4 rounded-2xl border">
          <div className="text-xs text-slate-500">Network State</div>
          <div className={`text-lg font-black mt-1 flex items-center gap-1.5 ${offlineStatus?.online ? 'text-emerald-700' : 'text-red-600'}`}>
            {offlineStatus?.online ? <Wifi className="w-5 h-5" /> : <WifiOff className="w-5 h-5" />}
            {offlineStatus?.online ? 'Online' : 'Offline Mode'}
          </div>
        </div>
        <div className="bg-white p-4 rounded-2xl border">
          <div className="text-xs text-slate-500">Local SQLite WASM Storage</div>
          <div className="text-lg font-black text-navy-900 mt-1">{offlineStatus?.storageBackend || 'OPFS'}</div>
          <div className="text-[11px] text-slate-400">{offlineStatus?.localSnapshotSizeKB || 0} KB persisted</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border">
          <div className="text-xs text-slate-500">Pending Sync Queue</div>
          <div className="text-lg font-black text-amber-700 mt-1">{offlineStatus?.pendingCount || 0} pending / {offlineStatus?.failedCount || 0} failed</div>
        </div>
        <div className="bg-white p-4 rounded-2xl border">
          <div className="text-xs text-slate-500">Last Synced</div>
          <div className="text-sm font-bold text-navy-900 mt-1">
            {offlineStatus?.lastSyncedAt ? new Date(offlineStatus.lastSyncedAt).toLocaleString('en-PK') : 'Live / Up-to-date'}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
        <div className="px-4 py-3 bg-slate-50 border-b font-bold text-sm text-navy-900">IndexedDB Offline Sync Queue ({syncQueue.length})</div>
        <div className="p-4 text-xs text-slate-500">
          {syncQueue.length === 0 ? (
            'All offline mutations are synchronized with the central database. No duplicate transactions.'
          ) : (
            <div className="space-y-2">
              {syncQueue.map((item) => (
                <div key={item.id} className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex justify-between items-center">
                  <div>
                    <div className="font-bold text-navy-900">{item.entityType} → {item.endpoint}</div>
                    <div className="text-[11px] text-slate-600">Key: {item.idempotencyKey} • Retries: {item.retries}</div>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-amber-200 text-amber-900 font-bold uppercase text-[10px]">{item.status}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
