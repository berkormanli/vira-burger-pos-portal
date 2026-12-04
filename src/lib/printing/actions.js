/**
 * Print actions used by the screens: they pick the data, print it with the
 * right profile and report the outcome as a toast.
 */

import { billData, kitchenData, markKitchenSent, pos, pushToast } from "../pos.svelte.js";
import { printDocument } from "./print.svelte.js";

async function run(kind, data, options = {}) {
  const result = await printDocument(kind, data, options);
  pushToast(result.message, result.ok ? "success" : "error");
  return result;
}

export function printReceipt(receipt, options = {}) {
  if (!receipt) return Promise.resolve({ ok: false });
  return run("receipt", receipt, options);
}

export function printBill(options = {}) {
  const data = billData();
  if (!data) {
    pushToast("Hesap fişi için açık kalem yok.", "warning");
    return Promise.resolve({ ok: false });
  }
  return run("bill", data, options);
}

/**
 * Prints the kitchen slip of a ticket. By default only the lines added since
 * the last slip; they are marked as sent once the printer accepts the job.
 */
export async function sendToKitchen(ticketId, { onlyNew = true, quiet = false } = {}) {
  const data = kitchenData(ticketId, { onlyNew });
  if (!data) {
    if (!quiet) pushToast("Mutfağa gönderilecek yeni ürün yok.", "info");
    return { ok: false };
  }
  const result = await printDocument("kitchen", data);
  if (result.ok) markKitchenSent(ticketId);
  pushToast(
    result.ok ? `Mutfak fişi yazdırıldı · ${data.table}` : result.message,
    result.ok ? "success" : "error",
  );
  return result;
}

export function reprintLastReceipt() {
  if (!pos.lastReceipt) {
    pushToast("Bu oturumda henüz fiş kesilmedi.", "warning");
    return Promise.resolve({ ok: false });
  }
  return run("receipt", pos.lastReceipt);
}
