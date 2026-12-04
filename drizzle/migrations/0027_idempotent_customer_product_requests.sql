CREATE TABLE public.customer_product_requests (
 request_id uuid PRIMARY KEY,
 user_id uuid NOT NULL,
 company_id uuid NOT NULL REFERENCES public.companies(id),
 product_id uuid NOT NULL REFERENCES public.products(id),
 request_payload jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.customer_product_requests TO service_role;
ALTER TABLE public.customer_product_requests ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.create_customer_product_once(p_request_id uuid,p_company_id uuid,p_name text,p_brand_id uuid,p_product_type text DEFAULT NULL,p_description text DEFAULT NULL,p_template_id uuid DEFAULT NULL)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path=public AS $$
DECLARE v_uid uuid := auth.uid(); v_saved public.customer_product_requests%rowtype; v_product uuid; v_payload jsonb;
BEGIN
 IF v_uid IS NULL OR NOT (public.has_role(v_uid,'vibe_admin') OR public.user_has_company_access(v_uid,p_company_id)) THEN RAISE EXCEPTION 'not allowed'; END IF;
 IF p_request_id IS NULL THEN RAISE EXCEPTION 'request ID is required'; END IF;
 v_payload := jsonb_build_array(p_company_id,btrim(p_name),p_brand_id,p_product_type,p_description,p_template_id);
 PERFORM pg_advisory_xact_lock(hashtextextended(p_request_id::text,0));
 SELECT * INTO v_saved FROM public.customer_product_requests WHERE request_id=p_request_id;
 IF FOUND THEN
  IF v_saved.user_id <> v_uid OR v_saved.request_payload IS DISTINCT FROM v_payload THEN RAISE EXCEPTION 'request does not match the original submission'; END IF;
  RETURN v_saved.product_id;
 END IF;
 v_product := public.create_customer_product(p_company_id,p_name,p_brand_id,p_product_type,p_description,p_template_id);
 INSERT INTO public.customer_product_requests(request_id,user_id,company_id,product_id,request_payload) VALUES(p_request_id,v_uid,p_company_id,v_product,v_payload);
 RETURN v_product;
END;
$$;
REVOKE ALL ON FUNCTION public.create_customer_product_once(uuid,uuid,text,uuid,text,text,uuid) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.create_customer_product_once(uuid,uuid,text,uuid,text,text,uuid) TO authenticated,service_role;