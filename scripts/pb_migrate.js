import PocketBase from 'pocketbase';
import readline from 'readline';

const pb = new PocketBase('https://pocketbase.pulsarsoftwares.com');

const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

const question = (query) => new Promise((resolve) => rl.question(query, resolve));

async function runMigration() {
  console.log('--- PocketBase Menu Migration ---');
  console.log('This script will create the necessary collections for the menu system.');
  
  const email = process.env.PB_ADMIN_EMAIL || await question('Admin Email: ');
  const password = process.env.PB_ADMIN_PASSWORD || await question('Admin Password: ');
  
  try {
    console.log('Authenticating...');
    await pb.admins.authWithPassword(email, password);
    console.log('Successfully authenticated as admin.');

    // 1. Create menu_categories collection
    console.log('\nCreating menu_categories collection...');
    try {
      await pb.collections.create({
        name: 'menu_categories',
        type: 'base',
        system: false,
        schema: [
          {
            name: 'name',
            type: 'text',
            required: true,
            unique: false,
            options: {
              min: null,
              max: null,
              pattern: ''
            }
          },
          {
            name: 'order',
            type: 'number',
            required: false,
            unique: false,
            options: {
              min: null,
              max: null,
              noDecimal: false
            }
          }
        ],
        listRule: '',
        viewRule: '',
        createRule: null,
        updateRule: null,
        deleteRule: null,
      });
      console.log('✓ menu_categories created.');
    } catch (err) {
      if (err.data?.data?.name?.code === 'validation_invalid_name' || err.data?.message?.includes('already exists') || err.response?.code === 400) {
        console.log('! menu_categories might already exist or validation failed.', err.data?.data);
      } else {
        throw err;
      }
    }

    // 2. Create menu_items collection
    console.log('\nCreating menu_items collection...');
    try {
      // First get the categories collection to reference it
      const categoriesCollection = await pb.collections.getFirstListItem('name="menu_categories"').catch(() => null);
      const collectionId = categoriesCollection ? categoriesCollection.id : undefined;

      await pb.collections.create({
        name: 'menu_items',
        type: 'base',
        system: false,
        schema: [
          {
            name: 'category',
            type: 'relation',
            required: true,
            unique: false,
            options: {
              collectionId: collectionId,
              cascadeDelete: true,
              minSelect: null,
              maxSelect: 1,
              displayFields: null
            }
          },
          {
            name: 'name',
            type: 'text',
            required: true,
            unique: false,
            options: {
              min: null,
              max: null,
              pattern: ''
            }
          },
          {
            name: 'price',
            type: 'number',
            required: true,
            unique: false,
            options: {
              min: 0,
              max: null,
              noDecimal: false
            }
          },
          {
            name: 'ingredients',
            type: 'json',
            required: false,
            unique: false,
            options: {
              maxSize: 2000000
            }
          }
        ],
        listRule: '',
        viewRule: '',
        createRule: null,
        updateRule: null,
        deleteRule: null,
      });
      console.log('✓ menu_items created.');
    } catch (err) {
      if (err.data?.data?.name?.code === 'validation_invalid_name' || err.data?.message?.includes('already exists') || err.response?.code === 400) {
        console.log('! menu_items might already exist or validation failed.', err.data?.data);
      } else {
        throw err;
      }
    }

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
