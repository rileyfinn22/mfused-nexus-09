import { supabase } from "@/integrations/supabase/client";

export function fetchCurrentApprovedArtwork(companyId: string, skus: string[]) {
  return supabase
    .from("artwork_files")
    .select("id, sku, filename, artwork_url, preview_url, artwork_type, is_approved, notes")
    .eq("company_id", companyId)
    .eq("is_approved", true)
    .in("sku", skus)
    .order("created_at", { ascending: false });
}
