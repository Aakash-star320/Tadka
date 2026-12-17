export type AccessTokenProvider = () => Promise<string | null>;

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
    if (!response.ok) throw new Error(`API request failed with ${response.status}`);
    return response.json() as Promise<T>;
  };
}
