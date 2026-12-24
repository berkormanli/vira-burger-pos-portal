<script>
  import {
    Plus,
    Trash2,
    Pencil,
    Save,
    CircleAlert,
    Upload,
    Download,
    RefreshCw,
    ImageOff,
    Eye,
    EyeOff,
    Check,
    ChevronUp,
    ChevronDown,
    GripVertical,
  } from "lucide-svelte";
  import {
    menu,
    itemsOfCategory,
    itemImageUrl,
    isQrHidden,
    QR_FIELD_MISSING,
    createCategory,
    renameCategory,
    setCategoryQrHidden,
    deleteCategory,
    moveCategory,
    reorderCategories,
    createItem,
    updateItem,
    deleteItem,
    moveItem,
    reorderItems,
    uploadItemImage,
    removeItemImage,
    seedDefaultMenu,
  } from "../menu.svelte.js";
  import { pushToast } from "../pos.svelte.js";
  import { formatCurrency } from "../format.js";
  import { describePocketBaseError } from "../pocketbase.js";

  let { onReloadMenu } = $props();

  let activeCategoryId = $state("");
  let categoryDraft = $state("");
  let categoryQrHidden = $state(false);
  let categoryRename = $state("");
  let renamingId = $state("");
  let itemDraft = $state(emptyItemDraft());
  let editing = $state(null);
  let busy = $state(false);
  let error = $state("");
  let dragCatId = $state("");
  let overCatId = $state("");
  let dragItemId = $state("");
  let overItemId = $state("");

  let activeCategory = $derived(
    menu.categories.find((category) => category.id === activeCategoryId) ||
      menu.categories[0] ||
      null,
  );

  let items = $derived(activeCategory ? itemsOfCategory(activeCategory.id) : []);

  $effect(() => {
    if (!activeCategoryId && menu.categories.length) {
      activeCategoryId = menu.categories[0].id;
    }
  });

  function emptyItemDraft() {
    return { name: "", price: "", ingredients: "", qrHidden: false };
  }

  async function run(action, successMessage) {
    busy = true;
    error = "";
    try {
      await action();
      if (successMessage) pushToast(successMessage, "success");
      return true;
    } catch (err) {
      error = describePocketBaseError(err);
      pushToast(error, "error");
      return false;
    } finally {
      busy = false;
    }
  }

  async function handleAddCategory() {
    const wantHidden = categoryQrHidden;
    const ok = await run(async () => {
      const created = await createCategory(categoryDraft, { qrHidden: wantHidden });
      if (wantHidden && created.qr_hidden === undefined) {
        pushToast(`Kategori eklendi ama QR menüde görünecek. ${QR_FIELD_MISSING}`, "warning");
      }
    }, "Kategori eklendi.");
    if (ok) {
      categoryDraft = "";
      categoryQrHidden = false;
    }
  }

  async function toggleCategoryQrHidden(category) {
    const hide = !isQrHidden(category);
    await run(
      () => setCategoryQrHidden(category.id, hide),
      hide ? `${category.name} QR menüde gizlendi.` : `${category.name} QR menüde gösteriliyor.`,
    );
  }

  async function handleRenameCategory() {
    const ok = await run(
      () => renameCategory(renamingId, categoryRename),
      "Kategori güncellendi.",
    );
    if (ok) {
      renamingId = "";
      categoryRename = "";
    }
  }

  async function handleDeleteCategory(category) {
    if (!confirm(`"${category.name}" kategorisi silinsin mi? Ürünleri de silinir.`)) {
      return;
    }
    await run(() => deleteCategory(category.id), "Kategori silindi.");
  }

  async function handleAddItem() {
    if (!activeCategory) return;
    const wantHidden = itemDraft.qrHidden;
    const ok = await run(async () => {
      const created = await createItem({
        categoryId: activeCategory.id,
        name: itemDraft.name,
        price: itemDraft.price,
        ingredients: itemDraft.ingredients,
        qrHidden: wantHidden,
      });
      if (wantHidden && created.qr_hidden === undefined) {
        pushToast(`Ürün eklendi ama QR menüde görünecek. ${QR_FIELD_MISSING}`, "warning");
      }
    }, "Ürün eklendi.");
    if (ok) itemDraft = emptyItemDraft();
  }

  function startEdit(item) {
    editing = {
      id: item.id,
      name: item.name,
      price: String(item.price ?? 0),
      ingredients: (item.ingredients || []).join(", "),
    };
  }

  async function saveEdit() {
    const ok = await run(
      () =>
        updateItem(editing.id, {
          name: editing.name,
          price: editing.price,
          ingredients: editing.ingredients,
        }),
      "Ürün güncellendi.",
    );
    if (ok) editing = null;
  }

  async function toggleQrHidden(item) {
    const hide = !isQrHidden(item);
    await run(
      () => updateItem(item.id, { qrHidden: hide }),
      hide ? `${item.name} QR menüde gizlendi.` : `${item.name} QR menüde gösteriliyor.`,
    );
  }

  async function handleDeleteItem(item) {
    if (!confirm(`"${item.name}" silinsin mi?`)) return;
    await run(() => deleteItem(item.id), "Ürün silindi.");
  }

  async function handleImage(event, item) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    await run(() => uploadItemImage(item.id, file), "Ürün resmi yüklendi.");
    event.currentTarget.value = "";
  }

  async function handleSeed() {
    if (!confirm("Bu restoranın menüsü verilen varsayılan menüyle değiştirilsin mi?")) {
      return;
    }
    await run(seedDefaultMenu, "Varsayılan menü aktarıldı.");
  }

  function handleCatDrop(targetId) {
    const sourceId = dragCatId;
    dragCatId = "";
    overCatId = "";
    if (!sourceId || sourceId === targetId || busy) return;
    const ids = menu.categories.map((category) => category.id);
    const from = ids.indexOf(sourceId);
    const to = ids.indexOf(targetId);
    if (from < 0 || to < 0) return;
    ids.splice(from, 1);
    ids.splice(to, 0, sourceId);
    void run(() => reorderCategories(ids));
  }

  function handleItemDrop(targetId) {
    const sourceId = dragItemId;
    dragItemId = "";
    overItemId = "";
    if (!activeCategory || !sourceId || sourceId === targetId || busy) return;
    const ids = items.map((item) => item.id);
    const from = ids.indexOf(sourceId);
    const to = ids.indexOf(targetId);
    if (from < 0 || to < 0) return;
    ids.splice(from, 1);
    ids.splice(to, 0, sourceId);
    void run(() => reorderItems(activeCategory.id, ids));
  }
