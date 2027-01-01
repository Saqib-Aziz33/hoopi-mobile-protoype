import * as SecureStore from "expo-secure-store";
import type { ChatRequest } from "./chat-session";
import { EventStreamDecoder } from "./event-stream";

export const API_BASE_URL = "https://api-test.hoopi.ai";
const API = `${API_BASE_URL}/api/v1`;
const ACCESS_TOKEN_KEY = "hoopi_access_token";
const REFRESH_TOKEN_KEY = "hoopi_refresh_token";
const TOKEN_EXPIRY_KEY = "hoopi_access_token_expiry";
const WORKSPACE_KEY = "hoopi_workspace_id";
const EXPIRY_SKEW_MS = 30_000;
const AUTH_PATHS_WITHOUT_REFRESH = new Set([
  "/auth/login",
  "/auth/register",
  "/auth/google/mobile",
  "/auth/mobile/refresh",
  "/auth/mobile/logout",
  "/auth/refresh",
]);

export type User = {
  id: number;
  email: string;
  full_name: string | null;
  is_active: boolean;
  is_superuser: boolean;
  default_llm_model?: string | null;
};
export type Workspace = {
  id: number;
  name: string;
  description?: string | null;
  is_personal?: boolean;
  role?: string;
};
export type Conversation = {
  id: string;
  title: string;
  updated_at?: string;
  created_at?: string;
};
export type FileItem = {
  name: string;
  blob_path: string;
  size: number;
  type: "uploaded" | "generated";
  updated?: string | null;
  content_type: string;
};
export type KnowledgeUpload = {
  id: number;
  file_name: string;
  file_size: number;
  status: "uploaded" | "indexing" | "completed" | "failed";
  error_message?: string | null;
  created_at: string;
};
export type OutputItem = {
  id: number;
  prompt: string;
  result_summary?: string | null;
  status: string;
  error?: string | null;
  created_at: string;
  completed_at?: string | null;
};

type TokenResponse = {
  access_token: string;
  refresh_token: string;
  token_type?: string;
  expires_in?: number;
};

function expiryFromNow(expiresIn: number | null | undefined): number | null {
  if (
    typeof expiresIn === "number" &&
    Number.isFinite(expiresIn) &&
    expiresIn > 0
  ) {
    return Date.now() + expiresIn * 1000;
  }
  return null;
}

export const tokenStore = {
  get: () => SecureStore.getItemAsync(ACCESS_TOKEN_KEY),
  getAccessToken: () => SecureStore.getItemAsync(ACCESS_TOKEN_KEY),
  getRefreshToken: () => SecureStore.getItemAsync(REFRESH_TOKEN_KEY),
  async getExpiresAt() {
    const raw = await SecureStore.getItemAsync(TOKEN_EXPIRY_KEY);
    if (!raw) return null;
    const expiresAt = Number(raw);
    return Number.isFinite(expiresAt) ? expiresAt : null;
  },
  set: (token: string) => SecureStore.setItemAsync(ACCESS_TOKEN_KEY, token),
  async save(tokens: {
    access_token: string;
    refresh_token?: string | null;
    expires_in?: number | null;
  }) {
    const expiresAt = expiryFromNow(tokens.expires_in);
    await Promise.all([
      SecureStore.setItemAsync(ACCESS_TOKEN_KEY, tokens.access_token),
      tokens.refresh_token
        ? SecureStore.setItemAsync(REFRESH_TOKEN_KEY, tokens.refresh_token)
        : SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
      expiresAt !== null
        ? SecureStore.setItemAsync(TOKEN_EXPIRY_KEY, String(expiresAt))
        : SecureStore.deleteItemAsync(TOKEN_EXPIRY_KEY),
    ]);
  },
  async clear() {
    await Promise.all([
      SecureStore.deleteItemAsync(ACCESS_TOKEN_KEY),
      SecureStore.deleteItemAsync(REFRESH_TOKEN_KEY),
      SecureStore.deleteItemAsync(TOKEN_EXPIRY_KEY),
    ]);
  },
};

export async function setWorkspace(id: number | null) {
  if (id === null) return SecureStore.deleteItemAsync(WORKSPACE_KEY);
  return SecureStore.setItemAsync(WORKSPACE_KEY, String(id));
}
export async function getWorkspaceId() {
  const raw = await SecureStore.getItemAsync(WORKSPACE_KEY);
  const id = raw ? Number(raw) : NaN;
  return Number.isFinite(id) ? id : null;
}

let refreshInFlight: Promise<boolean> | null = null;
let sessionExpiredHandler: (() => void) | null = null;
export function setSessionExpiredHandler(handler: (() => void) | null) {
  sessionExpiredHandler = handler;
}

