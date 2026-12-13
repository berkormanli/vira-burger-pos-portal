<script>
  import { Plus, Trash2, Save, BookOpen, Package } from "lucide-svelte";
  import {
    inventory,
    unitOf,
    materialById,
    materialCost,
    recipeFor,
    recipeCost,
    saveRecipe,
  } from "../inventory.svelte.js";
  import { menu, itemsOfCategory } from "../menu.svelte.js";
  import { pushToast } from "../pos.svelte.js";
  import { formatCurrency } from "../format.js";

  let { onEditMaterials } = $props();

  let selectedId = $state("");
  let draft = $state([]);
  let saved = $state("[]");
  let busy = $state(false);

  let ready = $derived(inventory.status === "ready");
  let selected = $derived(menu.items.find((item) => item.id === selectedId) || null);
  let dirty = $derived(JSON.stringify(cleanDraft(draft)) !== saved);
  let draftCost = $derived(
    draft.reduce((sum, row) => sum + materialCost(materialById(row.material), row.quantity || 0), 0),
  );
  let price = $derived(Number(selected?.price) || 0);

  function cleanDraft(rows) {
    return rows
      .filter((row) => row.material && Number(row.quantity) > 0)
      .map((row) => ({ material: row.material, quantity: Number(row.quantity) }));
  }

  function select(item) {
    if (item.id === selectedId) return;
    if (dirty && !confirm("Kaydedilmemiş reçete değişiklikleri kaybolacak. Devam edilsin mi?")) {
      return;
    }
    selectedId = item.id;
    const components = recipeFor(item.id)?.components || [];
    saved = JSON.stringify(components);
    draft = components.length
      ? components.map((component) => ({ ...component }))
      : [{ material: "", quantity: "" }];
  }

  function addRow() {
    draft = [...draft, { material: "", quantity: "" }];
  }

  function removeRow(index) {
    draft = draft.filter((_, position) => position !== index);
  }

  async function handleSave() {
    if (!selected) return;
    busy = true;
    try {
      const recipe = await saveRecipe(selected.id, cleanDraft(draft));
      saved = JSON.stringify(recipe?.components || []);
      if (!draft.length) draft = [{ material: "", quantity: "" }];
      pushToast(`${selected.name} reçetesi kaydedildi.`, "success");
    } catch (err) {
      pushToast(err?.message || "Reçete kaydedilemedi.", "error");
    } finally {
      busy = false;
    }
  }

  function ratio(cost, total) {
    if (!total) return "";
    return `%${Math.round((cost / total) * 100)}`;
  }
</script>

