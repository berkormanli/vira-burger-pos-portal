import { pb, syncPocketBaseUrl } from "./pocketbase.js";
import { settings, saveSettings } from "./settings.svelte.js";

/**
 * The menu lives in PocketBase. This module is the only place that talks to
 * the menu collections: restaurants → menu_categories → menu_items.
 *
 * Writes are targeted per record (create / update / delete) so item images
 * and other restaurants' menus are never wiped by an edit.
 */

export const menu = $state({
  status: "idle", // idle | loading | ready | error
  error: "",
  restaurants: [],
  // The terminal remembers which restaurant's menu it serves.
  restaurantId: settings.restaurantId || "",
  categories: [],
  items: [],
  offline: false,
  empty: false,
});

/**
 * The real Vira menu, kept locally as the fallback used when PocketBase
 * cannot be reached. It is also what "Varsayılan menüyü içe aktar" writes
 * into PocketBase.
 */
export const FALLBACK_MENU = [
  {
    name: "Tavuk Burger & Patates",
    items: [
      {
        name: "Çıtır Tavuk Burger",
        price: 390,
        ingredients: ["140 gr çıtır tavuk göğüs", "Iceberg / marul", "Karabiber sos"],
      },
      {
        name: "Buffalo Burger",
        price: 410,
        ingredients: ["140 gr çıtır tavuk göğüs", "Iceberg / marul", "Buffalo sos", "Barbekü sos"],
      },
    ],
  },
  {
    name: "Et Burger & Patates",
    items: [
      {
        name: "Vira Burger",
        price: 460,
        ingredients: ["110 gr dana köfte", "Cheddar peyniri", "Füme antrikot", "Chipotle relish sos"],
      },
      {
        name: "Mantar Burger",
        price: 450,
        ingredients: ["110 gr dana köfte", "Cheddar peyniri", "Sotelenmiş mantar", "Karabiber sos"],
      },
      {
        name: "Klas Burger",
        price: 440,
        ingredients: ["110 gr dana köfte", "Cheddar peyniri", "Karamelize soğan", "Burger sos"],
      },
    ],
  },
  {
    name: "Ekstralar",
    items: [
      { name: "Köfte", price: 200, ingredients: ["110 gr"] },
      { name: "Çıtır Kanat (2 Adet)", price: 160, ingredients: ["2 adet"] },
      { name: "Çıtır Kanat (4 Adet)", price: 290, ingredients: ["4 adet"] },
      { name: "Tenders", price: 190, ingredients: ["3 adet"] },
      { name: "El Yapımı Soğan Halkası", price: 60, ingredients: [] },
      { name: "Patates Kızartması", price: 90, ingredients: ["Standart"] },
      { name: "Trüf & Parmesanlı Patates", price: 120, ingredients: [] },
      { name: "Baharatlı Patates", price: 100, ingredients: [] },
    ],
  },
  {
    name: "Soslar",
    items: [
      { name: "Karabiber Sos", price: 35, ingredients: [] },
      { name: "Buffalo Sos", price: 35, ingredients: [] },
      { name: "Barbekü Sos", price: 30, ingredients: [] },
      { name: "Ranch Sos", price: 30, ingredients: [] },
      { name: "Trüflü Mayonez", price: 35, ingredients: [] },
      { name: "Sarımsaklı Mayonez", price: 30, ingredients: [] },
      { name: "Acılı Mayonez", price: 35, ingredients: [] },
    ],
  },
  {
    name: "İçecekler",
    items: [
      { name: "Su", price: 20, ingredients: [] },
      { name: "Küçük Çay", price: 20, ingredients: [] },
      { name: "Büyük Çay", price: 40, ingredients: [] },
      { name: "Türk Kahvesi", price: 80, ingredients: [] },
      { name: "Soda", price: 40, ingredients: [] },
      { name: "Ayran", price: 60, ingredients: [] },
      { name: "Coca Cola", price: 90, ingredients: [] },
      { name: "Coca Cola Zero", price: 90, ingredients: [] },
      { name: "Ice Tea Şeftali", price: 90, ingredients: [] },
      { name: "Ice Tea Limon", price: 90, ingredients: [] },
      { name: "Fanta", price: 90, ingredients: [] },
      { name: "Sprite", price: 90, ingredients: [] },
    ],
  },
];

function restaurantFilter(restaurantId) {
  if (!restaurantId) return "";
  return `restaurant = "${String(restaurantId).replace(/"/g, '\\"')}"`;
}

function asIngredients(value) {
  if (Array.isArray(value)) {
    return value.map((entry) => String(entry)).filter(Boolean);
  }
  if (typeof value === "string" && value.trim()) {
    return value
      .split(",")
      .map((entry) => entry.trim())
      .filter(Boolean);
  }
  return [];
}

