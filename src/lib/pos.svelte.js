import { settings, clampCommission, onlineCommissionRate } from "./settings.svelte.js";
import { isSameDay, minutesSince, uid } from "./format.js";
import { sessionDisplayName } from "./session.svelte.js";
import { recipeUsage } from "./inventory.svelte.js";
import { menu } from "./menu.svelte.js";

export { onlineCommissionRate as ticketCommissionRate };

/**
 * The terminal's own state: open tickets, the working order in the order
 * panel, table status and the receipts taken today. Tickets are cached in
 * localStorage and synced with PocketBase when the `tickets` collection is
 * available (see tickets-sync.svelte.js).
 */

let ticketHooks = { upsert: null, remove: null };

export function onTicketSync({ upsert, remove } = {}) {
  ticketHooks = { upsert: upsert || null, remove: remove || null };
}

function notifyTicketUpsert(ticket, options = {}) {
  if (!ticket) return;
  ticketHooks.upsert?.(ticket, options);
}

function notifyTicketRemove(ticketId) {
  if (!ticketId) return;
  ticketHooks.remove?.(ticketId);
}

const TICKET_STORAGE_KEY = "vira_pos_tickets_v1";
const TABLE_STATE_STORAGE_KEY = "vira_pos_table_states_v1";

export const LATE_MINUTES = 20;

/** "online": paid on a delivery platform before the order reached the POS. */
const PAYMENT_METHODS = ["cash", "card", "online"];

export function paymentMethodLabel(method) {
  if (method === "card") return "Kart";
  if (method === "online") return "Online";
  return "Nakit";
}

export const pos = $state({
  screen: "pos",
  tickets: [],
  tableStates: {},
  order: {
    ticketId: null,
    tableId: "",
    tableName: "",
    guestName: "",
    note: "",
    lines: [],
  },
  payment: null,
  receipt: null,
  /** The most recent receipt, kept for "son fişi yazdır". */
  lastReceipt: null,
  toasts: [],
});

/* ── Toasts ───────────────────────────────────────────────────────────── */

export function pushToast(message, type = "info") {
  const id = uid("toast");
  pos.toasts = [...pos.toasts, { id, message, type }];
  if (typeof window !== "undefined") {
    window.setTimeout(() => {
      pos.toasts = pos.toasts.filter((toast) => toast.id !== id);
    }, 4000);
  }
}

/* ── Persistence ──────────────────────────────────────────────────────── */

export function loadTickets() {
  if (typeof window === "undefined") return [];

  try {
    const raw = window.localStorage.getItem(TICKET_STORAGE_KEY);
    const rawStates = window.localStorage.getItem(TABLE_STATE_STORAGE_KEY);
    if (rawStates) {
      const parsedStates = JSON.parse(rawStates);
      if (parsedStates && typeof parsedStates === "object") {
        // Tables no longer wait to be cleaned after payment; drop the old
        // "cleaning" marks so those tables show as free again.
        pos.tableStates = Object.fromEntries(
          Object.entries(parsedStates).filter(([, state]) => state === "reserved"),
        );
      }
    }
    if (!raw) return [];

    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    pos.tickets = parsed
      .map(sanitizeTicket)
      .filter(Boolean);
    return pos.tickets;
  } catch (error) {
    console.error("Adisyonlar okunamadı:", error);
    return [];
  }
}

export function persistTickets() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TICKET_STORAGE_KEY, JSON.stringify(pos.tickets));
    window.localStorage.setItem(
      TABLE_STATE_STORAGE_KEY,
      JSON.stringify(pos.tableStates),
    );
  } catch (error) {
    console.error("Adisyonlar kaydedilemedi:", error);
  }
}

/** Alias used by tickets-sync.svelte.js when applying remote PocketBase records. */
export function cacheTicketsOnly() {
  persistTickets();
}

