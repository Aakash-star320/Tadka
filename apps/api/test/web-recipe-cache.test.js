import { afterEach, describe, expect, it, vi } from "vitest";
import { clearRecipeCache, createApiClient } from "../../web/src/lib/api.ts";

afterEach(() => { clearRecipeCache(); vi.unstubAllGlobals(); });

describe("browser recipe cache", () => {
  it("deduplicates reads, isolates users, and invalidates on writes", async () => {
    const fetchMock = vi.fn().mockImplementation(async () => ({ ok: true, status: 200, json: async () => ({ version: fetchMock.mock.calls.length }) }));
    vi.stubGlobal("fetch", fetchMock);
    const alice = createApiClient(async () => "alice-token");
    const bob = createApiClient(async () => "bob-token");
    const path = "/recipes?view=summary&source=internet&page=1&pageSize=50";
    await Promise.all([alice(path), alice(path)]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await alice(path);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await bob(path);
    expect(fetchMock).toHaveBeenCalledTimes(2);
    await alice("/recipes/123", { method: "PUT", body: "{}" });
    await alice(path);
    expect(fetchMock).toHaveBeenCalledTimes(4);
  });
  it("does not cache failed reads", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) }).mockResolvedValue({ ok: true, status: 200, json: async () => ({ success: true }) });
    vi.stubGlobal("fetch", fetchMock);
    const api = createApiClient(async () => "token");
    const path = "/recipes?view=summary&page=1";
    await expect(api(path)).rejects.toThrow();
    await api(path);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
