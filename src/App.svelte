<script>
  import { onMount, untrack } from "svelte";
  import Rail from "./lib/components/Rail.svelte";
  import TopBar from "./lib/components/TopBar.svelte";
  import MenuGrid from "./lib/components/MenuGrid.svelte";
  import OrderPanel from "./lib/components/OrderPanel.svelte";
  import TableBoard from "./lib/components/TableBoard.svelte";
  import KitchenBoard from "./lib/components/KitchenBoard.svelte";
  import OrdersWorkspace from "./lib/components/OrdersWorkspace.svelte";
  import MenuManager from "./lib/components/MenuManager.svelte";
  import SettingsPanel from "./lib/components/SettingsPanel.svelte";
  import PrinterCenter from "./lib/components/PrinterCenter.svelte";
  import InventoryWorkspace from "./lib/components/InventoryWorkspace.svelte";
  import Login from "./lib/components/Login.svelte";
  import PaymentDialog from "./lib/components/PaymentDialog.svelte";
  import ReceiptPreview from "./lib/components/ReceiptPreview.svelte";
  import ToastHost from "./lib/components/ToastHost.svelte";

  import { pos, loadTickets, pushToast, importExternalOrder } from "./lib/pos.svelte.js";
  import { menu, loadMenu, useFallbackMenu, subscribeToMenu } from "./lib/menu.svelte.js";
  import { session, restoreSession } from "./lib/session.svelte.js";
  import { settings } from "./lib/settings.svelte.js";
  import { formatCurrency } from "./lib/format.js";
  import { loadInventory } from "./lib/inventory.svelte.js";
  import { startSettingsSync, stopSettingsSync } from "./lib/settings-sync.svelte.js";
  import { startTicketsSync, stopTicketsSync } from "./lib/tickets-sync.svelte.js";

  let showSettings = $state(false);
  /** Set once the first menu load has picked the terminal's restaurant. */
  let menuLoaded = $state(false);

  // Shared settings and tickets follow the signed-in session and the chosen restaurant.
  $effect(() => {
    const restaurantId = settings.restaurantId;
    if (!session.authenticated || !menuLoaded) {
      untrack(() => {
        stopSettingsSync();
        stopTicketsSync();
      });
      return;
    }
    untrack(() => {
      startSettingsSync(restaurantId);
      startTicketsSync(restaurantId);
    });
  });

  // Notify the Chrome extension (without secrets) to re-read POS context from localStorage.
  $effect(() => {
    const _auth = session.authenticated;
    const _pbUrl = settings.pocketbaseUrl;
    const _restaurantId = settings.restaurantId;
    void _auth;
    void _pbUrl;
    void _restaurantId;
    if (typeof window !== "undefined") {
      window.postMessage({ type: "vira-pos:context-changed" }, window.location.origin);
    }
  });

  // Kitchen tracking turned off while the kitchen screen was open.
  $effect(() => {
    if (pos.screen === "kitchen" && !settings.kitchenFlow) pos.screen = "pos";
  });

  async function reloadMenu() {
    const ok = await loadMenu();
    if (!ok) {
      useFallbackMenu("offline");
      return;
    }
    if (!menu.categories.length) {
      useFallbackMenu("empty");
      return;
    }
    // Recipes are needed at payment time to record the material cost.
    await loadInventory();
  }

  /**
   * Orders from the delivery platform's vendor portal arrive through the
   * userscript in scripts/online-order-bridge.user.js, which posts them to
   * this window once the POS has said it is ready.
   */
  let bridgeReady = false;
  /** Queue entries already handled: the bridge may resend one before our ack reaches it. */
  const handledEntries = new Map();

  function announceReady() {
    window.postMessage({ type: "vira-pos:ready" }, window.location.origin);
  }

  function handleBridgeMessage(event) {
    if (event.source !== window || event.origin !== window.location.origin) return;
    const data = event.data;
    // The userscript may load after the POS announced itself.
    if (data?.type === "vira-pos:bridge-hello") {
      if (bridgeReady) announceReady();
      return;
    }
    if (data?.type !== "vira-pos:external-order" || !Array.isArray(data.orders)) return;
    if (!bridgeReady) return;

    const ack = [];
    const results = [];
    for (const entry of data.orders) {
      ack.push(entry?.id);
      if (entry?.id && handledEntries.has(entry.id)) {
        results.push(handledEntries.get(entry.id));
        continue;
      }
      const result = importExternalOrder(entry?.order, { fallbackId: String(entry?.id || "") });
      const ackResult = {
        id: entry?.id,
        status: result.status,
        ticketId: result.ticket?.id || "",
        unmatched: Array.isArray(result.unmatched) ? result.unmatched : [],
        mismatch: result.mismatch || null,
      };
      if (entry?.id) handledEntries.set(entry.id, ackResult);
      results.push(ackResult);
      const no = entry?.order?.orderNo ? ` #${entry.order.orderNo}` : "";
      const label = `${entry?.order?.platform || "Online"} siparişi${no}`;
      if (result.status === "imported") {
        pushToast(`${label} adisyonlara eklendi.`, "success");
        if (result.unmatched.length) {
          pushToast(`Menüde bulunamayan ürünler (stok düşülmedi): ${result.unmatched.join(", ")}`, "warning");
        }
        if (result.mismatch) {
          const { linesTotal, discount, total } = result.mismatch;
          pushToast(
            `${label} tutarı tutmuyor (ürünler ${formatCurrency(linesTotal)} − indirim ${formatCurrency(discount)} ≠ toplam ${formatCurrency(total)}). Adisyonu kontrol edin.`,
            "warning",
          );
        }
      } else if (result.status === "duplicate") {
        pushToast(`${label} zaten adisyonlarda, tekrar eklenmedi.`, "info");
      } else if (result.status === "invalid") {
        pushToast("Online siparişte ürün okunamadı, adisyon açılmadı.", "error");
      }
    }
    window.postMessage(
      { type: "vira-pos:external-order-ack", ids: ack, results },
      window.location.origin,
    );
  }

  onMount(() => {
    restoreSession();
    loadTickets();
    window.addEventListener("message", handleBridgeMessage);

    let unsubscribe = null;

    reloadMenu().then(() => {
      menuLoaded = true;
      // Menu items (and recipes) are loaded: platform lines can be matched now.
      bridgeReady = true;
      announceReady();
      if (menu.offline) return;
      subscribeToMenu(() => {
        pushToast("Menü güncellendi.", "info");
      }).then((fn) => {
        unsubscribe = fn;
      });
    });

    return () => {
      unsubscribe?.();
      window.removeEventListener("message", handleBridgeMessage);
    };
  });