async function expireSession() {
  await tokenStore.clear().catch(() => undefined);
  await setWorkspace(null).catch(() => undefined);
  sessionExpiredHandler?.();
}

async function refreshAccessToken(): Promise<boolean> {
  if (refreshInFlight) return refreshInFlight;
  refreshInFlight = (async () => {
    try {
      const refreshToken = await tokenStore.getRefreshToken();
      if (!refreshToken) return false;
      const response = await fetch(`${API}/auth/mobile/refresh`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: refreshToken }),
      });
      if (!response.ok) {
        await tokenStore.clear().catch(() => undefined);
        return false;
      }
      const body = (await response
        .json()
        .catch(() => null)) as Partial<TokenResponse> | null;
      if (!body?.access_token || !body?.refresh_token) {
        await tokenStore.clear().catch(() => undefined);
        return false;
      }
      await tokenStore.save({
        access_token: body.access_token,
        refresh_token: body.refresh_token,
        expires_in:
          typeof body.expires_in === "number" ? body.expires_in : null,
      });
      return true;
    } catch {
      await tokenStore.clear().catch(() => undefined);
      return false;
    }
  })().finally(() => {
    refreshInFlight = null;
  });
  return refreshInFlight;
}

async function getAccessTokenForRequest(): Promise<string | null> {
  const [accessToken, refreshToken, expiresAt] = await Promise.all([
    tokenStore.getAccessToken(),
    tokenStore.getRefreshToken(),
    tokenStore.getExpiresAt(),
  ]);
  if (
    accessToken &&
    refreshToken &&
    expiresAt !== null &&
    expiresAt <= Date.now() + EXPIRY_SKEW_MS
  ) {
    if (await refreshAccessToken()) return tokenStore.getAccessToken();
    await expireSession();
    return null;
  }
  return accessToken;
}

