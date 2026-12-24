import { pb, syncPocketBaseUrl } from "./pocketbase.js";
import { menu } from "./menu.svelte.js";
import { settings, onlineCommissionRate } from "./settings.svelte.js";
import { isSameDay } from "./format.js";

/**
 * Inventory cost tracking: the raw materials (with what they cost) and the
 * recipe of each menu item. There are no stock levels — sales are turned
 * into material usage and cost, so the day's material expense and gross
 * profit can be read off the paid tickets.
 *
 * Both live in PocketBase next to the menu:
 *   inventory_items    name, unit, price (per kg / lt / adet), restaurant
 *   menu_item_recipes  menu_item, components [{ material | recipe, quantity }],
 *                      yield_quantity, yield_unit, portion, as_material
 *
 * A recipe is per sold portion unless it says how much it makes
 * (yield_quantity in yield_unit, e.g. 8000 gr of sauce); then `portion` is
 * how much of that batch one sale uses (30 gr). A batch recipe marked
 * `as_material` can be used inside other recipes like a material
 * (component { recipe: menuItemId, quantity: 30 }), and its cost and
 * usage are carried through to the raw materials.
 */

/**
 * A recipe is written in small units (110 gr köfte) while materials are
 * bought in big ones (800 ₺/kg), so the price is kept per `per` and
 * `factor` small units make one.
 */
export const UNITS = [
  { value: "gr", label: "gr", per: "kg", factor: 1000 },
  { value: "ml", label: "ml", per: "lt", factor: 1000 },
  { value: "adet", label: "adet", per: "adet", factor: 1 },
];

export const inventory = $state({
  status: "idle", // idle | loading | ready | missing | error
  error: "",
  materials: [],
  recipes: [],
});

export function unitOf(value) {
  return UNITS.find((unit) => unit.value === value) || UNITS[0];
}

function restaurantFilter() {
  if (!menu.restaurantId) return "";
  return `restaurant = "${String(menu.restaurantId).replace(/"/g, '\\"')}"`;
}

function cleanComponents(value) {
  if (!Array.isArray(value)) return [];
  return value
    .map((entry) => {
      const quantity = Number(entry?.quantity) || 0;
      if (entry?.recipe) return { recipe: String(entry.recipe), quantity };
      return { material: String(entry?.material || ""), quantity };
    })
    .filter((entry) => (entry.material || entry.recipe) && entry.quantity > 0);
}

function positive(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? number : 0;
}

function asRecipe(record) {
  const yieldQuantity = positive(record.yield_quantity);
  return {
    ...record,
    components: cleanComponents(record.components),
    yield_quantity: yieldQuantity,
    yield_unit: unitOf(record.yield_unit).value,
    portion: yieldQuantity ? positive(record.portion) : 0,
    as_material: Boolean(yieldQuantity && record.as_material),
  };
}

/** True when PocketBase returned the batch fields, i.e. the schema has them. */
function hasBatchFields(record) {
  return record && "yield_quantity" in record && "as_material" in record;
}

export async function loadInventory() {
  if (menu.offline) {
    inventory.status = "error";
    inventory.error = "PocketBase'e ulaşılamadı. Envanter için bağlantı gerekir.";
    return false;
  }

  inventory.status = "loading";
  inventory.error = "";
  syncPocketBaseUrl();

  try {
    const filter = restaurantFilter();
    const [materials, recipes] = await Promise.all([
      pb.collection("inventory_items").getFullList({
        sort: "name",
        ...(filter ? { filter } : {}),
      }),
      pb.collection("menu_item_recipes").getFullList(),
    ]);
    const itemIds = new Set(menu.items.map((item) => item.id));
    inventory.materials = materials;
    inventory.recipes = recipes
      .filter((recipe) => itemIds.has(recipe.menu_item))
      .map(asRecipe);
    inventory.status = "ready";
    return true;
  } catch (error) {
    console.error("Envanter yüklenemedi:", error);
    inventory.materials = [];
    inventory.recipes = [];
    if (error?.status === 404) {
      inventory.status = "missing";
      inventory.error =
        "PocketBase'de envanter tabloları yok. Sunucuda `pnpm pb:migrate` çalıştırılmalı.";
    } else if (error?.status === 403) {
      inventory.status = "error";
      inventory.error = "Bu hesabın envantere erişim yetkisi yok.";
    } else {
      inventory.status = "error";
      inventory.error = "Envanter yüklenemedi. Bağlantıyı kontrol edip yeniden deneyin.";
    }
    return false;
  }
}

