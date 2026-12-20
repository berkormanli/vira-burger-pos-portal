// ==UserScript==
// @name         Vira POS – Online sipariş köprüsü
// @namespace    vira-burger-pos
// @version      1.0.2
// @description  Paket servis platformunun satıcı panelinde "Etiketi Yazdır"a basılınca siparişi Vira POS'a adisyon olarak aktarır.
// @match        https://PLATFORM-SATICI-PANELI.example/*
// @match        http://localhost:5180/*
// @match        http://localhost:5173/*
// @match        https://POS-ADRESI.example/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addValueChangeListener
// @run-at       document-idle
// ==/UserScript==

/*
 * KURULUM
 * 1. Tarayıcıya Tampermonkey eklentisini kurun, bu dosyayı yeni script olarak ekleyin.
 * 2. Yukarıdaki @match satırlarını düzenleyin:
 *    - ilk satır: platformun satıcı paneli adresi (siparişin açıldığı sayfa),
 *    - diğerleri: Vira POS'un açıldığı adres(ler).
 *    Aynı adresleri aşağıdaki CONFIG.POS_ORIGINS listesine de yazın.
 *    localhost:5180 yereldeki Trendyol mock'u (`pnpm mock:trendyol`).
 * 3. Satıcı paneli ve Vira POS AYNI tarayıcıda açık olmalı. Siparişler
 *    Tampermonkey'in kendi deposunda sıraya alınır; POS sekmesi kapalıysa
 *    açıldığında aktarılır.
 *
 * NASIL ÇALIŞIR
 * - Satıcı panelinde "Etiketi Yazdır" (data-testid="print-receipt-button")
 *   tıklandığında sipariş detayındaki ürünler okunur. Platformun kendi
 *   etiket yazdırması aynen devam eder.
 * - Sipariş sıraya eklenir; POS sekmesindeki bu script siparişi POS'a iletir,
 *   POS "Online sipariş" masasında ödenmiş (Online) bir adisyon açar ve
 *   alındı bilgisini geri yollar. Sipariş numarası okunabildiyse aynı sipariş
 *   iki kez aktarılmaz; okunamadıysa her "Etiketi Yazdır" ayrı adisyon açar.
 */

