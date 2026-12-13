<script>
  import { Plus, Clock3, ChevronRight, Utensils } from "lucide-svelte";
  import { settings, tableZones } from "../settings.svelte.js";
  import {
    pos,
    ticketForTable,
    tableStatus,
    tableStatusLabel,
    tableTotal,
    setTableState,
    startTable,
    openTicket,
  } from "../pos.svelte.js";
  import { formatCurrency, formatElapsed } from "../format.js";

  let zones = $derived(tableZones());

  function tablesOfZone(zone) {
    return settings.tables.filter((table) => table.zone === zone);
  }

  /** Loads the table into the order panel on the right. */
  function pickTable(table) {
    const ticket = ticketForTable(table.id);
    if (ticket) {
      if (pos.order.ticketId === ticket.id) return;
      const unsaved = !pos.order.ticketId && pos.order.lines.length;
      if (unsaved && !confirm("Adisyona açılmamış ürünler silinecek. Devam edilsin mi?")) {
        return;
      }
      openTicket(ticket.id);
      return;
    }

    if (!pos.order.ticketId && pos.order.lines.length) {
      // Products picked before choosing a table go along to this table.
      pos.order.tableId = table.id;
      pos.order.tableName = table.name;
      return;
    }
    startTable(table);
  }

  /** Loads the table and goes to the menu to add products. */
  function orderFor(table) {
    pickTable(table);
    if (pos.order.tableId === table.id) pos.screen = "pos";
  }
</script>

<section class="tables">
  {#if !settings.tables.length}
    <div class="empty card">
      <span class="mark"><Utensils size={22} /></span>
      <strong>Tanımlı masa yok</strong>
      <p>Ayarlar ekranından salon masalarını tanımlayın.</p>
    </div>
  {:else}
    {#each zones as zone (zone)}
      <div class="zone">
        <div class="zone-head">
          <h2>{zone}</h2>
          <span class="muted">{tablesOfZone(zone).length} masa</span>
        </div>

        <div class="table-grid">
          {#each tablesOfZone(zone) as table (table.id)}
            {@const ticket = ticketForTable(table.id)}
            {@const status = tableStatus(table.id)}
            <article
              class="table-card"
              class:occupied={status === "occupied"}
              class:selected={pos.order.tableId === table.id}
            >
              <button
                class="table-select"
                onclick={() => pickTable(table)}
                aria-label="{table.name} adisyonunu göster"
              >
                <span class="table-head">
                  <span class="table-name">{table.name}</span>
                  <span class="status {status}">{tableStatusLabel(status)}</span>
                </span>

                {#if ticket}
                  <span class="table-meta">
                    <Clock3 size={13} />
                    {formatElapsed(ticket.createdAt)}
                    <span class="dot-sep">·</span>
                    {formatCurrency(tableTotal(table.id))}
                  </span>
                  <span class="table-guest">{ticket.guestName || "Müşteri yok"}</span>
                {:else}
                  <span class="table-meta muted">Boş masa</span>
                {/if}
              </button>

              <footer class="table-foot">
                <button class="pill soft sm" onclick={() => orderFor(table)}>
                  {#if ticket}
                    Ürün ekle
                    <ChevronRight size={14} />
                  {:else}
                    <Plus size={14} />
                    Adisyon aç
                  {/if}
                </button>

                <button
                  class="btn sm outline"
                  aria-pressed={status === "reserved"}
                  onclick={() =>
                    setTableState(table.id, status === "reserved" ? "" : "reserved")}
                >
                  Rezerve
                </button>
              </footer>
            </article>
          {/each}
        </div>
      </div>
    {/each}
  {/if}
</section>

<style>
  .tables {
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .zone-head {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-3);
    margin-bottom: var(--space-3);
  }

  .zone-head h2 {
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
  }

  .zone-head span { font-size: var(--text-sm); }

  .table-grid {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(200px, 1fr));
    gap: var(--space-3);
  }

  .table-card {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-4);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-xl);
    box-shadow: var(--shadow-card);
  }

  .table-card.occupied { border-color: var(--accent); }

  .table-card.selected {
    border-color: var(--accent);
    box-shadow: 0 0 0 2px var(--accent), var(--shadow-card);
  }

  .table-select {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    margin: calc(var(--space-4) * -1) calc(var(--space-4) * -1) 0;
    padding: var(--space-4) var(--space-4) 0;
    border: 0;
    border-radius: var(--radius-xl) var(--radius-xl) 0 0;
    background: transparent;
    color: inherit;
    font: inherit;
    text-align: left;
    cursor: pointer;
  }

  .table-select:focus-visible { outline: 2px solid var(--accent); outline-offset: -2px; }

  .table-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .table-head .table-name {
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
  }

  .table-meta {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: var(--text-sm);
    color: var(--fg-muted);
    font-variant-numeric: tabular-nums;
  }

  .dot-sep { color: var(--border); }

  .table-guest {
    font-size: var(--text-sm);
    color: var(--fg);
  }

  .table-foot {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    margin-top: auto;
    padding-top: var(--space-2);
  }

  .table-foot .pill { flex: 1 1 auto; }

  @media (max-width: 767px) {
    .table-grid { grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); }
    .table-foot { flex-wrap: wrap; }
  }
</style>
