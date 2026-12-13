/**
 * Terminal settings — persisted locally so a terminal keeps its own setup.
 * The menu itself lives in PocketBase; only the terminal's own preferences
 * (connection, printer, sound, table roster) are stored here.
 */

const STORAGE_KEY = "vira_pos_settings_v1";

const DEFAULT_POCKETBASE_URL =
  import.meta.env.VITE_POCKETBASE_URL || "https://pocketbase.pulsarsoftwares.com";

function defaultTables() {
  const tables = [];
  for (let i = 1; i <= 8; i += 1) {
    tables.push({ id: `salon-${i}`, name: `Masa ${i}`, zone: "Salon" });
  }
  for (let i = 9; i <= 12; i += 1) {
    tables.push({ id: `teras-${i}`, name: `Masa ${i}`, zone: "Teras" });
  }
  return tables;
}

export const settings = $state({
  pocketbaseUrl: DEFAULT_POCKETBASE_URL,
  authCollection: "_superusers",
  restaurantId: "",
  soundEnabled: true,
  /**
   * Kitchen tracking: the Mutfak screen and its Yeni → Hazırlanıyor → Hazır
   * steps. Off by default — a small place takes the order and the payment
   * and nothing in between.
   */
  kitchenFlow: false,
  tables: defaultTables(),
});

export function loadSettings() {
  if (typeof window === "undefined") return settings;

  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return settings;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return settings;

    if (typeof parsed.pocketbaseUrl === "string" && parsed.pocketbaseUrl.trim()) {
      settings.pocketbaseUrl = parsed.pocketbaseUrl.trim();
    }
    if (typeof parsed.authCollection === "string" && parsed.authCollection.trim()) {
      settings.authCollection = parsed.authCollection.trim();
    }
    if (typeof parsed.restaurantId === "string") {
      settings.restaurantId = parsed.restaurantId;
    }
    if (typeof parsed.soundEnabled === "boolean") {
      settings.soundEnabled = parsed.soundEnabled;
    }
    if (typeof parsed.kitchenFlow === "boolean") {
      settings.kitchenFlow = parsed.kitchenFlow;
    }
    if (Array.isArray(parsed.tables) && parsed.tables.length) {
      settings.tables = parsed.tables
        .filter((table) => table && table.id && table.name)
        .map((table) => ({
          id: String(table.id),
          name: String(table.name),
          zone: String(table.zone || "Salon"),
        }));
    }
  } catch (error) {
    console.error("Ayarlar okunamadı:", error);
  }

  return settings;
}

// Settings are read as soon as the module loads, so every other module (the
// PocketBase client above all) starts with this terminal's own values instead
// of the defaults.
loadSettings();

export function saveSettings() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        pocketbaseUrl: settings.pocketbaseUrl,
        authCollection: settings.authCollection,
        restaurantId: settings.restaurantId,
        soundEnabled: settings.soundEnabled,
        kitchenFlow: settings.kitchenFlow,
        tables: settings.tables,
      }),
    );
  } catch (error) {
    console.error("Ayarlar kaydedilemedi:", error);
  }
}

export function updateSetting(key, value) {
  settings[key] = value;
  saveSettings();
}

export function tableById(id) {
  return settings.tables.find((table) => table.id === id) || null;
}

export function tableZones() {
  const zones = [];
  for (const table of settings.tables) {
    if (!zones.includes(table.zone)) zones.push(table.zone);
  }
  return zones;
}

export function addTable(zone, name) {
  const cleanName = String(name || "").trim();
  const cleanZone = String(zone || "").trim() || "Salon";
  if (!cleanName) return null;

  const table = {
    id: `table-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    name: cleanName,
    zone: cleanZone,
  };
  settings.tables = [...settings.tables, table];
  saveSettings();
  return table;
}

export function renameTable(id, name) {
  const cleanName = String(name || "").trim();
  if (!cleanName) return;
  settings.tables = settings.tables.map((table) =>
    table.id === id ? { ...table, name: cleanName } : table,
  );
  saveSettings();
}

export function removeTable(id) {
  settings.tables = settings.tables.filter((table) => table.id !== id);
  saveSettings();
}
