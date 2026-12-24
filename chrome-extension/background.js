"use strict";

const STORAGE_KEYS = {
  settings: "vira_ext_settings_v1",
  pbAuth: "vira_ext_pb_auth_v1",
  orders: "vira_ext_orders_v1",
};

const DEFAULT_SETTINGS = {
  pbUrl: "https://pocketbase.pulsarsoftwares.com",
  authCollection: "_superusers",
  platformName: "Trendyol",
  restaurantId: "",
  customPosOrigins: [],
};

const ALARM_NAME = "retry-sync";
const CUSTOM_SCRIPT_ID = "vira-pos-custom";
const DEDUPE_WINDOW_MS = 24 * 60 * 60 * 1000;
const MAX_COMPLETED_ORDERS = 100;

let storageQueue = Promise.resolve();
let pbSyncChain = Promise.resolve();
/** Short-lived TTL map preventing concurrent flushes from sending the same pending order twice. */
const inFlightPosDeliveries = new Map();
const IN_FLIGHT_POS_TTL_MS = 5000;

function withStorageLock(fn) {
  const run = storageQueue.then(() => fn(), () => fn());
  storageQueue = run.catch(() => {});
  return run;
}

function normalizeOrigin(raw) {
  try {
    const url = new URL(String(raw || "").trim());
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return url.origin;
  } catch {
    return "";
  }
}

function normalizeBaseUrl(raw) {
  const clean = String(raw || "").trim().replace(/\/+$/, "");
  if (!clean) return "";
  try {
    const url = new URL(clean);
    if (url.protocol !== "http:" && url.protocol !== "https:") return "";
    return clean;
  } catch {
    return "";
  }
}