(function () {
  "use strict";

  const CONFIG = {
    /** Vira POS'un açıldığı adresler (origin). */
    POS_ORIGINS: ["http://localhost:5173", "https://POS-ADRESI.example"],
    /** Adisyonda görünecek platform adı. */
    PLATFORM: "Online",
    /** Sipariş numarasının yazdığı elementin seçicisi; bilinmiyorsa boş bırakın. */
    ORDER_NO_SELECTOR: "",
    /** Müşteri adının yazdığı elementin seçicisi; bilinmiyorsa boş bırakın. */
    CUSTOMER_SELECTOR: "",
    /** Aktarılmamış siparişler bu kadar süre sonra sıradan silinir. */
    QUEUE_TTL_MS: 2 * 24 * 60 * 60 * 1000,
  };

  const QUEUE_KEY = "vira_pos_online_queue";
  const PRINT_BUTTON = '[data-testid="print-receipt-button"]';

  /* ── Sıra (Tampermonkey deposu; tüm eşleşen sitelerde ortak) ──────────── */

  function readQueue() {
    try {
      const queue = JSON.parse(GM_getValue(QUEUE_KEY, "[]"));
      const cutoff = Date.now() - CONFIG.QUEUE_TTL_MS;
      return Array.isArray(queue) ? queue.filter((entry) => entry && entry.at > cutoff) : [];
    } catch {
      return [];
    }
  }

  function writeQueue(queue) {
    GM_setValue(QUEUE_KEY, JSON.stringify(queue));
  }

  /* ── Satıcı paneli: siparişi oku ──────────────────────────────────────── */

  /** "1.234,50₺" → 1234.5 */
  function parseMoney(text) {
    const clean = String(text || "").replace(/[^\d.,-]/g, "");
    if (!clean) return NaN;
    const normalized = clean.includes(",")
      ? clean.replace(/\./g, "").replace(",", ".")
      : clean;
    return Number(normalized);
  }

  function text(root, selector) {
    const node = selector ? root.querySelector(selector) : null;
    return node ? node.textContent.replace(/\s+/g, " ").trim() : "";
  }

  /** The order-details container the clicked button belongs to. */
  function orderRoot(button) {
    let node = button;
    while (node && node !== document.body) {
      if (node.querySelector && node.querySelector(".order-details-item-list")) return node;
      node = node.parentElement || node.getRootNode()?.host || null;
    }
    return document;
  }

  function findOrderNo(root) {
    const configured = text(root, CONFIG.ORDER_NO_SELECTOR) || text(document, CONFIG.ORDER_NO_SELECTOR);
    if (configured) return configured.replace(/^#/, "");

    const tagged = root.querySelector('[data-testid*="order-number" i], [data-testid*="order-no" i], [class*="order-number" i]');
    if (tagged) {
      const match = tagged.textContent.match(/[A-Z0-9-]{4,}/i);
      if (match) return match[0];
    }

    const body = (root.innerText || root.textContent || "");
    const labelled = body.match(/Sipari[şs]\s*(?:No|Numaras[ıi]|Kodu)\s*[:#]?\s*#?\s*([A-Z0-9-]{4,})/i);
    if (labelled) return labelled[1];

    // Many vendor panels keep the order id in the address.
    const fromUrl = location.pathname.match(/(\d{6,})/);
    return fromUrl ? fromUrl[1] : "";
  }

  function findTotal(root) {
    const body = root.innerText || root.textContent || "";
    // The last "Toplam:" (not "Ara Toplam") is what the customer paid.
    const matches = [...body.matchAll(/(?:^|[^\p{L}])(?<!Ara\s)Toplam\s*:\s*([\d.,]+)\s*(?:₺|TL)/giu)];
    return matches.length ? parseMoney(matches[matches.length - 1][1]) : NaN;
  }

  /** "Satıcı İndirim Tutarı: 170,00₺" — the discount the restaurant funds. */
  function findDiscount(root) {
    const body = root.innerText || root.textContent || "";
    const match = body.match(/Sat[ıi]c[ıi]\s+[İI]ndirim\s+Tutar[ıi]\s*:?\s*([\d.,]+)\s*(?:₺|TL)/iu);
    return match ? parseMoney(match[1]) : NaN;
  }

  function readOrder(button) {
    const root = orderRoot(button);
    const list = root.querySelector(".order-details-item-list") || root;
    const rows = list.querySelectorAll(".order-item--product");

    const items = [];
    for (const row of rows) {
      const name = text(row, ".order-item--product__name");
      if (!name) continue;
      items.push({
        name,
        quantity: Math.max(1, parseInt(text(row, ".order-item__count"), 10) || 1),
        total: parseMoney(text(row, ".order-item__total-price")) || 0,
      });
    }
    if (!items.length) return null;

    const total = findTotal(root);
    const discount = findDiscount(root);
    return {
      platform: CONFIG.PLATFORM,
      orderNo: findOrderNo(root),
      customer: text(root, CONFIG.CUSTOMER_SELECTOR),
      total: Number.isFinite(total) ? total : undefined,
      discount: Number.isFinite(discount) ? discount : undefined,
      placedAt: new Date().toISOString(),
      items,
    };
  }

  function notify(message, ok = true) {
    const box = document.createElement("div");
    box.textContent = message;
    box.setAttribute("role", "status");
    Object.assign(box.style, {
      position: "fixed",
      right: "16px",
      bottom: "16px",
      zIndex: 2147483647,
      padding: "10px 14px",
      borderRadius: "10px",
      font: "600 14px/1.3 system-ui, sans-serif",
      color: "#fff",
      background: ok ? "#1f7a4d" : "#b3261e",
      boxShadow: "0 8px 24px rgba(0,0,0,.25)",
    });
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 3500);
  }

  function startPortal() {
    // Capture phase + composedPath: the real <button> sits inside the
    // bl-button's shadow root. Never preventDefault: the platform's own
    // label must still print.
    document.addEventListener(
      "click",
      (event) => {
        const button = event
          .composedPath()
          .find((node) => node instanceof Element && node.matches(PRINT_BUTTON));
        if (!button) return;

        try {
          const order = readOrder(button);
          if (!order) {
            notify("Vira POS: siparişte ürün bulunamadı, aktarılmadı.", false);
            return;
          }
          const queue = readQueue();
          queue.push({
            id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
            at: Date.now(),
            order,
          });
          writeQueue(queue);
          notify(`Vira POS'a gönderildi${order.orderNo ? ` (#${order.orderNo})` : ""}.`);
        } catch (error) {
          console.error("[Vira POS köprüsü]", error);
          notify("Vira POS: sipariş okunamadı.", false);
        }
      },
      true,
    );
  }

  /* ── Vira POS: sıradaki siparişleri uygulamaya ilet ───────────────────── */

  function startPos() {
    let ready = false;

    function flush() {
      if (!ready) return;
      const queue = readQueue();
      if (!queue.length) return;
      window.postMessage(
        { type: "vira-pos:external-order", orders: queue.map(({ id, order }) => ({ id, order })) },
        location.origin,
      );
    }

    window.addEventListener("message", (event) => {
      // Tampermonkey runs this script in its own world: `window` here is not
      // the page's window, so `event.source !== window` would drop every
      // message from the POS. The origin check is what matters.
      if (event.origin !== location.origin) return;
      const data = event.data;
      if (data?.type === "vira-pos:ready") {
        ready = true;
        flush();
      } else if (data?.type === "vira-pos:external-order-ack" && Array.isArray(data.ids)) {
        const done = new Set(data.ids);
        writeQueue(readQueue().filter((entry) => !done.has(entry.id)));
      }
    });

    GM_addValueChangeListener(QUEUE_KEY, (_name, _old, _value, remote) => {
      if (remote) flush();
    });

    // The POS may already be up and have announced itself before this ran.
    window.postMessage({ type: "vira-pos:bridge-hello" }, location.origin);
  }

  const isPos = window.__viraBridgeRole
    ? window.__viraBridgeRole === "pos"
    : CONFIG.POS_ORIGINS.includes(location.origin);
  if (isPos) startPos();
  else startPortal();
})();
