CREATE TABLE public.artwork_messages (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 product_id uuid NOT NULL REFERENCES public.products(id),
 artwork_id uuid REFERENCES public.artwork_files(id) ON DELETE SET NULL,
 company_id uuid NOT NULL REFERENCES public.companies(id),
 message_type text NOT NULL CHECK (message_type IN ('question','proof')),
 subject text NOT NULL,
 message text NOT NULL,
 recipient_emails text[] NOT NULL,
 sender_id uuid NOT NULL,
 sender_email text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.artwork_messages TO authenticated;
GRANT ALL ON public.artwork_messages TO service_role;
ALTER TABLE public.artwork_messages ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Company members and staff read artwork correspondence" ON public.artwork_messages FOR SELECT TO authenticated USING (public.has_role(auth.uid(),'vibe_admin') OR public.user_has_company_access(auth.uid(),company_id));
CREATE INDEX artwork_messages_product_created ON public.artwork_messages(product_id,created_at DESC);