/* ── Materials ────────────────────────────────────────────────────────── */

function materialPayload({ name, unit, price }) {
  const payload = {};
  if (name !== undefined) {
    const cleanName = String(name).trim();
    if (!cleanName) throw new Error("Malzeme adı boş olamaz.");
    payload.name = cleanName;
  }
  if (unit !== undefined) payload.unit = unitOf(unit).value;
  if (price !== undefined) {
    const numeric = Number(price);
    if (!Number.isFinite(numeric) || numeric < 0) {
      throw new Error("Fiyat geçerli bir sayı olmalı.");
    }
    payload.price = numeric;
  }
  return payload;
}

export async function createMaterial({ name, unit = "gr", price = 0 }) {
  const created = await pb.collection("inventory_items").create({
    ...materialPayload({ name, unit, price }),
    restaurant: menu.restaurantId || "",
  });
  inventory.materials = [...inventory.materials, created].sort((a, b) =>
    a.name.localeCompare(b.name, "tr"),
  );
  return created;
}

export async function updateMaterial(id, changes) {
  const updated = await pb.collection("inventory_items").update(id, materialPayload(changes));
  inventory.materials = inventory.materials.map((entry) => (entry.id === id ? updated : entry));
  return updated;
}

/** Deletes a material and takes it out of every recipe that used it. */
export async function deleteMaterial(id) {
  for (const recipe of recipesUsing(id)) {
    await saveRecipe(
      recipe.menu_item,
      recipe.components.filter((component) => component.material !== id),
    );
  }
  await pb.collection("inventory_items").delete(id);
  inventory.materials = inventory.materials.filter((entry) => entry.id !== id);
}

export function materialById(id) {
  return inventory.materials.find((entry) => entry.id === id) || null;
}

export function recipesUsing(materialId) {
  return inventory.recipes.filter((recipe) =>
    recipe.components.some((component) => component.material === materialId),
  );
}

/** Recipes that use the given menu item's recipe as an ingredient. */
export function recipesUsingRecipe(menuItemId) {
  return inventory.recipes.filter((recipe) =>
    recipe.components.some((component) => component.recipe === menuItemId),
  );
}

/** Batch recipes marked to be used like a material. */
export function materialRecipes() {
  return inventory.recipes.filter((recipe) => recipe.as_material);
}

/**
 * Whether `menuItemId`'s recipe reaches `targetId` through its sub-recipes
 * (or is it). Used so a sauce cannot end up inside itself.
 */
export function recipeDependsOn(menuItemId, targetId, seen = new Set()) {
  if (menuItemId === targetId) return true;
  if (seen.has(menuItemId)) return false;
  seen.add(menuItemId);
  const recipe = recipeFor(menuItemId);
  if (!recipe) return false;
  return recipe.components.some(
    (component) => component.recipe && recipeDependsOn(component.recipe, targetId, seen),
  );
}

/* ── Recipes ──────────────────────────────────────────────────────────── */

export function recipeFor(menuItemId) {
  return inventory.recipes.find((recipe) => recipe.menu_item === menuItemId) || null;
}

function recipeName(menuItemId) {
  return menu.items.find((item) => item.id === menuItemId)?.name || "Silinmiş ürün";
}

/**
 * Writes a menu item's recipe; an empty recipe removes the record.
 * `batch` is { yield_quantity, yield_unit, portion, as_material }; leave it
 * out to keep what the recipe has.
 */
