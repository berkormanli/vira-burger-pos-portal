<script>
  import {
    ChefHat,
    LayoutGrid,
    Flame,
    ListOrdered,
    UtensilsCrossed,
    Printer,
    Package,
  } from "lucide-svelte";
  import { pos, openTickets } from "../pos.svelte.js";
  import { settings } from "../settings.svelte.js";

  const allDestinations = [
    { id: "pos", label: "Sipariş", icon: ChefHat },
    { id: "tables", label: "Masalar", icon: LayoutGrid },
    { id: "kitchen", label: "Mutfak", icon: Flame },
    { id: "orders", label: "Adisyonlar", icon: ListOrdered },
    { id: "menu", label: "Menü", icon: UtensilsCrossed },
    { id: "inventory", label: "Envanter", icon: Package },
    { id: "printers", label: "Yazıcı", icon: Printer },
  ];

  // The kitchen screen only matters when kitchen tracking is on.
  let destinations = $derived(
    allDestinations.filter((entry) => entry.id !== "kitchen" || settings.kitchenFlow),
  );

  let kitchenCount = $derived(openTickets().length);
</script>

<nav class="rail" aria-label="Ana gezinme">
  <div class="rail-brand" aria-hidden="true">V</div>

  <div class="rail-items">
    {#each destinations as destination (destination.id)}
      {@const Icon = destination.icon}
      <button
        class="rail-item"
        class:active={pos.screen === destination.id}
        aria-current={pos.screen === destination.id ? "page" : undefined}
        title={destination.label}
        onclick={() => (pos.screen = destination.id)}
      >
        <span class="rail-icon">
          <Icon size={20} />
          {#if destination.id === "kitchen" && kitchenCount > 0}
            <span class="rail-badge">{kitchenCount}</span>
          {/if}
        </span>
        <span class="rail-text">{destination.label}</span>
      </button>
    {/each}
  </div>
</nav>

<style>
  .rail {
    width: 76px;
    flex: none;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-4) 0;
    background: var(--surface);
    border-right: 1px solid var(--border);
  }

  .rail-brand {
    display: grid;
    place-items: center;
    width: 40px;
    height: 40px;
    border-radius: var(--radius-lg);
    background: var(--accent);
    color: var(--fg-on-accent);
    font-family: var(--font-display);
    font-weight: var(--weight-extrabold);
    font-size: var(--text-xl);
    letter-spacing: -0.03em;
  }

  .rail-items {
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: var(--space-2);
    width: 100%;
  }

  .rail-item {
    width: 60px;
    display: grid;
    justify-items: center;
    gap: 3px;
    padding: var(--space-2) 0;
    border: 0;
    border-radius: var(--radius-lg);
    background: transparent;
    color: var(--fg-muted);
    font: inherit;
    cursor: pointer;
    transition: background var(--motion-fast) var(--ease-out),
      color var(--motion-fast) var(--ease-out);
  }

  .rail-item:hover { background: var(--muted); color: var(--fg); }

  .rail-item.active {
    background: var(--accent);
    color: var(--fg-on-accent);
    box-shadow: var(--shadow-card);
  }

  .rail-icon { position: relative; display: grid; place-items: center; }
  .rail-item.active :global(svg) { color: var(--fg-on-accent); }

  .rail-badge {
    position: absolute;
    top: -6px;
    right: -10px;
    min-width: 18px;
    height: 18px;
    padding: 0 5px;
    display: grid;
    place-items: center;
    border-radius: var(--radius-pill);
    background: var(--ink);
    color: var(--fg-on-ink);
    font-size: 11px;
    font-weight: var(--weight-bold);
    font-variant-numeric: tabular-nums;
  }

  .rail-text {
    font-size: 11px;
    font-weight: var(--weight-medium);
    line-height: 1.1;
    text-align: center;
  }

  .rail-item.active .rail-text { font-weight: var(--weight-bold); }

  @media (max-width: 767px) {
    .rail {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      width: 100%;
      flex-direction: row;
      justify-content: space-around;
      align-items: center;
      gap: 0;
      padding: var(--space-2) var(--space-1);
      border-right: 0;
      border-top: 1px solid var(--border);
      box-shadow: 0 -4px 16px -8px rgba(26, 21, 19, .18);
      z-index: 60;
    }

    .rail-brand { display: none; }
    .rail-items { flex-direction: row; justify-content: space-around; }
    .rail-item { width: auto; flex: 1 1 0; padding: var(--space-2) 0; }
  }
</style>
