import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  apiRequest,
  getStoredToken,
  getStoredWorkspaceId,
  setStoredToken,
  setStoredWorkspaceId,
} from '../api/client';
import { TRANSLATIONS, type Translations } from '../i18n/translations';
import type { AuthResponse, LanguageCode, SharedWorkspace, UserProfile } from '../types/api';

export type TabKey = 'home' | 'stock' | 'orders' | 'returns' | 'bank' | 'more';

interface ToastMessage {
  id: number;
  text: string;
  type: 'success' | 'error' | 'info';
}

interface AppContextValue {
  token: string | null;
  user: UserProfile | null;
  workspaceUser: UserProfile | null;
  workspaceRole: string;
  canEditWorkspace: boolean;
  sharedWorkspaces: SharedWorkspace[];
  activeWorkspaceId: string | null;
  authLoading: boolean;
  theme: 'light' | 'dark';
  toggleTheme: () => void;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  t: Translations;
  activeTab: TabKey;
  setActiveTab: (tab: TabKey) => void;
  applyAuthResponse: (res: AuthResponse) => void;
  refreshMe: () => Promise<void>;
  switchWorkspace: (ownerId: string | null) => Promise<void>;
  logout: () => void;
  showToast: (text: string, type?: 'success' | 'error' | 'info') => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const THEME_KEY = 'neststyle_theme';
const LANG_KEY = 'neststyle_lang';

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [token, setToken] = useState<string | null>(() => getStoredToken());
  const [user, setUser] = useState<UserProfile | null>(null);
  const [workspaceUser, setWorkspaceUser] = useState<UserProfile | null>(null);
  const [workspaceRole, setWorkspaceRole] = useState<string>('owner');
  const [canEditWorkspace, setCanEditWorkspace] = useState<boolean>(true);
  const [sharedWorkspaces, setSharedWorkspaces] = useState<SharedWorkspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(() =>
    getStoredWorkspaceId()
  );
  const [authLoading, setAuthLoading] = useState<boolean>(() => Boolean(getStoredToken()));

  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });

  const [language, setLanguageState] = useState<LanguageCode>(() => {
    const saved = localStorage.getItem(LANG_KEY) as LanguageCode | null;
    return saved && TRANSLATIONS[saved] ? saved : 'en';
  });

  const [activeTab, setActiveTab] = useState<TabKey>('home');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem(THEME_KEY, theme);
  }, [theme]);

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'light' ? 'dark' : 'light'));
  }, []);

  const setLanguage = useCallback((lang: LanguageCode) => {
    setLanguageState(lang);
    localStorage.setItem(LANG_KEY, lang);
  }, []);

  const showToast = useCallback((text: string, type: 'success' | 'error' | 'info' = 'info') => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-2), { id, text, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3400);
  }, []);

  const logout = useCallback(() => {
    setStoredToken(null);
    setStoredWorkspaceId(null);
    setToken(null);
    setUser(null);
    setWorkspaceUser(null);
    setWorkspaceRole('owner');
    setCanEditWorkspace(true);
    setSharedWorkspaces([]);
    setActiveWorkspaceId(null);
    setActiveTab('home');
  }, []);

  const applyAuthResponse = useCallback((res: AuthResponse) => {
    setStoredToken(res.token);
    setToken(res.token);
    setUser(res.user);
    setWorkspaceUser(res.workspaceUser || res.user);
    setWorkspaceRole(res.workspaceRole || 'owner');
    setCanEditWorkspace(res.canEditWorkspace ?? true);
    setSharedWorkspaces(res.sharedWorkspaces || []);
  }, []);

  const refreshMe = useCallback(async () => {
    const currentToken = getStoredToken();
    if (!currentToken) {
      setAuthLoading(false);
      return;
    }
    try {
      const data = await apiRequest<{
        user: UserProfile;
        workspaceUser?: UserProfile;
        workspaceRole?: string;
        canEditWorkspace?: boolean;
        sharedWorkspaces?: SharedWorkspace[];
      }>('/api/auth/me');
      setUser(data.user);
      setWorkspaceUser(data.workspaceUser || data.user);
      setWorkspaceRole(data.workspaceRole || 'owner');
      setCanEditWorkspace(data.canEditWorkspace ?? true);
      setSharedWorkspaces(data.sharedWorkspaces || []);
    } catch (err) {
      if ((err as { status?: number })?.status === 401) {
        logout();
      } else {
        setStoredWorkspaceId(null);
        setActiveWorkspaceId(null);
      }
    } finally {
      setAuthLoading(false);
    }
  }, [logout]);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const switchWorkspace = useCallback(
    async (ownerId: string | null) => {
      setStoredWorkspaceId(ownerId);
      setActiveWorkspaceId(ownerId);
      await refreshMe();
      showToast(ownerId ? 'Switched shop workspace' : 'Switched to your primary shop', 'success');
    },
    [refreshMe, showToast]
  );

  const t = useMemo(() => TRANSLATIONS[language], [language]);

  const value = useMemo<AppContextValue>(
    () => ({
      token,
      user,
      workspaceUser,
      workspaceRole,
      canEditWorkspace,
      sharedWorkspaces,
      activeWorkspaceId,
      authLoading,
      theme,
      toggleTheme,
      language,
      setLanguage,
      t,
      activeTab,
      setActiveTab,
      applyAuthResponse,
      refreshMe,
      switchWorkspace,
      logout,
      showToast,
    }),
    [
      token,
      user,
      workspaceUser,
      workspaceRole,
      canEditWorkspace,
      sharedWorkspaces,
      activeWorkspaceId,
      authLoading,
      theme,
      toggleTheme,
      language,
      setLanguage,
      t,
      activeTab,
      applyAuthResponse,
      refreshMe,
      switchWorkspace,
      logout,
      showToast,
    ]
  );

  return (
    <AppContext.Provider value={value}>
      {children}
      {/* Mobile-friendly floating toast stack */}
      <div className="no-print fixed top-4 left-1/2 -translate-x-1/2 z-[100] flex flex-col gap-2 w-[calc(100%-2rem)] max-w-sm pointer-events-none">
        {toasts.map((toast) => (
          <div
            key={toast.id}
            role="status"
            className={`pointer-events-auto px-4 py-3 rounded-xl text-sm font-medium shadow-lg border backdrop-blur-md transition-all ${
              toast.type === 'error'
                ? 'bg-rose-950/95 text-rose-50 border-rose-800'
                : toast.type === 'success'
                ? 'bg-emerald-950/95 text-emerald-50 border-emerald-800'
                : 'bg-slate-900/95 text-white border-slate-700'
            }`}
          >
            {toast.text}
          </div>
        ))}
      </div>
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