export async function saveRecipe(menuItemId, components, batch) {
  const clean = cleanComponents(components);
  const existing = recipeFor(menuItemId);
  const settings = asRecipe({ ...(existing || {}), ...(batch || {}), components: [] });

  if (clean.some((component) => component.recipe && recipeDependsOn(component.recipe, menuItemId))) {
    throw new Error("Bir reçete kendi içinde malzeme olarak kullanılamaz.");
  }

  const users = recipesUsingRecipe(menuItemId).filter((recipe) => recipe.menu_item !== menuItemId);
  if (users.length && (!clean.length || !settings.as_material)) {
    throw new Error(
      `Bu reçete ${users.map((recipe) => recipeName(recipe.menu_item)).join(", ")} ` +
        "reçetesinde malzeme olarak kullanılıyor. Önce oradan çıkarın.",
    );
  }

  if (!clean.length) {
    if (existing) {
      await pb.collection("menu_item_recipes").delete(existing.id);
      inventory.recipes = inventory.recipes.filter((recipe) => recipe.id !== existing.id);
    }
    return null;
  }

  const payload = {
    components: clean,
    yield_quantity: settings.yield_quantity,
    yield_unit: settings.yield_unit,
    portion: settings.portion,
    as_material: settings.as_material,
  };
  const record = existing
    ? await pb.collection("menu_item_recipes").update(existing.id, payload)
    : await pb.collection("menu_item_recipes").create({ menu_item: menuItemId, ...payload });
  if (settings.yield_quantity && !hasBatchFields(record)) {
    throw new Error(
      "Malzemeler kaydedildi ama PocketBase'de toplu tarif alanları yok. " +
        "`pnpm pb:migrate` yeniden çalıştırılmalı.",
    );
  }
  const recipe = asRecipe(record);
  inventory.recipes = existing
    ? inventory.recipes.map((entry) => (entry.id === existing.id ? recipe : entry))
    : [...inventory.recipes, recipe];
  return recipe;
}

/* ── Costing ──────────────────────────────────────────────────────────── */

export function materialCost(material, quantity) {
  if (!material) return 0;
  return (Number(quantity) / unitOf(material.unit).factor) * (Number(material.price) || 0);
}

/**
 * Raw materials of `times` whole recipes (a batch recipe's whole batch),
 * sub-recipes opened up into what they are made of. Entries of the same
 * material are merged.
 */
function batchUsage(recipe, times, trail = new Set()) {
  const usage = new Map();
  if (trail.has(recipe.menu_item)) return usage;
  const nextTrail = new Set(trail).add(recipe.menu_item);

  const add = (entry) => {
    const current = usage.get(entry.material);
    if (current) {
      current.quantity += entry.quantity;
      current.cost += entry.cost;
    } else {
      usage.set(entry.material, { ...entry });
    }
  };

  for (const component of recipe.components) {
    if (component.recipe) {
      const sub = recipeFor(component.recipe);
      if (!sub?.yield_quantity) continue;
      const share = (component.quantity / sub.yield_quantity) * times;
      for (const entry of batchUsage(sub, share, nextTrail).values()) add(entry);
      continue;
    }
    const material = materialById(component.material);
    if (!material) continue;
    const quantity = component.quantity * times;
    add({
      material: material.id,
      name: material.name,
      unit: unitOf(material.unit).value,
      quantity,
      cost: materialCost(material, quantity),
    });
  }
  return usage;
}

/** How much of a recipe one sale uses: 30 gr of an 8000 gr batch is 30/8000. */
export function portionShare(recipe) {
  if (!recipe?.yield_quantity) return 1;
  return (recipe.portion || recipe.yield_quantity) / recipe.yield_quantity;
}

/**
 * The materials `count` portions of a menu item use, priced at today's
 * material prices. Null when the item has no recipe.
 */
export function recipeUsage(menuItemId, count = 1) {
  const recipe = recipeFor(menuItemId);
  if (!recipe) return null;
  return [...batchUsage(recipe, portionShare(recipe) * count).values()];
}

export function recipeCost(menuItemId) {
  const usage = recipeUsage(menuItemId);
  if (!usage) return null;
  return usage.reduce((sum, entry) => sum + entry.cost, 0);
}

/** Cost of the whole batch a recipe makes (equals recipeCost for a portion recipe). */
export function batchCost(menuItemId) {
  const recipe = recipeFor(menuItemId);
  if (!recipe) return null;
  let cost = 0;
  for (const entry of batchUsage(recipe, 1).values()) cost += entry.cost;
  return cost;
}

