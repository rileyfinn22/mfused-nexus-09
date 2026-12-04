import { beforeEach, describe, expect, it, vi } from 'vitest';
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));
import { createCustomerProductOnce } from '../src/lib/customerProductRequest';

describe('Customer product retries', () => {
  beforeEach(() => vi.clearAllMocks());
  it('uses the same request ID when retrying a failed response', async () => {
    const args = { p_company_id: 'company', p_brand_id: 'brand', p_name: 'Metallic pouch' };
    const ids = new Map<string, string>();
    rpc.mockResolvedValueOnce({ error: new Error('lost response'), data: null }).mockResolvedValueOnce({ error: null, data: 'original-product' });
    await expect(createCustomerProductOnce(args, ids)).rejects.toThrow('lost response');
    expect(await createCustomerProductOnce(args, ids)).toBe('original-product');
    expect(rpc.mock.calls[0][1].p_request_id).toBe(rpc.mock.calls[1][1].p_request_id);
    expect(rpc.mock.calls[0][0]).toBe('create_customer_product_once');
  });
  it('gives a changed intended product its own request ID', async () => {
    rpc.mockResolvedValue({ data: 'product', error: null });
    const ids = new Map<string, string>();
    await createCustomerProductOnce({ p_company_id: 'c', p_brand_id: 'b', p_name: 'Orange' }, ids);
    await createCustomerProductOnce({ p_company_id: 'c', p_brand_id: 'b', p_name: 'Pink' }, ids);
    expect(rpc.mock.calls[0][1].p_request_id).not.toBe(rpc.mock.calls[1][1].p_request_id);
  });
});