<script>
  import { Plus, Trash2, Package } from "lucide-svelte";
  import {
    inventory,
    UNITS,
    unitOf,
    createMaterial,
    updateMaterial,
    deleteMaterial,
    recipesUsing,
  } from "../inventory.svelte.js";
  import { pushToast } from "../pos.svelte.js";

  let draft = $state({ name: "", unit: "gr", price: "" });
  let busy = $state(false);
  let ready = $derived(inventory.status === "ready");

  async function run(action, successMessage) {
    busy = true;
    try {
      await action();
      if (successMessage) pushToast(successMessage, "success");
      return true;
    } catch (err) {
      pushToast(err?.message || "İşlem tamamlanamadı.", "error");
      return false;
    } finally {
      busy = false;
    }
  }

  async function handleAdd() {
    if (!draft.name.trim()) return;
    const ok = await run(
      () => createMaterial({ name: draft.name, unit: draft.unit, price: draft.price || 0 }),
      "Malzeme eklendi.",
    );
    if (ok) draft = { name: "", unit: draft.unit, price: "" };
  }

  async function handleChange(material, changes, input) {
    const ok = await run(() => updateMaterial(material.id, changes));
    // Put the stored value back when the change was refused.
    if (!ok && input) input.value = String(material[Object.keys(changes)[0]] ?? "");
  }

  async function handleDelete(material) {
    const used = recipesUsing(material.id).length;
    const message = used
      ? `"${material.name}" silinsin mi? ${used} ürünün reçetesinden de çıkarılır.`
      : `"${material.name}" silinsin mi?`;
    if (!confirm(message)) return;
    await run(() => deleteMaterial(material.id), "Malzeme silindi.");
  }
</script>

<section class="card materials">
  <header class="head">
    <h2>Malzemeler</h2>
    <p class="help">
      Fiyatı aldığınız birimden girin (kg, litre ya da adet); reçetelerde gram, ml ya da adet
      olarak kullanılır. Fiyat değişince yalnızca bundan sonraki satışlar etkilenir.
    </p>
  </header>

  <form
    class="row add-row"
    onsubmit={(event) => {
      event.preventDefault();
      handleAdd();
    }}
  >
    <input
      class="input"
      type="text"
      placeholder="Yeni malzeme, örn. Dana köfte"
      aria-label="Yeni malzeme adı"
      bind:value={draft.name}
      disabled={!ready}
    />
    <select class="select" bind:value={draft.unit} aria-label="Yeni malzeme birimi" disabled={!ready}>
      {#each UNITS as option (option.value)}
        <option value={option.value}>{option.label}</option>
      {/each}
    </select>
    <label class="price">
      <input
        class="input"
        type="number"
        min="0"
        step="0.01"
        placeholder="0"
        aria-label="Yeni malzeme fiyatı"
        bind:value={draft.price}
        disabled={!ready}
      />
      <span class="suffix">₺ / {unitOf(draft.unit).per}</span>
    </label>
    <span></span>
    <button class="pill soft sm" type="submit" disabled={!ready || busy || !draft.name.trim()}>
      <Plus size={14} />
      Ekle
    </button>
  </form>

  {#if inventory.materials.length}
    <div class="rows" role="table" aria-label="Malzemeler">
      <div class="row row-head" role="row">
        <span role="columnheader">Malzeme</span>
        <span role="columnheader">Reçete birimi</span>
        <span role="columnheader">Alış fiyatı</span>
        <span role="columnheader" class="num">Kullanıldığı ürün</span>
        <span></span>
      </div>
      {#each inventory.materials as material (material.id)}
        {@const unit = unitOf(material.unit)}
        <div class="row" role="row">
          <input
            class="input"
            type="text"
            value={material.name}
            aria-label="Malzeme adı"
            disabled={busy}
            onchange={(event) =>
              handleChange(material, { name: event.currentTarget.value }, event.currentTarget)}
          />
          <select
            class="select"
            value={unit.value}
            aria-label="{material.name} birimi"
            disabled={busy}
            onchange={(event) =>
              handleChange(material, { unit: event.currentTarget.value }, event.currentTarget)}
          >
            {#each UNITS as option (option.value)}
              <option value={option.value}>{option.label}</option>
            {/each}
          </select>
          <label class="price">
            <input
              class="input"
              type="number"
              min="0"
              step="0.01"
              value={material.price ?? 0}
              aria-label="{material.name} fiyatı (₺/{unit.per})"
              disabled={busy}
              onchange={(event) =>
                handleChange(material, { price: event.currentTarget.value }, event.currentTarget)}
            />
            <span class="suffix">₺ / {unit.per}</span>
          </label>
          <span class="num muted">{recipesUsing(material.id).length}</span>
          <button
            class="btn icon danger"
            onclick={() => handleDelete(material)}
            disabled={busy}
            aria-label="{material.name} malzemesini sil"
          >
            <Trash2 size={14} />
          </button>
        </div>
      {/each}
    </div>
  {:else if ready}
    <div class="empty">
      <span class="mark"><Package size={22} /></span>
      <strong>Henüz malzeme yok</strong>
      <p>Köfte, ekmek, peynir gibi ürünlerde kullandığınız malzemeleri yukarıdan ekleyin.</p>
    </div>
  {/if}
</section>

<style>
  .materials {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .head h2 {
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
    margin-bottom: var(--space-1);
  }

  .rows {
    display: flex;
    flex-direction: column;
  }

  .row {
    display: grid;
    grid-template-columns: minmax(160px, 2fr) 110px minmax(150px, 1.2fr) 120px auto;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-2) 0;
    border-bottom: 1px solid var(--border);
  }

  .row-head {
    font-size: var(--text-xs);
    font-weight: var(--weight-bold);
    color: var(--fg-muted);
    text-transform: uppercase;
    letter-spacing: .04em;
  }

  .row-head span:last-child { width: 36px; }

  .add-row {
    background: var(--muted);
    padding: var(--space-3);
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
  }

  .price {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .price .input { min-width: 0; }

  .suffix {
    flex: none;
    font-size: var(--text-xs);
    color: var(--fg-muted);
    white-space: nowrap;
  }

  @media (max-width: 767px) {
    .row { grid-template-columns: 1fr 90px; }
    .row-head { display: none; }
    .row .price { grid-column: 1; }
  }
</style>
