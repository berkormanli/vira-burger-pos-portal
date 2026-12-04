<script>
  import DaySummary from "./DaySummary.svelte";
  import OrderList from "./OrderList.svelte";

  let tab = $state("today");

  const tabs = [
    { id: "today", label: "Bugün" },
    { id: "all", label: "Tüm Adisyonlar" },
  ];
</script>

<section class="workspace">
  <div class="tabs" role="tablist" aria-label="Adisyon görünümü">
    {#each tabs as entry (entry.id)}
      <button
        role="tab"
        aria-selected={tab === entry.id}
        class:active={tab === entry.id}
        onclick={() => (tab = entry.id)}
      >
        {entry.label}
      </button>
    {/each}
  </div>

  <div class="workspace-body">
    {#if tab === "today"}
      <DaySummary />
    {:else}
      <OrderList />
    {/if}
  </div>
</section>

<style>
  .workspace {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .workspace-body {
    display: flex;
    flex-direction: column;
    min-width: 0;
  }
</style>