/** Cost of `quantity` (in its yield unit) of a recipe used as a material. */
export function subRecipeCost(menuItemId, quantity) {
  const recipe = recipeFor(menuItemId);
  if (!recipe?.yield_quantity) return 0;
  return ((Number(quantity) || 0) / recipe.yield_quantity) * (batchCost(menuItemId) || 0);
}

/** "110 gr", "1,25 kg", "3 adet". */
export function formatQuantity(quantity, unitValue) {
  const unit = unitOf(unitValue);
  const value = Number(quantity) || 0;
  const format = (number, digits) =>
    number.toLocaleString("tr-TR", { maximumFractionDigits: digits });
  if (unit.factor > 1 && Math.abs(value) >= unit.factor) {
    return `${format(value / unit.factor, 2)} ${unit.per}`;
  }
  return `${format(value, 1)} ${unit.label}`;
}

export const REPORT_RANGES = [
  { value: "today", label: "Bugün" },
  { value: "week", label: "7 gün" },
  { value: "month", label: "30 gün" },
  { value: "all", label: "Tümü" },
];

function inRange(value, range, now) {
  if (range === "all") return true;
  if (range === "today") return isSameDay(value, now);
  const days = range === "week" ? 7 : 30;
  return now.getTime() - new Date(value).getTime() < days * 86400000;
}

/**
 * Material expense of the paid lines in a period. A line keeps the usage
 * it was paid with, so a later price change does not rewrite past days;
 * lines paid before their product had a recipe are priced with the
 * current recipe.
 */
export function expenseReport(tickets, range = "today", now = new Date()) {
  const materials = new Map();
  const products = new Map();
  let revenue = 0;
  let onlineRevenue = 0;
  let commission = 0;
  let cost = 0;
  let uncostedRevenue = 0;
  let costedRevenue = 0;

  for (const ticket of tickets) {
    let ticketPaidRevenue = 0;
    for (const line of ticket.items) {
      if (line.status !== "paid") continue;
      if (!inRange(line.paidAt || ticket.closedAt || ticket.createdAt, range, now)) continue;

      const lineRevenue = line.price * line.quantity;
      ticketPaidRevenue += lineRevenue;
      // Discount lines (online platform orders) lower revenue; they have no recipe.
      if (line.price < 0) {
        revenue += lineRevenue;
        continue;
      }
      const usage =
        Array.isArray(line.usage) && line.usage.length
          ? line.usage
          : recipeUsage(line.productId, line.quantity);
      const lineCost = usage ? usage.reduce((sum, entry) => sum + entry.cost, 0) : 0;

      revenue += lineRevenue;
      cost += lineCost;
      if (usage) costedRevenue += lineRevenue;
      else uncostedRevenue += lineRevenue;

      const product = products.get(line.name) || {
        name: line.name,
        quantity: 0,
        revenue: 0,
        cost: 0,
        costed: true,
      };
      product.quantity += line.quantity;
      product.revenue += lineRevenue;
      product.cost += lineCost;
      if (!usage) product.costed = false;
      products.set(line.name, product);

      for (const entry of usage || []) {
        const key = `${entry.material}|${entry.unit}`;
        const material = materials.get(key) || {
          key,
          name: entry.name,
          unit: entry.unit,
          quantity: 0,
          cost: 0,
        };
        material.quantity += entry.quantity;
        material.cost += entry.cost;
        materials.set(key, material);
      }
    }

    const rate = onlineCommissionRate(ticket, settings.trendyolCommission);
    if (rate > 0 && ticketPaidRevenue > 0) {
      onlineRevenue += ticketPaidRevenue;
      commission += ticketPaidRevenue * (rate / 100);
    }
  }

  return {
    revenue,
    onlineRevenue,
    commission,
    cost,
    profit: revenue - cost - commission,
    // Summed per line: discount lines lower `revenue` but belong to no product.
    costedRevenue,
    uncostedRevenue,
    materials: [...materials.values()].sort((a, b) => b.cost - a.cost),
    products: [...products.values()].sort((a, b) => b.revenue - a.revenue),
  };
}