export function itemsOfCategory(categoryId) {
  return menu.items.filter((item) => item.category === categoryId);
}

/** Public URL of a menu item image, sized for the product card. */
export function itemImageUrl(item) {
  if (!item?.image) return "";
  try {
    return pb.files.getURL(item, item.image, { thumb: "300x300" });
  } catch {
    return "";
  }
}

export async function loadRestaurants() {
  try {
    const records = await pb.collection("restaurants").getFullList({ sort: "name" });
    menu.restaurants = records;
    if (!menu.restaurantId && records.length) {
      menu.restaurantId = records[0].id;
    }
    return records;
  } catch (error) {
    console.error("Restoranlar yüklenemedi:", error);
    return [];
  }
}

/** Reads the categories and items of the active restaurant. */
export async function loadMenu() {
  menu.status = "loading";
  menu.error = "";
  menu.offline = false;
  syncPocketBaseUrl();

  try {
    const restaurants = await pb.collection("restaurants").getFullList({ sort: "name" });
    menu.restaurants = restaurants;

    if (menu.restaurantId && !restaurants.some((entry) => entry.id === menu.restaurantId)) {
      menu.restaurantId = "";
    }
    if (!menu.restaurantId && restaurants.length) {
      menu.restaurantId = restaurants[0].id;
    }
    if (menu.restaurantId && settings.restaurantId !== menu.restaurantId) {
      settings.restaurantId = menu.restaurantId;
      saveSettings();
    }

    const filter = restaurantFilter(menu.restaurantId);
    const categories = await pb.collection("menu_categories").getFullList({
      sort: "order",
      ...(filter ? { filter } : {}),
    });
    const items = await pb.collection("menu_items").getFullList();

    const allowed = new Set(categories.map((category) => category.id));
    menu.categories = categories;
    menu.items = items.filter((item) => allowed.has(item.category));
    menu.status = "ready";
    menu.offline = false;
    menu.empty = false;
    return true;
  } catch (error) {
    console.error("Menü yüklenemedi:", error);
    menu.status = "error";
    menu.offline = true;
    menu.empty = false;
    menu.categories = [];
    menu.items = [];
    menu.error =
      "Menüye ulaşılamadı. Ayarlardaki PocketBase adresini kontrol edin.";
    return false;
  }
}

/**
 * Local fallback view of the menu, used when PocketBase cannot be reached
 * or the active restaurant has no categories yet.
 */
export function useFallbackMenu(reason = "offline") {
  menu.offline = reason === "offline";
  menu.empty = reason === "empty";
  menu.status = "ready";
  menu.categories = FALLBACK_MENU.map((category, index) => ({
    id: `local-${index}`,
    name: category.name,
    order: index,
    local: true,
  }));
  menu.items = FALLBACK_MENU.flatMap((category, categoryIndex) =>
    category.items.map((item, itemIndex) => ({
      id: `local-${categoryIndex}-${itemIndex}`,
      name: item.name,
      price: item.price,
      ingredients: [...item.ingredients],
      image: "",
      category: `local-${categoryIndex}`,
    })),
  );
}

/* ── Category operations ──────────────────────────────────────────────── */

export async function createCategory(name, { qrHidden = false } = {}) {
  const cleanName = String(name || "").trim();
  if (!cleanName) throw new Error("Kategori adı boş olamaz.");

  const order = menu.categories.length
    ? Math.max(...menu.categories.map((category) => Number(category.order) || 0)) + 1
    : 0;

  const created = await pb.collection("menu_categories").create({
    name: cleanName,
    order,
    restaurant: menu.restaurantId || "",
    ...(qrHidden ? { qr_hidden: true } : {}),
  });
  menu.categories = [...menu.categories, created];
  return created;
}

export async function renameCategory(id, name) {
  const cleanName = String(name || "").trim();
  if (!cleanName) throw new Error("Kategori adı boş olamaz.");

  const updated = await pb.collection("menu_categories").update(id, { name: cleanName });
  menu.categories = menu.categories.map((category) =>
    category.id === id ? updated : category,
  );
  return updated;
}

export async function setCategoryQrHidden(id, qrHidden) {
  const updated = await pb
    .collection("menu_categories")
    .update(id, { qr_hidden: Boolean(qrHidden) });
  menu.categories = menu.categories.map((category) =>
    category.id === id ? updated : category,
  );
  // PocketBase drops fields it does not know without an error.
  if (updated.qr_hidden === undefined) {
    throw new Error(QR_FIELD_MISSING);
  }
  return updated;
}

