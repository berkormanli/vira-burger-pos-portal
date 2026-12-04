#!/usr/bin/env node
/**
 * scripts/pb_import_default_menu.js
 *
 * Imports the default Vira menu (Vira Burger & Grill + Vira Pilav) into a
 * PocketBase instance using the JS SDK.
 *
 * Uses sequential create/delete calls so it works on PB instances where the
 * Batch Web API is disabled (Settings → Application → Batch). The full seed
 * is 2 restaurants + 9 categories + 62 items, so ~75 round-trips.
 *
 * Prerequisites:
 *   1. The schema from `scripts/pb_migrate.js` must already be applied to
 *      the target PocketBase instance. This script does NOT create
 *      collections, fields, or relations.
 *   2. Node 18+ and `pocketbase` (already in devDependencies) installed.
 *
 * Usage:
 *   # interactive (will prompt for admin email/password):
 *   node scripts/pb_import_default_menu.js
 *
 *   # non-interactive (CI / scripts):
 *   PB_URL=https://pb.example.com \
 *   PB_ADMIN_EMAIL=admin@example.com \
 *   PB_ADMIN_PASSWORD=secret \
 *   node scripts/pb_import_default_menu.js
 *
 * Optional flags:
 *   --dry-run    Validate inputs and print the plan, but do not write.
 *   --reset      Delete existing categories/items for the two target
 *                restaurants before importing. Skips by default to
 *                avoid clobbering manual edits.
 *
 * What it does:
 *   - Authenticates as a superuser.
 *   - Upserts two restaurants (matched by slug):
 *       slug: vira_burger -> "Vira Burger & Grill"
 *       slug: vira_pilav   -> "Vira Pilav"
 *   - Deletes (only with --reset) and re-creates menu_categories scoped
 *     to each restaurant, then menu_items inside those categories.
 *   - Maps the source JSON's `contents` field onto the schema's
 *     `ingredients` field, and `price.amount` onto the schema's `price`.
 */

import PocketBase from 'pocketbase';
import readline from 'readline';

const DEFAULT_PB_URL = 'https://pocketbase.pulsarsoftwares.com';

function jsonCatalogToMenuCatalog(jsonCatalog) {
  return (jsonCatalog || []).map((category) => ({
    id: category.id || category.name,
    label: category.name || category.id,
    items: (category.items || []).map((item) => ({
      id: item.id || item.name,
      name: item.name,
      price: item.price?.amount ?? 0,
      ingredients: Array.isArray(item.contents) ? item.contents : [],
    })),
  }));
}

