'use client';

import React, { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import LoginScreen from '@/components/LoginScreen';
import ErpShell from '@/components/ErpShell';
import { COMPANY_INFO } from '@/lib/constants';
import type { SessionUser } from '@/lib/auth';
import { setPreferLocalErpEngine } from '@/lib/offline-sqlite';

class ErpErrorBoundary extends React.Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error?.message || 'Unexpected display error' };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-navy-900 text-white flex flex-col items-center justify-center p-6 text-center gap-3">
          <h1 className="text-lg font-extrabold">{COMPANY_INFO.name}</h1>
          <p className="text-xs text-navy-200 max-w-sm">{this.state.message}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="px-4 py-2 bg-gold-400 text-navy-950 font-bold text-xs rounded-xl"
          >
            Reload App
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

export default function HomePage() {
  const [user, setUser] = useState<SessionUser | null>(null);
  const [settings, setSettings] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const checkSession = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/auth/me', { cache: 'no-store' });
      const data = await res.json();
      if (data.dbMode === 'ephemeral-vercel') {
        setPreferLocalErpEngine(true);
      }
      setUser(data.user || null);
      setSettings(data.settings || null);
      if (data.user) {
        localStorage.setItem('mcw_offline_user', JSON.stringify(data.user));
      }
      if (data.settings) {
        localStorage.setItem('mcw_offline_settings', JSON.stringify(data.settings));
      }
    } catch {
      // Offline startup: restore cached user & settings so PWA opens cleanly with zero internet
      try {
        const cachedUser = localStorage.getItem('mcw_offline_user');
        const cachedSettings = localStorage.getItem('mcw_offline_settings');
        if (cachedUser) {
          const parsed = JSON.parse(cachedUser);
          if (!parsed.expiresAt || Date.now() <= Date.parse(parsed.expiresAt)) {
            setUser(parsed);
          } else {
            localStorage.removeItem('mcw_offline_user');
          }
        }
        if (cachedSettings) setSettings(JSON.parse(cachedSettings));
      } catch {
        setUser(null);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    checkSession();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen bg-navy-900 flex flex-col items-center justify-center text-white gap-3">
        <Loader2 className="w-8 h-8 animate-spin text-gold-400" />
        <p className="text-xs font-bold tracking-widest uppercase text-gold-300">
          Loading {COMPANY_INFO.name} ERP...
        </p>
      </div>
    );
  }

  if (!user) {
    return (
      <ErpErrorBoundary>
        <LoginScreen
          logoUrl={settings?.logo_data_url || COMPANY_INFO.defaultLogoPath}
          companyName={settings?.company_name || COMPANY_INFO.name}
          companyPhone={settings?.phone || COMPANY_INFO.phone}
          companyLocation={settings?.location || COMPANY_INFO.location}
          onLoginSuccess={(u) => setUser(u)}
        />
      </ErpErrorBoundary>
    );
  }

  return (
    <ErpErrorBoundary>
      <ErpShell
        user={user}
        initialSettings={settings}
        onLogout={() => setUser(null)}
      />
    </ErpErrorBoundary>
  );
}
