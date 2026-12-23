# Roadmap

## Nutrastrips API
- [x] Confirm the read-only customer API supports Nutrastrips brands, approved proofs, and production status without invoices, PO numbers, costs, vendors, or internal notes.
- [x] Deploy the customer API; unauthenticated requests return 401. A temporary staff-created key verified 25 brands, 65 approved-proof rows, 26 production rows, brand filtering, and no forbidden fields or browser errors.
- [x] Revoke the temporary verification key and confirm its requests now return 401; no active key remains.
- [ ] The user creates and copies the permanent key under Customers → Nutrastrips → API access; the full key is shown only once.

## Proof email recipient safeguards
- [x] Confirm recent Nutrastrips proof emails recorded all four recipients; inspect upload triggers and the published picker.
- [x] Add an explicit recipient review before sending and require an explicit send action so legacy upload callers cannot send automatically.
- [x] Deployed; live actionless, empty and outside-company requests rejected. Signed-in Nutrastrips review showed one selected recipient only; send intercepted, no real email sent. Seven regression checks passed.
- [ ] Confirm whether the reported company-wide emails followed upload alone or recipient selection; waiting on the user's workflow clarification.

## Mfused Missouri December purchase orders
- [x] Check both PDFs and match all 13 lines to existing Missouri Fatty bags and 1g/2g sleeves, without creating duplicate products.
- [x] Add MO-12479-AP as 11216 and MO-12985-AP as 11217, pending, with the PO pricing, terms, Scottsdale destination and January 8 expected delivery.
- [x] Verify both saved orders and all 13 product lines, rates, totals, destination and delivery date in the signed-in portal; no page errors. Totals are $5,232.00 / 24,000 units and $5,198.00 / 46,000 units.

## Order 11213 artwork count
- [x] Audit all eight products and their SKU-linked artwork: 15 historical records total, six current approved proofs, and nine unapproved customer uploads; the two shipper products have no approved proof.
- [x] Verify the signed-in order page shows only six approved cards, one per product with an approved proof, with no historical uploads or page errors.
- [x] Restrict invoice artwork to the same company-scoped current approved proofs; two regression checks passed, and signed-in invoice 11181 shows two approved cards with zero unapproved historical files or page errors.

## Invoice memo and number layout
- [x] Show the saved order memo on the invoice screen and every downloaded or emailed invoice PDF without replacing invoice notes.
- [x] Keep large quantities, unit prices, line amounts, and totals on one line in invoice PDFs.
- [x] Three regression checks passed; signed-in invoice 11203 and its downloaded two-page PDF show the full memo, all 14 line amounts, the $121,658.20 total, and every large quantity on one line with no page errors.

## Jefe2 SKU correction
- [x] Replace JEFE-V2 with JEFE2 in all 43 affected Mfused product SKUs through the artwork-safe rekey process; fixed the authenticated trigger permission required for relinking.
- [x] Update 124 exact-matching copied item numbers across 9 orders, including 11210 and 11211, without changing quantities, prices, or totals.
- [x] Verify all 43 corrected products and zero old SKU references in their artwork/order-line scope; orders 11210 and 11211 show every JEFE2 item number on screen, with approved artwork for all 10 and 23 SKUs respectively and no page errors.

## Jefe 2 product naming
- [x] Rename every catalog product containing Jefe V2 to Jefe 2.
- [x] Carry the corrected product names onto new Mfused orders 11210 and 11211 without changing SKUs, artwork links, quantities, or prices.
- [x] Verify the catalog and both orders on screen: 64 product records and all 33 new-order lines use Jefe 2, with zero remaining Jefe V2 product names and no page errors.

## Mfused WA October purchase orders
- [x] Match all 33 customer item numbers to existing Mfused products; all 33 existed uniquely, so no products were created.
- [x] Create orders for WA-101426-AP-GK and WA-101426-AP-CL with the PDF quantities, $0.218 pricing, totals, addresses, and December 2 due date.
- [x] Verify orders 11210 and 11211 and all 33 lines in saved records and in the signed-in portal; correct PO numbers, addresses, rates, totals, units, and December 2 expected delivery confirmed with no page errors.

## Vireo NY production and invoices
- [x] Move orders 11168 and 11204–11209 into production through the portal's Process Order workflow.
- [x] Confirm each order has exactly one full invoice with the corrected order total and no duplicate invoice; all seven verified on screen and in saved records.

## Vireo NY PO NY-PO-603272
- [x] Create order 11209 for 20,400 pieces of NC-303017 at $0.185 each, totaling $3,774.00, with the PO's billing and Johnstown shipping addresses.
- [x] Verify the saved order and its price, quantity, total, and addresses in the signed-in portal.

