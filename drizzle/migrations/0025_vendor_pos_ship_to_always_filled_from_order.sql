CREATE OR REPLACE FUNCTION public.vendor_po_preserve_ship_to()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  o public.orders%ROWTYPE;
  po_empty boolean;
  follows_previous_order boolean;
BEGIN
  IF NEW.order_id IS NULL THEN RETURN NEW; END IF;
  SELECT * INTO o FROM public.orders WHERE id = NEW.order_id AND company_id = NEW.company_id;
  IF NOT FOUND THEN RETURN NEW; END IF;

  po_empty := COALESCE(NULLIF(btrim(NEW.ship_to_name), ''), NULLIF(btrim(NEW.ship_to_street), ''), NULLIF(btrim(NEW.ship_to_city), ''), NULLIF(btrim(NEW.ship_to_state), ''), NULLIF(btrim(NEW.ship_to_zip), '')) IS NULL;
  follows_previous_order := TG_OP = 'UPDATE' AND OLD.order_id IS DISTINCT FROM NEW.order_id AND OLD.ship_to_from_order;

  IF po_empty OR follows_previous_order THEN
    NEW.ship_to_name := o.shipping_name;
    NEW.ship_to_street := o.shipping_street;
    NEW.ship_to_city := o.shipping_city;
    NEW.ship_to_state := o.shipping_state;
    NEW.ship_to_zip := o.shipping_zip;
    NEW.ship_to_from_order := true;
  ELSE
    NEW.ship_to_name := COALESCE(NULLIF(btrim(NEW.ship_to_name), ''), o.shipping_name);
    NEW.ship_to_street := COALESCE(NULLIF(btrim(NEW.ship_to_street), ''), o.shipping_street);
    NEW.ship_to_city := COALESCE(NULLIF(btrim(NEW.ship_to_city), ''), o.shipping_city);
    NEW.ship_to_state := COALESCE(NULLIF(btrim(NEW.ship_to_state), ''), o.shipping_state);
    NEW.ship_to_zip := COALESCE(NULLIF(btrim(NEW.ship_to_zip), ''), o.shipping_zip);
    NEW.ship_to_from_order := ROW(NEW.ship_to_name, NEW.ship_to_street, NEW.ship_to_city, NEW.ship_to_state, NEW.ship_to_zip) IS NOT DISTINCT FROM ROW(o.shipping_name, o.shipping_street, o.shipping_city, o.shipping_state, o.shipping_zip);
  END IF;
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.vendor_po_preserve_ship_to() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.orders_sync_vendor_po_ship_to()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  UPDATE public.vendor_pos SET
    ship_to_name = NEW.shipping_name, ship_to_street = NEW.shipping_street,
    ship_to_city = NEW.shipping_city, ship_to_state = NEW.shipping_state,
    ship_to_zip = NEW.shipping_zip
  WHERE order_id = NEW.id AND company_id = NEW.company_id AND ship_to_from_order;

  UPDATE public.vendor_pos SET
    ship_to_name = COALESCE(NULLIF(btrim(ship_to_name), ''), NEW.shipping_name),
    ship_to_street = COALESCE(NULLIF(btrim(ship_to_street), ''), NEW.shipping_street),
    ship_to_city = COALESCE(NULLIF(btrim(ship_to_city), ''), NEW.shipping_city),
    ship_to_state = COALESCE(NULLIF(btrim(ship_to_state), ''), NEW.shipping_state),
    ship_to_zip = COALESCE(NULLIF(btrim(ship_to_zip), ''), NEW.shipping_zip)
  WHERE order_id = NEW.id AND company_id = NEW.company_id AND NOT ship_to_from_order
    AND (NULLIF(btrim(ship_to_name), '') IS NULL OR NULLIF(btrim(ship_to_street), '') IS NULL
      OR NULLIF(btrim(ship_to_city), '') IS NULL OR NULLIF(btrim(ship_to_state), '') IS NULL
      OR NULLIF(btrim(ship_to_zip), '') IS NULL);

  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.orders_sync_vendor_po_ship_to() FROM PUBLIC, anon, authenticated;