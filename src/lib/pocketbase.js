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
