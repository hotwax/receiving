const query = `query ReceivingConnection {
  shop { myshopifyDomain }
  currentAppInstallation {
    app { apiKey }
    omsUrl: metafield(namespace: "hotwax_config", key: "oms_url") { type value }
  }
}`;

type AppBridge = { config: { apiKey: string }; ready: Promise<void> };
type EmbeddedWindow = Window & { shopify?: AppBridge };

async function loadAppBridge(clientId: string) {
  const frame = window as EmbeddedWindow;
  if (!frame.shopify?.ready) {
    const script = document.createElement("script");
    script.src = "https://cdn.shopify.com/shopifycloud/app-bridge.js";
    script.dataset.apiKey = clientId;
    script.async = false;
    await new Promise<void>((resolve, reject) => {
      script.onload = () => resolve();
      script.onerror = () => reject(new Error("Shopify App Bridge could not load"));
      document.head.prepend(script);
    });
  }
  if (frame.shopify?.config?.apiKey !== clientId) throw new Error("Shopify app identity mismatch");
  await frame.shopify.ready;
}

export function useShopifyConnection() {
  async function resolveShopConfig(shop: string) {
    // The public client ID comes from the installed app's launch URL. Keep it across
    // reauthentication in this tab, but always read the OMS destination from Shopify.
    const storageKey = `receiving:shopify-client:${shop}`;
    const clientId = new URLSearchParams(location.search).get("client_id") ?? sessionStorage.getItem(storageKey);
    if (clientId === null) return undefined; // Existing app registrations use the legacy config.
    if (!/^[0-9a-f]{32}$/i.test(clientId)) throw new Error("Invalid Shopify client ID");

    await loadAppBridge(clientId);
    const response = await fetch("shopify:admin/api/2026-07/graphql.json", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query }),
    });
    if (!response.ok) throw new Error("Shopify could not read the Receiving installation");
    const { data, errors } = await response.json();
    const installation = data?.currentAppInstallation;
    if (errors?.length || data?.shop?.myshopifyDomain !== shop || installation?.app?.apiKey !== clientId) {
      throw new Error("Could not verify the Receiving installation");
    }
    if (installation.omsUrl?.type !== "url") throw new Error("Receiving's OMS URL is missing");
    const url = new URL(installation.omsUrl.value);
    if (url.protocol !== "https:" || url.username || url.password || url.href !== url.origin + "/") {
      throw new Error("Receiving's OMS URL must be an HTTPS origin");
    }
    sessionStorage.setItem(storageKey, clientId);
    return { apiKey: clientId, maarg: url.origin };
  }

  return { resolveShopConfig };
}
