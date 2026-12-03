# Roadmap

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