export function sanitizeTicket(raw) {
  if (!raw || typeof raw !== "object") return null;

  const items = Array.isArray(raw.items)
    ? raw.items
        .filter((item) => item && item.name)
        .map((item) => ({
          lineId: item.lineId || uid("line"),
          productId: item.productId || "",
          name: String(item.name),
          price: Number(item.price) || 0,
          quantity: Math.max(1, Number(item.quantity) || 1),
          // Tickets saved before kitchen slips existed count as already sent.
          sentQuantity: Number.isFinite(Number(item.sentQuantity))
            ? Math.max(0, Number(item.sentQuantity))
            : Math.max(1, Number(item.quantity) || 1),
          ingredients: Array.isArray(item.ingredients) ? item.ingredients : [],
          removedIngredients: Array.isArray(item.removedIngredients)
            ? item.removedIngredients
            : [],
          note: String(item.note || ""),
          status: item.status === "paid" ? "paid" : "open",
          paidAt: item.paidAt || null,
          paidReceiptId: item.paidReceiptId || null,
          usage: sanitizeUsage(item.usage),
        }))
    : [];

  if (!items.length) return null;

  const openItems = items.filter((item) => item.status === "open");
  const status = raw.status === "closed" || !openItems.length ? "closed" : "open";

  return {
    id: raw.id || uid("ticket"),
    tableId: raw.tableId || "",
    table: String(raw.table || "-"),
    guestName: String(raw.guestName || ""),
    note: String(raw.note || ""),
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: raw.updatedAt || raw.createdAt || new Date().toISOString(),
    closedAt: raw.closedAt || null,
    status,
    kitchenStatus: ["pending", "preparing", "ready", "completed"].includes(raw.kitchenStatus)
      ? raw.kitchenStatus
      : "pending",
    paymentMethod: PAYMENT_METHODS.includes(raw.paymentMethod) ? raw.paymentMethod : "cash",
    platform: String(raw.platform || "").trim(),
    commissionRate:
      raw.commissionRate !== null &&
      raw.commissionRate !== undefined &&
      raw.commissionRate !== "" &&
      Number.isFinite(Number(raw.commissionRate)) &&
      Number(raw.commissionRate) > 0
        ? clampCommission(raw.commissionRate)
        : null,
    items,
  };
}

/** Material usage a line was paid with (see inventory.svelte.js). */
function sanitizeUsage(value) {
  if (!Array.isArray(value)) return null;
  return value
    .filter((entry) => entry && entry.material)
    .map((entry) => ({
      material: String(entry.material),
      name: String(entry.name || ""),
      unit: String(entry.unit || "gr"),
      quantity: Number(entry.quantity) || 0,
      cost: Number(entry.cost) || 0,
    }));
}

function calculateTotal(items) {
  return (items || []).reduce(
    (sum, item) => sum + item.price * item.quantity,
    0,
  );
}

/* ── Order panel ──────────────────────────────────────────────────────── */

function emptyOrderFor(tableId, tableName) {
  return { ticketId: null, tableId, tableName, guestName: "", note: "", lines: [] };
}

/**
 * Deletes a ticket outright — for test tickets and orders opened by
 * mistake. Its sales leave the day's totals as well.
 */
export function deleteTicket(ticketId) {
  const ticket = pos.tickets.find((entry) => entry.id === ticketId);
  if (!ticket) return;
  pos.tickets = pos.tickets.filter((entry) => entry.id !== ticketId);
  if (pos.order.ticketId === ticketId) {
    pos.order = emptyOrderFor(ticket.tableId, ticket.table);
  }
  persistTickets();
  notifyTicketRemove(ticketId);
}

export function resetOrder() {
  pos.order = {
    ticketId: null,
    tableId: pos.order.tableId || "",
    tableName: pos.order.tableName || "",
    guestName: "",
    note: "",
    lines: [],
  };
}

export function startTable(table) {
  pos.order = {
    ticketId: null,
    tableId: table.id,
    tableName: table.name,
    guestName: "",
    note: "",
    lines: [],
  };
}

export function openTicket(ticketId) {
  const ticket = pos.tickets.find((entry) => entry.id === ticketId);
  if (!ticket || ticket.status !== "open") return;

  pos.order = {
    ticketId: ticket.id,
    tableId: ticket.tableId,
    tableName: ticket.table,
    guestName: ticket.guestName,
    note: ticket.note,
    lines: ticket.items,
  };
}

export function orderTotal() {
  return calculateTotal(pos.order.lines);
}

export function orderCount() {
  return pos.order.lines.reduce((sum, line) => sum + line.quantity, 0);
}

