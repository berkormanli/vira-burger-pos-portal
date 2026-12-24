# PocketBase Menu Schema

This document outlines the PocketBase schema used for the Vira Burger POS Portal menu system. You can share this with the developers of the separate menu web app so they know how to structure their queries and what fields to expect.

## 0. `restaurants` Collection
This collection lists the restaurants the menu is scoped to. The POS portal manages one menu per restaurant, and each `menu_categories` record may be assigned to one restaurant.

- **name:** `restaurants`
- **type:** `base`

### Fields
| Field Name | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `name` | `text` | Yes | Display name of the restaurant (e.g., "Vira Burger 1") |
| `slug` | `text` | No | URL-safe identifier (e.g., "vira-burger-1") |

The portal seeds two records on first migration: "Vira Burger 1" and "Vira Burger 2".

---

## 1. `menu_categories` Collection
This collection stores the categories of the menu (e.g., Burgers, Sides, Drinks).

- **name:** `menu_categories`
- **type:** `base`

### Fields
| Field Name | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `name` | `text` | Yes | The display name of the category (e.g., "Burgerler") |
| `order` | `number` | No | An optional number used for sorting the categories in the UI |
| `restaurant` | `relation` | No | Optional pointer to a `restaurants` record. Lets the POS portal keep a separate menu per restaurant. When unset, the category is treated as "unassigned" / shared. |
| `qr_hidden` | `bool` | No | When `true`, the category and all of its items are sold at the POS only and must **not** be shown in the customer QR menu. Missing/`false` means visible. |

---

## 2. `menu_items` Collection
This collection stores the individual products within the menu categories.

- **name:** `menu_items`
- **type:** `base`

### Fields
| Field Name | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `category` | `relation` | Yes | A relation field pointing to a record in the `menu_categories` collection. Used to group the items. |
| `name` | `text` | Yes | The display name of the product (e.g., "Classic Burger") |
| `price` | `number` | No | The numeric price of the product (minimum: 0; `required: false` allows `0` since PocketBase treats `required: true` on `number` as non-zero) |
| `order` | `number` | No | Sort position within the category (managed from the Menü screen). |
| `ingredients` | `json` | No | A JSON array of strings representing the ingredients (e.g., `["Brioche ekmek", "Et köfte"]`) |
| `image` | `file` | No | A single primary image for the product. Used in the QR menu. Auto-generates 100x100 and 300x300 thumbnails. |
| `qr_hidden` | `bool` | No | When `true`, the item is sold at the POS but must **not** be shown in the customer QR menu (extras, option products such as "Ekstra sos"). Missing/`false` means visible. |

> The restaurant for an item is inherited from its `category.restaurant`. Items do not have a direct `restaurant` field to avoid data duplication and drift.

---

## 2b. `terminal_settings` Collection (POS portal only)
Restaurant-wide settings of the POS terminals, one record per restaurant (unique index on `restaurant`). Not used by the QR menu app; signed-in accounts only.

| Field Name | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `restaurant` | `relation` | No | The `restaurants` record the settings belong to (empty = terminals without a restaurant). |
| `settings` | `json` | No | `{ kitchenFlow, trendyolCommission, onlineAutoItems: [<menu_items id>], tables: [{ id, name, zone }] }` |
| `printing` | `json` | No | Printer profiles, auto-print switches and the receipt header (`business`, logo as a data URL). `activeProfileId` / `kitchenProfileId` are only a default: each terminal keeps its own choice. |

The PocketBase address, the auth collection, the chosen restaurant and the sound switch are never synced; they stay in the terminal's localStorage.

---

## 2c. `online_orders` Collection (Chrome extension backup & menu mapping)
Stores every delivery-platform order captured by the Chrome extension (`chrome-extension/`), including full item names, descriptions, options/modifiers, notes, raw page text, and POS import status so orders are never lost even when platform menu items differ from POS items.

- **name:** `online_orders`
- **type:** `base`
- **unique index:** `idx_online_orders_external_id` on `external_id`
- **rules:** `listRule`, `viewRule`, `createRule`, `updateRule` = `@request.auth.id != ""`; `deleteRule` = `null` (superusers only)

