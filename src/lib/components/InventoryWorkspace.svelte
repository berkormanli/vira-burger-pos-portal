<script>
  import { onMount } from "svelte";
  import { CircleAlert, RefreshCw } from "lucide-svelte";
  import ExpenseReport from "./ExpenseReport.svelte";
  import MaterialList from "./MaterialList.svelte";
  import RecipeEditor from "./RecipeEditor.svelte";
  import { inventory, loadInventory } from "../inventory.svelte.js";
  import { menu } from "../menu.svelte.js";

  let { onReloadMenu } = $props();

  let tab = $state("report");

  const tabs = [
    { id: "report", label: "Gider raporu" },
    { id: "recipes", label: "Reçeteler" },
    { id: "materials", label: "Malzemeler" },
  ];

  onMount(() => {
    if (inventory.status !== "ready") loadInventory();
  });

  async function retry() {
    if (menu.offline) await onReloadMenu?.();
    await loadInventory();
  }
</script>

<section class="workspace">
  <div class="tabs" role="tablist" aria-label="Envanter görünümü">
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

  {#if inventory.status === "missing" || inventory.status === "error"}
    <div class="card notice">
      <CircleAlert size={18} />
      <p>{inventory.error}</p>
      <button class="pill soft sm" onclick={retry}>
        <RefreshCw size={14} />
        Yeniden dene
      </button>
    </div>
  {/if}

  <div class="workspace-body">
    {#if tab === "report"}
      <ExpenseReport onEditRecipes={() => (tab = "recipes")} />
    {:else if tab === "recipes"}
      <RecipeEditor onEditMaterials={() => (tab = "materials")} />
    {:else}
      <MaterialList />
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

  .notice {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    color: var(--danger-strong);
    background: var(--danger-soft);
    border-color: transparent;
  }

  .notice p {
    flex: 1 1 auto;
    margin: 0;
    font-size: var(--text-sm);
  }
</style>
