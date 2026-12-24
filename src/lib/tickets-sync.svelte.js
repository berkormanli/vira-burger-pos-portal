import { pb } from "./pocketbase.js";
import {
  pos,
  sanitizeTicket,
  cacheTicketsOnly,
  onTicketSync,
  ticketTotal,
} from "./pos.svelte.js";

/**
 * Syncs POS tickets (adisyonlar) with PocketBase `tickets` collection per
 * restaurant so multiple terminals stay in sync via realtime and historical
 * sales survive browser clears.
 *
 * - Keeps localStorage as an offline cache and fallback.
 * - On start, merges remote tickets with local tickets (uploading any local
 *   tickets that do not yet exist in PocketBase, including pre-migration ones).
 * - If the `tickets` collection is missing (404) or inaccessible (401/403),
 *   gracefully stays in local mode.
 */

const COLLECTION = "tickets";
const DELETED_KEY = "vira_pos_deleted_tickets_v1";
const WRITE_DELAY_MS = 400;

export const ticketsSync = $state({
  /** idle | pulling | synced | local | error */
  status: "idle",
  restaurantId: "",
  message: "",
});

const pbIdByTicketId = new Map();
const lastSentByTicketId = new Map();
const upsertTimers = new Map();
const pendingUpserts = new Set();

let ready = false;
let unsubscribe = null;
let generation = 0;
let onlineListenerAdded = false;

function readDeletedSet() {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(DELETED_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function writeDeletedSet(set) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(DELETED_KEY, JSON.stringify([...set]));
  } catch {
    // Ignore storage quota errors.
  }
}

function stable(value) {
  return JSON.stringify(value, (_key, entry) =>
    entry && typeof entry === "object" && !Array.isArray(entry)
      ? Object.fromEntries(Object.keys(entry).sort().map((key) => [key, entry[key]]))
      : entry,
  );
}

function restaurantFilter(restaurantId) {
  return pb.filter("restaurant = {:id}", { id: restaurantId || "" });
}

function isUnavailable(error) {
  return [401, 403, 404].includes(error?.status);
}

function plainTicket(ticket) {
  return JSON.parse(JSON.stringify(ticket));
}

function ticketToRecord(ticket, restaurantId) {
  const clean = plainTicket(ticket);
  return {
    restaurant: restaurantId || "",
    ticket_id: String(clean.id),
    table_id: String(clean.tableId || ""),
    table_name: String(clean.table || "-"),
    guest_name: String(clean.guestName || ""),
    note: String(clean.note || ""),
    status: clean.status === "closed" ? "closed" : "open",
    kitchen_status: ["pending", "preparing", "ready", "completed"].includes(clean.kitchenStatus)
      ? clean.kitchenStatus
      : "pending",
    payment_method: ["cash", "card", "online"].includes(clean.paymentMethod)
      ? clean.paymentMethod
      : "cash",
    platform: String(clean.platform || ""),
    commission_rate:
      clean.commissionRate !== null &&
      clean.commissionRate !== undefined &&
      Number.isFinite(Number(clean.commissionRate)) &&
      Number(clean.commissionRate) > 0
        ? Number(clean.commissionRate)
        : 0,
    total: Number(ticketTotal(clean)) || 0,
    items: Array.isArray(clean.items) ? clean.items : [],
    opened_at: String(clean.createdAt || new Date().toISOString()),
    closed_at: String(clean.closedAt || ""),
    client_updated_at: String(clean.updatedAt || clean.createdAt || new Date().toISOString()),
  };
}

function recordToTicket(record) {
  if (!record || !record.ticket_id) return null;
  return sanitizeTicket({
    id: record.ticket_id,
    tableId: record.table_id || "",
    table: record.table_name || "-",
    guestName: record.guest_name || "",
    note: record.note || "",
    status: record.status || "open",
    kitchenStatus: record.kitchen_status || "pending",
    paymentMethod: record.payment_method || "cash",
    platform: record.platform || "",
    commissionRate: Number(record.commission_rate) > 0 ? Number(record.commission_rate) : null,
    items: record.items || [],
    createdAt: record.opened_at || record.created || new Date().toISOString(),
    closedAt: record.closed_at || null,
    updatedAt: record.client_updated_at || record.updated || record.opened_at || new Date().toISOString(),
  });
}