function escapeFilterValue(value) {
  return String(value || "").replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

function makeEntryId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

async function readAllState() {
  const data = await chrome.storage.local.get({
    [STORAGE_KEYS.settings]: DEFAULT_SETTINGS,
    [STORAGE_KEYS.pbAuth]: null,
    [STORAGE_KEYS.orders]: [],
  });
  const settings = {
    ...DEFAULT_SETTINGS,
    ...(data[STORAGE_KEYS.settings] || {}),
  };
  if (!Array.isArray(settings.customPosOrigins)) settings.customPosOrigins = [];
  const orders = Array.isArray(data[STORAGE_KEYS.orders]) ? data[STORAGE_KEYS.orders] : [];
  const pbAuth = data[STORAGE_KEYS.pbAuth] || null;
  return { settings, pbAuth, orders };
}

async function saveSettings(settings) {
  await chrome.storage.local.set({ [STORAGE_KEYS.settings]: settings });
}

async function savePbAuth(pbAuth) {
  await chrome.storage.local.set({ [STORAGE_KEYS.pbAuth]: pbAuth });
}

async function saveOrders(orders) {
  await chrome.storage.local.set({ [STORAGE_KEYS.orders]: orders });
}

function isProtectedOrder(entry) {
  return Boolean(
    entry.pbDirty ||
      entry.pbStatus !== "synced" ||
      entry.posStatus === "pending",
  );
}

function trimOrders(orders) {
  const protectedEntries = [];
  const completedEntries = [];
  for (const entry of orders) {
    if (isProtectedOrder(entry)) protectedEntries.push(entry);
    else completedEntries.push(entry);
  }
  completedEntries.sort((a, b) => (b.capturedAt || 0) - (a.capturedAt || 0));
  const kept = [...protectedEntries, ...completedEntries.slice(0, MAX_COMPLETED_ORDERS)];
  kept.sort((a, b) => (b.capturedAt || 0) - (a.capturedAt || 0));
  return kept;
}

async function updateBadge(ordersInput) {
  const orders = Array.isArray(ordersInput) ? ordersInput : (await readAllState()).orders;
  const errorCount = orders.filter(
    (entry) => entry.pbStatus === "error" || entry.posStatus === "parse_failed",
  ).length;
  const pendingCount = orders.filter(
    (entry) => entry.pbStatus === "pending" || entry.posStatus === "pending",
  ).length;

  try {
    if (errorCount > 0) {
      await chrome.action.setBadgeBackgroundColor({ color: "#c92a2a" });
      await chrome.action.setBadgeText({ text: String(errorCount > 99 ? "99+" : errorCount) });
    } else if (pendingCount > 0) {
      await chrome.action.setBadgeBackgroundColor({ color: "#d97706" });
      await chrome.action.setBadgeText({ text: String(pendingCount > 99 ? "99+" : pendingCount) });
    } else {
      await chrome.action.setBadgeText({ text: "" });
    }
  } catch (error) {
    console.warn("Badge güncellenemedi:", error);
  }
}

async function ensureAlarm() {
  try {
    const existing = await chrome.alarms.get(ALARM_NAME);
    if (!existing) {
      chrome.alarms.create(ALARM_NAME, { periodInMinutes: 1 });
    }
  } catch (error) {
    console.warn("Alarm oluşturulamadı:", error);
  }
}

async function registerCustomPosScripts(customOrigins) {
  const origins = Array.isArray(customOrigins)
    ? [...new Set(customOrigins.map(normalizeOrigin).filter(Boolean))]
    : [];

  try {
    await chrome.scripting.unregisterContentScripts({ ids: [CUSTOM_SCRIPT_ID] });
  } catch {
    // Ignore when not yet registered.
  }

  if (!origins.length) return;

  try {
    await chrome.scripting.registerContentScripts([
      {
        id: CUSTOM_SCRIPT_ID,
        matches: origins.map((origin) => `${origin}/*`),
        js: ["content/pos.js"],
        runAt: "document_idle",
        persistAcrossSessions: true,
      },
    ]);
  } catch (error) {
    console.warn("Özel POS script kaydı başarısız:", error);
  }
}

async function injectPosScriptIntoMatchingTabs(origin) {
  const tabs = await chrome.tabs.query({});
  let injected = 0;
  for (const tab of tabs) {
    if (!tab.id || !tab.url) continue;
    if (normalizeOrigin(tab.url) !== origin) continue;
    try {
      await chrome.scripting.executeScript({
        target: { tabId: tab.id },
        files: ["content/pos.js"],
      });
      injected += 1;
    } catch (error) {
      console.warn(`POS script enjekte edilemedi (tab ${tab.id}):`, error);
    }
  }
  return injected;
}

function getEffectivePbConfig(settings, pbAuth) {
  const pbUrl = normalizeBaseUrl(
    (pbAuth?.source === "extension" && settings.pbUrl) ||
      settings.pbUrl ||
      pbAuth?.pbUrl ||
      DEFAULT_SETTINGS.pbUrl,
  );
  const authCollection = String(
    settings.authCollection || pbAuth?.authCollection || DEFAULT_SETTINGS.authCollection,
  ).trim();
  const restaurantId = String(settings.restaurantId || pbAuth?.restaurantId || "").trim();
  const token = String(pbAuth?.token || "").trim();
  return { pbUrl, authCollection, restaurantId, token };
}

function describePocketBaseStatusError(status, bodyJson, fallbackText) {
  if (status === 401 || status === 403) {
    return "PocketBase oturumu geçersiz veya süresi dolmuş — POS'a giriş yapın ya da eklentiden tekrar giriş yapın.";
  }
  if (status === 404) {
    return "PocketBase'de 'online_orders' koleksiyonu yok — pnpm pb:migrate çalıştırın.";
  }
  const fieldData = bodyJson?.data;
  if (fieldData && typeof fieldData === "object") {
    const details = Object.entries(fieldData)
      .filter(([, value]) => value && (value.message || value.code))
      .map(([key, value]) => `${key}: ${value.message || value.code}`);
    if (details.length) {
      return `${bodyJson?.message || fallbackText || "PocketBase hatası"} (${details.join(", ")})`;
    }
  }
  return bodyJson?.message || fallbackText || `PocketBase hatası (HTTP ${status})`;
}

function buildOnlineOrderPayload(entry, settings, pbAuth) {
  const effective = getEffectivePbConfig(settings, pbAuth);
  const order = entry.order || {};
  const payload = {
    restaurant: entry.restaurantId || effective.restaurantId || "",
    platform: String(order.platform || settings.platformName || "Trendyol").trim(),
    order_no: String(order.orderNo || "").trim(),
    external_id: String(entry.externalId || entry.id),
    customer: String(order.customer || "").trim(),
    note: String(order.note || "").trim(),
    info: String(order.info || "").trim(),
    total: Number.isFinite(Number(order.total)) ? Number(order.total) : 0,
    discount: Number.isFinite(Number(order.discount)) ? Number(order.discount) : 0,
    items: Array.isArray(order.items) ? order.items : [],
    raw_text: String(order.rawText || "").slice(0, 50000),
    raw_payload: order,
    source_url: String(order.sourceUrl || "").trim(),
    placed_at: String(order.placedAt || new Date(entry.capturedAt || Date.now()).toISOString()),
    pos_status: entry.posStatus || "pending",
    pos_ticket_id: String(entry.posTicketId || ""),
    unmatched_items: Array.isArray(entry.unmatchedItems) ? entry.unmatchedItems : [],
    mismatch: entry.mismatch || null,
  };
  return payload;
}

async function parseJsonSafe(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function upsertOrderToPocketBase(entry, settings, pbAuth) {
  const { pbUrl, token } = getEffectivePbConfig(settings, pbAuth);
  if (!pbUrl) {
    return { ok: false, error: "PocketBase adresi tanımlı değil." };
  }
  if (!token) {
    return { ok: false, needsAuth: true, error: "PocketBase oturumu yok — POS'a giriş yapın veya buradan giriş yapın." };
  }

  const headers = {
    "Content-Type": "application/json",
    Authorization: token,
  };
  const payload = buildOnlineOrderPayload(entry, settings, pbAuth);
  const collectionUrl = `${pbUrl}/api/collections/online_orders/records`;

  try {
    if (entry.pbRecordId) {
      const response = await fetch(`${collectionUrl}/${encodeURIComponent(entry.pbRecordId)}`, {
        method: "PATCH",
        headers,
        body: JSON.stringify(payload),
      });
      const json = await parseJsonSafe(response);
      if (response.ok && json?.id) {
        return { ok: true, recordId: json.id };
      }
      if (response.status === 404 && !json?.message?.includes("collection")) {
        // Record deleted manually; fall through to recreate below.
      } else {
        return {
          ok: false,
          error: describePocketBaseStatusError(response.status, json, response.statusText),
        };
      }
    }

    const createRes = await fetch(collectionUrl, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
    });
    const createJson = await parseJsonSafe(createRes);
    if (createRes.ok && createJson?.id) {
      return { ok: true, recordId: createJson.id };
    }

    const extErr = createJson?.data?.external_id?.code;
    if (createRes.status === 400 && extErr === "validation_not_unique") {
      const filter = encodeURIComponent(`external_id="${escapeFilterValue(payload.external_id)}"`);
      const findRes = await fetch(`${collectionUrl}?perPage=1&filter=${filter}`, {
        method: "GET",
        headers: { Authorization: token },
      });
      const findJson = await parseJsonSafe(findRes);
      const existingId = findJson?.items?.[0]?.id;
      if (existingId) {
        const patchRes = await fetch(`${collectionUrl}/${encodeURIComponent(existingId)}`, {
          method: "PATCH",
          headers,
          body: JSON.stringify(payload),
        });
        const patchJson = await parseJsonSafe(patchRes);
        if (patchRes.ok && patchJson?.id) {
          return { ok: true, recordId: patchJson.id };
        }
        return {
          ok: false,
          error: describePocketBaseStatusError(patchRes.status, patchJson, patchRes.statusText),
        };
      }
    }

    return {
      ok: false,
      error: describePocketBaseStatusError(createRes.status, createJson, createRes.statusText),
    };
  } catch (error) {
    return {
      ok: false,
      error: `PocketBase'e ulaşılamadı: ${error?.message || "ağ hatası"}`,
    };
  }
}

function syncPocketBaseQueue(targetEntryId = "") {
  const run = pbSyncChain.then(
    () => runPocketBaseSync(targetEntryId),
    () => runPocketBaseSync(targetEntryId),
  );
  pbSyncChain = run.catch(() => {});
  return run;
}

async function runPocketBaseSync(targetEntryId = "") {
  const initialState = await readAllState();
  const candidateIds = initialState.orders
    .filter((entry) => {
      if (targetEntryId && entry.id !== targetEntryId) return false;
      return entry.pbDirty || entry.pbStatus !== "synced";
    })
    .map((entry) => entry.id);

  if (!candidateIds.length) return;

  for (const id of candidateIds) {
    // Re-read fresh state before each request so pbRecordId and posStatus are never stale.
    const snapshot = await readAllState();
    const candidate = snapshot.orders.find((entry) => entry.id === id);
    if (!candidate || (!candidate.pbDirty && candidate.pbStatus === "synced")) continue;

    const result = await upsertOrderToPocketBase(candidate, snapshot.settings, snapshot.pbAuth);
    await withStorageLock(async () => {
      const state = await readAllState();
      const idx = state.orders.findIndex((item) => item.id === candidate.id);
      if (idx === -1) return;
      const current = state.orders[idx];
      if (result.ok) {
        state.orders[idx] = {
          ...current,
          pbRecordId: result.recordId,
          pbStatus: "synced",
          pbError: "",
          pbLastSyncAt: Date.now(),
          // Keep dirty if the entry mutated while the network request was in flight.
          pbDirty:
            current.updatedAt && candidate.updatedAt
              ? current.updatedAt > candidate.updatedAt
              : false,
        };
      } else {
        state.orders[idx] = {
          ...current,
          pbStatus: result.needsAuth ? "pending" : "error",
          pbError: result.error || "PocketBase senkron hatası.",
          pbLastAttemptAt: Date.now(),
        };
      }
      await saveOrders(trimOrders(state.orders));
      await updateBadge(state.orders);
    });
  }
}

async function findActivePosTabs() {
  const tabs = await chrome.tabs.query({});
  const matches = [];
  for (const tab of tabs) {
    if (!tab.id) continue;
    try {
      const response = await chrome.tabs.sendMessage(tab.id, { type: "PING_POS" });
      if (response?.ok && response?.isPosPage) {
        matches.push({
          tabId: tab.id,
          origin: response.origin || normalizeOrigin(tab.url),
          posReady: Boolean(response.posReady),
          title: tab.title || "",
        });
      }
    } catch {
      // Tab does not host content/pos.js.
    }
  }
  return matches;
}

async function flushOrdersToPos(specificTabId = null) {
  const now = Date.now();
  for (const [id, sentAt] of inFlightPosDeliveries.entries()) {
    if (now - sentAt >= IN_FLIGHT_POS_TTL_MS) inFlightPosDeliveries.delete(id);
  }

  const state = await readAllState();
  const pending = state.orders.filter(
    (entry) =>
      entry.posStatus === "pending" &&
      !inFlightPosDeliveries.has(entry.id) &&
      Array.isArray(entry.order?.items) &&
      entry.order.items.length > 0,
  );
  if (!pending.length) return { delivered: 0, tabs: 0 };

  const payloadOrders = pending.map((entry) => ({
    id: entry.id,
    order: entry.order,
  }));

  const markInFlight = () => {
    const ts = Date.now();
    for (const entry of pending) inFlightPosDeliveries.set(entry.id, ts);
  };

  if (specificTabId) {
    try {
      const response = await chrome.tabs.sendMessage(specificTabId, {
        type: "DELIVER_ORDERS",
        orders: payloadOrders,
      });
      if (response?.delivered) markInFlight();
      return { delivered: response?.delivered ? payloadOrders.length : 0, tabs: response?.delivered ? 1 : 0 };
    } catch {
      return { delivered: 0, tabs: 0 };
    }
  }

  const posTabs = await findActivePosTabs();
  const readyTabs = posTabs.filter((tab) => tab.posReady);
  if (!readyTabs.length) return { delivered: 0, tabs: 0 };

  let deliveredTabs = 0;
  for (const tab of readyTabs) {
    try {
      const response = await chrome.tabs.sendMessage(tab.tabId, {
        type: "DELIVER_ORDERS",
        orders: payloadOrders,
      });
      if (response?.delivered) {
        markInFlight();
        deliveredTabs += 1;
        break; // Deliver to one ready POS tab; other tabs shouldn't race the same batch.
      }
    } catch {
      // Tab closed or navigated away.
    }
  }
  return { delivered: deliveredTabs ? payloadOrders.length : 0, tabs: deliveredTabs };
}

async function syncAllPending() {
  await flushOrdersToPos();
  await syncPocketBaseQueue();
}

async function buildPopupState() {
  const state = await readAllState();
  const activePosTabs = await findActivePosTabs();
  const effective = getEffectivePbConfig(state.settings, state.pbAuth);
  const stats = {
    total: state.orders.length,
    pbPending: state.orders.filter((item) => item.pbStatus === "pending" || item.pbDirty).length,
    pbError: state.orders.filter((item) => item.pbStatus === "error").length,
    pbSynced: state.orders.filter((item) => item.pbStatus === "synced" && !item.pbDirty).length,
    posPending: state.orders.filter((item) => item.posStatus === "pending").length,
    unmatched: state.orders.filter((item) => item.posStatus === "unmatched").length,
    parseFailed: state.orders.filter((item) => item.posStatus === "parse_failed").length,
  };

  return {
    settings: state.settings,
    pbAuth: {
      hasToken: Boolean(effective.token),
      pbUrl: effective.pbUrl,
      authCollection: effective.authCollection,
      restaurantId: effective.restaurantId,
      userLabel: state.pbAuth?.userLabel || "",
      source: state.pbAuth?.source || "",
      syncedFromOrigin: state.pbAuth?.syncedFromOrigin || "",
      syncedAt: state.pbAuth?.syncedAt || 0,
    },
    orders: state.orders.slice(0, 100),
    stats,
    activePosTabs,
  };
}

async function handleOrderCaptured(rawOrder) {
  const now = Date.now();
  const result = await withStorageLock(async () => {
    const state = await readAllState();
    const platform = String(rawOrder?.platform || state.settings.platformName || "Trendyol").trim();
    const orderNo = String(rawOrder?.orderNo || "").trim();
    const items = Array.isArray(rawOrder?.items) ? rawOrder.items : [];
    const parseFailed = Boolean(rawOrder?.parseFailed) || items.length === 0;
    const normalizedOrder = {
      ...rawOrder,
      platform,
      orderNo,
      items,
      parseFailed,
      placedAt: rawOrder?.placedAt || new Date(now).toISOString(),
    };

    const existing = orderNo
      ? state.orders.find(
          (entry) =>
            entry.order?.orderNo === orderNo &&
            entry.order?.platform === platform &&
            now - (entry.capturedAt || 0) < DEDUPE_WINDOW_MS,
        )
      : null;

    if (existing) {
      // If previously failed to parse and now has items, upgrade the record.
      if (existing.posStatus === "parse_failed" && !parseFailed) {
        const updated = {
          ...existing,
          order: normalizedOrder,
          posStatus: "pending",
          pbDirty: true,
          updatedAt: now,
        };
        const idx = state.orders.findIndex((item) => item.id === existing.id);
        state.orders[idx] = updated;
        await saveOrders(trimOrders(state.orders));
        await updateBadge(state.orders);
        return { duplicate: false, entry: updated };
      }
      return { duplicate: true, entry: existing };
    }

    const id = makeEntryId();
    const externalId = orderNo ? `${platform}-${orderNo}` : `${platform}-${id}`;
    const entry = {
      id,
      externalId,
      restaurantId: state.settings.restaurantId || state.pbAuth?.restaurantId || "",
      capturedAt: now,
      updatedAt: now,
      order: normalizedOrder,
      posStatus: parseFailed ? "parse_failed" : "pending",
      posTicketId: "",
      unmatchedItems: [],
      mismatch: null,
      pbRecordId: "",
      pbStatus: "pending",
      pbDirty: true,
      pbError: "",
    };

    state.orders = trimOrders([entry, ...state.orders]);
    await saveOrders(state.orders);
    await updateBadge(state.orders);
    return { duplicate: false, entry };
  });

  // Trigger delivery and PocketBase sync immediately (do not wait for alarm).
  if (result.entry.posStatus === "pending") {
    void flushOrdersToPos();
  }
  await syncPocketBaseQueue(result.entry.id);

  const fresh = (await readAllState()).orders.find((item) => item.id === result.entry.id) || result.entry;
  return { ok: true, duplicate: result.duplicate, entry: fresh };
}

async function handleSyncPosContext(context) {
  if (!context || typeof context !== "object") return { ok: false };
  await withStorageLock(async () => {
    const state = await readAllState();
    const current = state.pbAuth || {};
    const incomingToken = String(context.pbToken || "").trim();
    const incomingUrl = normalizeBaseUrl(context.pbUrl);
    const next = { ...current };

    if (incomingToken) {
      // Prefer POS token when no extension login token exists, or when updating an earlier POS sync.
      if (!current.token || current.source === "pos" || incomingToken !== current.token) {
        next.token = incomingToken;
        next.source = "pos";
        next.userLabel = String(context.userLabel || "").trim();
        next.syncedFromOrigin = normalizeOrigin(context.origin);
        next.syncedAt = Date.now();
      }
    }
    if (incomingUrl) next.pbUrl = incomingUrl;
    if (context.authCollection) next.authCollection = String(context.authCollection).trim();
    if (typeof context.restaurantId === "string" && context.restaurantId.trim()) {
      next.restaurantId = context.restaurantId.trim();
    }

    await savePbAuth(next);
  });

  await syncAllPending();
  return { ok: true };
}

async function handlePosOrderAck(ids, results) {
  for (const id of ids) inFlightPosDeliveries.delete(id);

  const resultMap = new Map();
  if (Array.isArray(results)) {
    for (const item of results) {
      if (item?.id) resultMap.set(String(item.id), item);
    }
  }
  const updatedIds = [];
  const now = Date.now();

  await withStorageLock(async () => {
    const state = await readAllState();
    let changed = false;

    state.orders = state.orders.map((entry) => {
      if (!ids.includes(entry.id)) return entry;
      const detail = resultMap.get(entry.id);
      let posStatus = entry.posStatus;
      let posTicketId = entry.posTicketId || "";
      let unmatchedItems = Array.isArray(entry.unmatchedItems) ? entry.unmatchedItems : [];
      let mismatch = entry.mismatch || null;

      if (detail) {
        const alreadyImported = ["imported", "unmatched"].includes(entry.posStatus);
        if (detail.status === "duplicate" && alreadyImported) {
          // Never downgrade an already-imported order because of a late duplicate ACK.
          return entry;
        }
        const unmatched = Array.isArray(detail.unmatched) ? detail.unmatched : [];
        if (detail.status === "imported") {
          posStatus = unmatched.length > 0 ? "unmatched" : "imported";
        } else if (["duplicate", "invalid"].includes(detail.status)) {
          posStatus = detail.status;
        }
        if (detail.ticketId) posTicketId = String(detail.ticketId);
        unmatchedItems = unmatched;
        mismatch = detail.mismatch || null;
      } else if (entry.posStatus === "pending") {
        // Backwards compatibility with older POS builds that send only { ids }.
        posStatus = "imported";
      }

      changed = true;
      updatedIds.push(entry.id);
      return {
        ...entry,
        posStatus,
        posTicketId,
        unmatchedItems,
        mismatch,
        pbDirty: true,
        updatedAt: now,
      };
    });

    if (changed) {
      await saveOrders(trimOrders(state.orders));
      await updateBadge(state.orders);
    }
  });

  for (const id of updatedIds) {
    await syncPocketBaseQueue(id);
  }
  return { ok: true, updated: updatedIds.length };
}

async function handlePbLogin(message) {
  const identity = String(message?.identity || "").trim();
  const password = String(message?.password || "");
  if (!identity || !password) {
    return { ok: false, error: "E-posta/kullanıcı adı ve şifre gerekli." };
  }

  const state = await readAllState();
  const pbUrl = normalizeBaseUrl(message?.pbUrl || state.settings.pbUrl || DEFAULT_SETTINGS.pbUrl);
  const authCollection = String(
    message?.authCollection || state.settings.authCollection || DEFAULT_SETTINGS.authCollection,
  ).trim();

  if (!pbUrl) return { ok: false, error: "Geçerli bir PocketBase adresi girin." };

  try {
    const response = await fetch(
      `${pbUrl}/api/collections/${encodeURIComponent(authCollection)}/auth-with-password`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ identity, password }),
      },
    );
    const json = await parseJsonSafe(response);
    if (!response.ok || !json?.token) {
      return {
        ok: false,
        error: json?.message || "Giriş bilgileri hatalı veya kullanıcı bulunamadı.",
      };
    }

    const record = json.record || {};
    const userLabel = String(record.name || record.username || record.email || identity).trim();

    await withStorageLock(async () => {
      const latest = await readAllState();
      await saveSettings({
        ...latest.settings,
        pbUrl,
        authCollection,
      });
      await savePbAuth({
        ...(latest.pbAuth || {}),
        token: json.token,
        source: "extension",
        pbUrl,
        authCollection,
        userLabel,
        syncedFromOrigin: "",
        syncedAt: Date.now(),
      });
    });

    await syncPocketBaseQueue();
    return { ok: true, state: await buildPopupState() };
  } catch (error) {
    return { ok: false, error: `PocketBase'e ulaşılamadı: ${error?.message || "ağ hatası"}` };
  }
}

