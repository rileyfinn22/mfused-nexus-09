// Staff-only artwork questions and proof notifications. Never send to unselected
// company users; questions leave the original artwork and its approval state untouched.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Resend } from "npm:resend@2.0.0";
import { renderEmail, paragraphsFromText, detailCard, buttons, escapeHtml } from "../_shared/emailLayout.ts";
import { validateArtworkMessage } from "./message.ts";
import { selectProofRecipients } from "./recipients.ts";

import { corsHeaders } from "npm:@supabase/supabase-js@2/cors";
import { z } from "npm:zod@3";

const PORTAL_URL = Deno.env.get("PUBLIC_APP_URL") || "https://vibepkgportal.com";
const FROM = "VibePKG Portal <noreply@vibepkgportal.com>";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });

Deno.serve(async (req) => {
  try {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return json({ error: "POST only" }, 405);

  const authHeader = req.headers.get("Authorization");
  if (!authHeader) return json({ error: "sign in required" }, 401);

  const backendUrl = Deno.env.get("SUPABASE_URL");
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY");
  if (!backendUrl || !serviceKey || !anonKey) return json({ error: "Email service unavailable" }, 500);
  const admin = createClient(backendUrl, serviceKey);
  const caller = createClient(backendUrl, anonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const { data: { user }, error: userError } = await caller.auth.getUser();
  if (userError || !user) return json({ error: "sign in required" }, 401);

  const { data: isAdmin } = await admin.rpc("has_role", { _user_id: user.id, _role: "vibe_admin" });
  if (!isAdmin) return json({ error: "staff only" }, 403);

  const BodySchema = z.object({
    product_id: z.string().uuid(),
    action: z.enum(["list_recipients", "send"]).optional(),
    message_type: z.enum(["proof", "question"]).default("proof"),
    artwork_id: z.string().uuid().optional(),
    recipient_emails: z.array(z.string().trim().email()).max(100).optional(),
    message: z.string().trim().min(1).max(5000).optional(),
    subject: z.string().trim().min(1).max(200).optional(),
  }).refine(body => body.message_type !== "question" || !!body.artwork_id, { message: "artwork_id is required for questions" });
  let body: z.infer<typeof BodySchema>;
  try {
    const parsed = BodySchema.safeParse(await req.json());
    if (!parsed.success) return json({ error: parsed.error.issues.map(issue => issue.message).join("; ") }, 400);
    body = parsed.data;
  } catch { return json({ error: "invalid json" }, 400); }
  const { product_id: productId, action, recipient_emails: selectedEmails, message_type: messageType, artwork_id: artworkId, message: rawMessage, subject: rawSubject } = body;

  const { data: product, error: productError } = await admin
    .from("products")
    .select("id, name, item_id, company_id")
    .eq("id", productId)
    .maybeSingle();
  if (productError) return json({ error: productError.message }, 500);
  if (!product) return json({ error: "product not found" }, 404);
  if (!product.item_id) return json({ error: "product has no SKU yet" }, 400);

  let artworkName = "";
  if (artworkId) {
    const { data: artwork, error: artworkError } = await admin.from("artwork_files").select("id, filename").eq("id", artworkId).eq("sku", product.item_id).eq("company_id", product.company_id).maybeSingle();
    if (artworkError) return json({ error: artworkError.message }, 500);
    if (!artwork) return json({ error: "artwork not found for this product" }, 404);
    artworkName = artwork.filename;
  }
  if (messageType === "proof") {
    const { count: proofCount, error: proofError } = await admin
      .from("artwork_files")
      .select("id", { count: "exact", head: true })
      .eq("sku", product.item_id)
      .eq("company_id", product.company_id)
      .or("artwork_type.is.null,artwork_type.neq.customer");
    if (proofError) return json({ error: proofError.message }, 500);
    if (!proofCount) return json({ error: "no proofs uploaded for this product yet" }, 400);
  }

  // Recipients: the company's portal users.
  const { data: roles, error: rolesError } = await admin
    .from("user_roles")
    .select("user_id")
    .eq("role", "company")
    .eq("company_id", product.company_id);
  if (rolesError) return json({ error: rolesError.message }, 500);

  const emails = new Set<string>();
  for (const r of roles ?? []) {
    const { data, error } = await admin.auth.admin.getUserById(r.user_id);
    if (error) return json({ error: "Could not load company recipients" }, 500);
    if (data?.user?.email) emails.add(data.user.email.toLowerCase());
  }
  if (emails.size === 0) return json({ error: "no portal users found for this company" }, 400);
  const defaultSubject = messageType === "question" ? `Question about artwork: ${product.name}` : `Proofs to review: ${product.name}`;
  if (action === "list_recipients") return json({ recipients: [...emails].sort(), subject: defaultSubject, message: messageType === "proof" ? validateArtworkMessage("proof", undefined) : "" });
  let message: string;
  try { message = validateArtworkMessage(messageType, rawMessage); } catch (error) { return json({ error: (error as Error).message }, 400); }
  const subject = typeof rawSubject === "string" && rawSubject.trim() ? rawSubject.trim().slice(0, 200) : defaultSubject;
  if (!user.email) return json({ error: "your account has no email address" }, 400);
  let recipients: string[];
  try {
    recipients = selectProofRecipients(selectedEmails, [...emails]);
  } catch (error) {
    return json({ error: (error as Error).message }, 400);
  }

  const { data: company } = await admin
    .from("companies")
    .select("name")
    .eq("id", product.company_id)
    .maybeSingle();
  const companyName = company?.name || "your company";

  const tab = messageType === "question" ? "customer" : "proofs";
  const url = `${PORTAL_URL}/artwork?tab=${tab}&sku=${encodeURIComponent(product.item_id)}`;
  const resend = new Resend(Deno.env.get("RESEND_API_KEY"));
  const sent = await resend.emails.send({
    from: FROM,
    to: recipients,
    reply_to: user.email,
    subject,
    html: renderEmail({
      documentLabel: messageType === "question" ? "ARTWORK QUESTION" : "PROOFS READY",
      heading: messageType === "question" ? `Question about ${product.name}` : `You have proofs to review for ${product.name}`,
      bodyHtml:
        paragraphsFromText(message) +
        detailCard([
          { label: "Company", value: escapeHtml(companyName) },
          { label: "Product", value: escapeHtml(product.name), emphasis: true },
          { label: "SKU", value: escapeHtml(product.item_id), mono: true },
          ...(artworkName ? [{ label: "Artwork", value: escapeHtml(artworkName) }] : []),
        ]) +
        buttons([{ label: messageType === "question" ? "View artwork" : "Review proofs", url }]),
      contactEmail: user.email,
      noReply: false,
    }),
  });
  if (sent.error) return json({ error: `Resend: ${JSON.stringify(sent.error)}` }, 500);

  const { error: historyError } = await admin.from("artwork_messages").insert({ product_id: product.id, artwork_id: artworkId ?? null, company_id: product.company_id, message_type: messageType, subject, message, recipient_emails: recipients, sender_id: user.id, sender_email: user.email });
  if (messageType === "proof") {
    await admin
      .from("products")
      .update({ proof_notified_at: new Date().toISOString() })
      .eq("id", product.id);
  }

  return json({ success: true, recipients: recipients.length, warning: historyError ? "Email sent, but the message history could not be saved." : undefined });
  } catch {
    return json({ error: "Artwork email service is temporarily unavailable. Please try again." }, 500);
  }
});