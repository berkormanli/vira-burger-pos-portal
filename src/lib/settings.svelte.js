/**
 * Terminal settings, cached in localStorage. The restaurant-wide part
 * (table roster, kitchen flow — see SHARED_SETTING_KEYS) is also kept in
 * PocketBase per restaurant and shared by every terminal (settings-sync.js).
 * The connection (PocketBase address, auth collection), the restaurant this
 * terminal serves and the sound switch stay on the device.
 */

export const SETTINGS_STORAGE_KEY = "vira_pos_settings_v1";
const STORAGE_KEY = SETTINGS_STORAGE_KEY;

/** Settings shared by all terminals of a restaurant through PocketBase. */
export const SHARED_SETTING_KEYS = ["kitchenFlow", "trendyolCommission", "onlineAutoItems", "tables"];

function cleanItemIds(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map((entry) => String(entry || "").trim()).filter(Boolean))];
}

/** Clamp a commission percentage to [0, 100]. */
export function clampCommission(value) {
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return 0;
  return Math.min(100, Math.max(0, Math.round(numeric * 100) / 100));
}

/** Effective commission rate (%) for a ticket (0 for non-online tickets). */
export function onlineCommissionRate(ticket, fallbackRate = settings.trendyolCommission) {
  if (!ticket) return 0;
  const isOnline = ticket.paymentMethod === "online" || ticket.tableId === "online";
  if (!isOnline) return 0;
  const stored = Number(ticket.commissionRate);
  if (Number.isFinite(stored) && stored > 0) return clampCommission(stored);
  return clampCommission(fallbackRate);
}

/** Set by settings-sync.js: called after every local save. */
let saveHook = null;
export function onSettingsSaved(fn) {
  saveHook = fn;
}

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
  trendyolCommission: 0,
  onlineAutoItems: [],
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
    applySharedSettings(parsed);
  } catch (error) {
    console.error("Ayarlar okunamadı:", error);
  }

  return settings;
}

/** Applies the restaurant-wide settings (from localStorage or PocketBase). */
export function applySharedSettings(parsed) {
  if (!parsed || typeof parsed !== "object") return;
  if (typeof parsed.kitchenFlow === "boolean") {
    settings.kitchenFlow = parsed.kitchenFlow;
  }
  if (parsed.trendyolCommission !== undefined && parsed.trendyolCommission !== null && parsed.trendyolCommission !== "") {
    settings.trendyolCommission = clampCommission(parsed.trendyolCommission);
  }
  if (Array.isArray(parsed.onlineAutoItems)) {
    settings.onlineAutoItems = cleanItemIds(parsed.onlineAutoItems);
  }
  if (Array.isArray(parsed.tables) && parsed.tables.length) {
    const tables = parsed.tables
      .filter((table) => table && table.id && table.name)
      .map((table) => ({
        id: String(table.id),
        name: String(table.name),
        zone: String(table.zone || "Salon"),
      }));
    if (tables.length) settings.tables = tables;
  }
}

/** The restaurant-wide settings, as sent to PocketBase. */
export function sharedSettingsSnapshot() {
  return {
    kitchenFlow: settings.kitchenFlow,
    trendyolCommission: settings.trendyolCommission,
    onlineAutoItems: [...settings.onlineAutoItems],
    tables: settings.tables.map(({ id, name, zone }) => ({ id, name, zone })),
  };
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
        trendyolCommission: settings.trendyolCommission,
        onlineAutoItems: [...settings.onlineAutoItems],
        tables: settings.tables,
      }),
    );
  } catch (error) {
    console.error("Ayarlar kaydedilemedi:", error);
  }
  saveHook?.();
}

/** Writes the local cache only, without notifying the sync (used when applying PocketBase data). */
export function cacheSettings() {
  const hook = saveHook;
  saveHook = null;
  try {
    saveSettings();
  } finally {
    saveHook = hook;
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

export function addOnlineAutoItem(itemId) {
  const cleanId = String(itemId || "").trim();
  if (!cleanId) return false;
  if (settings.onlineAutoItems.includes(cleanId)) return false;
  settings.onlineAutoItems = [...settings.onlineAutoItems, cleanId];
  saveSettings();
  return true;
}

export function removeOnlineAutoItem(itemId) {
  const cleanId = String(itemId || "").trim();
  settings.onlineAutoItems = settings.onlineAutoItems.filter((id) => id !== cleanId);
  saveSettings();
}
