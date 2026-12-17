export type Role = "ADMIN" | "LAB_STAFF" | "ANALYST" | "REVIEWER";

export type SessionUser = {
  id: number;
  email: string;
  fullName: string;
  role: Role;
};

type SessionResponse = {
  accessToken: string;
  expiresAt: string;
  user: SessionUser;
};

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:4000";

/**
 * The access token is deliberately kept in memory only. On a page reload the
 * httpOnly refresh cookie is exchanged for a new token, so a long-lived token
 * is never readable by JavaScript.
 */
let accessToken: string | null = null;
let refreshInFlight: Promise<SessionResponse> | null = null;

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function parseResponse<T>(response: Response): Promise<T> {
  if (response.status === 204) {
    return undefined as T;
  }

  const text = await response.text();
  const body: unknown = text ? JSON.parse(text) : undefined;

  if (!response.ok) {
    const error = body as
      | { code?: string; message?: string; details?: unknown }
      | undefined;
    throw new ApiError(
      response.status,
      error?.code ?? "REQUEST_FAILED",
      error?.message ?? `Request failed with status ${response.status}`,
      error?.details,
    );
  }

  return body as T;
}

async function rawRequest(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);
  if (
    init.body &&
    !(init.body instanceof FormData) &&
    !headers.has("Content-Type")
  ) {
    headers.set("Content-Type", "application/json");
  }
  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  return fetch(`${API_URL}${path}`, {
    ...init,
    headers,
    credentials: "include",
  });
}

export async function refreshSession(): Promise<SessionResponse> {
  if (!refreshInFlight) {
    refreshInFlight = (async () => {
      const response = await rawRequest("/api/auth/refresh", { method: "POST" });
      const session = await parseResponse<SessionResponse>(response);
      accessToken = session.accessToken;
      return session;
    })().finally(() => {
      refreshInFlight = null;
    });
  }

  return refreshInFlight;
}

export async function apiRequest<T>(
  path: string,
  init: RequestInit = {},
  allowRetry = true,
): Promise<T> {
  const response = await rawRequest(path, init);

  if (response.status === 401 && allowRetry && path !== "/api/auth/refresh") {
    try {
      await refreshSession();
    } catch {
      accessToken = null;
      throw new ApiError(
        401,
        "UNAUTHENTICATED",
        "Your session has expired. Please sign in again.",
      );
    }
    return apiRequest<T>(path, init, false);
  }

  return parseResponse<T>(response);
}

/** Download a binary resource (e.g. attachment) with auth + automatic refresh. */
export async function apiDownload(
  path: string,
  allowRetry = true,
): Promise<Blob> {
  const response = await rawRequest(path, { method: "GET" });

  if (response.status === 401 && allowRetry && path !== "/api/auth/refresh") {
    await refreshSession();
    return apiDownload(path, false);
  }

  if (!response.ok) {
    let message = `Download failed with status ${response.status}`;
    try {
      const body = (await response.json()) as { message?: string };
      if (body?.message) message = body.message;
    } catch {
      // ignore non-JSON error body
    }
    throw new ApiError(response.status, "DOWNLOAD_FAILED", message);
  }

  return response.blob();
}

export async function login(
  email: string,
  password: string,
): Promise<SessionUser> {
  const session = await apiRequest<SessionResponse>(
    "/api/auth/login",
    {
      method: "POST",
      body: JSON.stringify({ email, password }),
    },
    false,
  );

  accessToken = session.accessToken;
  return session.user;
}

export async function fetchCurrentUser(): Promise<SessionUser> {
  const response = await apiRequest<{ user: SessionUser }>("/api/auth/me");
  return response.user;
}

export async function logout(): Promise<void> {
  try {
    await apiRequest<undefined>("/api/auth/logout", { method: "POST" }, false);
  } finally {
    accessToken = null;
  }
}
