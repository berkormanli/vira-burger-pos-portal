import { pb } from "./pocketbase.js";
import {
  SETTINGS_STORAGE_KEY,
  applySharedSettings,
  cacheSettings,
  onSettingsSaved,
  sharedSettingsSnapshot,
} from "./settings.svelte.js";
import {
  PRINTING_STORAGE_KEY,
  applyPrinting,
  cachePrinting,
  onPrintingSaved,
  printingSnapshot,
} from "./printing/print.svelte.js";
import { pushToast } from "./pos.svelte.js";

/**
 * Keeps the restaurant-wide settings (tables, kitchen flow) and the printer
 * settings in PocketBase, one `terminal_settings` record per restaurant, so
 * every terminal of the restaurant works with the same setup.
 *
 * - On sign-in the record is read. If there is one, it replaces the local
 *   copy (the replaced copy is kept under BACKUP_KEY). If there is none and
 *   this browser has settings of its own, they become the record. A fresh
 *   browser with nothing stored creates nothing: it would overwrite a real
 *   setup with defaults.
 * - No write goes out before that read has finished.
 * - Later local saves are sent after a short pause; changes from other
 *   terminals arrive through realtime.
 * - Without the collection (migration not run) the terminal stays local.
 */

const COLLECTION = "terminal_settings";
const BACKUP_KEY = "vira_pos_settings_backup_v1";
const WRITE_DELAY_MS = 800;

export const settingsSync = $state({
  /** idle | pulling | synced | local | error */
  status: "idle",
  restaurantId: "",
  message: "",
});

/** Whether this browser had its own settings before anything was saved this session. */
const hadLocal =
  typeof window !== "undefined"
    ? {
        settings: window.localStorage.getItem(SETTINGS_STORAGE_KEY) !== null,
        printing: window.localStorage.getItem(PRINTING_STORAGE_KEY) !== null,
      }
    : { settings: false, printing: false };

let ready = false;
let recordId = "";
let lastSent = "";
let timer = null;
let unsubscribe = null;
let generation = 0;
let errorShown = false;

/** JSON with sorted keys: PocketBase returns json fields with their keys reordered. */
function stable(value) {
  return JSON.stringify(value, (_key, entry) =>
    entry && typeof entry === "object" && !Array.isArray(entry)
      ? Object.fromEntries(Object.keys(entry).sort().map((key) => [key, entry[key]]))
      : entry,
  );
}

function payload() {
  return { settings: sharedSettingsSnapshot(), printing: printingSnapshot() };
}

function restaurantFilter(restaurantId) {
  return pb.filter("restaurant = {:id}", { id: restaurantId || "" });
}

/** Applies a record without echoing it back to PocketBase. */
function applyRecord(record) {
  if (record.settings) applySharedSettings(record.settings);
  if (record.printing) {
    applyPrinting(record.printing, { keepDeviceChoice: hadLocal.printing });
  }
  cacheSettings();
  cachePrinting();
  lastSent = stable(payload());
}

/** Keeps the local settings a pull is about to replace. */
function backupLocal(restaurantId, local) {
  try {
    window.localStorage.setItem(
      BACKUP_KEY,
      JSON.stringify({ savedAt: new Date().toISOString(), restaurantId, ...local }),
    );
  } catch {
    // A missing backup must not stop the sync.
  }
}

function isUnavailable(error) {
  // 404: collection missing; 401/403: the account may not read it.
  return [401, 403, 404].includes(error?.status);
}

async function pull(restaurantId, gen) {
  const list = await pb.collection(COLLECTION).getList(1, 1, {
    filter: restaurantFilter(restaurantId),
  });
  if (gen !== generation) return null;
  return list.items[0] || null;
}

/**
 * Starts syncing for the terminal's restaurant. Call after sign-in and
 * whenever the restaurant changes; calling it again re-reads the record.
 */
export async function startSettingsSync(restaurantId) {
  await flushPending();
  stopSettingsSync();
  const gen = generation;

  if (!pb.authStore.isValid) return;
  settingsSync.status = "pulling";
  settingsSync.restaurantId = restaurantId || "";
  settingsSync.message = "";

  try {
    let record = await pull(restaurantId, gen);
    if (gen !== generation) return;

    if (record) {
      const local = payload();
      applyRecord(record);
      if (stable(local) !== lastSent) backupLocal(restaurantId, local);
    } else if (hadLocal.settings || hadLocal.printing) {
      try {
        record = await pb.collection(COLLECTION).create({
          restaurant: restaurantId || "",
          ...payload(),
        });
        lastSent = stable(payload());
      } catch (error) {
        // Another terminal created it first (unique restaurant): use theirs.
        record = await pull(restaurantId, gen);
        if (!record) throw error;
        applyRecord(record);
      }
    }
    if (gen !== generation) return;

    recordId = record?.id || "";
    ready = true;
    settingsSync.status = "synced";
    await subscribe(restaurantId, gen);
  } catch (error) {
    if (gen !== generation) return;
    ready = false;
    if (isUnavailable(error)) {
      settingsSync.status = "local";
      settingsSync.message = "Ayarlar PocketBase'de tutulamıyor; bu terminalde yerel kalıyor.";
      console.warn("Ayar senkronu kapalı:", error);
    } else {
      settingsSync.status = "error";
      settingsSync.message = "Ayarlar PocketBase'den okunamadı.";
      console.error("Ayarlar PocketBase'den okunamadı:", error);
    }
  }
}

async function subscribe(restaurantId, gen) {
  try {
    const stop = await pb.collection(COLLECTION).subscribe("*", (event) => {
      if (gen !== generation || event.action === "delete") return;
      if ((event.record.restaurant || "") !== (restaurantId || "")) return;
      recordId = event.record.id;
      const incoming = stable({
        settings: event.record.settings,
        printing: event.record.printing,
      });
      if (incoming === lastSent) return; // our own write
      // A local edit is about to be sent; it wins over the incoming copy.
      if (timer) return;
      applyRecord(event.record);
    });
    if (gen !== generation) stop();
    else unsubscribe = stop;
  } catch (error) {
    console.warn("Ayarların canlı güncellemesi açılamadı:", error);
  }
}

export function stopSettingsSync() {
  generation += 1;
  ready = false;
  recordId = "";
  clearTimeout(timer);
  timer = null;
  unsubscribe?.();
  unsubscribe = null;
  settingsSync.status = "idle";
}

async function write() {
  timer = null;
  if (!ready) return;
  const body = payload();
  const json = stable(body);
  if (json === lastSent) return;

  try {
    const record = recordId
      ? await pb.collection(COLLECTION).update(recordId, body)
      : await pb.collection(COLLECTION).create({
          restaurant: settingsSync.restaurantId || "",
          ...body,
        });
    recordId = record.id;
    lastSent = json;
    errorShown = false;
    settingsSync.status = "synced";
    settingsSync.message = "";
  } catch (error) {
    settingsSync.status = "error";
    settingsSync.message = "Ayarlar PocketBase'e kaydedilemedi; bu terminalde kaydedildi.";
    console.error("Ayarlar PocketBase'e kaydedilemedi:", error);
    if (!errorShown) {
      errorShown = true;
      pushToast(settingsSync.message, "warning");
    }
  }
}

function scheduleWrite() {
  if (!ready) return;
  clearTimeout(timer);
  timer = setTimeout(write, WRITE_DELAY_MS);
}

async function flushPending() {
  if (!timer) return;
  clearTimeout(timer);
  await write();
}

onSettingsSaved(scheduleWrite);
onPrintingSaved(scheduleWrite);
