ALTER TABLE public.customer_product_requests DROP CONSTRAINT customer_product_requests_product_id_fkey;
ALTER TABLE public.customer_product_requests ADD CONSTRAINT customer_product_requests_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;
ALTER TABLE public.artwork_messages DROP CONSTRAINT artwork_messages_product_id_fkey;
ALTER TABLE public.artwork_messages ADD CONSTRAINT artwork_messages_product_id_fkey FOREIGN KEY (product_id) REFERENCES public.products(id) ON DELETE CASCADE;