## Claybourne Co. initial stock order
- [x] Create all 16 spreadsheet products using customer SKU and Item name; attach them to the existing Claybourne Co. company and remove the duplicate company record created by mistake.
- [x] Create order 11203 with the 14 nonzero lines and verify 1,228,500 units and $121,658.20.
- [x] Confirm the saved products and order read back correctly in the signed-in portal: 14 lines with correct SKUs, rates, and amounts; shipping to Arron Decoud, 1320 W Oleander Ave, Perris, CA 92571.

## Order artwork links and duplicate approvals
- [x] Re-link nine Vireo artwork files filed under exact customer item IDs to the product SKU without changing file contents or approval status.
- [x] Scope order artwork to the order company and verify the affected Vireo orders in the signed-in portal.
- [x] Reconnect all ten order 11198 lines from placeholders to their real Best 365 products; show only approved proofs and preserve separate front/back files. Ten approved cards and All artwork approved verified in the signed-in portal.
- [x] Archive 18 superseded same-side approved versions; keep one current front and one current back per SKU. Database replacement checks and three regression tests passed; vendor PO artwork choices also use approved files only.

## Customer size and specification notes
- [x] Add optional, clearly prompted size/specification notes to individual and batch product creation and artwork upload, including the quick file picker; save through existing description/notes fields.
- [x] Signed-in artwork dialog shows size/specification guidance and accepts notes; five product request/SKU regression checks passed and compilation is clean. Batch descriptions and quick-upload notes use existing save paths; no real customer products, uploads, or emails created during verification.

## Order shipping address on purchase orders
- [x] Going forward: every PO auto-fills its ship-to from its order; a PO holding only a location label or blank parts gains the missing pieces from the order; a fully typed different destination stays untouched; a PO that follows the order re-inherits when moved to another order. Seven rollback-only database checks passed.
- [x] Preserve the entered order address and carry it to new POs; keep inherited addresses current without overwriting explicit PO destinations.
- [x] Ensure PO screens, downloads, and email attachments use the saved destination; backfill only empty destinations.
- [x] Four rollback-only database checks passed through the database tool (shell role cannot write orders); eight unit tests passed. Signed-in PO 3318 screen, downloaded PDF, and intercepted email PDF show the saved destination; delayed company-default test preserves typed address. No real email sent.

## Proof notification recipients
- [x] Add explicit recipient selection with nothing preselected.
- [x] Validate company-scoped recipients, deploy, and test the signed-in selection flow with actual company recipients; send intercepted, no customer email sent. Eight tests passed; deployed function rejects empty and outside-company selections.

## Shipped quantity invoice drift
- [x] Include shipped-quantity changes in automatic invoice recalculation.
- [x] Verify a 400-piece reduction at $0.218 reduces the invoice by $87.20 (rollback-only regression failed before, passed after).
- [x] Reconcile invoice 11052 and confirm $13,217.30 through the signed-in portal; QuickBooks update remains a staff action.

## Incorrect order numbering
- [x] Restore the shared counter and prevent timestamp-sized numbers from advancing it.
- [x] Remove browser numbering from the order editor and other creation paths.
- [x] Correct the three affected orders and their unsynced invoice numbers; verify the displayed result.

## Customer art + product flow (approved plan 2026-11-03) — DONE
- [x] Customer upload: art attaches to a product (existing or quick-created); optional Specs/notes box (reused Description field, relabeled)
- [x] Staff view: customer spec notes shown on product art pages (proofs + customer art tabs)
- [x] Email: "Customer art submitted" alert now includes product specs (Carrie + admin list already subscribed)
- [x] Products page: "Customer added" badge for staff (products.created_by)
- [x] EditProduct: SKU change via rekey_product_sku RPC — one transaction, company-scoped, duplicate-safe (verified live)
- [x] "Notify customer" button on proofs view → send-proof-notification edge function emails company users, records proof_notified_at
- [x] Migration 0019_customer_product_flow applied; functions deployed
- [x] Verified: RPC happy path + duplicate rejection via REST; Playwright staff view shows specs card + button (did not click Notify — would email real customers)

## Artwork correspondence and linking
- [x] Ask customer questions without rejecting art, with selected recipients, reply-to sender, and company-scoped message history.
- [x] Edit proof notification subject/message and retain explicit recipient selection; no recipients preselected and no automatic CC/BCC.
- [x] Prevent repeat-request duplicate placeholders across customer creation dialogs; fix Edit Product overwriting the SKU before artwork rekeying and bulk upload changing SKU case. Existing duplicates/orphaned records are not automatically merged or reassigned.
- [x] User clarified selected-only artwork delivery, not removing Gmail or changing internal alerts. Eleven unit checks and rollback-only database checks passed. Signed-in question/proof dialogs verified with real company recipients, sends intercepted to avoid emailing customers; live function rejects empty/outside-company recipients. Mobile dialog checked. A real temporary product retry and SKU-save/readback retained its artwork; test data removed.
