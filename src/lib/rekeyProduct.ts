import { supabase } from '@/integrations/supabase/client';

export async function rekeyProduct(productId: string, oldSku: string, proposedSku: string): Promise<string> {
  const sku = proposedSku.trim();
  if (!sku) throw new Error('SKU is required; existing artwork must stay linked to a product');
  if (sku === oldSku) return sku;
  const { error } = await supabase.rpc('rekey_product_sku', { p_product_id: productId, p_new_sku: sku });
  if (error) throw error;
  return sku;
}