</script>

{#if !session.authenticated}
  <Login />
{:else}
  <div class="shell">
    <Rail />

    <div class="shell-main">
      <TopBar
        onOpenSettings={() => (showSettings = true)}
        onReloadMenu={reloadMenu}
      />

      <main class="shell-canvas">
        {#if pos.screen === "pos"}
          <MenuGrid onReloadMenu={reloadMenu} />
        {:else if pos.screen === "tables"}
          <TableBoard />
        {:else if pos.screen === "kitchen"}
          <KitchenBoard />
        {:else if pos.screen === "orders"}
          <OrdersWorkspace />
        {:else if pos.screen === "menu"}
          <MenuManager onReloadMenu={reloadMenu} />
        {:else if pos.screen === "inventory"}
          <InventoryWorkspace onReloadMenu={reloadMenu} />
        {:else if pos.screen === "printers"}
          <PrinterCenter />
        {/if}
      </main>
    </div>

    {#if pos.screen === "pos" || pos.screen === "tables"}
      <OrderPanel />
    {/if}
  </div>
{/if}

<SettingsPanel
  open={showSettings}
  onClose={() => (showSettings = false)}
  onReloadMenu={reloadMenu}
/>

<PaymentDialog />
<ReceiptPreview />

<ToastHost />

<style>
  .shell {
    display: flex;
    align-items: stretch;
    min-height: 100vh;
    background: var(--canvas);
  }

  .shell-main {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    height: 100vh;
  }

  .shell-canvas {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: var(--space-6);
  }

  @media (max-width: 1279px) {
    .shell-canvas { padding: var(--space-4); }
  }

  @media (max-width: 767px) {
    .shell-canvas {
      padding: var(--space-4);
      padding-bottom: 160px;
    }
  }
</style>