function ticketTime(ticket) {
  const time = new Date(ticket?.updatedAt || ticket?.createdAt || 0).getTime();
  return Number.isFinite(time) ? time : 0;
}

function reattachActiveOrder() {
  if (!pos.order.ticketId) return;
  const active = pos.tickets.find((entry) => entry.id === pos.order.ticketId);
  if (!active || active.status !== "open") {
    pos.order = {
      ticketId: null,
      tableId: pos.order.tableId || "",
      tableName: pos.order.tableName || "",
      guestName: "",
      note: "",
      lines: [],
    };
    return;
  }
  pos.order = {
    ticketId: active.id,
    tableId: active.tableId,
    tableName: active.table,
    guestName: active.guestName,
    note: active.note,
    lines: active.items,
  };
}

async function deleteRemoteTicket(ticketId, gen = generation) {
  if (!ready || !pb.authStore.isValid) return;
  const restaurantId = ticketsSync.restaurantId;
  let pbId = pbIdByTicketId.get(ticketId);

  try {
    if (!pbId) {
      const found = await pb.collection(COLLECTION).getFirstListItem(
        pb.filter("restaurant = {:r} && ticket_id = {:t}", {
          r: restaurantId || "",
          t: ticketId,
        }),
      );
      pbId = found?.id || "";
    }
    if (pbId) {
      await pb.collection(COLLECTION).delete(pbId);
    }
    if (gen === generation) {
      pbIdByTicketId.delete(ticketId);
      lastSentByTicketId.delete(ticketId);
      const deleted = readDeletedSet();
      if (deleted.delete(ticketId)) writeDeletedSet(deleted);
    }
  } catch (error) {
    if (error?.status === 404) {
      pbIdByTicketId.delete(ticketId);
      lastSentByTicketId.delete(ticketId);
      const deleted = readDeletedSet();
      if (deleted.delete(ticketId)) writeDeletedSet(deleted);
      return;
    }
    console.warn("Adisyon PocketBase'den silinemedi:", ticketId, error);
  }
}

async function upsertRemoteTicket(ticket, gen = generation) {
  if (!ready || !pb.authStore.isValid || !ticket?.id) return;
  const restaurantId = ticketsSync.restaurantId;
  const payload = ticketToRecord(ticket, restaurantId);
  const hash = stable(payload);
  if (lastSentByTicketId.get(ticket.id) === hash) {
    pendingUpserts.delete(ticket.id);
    return;
  }

  try {
    let record = null;
    const knownId = pbIdByTicketId.get(ticket.id);
    if (knownId) {
      try {
        record = await pb.collection(COLLECTION).update(knownId, payload);
      } catch (err) {
        if (err?.status !== 404) throw err;
        pbIdByTicketId.delete(ticket.id);
      }
    }
    if (!record) {
      try {
        record = await pb.collection(COLLECTION).create(payload);
      } catch (err) {
        // Record created by another terminal first (unique index on restaurant + ticket_id).
        const existing = await pb
          .collection(COLLECTION)
          .getFirstListItem(
            pb.filter("restaurant = {:r} && ticket_id = {:t}", {
              r: restaurantId || "",
              t: ticket.id,
            }),
          )
          .catch(() => null);
        if (!existing) throw err;
        record = await pb.collection(COLLECTION).update(existing.id, payload);
      }
    }

    if (gen === generation) {
      pbIdByTicketId.set(ticket.id, record.id);
      lastSentByTicketId.set(ticket.id, hash);
      pendingUpserts.delete(ticket.id);
      ticketsSync.status = "synced";
      ticketsSync.message = "";
    }
  } catch (error) {
    if (gen !== generation) return;
    if (isUnavailable(error)) {
      ticketsSync.status = "local";
      ticketsSync.message = "Adisyonlar PocketBase'de tutulamıyor; bu terminalde yerel kalıyor.";
    } else {
      pendingUpserts.add(ticket.id);
      ticketsSync.status = "error";
      ticketsSync.message = "Bazı adisyonlar PocketBase'e kaydedilemedi; bağlantı gelince tekrar denenecek.";
    }
    console.warn("Adisyon PocketBase'e kaydedilemedi:", ticket.id, error);
  }
}