const VIRA_BURGER_CATALOG = jsonCatalogToMenuCatalog([
  {
    id: 'tavuk_burger_patates',
    name: 'tavuk_burger_patates',
    items: [
      { name: 'Çıtır Tavuk Burger', contents: ['140 gr çıtır tavuk göğüs', 'Iceberg / marul', 'Karabiber sos'], price: { amount: 390, currency: 'TRY' } },
      { name: 'Buffalo Burger', contents: ['140 gr çıtır tavuk göğüs', 'Iceberg / marul', 'Buffalo sos', 'Barbekü sos'], price: { amount: 410, currency: 'TRY' } },
    ],
  },
  {
    id: 'et_burger_patates',
    name: 'et_burger_patates',
    items: [
      { name: 'Vira Burger', contents: ['110 gr dana köfte', 'Cheddar peyniri', 'Füme antrikot', 'Chipotle relish sos'], price: { amount: 460, currency: 'TRY' } },
      { name: 'Mantar Burger', contents: ['110 gr dana köfte', 'Cheddar peyniri', 'Sotelenmiş mantar', 'Karabiber sos'], price: { amount: 450, currency: 'TRY' } },
      { name: 'Klas Burger', contents: ['110 gr dana köfte', 'Cheddar peyniri', 'Karamelize soğan', 'Burger sos'], price: { amount: 440, currency: 'TRY' } },
    ],
  },
  {
    id: 'ekstralar',
    name: 'ekstralar',
    items: [
      { name: 'Köfte', contents: ['110 gr'], price: { amount: 200, currency: 'TRY' } },
      { name: 'Çıtır Kanat', contents: ['2 adet'], price: { amount: 160, currency: 'TRY' } },
      { name: 'Çıtır Kanat', contents: ['4 adet'], price: { amount: 290, currency: 'TRY' } },
      { name: 'Tenders', contents: ['3 adet'], price: { amount: 190, currency: 'TRY' } },
      { name: 'El Yapımı Soğan Halkası', contents: [], price: { amount: 60, currency: 'TRY' } },
      { name: 'Patates Kızartması', contents: ['Standart'], price: { amount: 90, currency: 'TRY' } },
      { name: 'Patates Kızartması', contents: ['Trüf & parmesanlı'], price: { amount: 120, currency: 'TRY' } },
      { name: 'Patates Kızartması', contents: ['Baharatlı'], price: { amount: 100, currency: 'TRY' } },
    ],
  },
  {
    id: 'soslar',
    name: 'soslar',
    items: [
      { name: 'Karabiber Sos', contents: [], price: { amount: 35, currency: 'TRY' } },
      { name: 'Buffalo Sos', contents: [], price: { amount: 35, currency: 'TRY' } },
      { name: 'Barbekü Sos', contents: [], price: { amount: 30, currency: 'TRY' } },
      { name: 'Ranch Sos', contents: [], price: { amount: 30, currency: 'TRY' } },
      { name: 'Trüflü Mayonez', contents: [], price: { amount: 35, currency: 'TRY' } },
      { name: 'Sarımsaklı Mayonez', contents: [], price: { amount: 30, currency: 'TRY' } },
      { name: 'Acılı Mayonez', contents: [], price: { amount: 35, currency: 'TRY' } },
    ],
  },
  {
    id: 'icecekler',
    name: 'icecekler',
    items: [
      { name: 'Su', contents: [], price: { amount: 20, currency: 'TRY' } },
      { name: 'Küçük Çay', contents: [], price: { amount: 20, currency: 'TRY' } },
      { name: 'Büyük Çay', contents: [], price: { amount: 40, currency: 'TRY' } },
      { name: 'Türk Kahvesi', contents: [], price: { amount: 80, currency: 'TRY' } },
      { name: 'Soda', contents: [], price: { amount: 40, currency: 'TRY' } },
      { name: 'Ayran', contents: [], price: { amount: 60, currency: 'TRY' } },
      { name: 'Coca Cola', contents: [], price: { amount: 90, currency: 'TRY' } },
      { name: 'Coca Cola Zero', contents: [], price: { amount: 90, currency: 'TRY' } },
      { name: 'Ice Tea Şeftali', contents: [], price: { amount: 90, currency: 'TRY' } },
      { name: 'Ice Tea Limon', contents: [], price: { amount: 90, currency: 'TRY' } },
      { name: 'Fanta', contents: [], price: { amount: 90, currency: 'TRY' } },
      { name: 'Sprite', contents: [], price: { amount: 90, currency: 'TRY' } },
    ],
  },
]);

