<script>
  import { Plus, Trash2, Save, BookOpen, Package, Check } from "lucide-svelte";
  import {
    inventory,
    UNITS,
    unitOf,
    materialById,
    materialCost,
    recipeFor,
    recipeCost,
    materialRecipes,
    recipeDependsOn,
    recipesUsingRecipe,
    subRecipeCost,
    formatQuantity,
    saveRecipe,
  } from "../inventory.svelte.js";
  import { menu, itemsOfCategory } from "../menu.svelte.js";
  import { pushToast } from "../pos.svelte.js";
  import { formatCurrency } from "../format.js";
  import SearchSelect from "./SearchSelect.svelte";

  let { onEditMaterials } = $props();

  let selectedId = $state("");
  let editorEl = $state();
  let rowSeq = 0;
  let draft = $state([]);
  let batch = $state(emptyBatch());
  let saved = $state(snapshot([], emptyBatch()));
  let busy = $state(false);

  function nextRowKey() {
    rowSeq += 1;
    return `row-${rowSeq}`;
  }

  let ready = $derived(inventory.status === "ready");
  let selected = $derived(menu.items.find((item) => item.id === selectedId) || null);
  let dirty = $derived(snapshot(draft, batch) !== saved);
  let draftCost = $derived(draft.reduce((sum, row) => sum + rowCost(row), 0));
  let yieldQuantity = $derived(batch.enabled ? Number(batch.yieldQuantity) || 0 : 0);
  let portionQuantity = $derived(
    yieldQuantity ? Number(batch.portion) || yieldQuantity : 0,
  );
  let portionCost = $derived(yieldQuantity ? (draftCost * portionQuantity) / yieldQuantity : draftCost);
  let yieldUnit = $derived(unitOf(batch.yieldUnit));
  let price = $derived(Number(selected?.price) || 0);
  let usedBy = $derived(
    selectedId
      ? recipesUsingRecipe(selectedId)
          .filter((recipe) => recipe.menu_item !== selectedId)
          .map((recipe) => itemName(recipe.menu_item))
      : [],
  );
  let recipeOptions = $derived(
    materialRecipes().filter(
      (recipe) => selectedId && !recipeDependsOn(recipe.menu_item, selectedId),
    ),
  );
  /** Options of the ingredient picker: raw materials, then recipes usable as one. */
  let sourceGroups = $derived([
    {
      label: "Malzemeler",
      options: inventory.materials.map((option) => ({ value: `m:${option.id}`, label: option.name })),
    },
    {
      label: "Reçeteler",
      options: recipeOptions.map((option) => ({
        value: `r:${option.menu_item}`,
        label: itemName(option.menu_item),
      })),
    },
  ]);
  let hasSources = $derived(inventory.materials.length > 0 || recipeOptions.length > 0);

  function emptyBatch() {
    return { enabled: false, yieldQuantity: "", yieldUnit: "gr", portion: "", asMaterial: false };
  }

  function itemName(id) {
    return menu.items.find((item) => item.id === id)?.name || "Silinmiş ürün";
  }

  /** A draft row points at a material ("m:<id>") or a recipe ("r:<menu item id>"). */
  function sourceOf(component) {
    return component.recipe ? `r:${component.recipe}` : `m:${component.material}`;
  }

  function parseSource(source) {
    const [kind, id] = String(source || "").split(/:(.*)/s);
    if (!id) return null;
    return kind === "r" ? { recipe: id } : { material: id };
  }

  function rowCost(row) {
    const source = parseSource(row.source);
    if (!source) return 0;
    if (source.recipe) return subRecipeCost(source.recipe, row.quantity || 0);
    return materialCost(materialById(source.material), row.quantity || 0);
  }

  function rowUnit(row) {
    const source = parseSource(row.source);
    if (!source) return "";
    if (source.recipe) {
      const recipe = recipeFor(source.recipe);
      return recipe ? unitOf(recipe.yield_unit).label : "";
    }
    const material = materialById(source.material);
    return material ? unitOf(material.unit).label : "";
  }

  function cleanDraft(rows) {
    return rows
      .map((row) => ({ ...parseSource(row.source), quantity: Number(row.quantity) }))
      .filter((row) => (row.material || row.recipe) && row.quantity > 0);
  }

  function cleanBatch(value) {
    const yieldQty = value.enabled ? Number(value.yieldQuantity) || 0 : 0;
    return {
      yield_quantity: yieldQty > 0 ? yieldQty : 0,
      yield_unit: yieldQty > 0 ? unitOf(value.yieldUnit).value : "",
      portion: yieldQty > 0 ? Number(value.portion) || 0 : 0,
      as_material: yieldQty > 0 && value.asMaterial,
    };
  }

  function snapshot(rows, value) {
    return JSON.stringify({ components: cleanDraft(rows), batch: cleanBatch(value) });
  }

  function load(item) {
    const recipe = recipeFor(item.id);
    const components = recipe?.components || [];
    draft = components.length
      ? components.map((component) => ({
          key: nextRowKey(),
          source: sourceOf(component),
          quantity: component.quantity,
        }))
      : [{ key: nextRowKey(), source: "", quantity: "" }];
    batch = recipe?.yield_quantity
      ? {
          enabled: true,
          yieldQuantity: recipe.yield_quantity,
          yieldUnit: recipe.yield_unit,
          portion: recipe.portion || "",
          asMaterial: recipe.as_material,
        }
      : emptyBatch();
    saved = snapshot(draft, batch);
  }

  function scrollToEditor() {
    if (typeof window === "undefined") return;
    requestAnimationFrame(() => {
      if (window.matchMedia("(max-width: 1023px)").matches) {
        editorEl?.scrollIntoView({ behavior: "smooth", block: "start" });
        return;
      }
      const scroller = editorEl?.closest(".shell-canvas");
      if (scroller) {
        scroller.scrollTo({ top: 0, behavior: "smooth" });
      } else {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    });
  }

  function select(item) {
    if (item.id === selectedId) {
      scrollToEditor();
      return;
    }
    if (dirty && !confirm("Kaydedilmemiş reçete değişiklikleri kaybolacak. Devam edilsin mi?")) {
      return;
    }
    selectedId = item.id;
    load(item);
    scrollToEditor();
  }

  function addRow() {
    draft = [{ key: nextRowKey(), source: "", quantity: "" }, ...draft];
  }

  function removeRow(key) {
    draft = draft.filter((row) => row.key !== key);
  }

  function toggleAsMaterial(event) {
    batch.asMaterial = event.currentTarget.checked;
    if (batch.asMaterial) batch.enabled = true;
  }

  async function handleSave() {
    if (!selected) return;
    const value = cleanBatch(batch);
    if (batch.enabled && !value.yield_quantity) {
      pushToast("Toplu tarifte tarifin ne kadar çıkardığını girin.", "error");
      return;
    }
    if (value.portion > value.yield_quantity) {
      pushToast("Satılan porsiyon, tarifin çıkardığı miktardan büyük olamaz.", "error");
      return;
    }
    busy = true;
    try {
      await saveRecipe(selected.id, cleanDraft(draft), value);
      load(selected);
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
                    <span class="item-name">
                      {item.name}
                      {#if recipeFor(item.id)?.as_material}
                        <span class="badge secondary">Malzeme</span>
                      {/if}
                    </span>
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

  <section class="card editor" bind:this={editorEl}>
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
        <div>
          <h2 class="panel-title">{selected.name}</h2>
          <span class="muted nowrap">Satış fiyatı {formatCurrency(price)}</span>
        </div>
        {#if hasSources}
          <button class="pill primary sm" onclick={handleSave} disabled={busy || !dirty}>
            <Save size={15} />
            Reçeteyi kaydet
          </button>
        {/if}
      </header>
      {#if selected.ingredients?.length}
        <p class="help">Menüde yazan: {selected.ingredients.join(", ")}</p>
      {/if}

      {#if !hasSources}
        <div class="empty">
          <span class="mark"><Package size={22} /></span>
          <strong>Önce malzeme ekleyin</strong>
          <p>Reçetede kullanılacak malzemeleri ve fiyatlarını Malzemeler sekmesinde tanımlayın.</p>
          <button class="pill soft sm" onclick={onEditMaterials}>Malzemelere git</button>
        </div>
      {:else}
        <fieldset class="batch">
          <label class="check">
            <input type="checkbox" bind:checked={batch.enabled} disabled={batch.asMaterial} />
            <span class="box">{#if batch.enabled}<Check size={12} color="#fff" strokeWidth={3} />{/if}</span>
            <span class="option-text">
              <strong>Toplu tarif</strong>
              <small>Malzemeler bir porsiyon için değil, bir parti için (ör. 8 kg sos).</small>
            </span>
          </label>

          {#if batch.enabled}
            <div class="batch-fields">
              <label class="field">
                <span class="label">Tarif çıktısı</span>
                <span class="qty">
                  <input
                    class="input"
                    type="number"
                    min="0"
                    step="any"
                    placeholder="ör. 8000"
                    bind:value={batch.yieldQuantity}
                  />
                  <select class="select unit" bind:value={batch.yieldUnit} aria-label="Birim">
                    {#each UNITS as unit (unit.value)}
                      <option value={unit.value}>{unit.label}</option>
                    {/each}
                  </select>
                </span>
                {#if yieldQuantity >= yieldUnit.factor && yieldUnit.factor > 1}
                  <small class="muted">= {formatQuantity(yieldQuantity, yieldUnit.value)}</small>
                {/if}
              </label>
              <label class="field">
                <span class="label">Satılan porsiyon</span>
                <span class="qty">
                  <input
                    class="input"
                    type="number"
                    min="0"
                    step="any"
                    placeholder={yieldQuantity ? `${yieldQuantity} (tümü)` : "ör. 30"}
                    bind:value={batch.portion}
                  />
                  <span class="suffix">{yieldUnit.label}</span>
                </span>
                <small class="muted">Boş bırakılırsa bütün parti bir satış sayılır.</small>
              </label>
            </div>
          {/if}

          <label class="check">
            <input type="checkbox" checked={batch.asMaterial} onchange={toggleAsMaterial} />
            <span class="box">{#if batch.asMaterial}<Check size={12} color="#fff" strokeWidth={3} />{/if}</span>
            <span class="option-text">
              <strong>Malzeme olarak da kullan</strong>
              <small>
                Diğer ürünlerin reçetesinde seçilebilir (ör. burgerdeki 30 gr sos).
                {#if batch.asMaterial && yieldQuantity}
                  1 {yieldUnit.per} maliyeti
                  {formatCurrency((draftCost / yieldQuantity) * yieldUnit.factor)}.
                {/if}
              </small>
            </span>
          </label>
          {#if usedBy.length}
            <p class="help">Kullanıldığı reçeteler: {usedBy.join(", ")}</p>
          {/if}
        </fieldset>

        <div class="editor-tools top-tools">
          <button class="pill soft sm" onclick={addRow}>
            <Plus size={14} />
            Malzeme ekle
          </button>
          <button class="btn sm ghost" onclick={onEditMaterials}>Malzeme listesini düzenle</button>
        </div>

        <div class="components">
          {#each draft as row (row.key)}
            <div class="component">
              <SearchSelect
                bind:value={row.source}
                groups={sourceGroups}
                placeholder="Malzeme seçin veya arayın"
                ariaLabel="Malzeme"
                emptyText="Eşleşen malzeme yok"
              />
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
                <span class="suffix">{rowUnit(row)}</span>
              </label>
              <span class="num nowrap">
                {row.source ? formatCurrency(rowCost(row)) : "—"}
              </span>
              <button
                class="btn icon ghost"
                onclick={() => removeRow(row.key)}
                aria-label="Satırı kaldır"
              >
                <Trash2 size={14} />
              </button>
            </div>
          {/each}
        </div>

        <dl class="totals" class:four={yieldQuantity > 0}>
          {#if yieldQuantity}
            <div>
              <dt>Parti gideri ({formatQuantity(yieldQuantity, yieldUnit.value)})</dt>
              <dd>{formatCurrency(draftCost)}</dd>
            </div>
          {/if}
          <div>
            <dt>
              {yieldQuantity
                ? `Porsiyon gideri (${formatQuantity(portionQuantity, yieldUnit.value)})`
                : "Malzeme gideri"}
            </dt>
            <dd>{formatCurrency(portionCost)}</dd>
          </div>
          <div>
            <dt>Brüt kâr</dt>
            <dd>{formatCurrency(price - portionCost)}</dd>
          </div>
          <div>
            <dt>Gider oranı</dt>
            <dd>{ratio(portionCost, price) || "—"}</dd>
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
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    flex-wrap: wrap;
  }

  .top-tools {
    padding: var(--space-2) 0;
    border-bottom: 1px solid var(--border);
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

  .totals.four { grid-template-columns: repeat(4, minmax(0, 1fr)); }

  .batch {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    margin: 0;
    padding: var(--space-3);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    background: var(--muted);
  }

  .batch .check { align-items: flex-start; }
  .batch .check .box { margin-top: 2px; }
  .batch .check:has(input:disabled) { cursor: default; }

  .option-text {
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .option-text small,
  .field small {
    font-size: var(--text-xs);
    color: var(--fg-muted);
  }

  .batch-fields {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3);
    padding-left: var(--space-5);
  }

  .field {
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .select.unit { width: 84px; flex: none; }

  .item-name {
    display: inline-flex;
    align-items: center;
    gap: var(--space-2);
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
    .batch-fields { grid-template-columns: minmax(0, 1fr); padding-left: 0; }
    .totals.four { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }
</style>
