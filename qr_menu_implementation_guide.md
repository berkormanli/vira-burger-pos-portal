# QR Menu — Restaurant Scoping & Image URLs

This guide describes two changes the QR menu web app needs to implement so it correctly handles the multi-restaurant PocketBase schema and renders product images.

The QR menu is a separate web app that reads from the same PocketBase as the POS portal. It already understands the `menu_categories` / `menu_items` collections described in [`pocketbase_schema.md`](./pocketbase_schema.md). This guide adds:

1. **Restaurant resolution** — the QR menu must scope its menu to a single restaurant (vira_burger or vira_pilav) selected from the URL.
2. **Image URL rendering** — the `image` field on `menu_items` is a PocketBase file and must be resolved via `pb.files.getURL` with thumb sizing.

---

## 1. Restaurant Resolution

### 1.1 Why scoping is required

The POS portal now seeds **two restaurants** and assigns categories to one of them via the `menu_categories.restaurant` relation. A single QR scan must show one restaurant's menu — never the union of both.

The relevant restaurant slugs are:

| Slug | Name | Concept |
| --- | --- | --- |
| `vira_burger` | Vira Burger & Grill | Burger-focused menu (5 categories) |
| `vira_pilav` | Vira Pilav | Pilav-focused menu (4 categories) |

Slug field on the `restaurants` collection is plain text, lowercased, no spaces.

### 1.2 How the QR menu receives the restaurant

A printed QR code or table tent encodes a URL of the shape:

```
https://menu.viraburger.com/?r=vira_burger
https://menu.viraburger.com/?r=vira_pilav
```

The `r` query parameter is the restaurant **slug**. The QR menu must:

1. Read `r` from the URL on page load.
2. Resolve it to a `restaurants` record by slug.
3. Use that record's `id` to filter categories and items.

> If `r` is missing or unknown, render a friendly "QR code is invalid" page. Do not show the wrong restaurant's menu.

### 1.3 Lookup pattern

```js
import PocketBase from 'pocketbase';

const pb = new PocketBase('https://pocketbase.pulsarsoftwares.com');

async function resolveRestaurantBySlug(slug) {
  if (!slug) return null;
  // Slug is plain text, but escape any quotes just in case.
  const safeSlug = String(slug).replace(/"/g, '\\"');
  try {
    return await pb.collection('restaurants').getFirstListItem(
      `slug = "${safeSlug}"`,
    );
  } catch (error) {
    if (error?.status === 404) return null;
    throw error;
  }
}
```

On first load, call this once and cache the result for the page session:

```js
const params = new URLSearchParams(window.location.search);
const slug = params.get('r');
const restaurant = await resolveRestaurantBySlug(slug);

if (!restaurant) {
  renderInvalidQrScreen();
  throw new Error('Unknown restaurant slug');
}
```

### 1.4 Fetching the scoped menu

Once you have `restaurant.id`, fetch categories scoped to that restaurant and the items that belong to those categories.

```js
async function loadMenu(restaurantId) {
  const categories = await pb.collection('menu_categories').getFullList({
    sort: 'order',
    filter: `restaurant = "${restaurantId}" && qr_hidden != true`,
  });

  if (categories.length === 0) {
    return { categories: [], items: [] };
  }

  // Items marked `qr_hidden` are sold at the POS only (extras, option
  // products) and must not appear in the customer menu.
  const items = await pb.collection('menu_items').getFullList({
    filter: `qr_hidden != true && (${categories
      .map((cat) => `category = "${cat.id}"`)
      .join(' || ')})`,
  });

  // Group items by category for easier rendering.
  const itemsByCategory = new Map();
  for (const item of items) {
    if (!itemsByCategory.has(item.category)) {
      itemsByCategory.set(item.category, []);
    }
    itemsByCategory.get(item.category).push(item);
  }

  return {
    categories: categories
      .map((cat) => ({
        id: cat.id,
        name: cat.name,
        items: itemsByCategory.get(cat.id) || [],
      }))
      .filter((cat) => cat.items.length > 0),
    items,
  };
}
```

Notes:

- Filtering categories by `restaurant` automatically excludes the other restaurant's categories.
- The items filter uses `category = "id1" || category = "id2"` to avoid loading every item in the system. PocketBase supports `||` (OR) in filter expressions.
- Do not filter `menu_items` by `restaurant` directly. The field is on `menu_categories`, and items inherit it via the relation. Adding `restaurant` to `menu_items` would create drift.