const VIRA_PILAV_CATALOG = jsonCatalogToMenuCatalog([
  {
    id: 'pilav_menu',
    name: 'pilav_menu',
    items: [
      { name: 'Sporcu Menü 50', contents: ['300 gr pilav', '50 gr tiftik tavuk', 'Ayran'], price: { amount: 280, currency: 'TRY' } },
      { name: 'Sporcu Menü 100', contents: ['300 gr pilav', '100 gr tiftik tavuk', 'Ayran'], price: { amount: 320, currency: 'TRY' } },
      { name: 'Sporcu Menü 150', contents: ['300 gr pilav', '150 gr tiftik tavuk', 'Ayran'], price: { amount: 360, currency: 'TRY' } },
      { name: 'Izgara Tavuk Menü', contents: ['300 gr pilav', '110 gr tavuk', 'Ayran'], price: { amount: 320, currency: 'TRY' } },
      { name: 'Çıtır Kanat Menü', contents: ['300 gr pilav', '2 adet çıtır tavuk', 'Ayran'], price: { amount: 340, currency: 'TRY' } },
    ],
  },
  {
    id: 'pilavlar',
    name: 'pilavlar',
    items: [
      { name: 'Tereyağlı Pilav', contents: ['250 gr pilav'], price: { amount: 180, currency: 'TRY' } },
      { name: 'Tiftik Tavuklu Pilav', contents: ['300 gr pilav', '50 gr tiftik tavuk'], price: { amount: 225, currency: 'TRY' } },
      { name: 'Nohut Pilav', contents: ['300 gr pilav', 'Nohut'], price: { amount: 215, currency: 'TRY' } },
      { name: 'Nohutlu Tiftik Pilav', contents: ['300 gr pilav', '50 gr tiftik tavuk', 'Nohut'], price: { amount: 255, currency: 'TRY' } },
      { name: 'Izgara Tavuk Pilav', contents: ['300 gr pilav', '110 gr tavuk'], price: { amount: 270, currency: 'TRY' } },
      { name: 'Izgara Tavuk Nohutlu Pilav', contents: ['300 gr pilav', '110 gr tavuk', 'Nohut'], price: { amount: 290, currency: 'TRY' } },
      { name: 'Çıtır Kanat Pilav', contents: ['300 gr pilav', '2 adet çıtır kanat'], price: { amount: 290, currency: 'TRY' } },
    ],
  },
  {
    id: 'ekstralar',
    name: 'ekstralar',
    items: [
      { name: 'Tiftik Tavuk', contents: ['100 gr'], price: { amount: 145, currency: 'TRY' } },
      { name: 'Izgara Tavuk', contents: ['110 gr'], price: { amount: 135, currency: 'TRY' } },
      { name: 'Pilav', contents: ['100 gr'], price: { amount: 65, currency: 'TRY' } },
      { name: 'Çıtır Kanat', contents: ['2 adet'], price: { amount: 160, currency: 'TRY' } },
      { name: 'Çıtır Kanat', contents: ['4 adet'], price: { amount: 290, currency: 'TRY' } },
      { name: 'Tenders', contents: ['3 adet'], price: { amount: 190, currency: 'TRY' } },
    ],
  },
  {
    id: 'icecekler',
    name: 'icecekler',
    items: [
      { name: 'Su', contents: [], price: { amount: 20, currency: 'TRY' } },
      { name: 'Küçük Çay', contents: [], price: { amount: 20, currency: 'TRY' } },
      { name: 'Büyük Çay', contents: [], price: { amount: 40, currency: 'TRY' } },
      { name: 'Türk Kahvesi', contents: [], price: { amount: 80, currency: 'TRY' } },
      { name: 'Soda', contents: [], price: { amount: 40, currency: 'TRY' } },
      { name: 'Ayran', contents: [], price: { amount: 60, currency: 'TRY' } },
      { name: 'Coca Cola', contents: [], price: { amount: 90, currency: 'TRY' } },
      { name: 'Coca Cola Zero', contents: [], price: { amount: 90, currency: 'TRY' } },
      { name: 'Ice Tea Şeftali', contents: [], price: { amount: 90, currency: 'TRY' } },
      { name: 'Ice Tea Limon', contents: [], price: { amount: 90, currency: 'TRY' } },
      { name: 'Fanta', contents: [], price: { amount: 90, currency: 'TRY' } },
      { name: 'Sprite', contents: [], price: { amount: 90, currency: 'TRY' } },
    ],
  },
]);

const RESTAURANTS = [
  { slug: 'vira_burger', name: 'Vira Burger & Grill', catalog: VIRA_BURGER_CATALOG },
  { slug: 'vira_pilav', name: 'Vira Pilav', catalog: VIRA_PILAV_CATALOG },
];

const args = process.argv.slice(2);
const DRY_RUN = args.includes('--dry-run');
const RESET = args.includes('--reset');

const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
const question = (query) => new Promise((resolve) => rl.question(query, resolve));

function logHeader(title) {
  console.log('\n' + '='.repeat(60));
  console.log(title);
  console.log('='.repeat(60));
}

async function authenticate(pb) {
  const email = process.env.PB_ADMIN_EMAIL || (await question('Admin Email: '));
  const password = process.env.PB_ADMIN_PASSWORD || (await question('Admin Password: '));
  console.log('\nAuthenticating...');
  await pb.collection('_superusers').authWithPassword(email, password);
  console.log('✓ Authenticated as superuser.');
}

