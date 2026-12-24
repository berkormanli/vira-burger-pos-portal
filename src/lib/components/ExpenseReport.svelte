<script>
  import { TrendingUp, Package, Wallet, CircleAlert, ChartColumn, Percent } from "lucide-svelte";
  import { pos } from "../pos.svelte.js";
  import { settings } from "../settings.svelte.js";
  import { ticketsSync } from "../tickets-sync.svelte.js";
  import {
    expenseReport,
    formatQuantity,
    REPORT_RANGES,
  } from "../inventory.svelte.js";
  import { formatCurrency } from "../format.js";

  let { onEditRecipes } = $props();

  let range = $state("today");

  let report = $derived(expenseReport(pos.tickets, range));
  let uncosted = $derived(report.products.filter((product) => !product.costed));
  let showCommission = $derived(report.commission > 0 || settings.trendyolCommission > 0);

  function percent(part, whole) {
    if (!whole) return "—";
    return `%${Math.round((part / whole) * 100)}`;
  }
</script>

<section class="report">
  <div class="toolbar">
    <div class="seg" role="group" aria-label="Tarih aralığı">
      {#each REPORT_RANGES as option (option.value)}
        <button
          class:active={range === option.value}
          aria-pressed={range === option.value}
          onclick={() => (range = option.value)}
        >
          {option.label}
        </button>
      {/each}
    </div>
    <p class="help">
      {ticketsSync.status === "synced"
        ? "PocketBase'deki ödenen adisyonlardan hesaplanır."
        : "Bu terminalde ödenen adisyonlardan hesaplanır."}
    </p>
  </div>

  <div class="stat-grid" class:four={showCommission}>
    <div class="stat">
      <div class="k"><TrendingUp size={14} /> Ciro</div>
      <div class="v">{formatCurrency(report.revenue)}</div>
      <div class="k">Ödenen kalemler</div>
    </div>
    <div class="stat ink">
      <div class="k"><Package size={14} /> Malzeme gideri</div>
      <div class="v">{formatCurrency(report.cost)}</div>
      <div class="k">Reçeteli ürün cirosuna oranı {percent(report.cost, report.costedRevenue)}</div>
    </div>
    {#if showCommission}
      <div class="stat">
        <div class="k"><Percent size={14} /> Trendyol komisyonu</div>
        <div class="v">{formatCurrency(report.commission)}</div>
        <div class="k">Online ciro {formatCurrency(report.onlineRevenue)} (%{settings.trendyolCommission})</div>
      </div>
    {/if}
    <div class="stat">
      <div class="k"><Wallet size={14} /> Brüt kâr</div>
      <div class="v">{formatCurrency(report.profit)}</div>
      <div class="k">
        {report.commission > 0 ? "Ciro − malzeme − komisyon" : "Ciro − malzeme gideri"}
      </div>
    </div>
  </div>

  {#if uncosted.length}
    <div class="card warning">
      <CircleAlert size={18} />
      <p>
        <strong>{uncosted.length} ürünün reçetesi yok</strong>, {formatCurrency(report.uncostedRevenue)}
        cironun gideri hesaba katılmadı: {uncosted.map((product) => product.name).join(", ")}.
      </p>
      <button class="pill soft sm" onclick={onEditRecipes}>Reçete gir</button>
    </div>
  {/if}

  {#if report.products.length}
    <section class="card">
      <h2 class="card-title">Malzeme tüketimi</h2>
      {#if report.materials.length}
        <div class="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Malzeme</th>
                <th class="num">Kullanılan</th>
                <th class="num">Gider</th>
                <th class="num">Pay</th>
              </tr>
            </thead>
            <tbody>
              {#each report.materials as material (material.key)}
                <tr>
                  <td>{material.name}</td>
                  <td class="num">{formatQuantity(material.quantity, material.unit)}</td>
                  <td class="num">{formatCurrency(material.cost)}</td>
                  <td class="num muted">{percent(material.cost, report.cost)}</td>
                </tr>
              {/each}
            </tbody>
          </table>
        </div>
      {:else}
        <p class="help">Satılan ürünlerin hiçbirinin reçetesi yok.</p>
      {/if}
    </section>

    <section class="card">
      <h2 class="card-title">Ürün bazında</h2>
      <div class="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Ürün</th>
              <th class="num">Adet</th>
              <th class="num">Ciro</th>
              <th class="num">Malzeme gideri</th>
              <th class="num">Brüt kâr</th>
            </tr>
          </thead>
          <tbody>
            {#each report.products as product (product.name)}
              <tr>
                <td>{product.name}</td>
                <td class="num">{product.quantity}</td>
                <td class="num">{formatCurrency(product.revenue)}</td>
                <td class="num">
                  {#if product.costed}
                    {formatCurrency(product.cost)}
                  {:else}
                    <span class="muted">Reçete yok</span>
                  {/if}
                </td>
                <td class="num">
                  {product.costed ? formatCurrency(product.revenue - product.cost) : "—"}
                </td>
              </tr>
            {/each}
          </tbody>
        </table>
      </div>
    </section>
  {:else}
    <div class="card">
      <div class="empty">
        <span class="mark"><ChartColumn size={22} /></span>
        <strong>Bu aralıkta satış yok</strong>
        <p>Ödeme alınan adisyonlar burada malzeme giderine çevrilir.</p>
      </div>
    </div>
  {/if}
</section>

<style>
  .report {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    flex-wrap: wrap;
  }

  .stat-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-3);
  }

  .stat-grid.four {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  .stat .k { display: flex; align-items: center; gap: 6px; }

  .warning {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    background: var(--warn-soft);
    color: var(--warn-strong);
    border-color: transparent;
  }

  .warning p {
    flex: 1 1 auto;
    margin: 0;
    font-size: var(--text-sm);
  }

  .card-title {
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
    margin-bottom: var(--space-3);
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: var(--text-sm);
  }

  th {
    text-align: left;
    font-size: var(--text-xs);
    font-weight: var(--weight-bold);
    color: var(--fg-muted);
    padding: var(--space-2) var(--space-3);
    border-bottom: 1px solid var(--border);
  }

  td {
    padding: var(--space-2) var(--space-3);
    border-bottom: 1px solid var(--border);
  }

  th.num, td.num { text-align: right; }

  @media (max-width: 1023px) {
    .stat-grid.four { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  }

  @media (max-width: 767px) {
    .stat-grid, .stat-grid.four { grid-template-columns: minmax(0, 1fr); }
  }
</style>