/** Adds a menu product to the working order. */
export function addProduct(product) {
  const line = {
    lineId: uid("line"),
    productId: product.id,
    name: product.name,
    price: Number(product.price) || 0,
    quantity: 1,
    sentQuantity: 0,
    ingredients: Array.isArray(product.ingredients) ? [...product.ingredients] : [],
    removedIngredients: [],
    note: "",
    status: "open",
    paidAt: null,
    paidReceiptId: null,
  };

  const plain = {
    productId: line.productId,
    name: line.name,
    price: line.price,
    removedIngredients: [],
    note: "",
  };

  const matchIndex = pos.order.lines.findIndex(
    (existing) =>
      existing.status === "open" &&
      existing.productId === plain.productId &&
      existing.note === plain.note &&
      existing.removedIngredients.length === 0,
  );

  if (matchIndex >= 0) {
    pos.order.lines[matchIndex].quantity += 1;
  } else {
    pos.order.lines = [...pos.order.lines, line];
  }

  syncOrderToTicket();
  playChime();
}

export function changeQuantity(lineId, delta) {
  const line = pos.order.lines.find((entry) => entry.lineId === lineId);
  if (!line || line.status !== "open") return;

  line.quantity += delta;
  if (line.quantity <= 0) {
    removeLine(lineId);
    return;
  }
  syncOrderToTicket();
}

export function removeLine(lineId) {
  const line = pos.order.lines.find((entry) => entry.lineId === lineId);
  if (line && line.status !== "open") return;
  pos.order.lines = pos.order.lines.filter((entry) => entry.lineId !== lineId);
  syncOrderToTicket();
}

export function toggleIngredient(lineId, ingredient) {
  const line = pos.order.lines.find((entry) => entry.lineId === lineId);
  if (!line || line.status !== "open") return;

  if (line.removedIngredients.includes(ingredient)) {
    line.removedIngredients = line.removedIngredients.filter(
      (entry) => entry !== ingredient,
    );
  } else {
    line.removedIngredients = [...line.removedIngredients, ingredient];
  }
  syncOrderToTicket();
}

export function setLineNote(lineId, note) {
  const line = pos.order.lines.find((entry) => entry.lineId === lineId);
  if (!line || line.status !== "open") return;
  line.note = note;
  syncOrderToTicket();
}

export function setOrderGuestName(value) {
  pos.order.guestName = value;
  syncOrderToTicket();
}

export function setOrderNote(value) {
  pos.order.note = value;
  syncOrderToTicket();
}

function syncOrderToTicket() {
  if (!pos.order.ticketId) return;
  const ticket = pos.tickets.find((entry) => entry.id === pos.order.ticketId);
  if (!ticket) return;

  // Every unpaid line was taken off: the ticket has nothing left to serve
  // or charge, so it must not keep the table occupied.
  if (!pos.order.lines.some((line) => line.status === "open")) {
    const paid = pos.order.lines.filter((line) => line.status === "paid");
    if (paid.length) {
      const now = new Date().toISOString();
      ticket.items = paid;
      ticket.status = "closed";
      ticket.closedAt = now;
      ticket.updatedAt = now;
      notifyTicketUpsert(ticket, { immediate: true });
    } else {
      pos.tickets = pos.tickets.filter((entry) => entry.id !== ticket.id);
      notifyTicketRemove(ticket.id);
    }
    pos.order = emptyOrderFor(ticket.tableId, ticket.table);
    persistTickets();
    return;
  }

  ticket.items = pos.order.lines;
  ticket.guestName = pos.order.guestName;
  ticket.note = pos.order.note;
  ticket.updatedAt = new Date().toISOString();

  if (ticket.kitchenStatus === "ready") {
    ticket.kitchenStatus = "pending";
  }
  persistTickets();
  notifyTicketUpsert(ticket);
}

/** Turns the working order into a kitchen ticket. */
export function commitOrder() {
  if (!pos.order.lines.length) {
    pushToast("Sepet boş — önce ürün ekleyin.", "warning");
    return null;
  }
  if (!pos.order.tableId) {
    pushToast("Masa seçmeden adisyon açılamaz.", "warning");
    return null;
  }

  const now = new Date().toISOString();
  const ticket = {
    id: `A-${String(Date.now()).slice(-6)}`,
    tableId: pos.order.tableId,
    table: pos.order.tableName || "Masa",
    guestName: pos.order.guestName,
    note: pos.order.note,
    createdAt: now,
    updatedAt: now,
    closedAt: null,
    status: "open",
    kitchenStatus: "pending",
    items: pos.order.lines.map((line) => ({ ...line })),
  };

  pos.tickets = [...pos.tickets, ticket];
  // The working order must share its lines with the stored ticket. `ticket`
  // is the plain object; reading it back from pos.tickets gives the state
  // proxy, otherwise the order would get its own copy of the lines and a
  // payment taken right away would never reach the ticket.
  const stored = pos.tickets[pos.tickets.length - 1];
  pos.order = {
    ticketId: stored.id,
    tableId: stored.tableId,
    tableName: stored.table,
    guestName: stored.guestName,
    note: stored.note,
    lines: stored.items,
  };
  persistTickets();
  notifyTicketUpsert(stored, { immediate: true });
  playChime();
  return stored;
}

