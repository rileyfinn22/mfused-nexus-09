ALTER TABLE public.vendor_pos ADD COLUMN ship_to_from_order boolean NOT NULL DEFAULT false;
COMMENT ON COLUMN public.vendor_pos.ship_to_from_order IS 'True when the PO destination follows the saved parent order shipping address; false for a PO-specific destination.';

CREATE OR REPLACE FUNCTION public.vendor_po_preserve_ship_to()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE o public.orders%ROWTYPE; empty_address boolean;
BEGIN
  IF NEW.order_id IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO o FROM public.orders WHERE id = NEW.order_id AND company_id = NEW.company_id;
  IF NOT FOUND THEN RETURN NEW; END IF;
  empty_address := COALESCE(NULLIF(btrim(NEW.ship_to_name), ''), NULLIF(btrim(NEW.ship_to_street), ''), NULLIF(btrim(NEW.ship_to_city), ''), NULLIF(btrim(NEW.ship_to_state), ''), NULLIF(btrim(NEW.ship_to_zip), '')) IS NULL;
  IF empty_address THEN
    NEW.ship_to_name := o.shipping_name;
    NEW.ship_to_street := o.shipping_street;
    NEW.ship_to_city := o.shipping_city;
    NEW.ship_to_state := o.shipping_state;
    NEW.ship_to_zip := o.shipping_zip;
    NEW.ship_to_from_order := true;
  ELSE
    NEW.ship_to_from_order := ROW(NEW.ship_to_name, NEW.ship_to_street, NEW.ship_to_city, NEW.ship_to_state, NEW.ship_to_zip) IS NOT DISTINCT FROM ROW(o.shipping_name, o.shipping_street, o.shipping_city, o.shipping_state, o.shipping_zip);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.vendor_po_preserve_ship_to() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_vendor_po_preserve_ship_to BEFORE INSERT OR UPDATE OF ship_to_name, ship_to_street, ship_to_city, ship_to_state, ship_to_zip, order_id ON public.vendor_pos FOR EACH ROW EXECUTE FUNCTION public.vendor_po_preserve_ship_to();

CREATE OR REPLACE FUNCTION public.orders_sync_vendor_po_ship_to()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.vendor_pos SET
    ship_to_name = NEW.shipping_name, ship_to_street = NEW.shipping_street,
    ship_to_city = NEW.shipping_city, ship_to_state = NEW.shipping_state,
    ship_to_zip = NEW.shipping_zip
  WHERE order_id = NEW.id AND company_id = NEW.company_id AND ship_to_from_order;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.orders_sync_vendor_po_ship_to() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER trg_orders_sync_vendor_po_ship_to AFTER UPDATE OF shipping_name, shipping_street, shipping_city, shipping_state, shipping_zip ON public.orders FOR EACH ROW WHEN (ROW(OLD.shipping_name, OLD.shipping_street, OLD.shipping_city, OLD.shipping_state, OLD.shipping_zip) IS DISTINCT FROM ROW(NEW.shipping_name, NEW.shipping_street, NEW.shipping_city, NEW.shipping_state, NEW.shipping_zip)) EXECUTE FUNCTION public.orders_sync_vendor_po_ship_to();

UPDATE public.vendor_pos p SET ship_to_from_order = true
FROM public.orders o WHERE p.order_id = o.id AND p.company_id = o.company_id
AND ROW(p.ship_to_name, p.ship_to_street, p.ship_to_city, p.ship_to_state, p.ship_to_zip) IS NOT DISTINCT FROM ROW(o.shipping_name, o.shipping_street, o.shipping_city, o.shipping_state, o.shipping_zip);

UPDATE public.vendor_pos p SET ship_to_name = o.shipping_name, ship_to_street = o.shipping_street, ship_to_city = o.shipping_city, ship_to_state = o.shipping_state, ship_to_zip = o.shipping_zip
FROM public.orders o WHERE p.order_id = o.id AND p.company_id = o.company_id
AND COALESCE(NULLIF(btrim(p.ship_to_name), ''), NULLIF(btrim(p.ship_to_street), ''), NULLIF(btrim(p.ship_to_city), ''), NULLIF(btrim(p.ship_to_state), ''), NULLIF(btrim(p.ship_to_zip), '')) IS NULL;