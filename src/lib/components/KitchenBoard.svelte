<script>
  import { Flame, ChefHat, Clock3, CircleCheck, Printer } from "lucide-svelte";
  import { sendToKitchen } from "../printing/actions.js";
  import { openTickets, advanceKitchen, LATE_MINUTES } from "../pos.svelte.js";
  import { formatCurrency, formatElapsed, minutesSince } from "../format.js";

  let tickets = $derived(openTickets());
  let pending = $derived(tickets.filter((ticket) => ticket.kitchenStatus === "pending"));
  let preparing = $derived(tickets.filter((ticket) => ticket.kitchenStatus === "preparing"));
  let ready = $derived(tickets.filter((ticket) => ticket.kitchenStatus === "ready"));

  let columns = $derived([
    { id: "pending", label: "Yeni", icon: Flame, list: pending },
    { id: "preparing", label: "Hazırlanıyor", icon: ChefHat, list: preparing },
    { id: "ready", label: "Hazır", icon: CircleCheck, list: ready },
  ]);
</script>

<section class="kitchen">
  {#if !tickets.length}
    <div class="empty card">
      <span class="mark"><ChefHat size={22} /></span>
      <strong>Mutfakta açık adisyon yok</strong>
      <p>Yeni bir adisyon açıldığında burada görünecek.</p>
    </div>
  {:else}
    <div class="kitchen-columns">
      {#each columns as column (column.id)}
        {@const Icon = column.icon}
        <div class="kitchen-column">
          <header class="column-head">
            <h2><Icon size={16} /> {column.label}</h2>
            <span class="count">{column.list.length}</span>
          </header>

          <div class="column-list">
            {#each column.list as ticket (ticket.id)}
              {@const isLate = minutesSince(ticket.createdAt) > LATE_MINUTES && ticket.kitchenStatus !== "ready"}
              <article class="ticket" class:late={isLate}>
                <header class="ticket-head">
                  <div>
                    <h3>{ticket.table}</h3>
                    {#if ticket.guestName}
                      <p class="ticket-guest">{ticket.guestName}</p>
                    {/if}
                  </div>
                  <span class="status {isLate ? 'late' : ticket.kitchenStatus}">
                    <Clock3 size={12} />
                    {formatElapsed(ticket.createdAt)}
                  </span>
                </header>

                <ul class="ticket-lines">
                  {#each ticket.items.filter((line) => line.status === "open") as line (line.lineId)}
                    <li>
                      <span class="qty">{line.quantity}x</span>
                      <span class="name">{line.name}</span>
                      {#if line.removedIngredients.length}
                        <span class="removed">çıkar: {line.removedIngredients.join(", ")}</span>
                      {/if}
                      {#if line.note}
                        <span class="removed">not: {line.note}</span>
                      {/if}
                    </li>
                  {/each}
                </ul>

                {#if ticket.note}
                  <p class="ticket-note">Not: {ticket.note}</p>
                {/if}

                <footer class="ticket-foot">
                  <span class="total">{formatCurrency(
                    ticket.items
                      .filter((line) => line.status === "open")
                      .reduce((sum, line) => sum + line.price * line.quantity, 0),
                  )}</span>
                  <button
                    class="btn sm icon outline"
                    onclick={() => sendToKitchen(ticket.id, { onlyNew: false })}
                    title="Mutfak fişini yazdır"
                    aria-label="{ticket.table} mutfak fişini yazdır"
                  >
                    <Printer size={14} />
                  </button>
                  {#if ticket.kitchenStatus === "ready"}
                    <span class="status ready">Servise hazır</span>
                  {:else}
                    <button
                      class="pill soft sm"
                      onclick={() => advanceKitchen(ticket.id)}
                    >
                      {ticket.kitchenStatus === "pending" ? "Hazırlamaya başla" : "Hazır"}
                    </button>
                  {/if}
                </footer>
              </article>
            {/each}

            {#if !column.list.length}
              <p class="column-empty">—</p>
            {/if}
          </div>
        </div>
      {/each}
    </div>
  {/if}
</section>

<style>
  .kitchen-columns {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: var(--space-4);
    align-items: start;
  }

  .kitchen-column {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    min-width: 0;
  }

  .column-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding-bottom: var(--space-2);
    border-bottom: 1px solid var(--border);
  }

  .column-head h2 {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: var(--text-sm);
    font-weight: var(--weight-bold);
    letter-spacing: var(--tracking-caps);
    text-transform: uppercase;
    color: var(--fg-muted);
  }

  .count {
    display: grid;
    place-items: center;
    min-width: 24px;
    height: 24px;
    padding: 0 8px;
    border-radius: var(--radius-pill);
    background: var(--muted);
    font-size: var(--text-xs);
    font-weight: var(--weight-bold);
    font-variant-numeric: tabular-nums;
  }

  .column-list {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .column-empty {
    padding: var(--space-4);
    text-align: center;
    color: var(--fg-muted);
    font-size: var(--text-sm);
  }

  .ticket {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-4);
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-xl);
    box-shadow: var(--shadow-card);
  }

  .ticket.late { border-color: var(--danger); }

  .ticket-head {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .ticket-head h3 {
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
  }

  .ticket-guest {
    font-size: var(--text-sm);
    color: var(--fg-muted);
  }

  .ticket-lines {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;
    font-size: var(--text-sm);
  }

  .ticket-lines li {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
    align-items: baseline;
  }

  .qty {
    font-weight: var(--weight-bold);
    font-variant-numeric: tabular-nums;
    min-width: 24px;
  }

  .name { font-weight: var(--weight-medium); }

  .removed {
    width: 100%;
    font-size: var(--text-xs);
    color: var(--danger-strong);
  }

  .ticket-note {
    font-size: var(--text-xs);
    color: var(--fg-muted);
  }

  .ticket-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    margin-top: auto;
    padding-top: var(--space-2);
    border-top: 1px dashed var(--border);
  }

  .ticket-foot .btn.icon { width: 32px; height: 32px; margin-left: auto; }

  .total {
    font-size: var(--text-sm);
    font-weight: var(--weight-bold);
    font-variant-numeric: tabular-nums;
  }

  @media (max-width: 1023px) {
    .kitchen-columns { grid-template-columns: minmax(0, 1fr); }
  }
</style>