### 1.5 Edge cases

| Case | Behavior |
| --- | --- |
| `?r=` is empty | Show "invalid QR" screen. |
| Slug does not exist in PB | Show "invalid QR" screen. |
| Restaurant exists but has zero categories | Show "menu coming soon" screen. Do not fall back to other restaurants' menus. |
| Network error on `restaurants` lookup | Show a retry button. Do not silently render an empty menu. |
| User changes the `?r=` value in the URL bar | Treat as a fresh navigation: re-resolve and reload menu. |

### 1.6 Do not do this

- Do not load all categories and filter client-side. PB will return both restaurants' categories and the QR menu would render the wrong one if any code path forgets the filter.
- Do not hardcode `vira_burger` or `vira_pilav` as the default slug. The QR code is the source of truth.
- Do not show a category labeled "ekstralar", "soslar", or "icecekler" if it belongs to a different restaurant than the scanned QR's restaurant.

---

## 2. Image URLs

### 2.1 Why `pb.files.getURL` is required

`menu_items.image` is a PocketBase `file` field, not a plain string. The stored value is just a filename; the URL is computed by joining the PocketBase base URL, the collection id, the record id, and the filename:

```
{PB_URL}/api/files/{collectionId}/{recordId}/{filename}
```

Using `pb.files.getURL` is the only safe way to build that URL because the collection id is opaque and PocketBase can rotate it.

### 2.2 Basic usage

```js
const record = await pb.collection('menu_items').getOne(itemId);
const imageUrl = record.image
  ? pb.files.getURL(record, record.image, { thumb: '300x300' })
  : null;
```

Available thumbs (auto-generated by PocketBase): `100x100`, `300x300`. Use them by passing the `thumb` option. Without `thumb`, you get the original file at full resolution.

### 2.3 Size guide

| Surface | Recommended thumb | Why |
| --- | --- | --- |
| Menu list card thumbnail | `100x100` | Small grid tile, saves bandwidth |
| Product detail / hero | `300x300` | Best balance of quality and weight |
| Retina displays | `300x300` with `srcset` | Cover 2x DPI without shipping the original |

### 2.4 Responsive `srcset`

If your design supports it, build a `srcset` so mobile users download the smaller thumb:

```js
function imageSrcset(record, filename) {
  if (!record || !filename) return '';
  return [
    `${pb.files.getURL(record, filename, { thumb: '100x100' })} 100w`,
    `${pb.files.getURL(record, filename, { thumb: '300x300' })} 300w`,
  ].join(', ');
}
```

In a Svelte component:

```svelte
<img
  src={item.image ? pb.files.getURL(item, item.image, { thumb: '300x300' }) : '/placeholder.png'}
  srcset={item.image ? imageSrcset(item, item.image) : ''}
  sizes="(max-width: 600px) 100px, 300px"
  alt={item.name}
  loading="lazy"
  decoding="async"
/>
```

### 2.5 Placeholder fallback

Items do not have a required image. Always render a placeholder when `image` is empty or the file fetch fails:

```svelte
{#if item.image}
  <img src={...} alt={item.name} />
{:else}
  <div class="image-placeholder" aria-hidden="true">
    {item.name.charAt(0)}
  </div>
{/if}
```

Keep a per-restaurant default placeholder (e.g. `vira-burger-placeholder.png`, `vira-pilav-placeholder.png`) so the visual identity matches the scanned brand.

### 2.6 Caching and performance

- PocketBase file URLs are immutable per filename, so the browser cache works as long as the filename does not change. The POS portal uploads a new file when an image is replaced, which gets a new filename.
- Use `loading="lazy"` for any image below the fold.
- Prefer WebP / AVIF uploads on the POS side. PocketBase serves them as-is (no transcoding) — the `mimeTypes` filter on the field is `image/png`, `image/jpeg`, `image/webp`. If you want AVIF, ask the POS team to widen the allowlist.

### 2.7 Do not do this

- Do not build the URL by string concatenation. Collection id and record id are PocketBase internals.
- Do not strip the `thumb` parameter and assume PocketBase will return the original. It will, but you lose the bandwidth win and most clients should not need a >300px product image.
- Do not skip the `record.image` check. An empty string is falsy, but PocketBase can also store the literal filename when the upload is in progress — guard for that.