async function handleRegisterPosOrigin(rawOrigin) {
  const origin = normalizeOrigin(rawOrigin);
  if (!origin) return { ok: false, error: "Geçerli bir URL girin (ör. https://pos.viraburger.com)." };

  const hasPerm = await chrome.permissions.contains({ origins: [`${origin}/*`] });
  if (!hasPerm) {
    return { ok: false, error: `${origin} için site izni verilmedi.` };
  }

  let updatedOrigins = [];
  await withStorageLock(async () => {
    const state = await readAllState();
    updatedOrigins = [...new Set([...state.settings.customPosOrigins, origin])];
    await saveSettings({
      ...state.settings,
      customPosOrigins: updatedOrigins,
    });
  });

  await registerCustomPosScripts(updatedOrigins);
  const injected = await injectPosScriptIntoMatchingTabs(origin);
  return { ok: true, origin, injected, state: await buildPopupState() };
}

async function handleRemovePosOrigin(rawOrigin) {
  const origin = normalizeOrigin(rawOrigin);
  let updatedOrigins = [];
  await withStorageLock(async () => {
    const state = await readAllState();
    updatedOrigins = state.settings.customPosOrigins.filter((item) => item !== origin);
    await saveSettings({
      ...state.settings,
      customPosOrigins: updatedOrigins,
    });
  });
  await registerCustomPosScripts(updatedOrigins);
  return { ok: true, state: await buildPopupState() };
}

