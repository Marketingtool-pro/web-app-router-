import { runShopifyConnect } from '@/utils/api/windmill';

// Every step runs on the server (f/tools/shopify-connect). The browser never sees
// a Shopify token, and "connected" is always the server's answer, not a local flag.
async function call(payload) {
  const res = await runShopifyConnect(payload);
  if (res?.success !== true) throw new Error(res?.error || 'Shopify could not be reached. Please try again.');
  return res;
}

export const startShopifyConnect = async (shop) => (await call({ action: 'start', shop })).authorizeUrl;

export const finishShopifyConnect = (search) => call({ action: 'finish', params: Object.fromEntries(new URLSearchParams(search)) });

export const fetchShopifyStores = async () => (await call({ action: 'status' })).stores;

export const disconnectShopify = (shop) => call({ action: 'disconnect', shop });
