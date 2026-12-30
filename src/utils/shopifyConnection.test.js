import { beforeEach, describe, expect, it, vi } from 'vitest';

const { runShopifyConnect } = vi.hoisted(() => ({ runShopifyConnect: vi.fn() }));
vi.mock('@/utils/api/windmill', () => ({ runShopifyConnect }));

import { fetchShopifyStores, finishShopifyConnect, startShopifyConnect } from './shopifyConnection';

describe('shopifyConnection', () => {
  beforeEach(() => runShopifyConnect.mockReset());

  it('returns the authorize url from the server', async () => {
    runShopifyConnect.mockResolvedValue({ success: true, authorizeUrl: 'https://a.myshopify.com/x' });
    await expect(startShopifyConnect('a')).resolves.toBe('https://a.myshopify.com/x');
    expect(runShopifyConnect).toHaveBeenCalledWith({ action: 'start', shop: 'a' });
  });

  it('passes every callback parameter on, so the server can verify the signature', async () => {
    runShopifyConnect.mockResolvedValue({ success: true, account_name: 'A' });
    await finishShopifyConnect('?code=c&hmac=h&host=abc%3D&shop=a.myshopify.com&state=s&timestamp=1');
    expect(runShopifyConnect).toHaveBeenCalledWith({
      action: 'finish',
      params: { code: 'c', hmac: 'h', host: 'abc=', shop: 'a.myshopify.com', state: 's', timestamp: '1' }
    });
  });

  it('throws the server error', async () => {
    runShopifyConnect.mockResolvedValue({ success: false, error: 'Shopify connection is not set up yet.' });
    await expect(fetchShopifyStores()).rejects.toThrow('not set up yet');
  });
});
