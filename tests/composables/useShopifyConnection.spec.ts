import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { useShopifyConnection } from "../../src/composables/useShopifyConnection";

const clientId = "a".repeat(32);
const shop = "example.myshopify.com";
const lookup = () => useShopifyConnection().resolveShopConfig(shop);
const response = (origin: string, domain = shop, appId = clientId) => ({
  ok: true,
  json: async () => ({ data: {
    shop: { myshopifyDomain: domain },
    currentAppInstallation: { app: { apiKey: appId }, omsUrl: { type: "url", value: origin } },
  } }),
});

describe("Receiving installation settings", () => {
  beforeEach(() => {
    sessionStorage.clear();
    history.replaceState(null, "", "/shopify-login?client_id=" + clientId);
    vi.stubGlobal("shopify", { config: { apiKey: clientId }, ready: Promise.resolve() });
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => vi.unstubAllGlobals());

  it("keeps existing launches on their configured login path", async () => {
    history.replaceState(null, "", "/shopify-login");
    expect(await lookup()).toBeUndefined();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("reads the installation again when the POS session is renewed", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(response("https://first.example") as Response)
      .mockResolvedValueOnce(response("https://next.example") as Response);
    expect(await lookup()).toEqual({ apiKey: clientId, maarg: "https://first.example" });
    history.replaceState(null, "", "/shopify-login");
    expect(await lookup()).toEqual({ apiKey: clientId, maarg: "https://next.example" });
  });

  it.each([
    ["http://oms.example", shop, clientId],
    ["https://user@oms.example", shop, clientId],
    ["https://oms.example/path", shop, clientId],
    ["https://oms.example", "another.myshopify.com", clientId],
    ["https://oms.example", shop, "b".repeat(32)],
  ])("rejects an invalid origin or mismatched installation", async (url, domain, id) => {
    vi.mocked(fetch).mockResolvedValue(response(url, domain, id) as Response);
    await expect(lookup()).rejects.toThrow();
    expect(sessionStorage.length).toBe(0);
  });

  it("stops if the installation has no OMS URL", async () => {
    vi.mocked(fetch).mockResolvedValue({ ok: true, json: async () => ({ data: {
      shop: { myshopifyDomain: shop }, currentAppInstallation: { app: { apiKey: clientId }, omsUrl: null },
    } }) } as Response);
    await expect(lookup()).rejects.toThrow("OMS URL is missing");
  });
});