export class ApiError extends Error {
  constructor(
    message: string,
    public readonly status: number,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

async function publicAuthRequest<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const errorBody = await response.json().catch(() => null);
    const detail = errorBody?.detail;
    throw new ApiError(
      typeof detail === "string"
        ? detail
        : (detail?.message ??
            errorBody?.message ??
            `Request failed (${response.status})`),
      response.status,
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export async function api<T>(
  path: string,
  init: RequestInit = {},
  workspaceOverride?: number,
): Promise<T> {
  const pathname = path.split("?")[0];
  const canRefresh = !AUTH_PATHS_WITHOUT_REFRESH.has(pathname);
  const perform = async (token: string | null) => {
    const workspaceId = workspaceOverride ?? (await getWorkspaceId());
    const headers = new Headers(init.headers);
    if (!(init.body instanceof FormData))
      headers.set("Content-Type", "application/json");
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (workspaceId) headers.set("X-Workspace-Id", String(workspaceId));
    try {
      headers.set(
        "X-Timezone",
        Intl.DateTimeFormat().resolvedOptions().timeZone,
      );
    } catch {
      /* optional */
    }
    return fetch(`${API}${path}`, { ...init, headers });
  };
  let token = await getAccessTokenForRequest();
  let response = await perform(token);
  if (response.status === 401 && canRefresh) {
    const currentToken = await tokenStore.getAccessToken();
    let retryToken: string | null = null;
    if (currentToken && currentToken !== token) {
      retryToken = currentToken;
    } else if (await refreshAccessToken()) {
      retryToken = await tokenStore.getAccessToken();
    } else {
      await expireSession();
    }
    if (retryToken) response = await perform(retryToken);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail = body?.detail;
    throw new ApiError(
      typeof detail === "string"
        ? detail
        : (detail?.message ??
            body?.message ??
            `Request failed (${response.status})`),
      response.status,
    );
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

export const authApi = {
  async login(email: string, password: string) {
    const result = await api<{
      access_token: string;
      refresh_token?: string;
      expires_in?: number;
    }>("/auth/login", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    await tokenStore.save({
      access_token: result.access_token,
      refresh_token: result.refresh_token ?? null,
      expires_in: result.expires_in ?? null,
    });
    return api<User>("/auth/profile");
  },
  async signInWithGoogle(idToken: string) {
    const result = await publicAuthRequest<Partial<TokenResponse>>(
      "/auth/google/mobile",
      { id_token: idToken },
    );
    if (!result?.access_token || !result?.refresh_token) {
      throw new Error(
        "Google sign-in could not be completed. Please try again.",
      );
    }
    await tokenStore.save({
      access_token: result.access_token,
      refresh_token: result.refresh_token,
      expires_in:
        typeof result.expires_in === "number" ? result.expires_in : null,
    });
    try {
      return await api<User>("/auth/profile");
    } catch (error) {
      await tokenStore.clear().catch(() => undefined);
      throw error;
    }
  },
  profile: () => api<User>("/auth/profile"),
  register: (email: string, password: string, full_name: string) =>
    api<User>("/auth/register", {
      method: "POST",
      body: JSON.stringify({ email, password, full_name }),
    }),
  async logout() {
    try {
      const refreshToken = await tokenStore.getRefreshToken();
      if (refreshToken)
        await publicAuthRequest<void>("/auth/mobile/logout", {
          refresh_token: refreshToken,
        });
    } catch {
      // Logout is best-effort; local credentials are always cleared.
    } finally {
      await tokenStore.clear().catch(() => undefined);
      await setWorkspace(null).catch(() => undefined);
    }
  },
};

export const workspacesApi = {
  list: () => api<Workspace[]>("/workspaces"),
  home: () => api<Record<string, unknown>>("/workspaces/home"),
};
export const conversationsApi = {
  list: () =>
    api<{ conversations: Conversation[]; total: number }>(
      "/conversations?limit=40",
    ),
  get: (id: string) =>
    api<{
      conversation: Conversation & { thread_key: string };
      messages: { id: number; role: string; content: string }[];
    }>(`/conversations/${id}`),
};
export const filesApi = {
  list: () => api<FileItem[]>("/files?type=all"),
  uploadUrl: (filename: string, contentType?: string) =>
    api<{ upload_url: string; blob_path: string }>("/files/upload-url", {
      method: "POST",
      body: JSON.stringify({ filename, content_type: contentType }),
    }),
  downloadUrl: (blobPath: string) =>
    api<{ download_url: string }>("/files/download-url", {
      method: "POST",
      body: JSON.stringify({ blob_path: blobPath }),
    }),
  async upload(uri: string, filename: string, contentType?: string) {
    const signed = await this.uploadUrl(filename, contentType);
    const source = await fetch(uri);
    const blob = await source.blob();
    const result = await fetch(signed.upload_url, {
      method: "PUT",
      headers: { "Content-Type": contentType || "application/octet-stream" },
      body: blob,
    });
    if (!result.ok) throw new Error(`File upload failed (${result.status})`);
    return signed;
  },
};
export const outputsApi = {
  list: () =>
    api<{ runs: OutputItem[]; total: number }>("/agent-runs?limit=50"),
};
export const knowledgeApi = {
  list: () =>
    api<{ uploads: KnowledgeUpload[]; count: number }>("/knowledge/uploads"),
  async upload(uri: string, name: string, mimeType?: string) {
    const form = new FormData();
    form.append("files", {
      uri,
      name,
      type: mimeType || "application/octet-stream",
    } as unknown as Blob);
    return api<{ uploads?: KnowledgeUpload[]; count: number }>(
      "/knowledge/upload-batch",
      { method: "POST", body: form },
    );
  },
};

export async function streamChat(
  payload: ChatRequest,
  onEvent: (event: Record<string, unknown>) => void,
  signal?: AbortSignal,
  workspaceOverride?: number,
) {
  const workspaceId = workspaceOverride ?? (await getWorkspaceId());
  const request = (token: string | null) => {
    const headers = new Headers({
      "Content-Type": "application/json",
      Accept: "text/event-stream",
    });
    if (token) headers.set("Authorization", `Bearer ${token}`);
    if (workspaceId) headers.set("X-Workspace-Id", String(workspaceId));
    try {
      headers.set(
        "X-Timezone",
        Intl.DateTimeFormat().resolvedOptions().timeZone,
      );
    } catch {
      /* optional */
    }
    return fetch(`${API}/agent/chat/stream`, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal,
    });
  };
  let token = await getAccessTokenForRequest();
  let response = await request(token);
  if (response.status === 401) {
    const currentToken = await tokenStore.getAccessToken();
    let retryToken: string | null = null;
    if (currentToken && currentToken !== token) {
      retryToken = currentToken;
    } else if (await refreshAccessToken()) {
      retryToken = await tokenStore.getAccessToken();
    } else {
      await expireSession();
    }
    if (retryToken) response = await request(retryToken);
  }
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const detail = body?.detail;
    throw new Error(
      typeof detail === "string"
        ? detail
        : (detail?.message ?? `Chat failed (${response.status})`),
    );
  }
  if (!response.body)
    throw new Error("Streaming is not available on this device.");
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const events = new EventStreamDecoder(onEvent);
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (signal?.aborted) break;
      if (done) {
        events.push(decoder.decode(), true);
        break;
      }
      events.push(decoder.decode(value, { stream: true }));
    }
  } finally {
    await reader.cancel().catch(() => undefined);
    reader.releaseLock();
  }
}
