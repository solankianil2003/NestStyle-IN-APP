export const API_BASE_URL = 'https://neststyle.vercel.app';

const TOKEN_STORAGE_KEY = 'neststyle_jwt_token';
const WORKSPACE_STORAGE_KEY = 'neststyle_workspace_id';

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

export function getStoredWorkspaceId(): string | null {
  return localStorage.getItem(WORKSPACE_STORAGE_KEY);
}

export function setStoredWorkspaceId(workspaceId: string | null): void {
  if (workspaceId) {
    localStorage.setItem(WORKSPACE_STORAGE_KEY, workspaceId);
  } else {
    localStorage.removeItem(WORKSPACE_STORAGE_KEY);
  }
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
    const activeToken = token !== undefined ? token : getStoredToken();
    if (activeToken) {
      headers['Authorization'] = `Bearer ${activeToken}`;
    }
    const activeWs = workspaceId !== undefined ? workspaceId : getStoredWorkspaceId();
    if (activeWs) {
      headers['X-Workspace-Id'] = activeWs;
    }
  }

  let res: Response;
  try {
    res = await fetch(`${API_BASE_URL}${path}`, {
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

export async function downloadAuthenticatedFile(
  path: string,
  fallbackFilename: string
): Promise<void> {
  const headers: Record<string, string> = {};
  const token = getStoredToken();
  const ws = getStoredWorkspaceId();
  if (token) headers['Authorization'] = `Bearer ${token}`;
  if (ws) headers['X-Workspace-Id'] = ws;

  const res = await fetch(`${API_BASE_URL}${path}`, { headers });
  if (!res.ok) {
    const errJson = await res.json().catch(() => null);
    throw new ApiError(extractFriendlyError(errJson, res.status), res.status);
  }

  const disposition = res.headers.get('content-disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match?.[1] || fallbackFilename;

  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