async function ensureRestaurant(pb, { slug, name }) {
  try {
    const existing = await pb.collection('restaurants').getFirstListItem(
      `slug = "${slug.replace(/"/g, '\\"')}"`,
    );
    console.log(`! restaurants/${slug} already exists (id=${existing.id}), skipping create.`);
    return existing;
  } catch (err) {
    if (err?.status !== 404) throw err;
  }

  console.log(`→ Creating restaurant ${slug} ("${name}")...`);
  return await pb.collection('restaurants').create({ name, slug });
}

async function deleteExistingMenu(pb, restaurantId) {
  const filter = `restaurant = "${restaurantId.replace(/"/g, '\\"')}"`;
  const existingCats = await pb.collection('menu_categories').getFullList({ filter });
  if (!existingCats.length) {
    console.log(`! No existing categories for restaurant ${restaurantId}, nothing to reset.`);
    return;
  }

  console.log(`→ Deleting ${existingCats.length} existing categories (cascades items)...`);
  for (let i = 0; i < existingCats.length; i++) {
    await pb.collection('menu_categories').delete(existingCats[i].id);
    if ((i + 1) % 5 === 0 || i === existingCats.length - 1) {
      console.log(`  ...deleted ${i + 1}/${existingCats.length}`);
    }
  }
  console.log(`✓ Deleted ${existingCats.length} categories.`);
}

async function importCatalog(pb, restaurantId, catalog) {
  console.log(`→ Importing ${catalog.length} categories for restaurant ${restaurantId}...`);

  const createdCats = [];
  for (let i = 0; i < catalog.length; i++) {
    const cat = catalog[i];
    const record = await pb.collection('menu_categories').create({
      name: cat.label,
      order: i,
      restaurant: restaurantId,
    });
    createdCats.push({ id: record.id, name: cat.label, items: cat.items });
  }
  console.log(`✓ Created ${createdCats.length} categories.`);

  let totalItems = 0;
  for (const cat of createdCats) {
    for (const item of cat.items) {
      await pb.collection('menu_items').create({
        category: cat.id,
        name: item.name,
        price: item.price,
        ingredients: item.ingredients,
      });
      totalItems += 1;
    }
  }
  console.log(`✓ Created ${totalItems} items.`);
}

async function run() {
  const pbUrl = process.env.PB_URL || DEFAULT_PB_URL;
  const pb = new PocketBase(pbUrl);
  pb.autoCancellation(false);

  logHeader('PocketBase Default Menu Import');
  console.log(`Target URL : ${pbUrl}`);
  console.log(`Mode       : ${DRY_RUN ? 'dry-run (no writes)' : RESET ? 'reset + import' : 'import (idempotent upsert)'}`);

  if (DRY_RUN) {
    console.log('\n-- DRY RUN PLAN --');
    for (const r of RESTAURANTS) {
      const itemCount = r.catalog.reduce((sum, c) => sum + c.items.length, 0);
      console.log(`  • ${r.slug} (${r.name}): ${r.catalog.length} categories, ${itemCount} items`);
    }
    rl.close();
    return;
  }

  await authenticate(pb);

  for (const r of RESTAURANTS) {
    logHeader(`Restaurant: ${r.slug}`);
    const restaurant = await ensureRestaurant(pb, r);

    if (RESET) {
      await deleteExistingMenu(pb, restaurant.id);
    }

    await importCatalog(pb, restaurant.id, r.catalog);
  }

  logHeader('Done');
  console.log('All restaurants imported. Verify in PocketBase admin UI:');
  console.log(`  ${pbUrl}/_/#/collections?collectionId=restaurants`);
  console.log(`  ${pbUrl}/_/#/collections?collectionId=menu_categories`);
  console.log(`  ${pbUrl}/_/#/collections?collectionId=menu_items`);
  rl.close();
}

run().catch((err) => {
  console.error('\n× Import failed:', err?.message || err);
  if (err?.data) console.error(JSON.stringify(err.data, null, 2));
  rl.close();
  process.exit(1);
});
