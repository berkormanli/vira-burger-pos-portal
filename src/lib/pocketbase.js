import PocketBase from "pocketbase";
import { settings } from "./settings.svelte.js";

/**
 * A single PocketBase client for the terminal. The base URL is editable in
 * Ayarlar, so it is kept in sync with the stored settings.
 */
export const pb = new PocketBase(
  (settings.pocketbaseUrl || "http://127.0.0.1:8090").replace(/\/+$/, ""),
);

export function syncPocketBaseUrl() {
  const url = String(settings.pocketbaseUrl || "").trim().replace(/\/+$/, "");
  if (!url) return;
  if (url !== pb.baseUrl) {
    pb.baseUrl = url;
    // The stored token belongs to the previous server.
    pb.authStore.clear();
  }
}

/**
 * Formats a PocketBase ClientResponseError including field-level validation
 * details from `err.response.data`, instead of only "Failed to create record.".
 */
export function describePocketBaseError(err, fallback = "İşlem tamamlanamadı.") {
  const fieldErrors = err?.response?.data || err?.data?.data;
  if (fieldErrors && typeof fieldErrors === "object") {
    if (fieldErrors.price?.code === "validation_required") {
      return "Fiyat 0 TL olamıyor (PocketBase'de menu_items.price alanı sıfırdan farklı/zorunlu ayarlı). 0 TL ürün eklemek için `pnpm pb:migrate` çalıştırın veya 0'dan büyük bir fiyat girin.";
    }
    const details = Object.entries(fieldErrors)
      .filter(([, detail]) => detail && (detail.message || detail.code))
      .map(([field, detail]) => `${field}: ${detail.message || detail.code}`);
    if (details.length) {
      return `${err?.message || fallback} (${details.join(", ")})`;
    }
  }
  return err?.message || fallback;
}