| Field Name | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `restaurant` | `relation` | No | Optional pointer to a `restaurants` record. |
| `platform` | `text` | Yes | Delivery platform label (e.g., `"Trendyol"`). |
| `order_no` | `text` | No | Platform order number if detected on the page or URL. |
| `external_id` | `text` | Yes | Unique idempotency key for the captured order (e.g., `Trendyol-1188424617` or queue ID when no order number is found). |
| `customer` | `text` | No | Customer name, if extracted. |
| `note` | `text` | No | Customer/order note text. |
| `info` | `text` | No | Order header/info summary text. |
| `total` | `number` | No | Order total paid by the customer (`required: false` allows `0`). |
| `discount` | `number` | No | Seller-funded discount amount (`required: false` allows `0`). |
| `items` | `json` | No | Array of parsed items: `{ name, desc, options: [{ text, name, price }], quantity, total, rawText }`. |
| `raw_text` | `text` | No | Raw text snapshot of the order details container (up to 50,000 chars) for debugging or unparsed orders. |
| `raw_payload` | `json` | No | Full raw order object sent by the content script (including `summaryLines`, `trigger`, `parseFailed`). |
| `source_url` | `text` | No | URL of the vendor portal page where the order was captured. |
| `placed_at` | `text` | No | ISO timestamp of capture. |
| `pos_status` | `select` | No | `pending`, `imported`, `unmatched`, `duplicate`, `invalid`, or `parse_failed`. |
| `pos_ticket_id` | `text` | No | Resulting POS ticket ID (e.g., `ON-1188424617`). |
| `unmatched_items` | `json` | No | Array of platform item names that could not be matched to a POS menu item (used for menu mapping). |
| `mismatch` | `json` | No | `{ linesTotal, discount, total }` when parsed line totals minus discount do not match the order total. |

---

## 2d. `tickets` Collection (POS adisyonları)
Stores open and closed POS tickets per restaurant so multiple terminals stay in sync via realtime and historical sales survive browser resets.

- **name:** `tickets`
- **type:** `base`
- **indexes:**
  - `idx_tickets_restaurant_ticket_id` (unique on `restaurant, ticket_id`)
  - `idx_tickets_restaurant_status` (on `restaurant, status`)
  - `idx_tickets_restaurant_opened_at` (on `restaurant, opened_at`)
- **rules:** `listRule`, `viewRule`, `createRule`, `updateRule`, `deleteRule` = `@request.auth.id != ""`

| Field Name | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `restaurant` | `relation` | No | Optional pointer to a `restaurants` record. |
| `ticket_id` | `text` | Yes | POS ticket ID (e.g., `A-123456` or `ON-1188424617`). |
| `table_id` | `text` | No | Table ID (or `"online"` for platform orders). |
| `table_name` | `text` | No | Table display name. |
| `guest_name` | `text` | No | Customer name, if entered. |
| `note` | `text` | No | Ticket note. |
| `status` | `select` | Yes | `open` or `closed`. |
| `kitchen_status` | `select` | No | `pending`, `preparing`, `ready`, or `completed`. |
| `payment_method` | `select` | No | `cash`, `card`, or `online`. |
| `platform` | `text` | No | Delivery platform label for online orders (e.g., `"Trendyol"`). |
| `commission_rate` | `number` | No | Snapshot of the platform commission percentage (`0–100`; `required: false` allows `0`). |
| `total` | `number` | No | Ticket total (`required: false` allows `0`). |
| `items` | `json` | No | Array of ticket line objects (including `sentQuantity`, `status`, `paidAt`, `paidReceiptId`, `usage`). |
| `opened_at` | `text` | No | ISO timestamp when opened. |
| `closed_at` | `text` | No | ISO timestamp when closed. |
| `client_updated_at` | `text` | No | ISO timestamp used for conflict resolution during sync. |

---

## 3. Querying by restaurant

The POS portal filters categories with PocketBase filter expressions on the `restaurant` relation field.

Filter for a specific restaurant:

```js
pb.collection("menu_categories").getFullList({
  sort: "order",
  filter: `restaurant = "${restaurantId}"`,
});
```

Filter for unassigned (no restaurant set):

```js
pb.collection("menu_categories").getFullList({
  filter: `restaurant = ""`,
});
```

---

