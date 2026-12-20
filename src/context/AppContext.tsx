import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useColorScheme } from 'react-native';
import {
  apiRequest,
  getStoredDashboardView,
  getStoredLanguage,
  getStoredThemePref,
  getToken,
  getWorkspaceId,
  registerWorkspaceRevokedHandler,
  setStoredDashboardView,
  setStoredLanguage,
  setStoredThemePref,
  setToken as saveToken,
  setWorkspaceId as saveWorkspaceId,
} from '../api/client';
import { TRANSLATIONS, type Translations } from '../i18n/translations';
import { DARK_COLORS, LIGHT_COLORS, type ThemeColors } from '../theme/colors';
import type {
  AuthResponse,
  LanguageCode,
  SharedWorkspace,
  UserProfile,
  WorkspaceRole,
} from '../types/api';

interface ToastState {
  message: string;
  tone: 'info' | 'success' | 'error';
}

interface AppContextValue {
  token: string | null;
  authLoading: boolean;
  user: UserProfile | null;
  workspaceUser: UserProfile | null;
  workspaceRole: WorkspaceRole;
  canEditWorkspace: boolean;
  sharedWorkspaces: SharedWorkspace[];
  activeWorkspaceId: string | null;
  theme: 'light' | 'dark';
  colors: ThemeColors;
  toggleTheme: () => void;
  language: LanguageCode;
  setLanguage: (lang: LanguageCode) => void;
  dashboardViewMode: 'simple' | 'detailed';
  setDashboardViewMode: (mode: 'simple' | 'detailed') => void;
  t: Translations;
  toast: ToastState | null;
  showToast: (message: string, tone?: 'info' | 'success' | 'error') => void;
  applyAuthResponse: (res: AuthResponse) => Promise<void>;
  refreshMe: () => Promise<void>;
  switchWorkspace: (ownerId: string | null) => Promise<void>;
  logout: () => Promise<void>;
  refreshSignal: number;
  triggerGlobalRefresh: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [token, setTokenState] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [user, setUser] = useState<UserProfile | null>(null);
  const [workspaceUser, setWorkspaceUser] = useState<UserProfile | null>(null);
  const [workspaceRole, setWorkspaceRole] = useState<WorkspaceRole>('owner');
  const [canEditWorkspace, setCanEditWorkspace] = useState<boolean>(true);
  const [sharedWorkspaces, setSharedWorkspaces] = useState<SharedWorkspace[]>([]);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string | null>(null);

  const [themeOverride, setThemeOverride] = useState<'light' | 'dark' | null>(null);
  const [language, setLanguageState] = useState<LanguageCode>('en');
  const [dashboardViewMode, setDashboardViewModeState] = useState<'simple' | 'detailed'>('simple');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [refreshSignal, setRefreshSignal] = useState(0);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const theme: 'light' | 'dark' = themeOverride ?? (systemScheme === 'dark' ? 'dark' : 'light');
  const colors = theme === 'dark' ? DARK_COLORS : LIGHT_COLORS;