---

## 3. End-to-end Example

Putting the two pieces together in a Svelte 5 page:

```svelte
<script>
  import { onMount } from 'svelte';
  import PocketBase from 'pocketbase';

  const pb = new PocketBase('https://pocketbase.pulsarsoftwares.com');

  let restaurant = $state(null);
  let categories = $state([]);
  let loadError = $state('');
  let isLoading = $state(true);

  function imageUrl(item, thumb = '300x300') {
    return item?.image ? pb.files.getURL(item, item.image, { thumb }) : '';
  }

  onMount(async () => {
    const slug = new URLSearchParams(window.location.search).get('r');

    if (!slug) {
      loadError = 'QR kodu geçersiz. Lütfen masadaki karekodu tarayın.';
      isLoading = false;
      return;
    }

    try {
      const safeSlug = slug.replace(/"/g, '\\"');
      restaurant = await pb.collection('restaurants').getFirstListItem(
        `slug = "${safeSlug}"`,
      );

      const cats = await pb.collection('menu_categories').getFullList({
        sort: 'order',
        filter: `restaurant = "${restaurant.id}" && qr_hidden != true`,
      });

      if (cats.length === 0) {
        categories = [];
        isLoading = false;
        return;
      }

      const items = await pb.collection('menu_items').getFullList({
        filter: `qr_hidden != true && (${cats.map((c) => `category = "${c.id}"`).join(' || ')})`,
      });

      const byCat = new Map(cats.map((c) => [c.id, []]));
      for (const item of items) byCat.get(item.category)?.push(item);

      categories = cats
        .map((c) => ({ ...c, items: byCat.get(c.id) || [] }))
        .filter((c) => c.items.length > 0);
    } catch (err) {
      if (err?.status === 404) {
        loadError = 'QR kodu geçersiz. Lütfen masadaki karekodu tarayın.';
      } else {
        loadError = 'Menü yüklenirken bir sorun oluştu. Lütfen tekrar deneyin.';
      }
    } finally {
      isLoading = false;
    }
  });
</script>

{#if loadError}
  <p class="error">{loadError}</p>
{:else if isLoading}
  <p>Yükleniyor...</p>
{:else if categories.length === 0}
  <p>Menü yakında hazır.</p>
{:else}
  <h1>{restaurant.name}</h1>
  {#each categories as cat (cat.id)}
    <section>
      <h2>{cat.name}</h2>
      <ul>
        {#each cat.items as item (item.id)}
          <li>
            <img
              src={imageUrl(item, '300x300')}
              srcset={item.image
                ? `${imageUrl(item, '100x100')} 100w, ${imageUrl(item, '300x300')} 300w`
                : ''}
              sizes="(max-width: 600px) 100px, 300px"
              alt={item.name}
              loading="lazy"
              decoding="async"
            />
            <h3>{item.name}</h3>
            <p>{item.ingredients?.join(', ')}</p>
            <span>{item.price} ₺</span>
          </li>
        {/each}
      </ul>
    </section>
  {/each}
{/if}
```

---

## 4. Implementation Checklist

- [ ] Read `?r=` from URL on page load; show "invalid QR" screen if missing or unknown.
- [ ] Resolve the slug against the `restaurants` collection; cache the record id for the session.
- [ ] Fetch `menu_categories` filtered by `restaurant = "<id>"`, sorted by `order`.
- [ ] Fetch `menu_items` with a single OR filter over those category ids.
- [ ] Group items by category before rendering.
- [ ] Use `pb.files.getURL(record, filename, { thumb: '100x100' | '300x300' })` for every product image.
- [ ] Add `loading="lazy"` and `decoding="async"` to off-fold product images.
- [ ] Build a `srcset` for retina support where the design uses high-DPI imagery.
- [ ] Render a placeholder (per-restaurant if possible) when `item.image` is empty.
- [ ] Do not hardcode restaurant slugs or names anywhere; the QR code is the source of truth.
- [ ] Do not bypass the `restaurant` filter on `menu_categories`; otherwise you will leak the other brand's menu.
- [ ] Confirm the `restaurants.slug` field is populated for both records in PB admin (the POS portal does not auto-set it during seeding).