async function handleManualCapture() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return { ok: false, error: "Aktif sekme bulunamadı." };
  try {
    const response = await chrome.tabs.sendMessage(tab.id, { type: "MANUAL_CAPTURE" });
    return response || { ok: false, error: "Sayfadan yanıt alınamadı." };
  } catch {
    return {
      ok: false,
      error: "Bu sekmede Trendyol sipariş okuyucusu aktif değil. partner.tgoyemek.com (veya yerel mock) sekmesini açıp sayfayı yenileyin.",
    };
  }
}

/* ── Top-level event listener registration (MV3 requirement) ──────────── */

chrome.runtime.onInstalled.addListener(async () => {
  const state = await readAllState();
  await saveSettings(state.settings);
  await ensureAlarm();
  await registerCustomPosScripts(state.settings.customPosOrigins);
  await updateBadge(state.orders);
});

chrome.runtime.onStartup.addListener(async () => {
  const state = await readAllState();
  await ensureAlarm();
  await registerCustomPosScripts(state.settings.customPosOrigins);
  await updateBadge(state.orders);
  await syncAllPending();
});

chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === ALARM_NAME) {
    void syncAllPending();
  }
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  const type = message?.type;

  if (type === "ORDER_CAPTURED") {
    (async () => {
      const response = await handleOrderCaptured(message.order);
      sendResponse(response);
    })();
    return true;
  }

  if (type === "POS_READY") {
    (async () => {
      await ensureAlarm();
      const result = await flushOrdersToPos(sender.tab?.id || null);
      sendResponse({ ok: true, ...result });
    })();
    return true;
  }

  if (type === "SYNC_POS_CONTEXT") {
    (async () => {
      const response = await handleSyncPosContext(message.context);
      sendResponse(response);
    })();
    return true;
  }

  if (type === "POS_ORDER_ACK") {
    (async () => {
      const ids = Array.isArray(message.ids) ? message.ids.map(String) : [];
      const response = await handlePosOrderAck(ids, message.results);
      sendResponse(response);
    })();
    return true;
  }

  if (type === "GET_STATE") {
    (async () => {
      sendResponse(await buildPopupState());
    })();
    return true;
  }

  if (type === "RETRY_ALL") {
    (async () => {
      await ensureAlarm();
      await syncAllPending();
      sendResponse(await buildPopupState());
    })();
    return true;
  }

  if (type === "RETRY_ONE") {
    (async () => {
      const entryId = String(message.entryId || "");
      await flushOrdersToPos();
      await syncPocketBaseQueue(entryId);
      sendResponse(await buildPopupState());
    })();
    return true;
  }

  if (type === "PB_LOGIN") {
    (async () => {
      sendResponse(await handlePbLogin(message));
    })();
    return true;
  }

  if (type === "PB_LOGOUT") {
    (async () => {
      await withStorageLock(async () => {
        const state = await readAllState();
        await savePbAuth({
          ...(state.pbAuth || {}),
          token: "",
          source: "",
          userLabel: "",
        });
      });
      sendResponse(await buildPopupState());
    })();
    return true;
  }

  if (type === "SAVE_SETTINGS") {
    (async () => {
      await withStorageLock(async () => {
        const state = await readAllState();
        const nextPbUrl = normalizeBaseUrl(message.pbUrl) || state.settings.pbUrl;
        await saveSettings({
          ...state.settings,
          pbUrl: nextPbUrl,
          authCollection: String(message.authCollection || state.settings.authCollection).trim() || "_superusers",
          platformName: String(message.platformName || state.settings.platformName).trim() || "Trendyol",
          restaurantId: typeof message.restaurantId === "string" ? message.restaurantId.trim() : state.settings.restaurantId,
        });
      });
      sendResponse(await buildPopupState());
    })();
    return true;
  }

  if (type === "REGISTER_POS_ORIGIN") {
    (async () => {
      sendResponse(await handleRegisterPosOrigin(message.origin));
    })();
    return true;
  }

  if (type === "REMOVE_POS_ORIGIN") {
    (async () => {
      sendResponse(await handleRemovePosOrigin(message.origin));
    })();
    return true;
  }

  if (type === "TRIGGER_MANUAL_CAPTURE") {
    (async () => {
      const result = await handleManualCapture();
      const state = await buildPopupState();
      sendResponse({ ...result, state });
    })();
    return true;
  }

  if (type === "CLEAR_COMPLETED") {
    (async () => {
      await withStorageLock(async () => {
        const state = await readAllState();
        const remaining = state.orders.filter(isProtectedOrder);
        await saveOrders(remaining);
        await updateBadge(remaining);
      });
      sendResponse(await buildPopupState());
    })();
    return true;
  }
});
