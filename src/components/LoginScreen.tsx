'use client';

import React, { useState } from 'react';
import { Lock, User, ShieldCheck, AlertCircle, Loader2, Phone, MapPin } from 'lucide-react';
import { COMPANY_INFO, DEVELOPER_CREDIT } from '@/lib/constants';
import type { SessionUser } from '@/lib/auth';
import PwaInstallButton from './PwaInstallButton';

interface LoginScreenProps {
  logoUrl: string;
  companyName: string;
  companyPhone: string;
  companyLocation: string;
  onLoginSuccess: (user: SessionUser) => void;
}

export default function LoginScreen({
  logoUrl,
  companyName,
  companyPhone,
  companyLocation,
  onLoginSuccess,
}: LoginScreenProps) {
  const [username, setUsername] = useState('admin');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Login failed. Please check credentials.');
        return;
      }
      try {
        localStorage.setItem('mcw_offline_user', JSON.stringify(data.user));
      } catch {}
      onLoginSuccess(data.user);
    } catch {
      // Offline login fallback so installed PWA works with zero internet!
      if (username.trim().toLowerCase() === 'admin' && password === 'Admin@123') {
        const offlineAdmin: SessionUser = {
          id: 'offline-admin',
          username: 'admin',
          fullName: 'Super Administrator (Offline)',
          role: 'Super Admin',
        };
        try {
          localStorage.setItem('mcw_offline_user', JSON.stringify(offlineAdmin));
        } catch {}
        onLoginSuccess(offlineAdmin);
        return;
      }
      const cachedRaw = typeof window !== 'undefined' ? localStorage.getItem('mcw_offline_user') : null;
      if (cachedRaw) {
        const cachedUser = JSON.parse(cachedRaw) as SessionUser;
        if (cachedUser.username.toLowerCase() === username.trim().toLowerCase()) {
          if (cachedUser.expiresAt && Date.now() > Date.parse(cachedUser.expiresAt)) {
            setError('Your 1-month trial access has expired. Contact Roonjha Developers (03152914836) to renew.');
            return;
          }
          onLoginSuccess(cachedUser);
          return;
        }
      }
      setError('Offline mode: use default admin / Admin@123 or a previously signed-in account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 flex flex-col justify-center items-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl overflow-hidden border border-gold-400/30">
        {/* Top Navy Brand Header */}
        <div className="bg-navy-800 px-6 py-7 text-center relative overflow-hidden">
          <div className="absolute inset-x-0 bottom-0 h-1 bg-gradient-to-r from-gold-500 via-gold-300 to-gold-500" />
          <div className="mx-auto w-24 h-24 rounded-2xl bg-white p-1.5 shadow-lg mb-3 flex items-center justify-center">
            <img
              src={logoUrl || COMPANY_INFO.defaultLogoPath}
              alt={companyName}
              className="w-full h-full object-contain rounded-xl"
            />
          </div>
          <h1 className="text-xl font-extrabold text-white tracking-wide">
            {companyName || COMPANY_INFO.name}
          </h1>
          <div className="mt-1.5 flex items-center justify-center gap-3 text-xs text-navy-200 flex-wrap">
            <span className="inline-flex items-center gap-1">
              <MapPin className="w-3.5 h-3.5 text-gold-400" />
              {companyLocation || COMPANY_INFO.location}
            </span>
            <span className="inline-flex items-center gap-1">
              <Phone className="w-3.5 h-3.5 text-gold-400" />
              {companyPhone || COMPANY_INFO.phone}
            </span>
          </div>
          <p className="mt-2 text-[11px] font-semibold uppercase tracking-widest text-gold-400">
            Construction • Dumper Fleet • Road Projects • Block Factory ERP
          </p>
        </div>

        {/* Login Form */}
        <form onSubmit={handleSubmit} className="p-6 space-y-4">
          {error && (
            <div className="flex items-start gap-2.5 bg-red-50 border border-red-200 text-red-700 text-sm px-3.5 py-2.5 rounded-xl">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Username
            </label>
            <div className="relative">
              <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                required
                autoComplete="username"
                placeholder="Enter username"
                className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-navy-600 focus:border-navy-600"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase tracking-wider mb-1.5">
              Password
            </label>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
                placeholder="Enter password"
                className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-navy-600 focus:border-navy-600"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-navy-800 hover:bg-navy-700 text-white font-bold text-sm rounded-xl shadow-md transition flex items-center justify-center gap-2 disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4 text-gold-400" />}
            {loading ? 'Signing In...' : 'Sign In to ERP'}
          </button>

          <div className="bg-slate-50 border border-slate-200 rounded-xl p-3 text-center text-xs text-slate-600 space-y-2">
            <div className="text-[11px] text-slate-500">
              Authorized Access Only • Offline-First PWA
            </div>
            <div className="flex justify-center">
              <PwaInstallButton />
            </div>
          </div>
        </form>

        {/* Mandatory Developer Credit */}
        <div className="bg-slate-50 border-t border-slate-200 px-6 py-3 text-center">
          <p className="text-[11px] font-semibold text-navy-800">{DEVELOPER_CREDIT.fullLine}</p>
        </div>
      </div>
    </div>
  );
}