/* ── Payment ──────────────────────────────────────────────────────────── */

export function openPayment(lineIds = null) {
  const payable = pos.order.lines.filter(
    (line) => line.status === "open" && (!lineIds || lineIds.includes(line.lineId)),
  );
  if (!payable.length) {
    pushToast("Ödenecek açık kalem yok.", "warning");
    return null;
  }
  const openLines = pos.order.lines.filter((line) => line.status === "open");
  const quantities = Object.fromEntries(
    openLines.map((line) => [
      line.lineId,
      !lineIds || lineIds.includes(line.lineId) ? line.quantity : 0,
    ]),
  );
  pos.payment = {
    quantities,
    method: "cash",
    tendered: "",
  };
  return pos.payment;
}

export function closePayment() {
  pos.payment = null;
}

export function setPaymentMethod(method) {
  if (!pos.payment) return;
  pos.payment.method = method;
}

export function setPaymentQuantity(lineId, quantity) {
  if (!pos.payment) return;
  const line = pos.order.lines.find(
    (entry) => entry.lineId === lineId && entry.status === "open",
  );
  if (!line) return;
  const clamped = Math.min(line.quantity, Math.max(0, Math.floor(Number(quantity) || 0)));
  pos.payment.quantities = {
    ...pos.payment.quantities,
    [lineId]: clamped,
  };
}

export function setAllPaymentQuantities(selectAll = true) {
  if (!pos.payment) return;
  const openLines = pos.order.lines.filter((entry) => entry.status === "open");
  pos.payment.quantities = Object.fromEntries(
    openLines.map((line) => [line.lineId, selectAll ? line.quantity : 0]),
  );
}

/**
 * Takes the payment for the selected quantities (splitting a line when only
 * part of its quantity is paid), produces a receipt and closes the ticket
 * when every line is settled.
 */
export function settlePayment({ preview = true } = {}) {
  if (!pos.payment) return null;

  const ticket = pos.tickets.find((entry) => entry.id === pos.order.ticketId);
  const itemsRef = ticket ? ticket.items : pos.order.lines;
  const now = new Date().toISOString();
  const receiptId = `F-${String(Date.now()).slice(-6)}`;
  const method = pos.payment.method;
  const quantities = pos.payment.quantities || {};

  const receiptLines = [];
  const newPaidLines = [];

  for (const line of itemsRef) {
    if (line.status !== "open") continue;
    const payQty = Math.min(
      line.quantity,
      Math.max(0, Math.floor(Number(quantities[line.lineId]) || 0)),
    );
    if (payQty <= 0) continue;

    if (payQty === line.quantity) {
      line.status = "paid";
      line.paidAt = now;
      line.paidReceiptId = receiptId;
      // Material cost at today's prices, so later price changes leave this
      // sale's expense as it was.
      line.usage = recipeUsage(line.productId, line.quantity);
    } else {
      const paidSent = Math.min(line.sentQuantity || 0, payQty);
      line.quantity -= payQty;
      line.sentQuantity = Math.max(0, (line.sentQuantity || 0) - paidSent);
      newPaidLines.push({
        lineId: uid("line"),
        productId: line.productId,
        name: line.name,
        price: line.price,
        quantity: payQty,
        sentQuantity: paidSent,
        ingredients: [...line.ingredients],
        removedIngredients: [...line.removedIngredients],
        note: line.note,
        status: "paid",
        paidAt: now,
        paidReceiptId: receiptId,
        usage: recipeUsage(line.productId, payQty),
      });
    }

    receiptLines.push({
      name: line.name,
      quantity: payQty,
      price: line.price,
      removedIngredients: [...line.removedIngredients],
      note: line.note,
    });
  }

  if (!receiptLines.length) {
    closePayment();
    return null;
  }

  if (newPaidLines.length) {
    itemsRef.push(...newPaidLines);
  }

  const total = calculateTotal(receiptLines);
  const tendered = method === "cash" ? Number(pos.payment.tendered) || 0 : 0;

  const receipt = {
    id: receiptId,
    ticketId: ticket?.id || "",
    table: ticket?.table || pos.order.tableName || "-",
    guestName: ticket?.guestName || pos.order.guestName || "",
    note: ticket?.note || pos.order.note || "",
    method,
    createdAt: now,
    total,
    tendered: tendered >= total ? tendered : 0,
    change: tendered >= total ? tendered - total : 0,
    cashier: sessionDisplayName(),
    lines: receiptLines,
  };

  pos.lastReceipt = receipt;
  if (preview) pos.receipt = receipt;
  closePayment();

  if (ticket) {
    ticket.updatedAt = now;
    ticket.paymentMethod = method;
    const remaining = ticket.items.filter((line) => line.status === "open");
    if (!remaining.length) {
      ticket.status = "closed";
      ticket.closedAt = now;
      ticket.kitchenStatus = "completed";
      pos.order = emptyOrderFor(ticket.tableId, ticket.table);
    } else {
      pos.order.lines = ticket.items;
    }
    persistTickets();
    notifyTicketUpsert(ticket, { immediate: true });
  }

  return receipt;
}