export async function deleteCategory(id) {
  await pb.collection("menu_categories").delete(id);
  menu.categories = menu.categories.filter((category) => category.id !== id);
  menu.items = menu.items.filter((item) => item.category !== id);
}

/* ── Item operations ──────────────────────────────────────────────────── */

/** Raised when PocketBase lacks the `qr_hidden` field (migration not run yet). */
export const QR_FIELD_MISSING =
  "PocketBase'de qr_hidden alanı yok. Önce `pnpm pb:migrate` çalıştırılmalı.";

/** Whether the category or item is left out of the customer QR menu. The POS still uses it. */
export function isQrHidden(record) {
  return Boolean(record?.qr_hidden);
}

export async function createItem({ categoryId, name, price, ingredients, qrHidden = false }) {
  const cleanName = String(name || "").trim();
  if (!cleanName) throw new Error("Ürün adı boş olamaz.");
  const numericPrice =
    price === "" || price === null || price === undefined ? 0 : Number(price);
  if (!Number.isFinite(numericPrice) || numericPrice < 0) {
    throw new Error("Fiyat geçerli bir sayı olmalı.");
  }

  const created = await pb.collection("menu_items").create({
    category: categoryId,
    name: cleanName,
    price: numericPrice,
    ingredients: asIngredients(ingredients),
    ...(qrHidden ? { qr_hidden: true } : {}),
  });
  menu.items = [...menu.items, created];
  // The item exists either way; callers warn when `qr_hidden` did not stick.
  return created;
}

export async function updateItem(id, { name, price, ingredients, qrHidden }) {
  const payload = {};
  if (name !== undefined) {
    const cleanName = String(name).trim();
    if (!cleanName) throw new Error("Ürün adı boş olamaz.");
    payload.name = cleanName;
  }
  if (price !== undefined) {
    const numericPrice = price === "" || price === null ? 0 : Number(price);
    if (!Number.isFinite(numericPrice) || numericPrice < 0) {
      throw new Error("Fiyat geçerli bir sayı olmalı.");
    }
    payload.price = numericPrice;
  }
  if (ingredients !== undefined) {
    payload.ingredients = asIngredients(ingredients);
  }
  if (qrHidden !== undefined) {
    payload.qr_hidden = Boolean(qrHidden);
  }

  const updated = await pb.collection("menu_items").update(id, payload);
  menu.items = menu.items.map((item) => (item.id === id ? updated : item));
  // PocketBase drops fields it does not know without an error.
  if (qrHidden !== undefined && updated.qr_hidden === undefined) {
    throw new Error(QR_FIELD_MISSING);
  }
  return updated;
}

export async function deleteItem(id) {
  await pb.collection("menu_items").delete(id);
  menu.items = menu.items.filter((item) => item.id !== id);
}

export async function uploadItemImage(id, file) {
  if (!file) return null;
  const updated = await pb.collection("menu_items").update(id, { image: file });
  menu.items = menu.items.map((item) => (item.id === id ? updated : item));
  return updated;
}

export async function removeItemImage(id) {
  try {
    const updated = await pb.collection("menu_items").update(id, { image: null });
    menu.items = menu.items.map((item) => (item.id === id ? updated : item));
  } catch {
    // Older PocketBase builds only accept an empty value to clear a file.
    const form = new FormData();
    form.append("image", "");
    const updated = await pb.collection("menu_items").update(id, form);
    menu.items = menu.items.map((item) => (item.id === id ? updated : item));
  }
}

/** Writes the local default menu into PocketBase for the active restaurant. */
export async function seedDefaultMenu() {
  syncPocketBaseUrl();

  const existingCategories = await pb.collection("menu_categories").getFullList({
    ...(restaurantFilter(menu.restaurantId) ? { filter: restaurantFilter(menu.restaurantId) } : {}),
  });

  for (const category of existingCategories) {
    await pb.collection("menu_categories").delete(category.id);
  }

  let order = 0;
  for (const category of FALLBACK_MENU) {
    const created = await pb.collection("menu_categories").create({
      name: category.name,
      order: order++,
      restaurant: menu.restaurantId || "",
    });
    for (const item of category.items) {
      await pb.collection("menu_items").create({
        category: created.id,
        name: item.name,
        price: item.price,
        ingredients: [...item.ingredients],
      });
    }
  }

  await loadMenu();
}

/**
 * Refreshes the menu when another terminal edits it. Falls back silently if
 * realtime is not enabled on the PocketBase instance.
 */
export async function subscribeToMenu(onChange) {
  try {
    const unsubscribe = await pb.collection("menu_items").subscribe("*", async () => {
      await loadMenu();
      onChange?.();
    });
    return unsubscribe;
  } catch (error) {
    console.warn("Menü canlı güncelleme açılamadı:", error);
    return null;
  }
}
