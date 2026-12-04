import { beforeEach, describe, expect, it, vi } from 'vitest';
const { rpc } = vi.hoisted(() => ({ rpc: vi.fn() }));
vi.mock('@/integrations/supabase/client', () => ({ supabase: { rpc } }));
import { rekeyProduct } from '../src/lib/rekeyProduct';

describe('Product SKU and artwork linkage', () => {
  beforeEach(() => vi.clearAllMocks());
  it('sends SKU changes through the transaction preserving the original product', async () => {
    rpc.mockResolvedValue({ error: null });
    await rekeyProduct('original-product', 'VB-57471', ' NU-FOIL-SLPDIE-MELATONIN ');
    expect(rpc).toHaveBeenCalledWith('rekey_product_sku', { p_product_id: 'original-product', p_new_sku: 'NU-FOIL-SLPDIE-MELATONIN' });
  });
  it('does not allow clearing a SKU and orphaning its art', async () => {
    await expect(rekeyProduct('original', 'VB-57471', ' ')).rejects.toThrow('SKU is required');
    expect(rpc).not.toHaveBeenCalled();
  });
  it('assigns a SKU even if the product previously had none', async () => {
    rpc.mockResolvedValue({ error: null });
    await rekeyProduct('original', '', 'NEW-SKU');
    expect(rpc).toHaveBeenCalledTimes(1);
  });
});