export function closeReceipt() {
  pos.receipt = null;
}

/**
 * Rebuilds the receipt of a closed ticket so it can be printed again.
 * Only the paid lines belong on a receipt.
 */
export function reprintReceipt(ticketId) {
  const ticket = pos.tickets.find((entry) => entry.id === ticketId);
  if (!ticket) return null;

  const paid = ticket.items.filter((line) => line.status === "paid");
  if (!paid.length) {
    pushToast("Bu adisyonda ödenmiş kalem yok.", "warning");
    return null;
  }

  pos.receipt = {
    id: paid[0].paidReceiptId || `F-${ticket.id.slice(-6)}`,
    cashier: sessionDisplayName(),
    ticketId: ticket.id,
    table: ticket.table,
    guestName: ticket.guestName,
    note: ticket.note,
    method: ticket.paymentMethod || "cash",
    createdAt: paid[0].paidAt || ticket.closedAt || ticket.createdAt,
    total: calculateTotal(paid),
    lines: paid.map((line) => ({
      name: line.name,
      quantity: line.quantity,
      price: line.price,
      removedIngredients: [...line.removedIngredients],
      note: line.note,
    })),
  };

  return pos.receipt;
}

/** Shows the most recent receipt again. */
export function showLastReceipt() {
  if (!pos.lastReceipt) {
    pushToast("Bu oturumda henüz fiş kesilmedi.", "warning");
    return null;
  }
  pos.receipt = pos.lastReceipt;
  return pos.receipt;
}

/* ── Print data ───────────────────────────────────────────────────────── */

function printLine(line, quantity = line.quantity) {
  return {
    name: line.name,
    quantity,
    price: line.price,
    removedIngredients: [...line.removedIngredients],
    note: line.note,
  };
}

/** The bill ("ön adisyon") of the working order: its unpaid lines. */
export function billData() {
  const open = pos.order.lines.filter((line) => line.status === "open");
  if (!open.length) return null;
  return {
    id: pos.order.ticketId || "-",
    table: pos.order.tableName || "-",
    guestName: pos.order.guestName,
    note: pos.order.note,
    createdAt: new Date().toISOString(),
    total: calculateTotal(open),
    cashier: sessionDisplayName(),
    lines: open.map((line) => printLine(line)),
  };
}

/** Lines of a ticket the kitchen has not received yet, with the new quantity. */
export function unsentLines(ticket) {
  if (!ticket) return [];
  return ticket.items
    .filter((line) => line.status === "open" && line.quantity > (line.sentQuantity || 0))
    .map((line) => printLine(line, line.quantity - (line.sentQuantity || 0)));
}

/**
 * Kitchen slip data. With `onlyNew`, only what was added since the last slip
 * is included and the ticket is marked as sent.
 */