## 4. Raw JSON Schema Definition (v0.23+ Format)
If the other app needs the raw JSON schema (the exact format expected by PocketBase's API), it is provided below:

```json
[
  {
    "name": "restaurants",
    "type": "base",
    "fields": [
      {
        "name": "name",
        "type": "text",
        "required": true
      },
      {
        "name": "slug",
        "type": "text",
        "required": false
      }
    ],
    "listRule": "",
    "viewRule": "",
    "createRule": null,
    "updateRule": null,
    "deleteRule": null
  },
  {
    "name": "menu_categories",
    "type": "base",
    "fields": [
      {
        "name": "name",
        "type": "text",
        "required": true
      },
      {
        "name": "order",
        "type": "number",
        "required": false
      },
      {
        "name": "restaurant",
        "type": "relation",
        "required": false,
        "collectionId": "<restaurants_collection_id>",
        "cascadeDelete": false,
        "maxSelect": 1
      },
      {
        "name": "qr_hidden",
        "type": "bool",
        "required": false
      }
    ],
    "listRule": "",
    "viewRule": "",
    "createRule": null,
    "updateRule": null,
    "deleteRule": null
  },
  {
    "name": "menu_items",
    "type": "base",
    "fields": [
      {
        "name": "category",
        "type": "relation",
        "required": true,
        "collectionId": "<menu_categories_collection_id>",
        "cascadeDelete": true,
        "maxSelect": 1
      },
      {
        "name": "name",
        "type": "text",
        "required": true
      },
      {
        "name": "price",
        "type": "number",
        "required": false,
        "min": 0
      },
      {
        "name": "ingredients",
        "type": "json",
        "required": false,
        "maxSize": 2000000
      },
      {
        "name": "image",
        "type": "file",
        "required": false,
        "maxSelect": 1,
        "maxSize": 5242880,
        "mimeTypes": ["image/png", "image/jpeg", "image/webp"],
        "thumbs": ["100x100", "300x300"]
      },
      {
        "name": "qr_hidden",
        "type": "bool",
        "required": false
      }
    ],
    "listRule": "",
    "viewRule": "",
    "createRule": null,
    "updateRule": null,
    "deleteRule": null
  }
]
```

---

## 5. Image File URLs

The `image` field is publicly readable (viewRule is empty). To render a picture in the QR menu app, use the PocketBase JS SDK:

```js
import PocketBase from 'pocketbase';
const pb = new PocketBase('https://pocketbase.pulsarsoftwares.com');
const record = await pb.collection('menu_items').getOne(id);
const imageUrl = record.image
  ? pb.files.getURL(record, record.image, { thumb: '300x300' })
  : null;
```

The raw URL pattern is: `{PB_URL}/api/files/{collectionId}/{recordId}/{filename}`.

---

## 6. Terminal sign-in (POS portal)

The POS portal authenticates its terminal against a PocketBase auth
collection. The collection name is configurable in the terminal
(**Ayarlar → Yetkili koleksiyonu**) and defaults to `_superusers`.

```js
await pb.collection(collectionName).authWithPassword(identity, password);
```

- `identity` may be an e-mail address or a username, depending on the
  collection's auth settings.
- The auth token is stored by the SDK in `localStorage` under
  `pocketbase_auth`, so a terminal stays signed in between shifts.
- To give cashiers individual accounts instead of sharing one superuser,
  create an auth collection (for example `staff`) with a `name` and a
  `password` field, set `listRule`/`viewRule` to an empty string so the
  portal can read it, and point **Ayarlar → Yetkili koleksiyonu** at it.

## 7. How the POS portal reads the menu

1. `restaurants` — the portal picks the first record (or the one saved for
   this terminal) as the active restaurant.
2. `menu_categories` — filtered with `restaurant = "<restaurantId>"` and
   sorted by `order`.
3. `menu_items` — read in full and grouped by their `category` relation.

Writes are per record: creating, renaming and deleting a category or an item
touches only that record, so product photos and the menus of other
restaurants stay intact.

## 8. Inventory cost tracking (POS portal only)

The POS portal turns sales into material expense: each menu item has a
recipe, each material has a purchase price, and paid lines are priced with
them. There are no stock levels. Both collections are created by
`pnpm pb:migrate` and, unlike the menu, are **not** publicly readable (all
rules `null`, i.e. superusers only), so the QR menu app never sees costs.

### `inventory_items`

| Field Name | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `restaurant` | `relation` | No | Pointer to `restaurants`; the portal lists the materials of its active restaurant. |
| `name` | `text` | Yes | Material name, e.g. "Dana köfte". |
| `unit` | `select` | Yes | Unit recipes use: `gr`, `ml` or `adet`. |
| `price` | `number` | No | Purchase price per kg (for `gr`), per litre (for `ml`) or per piece (for `adet`). |

### `menu_item_recipes`

| Field Name | Type | Required | Description |
| :--- | :--- | :--- | :--- |
| `menu_item` | `relation` | Yes | The `menu_items` record (unique; deleted with the item). |
| `components` | `json` | No | `[{ "material": "<inventory_items id>", "quantity": 110 }, { "recipe": "<menu_items id>", "quantity": 30 }]`, quantity in the material's unit or the sub-recipe's `yield_unit`. |
| `yield_quantity` | `number` | No | How much the recipe makes (e.g. `8000`). `0` means the components are for one sold portion. |
| `yield_unit` | `select` | No | `gr`, `ml` or `adet`, the unit of `yield_quantity` and `portion`. |
| `portion` | `number` | No | How much of the batch one sale uses (e.g. `30`). `0` means the whole batch. |
| `as_material` | `bool` | No | The batch recipe can be used as a component (`recipe`) of other recipes. |

Cost of a component = `quantity / factor × price`, where `factor` is 1000
for `gr` and `ml` and 1 for `adet`. When a payment is taken, the portal
stores the usage and cost on each paid ticket line, so later price changes
do not rewrite earlier days.

For a batch recipe one sale costs `batch cost × portion / yield_quantity`.
A sub-recipe component costs `quantity / yield_quantity × batch cost` of that
recipe, and in the usage it is broken down into its raw materials.
