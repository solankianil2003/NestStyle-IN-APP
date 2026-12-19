import * as SecureStore from 'expo-secure-store';

export const API_BASE_URL = 'https://neststyle.vercel.app';

const TOKEN_KEY = 'neststyle_jwt_token';
const WORKSPACE_KEY = 'neststyle_workspace_id';

export async function getToken(): Promise<string | null> {
  return SecureStore.getItemAsync(TOKEN_KEY);
}

export async function setToken(token: string | null): Promise<void> {
  if (token) {
    await SecureStore.setItemAsync(TOKEN_KEY, token);
  } else {
    await SecureStore.deleteItemAsync(TOKEN_KEY);
  }
}

export async function getWorkspaceId(): Promise<string | null> {
  return SecureStore.getItemAsync(WORKSPACE_KEY);
}

export async function setWorkspaceId(id: string | null): Promise<void> {
  if (id) {
    await SecureStore.setItemAsync(WORKSPACE_KEY, id);
  } else {
    await SecureStore.deleteItemAsync(WORKSPACE_KEY);
  }
}

export async function apiRequest<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    body?: unknown;
    skipAuth?: boolean;
  } = {}
): Promise<T> {
  const { method = 'GET', body, skipAuth = false } = options;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  if (!skipAuth) {
    const token = await getToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const ws = await getWorkspaceId();
    if (ws) headers['X-Workspace-Id'] = ws;
  }

  const res = await fetch(`${API_BASE_URL}${path}`, {
    method,
    headers,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });

  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const msg =
      (data && typeof data.error === 'string' && data.error) ||
      `Request failed (${res.status})`;
    throw new Error(msg);
  }
  return data as T;
}