</script>

<section class="manager">
  <header class="manager-head">
    <div class="head-meta">
      <span class="status {menu.offline ? "late" : "ready"}">
        {menu.offline ? "Çevrimdışı" : "PocketBase bağlı"}
      </span>
      <span class="muted">
        {menu.categories.length} kategori · {menu.items.length} ürün
      </span>
    </div>
    <div class="head-actions">
      <button class="btn outline" onclick={handleSeed} disabled={busy}>
        <Download size={16} />
        Varsayılan menüyü aktar
      </button>
    </div>
  </header>

  {#if error}
    <p class="manager-error" role="alert">
      <CircleAlert size={16} />
      {error}
    </p>
  {/if}

  <div class="manager-grid">
    {#if menu.offline}
      <div class="card offline-card">
        <div class="empty">
          <span class="mark"><CircleAlert size={22} /></span>
          <strong>PocketBase'e ulaşılamadı</strong>
          <p>
            Menü düzenlemek için bağlantı gerekir. Ayarlardaki adresi kontrol edip
            yeniden deneyin.
          </p>
          <button class="pill soft sm" onclick={onReloadMenu}>
            <RefreshCw size={14} />
            Yeniden dene
          </button>
        </div>
      </div>
    {:else}
    <section class="card category-panel">
      <h2 class="panel-title">Kategoriler</h2>

      <ul class="category-list">
        {#each menu.categories as category, index (category.id)}
          <li
            class:selected={activeCategory?.id === category.id}
            class:drag-over={overCatId === category.id && dragCatId !== category.id}
            draggable={renamingId !== category.id && !busy}
            ondragstart={(event) => {
              dragCatId = category.id;
              event.dataTransfer?.setData("text/plain", category.id);
            }}
            ondragover={(event) => {
              if (!dragCatId || dragCatId === category.id) return;
              event.preventDefault();
              overCatId = category.id;
            }}
            ondragleave={() => {
              if (overCatId === category.id) overCatId = "";
            }}
            ondrop={(event) => {
              event.preventDefault();
              handleCatDrop(category.id);
            }}
            ondragend={() => {
              dragCatId = "";
              overCatId = "";
            }}
          >
            {#if renamingId === category.id}
              <div class="rename-row">
                <input
                  class="input"
                  type="text"
                  bind:value={categoryRename}
                  aria-label="Kategori adı"
                />
                <button class="btn icon primary" onclick={handleRenameCategory} aria-label="Kaydet">
                  <Save size={16} />
                </button>
                <button
                  class="btn icon"
                  onclick={() => {
                    renamingId = "";
                    categoryRename = "";
                  }}
                  aria-label="Vazgeç"
                >
                  ×
                </button>
              </div>
            {:else}
              <span class="drag-handle" aria-hidden="true" title="Sıralamak için sürükleyin">
                <GripVertical size={14} />
              </span>
              <button
                class="category-name"
                class:qr-hidden={isQrHidden(category)}
                onclick={() => (activeCategoryId = category.id)}
              >
                <span class="category-label">{category.name}</span>
                <span class="count">{itemsOfCategory(category.id).length}</span>
              </button>
              <div class="category-actions">
                <button
                  class="btn icon sm-order"
                  onclick={() => run(() => moveCategory(category.id, -1))}
                  disabled={busy || index === 0}
                  title="Yukarı taşı"
                  aria-label="{category.name} kategorisini yukarı taşı"
                >
                  <ChevronUp size={14} />
                </button>
                <button
                  class="btn icon sm-order"
                  onclick={() => run(() => moveCategory(category.id, 1))}
                  disabled={busy || index === menu.categories.length - 1}
                  title="Aşağı taşı"
                  aria-label="{category.name} kategorisini aşağı taşı"
                >
                  <ChevronDown size={14} />
                </button>
                <button
                  class="btn icon"
                  class:active-toggle={isQrHidden(category)}
                  onclick={() => toggleCategoryQrHidden(category)}
                  disabled={busy}
                  aria-pressed={isQrHidden(category)}
                  title={isQrHidden(category) ? "QR menüde göster" : "QR menüde gizle"}
                  aria-label="{category.name}: QR menüde gizle"
                >
                  {#if isQrHidden(category)}<EyeOff size={14} />{:else}<Eye size={14} />{/if}
                </button>
                <button
                  class="btn icon"
                  onclick={() => {
                    renamingId = category.id;
                    categoryRename = category.name;
                  }}
                  aria-label="{category.name} kategorisini yeniden adlandır"
                >
                  <Pencil size={14} />
                </button>
                <button
                  class="btn icon danger"
                  onclick={() => handleDeleteCategory(category)}
                  aria-label="{category.name} kategorisini sil"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            {/if}
          </li>
        {/each}
      </ul>

      <div class="add-category">
        <div class="add-row">
          <input
            class="input"
            type="text"
            placeholder="Yeni kategori adı"
            bind:value={categoryDraft}
            onkeydown={(event) => event.key === "Enter" && handleAddCategory()}
          />
          <button class="pill soft sm" onclick={handleAddCategory} disabled={busy}>
            <Plus size={14} />
            Ekle
          </button>
        </div>
        <label class="check">
          <input type="checkbox" bind:checked={categoryQrHidden} />
          <span class="box">{#if categoryQrHidden}<Check size={12} color="#fff" strokeWidth={3} />{/if}</span>
          <span>QR menüde gösterme</span>
        </label>
      </div>
    </section>

    <section class="card item-panel">
      <h2 class="panel-title">
        {activeCategory ? activeCategory.name : "Ürünler"}
        {#if activeCategory}
          <span class="muted">{items.length} ürün</span>
        {/if}
      </h2>

      {#if activeCategory && isQrHidden(activeCategory)}
        <p class="category-qr-note">
          <EyeOff size={14} />
          Bu kategori QR menüde gizli — içindeki ürünler de müşteri menüsünde gösterilmez.
        </p>
      {/if}

      {#if !activeCategory}
        <div class="empty">
          <span class="mark"><Trash2 size={22} /></span>
          <strong>Kategori yok</strong>
          <p>Önce soldaki listeden bir kategori oluşturun.</p>
        </div>
      {:else}
        <ul class="item-list">
          {#each items as item, index (item.id)}
            <li
              class="item-row"
              class:drag-over={overItemId === item.id && dragItemId !== item.id}
              draggable={editing?.id !== item.id && !busy}
              ondragstart={(event) => {
                if (editing?.id === item.id) return;
                dragItemId = item.id;
                event.dataTransfer?.setData("text/plain", item.id);
              }}
              ondragover={(event) => {
                if (!dragItemId || dragItemId === item.id) return;
                event.preventDefault();
                overItemId = item.id;
              }}
              ondragleave={() => {
                if (overItemId === item.id) overItemId = "";
              }}
              ondrop={(event) => {
                event.preventDefault();
                handleItemDrop(item.id);
              }}
              ondragend={() => {
                dragItemId = "";
                overItemId = "";
              }}
            >
              {#if editing?.id !== item.id}
                <span class="drag-handle item-handle" aria-hidden="true" title="Sıralamak için sürükleyin">
                  <GripVertical size={15} />
                </span>
              {/if}
              <div class="item-media">
                {#if itemImageUrl(item)}
                  <img src={itemImageUrl(item)} alt={item.name} width="72" height="72" />
                {:else}
                  <span class="media-fallback" aria-hidden="true">
                    <ImageOff size={16} />
                  </span>
                {/if}
              </div>

              {#if editing?.id === item.id}
                <div class="item-edit">
                  <div class="edit-grid">
                    <label class="field">
                      <span>Ürün adı</span>
                      <input class="input" type="text" bind:value={editing.name} />
                    </label>
                    <label class="field">
                      <span>Fiyat (TRY)</span>
                      <input
                        class="input"
                        type="number"
                        min="0"
                        step="1"
                        bind:value={editing.price}
                      />
                    </label>
                  </div>
                  <label class="field">
                    <span>Malzemeler (virgülle ayır)</span>
                    <textarea
                      class="textarea"
                      rows="2"
                      bind:value={editing.ingredients}
                    ></textarea>
                  </label>
                  <div class="edit-actions">
                    <button class="pill soft sm" onclick={saveEdit} disabled={busy}>
                      <Save size={14} />
                      Kaydet
                    </button>
                    <button class="pill muted sm" onclick={() => (editing = null)}>
                      Vazgeç
                    </button>
                  </div>
                </div>
              {:else}
                <div class="item-body">
                  <strong>
                    {item.name}
                    {#if isQrHidden(item)}
                      <span class="pill sm qr-hidden-tag">QR menüde gizli</span>
                    {/if}
                  </strong>
                  <p class="item-desc">
                    {(item.ingredients || []).join(" · ") || "Malzeme girilmemiş"}
                  </p>
                  <span class="item-price">{formatCurrency(item.price)}</span>
                </div>

                <div class="item-actions">
                  <button
                    class="btn icon sm-order"
                    onclick={() => run(() => moveItem(item.id, -1))}
                    disabled={busy || index === 0}
                    title="Yukarı taşı"
                    aria-label="{item.name} ürününü yukarı taşı"
                  >
                    <ChevronUp size={15} />
                  </button>
                  <button
                    class="btn icon sm-order"
                    onclick={() => run(() => moveItem(item.id, 1))}
                    disabled={busy || index === items.length - 1}
                    title="Aşağı taşı"
                    aria-label="{item.name} ürününü aşağı taşı"
                  >
                    <ChevronDown size={15} />
                  </button>
                  <label class="btn icon" title="Resim yükle" aria-label="Resim yükle">
                    <Upload size={15} />
                    <input
                      class="visually-hidden"
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onchange={(event) => handleImage(event, item)}
                    />
                  </label>
                  {#if item.image}
                    <button
                      class="btn icon"
                      onclick={() => run(() => removeItemImage(item.id), "Resim kaldırıldı.")}
                      title="Resmi kaldır"
                      aria-label="Resmi kaldır"
                    >
                      <ImageOff size={15} />
                    </button>
                  {/if}
                  <button
                    class="btn icon"
                    class:active-toggle={isQrHidden(item)}
                    onclick={() => toggleQrHidden(item)}
                    disabled={busy}
                    aria-pressed={isQrHidden(item)}
                    title={isQrHidden(item) ? "QR menüde göster" : "QR menüde gizle"}
                    aria-label="{item.name}: QR menüde gizle"
                  >
                    {#if isQrHidden(item)}<EyeOff size={15} />{:else}<Eye size={15} />{/if}
                  </button>
                  <button
                    class="btn icon"
                    onclick={() => startEdit(item)}
                    title="Düzenle"
                    aria-label="{item.name} ürününü düzenle"
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    class="btn icon danger"
                    onclick={() => handleDeleteItem(item)}
                    title="Sil"
                    aria-label="{item.name} ürününü sil"
                  >
                    <Trash2 size={15} />
                  </button>
                </div>
              {/if}
            </li>
          {/each}
        </ul>

        <div class="add-item">
          <h3>Yeni ürün</h3>
          <div class="edit-grid">
            <label class="field">
              <span>Ürün adı</span>
              <input
                class="input"
                type="text"
                placeholder="Örn. Trüf Burger"
                bind:value={itemDraft.name}
              />
            </label>
            <label class="field">
              <span>Fiyat (TRY)</span>
              <input
                class="input"
                type="number"
                min="0"
                step="1"
                placeholder="Örn. 320"
                bind:value={itemDraft.price}
              />
            </label>
          </div>
          <label class="field">
            <span>Malzemeler (virgülle ayır)</span>
            <textarea
              class="textarea"
              rows="2"
              placeholder="Örn. Et, cheddar, soğan"
              bind:value={itemDraft.ingredients}
            ></textarea>
          </label>
          <label class="check">
            <input type="checkbox" bind:checked={itemDraft.qrHidden} />
            <span class="box">{#if itemDraft.qrHidden}<Check size={12} color="#fff" strokeWidth={3} />{/if}</span>
            <span>
              QR menüde gösterme
              <small class="muted">— sadece kasadan satılır (ör. ekstra sos, opsiyon ürünler)</small>
            </span>
          </label>
          <button class="pill soft" onclick={handleAddItem} disabled={busy}>
            <Plus size={16} />
            Ürünü Menüye Ekle
          </button>
        </div>
      {/if}
    </section>
    {/if}
  </div>
</section>

<style>
  .manager {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .manager-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    flex-wrap: wrap;
  }

  .head-meta {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    font-size: var(--text-sm);
  }

  .manager-error {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-lg);
    background: var(--danger-soft);
    color: var(--danger-strong);
    font-size: var(--text-sm);
  }

  .offline-card { grid-column: 1 / -1; }

  .manager-grid {
    display: grid;
    grid-template-columns: minmax(280px, 370px) minmax(0, 1fr);
    gap: var(--space-4);
    align-items: start;
  }

  .panel-title {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2);
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
    margin-bottom: var(--space-3);
  }

  .category-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-1);
  }

  .category-list li {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    padding: var(--space-1);
    border-radius: var(--radius-md);
  }

  .category-list li.selected { background: var(--accent-soft); }

  .category-name {
    flex: 1 1 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    min-width: 0;
    border: 0;
    background: transparent;
    font: inherit;
    font-size: var(--text-sm);
    font-weight: var(--weight-medium);
    color: var(--fg);
    padding: var(--space-2);
    cursor: pointer;
    text-align: left;
  }

  .category-label {
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .category-name.qr-hidden .category-label {
    color: var(--fg-muted);
    text-decoration: line-through;
  }

  .count {
    font-size: var(--text-xs);
    color: var(--fg-muted);
    font-variant-numeric: tabular-nums;
    flex: none;
  }

  .category-actions { display: flex; gap: 1px; flex: none; }
  .category-actions .btn.icon { width: 26px; height: 26px; padding: 0; }

  .drag-handle {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    color: var(--fg-muted);
    cursor: grab;
    flex: none;
    opacity: 0.6;
  }

  .drag-handle:active { cursor: grabbing; }
  .item-handle { align-self: center; }

  .drag-over {
    outline: 2px dashed var(--accent);
    outline-offset: -2px;
    background: var(--accent-soft);
  }

  .btn.icon.sm-order {
    width: 28px;
    height: 28px;
    padding: 0;
  }

  .rename-row {
    display: flex;
    align-items: center;
    gap: var(--space-1);
    width: 100%;
  }

  .add-category {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin-top: var(--space-3);
    padding-top: var(--space-3);
    border-top: 1px solid var(--border);
  }

  .add-row {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .category-qr-note {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
    margin-bottom: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--muted);
    color: var(--fg-muted);
    font-size: var(--text-xs);
  }

  .item-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
  }

  .item-row {
    display: flex;
    align-items: flex-start;
    gap: var(--space-3);
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--border);
  }

  .item-row:last-child { border-bottom: 0; }

  .item-media {
    width: 72px;
    height: 72px;
    flex: none;
    border-radius: var(--radius-lg);
    background: var(--muted);
    overflow: hidden;
    display: grid;
    place-items: center;
  }

  .item-media img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }

  .media-fallback { color: var(--fg-muted); }

  .item-body {
    flex: 1 1 auto;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 2px;
  }

  .item-body strong { font-size: var(--text-sm); }

  .item-desc {
    font-size: var(--text-xs);
    color: var(--fg-muted);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .item-price {
    font-size: var(--text-sm);
    font-weight: var(--weight-bold);
    font-variant-numeric: tabular-nums;
  }

  .item-actions { display: flex; gap: 2px; flex: none; }

  .qr-hidden-tag {
    margin-left: 6px;
    padding: 2px 8px;
    background: var(--muted);
    color: var(--fg-muted);
    font-weight: var(--weight-medium);
    vertical-align: middle;
  }

  .active-toggle { color: var(--accent-strong); background: var(--accent-soft); }

  .item-edit {
    flex: 1 1 auto;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .edit-grid {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(0, 1fr);
    gap: var(--space-3);
  }

  .edit-actions { display: flex; gap: var(--space-2); }

  .add-item {
    margin-top: var(--space-4);
    padding-top: var(--space-4);
    border-top: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    align-items: flex-start;
  }

  .add-item h3 {
    font-size: var(--text-sm);
    font-weight: var(--weight-bold);
  }

  .add-item .field, .add-item .edit-grid { width: 100%; }

  .btn.icon.danger { color: var(--danger-strong); }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
  }

  @media (max-width: 1023px) {
    .manager-grid { grid-template-columns: minmax(0, 1fr); }
  }

  @media (max-width: 767px) {
    .edit-grid { grid-template-columns: minmax(0, 1fr); }
    .item-row { flex-wrap: wrap; }
  }
</style>