export function kitchenData(ticketId, { onlyNew = true } = {}) {
  const ticket = pos.tickets.find((entry) => entry.id === ticketId);
  if (!ticket) return null;

  const hadSent = ticket.items.some((line) => (line.sentQuantity || 0) > 0);
  const lines = onlyNew
    ? unsentLines(ticket)
    : ticket.items.filter((line) => line.status === "open").map((line) => printLine(line));
  if (!lines.length) return null;

  return {
    ticketId: ticket.id,
    table: ticket.table,
    guestName: ticket.guestName,
    note: ticket.note,
    createdAt: new Date().toISOString(),
    cashier: sessionDisplayName(),
    addition: onlyNew && hadSent,
    reprint: !onlyNew && hadSent,
    lines,
  };
}

export function markKitchenSent(ticketId) {
  const ticket = pos.tickets.find((entry) => entry.id === ticketId);
  if (!ticket) return;
  for (const line of ticket.items) {
    if (line.status === "open") line.sentQuantity = line.quantity;
  }
  ticket.updatedAt = new Date().toISOString();
  persistTickets();
  notifyTicketUpsert(ticket);
}

/* ── Ticket status ────────────────────────────────────────────────────── */

/**
 * The status a ticket is shown with in lists: closed tickets are completed,
 * open ones follow the kitchen state and turn late once they sit too long.
 */
export function ticketStatus(ticket, now = Date.now()) {
  if (!ticket) {
    return { key: "completed", label: "Tamamlandı", className: "completed" };
  }
  if (ticket.status === "closed") {
    return { key: "completed", label: "Tamamlandı", className: "completed" };
  }
  if (!settings.kitchenFlow) {
    return { key: "open", label: "Açık", className: "occupied" };
  }
  if (minutesSince(ticket.createdAt, now) > LATE_MINUTES) {
    return { key: "late", label: "Geç", className: "late" };
  }
  if (ticket.kitchenStatus === "preparing") {
    return { key: "preparing", label: "Hazırlanıyor", className: "preparing" };
  }
  if (ticket.kitchenStatus === "ready") {
    return { key: "ready", label: "Hazır", className: "ready" };
  }
  return { key: "pending", label: "Yeni", className: "pending" };
}

/** What the customer still owes on an open ticket, or what they paid on a closed one. */
export function ticketTotal(ticket) {
  if (!ticket) return 0;
  const lines =
    ticket.status === "closed"
      ? ticket.items.filter((line) => line.status === "paid")
      : ticket.items.filter((line) => line.status === "open");
  return calculateTotal(lines);
}

/* ── Kitchen ──────────────────────────────────────────────────────────── */

const KITCHEN_FLOW = ["pending", "preparing", "ready"];

export function advanceKitchen(ticketId) {
  const ticket = pos.tickets.find((entry) => entry.id === ticketId);
  if (!ticket) return;
  const index = KITCHEN_FLOW.indexOf(ticket.kitchenStatus);
  ticket.kitchenStatus = KITCHEN_FLOW[Math.min(index + 1, KITCHEN_FLOW.length - 1)];
  ticket.updatedAt = new Date().toISOString();
  persistTickets();
  notifyTicketUpsert(ticket);
}

export function openTickets() {
  return pos.tickets.filter((ticket) => ticket.status === "open");
}

/* ── Tables ───────────────────────────────────────────────────────────── */

export function ticketForTable(tableId) {
  return pos.tickets.find(
    (ticket) => ticket.status === "open" && ticket.tableId === tableId,
  );
}

export function tableStatus(tableId) {
  if (ticketForTable(tableId)) return "occupied";
  if (pos.tableStates[tableId] === "reserved") return "reserved";
  return "available";
}

export function tableStatusLabel(status) {
  if (status === "occupied") return "Dolu";
  if (status === "reserved") return "Rezerve";
  return "Boş";
}

export function setTableState(tableId, state) {
  const next = { ...pos.tableStates };
  if (state && next[tableId] === state) {
    delete next[tableId];
  } else if (state) {
    next[tableId] = state;
  } else {
    delete next[tableId];
  }
  pos.tableStates = next;
  persistTickets();
}

export function tableTotal(tableId) {
  const ticket = ticketForTable(tableId);
  if (!ticket) return 0;
  return calculateTotal(ticket.items.filter((line) => line.status === "open"));
}

/* ── Day summary ──────────────────────────────────────────────────────── */

