import { pb, syncPocketBaseUrl } from "./pocketbase.js";
import { settings } from "./settings.svelte.js";

/**
 * Terminal session. The staff account lives in PocketBase, so signing in is
 * a PocketBase authentication against the configured auth collection.
 */

export const session = $state({
  user: null,
  authenticated: false,
  status: "idle",
  error: "",
});

export function restoreSession() {
  syncPocketBaseUrl();
  if (pb.authStore.isValid) {
    session.user = pb.authStore.record;
    session.authenticated = true;
    return true;
  }
  return false;
}

function describeAuthError(error) {
  const status = error?.status;
  if (status === 400 || status === 401 || status === 404) {
    return "Giriş bilgileri hatalı ya da bu kullanıcı tanımlı değil.";
  }
  if (status === 0 || /network|fetch|connection/i.test(error?.message || "")) {
    return "PocketBase'e ulaşılamadı. Bağlantıyı ve adresi kontrol edin.";
  }
  return error?.message || "Giriş yapılamadı.";
}

export async function signIn(identity, password) {
  session.status = "loading";
  session.error = "";
  syncPocketBaseUrl();

  try {
    const collection = (settings.authCollection || "_superusers").trim();
    const record = await pb
      .collection(collection)
      .authWithPassword(identity.trim(), password);

    session.user = record;
    session.authenticated = true;
    session.status = "idle";
    return record;
  } catch (error) {
    session.status = "error";
    session.error = describeAuthError(error);
    return null;
  }
}

export function signOut() {
  pb.authStore.clear();
  session.user = null;
  session.authenticated = false;
  session.status = "idle";
  session.error = "";
}

export function sessionDisplayName() {
  const record = session.user;
  if (!record) return "";
  return record.name || record.username || record.email || "Kasiyer";
}