function scheduleUpsert(ticket, { immediate = false } = {}) {
  if (!ticket?.id) return;
  const deleted = readDeletedSet();
  if (deleted.delete(ticket.id)) writeDeletedSet(deleted);

  if (!ready) {
    pendingUpserts.add(ticket.id);
    return;
  }

  const prev = upsertTimers.get(ticket.id);
  if (prev) clearTimeout(prev);

  if (immediate) {
    upsertTimers.delete(ticket.id);
    void upsertRemoteTicket(ticket, generation);
    return;
  }

  const snapshot = plainTicket(ticket);
  const gen = generation;
  const timer = setTimeout(() => {
    upsertTimers.delete(ticket.id);
    const latest = pos.tickets.find((entry) => entry.id === ticket.id) || snapshot;
    void upsertRemoteTicket(latest, gen);
  }, WRITE_DELAY_MS);
  upsertTimers.set(ticket.id, timer);
}

function scheduleRemove(ticketId) {
  if (!ticketId) return;
  const prev = upsertTimers.get(ticketId);
  if (prev) {
    clearTimeout(prev);
    upsertTimers.delete(ticketId);
  }
  pendingUpserts.delete(ticketId);

  const deleted = readDeletedSet();
  deleted.add(ticketId);
  writeDeletedSet(deleted);

  if (!ready) return;
  void deleteRemoteTicket(ticketId, generation);
}

async function flushPending() {
  if (!ready || !pb.authStore.isValid) return;
  const gen = generation;

  for (const ticketId of [...readDeletedSet()]) {
    if (gen !== generation) return;
    await deleteRemoteTicket(ticketId, gen);
  }

  for (const ticketId of [...pendingUpserts]) {
    if (gen !== generation) return;
    const ticket = pos.tickets.find((entry) => entry.id === ticketId);
    if (ticket) await upsertRemoteTicket(ticket, gen);
    else pendingUpserts.delete(ticketId);
  }
}

function applyRemoteEvent(event, restaurantId, gen) {
  if (gen !== generation) return;
  if ((event.record?.restaurant || "") !== (restaurantId || "")) return;

  const ticketId = event.record?.ticket_id;
  if (!ticketId) return;

  if (event.action === "delete") {
    pbIdByTicketId.delete(ticketId);
    lastSentByTicketId.delete(ticketId);
    const exists = pos.tickets.some((entry) => entry.id === ticketId);
    if (!exists) return;
    pos.tickets = pos.tickets.filter((entry) => entry.id !== ticketId);
    if (pos.order.ticketId === ticketId) reattachActiveOrder();
    cacheTicketsOnly();
    return;
  }

  // Pending local edit wins over incoming event for the same ticket.
  if (upsertTimers.has(ticketId)) return;

  const incoming = recordToTicket(event.record);
  if (!incoming) return;

  const incomingHash = stable(ticketToRecord(incoming, restaurantId));
  if (lastSentByTicketId.get(ticketId) === incomingHash) {
    pbIdByTicketId.set(ticketId, event.record.id);
    return;
  }

  pbIdByTicketId.set(ticketId, event.record.id);
  lastSentByTicketId.set(ticketId, incomingHash);

  const index = pos.tickets.findIndex((entry) => entry.id === ticketId);
  if (index >= 0) {
    const local = pos.tickets[index];
    if (ticketTime(local) > ticketTime(incoming)) return;
    pos.tickets = pos.tickets.map((entry, idx) => (idx === index ? incoming : entry));
  } else {
    pos.tickets = [...pos.tickets, incoming];
  }

  if (pos.order.ticketId === ticketId) reattachActiveOrder();
  cacheTicketsOnly();
}

