# VibePKG Customer API

Read-only access to your brands, artwork and production status, for showing in your own
portal. Call it from your server. Never put the key in a web page or app.

**Base URL:** `https://spxdyqdygsmzyngrqxni.supabase.co/functions/v1/customer-api`

**Auth:** send your key on every request:

```
Authorization: Bearer vpk_...
```

Every endpoint is `GET` and returns `{ "data": [...] }`. Errors return `{ "error": "..." }`
with status 401 (bad or revoked key), 404 (unknown endpoint or brand) or 500.

## Brand filter

`/artwork` and `/production` take an optional `?brand=` parameter. Use the brand's name
(not case-sensitive, e.g. `?brand=Sleep%20or%20Die`) or its `id` from `/brands`. Without it
you get every brand, and every row says which brand it belongs to. **When you show data to
one of your brands, always pass that brand.**

## GET /brands

```json
{ "data": [ { "id": "6f0c…", "name": "Dissolvd" } ] }
```

## GET /artwork?brand=Dissolvd

Customer art files and VibePKG proofs for the brand's products.

| Field | Meaning |
|---|---|
| `id` | File id |
| `brand_id`, `brand` | Brand |
| `sku`, `product_name` | Product the file belongs to |
| `kind` | `customer_art` (art you sent us) or `vibe_proof` (our proof) |
| `filename` | Original file name |
| `file_url`, `preview_url` | Links to the file and its preview |
| `approved`, `approved_at` | Whether and when it was approved |
| `uploaded_at` | When it was added |

## GET /production?brand=Dissolvd

The rows on your production sheet for the brand's orders.

| Field | Meaning |
|---|---|
| `id` | Row id (stable; use it to match updates) |
| `brand_id`, `brand` | Brand |
| `po_number` | Your PO number |
| `description` | What is being produced |
| `complete_date` | Expected or actual completion date |
| `delivery_date` | Expected delivery date |
| `status_notes` | Latest status / notes |
| `tracking_carrier`, `tracking_number`, `tracking_url` | Shipment tracking, once shipped |
| `ship_to_name`, `ship_to_street`, `ship_to_city`, `ship_to_state`, `ship_to_zip` | Ship-to address |
| `completed_at` | Set when the row is finished |

## Keeping in sync

Data changes during production, so poll every 15 minutes or so and match rows by `id`.

## Example

```bash
curl -H "Authorization: Bearer $VIBEPKG_API_KEY" \
  "https://spxdyqdygsmzyngrqxni.supabase.co/functions/v1/customer-api/production?brand=Dissolvd"
```
