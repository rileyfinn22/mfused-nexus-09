// Read-only customer API (first user: Nutrastrips).
//
//   GET /customer-api/brands
//   GET /customer-api/artwork?brand=<name or id>      each product + its approved VibePKG proof
//   GET /customer-api/production?brand=<name or id>   production sheet rows, no invoices or PO #
//
// Auth: "Authorization: Bearer vpk_..." — a key from company_api_keys. The key fixes the
// company; nothing in the request can reach another company. Every field returned comes
// from the api_company_* SQL functions, which never select costs, vendors, vendor PO
// numbers or internal notes. Meant for server-to-server use, so no browser CORS.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

async function sha256Hex(text: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

Deno.serve(async (req) => {
  try {
    if (req.method !== "GET") return json({ error: "GET only" }, 405);

    const auth = req.headers.get("Authorization") || "";
    const key = auth.startsWith("Bearer ") ? auth.slice(7).trim() : "";
    if (!/^vpk_[0-9a-f]{48}$/.test(key)) return json({ error: "missing or malformed API key" }, 401);

    const url = Deno.env.get("SUPABASE_URL");
    const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
    if (!url || !serviceKey) return json({ error: "service unavailable" }, 500);
    const db = createClient(url, serviceKey, { auth: { persistSession: false } });

    const { data: keyRow, error: keyError } = await db
      .from("company_api_keys")
      .select("id, company_id")
      .eq("key_hash", await sha256Hex(key))
      .is("revoked_at", null)
      .maybeSingle();
    if (keyError) throw keyError;
    if (!keyRow) return json({ error: "invalid or revoked API key" }, 401);
    const companyId = keyRow.company_id as string;

    // Best effort; a failed timestamp must not fail the request.
    db.from("company_api_keys").update({ last_used_at: new Date().toISOString() }).eq("id", keyRow.id)
      .then(() => {}, () => {});

    const reqUrl = new URL(req.url);
    const resource = reqUrl.pathname.replace(/\/+$/, "").split("/").pop();

    const { data: brands, error: brandsError } = await db.rpc("api_company_brands", { p_company_id: companyId });
    if (brandsError) throw brandsError;
    const brandList = (brands || []) as { id: string; name: string }[];

    if (resource === "brands") return json({ data: brandList });

    if (resource !== "artwork" && resource !== "production") {
      return json({ error: "unknown endpoint; use /brands, /artwork or /production" }, 404);
    }

    // Optional ?brand= (name, case-insensitive, or id). Omitted = all brands, each row tagged.
    const brandParam = (reqUrl.searchParams.get("brand") || "").trim();
    let brandId: string | null = null;
    if (brandParam) {
      const hit = UUID.test(brandParam)
        ? brandList.find((b) => b.id === brandParam)
        : brandList.find((b) => b.name.toLowerCase() === brandParam.toLowerCase());
      if (!hit) return json({ error: `unknown brand "${brandParam}"; see /brands` }, 404);
      brandId = hit.id;
    }

    const fn = resource === "artwork" ? "api_company_artwork" : "api_company_production";
    const { data, error } = await db.rpc(fn, { p_company_id: companyId, p_brand_id: brandId });
    if (error) throw error;
    return json({ data: data || [] });
  } catch (error) {
    console.error("customer-api error:", error);
    return json({ error: "internal error" }, 500);
  }
});
