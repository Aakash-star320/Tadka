import { ApiRequestError } from "./api-error";
import { guestPreviewApi } from "./guest-preview-api";
import { isGuestMode } from "./guest-mode";

export type AccessTokenProvider = () => Promise<string | null>;
export { ApiRequestError } from "./api-error";

// Short-lived in-memory recipe cache, isolated by the current access token.
// In-flight reads are invalidated on writes so they cannot repopulate stale data.
const recipeCache = new Map<string, { expires: number; value: unknown }>();
const pending = new Map<string, Promise<unknown>>();
let generation = 0;
const cacheMs = 30_000;
export function clearRecipeCache() { generation++; recipeCache.clear(); pending.clear(); }

/**
 * Account data uses the managed-auth Express API. Guest preview requests are
 * isolated in browser storage and never reach that API.
 */
export function createApiClient(accessTokenProvider: AccessTokenProvider) {
  const baseUrl = process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:3001/api";

  return async function apiFetch<T>(path: string, init: RequestInit = {}): Promise<T> {
    if (isGuestMode()) return guestPreviewApi<T>(path, init);
    const token = await accessTokenProvider();
    const method = (init.method ?? "GET").toUpperCase();
    const cacheable = method === "GET" && !!token && (path.startsWith("/recipes?view=summary") || /^\/recipes\/[0-9a-f-]{36}$/i.test(path));
    const key = `${baseUrl}\n${token}\n${path}`;
    if (method !== "GET" && method !== "HEAD") clearRecipeCache();
    if (cacheable) {
      const cached = recipeCache.get(key);
      if (cached && cached.expires > Date.now()) return cached.value as T;
      if (cached) recipeCache.delete(key);
      const existing = pending.get(key);
      if (existing) return existing as Promise<T>;
    }
    const version = generation;
    const fetchData = async (): Promise<T> => {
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
    if (!cacheable) return fetchData();
    const result = fetchData().then((value) => {
      if (generation === version) {
        if (recipeCache.size >= 100) recipeCache.delete(recipeCache.keys().next().value!);
        recipeCache.set(key, { expires: Date.now() + cacheMs, value });
      }
      return value;
    }).finally(() => { if (pending.get(key) === result) pending.delete(key); });
    pending.set(key, result);
    return result;
  };
}