<div class="recipes">
  <section class="card item-panel">
    <h2 class="panel-title">Ürünler</h2>
    {#if menu.offline}
      <p class="help">Menü PocketBase'den yüklenmeden reçete düzenlenemez.</p>
    {:else}
      {#each menu.categories as category (category.id)}
        {@const items = itemsOfCategory(category.id)}
        {#if items.length}
          <div class="category">
            <h3 class="label">{category.name}</h3>
            <ul>
              {#each items as item (item.id)}
                {@const cost = recipeCost(item.id)}
                <li>
                  <button
                    class="item"
                    class:selected={item.id === selectedId}
                    onclick={() => select(item)}
                    disabled={!ready}
                  >
                    <span class="item-name">{item.name}</span>
                    {#if cost === null}
                      <span class="badge outline">Reçete yok</span>
                    {:else}
                      <span class="item-cost nowrap">
                        {formatCurrency(cost)}
                        <span class="muted">{ratio(cost, Number(item.price))}</span>
                      </span>
                    {/if}
                  </button>
                </li>
              {/each}
            </ul>
          </div>
        {/if}
      {/each}
    {/if}
  </section>

  <section class="card editor">
    {#if !selected}
      <div class="empty">
        <span class="mark"><BookOpen size={22} /></span>
        <strong>Bir ürün seçin</strong>
        <p>
          Soldan ürünü seçip hangi malzemeden ne kadar kullanıldığını girin; satışlar bu
          reçeteyle malzeme giderine çevrilir.
        </p>
      </div>
    {:else}
      <header class="editor-head">
        <h2 class="panel-title">{selected.name}</h2>
        <span class="muted nowrap">Satış fiyatı {formatCurrency(price)}</span>
      </header>
      {#if selected.ingredients?.length}
        <p class="help">Menüde yazan: {selected.ingredients.join(", ")}</p>
      {/if}

      {#if !inventory.materials.length}
        <div class="empty">
          <span class="mark"><Package size={22} /></span>
          <strong>Önce malzeme ekleyin</strong>
          <p>Reçetede kullanılacak malzemeleri ve fiyatlarını Malzemeler sekmesinde tanımlayın.</p>
          <button class="pill soft sm" onclick={onEditMaterials}>Malzemelere git</button>
        </div>
      {:else}
        <div class="components">
          {#each draft as row, index (index)}
            {@const material = materialById(row.material)}
            <div class="component">
              <select class="select" bind:value={row.material} aria-label="Malzeme">
                <option value="">Malzeme seçin</option>
                {#each inventory.materials as option (option.id)}
                  <option value={option.id}>{option.name}</option>
                {/each}
              </select>
              <label class="qty">
                <input
                  class="input"
                  type="number"
                  min="0"
                  step="any"
                  placeholder="0"
                  bind:value={row.quantity}
                  aria-label="Miktar"
                />
                <span class="suffix">{material ? unitOf(material.unit).label : ""}</span>
              </label>
              <span class="num nowrap">
                {material ? formatCurrency(materialCost(material, row.quantity || 0)) : "—"}
              </span>
              <button
                class="btn icon ghost"
                onclick={() => removeRow(index)}
                aria-label="Satırı kaldır"
              >
                <Trash2 size={14} />
              </button>
            </div>
          {/each}
        </div>

        <div class="editor-tools">
          <button class="btn sm outline" onclick={addRow}>
            <Plus size={14} />
            Malzeme ekle
          </button>
          <button class="btn sm ghost" onclick={onEditMaterials}>Malzeme listesini düzenle</button>
        </div>

        <dl class="totals">
          <div>
            <dt>Malzeme gideri</dt>
            <dd>{formatCurrency(draftCost)}</dd>
          </div>
          <div>
            <dt>Brüt kâr</dt>
            <dd>{formatCurrency(price - draftCost)}</dd>
          </div>
          <div>
            <dt>Gider oranı</dt>
            <dd>{ratio(draftCost, price) || "—"}</dd>
          </div>
        </dl>

        <div class="editor-actions">
          <button class="pill primary" onclick={handleSave} disabled={busy || !dirty}>
            <Save size={16} />
            Reçeteyi kaydet
          </button>
        </div>
      {/if}
    {/if}
  </section>
</div>

<style>
  .recipes {
    display: grid;
    grid-template-columns: minmax(260px, 340px) minmax(0, 1fr);
    gap: var(--space-4);
    align-items: start;
  }

  .panel-title {
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
  }

  .item-panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .category ul {
    list-style: none;
    margin: var(--space-1) 0 0;
    padding: 0;
  }

  .item {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
    border: 0;
    border-radius: var(--radius-lg);
    background: transparent;
    color: var(--fg);
    font: inherit;
    font-size: var(--text-sm);
    text-align: left;
    cursor: pointer;
  }

  .item:hover { background: var(--muted); }
  .item.selected { background: var(--accent-soft); color: var(--accent-strong); }
  .item:disabled { cursor: default; opacity: .6; }

  .item-name { min-width: 0; }

  .item-cost {
    font-variant-numeric: tabular-nums;
    font-weight: var(--weight-medium);
  }

  .editor {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .editor-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
  }

  .components {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .component {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(110px, 1fr) 100px auto;
    align-items: center;
    gap: var(--space-2);
  }

  .qty {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .qty .input { min-width: 0; }

  .suffix {
    flex: none;
    min-width: 32px;
    font-size: var(--text-xs);
    color: var(--fg-muted);
  }

  .editor-tools {
    display: flex;
    gap: var(--space-2);
    flex-wrap: wrap;
  }

  .totals {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-3);
    margin: var(--space-2) 0 0;
    padding-top: var(--space-3);
    border-top: 1px solid var(--border);
  }

  .totals dt {
    font-size: var(--text-xs);
    color: var(--fg-muted);
  }

  .totals dd {
    margin: 2px 0 0;
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
    font-variant-numeric: tabular-nums;
  }

  .editor-actions {
    display: flex;
    justify-content: flex-end;
  }

  @media (max-width: 1023px) {
    .recipes { grid-template-columns: minmax(0, 1fr); }
  }

  @media (max-width: 767px) {
    .component { grid-template-columns: minmax(0, 1fr) 110px; }
  }
</style>
