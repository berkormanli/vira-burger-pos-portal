import { settings } from "./settings.svelte.js";
import { isSameDay, minutesSince, uid } from "./format.js";
import { sessionDisplayName } from "./session.svelte.js";
import { recipeUsage } from "./inventory.svelte.js";

/**
 * The terminal's own state: open tickets, the working order in the order
 * panel, table status and the receipts taken today. Tickets live in this
 * browser only — the menu is the single thing that comes from PocketBase.
 */

const TICKET_STORAGE_KEY = "vira_pos_tickets_v1";
const TABLE_STATE_STORAGE_KEY = "vira_pos_table_states_v1";

export const LATE_MINUTES = 20;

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
    kitchenStatus: ["pending", "preparing", "ready"].includes(raw.kitchenStatus)
      ? raw.kitchenStatus
      : "pending",
    paymentMethod: raw.paymentMethod === "card" ? "card" : "cash",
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
    } else {
      pos.tickets = pos.tickets.filter((entry) => entry.id !== ticket.id);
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
  pos.payment = {
    lineIds: payable.map((line) => line.lineId),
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

/**
 * Takes the payment for the selected lines, produces a receipt and closes
 * the ticket when every line is settled.
 */
export function settlePayment({ preview = true } = {}) {
  if (!pos.payment) return null;

  const ticket = pos.tickets.find((entry) => entry.id === pos.order.ticketId);
  const selected = (ticket ? ticket.items : pos.order.lines).filter(
    (line) => line.status === "open" && pos.payment.lineIds.includes(line.lineId),
  );
  if (!selected.length) {
    closePayment();
    return null;
  }

  const now = new Date().toISOString();
  const receiptId = `F-${String(Date.now()).slice(-6)}`;
  const total = calculateTotal(selected);
  const method = pos.payment.method;
  const tendered = method === "cash" ? Number(pos.payment.tendered) || 0 : 0;

  for (const line of selected) {
    line.status = "paid";
    line.paidAt = now;
    line.paidReceiptId = receiptId;
    // Material cost at today's prices, so later price changes leave this
    // sale's expense as it was.
    line.usage = recipeUsage(line.productId, line.quantity);
  }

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
    lines: selected.map((line) => ({
      name: line.name,
      quantity: line.quantity,
      price: line.price,
      removedIngredients: [...line.removedIngredients],
      note: line.note,
    })),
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
    lines,
  };
}

export function markKitchenSent(ticketId) {
  const ticket = pos.tickets.find((entry) => entry.id === ticketId);
  if (!ticket) return;
  for (const line of ticket.items) {
    if (line.status === "open") line.sentQuantity = line.quantity;
  }
  persistTickets();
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
  const soldItems = new Map();

  for (const ticket of dayTickets) {
    for (const line of ticket.items) {
      if (line.status !== "paid") continue;
      revenue += line.price * line.quantity;
      const key = line.name;
      const entry = soldItems.get(key) || { name: key, quantity: 0, total: 0 };
      entry.quantity += line.quantity;
      entry.total += line.price * line.quantity;
      soldItems.set(key, entry);
    }
  }

  const closedCount = dayTickets.filter((ticket) => ticket.status === "closed").length;

  return {
    orderCount: closedCount,
    revenue,
    average: closedCount ? revenue / closedCount : 0,
    openCount: dayTickets.filter((ticket) => ticket.status === "open").length,
    topItems: [...soldItems.values()].sort((a, b) => b.quantity - a.quantity).slice(0, 5),
  };
}

/* ── Sound ────────────────────────────────────────────────────────────── */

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
