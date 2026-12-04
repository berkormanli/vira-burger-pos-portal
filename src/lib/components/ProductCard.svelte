<script>
  import { Plus, ImageOff } from "lucide-svelte";
  import { formatCurrency } from "../format.js";

  let { product, categoryName = "", imageUrl = "", inOrderCount = 0, onAdd } = $props();

  let ingredients = $derived((product.ingredients || []).slice(0, 3));
  let imageFailed = $state(false);
</script>

<!-- The whole card is the add button: on a touch terminal it is the target. -->
<button
  class="product"
  class:in-order={inOrderCount > 0}
  onclick={onAdd}
  aria-label="{product.name}, {formatCurrency(product.price)} — adisyona ekle"
>
  <span class="media">
    {#if imageUrl && !imageFailed}
      <img
        src={imageUrl}
        alt=""
        loading="lazy"
        width="300"
        height="300"
        onerror={() => (imageFailed = true)}
      />
    {:else}
      <span class="media-fallback" aria-hidden="true">
        <ImageOff size={20} />
      </span>
    {/if}
    {#if inOrderCount > 0}
      <span class="count-badge" aria-hidden="true">{inOrderCount}</span>
    {/if}
  </span>

  <span class="body">
    {#if categoryName}
      <span class="label">{categoryName}</span>
    {/if}
    <span class="name">{product.name}</span>

    {#if ingredients.length}
      <span class="desc">{ingredients.join(" · ")}</span>
    {/if}

    <span class="foot">
      <span class="price">{formatCurrency(product.price)}</span>
      <span class="add" aria-hidden="true">
        <Plus size={18} />
      </span>
    </span>
  </span>
</button>

<style>
  .product {
    display: flex;
    flex-direction: column;
    overflow: hidden;
    padding: 0;
    text-align: left;
    font: inherit;
    color: inherit;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-2xl);
    box-shadow: var(--shadow-card);
    cursor: pointer;
    transition: transform var(--motion-fast) var(--ease-out),
      box-shadow var(--motion-slow) var(--ease-out),
      border-color var(--motion-fast) var(--ease-out);
    -webkit-tap-highlight-color: transparent;
  }

  .product:hover {
    box-shadow: var(--shadow-pop);
    border-color: var(--accent-soft);
  }

  .product:active { transform: scale(.97); }
  .product.in-order { border-color: var(--accent); }

  .media {
    position: relative;
    aspect-ratio: 16 / 10;
    background: var(--muted);
    display: grid;
    place-items: center;
    overflow: hidden;
  }

  .media img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .media-fallback {
    display: grid;
    place-items: center;
    width: 100%;
    height: 100%;
    color: var(--fg-muted);
    background: var(--muted);
  }

  .count-badge {
    position: absolute;
    top: var(--space-2);
    right: var(--space-2);
    min-width: 28px;
    height: 28px;
    padding: 0 8px;
    display: grid;
    place-items: center;
    border-radius: var(--radius-pill);
    background: var(--accent);
    color: var(--fg-on-accent);
    font-size: var(--text-sm);
    font-weight: var(--weight-bold);
    font-variant-numeric: tabular-nums;
    box-shadow: var(--shadow-card);
  }

  .body {
    display: flex;
    flex-direction: column;
    gap: 4px;
    padding: var(--space-3) var(--space-4) var(--space-4);
    flex: 1 1 auto;
    min-width: 0;
  }

  .name {
    font-family: var(--font-display);
    font-size: var(--text-base);
    font-weight: var(--weight-bold);
    line-height: 1.3;
  }

  .desc {
    font-size: var(--text-xs);
    color: var(--fg-muted);
    display: -webkit-box;
    -webkit-line-clamp: 2;
    line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
  }

  .foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    margin-top: auto;
    padding-top: var(--space-2);
  }

  .price {
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .add {
    display: grid;
    place-items: center;
    width: 36px;
    height: 36px;
    border-radius: var(--radius-pill);
    background: var(--accent-soft);
    color: var(--accent-strong);
    flex: none;
    transition: background var(--motion-fast) var(--ease-out), color var(--motion-fast) var(--ease-out);
  }

  .product:hover .add {
    background: var(--accent);
    color: var(--fg-on-accent);
  }
</style>
