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

  function selectTable(table) {
    const ticket = ticketForTable(table.id);
    if (ticket) {
      openTicket(ticket.id);
    } else {
      startTable(table);
    }
    pos.screen = "pos";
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
            <article class="table-card" class:occupied={status === "occupied"}>
              <header class="table-head">
                <h3>{table.name}</h3>
                <span class="status {status}">{tableStatusLabel(status)}</span>
              </header>

              {#if ticket}
                <p class="table-meta">
                  <Clock3 size={13} />
                  {formatElapsed(ticket.createdAt)}
                  <span class="dot-sep">·</span>
                  {formatCurrency(tableTotal(table.id))}
                </p>
                <p class="table-guest">{ticket.guestName || "Müşteri yok"}</p>
              {:else}
                <p class="table-meta muted">Boş masa</p>
              {/if}

              <footer class="table-foot">
                <button class="pill soft sm" onclick={() => selectTable(table)}>
                  {#if ticket}
                    Adisyonu aç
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

                {#if status === "cleaning"}
                  <button class="btn sm outline" onclick={() => setTableState(table.id, "")}>
                    Temiz
                  </button>
                {/if}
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

  .table-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .table-head h3 {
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
