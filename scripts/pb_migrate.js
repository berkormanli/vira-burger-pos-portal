import PocketBase from 'pocketbase';
import readline from 'readline';

const pb = new PocketBase('https://pocketbase.pulsarsoftwares.com');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const question = (query) => new Promise((resolve) => rl.question(query, resolve));

/** Like `question`, but echoes `*` instead of the typed characters. */
function hiddenQuestion(query) {
  return new Promise((resolve) => {
    const write = rl._writeToOutput;
    rl._writeToOutput = (text) => {
      if (text.startsWith(query)) {
        rl.output.write(query + '*'.repeat(rl.line.length));
      } else if (text.includes('\n') || text.includes('\r')) {
        rl.output.write(text);
      } else {
        rl.output.write('*'.repeat(text.length));
      }
    };
    rl.question(query, (answer) => {
      rl._writeToOutput = write;
      resolve(answer);
    });
  });
}

async function getOrCreateCollection(schema) {
  const existing = await pb.collections
    .getFirstListItem(`name="${schema.name}"`)
    .catch(() => null);

  if (existing) {
    console.log(`! ${schema.name} already exists, skipping create.`);
    return existing;
  }

  const created = await pb.collections.create(schema);
  console.log(`✓ ${schema.name} created.`);
  return created;
}

async function ensureField(collection, fieldDef) {
  const hasField = (collection.fields || []).some((f) => f.name === fieldDef.name);
  if (hasField) {
    console.log(`! ${collection.name}.${fieldDef.name} already exists, skipping.`);
    return collection;
  }
  const updated = await pb.collections.update(collection.id, {
    fields: [...(collection.fields || []), fieldDef],
  });
  console.log(`✓ ${collection.name}.${fieldDef.name} added.`);
  return updated;
}

async function patchField(collection, fieldName, patch) {
  const fields = collection.fields || [];
  const current = fields.find((f) => f.name === fieldName);
  if (!current || Object.entries(patch).every(([key, value]) => current[key] === value)) {
    console.log(`! ${collection.name}.${fieldName} already up to date, skipping.`);
    return collection;
  }
  const updated = await pb.collections.update(collection.id, {
    fields: fields.map((f) => (f.name === fieldName ? { ...f, ...patch } : f)),
  });
  console.log(`✓ ${collection.name}.${fieldName} updated.`);
  return updated;
}

async function ensureRestaurantRecord(name) {
  const existing = await pb.collection('restaurants')
    .getFirstListItem(`name="${name.replace(/"/g, '\\"')}"`)
    .catch(() => null);
  if (existing) {
    console.log(`! restaurants/${name} already exists (id=${existing.id}), skipping.`);
    return existing;
  }
  const created = await pb.collection('restaurants').create({ name });
  console.log(`✓ restaurants/${name} created (id=${created.id}).`);
  return created;
}

