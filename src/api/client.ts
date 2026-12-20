import * as SecureStore from 'expo-secure-store';
import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';

export const API_BASE_URL = 'https://neststyle.vercel.app';

function buildHttpsUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const fullUrl = `${API_BASE_URL}${normalizedPath}`;
  if (!fullUrl.startsWith('https://')) {
    throw new ApiError('Insecure network request blocked: HTTPS is required.', 0);
  }
  return fullUrl;
}

const TOKEN_KEY = 'neststyle_jwt_token';
const WORKSPACE_KEY = 'neststyle_workspace_id';
const THEME_KEY = 'neststyle_theme_pref';
const LANG_KEY = 'neststyle_lang_pref';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY).catch(() => null);
}

export async function setToken(token: string | null): Promise<void> {
  if (token) {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  } else {
    await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => undefined);
  }
}

export async function getWorkspaceId(): Promise<string | null> {
  return SecureStore.getItemAsync(WORKSPACE_KEY).catch(() => null);
}

export async function setWorkspaceId(id: string | null): Promise<void> {
  if (id) {
    await SecureStore.setItemAsync(WORKSPACE_KEY, id);
  } else {
    await SecureStore.deleteItemAsync(WORKSPACE_KEY).catch(() => undefined);
  }
}

export async function getStoredThemePref(): Promise<'light' | 'dark' | null> {
  const val = await SecureStore.getItemAsync(THEME_KEY).catch(() => null);
  return val === 'light' || val === 'dark' ? val : null;
}

export async function setStoredThemePref(theme: 'light' | 'dark'): Promise<void> {
  await SecureStore.setItemAsync(THEME_KEY, theme).catch(() => undefined);
}

export async function getStoredLanguage(): Promise<string | null> {
  return SecureStore.getItemAsync(LANG_KEY).catch(() => null);
}

export async function setStoredLanguage(lang: string): Promise<void> {
  await SecureStore.setItemAsync(LANG_KEY, lang).catch(() => undefined);
}

function extractFriendlyError(data: unknown, fallbackStatus: number): string {
  if (data && typeof data === 'object') {
    const obj = data as Record<string, unknown>;
    if (typeof obj.error === 'string' && obj.error.trim()) return obj.error;
    if (typeof obj.message === 'string' && obj.message.trim()) return obj.message;
  }
  if (fallbackStatus === 401) return 'Session expired. Please sign in again.';
  if (fallbackStatus === 403) return 'Read-only access: you cannot modify this shared shop.';
  if (fallbackStatus === 404) return 'Requested record was not found.';
  return `Request failed (${fallbackStatus}). Please try again.`;
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    token?: string | null;
    workspaceId?: string | null;
    skipAuth?: boolean;
  } = {}
): Promise<T> {
  const { method = 'GET', body, token, workspaceId, skipAuth = false } = options;

  const headers: Record<string, string> = {
    Accept: 'application/json',
  };

  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
  }

  if (!skipAuth) {
    const activeToken = token !== undefined ? token : await getToken();
    if (activeToken) {
      headers.Authorization = `Bearer ${activeToken}`;
    }
    const activeWs = workspaceId !== undefined ? workspaceId : await getWorkspaceId();
    if (activeWs) {
      headers['X-Workspace-Id'] = activeWs;
    }
  }

  let res: Response;
  try {
    res = await fetch(buildHttpsUrl(path), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError('Network unreachable. Check your internet connection.', 0);
  }

  const contentType = res.headers.get('content-type') || '';
  const isJson = contentType.includes('application/json');
  const data = isJson ? await res.json().catch(() => null) : await res.text().catch(() => null);

  if (!res.ok) {
    throw new ApiError(extractFriendlyError(data, res.status), res.status);
  }

  return data as T;
}

export async function downloadAndShareFile(
  path: string,
  fallbackFilename: string
): Promise<void> {
  const headers: Record<string, string> = {};
  const token = await getToken();
  const ws = await getWorkspaceId();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (ws) headers['X-Workspace-Id'] = ws;

  const res = await fetch(buildHttpsUrl(path), { headers });
  if (!res.ok) {
    const errJson = await res.json().catch(() => null);
    throw new ApiError(extractFriendlyError(errJson, res.status), res.status);
  }

  const content = await res.text();
  const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (!baseDir) {
    throw new ApiError('Device storage unavailable for export.', 500);
  }
  const fileUri = `${baseDir}${fallbackFilename}`;
  await FileSystem.writeAsStringAsync(fileUri, content, {
    encoding: FileSystem.EncodingType.UTF8,
  });

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri);
  }
}

export async function shareJsonFile(filename: string, payload: unknown): Promise<void> {
  const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
  if (!baseDir) {
    throw new ApiError('Device storage unavailable for backup.', 500);
  }
  const fileUri = `${baseDir}${filename}`;
  await FileSystem.writeAsStringAsync(fileUri, JSON.stringify(payload, null, 2), {
    encoding: FileSystem.EncodingType.UTF8,
  });
  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(fileUri);
  }
}
