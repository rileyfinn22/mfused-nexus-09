import { supabase } from '@/integrations/supabase/client';
import type { Database } from '@/integrations/supabase/types';

type ProductArgs = Database['public']['Functions']['create_customer_product']['Args'];
export async function createCustomerProductOnce(args: ProductArgs, requestIds: Map<string, string>): Promise<string> {
  const key = JSON.stringify(args);
  let requestId = requestIds.get(key);
  if (!requestId) {
    requestId = crypto.randomUUID();
    requestIds.set(key, requestId);
  }
  const { data, error } = await supabase.rpc('create_customer_product_once', { ...args, p_request_id: requestId });
  if (error) throw error;
  if (!data) throw new Error('Product creation did not return a product');
  return data;
}