export function dayStats(reference = new Date()) {
  const dayTickets = pos.tickets.filter((ticket) =>
    isSameDay(ticket.createdAt, reference),
  );

  let revenue = 0;
  let onlineRevenue = 0;
  let commission = 0;
  const soldItems = new Map();

  for (const ticket of dayTickets) {
    let ticketPaidRevenue = 0;
    for (const line of ticket.items) {
      if (line.status !== "paid") continue;
      const lineTotal = line.price * line.quantity;
      revenue += lineTotal;
      ticketPaidRevenue += lineTotal;
      // Discount lines lower the revenue but are not products sold.
      if (line.price < 0) continue;
      const key = line.name;
      const entry = soldItems.get(key) || { name: key, quantity: 0, total: 0 };
      entry.quantity += line.quantity;
      entry.total += lineTotal;
      soldItems.set(key, entry);
    }
    const rate = onlineCommissionRate(ticket, settings.trendyolCommission);
    if (rate > 0 && ticketPaidRevenue > 0) {
      onlineRevenue += ticketPaidRevenue;
      commission += ticketPaidRevenue * (rate / 100);
    }
  }

  const closedCount = dayTickets.filter((ticket) => ticket.status === "closed").length;

  return {
    orderCount: closedCount,
    revenue,
    onlineRevenue,
    commission,
    netRevenue: revenue - commission,
    average: closedCount ? revenue / closedCount : 0,
    openCount: dayTickets.filter((ticket) => ticket.status === "open").length,
    /** Every product paid today, best sellers first. */
    soldItems: [...soldItems.values()].sort(
      (a, b) => b.quantity - a.quantity || b.total - a.total || a.name.localeCompare(b.name, "tr"),
    ),
  };
}

/* ── Sound ────────────────────────────────────────────────────────────── */

/* ── Delivery platform orders ─────────────────────────────────────────── */

/** Every imported platform order is grouped under this pseudo table. */
export const ONLINE_TABLE = { id: "online", name: "Online sipariş" };

