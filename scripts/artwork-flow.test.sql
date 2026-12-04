-- Run through the database tool; sandbox SQL cannot execute protected customer RPCs.
-- All test data is rolled back. No customer artwork event is created and no email is sent.
BEGIN;
DO $$
DECLARE
 v_user uuid; v_source public.products%rowtype; v_product uuid; v_repeat uuid;
 v_request uuid := gen_random_uuid(); v_sku text; v_new_sku text;
 v_art uuid; v_rejected uuid; v_rejected_count integer;
BEGIN
 SELECT user_id INTO STRICT v_user FROM public.user_roles WHERE role='vibe_admin' LIMIT 1;
 PERFORM set_config('request.jwt.claim.sub',v_user::text,true);
 SELECT * INTO STRICT v_source FROM public.products WHERE brand_id IS NOT NULL LIMIT 1;
 v_product := public.create_customer_product_once(v_request,v_source.company_id,'RETRY TEST ' || v_request,v_source.brand_id,v_source.product_type,NULL,v_source.template_id);
 v_repeat := public.create_customer_product_once(v_request,v_source.company_id,'RETRY TEST ' || v_request,v_source.brand_id,v_source.product_type,NULL,v_source.template_id);
 IF v_repeat IS DISTINCT FROM v_product OR (SELECT count(*) FROM public.customer_product_requests WHERE request_id=v_request) <> 1 THEN RAISE EXCEPTION 'Retry must return one original product'; END IF;
 RAISE NOTICE 'PASS: same submission creates only one product';
 SELECT item_id INTO STRICT v_sku FROM public.products WHERE id=v_product;
 INSERT INTO public.artwork_files(company_id,sku,filename,artwork_url,artwork_type,is_approved) VALUES(v_source.company_id,v_sku,'regression.pdf','https://example.com/regression.pdf','vibe_proof',false) RETURNING id INTO v_art;
 v_new_sku := 'REKEY-TEST-' || v_product;
 PERFORM public.rekey_product_sku(v_product,v_new_sku);
 IF (SELECT sku FROM public.artwork_files WHERE id=v_art) IS DISTINCT FROM v_new_sku THEN RAISE EXCEPTION 'SKU update must preserve artwork linkage'; END IF;
 RAISE NOTICE 'PASS: original artwork remains linked after SKU change';
 SELECT count(*) INTO v_rejected_count FROM public.rejected_artwork_files WHERE original_artwork_id=v_art;
 INSERT INTO public.artwork_messages(product_id,artwork_id,company_id,message_type,subject,message,recipient_emails,sender_id,sender_email)
 VALUES(v_product,v_art,v_source.company_id,'question','Metallic finish?','Is this artwork supposed to be metallic?',ARRAY['selected@example.com'],v_user,'staff@example.com');
 IF NOT EXISTS(SELECT 1 FROM public.artwork_files WHERE id=v_art AND NOT is_approved AND sku=v_new_sku) OR (SELECT count(*) FROM public.rejected_artwork_files WHERE original_artwork_id=v_art) <> v_rejected_count THEN RAISE EXCEPTION 'Question must not approve or reject artwork'; END IF;
 RAISE NOTICE 'PASS: question history does not change artwork approval or archive status';
END $$;
ROLLBACK;