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

One row per product of the brand that has an approved VibePKG proof: the product and its
approved proof file, ready to display or download. Products without an approved proof yet
are not listed.

| Field | Meaning |
|---|---|
| `product_id` | Product id (stable) |
| `brand_id`, `brand` | Brand |
| `sku`, `product_name` | Product |
| `proof_id` | Id of the approved proof file; changes if a new proof is approved |
| `filename` | Proof file name |
| `file_url` | Link to download the proof |
| `preview_url` | Link to a preview image |
| `approved_at` | When the proof was approved |

## GET /production?brand=Dissolvd

The rows on your production sheet for the brand's orders.

| Field | Meaning |
|---|---|
| `id` | Row id (stable; use it to match updates) |
| `brand_id`, `brand` | Brand |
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