async function runMigration() {
  console.log('--- PocketBase Menu Migration ---');
  console.log('This script will create the necessary collections for the menu system.');

  const email = process.env.PB_ADMIN_EMAIL || await question('Admin Email: ');
  const password = process.env.PB_ADMIN_PASSWORD || await hiddenQuestion('Admin Password: ');

  try {
    console.log('Authenticating...');
    await pb.collection('_superusers').authWithPassword(email, password);
    console.log('Successfully authenticated as admin.');

    // 1. Create restaurants collection (must exist before menu_categories.restaurant can reference it)
    console.log('\nCreating restaurants collection...');
    const restaurants = await getOrCreateCollection({
      name: 'restaurants',
      type: 'base',
      fields: [
        {
          name: 'name',
          type: 'text',
          required: true,
        },
        {
          name: 'slug',
          type: 'text',
          required: false,
        },
      ],
      listRule: '',
      viewRule: '',
      createRule: null,
      updateRule: null,
      deleteRule: null,
    });

    // 2. Seed the two restaurants (idempotent via name lookup)
    console.log('\nSeeding restaurants...');
    await ensureRestaurantRecord('Vira Burger 1');
    await ensureRestaurantRecord('Vira Burger 2');

    // 3. Create menu_categories collection
    console.log('\nCreating menu_categories collection...');
    const categories = await getOrCreateCollection({
      name: 'menu_categories',
      type: 'base',
      fields: [
        {
          name: 'name',
          type: 'text',
          required: true,
        },
        {
          name: 'order',
          type: 'number',
          required: false,
        }
      ],
      listRule: '',
      viewRule: '',
      createRule: null,
      updateRule: null,
      deleteRule: null,
    });

    // 4. Add optional restaurant relation to menu_categories
    console.log('\nAdding restaurant relation to menu_categories...');
    await ensureField(categories, {
      name: 'restaurant',
      type: 'relation',
      required: false,
      collectionId: restaurants.id,
      cascadeDelete: false,
      maxSelect: 1,
    });

    // 5. Create menu_items collection
    console.log('\nCreating menu_items collection...');
    const menuItems = await getOrCreateCollection({
      name: 'menu_items',
      type: 'base',
      fields: [
        {
          name: 'category',
          type: 'relation',
          required: true,
          collectionId: categories.id,
          cascadeDelete: true,
          maxSelect: 1,
        },
        {
          name: 'name',
          type: 'text',
          required: true,
        },
        {
          name: 'price',
          type: 'number',
          required: false,
          min: 0,
        },
        {
          name: 'order',
          type: 'number',
          required: false,
        },
        {
          name: 'ingredients',
          type: 'json',
          required: false,
          maxSize: 2000000,
        },
        {
          name: 'image',
          type: 'file',
          required: false,
          maxSelect: 1,
          maxSize: 5242880,
          mimeTypes: ['image/png', 'image/jpeg', 'image/webp'],
          thumbs: ['100x100', '300x300'],
        }
      ],
      listRule: '',
      viewRule: '',
      createRule: null,
      updateRule: null,
      deleteRule: null,
    });

    // 6. Inventory cost tracking. Material prices are business data, so
    // unlike the menu these collections are not publicly readable (rules
    // null = superusers only, like the menu writes).
    console.log('\nCreating inventory_items collection...');
    await getOrCreateCollection({
      name: 'inventory_items',
      type: 'base',
      fields: [
        {
          name: 'restaurant',
          type: 'relation',
          required: false,
          collectionId: restaurants.id,
          cascadeDelete: false,
          maxSelect: 1,
        },
        {
          name: 'name',
          type: 'text',
          required: true,
        },
        {
          name: 'unit',
          type: 'select',
          required: true,
          maxSelect: 1,
          values: ['gr', 'ml', 'adet'],
        },
        {
          name: 'price',
          type: 'number',
          required: false,
          min: 0,
        },
      ],
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
    });

    console.log('\nCreating menu_item_recipes collection...');
    let recipes = await getOrCreateCollection({
      name: 'menu_item_recipes',
      type: 'base',
      fields: [
        {
          name: 'menu_item',
          type: 'relation',
          required: true,
          collectionId: menuItems.id,
          cascadeDelete: true,
          maxSelect: 1,
        },
        {
          name: 'components',
          type: 'json',
          required: false,
          maxSize: 2000000,
        },
      ],
      indexes: [
        'CREATE UNIQUE INDEX idx_menu_item_recipes_menu_item ON menu_item_recipes (menu_item)',
      ],
      listRule: null,
      viewRule: null,
      createRule: null,
      updateRule: null,
      deleteRule: null,
    });

    // A recipe can be written for a batch (8 kg sos) and sold in portions
    // (30 gr), and can stand in as a material inside other recipes.
    console.log('\nAdding batch fields to menu_item_recipes...');
    recipes = await ensureField(recipes, {
      name: 'yield_quantity',
      type: 'number',
      required: false,
      min: 0,
    });
    recipes = await ensureField(recipes, {
      name: 'yield_unit',
      type: 'select',
      required: false,
      maxSelect: 1,
      values: ['gr', 'ml', 'adet'],
    });
    recipes = await ensureField(recipes, {
      name: 'portion',
      type: 'number',
      required: false,
      min: 0,
    });
    recipes = await ensureField(recipes, {
      name: 'as_material',
      type: 'bool',
      required: false,
    });

    // Categories left out of the customer QR menu (e.g. POS-only extras or
    // seasonal categories). The POS still lists and sells them.
    console.log('\nAdding qr_hidden to menu_categories...');
    const menuCategoriesCollection = await pb.collections.getOne('menu_categories');
    await ensureField(menuCategoriesCollection, {
      name: 'qr_hidden',
      type: 'bool',
      required: false,
    });

    // Items left out of the customer QR menu (extras, option products).
    // The POS still lists and sells them; the QR app filters them out.
    console.log('\nAdding qr_hidden to menu_items...');
    let menuItemsCollection = await pb.collections.getOne('menu_items');
    menuItemsCollection = await ensureField(menuItemsCollection, {
      name: 'qr_hidden',
      type: 'bool',
      required: false,
    });

    // PocketBase treats `required: true` on a number field as "nonzero",
    // rejecting 0 TL items (e.g. free extras, options, prep recipes).
    console.log('\nUpdating menu_items.price to allow 0...');
    menuItemsCollection = await patchField(menuItemsCollection, 'price', {
      required: false,
    });

    console.log('\nAdding order field to menu_items...');
    menuItemsCollection = await ensureField(menuItemsCollection, {
      name: 'order',
      type: 'number',
      required: false,
    });

    // Restaurant-wide terminal settings (tables, kitchen flow) and printer
    // settings, one record per restaurant, shared by its terminals. Signed-in
    // accounts only: the printer setup is not public.
    console.log('\nCreating terminal_settings collection...');
    await getOrCreateCollection({
      name: 'terminal_settings',
      type: 'base',
      fields: [
        {
          name: 'restaurant',
          type: 'relation',
          required: false,
          collectionId: restaurants.id,
          cascadeDelete: true,
          maxSelect: 1,
        },
        { name: 'settings', type: 'json', required: false, maxSize: 2000000 },
        // Holds the receipt logo as a data URL.
        { name: 'printing', type: 'json', required: false, maxSize: 5242880 },
      ],
      // One record per restaurant, so two terminals cannot both create one.
      indexes: [
        'CREATE UNIQUE INDEX `idx_terminal_settings_restaurant` ON `terminal_settings` (`restaurant`)',
      ],
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != ""',
      updateRule: '@request.auth.id != ""',
      deleteRule: null,
    });

    // Captured online delivery platform orders (Trendyol Go Yemek, etc.)
    // stored verbatim so items, options, raw text and unmatched products are
    // preserved even when platform names differ from the POS menu.
    console.log('\nCreating online_orders collection...');
    await getOrCreateCollection({
      name: 'online_orders',
      type: 'base',
      fields: [
        {
          name: 'restaurant',
          type: 'relation',
          required: false,
          collectionId: restaurants.id,
          cascadeDelete: false,
          maxSelect: 1,
        },
        { name: 'platform', type: 'text', required: true },
        { name: 'order_no', type: 'text', required: false },
        { name: 'external_id', type: 'text', required: true },
        { name: 'customer', type: 'text', required: false },
        { name: 'note', type: 'text', required: false },
        { name: 'info', type: 'text', required: false },
        { name: 'total', type: 'number', required: false },
        { name: 'discount', type: 'number', required: false },
        { name: 'items', type: 'json', required: false, maxSize: 2000000 },
        { name: 'raw_text', type: 'text', required: false },
        { name: 'raw_payload', type: 'json', required: false, maxSize: 2000000 },
        { name: 'source_url', type: 'text', required: false },
        { name: 'placed_at', type: 'text', required: false },
        {
          name: 'pos_status',
          type: 'select',
          required: false,
          maxSelect: 1,
          values: ['pending', 'imported', 'unmatched', 'duplicate', 'invalid', 'parse_failed'],
        },
        { name: 'pos_ticket_id', type: 'text', required: false },
        { name: 'unmatched_items', type: 'json', required: false, maxSize: 500000 },
        { name: 'mismatch', type: 'json', required: false, maxSize: 500000 },
      ],
      indexes: [
        'CREATE UNIQUE INDEX `idx_online_orders_external_id` ON `online_orders` (`external_id`)',
      ],
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != ""',
      updateRule: '@request.auth.id != ""',
      deleteRule: null,
    });

    // POS tickets (adisyonlar), synced across terminals of the same restaurant.
    console.log('\nCreating tickets collection...');
    await getOrCreateCollection({
      name: 'tickets',
      type: 'base',
      fields: [
        {
          name: 'restaurant',
          type: 'relation',
          required: false,
          collectionId: restaurants.id,
          cascadeDelete: false,
          maxSelect: 1,
        },
        { name: 'ticket_id', type: 'text', required: true },
        { name: 'table_id', type: 'text', required: false },
        { name: 'table_name', type: 'text', required: false },
        { name: 'guest_name', type: 'text', required: false },
        { name: 'note', type: 'text', required: false },
        {
          name: 'status',
          type: 'select',
          required: true,
          maxSelect: 1,
          values: ['open', 'closed'],
        },
        {
          name: 'kitchen_status',
          type: 'select',
          required: false,
          maxSelect: 1,
          values: ['pending', 'preparing', 'ready', 'completed'],
        },
        {
          name: 'payment_method',
          type: 'select',
          required: false,
          maxSelect: 1,
          values: ['cash', 'card', 'online'],
        },
        { name: 'platform', type: 'text', required: false },
        { name: 'commission_rate', type: 'number', required: false },
        { name: 'total', type: 'number', required: false },
        { name: 'items', type: 'json', required: false, maxSize: 2000000 },
        { name: 'opened_at', type: 'text', required: false },
        { name: 'closed_at', type: 'text', required: false },
        { name: 'client_updated_at', type: 'text', required: false },
      ],
      indexes: [
        'CREATE UNIQUE INDEX `idx_tickets_restaurant_ticket_id` ON `tickets` (`restaurant`, `ticket_id`)',
        'CREATE INDEX `idx_tickets_restaurant_status` ON `tickets` (`restaurant`, `status`)',
        'CREATE INDEX `idx_tickets_restaurant_opened_at` ON `tickets` (`restaurant`, `opened_at`)',
      ],
      listRule: '@request.auth.id != ""',
      viewRule: '@request.auth.id != ""',
      createRule: '@request.auth.id != ""',
      updateRule: '@request.auth.id != ""',
      deleteRule: '@request.auth.id != ""',
    });

    console.log('\nMigration completed successfully!');

  } catch (err) {
    console.error('Error during migration:', err.message);
    if (err.data) {
      console.error(JSON.stringify(err.data, null, 2));
    }
  } finally {
    rl.close();
  }
}

runMigration();
