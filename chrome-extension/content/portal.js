(() => {
  "use strict";

  if (window.__viraPortalExtensionLoaded) return;
  window.__viraPortalExtensionLoaded = true;

  const PRINT_BUTTON_SELECTOR = '[data-testid="print-receipt-button"]';
  const PRINT_BUTTON_TEXT_RE = /^(etiketi?\s*yazd[ıi]r|fi[şs]i?\s*yazd[ıi]r)$/i;
  const ORDER_NO_SELECTORS = [
    '[data-testid*="order-number" i]',
    '[data-testid*="order-no" i]',
    '[class*="order-number" i]',
  ];
  const OPTION_SELECTOR =
    '.order-item--option, [class*="option"], [class*="modifier"], [class*="extra"], [class*="ingredient"]';
  const EXCLUDED_OPTION_CLASS_RE =
    /(?:order-item--product__name|order-item--product__desc|order-item__count|order-item__total-price)/i;
  const MAX_RAW_TEXT = 50000;

  function cleanText(value) {
    return String(value || "").replace(/\s+/g, " ").trim();
  }

  /** "1.234,50₺" → 1234.5 */
  function parseMoney(text) {
    const clean = String(text || "").replace(/[^\d.,-]/g, "");
    if (!clean) return NaN;
    const normalized = clean.includes(",")
      ? clean.replace(/\./g, "").replace(",", ".")
      : clean;
    const value = Number(normalized);
    return Number.isFinite(value) ? value : NaN;
  }

  function queryText(root, selector) {
    if (!root || !selector || !root.querySelector) return "";
    const node = root.querySelector(selector);
    return node ? cleanText(node.textContent) : "";
  }

  function getComposedButton(event) {
    const path = typeof event.composedPath === "function" ? event.composedPath() : [];
    for (const node of path) {
      if (!(node instanceof Element)) continue;
      if (node.matches(PRINT_BUTTON_SELECTOR)) return node;
    }
    for (const node of path) {
      if (!(node instanceof Element)) continue;
      if (!node.matches('bl-button, button, [role="button"]')) continue;
      const label = cleanText(node.textContent);
      if (PRINT_BUTTON_TEXT_RE.test(label)) return node;
    }
    return null;
  }

  function orderRoot(button) {
    let node = button;
    while (node && node !== document.body && node !== document.documentElement) {
      if (
        node.querySelector &&
        (node.querySelector(".order-details-item-list") || node.classList?.contains("order-details"))
      ) {
        return node;
      }
      node = node.parentElement || (typeof node.getRootNode === "function" ? node.getRootNode()?.host : null) || null;
    }
    return document.querySelector(".order-details") || document;
  }

  function extractOrderNoFromNode(node) {
    if (!node) return "";
    if (node.querySelector) {
      for (const selector of ORDER_NO_SELECTORS) {
        const tagged = node.querySelector(selector);
        if (!tagged) continue;
        const match = cleanText(tagged.textContent).match(/[A-Z0-9-]{4,}/i);
        if (match) return match[0];
      }
    }
    const text = node.innerText || node.textContent || "";
    const labelled = text.match(/Sipari[şs]\s*(?:No|Numaras[ıi]|Kodu)\s*[:#]?\s*#?\s*([A-Z0-9-]{4,})/i);
    return labelled ? labelled[1] : "";
  }

  function findOrderNo(root) {
    const inRoot = extractOrderNoFromNode(root);
    if (inRoot) return inRoot.replace(/^#/, "");

    if (root !== document && document.body) {
      const inBody = extractOrderNoFromNode(document.body);
      if (inBody) return inBody.replace(/^#/, "");
    }

    const urlBlob = `${location.pathname || ""} ${location.search || ""} ${location.hash || ""}`;
    const explicit = urlBlob.match(/(?:\/orders?\/|[?&](?:order(?:No|Id|Number|_id))=)([A-Z0-9-]{6,})/i);
    if (explicit) return explicit[1];

    // Strip `/meal/<restaurantId>` so Trendyol's store ID is never mistaken for an order number.
    const sanitizedPath = String(location.pathname || "").replace(/\/meal\/\d+/gi, "");
    const fallbackMatches = [...sanitizedPath.matchAll(/(\d{6,})/g)];
    return fallbackMatches.length ? fallbackMatches[fallbackMatches.length - 1][1] : "";
  }

  function findTotal(root) {
    const body = root?.innerText || root?.textContent || "";
    const matches = [
      ...body.matchAll(/(?:^|[^\p{L}])(?<!Ara\s)Toplam\s*:\s*([\d.,]+)\s*(?:₺|TL)/giu),
    ];
    return matches.length ? parseMoney(matches[matches.length - 1][1]) : NaN;
  }

  function findDiscount(root) {
    const body = root?.innerText || root?.textContent || "";
    const match = body.match(/Sat[ıi]c[ıi]\s+[İI]ndirim\s+Tutar[ıi]\s*:?\s*([\d.,]+)\s*(?:₺|TL)/iu);
    return match ? parseMoney(match[1]) : NaN;
  }

  function parseOptionText(rawText) {
    const text = cleanText(rawText).replace(/^[+•·\-–]\s*/, "");
    if (!text) return null;
    const priceMatch = text.match(/\(\s*([+-]?\s*[\d.,]+)\s*(?:₺|TL)\s*\)\s*$/i);
    let name = text;
    let price = undefined;
    if (priceMatch) {
      const parsed = parseMoney(priceMatch[1]);
      if (Number.isFinite(parsed)) price = parsed;
      name = cleanText(text.slice(0, priceMatch.index));
    }
    return {
      text: cleanText(rawText),
      name: name || text,
      ...(price !== undefined ? { price } : {}),
    };
  }

  function isExcludedOptionElement(node) {
    const className = typeof node.className === "string" ? node.className : "";
    return EXCLUDED_OPTION_CLASS_RE.test(className);
  }

  function collectOptionsForRow(row) {
    const options = [];
    const seen = new Set();

    const pushOption = (rawText) => {
      const parsed = parseOptionText(rawText);
      if (!parsed) return;
      const key = parsed.text.toLocaleLowerCase("tr-TR");
      if (seen.has(key)) return;
      seen.add(key);
      options.push(parsed);
    };

    if (row.querySelectorAll) {
      const nested = row.querySelectorAll(OPTION_SELECTOR);
      for (const node of nested) {
        if (isExcludedOptionElement(node)) continue;
        // Skip wrapper nodes that contain matching option children to avoid duplicated text.
        if (node.querySelector && node.querySelector(OPTION_SELECTOR)) continue;
        pushOption(node.innerText || node.textContent || "");
      }
    }

    // Collect sibling .order-item rows immediately following this product row
    // that are not products and not headers (some layouts render options as siblings).
    let sibling = row.nextElementSibling;
    while (sibling) {
      const cls = sibling.classList;
      if (!cls || !cls.contains("order-item")) break;
      if (cls.contains("order-item--product") || cls.contains("order-item--header")) break;
      pushOption(sibling.innerText || sibling.textContent || "");
      sibling = sibling.nextElementSibling;
    }

    return options;
  }

  function collectSummaryLines(root) {
    if (!root?.querySelectorAll) return [];
    const nodes = root.querySelectorAll(".order-summary p, .order-summary div");
    const lines = [];
    const seen = new Set();
    for (const node of nodes) {
      // Leaf-ish elements only so container divs aren't duplicated with child <p>s.
      if (node.children && node.children.length > 0 && node.querySelector("p, div")) continue;
      const text = cleanText(node.innerText || node.textContent || "");
      if (!text || seen.has(text)) continue;
      seen.add(text);
      lines.push(text);
    }
    return lines;
  }

  function readOrder(rootHint, trigger) {
    const root = rootHint || document.querySelector(".order-details") || document;
    const list = root.querySelector?.(".order-details-item-list") || root;
    const rows = list.querySelectorAll ? list.querySelectorAll(".order-item--product") : [];

    const items = [];
    for (const row of rows) {
      const name = queryText(row, ".order-item--product__name");
      if (!name) continue;
      const desc = queryText(row, ".order-item--product__desc");
      const countText = queryText(row, ".order-item__count");
      const totalText = queryText(row, ".order-item__total-price");
      const total = parseMoney(totalText);
      const options = collectOptionsForRow(row);
      items.push({
        name,
        desc,
        options,
        quantity: Math.max(1, parseInt(countText, 10) || 1),
        total: Number.isFinite(total) ? total : 0,
        rawText: cleanText(row.innerText || row.textContent || ""),
      });
    }

    const total = findTotal(root);
    const discount = findDiscount(root);
    const rawRootText = String(root.innerText || root.textContent || "").trim().slice(0, MAX_RAW_TEXT);
    const note = queryText(root, ".order-note__content") || queryText(root, ".order-note");
    const info = queryText(root, ".order-details-info-content");
    const summaryLines = collectSummaryLines(root);

    return {
      orderNo: findOrderNo(root),
      customer: "",
      note,
      info,
      summaryLines,
      total: Number.isFinite(total) ? total : undefined,
      discount: Number.isFinite(discount) ? discount : undefined,
      placedAt: new Date().toISOString(),
      sourceUrl: location.href,
      trigger: trigger || "print_button",
      rawText: rawRootText,
      items,
      parseFailed: items.length === 0,
    };
  }

  function showToast(message, kind = "ok") {
    if (!document.body) return;
    const box = document.createElement("div");
    box.textContent = message;
    box.setAttribute("role", "status");
    const bg = kind === "ok" ? "#1f7a4d" : kind === "warn" ? "#b45309" : "#b3261e";
    Object.assign(box.style, {
      position: "fixed",
      right: "16px",
      bottom: "16px",
      zIndex: "2147483647",
      maxWidth: "360px",
      padding: "10px 14px",
      borderRadius: "10px",
      font: "600 13px/1.35 system-ui, -apple-system, sans-serif",
      color: "#fff",
      background: bg,
      boxShadow: "0 8px 24px rgba(0,0,0,.25)",
      pointerEvents: "none",
    });
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 4500);
  }

  async function captureAndSend(rootHint, trigger) {
    let order;
    try {
      order = readOrder(rootHint, trigger);
    } catch (error) {
      console.error("[Vira POS köprüsü] Sipariş okuma hatası:", error);
      order = {
        orderNo: findOrderNo(rootHint || document),
        customer: "",
        note: "",
        info: "",
        summaryLines: [],
        placedAt: new Date().toISOString(),
        sourceUrl: location.href,
        trigger: trigger || "print_button",
        rawText: String((rootHint || document.body)?.innerText || "").trim().slice(0, MAX_RAW_TEXT),
        items: [],
        parseFailed: true,
        parseError: String(error?.message || error),
      };
    }

    try {
      const response = await chrome.runtime.sendMessage({
        type: "ORDER_CAPTURED",
        order,
      });

      const orderTag = order.orderNo ? ` (#${order.orderNo})` : "";
      if (!response?.ok) {
        showToast(
          `Vira POS: kayıt başarısız${orderTag}. ${response?.error || ""}`.trim(),
          "error",
        );
        return { ok: false, error: response?.error || "Kaydedilemedi." };
      }

      if (order.parseFailed) {
        showToast(
          `Vira POS: ürün satırı okunamadı, ham veri kaydedildi${orderTag}.`,
          "warn",
        );
        return { ok: true, parseFailed: true, order };
      }

      const pbState = response.entry?.pbStatus;
      const pbSuffix =
        pbState === "error"
          ? " (PB hatası — eklentiyi kontrol edin)"
          : pbState === "pending"
            ? " (PB senkron bekliyor)"
            : "";
      showToast(`Vira POS'a gönderildi${orderTag}.${pbSuffix}`, "ok");
      return { ok: true, order, duplicate: Boolean(response.duplicate) };
    } catch (error) {
      console.error("[Vira POS köprüsü] Arka plana gönderilemedi:", error);
      showToast("Vira POS: eklenti arka planına ulaşılamadı.", "error");
      return { ok: false, error: String(error?.message || error) };
    }
  }

  // Capture phase + composedPath: the real <button> sits inside bl-button's shadow root.
  // Never call preventDefault(): Trendyol's own label printing must continue undisturbed.
  let lastClickAt = 0;
  let lastClickButton = null;
  document.addEventListener(
    "click",
    (event) => {
      const button = getComposedButton(event);
      if (!button) return;
      const now = Date.now();
      if (button === lastClickButton && now - lastClickAt < 500) return;
      lastClickAt = now;
      lastClickButton = button;
      const root = orderRoot(button);
      void captureAndSend(root, "print_button");
    },
    true,
  );

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    if (message?.type === "MANUAL_CAPTURE") {
      (async () => {
        const root = document.querySelector(".order-details") || document;
        const result = await captureAndSend(root, "manual");
        sendResponse(result);
      })();
      return true;
    }
    if (message?.type === "PING_PORTAL") {
      sendResponse({ ok: true, url: location.href });
    }
  });
})();
