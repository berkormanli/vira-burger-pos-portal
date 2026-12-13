<script>
  import { onMount } from "svelte";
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

  import { pos, loadTickets, pushToast } from "./lib/pos.svelte.js";
  import { menu, loadMenu, useFallbackMenu, subscribeToMenu } from "./lib/menu.svelte.js";
  import { session, restoreSession } from "./lib/session.svelte.js";
  import { settings } from "./lib/settings.svelte.js";
  import { loadInventory } from "./lib/inventory.svelte.js";

  let showSettings = $state(false);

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

  onMount(() => {
    restoreSession();
    loadTickets();

    let unsubscribe = null;

    reloadMenu().then(() => {
      if (menu.offline) return;
      subscribeToMenu(() => {
        pushToast("Menü güncellendi.", "info");
      }).then((fn) => {
        unsubscribe = fn;
      });
    });

    return () => {
      unsubscribe?.();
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
