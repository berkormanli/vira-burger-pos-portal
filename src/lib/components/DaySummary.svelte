<script>
  import { ChartColumn, Receipt, Users, TrendingUp } from "lucide-svelte";
  import { dayStats } from "../pos.svelte.js";
  import { formatCurrency, formatNumber } from "../format.js";

  let stats = $derived(dayStats());
  let soldCount = $derived(stats.soldItems.reduce((sum, item) => sum + item.quantity, 0));
</script>

<section class="day">
  <div class="stat-grid">
    <div class="stat ink">
      <div class="k"><TrendingUp size={14} /> Bugünkü ciro</div>
      <div class="v">{formatCurrency(stats.revenue)}</div>
      <div class="k">
        {#if stats.commission > 0}
          Net {formatCurrency(stats.netRevenue)} (komisyon −{formatCurrency(stats.commission)})
        {:else}
          Sadece ödenen kalemler
        {/if}
      </div>
    </div>

    <div class="stat">
      <div class="k"><Receipt size={14} /> Tamamlanan adisyon</div>
      <div class="v">{formatNumber(stats.orderCount)}</div>
      <div class="k">{stats.openCount} açık adisyon</div>
    </div>

    <div class="stat">
      <div class="k"><Users size={14} /> Ortalama fiş</div>
      <div class="v">{formatCurrency(stats.average)}</div>
      <div class="k">Tamamlanan adisyon başına</div>
    </div>
  </div>

  <section class="card">
    <div class="card-head">
      <h2 class="card-title">Bugün satılanlar</h2>
      <p class="help">
        {#if stats.soldItems.length}
          {stats.soldItems.length} çeşit ürün, toplam {formatNumber(soldCount)} adet ·
        {/if}
        Geçmiş kayıtlar için “Tüm Adisyonlar” sekmesini kullanın.
      </p>
    </div>

    {#if stats.soldItems.length}
      <ul class="top-list">
        {#each stats.soldItems as item (item.name)}
          <li>
            <span class="top-name">{item.name}</span>
            <span class="top-qty nowrap">{item.quantity} adet</span>
            <span class="top-total nowrap">{formatCurrency(item.total)}</span>
          </li>
        {/each}
      </ul>
    {:else}
      <div class="empty">
        <span class="mark"><ChartColumn size={22} /></span>
        <strong>Henüz satış yok</strong>
        <p>Bugün ödenmiş bir adisyon olduğunda burada listelenir.</p>
      </div>
    {/if}
  </section>
</section>

<style>
  .day {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .stat-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-3);
  }

  .stat .k { display: flex; align-items: center; gap: 6px; }

  .card-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-4);
    flex-wrap: wrap;
    margin-bottom: var(--space-3);
  }

  .card-title {
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
  }

  .top-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
    gap: 0 var(--space-8);
  }

  .top-list li {
    display: flex;
    align-items: baseline;
    gap: var(--space-3);
    padding: var(--space-3) 0;
    border-bottom: 1px solid var(--border);
  }

  .top-name {
    flex: 1 1 auto;
    min-width: 0;
    font-size: var(--text-sm);
    font-weight: var(--weight-medium);
  }

  .top-qty {
    font-size: var(--text-sm);
    color: var(--fg-muted);
    font-variant-numeric: tabular-nums;
  }

  .top-total {
    font-size: var(--text-sm);
    font-weight: var(--weight-bold);
    font-variant-numeric: tabular-nums;
  }

  @media (max-width: 767px) {
    .stat-grid { grid-template-columns: minmax(0, 1fr); }
  }
</style>
