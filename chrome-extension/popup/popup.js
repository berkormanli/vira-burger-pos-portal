(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  let latestState = null;
  let activeTabOrigin = "";

  function showFeedback(message, kind = "ok") {
    const box = $("feedback");
    if (!message) {
      box.hidden = true;
      box.textContent = "";
      return;
    }
    box.hidden = false;
    box.className = `feedback ${kind === "ok" ? "" : kind}`.trim();
    box.textContent = message;
  }

  function formatTime(timestamp) {
    if (!timestamp) return "—";
    try {
      return new Date(timestamp).toLocaleTimeString("tr-TR", {
        hour: "2-digit",
        minute: "2-digit",
      });
    } catch {
      return "—";
    }
  }

  function formatMoney(value) {
    const num = Number(value);
    if (!Number.isFinite(num)) return "";
    return `${num.toLocaleString("tr-TR", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;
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

  function createPill(text, kind) {
    const span = document.createElement("span");
    span.className = `pill ${kind}`;
    span.textContent = text;
    return span;
  }

  function pbStatusBadge(entry) {
    if (entry.pbStatus === "synced" && !entry.pbDirty) return ["PB: Kaydedildi", "ok"];
    if (entry.pbStatus === "error") return ["PB: Hata", "error"];
    return ["PB: Bekliyor", "warn"];
  }

  function posStatusBadge(entry) {
    switch (entry.posStatus) {
      case "imported":
        return ["POS: Aktarıldı", "ok"];
      case "unmatched":
        return ["POS: Eşleşmeyen", "warn"];
      case "duplicate":
        return ["POS: Zaten var", "neutral"];
      case "parse_failed":
        return ["POS: Okunamadı", "error"];
      case "invalid":
        return ["POS: Geçersiz", "error"];
      default:
        return ["POS: Bekliyor", "warn"];
    }
  }

  function renderStatus(state) {
    const pbPill = $("pb-pill");
    const pbMeta = $("pb-meta");
    const pbAuth = state.pbAuth || {};
    const stats = state.stats || {};

    if (!pbAuth.hasToken) {
      pbPill.className = "pill warn";
      pbPill.textContent = "Oturum Gerekli";
    } else if (stats.pbError > 0) {
      pbPill.className = "pill error";
      pbPill.textContent = `${stats.pbError} Hata`;
    } else if (stats.pbPending > 0) {
      pbPill.className = "pill warn";
      pbPill.textContent = `${stats.pbPending} Bekliyor`;
    } else {
      pbPill.className = "pill ok";
      pbPill.textContent = "Bağlı";
    }

    const sourceLabel =
      pbAuth.source === "extension"
        ? "Eklenti girişi"
        : pbAuth.source === "pos"
          ? "POS'tan senkron"
          : "Giriş yok";
    const hostText = pbAuth.pbUrl ? pbAuth.pbUrl.replace(/^https?:\/\//, "") : "Adres yok";
    pbMeta.textContent = `${sourceLabel} · ${hostText}`;
    pbMeta.title = `${sourceLabel}${pbAuth.userLabel ? ` (${pbAuth.userLabel})` : ""} · ${pbAuth.pbUrl || ""}`;

    const posPill = $("pos-pill");
    const posMeta = $("pos-meta");
    const tabs = Array.isArray(state.activePosTabs) ? state.activePosTabs : [];
    const readyCount = tabs.filter((t) => t.posReady).length;

    if (readyCount > 0) {
      posPill.className = "pill ok";
      posPill.textContent = `${readyCount} Sekme`;
    } else if (tabs.length > 0) {
      posPill.className = "pill warn";
      posPill.textContent = "Yükleniyor";
    } else {
      posPill.className = "pill neutral";
      posPill.textContent = "Kapalı";
    }
    posMeta.textContent =
      stats.posPending > 0 ? `${stats.posPending} sipariş sırada` : "Kuyruk boş";

    $("btn-pb-logout").hidden = !pbAuth.hasToken;
  }

  function renderOrders(state) {
    const orders = Array.isArray(state.orders) ? state.orders : [];
    const list = $("orders-list");
    const empty = $("orders-empty");
    $("orders-count").textContent = String(orders.length);

    list.replaceChildren();
    if (!orders.length) {
      empty.hidden = false;
      return;
    }
    empty.hidden = true;

    for (const entry of orders.slice(0, 30)) {
      const li = document.createElement("li");
      li.className = "order-row";

      const top = document.createElement("div");
      top.className = "order-top";

      const no = document.createElement("span");
      no.className = "order-no";
      no.textContent = entry.order?.orderNo ? `#${entry.order.orderNo}` : "Sipariş no yok";

      const itemCount = Array.isArray(entry.order?.items) ? entry.order.items.length : 0;
      const totalStr = formatMoney(entry.order?.total);
      const sub = document.createElement("span");
      sub.className = "order-sub";
      sub.textContent = [formatTime(entry.capturedAt), `${itemCount} ürün`, totalStr]
        .filter(Boolean)
        .join(" · ");

      top.append(no, sub);
      li.append(top);

      const badges = document.createElement("div");
      badges.className = "order-badges";
      const [pbText, pbKind] = pbStatusBadge(entry);
      const [posText, posKind] = posStatusBadge(entry);
      badges.append(createPill(pbText, pbKind), createPill(posText, posKind));

      const needsRetry =
        entry.pbStatus !== "synced" || entry.pbDirty || entry.posStatus === "pending";
      if (needsRetry) {
        const retryBtn = document.createElement("button");
        retryBtn.type = "button";
        retryBtn.className = "btn ghost tiny order-actions";
        retryBtn.textContent = "Tekrar Dene";
        retryBtn.addEventListener("click", async () => {
          retryBtn.disabled = true;
          const updated = await chrome.runtime.sendMessage({
            type: "RETRY_ONE",
            entryId: entry.id,
          });
          renderState(updated);
          showFeedback("Tekrar denendi.");
        });
        badges.append(retryBtn);
      }
      li.append(badges);

      if (Array.isArray(entry.unmatchedItems) && entry.unmatchedItems.length > 0) {
        const unmatchedNote = document.createElement("div");
        unmatchedNote.className = "order-note";
        unmatchedNote.textContent = `Eşleşmeyen: ${entry.unmatchedItems.join(", ")}`;
        li.append(unmatchedNote);
      }

      if (entry.pbError && entry.pbStatus !== "synced") {
        const errNote = document.createElement("div");
        errNote.className = "order-note error";
        errNote.textContent = entry.pbError;
        li.append(errNote);
      }

      list.append(li);
    }
  }

  function renderOrigins(state) {
    const origins = Array.isArray(state.settings?.customPosOrigins)
      ? state.settings.customPosOrigins
      : [];
    const list = $("origins-list");
    list.replaceChildren();

    for (const origin of origins) {
      const li = document.createElement("li");
      li.className = "origin-item";
      const label = document.createElement("span");
      label.className = "origin-text";
      label.textContent = origin;
      const removeBtn = document.createElement("button");
      removeBtn.type = "button";
      removeBtn.className = "btn ghost tiny";
      removeBtn.textContent = "Kaldır";
      removeBtn.addEventListener("click", async () => {
        const response = await chrome.runtime.sendMessage({
          type: "REMOVE_POS_ORIGIN",
          origin,
        });
        if (response?.state) renderState(response.state);
        showFeedback(`${origin} kaldırıldı.`);
      });
      li.append(label, removeBtn);
      list.append(li);
    }
  }

  function renderSettings(state) {
    const settings = state.settings || {};
    if (document.activeElement !== $("pb-url-input")) {
      $("pb-url-input").value = settings.pbUrl || "";
    }
    if (document.activeElement !== $("pb-collection-input")) {
      $("pb-collection-input").value = settings.authCollection || "_superusers";
    }
    if (document.activeElement !== $("platform-input")) {
      $("platform-input").value = settings.platformName || "Trendyol";
    }
    renderOrigins(state);
  }

  function renderState(state) {
    if (!state) return;
    latestState = state;
    renderStatus(state);
    renderOrders(state);
    renderSettings(state);
  }

  function requestAndRegisterOrigin(rawUrl) {
    const origin = normalizeOrigin(rawUrl);
    if (!origin) {
      showFeedback("Geçerli bir URL girin (ör. https://pos.viraburger.com).", "error");
      return;
    }

    // Call chrome.permissions.request() synchronously inside the click handler
    // with NO await before it so Chrome preserves the user gesture.
    const permPromise = chrome.permissions.request({ origins: [`${origin}/*`] });
    (async () => {
      try {
        const granted = await permPromise;
        if (!granted) {
          showFeedback(`${origin} izni reddedildi.`, "warn");
          return;
        }
        const response = await chrome.runtime.sendMessage({
          type: "REGISTER_POS_ORIGIN",
          origin,
        });
        if (!response?.ok) {
          showFeedback(response?.error || "POS adresi eklenemedi.", "error");
          return;
        }
        $("pos-origin-input").value = "";
        renderState(response.state);
        showFeedback(`${origin} POS adresi olarak eklendi.`);
      } catch (error) {
        showFeedback(`İzin hatası: ${error?.message || error}`, "error");
      }
    })();
  }

  async function init() {
    $("btn-sync").addEventListener("click", async () => {
      const btn = $("btn-sync");
      btn.disabled = true;
      try {
        const state = await chrome.runtime.sendMessage({ type: "RETRY_ALL" });
        renderState(state);
        showFeedback("Senkronizasyon tamamlandı.");
      } catch (error) {
        showFeedback(`Senkron hatası: ${error?.message || error}`, "error");
      } finally {
        btn.disabled = false;
      }
    });

    $("btn-capture").addEventListener("click", async () => {
      const btn = $("btn-capture");
      btn.disabled = true;
      try {
        const response = await chrome.runtime.sendMessage({ type: "TRIGGER_MANUAL_CAPTURE" });
        if (response?.state) renderState(response.state);
        if (!response?.ok) {
          showFeedback(response?.error || "Sipariş yakalanamadı.", "error");
        } else if (response.parseFailed) {
          showFeedback("Ürün satırı okunamadı; ham veri PocketBase'e gönderildi.", "warn");
        } else if (response.duplicate) {
          showFeedback("Bu sipariş zaten yakalanmış (tekrar eklenmedi).", "warn");
        } else {
          showFeedback("Açık sipariş yakalandı ve sıraya eklendi.");
        }
      } catch (error) {
        showFeedback(`Yakalama hatası: ${error?.message || error}`, "error");
      } finally {
        btn.disabled = false;
      }
    });

    $("btn-export").addEventListener("click", () => {
      const orders = latestState?.orders || [];
      const blob = new Blob([JSON.stringify(orders, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `vira-online-orders-${new Date().toISOString().slice(0, 10)}.json`;
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    });

    $("btn-clear").addEventListener("click", async () => {
      const state = await chrome.runtime.sendMessage({ type: "CLEAR_COMPLETED" });
      renderState(state);
      showFeedback("Tamamlanan kayıtlar temizlendi.");
    });

    // NO await before chrome.permissions.request()!
    $("btn-add-origin").addEventListener("click", () => {
      requestAndRegisterOrigin($("pos-origin-input").value);
    });

    $("btn-use-current-tab").addEventListener("click", () => {
      requestAndRegisterOrigin(activeTabOrigin);
    });

    $("btn-save-settings").addEventListener("click", async () => {
      const state = await chrome.runtime.sendMessage({
        type: "SAVE_SETTINGS",
        pbUrl: $("pb-url-input").value,
        authCollection: $("pb-collection-input").value,
        platformName: $("platform-input").value,
      });
      renderState(state);
      showFeedback("Ayarlar kaydedildi.");
    });

    $("btn-pb-login").addEventListener("click", async () => {
      const btn = $("btn-pb-login");
      btn.disabled = true;
      try {
        const response = await chrome.runtime.sendMessage({
          type: "PB_LOGIN",
          pbUrl: $("pb-url-input").value,
          authCollection: $("pb-collection-input").value,
          identity: $("pb-email-input").value,
          password: $("pb-password-input").value,
        });
        if (!response?.ok) {
          showFeedback(response?.error || "Giriş yapılamadı.", "error");
          return;
        }
        $("pb-password-input").value = "";
        renderState(response.state);
        showFeedback("PocketBase girişi başarılı; bekleyenler gönderildi.");
      } finally {
        btn.disabled = false;
      }
    });

    $("btn-pb-logout").addEventListener("click", async () => {
      const state = await chrome.runtime.sendMessage({ type: "PB_LOGOUT" });
      renderState(state);
      showFeedback("PocketBase oturumu temizlendi.", "warn");
    });

    try {
      const [activeTab] = await chrome.tabs.query({ active: true, currentWindow: true });
      activeTabOrigin = normalizeOrigin(activeTab?.url);
      if (activeTabOrigin) {
        $("btn-use-current-tab").textContent = `Bu Sekmeyi POS Yap (${activeTabOrigin})`;
      } else {
        $("btn-use-current-tab").disabled = true;
      }
    } catch {
      $("btn-use-current-tab").disabled = true;
    }

    try {
      const state = await chrome.runtime.sendMessage({ type: "GET_STATE" });
      renderState(state);
    } catch (error) {
      showFeedback(`Durum alınamadı: ${error?.message || error}`, "error");
    }
  }

  document.addEventListener("DOMContentLoaded", () => {
    void init();
  });
})();