  const showToast = useCallback(
    (message: string, tone: 'info' | 'success' | 'error' = 'info') => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
      setToast({ message, tone });
      toastTimerRef.current = setTimeout(() => setToast(null), 3400);
    },
    []
  );

  const toggleTheme = useCallback(() => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setThemeOverride(next);
    void setStoredThemePref(next);
  }, [theme]);

  const setLanguage = useCallback((lang: LanguageCode) => {
    setLanguageState(lang);
    void setStoredLanguage(lang);
  }, []);

  const setDashboardViewMode = useCallback((mode: 'simple' | 'detailed') => {
    setDashboardViewModeState(mode);
    void setStoredDashboardView(mode);
  }, []);

  const triggerGlobalRefresh = useCallback(() => {
    setRefreshSignal((s) => s + 1);
  }, []);

  const applyAuthPayload = useCallback((data: Omit<AuthResponse, 'token'>) => {
    const role: WorkspaceRole =
      data.workspaceRole === 'partner-read' || data.workspaceRole === 'partner-edit'
        ? data.workspaceRole
        : 'owner';
    setUser(data.user);
    setWorkspaceUser(data.workspaceUser || data.user);
    setWorkspaceRole(role);
    setCanEditWorkspace(role !== 'partner-read' && (data.canEditWorkspace ?? true));
    setSharedWorkspaces(data.sharedWorkspaces || []);
  }, []);

  const applyAuthResponse = useCallback(
    async (res: AuthResponse) => {
      await saveWorkspaceId(null);
      setActiveWorkspaceId(null);
      await saveToken(res.token);
      setTokenState(res.token);
      applyAuthPayload(res);
    },
    [applyAuthPayload]
  );

  const refreshMe = useCallback(async () => {
    const data = await apiRequest<Omit<AuthResponse, 'token'>>('/api/auth/me');
    applyAuthPayload(data);
  }, [applyAuthPayload]);

  const switchWorkspace = useCallback(
    async (ownerId: string | null) => {
      await saveWorkspaceId(ownerId);
      setActiveWorkspaceId(ownerId);
      try {
        await refreshMe();
        triggerGlobalRefresh();
        showToast(ownerId ? 'Switched to partner shop' : 'Switched to your primary shop', 'success');
      } catch (err) {
        await saveWorkspaceId(null);
        setActiveWorkspaceId(null);
        showToast((err as Error).message, 'error');
      }
    },
    [refreshMe, showToast, triggerGlobalRefresh]
  );

  const logout = useCallback(async () => {
    await saveToken(null);
    await saveWorkspaceId(null);
    setTokenState(null);
    setActiveWorkspaceId(null);
    setUser(null);
    setWorkspaceUser(null);
    setWorkspaceRole('owner');
    setCanEditWorkspace(true);
    setSharedWorkspaces([]);
  }, []);

  useEffect(() => {
    registerWorkspaceRevokedHandler(() => {
      setActiveWorkspaceId(null);
      void refreshMe().catch(() => undefined);
      triggerGlobalRefresh();
      showToast('Partner access was revoked. Switched back to your own shop.', 'info');
    });
    return () => registerWorkspaceRevokedHandler(null);
  }, [refreshMe, showToast, triggerGlobalRefresh]);

  useEffect(() => {
    let active = true;
    (async () => {
      const [storedToken, storedWs, storedTheme, storedLang, storedView] = await Promise.all([
        getToken(),
        getWorkspaceId(),
        getStoredThemePref(),
        getStoredLanguage(),
        getStoredDashboardView(),
      ]);
      if (!active) return;
      if (storedTheme) setThemeOverride(storedTheme);
      if (storedLang && storedLang in TRANSLATIONS) {
        setLanguageState(storedLang as LanguageCode);
      }
      setDashboardViewModeState(storedView);
      setActiveWorkspaceId(storedWs);

      if (!storedToken) {
        setAuthLoading(false);
        return;
      }
      setTokenState(storedToken);
      try {
        const data = await apiRequest<Omit<AuthResponse, 'token'>>('/api/auth/me', {
          token: storedToken,
          workspaceId: storedWs,
        });
        if (!active) return;
        applyAuthPayload(data);
      } catch {
        await saveToken(null);
        await saveWorkspaceId(null);
        if (active) {
          setTokenState(null);
          setActiveWorkspaceId(null);
        }
      } finally {
        if (active) setAuthLoading(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [applyAuthPayload]);

  return (
    <AppContext.Provider
      value={{
        token,
        authLoading,
        user,
        workspaceUser,
        workspaceRole,
        canEditWorkspace,
        sharedWorkspaces,
        activeWorkspaceId,
        theme,
        colors,
        toggleTheme,
        language,
        setLanguage,
        dashboardViewMode,
        setDashboardViewMode,
        t: TRANSLATIONS[language],
        toast,
        showToast,
        applyAuthResponse,
        refreshMe,
        switchWorkspace,
        logout,
        refreshSignal,
        triggerGlobalRefresh,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
