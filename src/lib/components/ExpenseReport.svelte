<script>
  import { TrendingUp, Package, Wallet, CircleAlert, ChartColumn } from "lucide-svelte";
  import { pos } from "../pos.svelte.js";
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
    <p class="help">Bu terminalde ödenen adisyonlardan hesaplanır.</p>
  </div>

  <div class="stat-grid">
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
    <div class="stat">
      <div class="k"><Wallet size={14} /> Brüt kâr</div>
      <div class="v">{formatCurrency(report.profit)}</div>
      <div class="k">Ciro − malzeme gideri</div>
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

  @media (max-width: 767px) {
    .stat-grid { grid-template-columns: minmax(0, 1fr); }
  }
</style>
