(() => {
  "use strict";

  if (window.__viraPosExtensionLoaded) return;
  window.__viraPosExtensionLoaded = true;

  let posReady = false;
  let isPosPage =
    Boolean(document.querySelector('meta[name="vira-pos-app"]')) ||
    /Vira Burger POS/i.test(document.title || "");

  function safeJsonParse(raw) {
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function readPosContext() {
    const auth = safeJsonParse(window.localStorage.getItem("pocketbase_auth"));
    const settings = safeJsonParse(window.localStorage.getItem("vira_pos_settings_v1"));
    const record = auth?.record || auth?.model || null;
    const userLabel = record
      ? String(record.name || record.username || record.email || "").trim()
      : "";
    return {
      origin: location.origin,
      pbUrl: typeof settings?.pocketbaseUrl === "string" ? settings.pocketbaseUrl.trim() : "",
      authCollection:
        typeof settings?.authCollection === "string" ? settings.authCollection.trim() : "",
      restaurantId:
        typeof settings?.restaurantId === "string" ? settings.restaurantId.trim() : "",
      pbToken: typeof auth?.token === "string" ? auth.token.trim() : "",
      userLabel,
    };
  }

  async function syncPosContext() {
    if (!isPosPage) return;
    try {
      const ctx = readPosContext();
      await chrome.runtime.sendMessage({
        type: "SYNC_POS_CONTEXT",
        context: ctx,
      });
    } catch (error) {
      console.warn("[Vira POS köprüsü] POS bağlamı senkronize edilemedi:", error);
    }
  }

  async function notifyPosReady() {
    posReady = true;
    isPosPage = true;
    await syncPosContext();
    try {
      await chrome.runtime.sendMessage({
        type: "POS_READY",
        origin: location.origin,
      });
    } catch (error) {
      console.warn("[Vira POS köprüsü] POS hazır bildirimi gönderilemedi:", error);
    }
  }

  window.addEventListener("message", (event) => {
    if (event.origin !== location.origin) return;
    const data = event.data;
    if (!data || typeof data !== "object") return;

    if (data.type === "vira-pos:ready") {
      void notifyPosReady();
    } else if (data.type === "vira-pos:context-changed") {
      isPosPage = true;
      void syncPosContext();
    } else if (data.type === "vira-pos:external-order-ack" && Array.isArray(data.ids)) {
      void chrome.runtime
        .sendMessage({
          type: "POS_ORDER_ACK",
          ids: data.ids,
          results: Array.isArray(data.results) ? data.results : [],
        })
        .catch((error) => {
          console.warn("[Vira POS köprüsü] ACK arka plana iletilemedi:", error);
        });
    }
  });

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "DELIVER_ORDERS") {
      if (!posReady || !Array.isArray(message.orders) || !message.orders.length) {
        sendResponse({ delivered: false, posReady });
        return;
      }
      window.postMessage(
        { type: "vira-pos:external-order", orders: message.orders },
        location.origin,
      );
      sendResponse({ delivered: true, count: message.orders.length });
      return;
    }

    if (message?.type === "PING_POS") {
      sendResponse({ ok: true, isPosPage, posReady, origin: location.origin });
      return;
    }

    if (message?.type === "REQUEST_POS_CONTEXT") {
      (async () => {
        if (isPosPage) await syncPosContext();
        sendResponse({ ok: true, isPosPage, posReady });
      })();
      return true;
    }
  });

  if (isPosPage) {
    void syncPosContext();
    window.postMessage({ type: "vira-pos:bridge-hello" }, location.origin);
  }
})();
