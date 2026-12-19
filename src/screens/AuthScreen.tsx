import React, { useState } from 'react';
import { Eye, EyeOff, Globe, Moon, ShieldCheck, Sparkles, Sun } from 'lucide-react';
import { apiRequest } from '../api/client';
import { useApp } from '../context/AppContext';
import { LANGUAGE_LABELS } from '../i18n/translations';
import type { AuthResponse, LanguageCode } from '../types/api';

type AuthMode = 'login' | 'register' | 'reset';

export function AuthScreen() {
  const { applyAuthResponse, showToast, theme, toggleTheme, language, setLanguage, t } = useApp();
  const [mode, setMode] = useState<AuthMode>('login');
  const [loading, setLoading] = useState(false);
  const [showPass, setShowPass] = useState(false);

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [businessName, setBusinessName] = useState('');
  const [brandName, setBrandName] = useState('');
  const [gstNumber, setGstNumber] = useState('');
  const [recoveryPin, setRecoveryPin] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const handleDemo = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AuthResponse>('/api/auth/demo', {
        method: 'POST',
        skipAuth: true,
      });
      applyAuthResponse(res);
      showToast(`Signed in to ${res.user.businessName || 'Demo Shop'}`, 'success');
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    try {
      if (mode === 'login') {
        const res = await apiRequest<AuthResponse>('/api/auth/login', {
          method: 'POST',
          skipAuth: true,
          body: { email: email.trim(), password },
        });
        applyAuthResponse(res);
        showToast('Welcome back to NestStyle', 'success');
      } else if (mode === 'register') {
        const res = await apiRequest<AuthResponse>('/api/auth/register', {
          method: 'POST',
          skipAuth: true,
          body: {
            name: name.trim(),
            email: email.trim(),
            password,
            businessName: businessName.trim(),
            brandName: brandName.trim(),
            gstNumber: gstNumber.trim().toUpperCase(),
            recoveryPin: recoveryPin.trim(),
          },
        });
        applyAuthResponse(res);
        showToast('Seller workspace created', 'success');
      } else {
        await apiRequest('/api/auth/forgot-password/reset', {
          method: 'POST',
          skipAuth: true,
          body: {
            email: email.trim(),
            recoveryPin: recoveryPin.trim(),
            newPassword,
          },
        });
        showToast('Password updated. You can sign in now.', 'success');
        setMode('login');
        setPassword('');
      }
    } catch (err) {
      showToast((err as Error).message, 'error');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative min-h-screen overflow-hidden flex flex-col justify-between px-4 py-6 bg-gradient-to-br from-indigo-100 via-sky-50 to-emerald-50 dark:from-[#090D16] dark:via-[#0E172E] dark:to-[#091826] text-slate-900 dark:text-slate-100">
      {/* Subtle ambient background color accents */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-24 -left-24 w-72 h-72 rounded-full bg-indigo-400/25 dark:bg-indigo-600/20 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed top-1/3 -right-24 w-72 h-72 rounded-full bg-cyan-400/25 dark:bg-blue-500/15 blur-3xl"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-24 left-1/4 w-72 h-72 rounded-full bg-emerald-400/20 dark:bg-emerald-600/15 blur-3xl"
      />

      {/* Top utility row */}
      <div className="relative z-10 w-full max-w-md mx-auto flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Globe className="w-4 h-4 text-slate-600 dark:text-slate-400" />
          <select
            aria-label="Language"
            value={language}
            onChange={(e) => setLanguage(e.target.value as LanguageCode)}
            className="min-h-[40px] px-2.5 rounded-xl border border-indigo-200/80 dark:border-slate-800 bg-white/85 dark:bg-[#111827]/90 backdrop-blur-md text-xs font-medium focus:outline-none focus:ring-2 focus:ring-indigo-500"
          >
            {(Object.keys(LANGUAGE_LABELS) as LanguageCode[]).map((code) => (
              <option key={code} value={code}>
                {LANGUAGE_LABELS[code]}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label="Toggle theme"
          className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl border border-indigo-200/80 dark:border-slate-800 bg-white/85 dark:bg-[#111827]/90 backdrop-blur-md hover:bg-white dark:hover:bg-slate-800 transition-colors"
        >
          {theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
        </button>
      </div>

      {/* Main Auth Card */}
      <div className="relative z-10 w-full max-w-md mx-auto my-6 animate-screen-in">
        <div className="mb-6 flex items-center gap-3.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 text-white text-xl font-bold flex items-center justify-center shadow-lg shadow-indigo-600/25 shrink-0">
            N
          </div>
          <div className="min-w-0">
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
              {t.appTitle}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300 truncate">
              {t.appTagline} · Meesho / Flipkart / Amazon / Offline
            </p>
          </div>
        </div>

        <div className="bg-white/95 dark:bg-[#111827]/95 backdrop-blur-md border border-indigo-100 dark:border-slate-800 rounded-3xl p-5 shadow-xl shadow-indigo-950/5 space-y-5">
          {/* Segmented Mode Tabs */}
          {mode !== 'reset' && (
            <div className="grid grid-cols-2 gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setMode('login')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'login'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.signIn}
              </button>
              <button
                type="button"
                onClick={() => setMode('register')}
                className={`min-h-[40px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                  mode === 'register'
                    ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-600 dark:text-slate-400'
                }`}
              >
                {t.createAccount}
              </button>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {mode === 'register' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t.name}
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Rahul Verma"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      {t.businessName}
                    </label>
                    <input
                      type="text"
                      required
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="Verma Apparel"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                      {t.brandName}
                    </label>
                    <input
                      type="text"
                      value={brandName}
                      onChange={(e) => setBrandName(e.target.value)}
                      placeholder="UrbanFit"
                      className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                {t.email}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seller@yourbrand.in"
                className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
              />
            </div>

            {mode !== 'reset' && (
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {t.password}
                </label>
                <div className="relative">
                  <input
                    type={showPass ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full min-h-[44px] pl-3.5 pr-11 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPass((p) => !p)}
                    aria-label="Toggle password visibility"
                    className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                  >
                    {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>
            )}

            {mode === 'register' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t.gstNumber}
                  </label>
                  <input
                    type="text"
                    value={gstNumber}
                    onChange={(e) => setGstNumber(e.target.value)}
                    placeholder="24ABCDE1234F1Z5"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num uppercase focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t.recoveryPin}
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    value={recoveryPin}
                    onChange={(e) => setRecoveryPin(e.target.value)}
                    placeholder="4-6 digits"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </div>
            )}

            {mode === 'reset' && (
              <>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t.recoveryPin}
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    required
                    value={recoveryPin}
                    onChange={(e) => setRecoveryPin(e.target.value)}
                    placeholder="Enter PIN"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm font-mono-num focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                    {t.newPassword}
                  </label>
                  <input
                    type="password"
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="New strong password"
                    className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  />
                </div>
              </>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full min-h-[48px] rounded-xl bg-indigo-600 hover:bg-indigo-700 disabled:opacity-60 text-white text-sm font-semibold transition-colors active:scale-[0.99]"
            >
              {loading
                ? 'Please wait...'
                : mode === 'login'
                ? t.signIn
                : mode === 'register'
                ? t.createAccount
                : t.resetPassword}
            </button>
          </form>

          <div className="flex items-center justify-between text-xs pt-1">
            {mode === 'login' ? (
              <button
                type="button"
                onClick={() => setMode('reset')}
                className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline py-1"
              >
                {t.forgotPassword}
              </button>
            ) : mode === 'reset' ? (
              <button
                type="button"
                onClick={() => setMode('login')}
                className="text-indigo-600 dark:text-indigo-400 font-medium hover:underline py-1"
              >
                {t.backToLogin}
              </button>
            ) : (
              <span className="text-slate-500 dark:text-slate-400">Secured JWT session</span>
            )}
            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
              <ShieldCheck className="w-3.5 h-3.5" />
              Live Sync
            </span>
          </div>

          <div className="pt-3 border-t border-slate-200 dark:border-slate-800">
            <button
              type="button"
              onClick={handleDemo}
              disabled={loading}
              className="w-full min-h-[46px] rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold flex items-center justify-center gap-2 transition-colors"
            >
              <Sparkles className="w-4 h-4 text-indigo-500" />
              {t.demoPreview}
            </button>
          </div>
        </div>
      </div>

      <p className="text-center text-xs text-slate-500 dark:text-slate-500">
        Connected to NestStyle Live Backend
      </p>
    </div>
  );
}