function foldName(text) {
  return String(text || "")
    .toLocaleLowerCase("tr-TR")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** The menu item a platform line refers to: exact name first, then a unique partial match. */
function matchMenuItem(name) {
  const needle = foldName(name);
  if (!needle) return null;
  const exact = menu.items.find((item) => foldName(item.name) === needle);
  if (exact) return exact;
  const partial = menu.items.filter((item) => {
    const candidate = foldName(item.name);
    return candidate && (needle.includes(candidate) || candidate.includes(needle));
  });
  return partial.length === 1 ? partial[0] : null;
}

/**
 * Records an order taken on a delivery platform (sent by the vendor-portal
 * userscript, see scripts/online-order-bridge.user.js) as a paid adisyon,
 * so it counts toward the day's sales and the material usage.
 *
 * `order` = { platform, orderNo?, customer?, note?, total?, discount?, items: [{ name, quantity, total }] }
 * where `total` of an item is the line total, `discount` the seller discount
 * shown by the platform and `total` of the order what the customer paid.
 * Orders are de-duplicated by order number; without one, by `fallbackId`
 * (the bridge's queue entry), so two identical orders are never merged.
 *
 * Returns { status: "imported" | "duplicate" | "invalid", ticket?, unmatched?, mismatch? }
 * where `mismatch` is set when line totals − discount ≠ order total, i.e. the
 * page was read wrong (an option row counted as a product, a missed line…).
 */
export function importExternalOrder(order, { fallbackId = "" } = {}) {
  const items = Array.isArray(order?.items)
    ? order.items
        .map((item) => {
          const options = Array.isArray(item?.options)
            ? item.options
                .map((opt) =>
                  typeof opt === "string"
                    ? opt.trim()
                    : String(opt?.text || opt?.name || "").trim(),
                )
                .filter(Boolean)
            : [];
          return {
            name: String(item?.name || "").trim(),
            quantity: Math.max(1, Math.round(Number(item?.quantity) || 1)),
            total: Number(item?.total) || 0,
            options,
          };
        })
        .filter((item) => item.name)
    : [];
  if (!items.length) return { status: "invalid" };

  const platform = String(order.platform || "Online").trim();
  const orderNo = String(order.orderNo || "").trim();
  const key = (orderNo || fallbackId || uid("x")).replace(/[^\w-]/g, "");
  const id = `ON-${key}`;

  if (pos.tickets.some((ticket) => ticket.id === id)) {
    return { status: "duplicate", ticket: pos.tickets.find((ticket) => ticket.id === id) };
  }

  const now = new Date().toISOString();
  const receiptId = `F-${key.slice(-12)}`;
  const unmatched = [];

  const lines = items.map((item) => {
    const product = matchMenuItem(item.name);
    if (!product) unmatched.push(item.name);
    const price = item.total ? item.total / item.quantity : Number(product?.price) || 0;
    return {
      lineId: uid("line"),
      productId: product?.id || "",
      name: product?.name || item.name,
      price,
      quantity: item.quantity,
      sentQuantity: item.quantity,
      ingredients: [],
      removedIngredients: [],
      note: item.options.join(", "),
      status: "paid",
      paidAt: now,
      paidReceiptId: receiptId,
      usage: product ? recipeUsage(product.id, item.quantity) : null,
    };
  });

  // What the platform pays out can be lower than the line prices (seller
  // discounts): the gap is booked as a discount line so revenue stays true.
  const linesTotal = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const paid = Number(order.total);
  const discount = Number(order.discount);
  const mismatch =
    Number.isFinite(paid) &&
    paid > 0 &&
    Math.abs(linesTotal - (Number.isFinite(discount) ? discount : 0) - paid) > 0.009
      ? { linesTotal, discount: Number.isFinite(discount) ? discount : 0, total: paid }
      : null;
  if (Number.isFinite(paid) && paid > 0 && linesTotal - paid > 0.009) {
    lines.push({
      lineId: uid("line"),
      productId: "",
      name: `${platform} indirimi`,
      price: -(linesTotal - paid),
      quantity: 1,
      sentQuantity: 1,
      ingredients: [],
      removedIngredients: [],
      note: "",
      status: "paid",
      paidAt: now,
      paidReceiptId: receiptId,
      usage: null,
    });
  }

  // Append configured fixed online expense menu items (e.g. Benzin parası,
  // Paket gideri) as 1 unit at 0 TL so revenue & commission stay exact while
  // their recipe costs flow into the expense report.
  for (const itemId of settings.onlineAutoItems || []) {
    const product = menu.items.find((entry) => entry.id === itemId);
    if (!product) continue;
    if (lines.some((line) => line.productId === product.id)) continue;
    lines.push({
      lineId: uid("line"),
      productId: product.id,
      name: product.name,
      price: 0,
      quantity: 1,
      sentQuantity: 1,
      ingredients: [],
      removedIngredients: [],
      note: "Otomatik online gideri",
      status: "paid",
      paidAt: now,
      paidReceiptId: receiptId,
      usage: recipeUsage(product.id, 1),
    });
  }

  const ticket = {
    id,
    tableId: ONLINE_TABLE.id,
    table: ONLINE_TABLE.name,
    guestName: String(order.customer || "").trim(),
    note: [`${platform}${orderNo ? ` #${orderNo}` : ""}`, String(order.note || "").trim()]
      .filter(Boolean)
      .join(" · "),
    createdAt: now,
    updatedAt: now,
    closedAt: now,
    status: "closed",
    kitchenStatus: "completed",
    paymentMethod: "online",
    platform,
    commissionRate:
      settings.trendyolCommission > 0 ? clampCommission(settings.trendyolCommission) : null,
    items: lines,
  };

  pos.tickets = [...pos.tickets, ticket];
  persistTickets();
  notifyTicketUpsert(ticket, { immediate: true });
  return { status: "imported", ticket, unmatched, mismatch };
}

let audioContext = null;

export function playChime() {
  if (!settings.soundEnabled) return;
  if (typeof window === "undefined") return;

  try {
    if (!audioContext) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      audioContext = new AudioCtx();
    }
    if (audioContext.state === "suspended") {
      audioContext.resume();
    }

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();
    oscillator.connect(gain);
    gain.connect(audioContext.destination);
    oscillator.type = "sine";
    oscillator.frequency.value = 880;
    gain.gain.setValueAtTime(0.16, audioContext.currentTime);
    gain.gain.exponentialRampToValueAtTime(
      0.01,
      audioContext.currentTime + 0.18,
    );
    oscillator.start();
    oscillator.stop(audioContext.currentTime + 0.2);
  } catch {
    // Sound is a nicety; never block the order on it.
  }
}