async function subscribe(restaurantId, gen) {
  try {
    const stop = await pb.collection(COLLECTION).subscribe("*", (event) => {
      applyRemoteEvent(event, restaurantId, gen);
    });
    if (gen !== generation) stop();
    else unsubscribe = stop;
  } catch (error) {
    console.warn("Adisyonların canlı güncellemesi açılamadı:", error);
  }
}

export async function startTicketsSync(restaurantId) {
  stopTicketsSync();
  const gen = generation;

  if (!pb.authStore.isValid) return;

  if (typeof window !== "undefined" && !onlineListenerAdded) {
    window.addEventListener("online", () => {
      void flushPending();
    });
    onlineListenerAdded = true;
  }

  ticketsSync.status = "pulling";
  ticketsSync.restaurantId = restaurantId || "";
  ticketsSync.message = "";

  try {
    const records = await pb.collection(COLLECTION).getFullList({
      filter: restaurantFilter(restaurantId),
      sort: "-opened_at",
    });
    if (gen !== generation) return;

    ready = true;

    const deleted = readDeletedSet();
    for (const ticketId of [...deleted]) {
      const remoteMatch = records.find((record) => record.ticket_id === ticketId);
      if (remoteMatch) pbIdByTicketId.set(ticketId, remoteMatch.id);
      await deleteRemoteTicket(ticketId, gen);
      if (gen !== generation) return;
    }

    const activeDeleted = readDeletedSet();
    const mergedMap = new Map();
    const toUpload = [];

    for (const record of records) {
      if (activeDeleted.has(record.ticket_id)) continue;
      const ticket = recordToTicket(record);
      if (!ticket) continue;
      pbIdByTicketId.set(ticket.id, record.id);
      lastSentByTicketId.set(ticket.id, stable(ticketToRecord(ticket, restaurantId)));
      mergedMap.set(ticket.id, ticket);
    }

    for (const local of pos.tickets) {
      if (activeDeleted.has(local.id)) continue;
      const remote = mergedMap.get(local.id);
      if (!remote) {
        mergedMap.set(local.id, local);
        toUpload.push(local);
      } else if (ticketTime(local) > ticketTime(remote)) {
        mergedMap.set(local.id, local);
        toUpload.push(local);
      }
    }

    pos.tickets = [...mergedMap.values()].sort(
      (a, b) => new Date(a.createdAt) - new Date(b.createdAt),
    );
    reattachActiveOrder();
    cacheTicketsOnly();

    for (const ticket of toUpload) {
      if (gen !== generation) return;
      await upsertRemoteTicket(ticket, gen);
    }

    if (gen !== generation) return;
    ticketsSync.status = "synced";
    ticketsSync.message = "";
    await subscribe(restaurantId, gen);
  } catch (error) {
    if (gen !== generation) return;
    ready = false;
    if (isUnavailable(error)) {
      ticketsSync.status = "local";
      ticketsSync.message =
        error?.status === 404
          ? "PocketBase'de 'tickets' koleksiyonu yok; adisyonlar şimdilik bu terminalde tutuluyor (`pnpm pb:migrate`)."
          : "Adisyonlar PocketBase'de tutulamıyor; bu terminalde yerel kalıyor.";
      console.warn("Adisyon senkronu kapalı:", error);
    } else {
      ticketsSync.status = "error";
      ticketsSync.message = "Adisyonlar PocketBase'den okunamadı; yerel kopya kullanılıyor.";
      console.error("Adisyonlar PocketBase'den okunamadı:", error);
    }
  }
}

export function stopTicketsSync() {
  generation += 1;
  ready = false;
  for (const timer of upsertTimers.values()) clearTimeout(timer);
  upsertTimers.clear();
  pbIdByTicketId.clear();
  lastSentByTicketId.clear();
  unsubscribe?.();
  unsubscribe = null;
  ticketsSync.status = "idle";
}

export async function syncImportedTickets(tickets) {
  if (!ready || !Array.isArray(tickets)) return;
  for (const ticket of tickets) {
    await upsertRemoteTicket(ticket, generation);
  }
}

onTicketSync({
  upsert: scheduleUpsert,
  remove: scheduleRemove,
});
