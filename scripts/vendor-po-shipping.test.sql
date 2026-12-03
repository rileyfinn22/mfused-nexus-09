-- Real trigger regression tests. All row changes are rolled back; no email is sent.
BEGIN;
DO $$
DECLARE
  source_po public.vendor_pos%ROWTYPE;
  source_order public.orders%ROWTYPE;
  test_po public.vendor_pos%ROWTYPE;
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
END;
$$;
ROLLBACK;