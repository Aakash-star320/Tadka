export type AccessTokenProvider = () => Promise<string | null>;
export class ApiRequestError extends Error {
  constructor(public readonly status: number, message: string) { super(message); }
}

/**
 * The browser never receives AWS credentials. This client only forwards a
 * managed-auth bearer token to Express, which authorizes every operation.
 */
export function createApiClient(accessTokenProvider: AccessTokenProvider) {
  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001/api";

  return async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = await accessTokenProvider();
    const response = await fetch(`${baseUrl}${path}`, {
      ...init,
      headers: {
        accept: "application/json",
        ...(init.body ? { "content-type": "application/json" } : {}),
        ...(token ? { authorization: `Bearer ${token}` } : {}),
        ...init.headers,
      },
    });
    if (!response.ok) {
      const body = await response.json().catch(() => null) as { error?: { message?: unknown } } | null;
      const message = typeof body?.error?.message === "string" ? body.error.message : `Request failed (${response.status}). Please try again.`;
      throw new ApiRequestError(response.status, message);
    }
    if (response.status === 204) return undefined as T;
    return response.json() as Promise<T>;
  };
}
