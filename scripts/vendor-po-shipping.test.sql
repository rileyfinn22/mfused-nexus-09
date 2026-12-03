-- Real trigger regression tests. All row changes are rolled back; no email is sent.
BEGIN;
DO $$
DECLARE
  source_po public.vendor_pos%ROWTYPE;
  source_order public.orders%ROWTYPE;
  other_order public.orders%ROWTYPE;
  test_po public.vendor_pos%ROWTYPE;
  linked_po public.vendor_pos%ROWTYPE;
BEGIN
  SELECT p.* INTO STRICT source_po FROM public.vendor_pos p
  JOIN public.orders o ON o.id = p.order_id AND o.company_id = p.company_id
  WHERE o.shipping_street IS NOT NULL LIMIT 1;
  SELECT * INTO STRICT source_order FROM public.orders WHERE id = source_po.order_id FOR UPDATE;

  INSERT INTO public.vendor_pos (company_id, order_id, vendor_id, po_number, status, total, po_type)
  VALUES (source_po.company_id, source_po.order_id, source_po.vendor_id, 'ADDRESS-TEST-' || gen_random_uuid(), 'created', 0, 'custom')
  RETURNING * INTO test_po;
  IF NOT test_po.ship_to_from_order OR
    ROW(test_po.ship_to_name,test_po.ship_to_street,test_po.ship_to_city,test_po.ship_to_state,test_po.ship_to_zip)
    IS DISTINCT FROM ROW(source_order.shipping_name,source_order.shipping_street,source_order.shipping_city,source_order.shipping_state,source_order.shipping_zip)
  THEN RAISE EXCEPTION 'New custom PO must inherit the complete saved order address'; END IF;
  RAISE NOTICE 'PASS: new PO inherits the complete saved destination';

  UPDATE public.orders SET shipping_name = 'Address Test Receiving', shipping_street = '12411 S 265 W, STE C',
    shipping_city = 'Draper', shipping_state = 'UT', shipping_zip = '84020' WHERE id = source_order.id;
  SELECT * INTO STRICT test_po FROM public.vendor_pos WHERE id = test_po.id;
  IF NOT test_po.ship_to_from_order OR ROW(test_po.ship_to_name,test_po.ship_to_street,test_po.ship_to_city,test_po.ship_to_state,test_po.ship_to_zip)
    IS DISTINCT FROM ROW('Address Test Receiving','12411 S 265 W, STE C','Draper','UT','84020')
  THEN RAISE EXCEPTION 'Order shipping edits must update all inherited PO address fields'; END IF;
  RAISE NOTICE 'PASS: order address edits update inherited POs';

  UPDATE public.vendor_pos SET ship_to_name = 'Alternate Receiving', ship_to_street = '169 South St',
    ship_to_city = 'South Hero', ship_to_state = 'VT', ship_to_zip = '05486' WHERE id = test_po.id;
  UPDATE public.orders SET shipping_street = 'Different order destination' WHERE id = source_order.id;
  SELECT * INTO STRICT test_po FROM public.vendor_pos WHERE id = test_po.id;
  IF test_po.ship_to_from_order OR ROW(test_po.ship_to_name,test_po.ship_to_street,test_po.ship_to_city,test_po.ship_to_state,test_po.ship_to_zip)
    IS DISTINCT FROM ROW('Alternate Receiving','169 South St','South Hero','VT','05486')
  THEN RAISE EXCEPTION 'Order edits must not overwrite explicit PO destinations'; END IF;
  RAISE NOTICE 'PASS: a PO-specific destination remains unchanged';

  UPDATE public.vendor_pos SET ship_to_name = NULL, ship_to_street = NULL, ship_to_city = NULL,
    ship_to_state = NULL, ship_to_zip = NULL WHERE id = test_po.id;
  SELECT * INTO STRICT test_po FROM public.vendor_pos WHERE id = test_po.id;
  IF NOT test_po.ship_to_from_order OR test_po.ship_to_street <> 'Different order destination'
  THEN RAISE EXCEPTION 'Clearing a PO override must restore its saved order destination'; END IF;
  RAISE NOTICE 'PASS: clearing the override restores the saved order destination';

  -- A PO that only carries a location label must still end up with a printable destination.
  SELECT * INTO STRICT source_order FROM public.orders WHERE id = source_po.order_id;
  UPDATE public.vendor_pos SET ship_to_name = 'NY12095', ship_to_street = NULL, ship_to_city = NULL,
    ship_to_state = NULL, ship_to_zip = NULL WHERE id = test_po.id;
  SELECT * INTO STRICT test_po FROM public.vendor_pos WHERE id = test_po.id;
  IF test_po.ship_to_name <> 'NY12095' OR test_po.ship_to_street IS DISTINCT FROM source_order.shipping_street
    OR test_po.ship_to_city IS DISTINCT FROM source_order.shipping_city
    OR test_po.ship_to_state IS DISTINCT FROM source_order.shipping_state
    OR test_po.ship_to_zip IS DISTINCT FROM source_order.shipping_zip
  THEN RAISE EXCEPTION 'A PO holding only a location label must keep the label and gain the order street, city, state and zip'; END IF;
  IF test_po.ship_to_from_order THEN RAISE EXCEPTION 'A PO carrying its own label must not be treated as a plain copy of the order'; END IF;
  RAISE NOTICE 'PASS: a location-label PO keeps its label and is filled in from the order';

  -- An older PO left with blank parts must be completed from the order the next time the order address is filled in.
  UPDATE public.orders SET shipping_street = '', shipping_city = '', shipping_state = '', shipping_zip = '' WHERE id = source_order.id;
  UPDATE public.vendor_pos SET ship_to_street = '', ship_to_city = '', ship_to_state = '', ship_to_zip = '' WHERE id = test_po.id;
  UPDATE public.orders SET shipping_street = '500 Late Ave', shipping_city = 'Reno',
    shipping_state = 'NV', shipping_zip = '89501' WHERE id = source_order.id;
  SELECT * INTO STRICT test_po FROM public.vendor_pos WHERE id = test_po.id;
  IF test_po.ship_to_name <> 'NY12095' OR test_po.ship_to_street <> '500 Late Ave'
    OR test_po.ship_to_city <> 'Reno' OR test_po.ship_to_state <> 'NV' OR test_po.ship_to_zip <> '89501'
  THEN RAISE EXCEPTION 'A PO left with blank address parts must be completed from the order when the order address is filled in'; END IF;
  RAISE NOTICE 'PASS: blank PO address parts are completed from the order';

  -- A PO that follows the order must follow it when it is moved to a different order.
  SELECT o.* INTO other_order FROM public.orders o
  WHERE o.company_id = source_order.company_id AND o.id <> source_order.id
    AND o.shipping_street IS NOT NULL AND o.shipping_street <> '' LIMIT 1;
  IF FOUND THEN
    INSERT INTO public.vendor_pos (company_id, order_id, vendor_id, po_number, status, total, po_type)
    VALUES (source_po.company_id, source_order.id, source_po.vendor_id, 'ADDRESS-TEST-' || gen_random_uuid(), 'created', 0, 'custom')
    RETURNING * INTO linked_po;
    UPDATE public.vendor_pos SET order_id = other_order.id WHERE id = linked_po.id;
    SELECT * INTO STRICT linked_po FROM public.vendor_pos WHERE id = linked_po.id;
    IF NOT linked_po.ship_to_from_order OR ROW(linked_po.ship_to_name,linked_po.ship_to_street,linked_po.ship_to_city,linked_po.ship_to_state,linked_po.ship_to_zip)
      IS DISTINCT FROM ROW(other_order.shipping_name,other_order.shipping_street,other_order.shipping_city,other_order.shipping_state,other_order.shipping_zip)
    THEN RAISE EXCEPTION 'A PO that follows its order must pick up the destination of the order it is moved to'; END IF;
    RAISE NOTICE 'PASS: moving a following PO to another order carries that order destination';
  ELSE
    RAISE NOTICE 'SKIP: no second order with an address in this company to test reassignment';
  END IF;
END;
$$;
ROLLBACK;
