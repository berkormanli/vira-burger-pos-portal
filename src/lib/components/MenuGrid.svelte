<script>
  import { Search, Utensils, CircleAlert, RefreshCw } from "lucide-svelte";
  import ProductCard from "./ProductCard.svelte";
  import { menu, itemsOfCategory, itemImageUrl } from "../menu.svelte.js";
  import { pos, addProduct } from "../pos.svelte.js";

  let { onReloadMenu } = $props();

  let search = $state("");
  let activeCategoryId = $state("");

  let activeCategory = $derived(
    menu.categories.find((category) => category.id === activeCategoryId) ||
      menu.categories[0] ||
      null,
  );

  let query = $derived(search.trim().toLocaleLowerCase("tr"));

  // A search looks through the whole menu, not only the open category.
  let visibleItems = $derived.by(() => {
    if (!query) {
      return activeCategory ? itemsOfCategory(activeCategory.id) : menu.items;
    }
    return menu.items.filter((item) => {
      const inName = item.name.toLocaleLowerCase("tr").includes(query);
      const inIngredients = (item.ingredients || []).some((ingredient) =>
        String(ingredient).toLocaleLowerCase("tr").includes(query),
      );
      return inName || inIngredients;
    });
  });

  function selectCategory(id) {
    activeCategoryId = id;
    search = "";
  }
</script>

<section class="menu-panel">
  <div class="menu-toolbar">
    <label class="search">
      <Search size={16} />
      <input
        type="search"
        placeholder="Ürün ara…"
        aria-label="Ürün ara"
        bind:value={search}
      />
    </label>

    <div class="category-rail" aria-label="Menü kategorileri">
      {#each menu.categories as category (category.id)}
        <button
          class="chip"
          aria-pressed={!query && activeCategory?.id === category.id}
          onclick={() => selectCategory(category.id)}
        >
          {category.name}
        </button>
      {/each}
    </div>
  </div>

  {#if menu.offline || menu.empty}
    <p class="menu-banner warning">
      <CircleAlert size={16} />
      <span>
        {menu.offline
          ? "PocketBase'e ulaşılamadı — geçici olarak varsayılan menü gösteriliyor."
          : "Bu restoran için PocketBase'te kategori yok — varsayılan menü gösteriliyor."}
      </span>
      <button class="btn sm outline" onclick={onReloadMenu}>
        <RefreshCw size={14} />
        Yeniden dene
      </button>
    </p>
  {/if}

  {#if menu.status === "loading"}
    <div class="product-grid" aria-busy="true">
      {#each Array(8) as _}
        <div class="skeleton-card" aria-hidden="true">
          <div class="skeleton media"></div>
          <div class="skeleton line"></div>
          <div class="skeleton line short"></div>
        </div>
      {/each}
    </div>
  {:else if visibleItems.length}
    <div class="product-grid">
      {#each visibleItems as item (item.id)}
        <ProductCard
          product={item}
          categoryName={query
            ? menu.categories.find((c) => c.id === item.category)?.name || ""
            : ""}
          imageUrl={itemImageUrl(item)}
          inOrderCount={pos.order.lines
            .filter((line) => line.productId === item.id)
            .reduce((sum, line) => sum + line.quantity, 0)}
          onAdd={() => addProduct(item)}
        />
      {/each}
    </div>
  {:else}
    <div class="empty card">
      <span class="mark"><Utensils size={22} /></span>
      <strong>{search ? "Eşleşen ürün yok" : "Bu kategoride ürün yok"}</strong>
      <p>
        {search
          ? "Arama kelimesini değiştirin ya da aramayı temizleyin."
          : "Menü yönetimi ekranından bu kategoriye ürün ekleyebilirsiniz."}
      </p>
    </div>
  {/if}
</section>

<style>
  .menu-panel {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-height: 0;
  }

  .menu-toolbar {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    flex-wrap: wrap;
  }

  .menu-toolbar .search {
    flex: 0 1 260px;
    background: var(--surface);
    border: 1px solid var(--border);
  }

  .category-rail {
    display: flex;
    gap: var(--space-2);
    overflow-x: auto;
    padding-bottom: 2px;
    flex: 1 1 auto;
    scrollbar-width: thin;
  }

  .menu-banner {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-lg);
    background: var(--warn-soft);
    color: var(--warn-strong);
    font-size: var(--text-sm);
  }

  .menu-banner span { flex: 1 1 auto; }

  .product-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(165px, 1fr));
    gap: var(--space-3);
    align-content: start;
  }

  .skeleton-card {
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-2xl);
    padding: var(--space-3);
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .skeleton {
    background: var(--muted);
    border-radius: var(--radius-sm);
    height: 12px;
  }

  .skeleton.media { aspect-ratio: 4 / 3; height: auto; border-radius: var(--radius-lg); }
  .skeleton.line.short { width: 55%; }

  @media (max-width: 1023px) {
    .product-grid { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
  }

  @media (max-width: 767px) {
    .product-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--space-3); }
    .menu-toolbar .search { flex: 1 1 100%; }
  }
</style>
