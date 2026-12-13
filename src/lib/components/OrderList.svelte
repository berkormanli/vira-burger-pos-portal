<script>
  import {
    Search,
    ListOrdered,
    Receipt,
    ChevronDown,
    CircleAlert,
    Trash2,
  } from "lucide-svelte";
  import {
    pos,
    ticketStatus,
    ticketTotal,
    reprintReceipt,
    openTicket,
    deleteTicket,
    LATE_MINUTES,
  } from "../pos.svelte.js";
  import { settings } from "../settings.svelte.js";
  import {
    formatCurrency,
    formatDateTime,
    formatElapsed,
    formatTime,
    isSameDay,
  } from "../format.js";

  const PAGE_SIZE = 50;

  let search = $state("");
  let statusFilter = $state("all");
  let dateFilter = $state("today");
  let groupBy = $state("table");
  let expanded = $state({});
  let visibleCount = $state(PAGE_SIZE);

  const kitchenStatusOptions = [
    { value: "pending", label: "Yeni" },
    { value: "preparing", label: "Hazırlanıyor" },
    { value: "ready", label: "Hazır" },
    { value: "late", label: "Geç" },
  ];

  let statusOptions = $derived([
    { value: "all", label: "Tümü" },
    { value: "open", label: "Açık" },
    ...(settings.kitchenFlow ? kitchenStatusOptions : []),
    { value: "completed", label: "Tamamlandı" },
  ]);

  // A kitchen filter left selected after kitchen tracking was turned off.
  $effect(() => {
    if (!statusOptions.some((option) => option.value === statusFilter)) statusFilter = "all";
  });

  const dateOptions = [
    { value: "today", label: "Bugün" },
    { value: "week", label: "7 gün" },
    { value: "month", label: "30 gün" },
    { value: "all", label: "Tümü" },
  ];

  let filtered = $derived.by(() => {
    const query = search.trim().toLowerCase();
    const now = new Date();
    const nowTime = now.getTime();

    return pos.tickets
      .filter((ticket) => {
        const ageInDays = Math.floor(
          (nowTime - new Date(ticket.createdAt).getTime()) / 86400000,
        );

        if (dateFilter === "today" && !isSameDay(ticket.createdAt, now)) return false;
        if (dateFilter === "week" && ageInDays >= 7) return false;
        if (dateFilter === "month" && ageInDays >= 30) return false;

        if (statusFilter === "open") {
          if (ticket.status !== "open") return false;
        } else if (statusFilter !== "all") {
          if (ticketStatus(ticket, nowTime).key !== statusFilter) return false;
        }

        if (query) {
          const haystack = [
            ticket.table,
            ticket.guestName,
            ticket.note,
            ...ticket.items.flatMap((line) => [
              line.name,
              line.note,
              ...line.removedIngredients,
            ]),
          ]
            .join(" ")
            .toLowerCase();
          if (!haystack.includes(query)) return false;
        }

        return true;
      })
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
  });

  let groups = $derived.by(() => {
    const buckets = new Map();

    for (const ticket of filtered.slice(0, visibleCount)) {
      const key =
        groupBy === "table"
          ? ticket.tableId || ticket.table || "-"
          : new Date(ticket.createdAt).toDateString();
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(ticket);
    }

    const entries = [...buckets.entries()].map(([key, tickets]) => ({
      key,
      label:
        groupBy === "table"
          ? tickets[0].table || "Masa belirtilmemiş"
          : dayLabel(key),
      count: tickets.length,
      total: tickets.reduce((sum, ticket) => sum + ticketTotal(ticket), 0),
      tickets,
    }));

    if (groupBy === "table") {
      entries.sort(
        (a, b) =>
          tableOrder(a.key) - tableOrder(b.key) ||
          a.label.localeCompare(b.label, "tr"),
      );
    }

    return entries;
  });

  let hasMore = $derived(filtered.length > visibleCount);
  let filteredTotal = $derived(
    filtered.reduce((sum, ticket) => sum + ticketTotal(ticket), 0),
  );
  let tableCount = $derived(
    groupBy === "table" ? groups.length : 0,
  );

  function tableOrder(key) {
    const index = settings.tables.findIndex((table) => table.id === key);
    return index >= 0 ? index : Number.MAX_SAFE_INTEGER;
  }

  function dayLabel(key) {
    const date = new Date(key);
    const today = new Date();
    if (isSameDay(date, today)) return "Bugün";

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    if (isSameDay(date, yesterday)) return "Dün";

    return date.toLocaleDateString("tr-TR", {
      day: "2-digit",
      month: "long",
      year: "numeric",
    });
  }

  /** The time a ticket was taken, dated only when it is not from today. */
  function rowTime(ticket) {
    if (isSameDay(ticket.createdAt, new Date())) {
      return `${formatTime(ticket.createdAt)} · ${formatElapsed(ticket.createdAt)}`;
    }
    if (groupBy === "table") {
      return `${shortDate(ticket.createdAt)} · ${formatTime(ticket.createdAt)}`;
    }
    return formatTime(ticket.createdAt);
  }

  function shortDate(value) {
    return new Date(value).toLocaleDateString("tr-TR", {
      day: "2-digit",
      month: "short",
    });
  }

  function toggle(ticketId) {
    expanded = { ...expanded, [ticketId]: !expanded[ticketId] };
  }

  function openInPos(ticket) {
    openTicket(ticket.id);
    pos.screen = "pos";
  }

  function removeTicket(ticket) {
    const paid = hasPaidLines(ticket);
    const message = paid
      ? `${ticket.table} adisyonu silinsin mi? Ödenmiş tutarı da günün satışlarından düşer.`
      : `${ticket.table} adisyonu silinsin mi?`;
    if (!confirm(message)) return;
    deleteTicket(ticket.id);
  }

  function hasPaidLines(ticket) {
    return ticket.items.some((line) => line.status === "paid");
  }
</script>

<section class="order-list">
  <div class="list-toolbar">
    <label class="search">
      <Search size={16} />
      <input
        type="search"
        placeholder="Masa, müşteri veya ürün ara…"
        aria-label="Adisyonlarda ara"
        bind:value={search}
      />
    </label>

    <div class="toolbar-filters">
      <div class="filter-group">
        <span class="label">Gruplama</span>
        <div class="seg" role="group" aria-label="Gruplama">
          <button
            class:active={groupBy === "table"}
            aria-pressed={groupBy === "table"}
            onclick={() => (groupBy = "table")}
          >
            Masa
          </button>
          <button
            class:active={groupBy === "day"}
            aria-pressed={groupBy === "day"}
            onclick={() => (groupBy = "day")}
          >
            Gün
          </button>
        </div>
      </div>

      <div class="filter-group">
        <span class="label">Tarih</span>
        <div class="seg" role="group" aria-label="Tarih aralığı">
          {#each dateOptions as option (option.value)}
            <button
              class:active={dateFilter === option.value}
              onclick={() => (dateFilter = option.value)}
            >
              {option.label}
            </button>
          {/each}
        </div>
      </div>
    </div>
  </div>

  <div class="status-rail" aria-label="Duruma göre filtrele">
    {#each statusOptions as option (option.value)}
      <button
        class="chip"
        aria-pressed={statusFilter === option.value}
        onclick={() => (statusFilter = option.value)}
      >
        {option.label}
      </button>
    {/each}
  </div>

  {#if statusFilter === "late"}
    <p class="filter-hint">
      <CircleAlert size={14} />
      {LATE_MINUTES} dakikadan uzun süredir açık kalan adisyonlar burada listelenir.
    </p>
  {/if}

  <div class="list-summary">
    <span class="muted">
      {filtered.length} adisyon
      {#if tableCount}
        · {tableCount} masa
      {/if}
      · {formatCurrency(filteredTotal)}
    </span>
    {#if statusFilter !== "all" || dateFilter !== "today" || search.trim()}
      <button
        class="btn sm ghost"
        onclick={() => {
          statusFilter = "all";
          dateFilter = "today";
          search = "";
        }}
      >
        Filtreleri temizle
      </button>
    {/if}
  </div>

  {#if filtered.length}
    {#each groups as group (group.key)}
      <div class="group">
        <h3 class="group-head" class:table-group={groupBy === "table"}>
          {group.label}
          <span class="muted">
            {group.count} adisyon · {formatCurrency(group.total)}
          </span>
        </h3>

        <ul class="cards">
          {#each group.tickets as ticket (ticket.id)}
            {@const status = ticketStatus(ticket)}
            <li class="order-card" class:expanded={expanded[ticket.id]}>
              <button
                class="order-head"
                aria-expanded={expanded[ticket.id] ? "true" : "false"}
                onclick={() => toggle(ticket.id)}
              >
                <span class="head-main">
                  {#if groupBy === "day"}
                    <span class="table-name">{ticket.table}</span>
                  {/if}
                  {#if ticket.guestName}
                    <span class="guest">{ticket.guestName}</span>
                  {/if}
                  <span class="status {status.className}">{status.label}</span>
                </span>

                <span class="head-meta">
                  <span class="meta-text">{rowTime(ticket)}</span>
                  <span class="meta-count">{ticket.items.length} kalem</span>
                  <strong class="amount">
                    {formatCurrency(ticketTotal(ticket))}
                  </strong>
                  <ChevronDown size={16} class="chev" />
                </span>
              </button>

              {#if expanded[ticket.id]}
                <div class="order-lines">
                  {#each ticket.items as line (line.lineId)}
                    <div class="line" class:paid={line.status === "paid"}>
                      <span class="qty">{line.quantity}x</span>
                      <span class="line-body">
                        <strong>{line.name}</strong>
                        {#if line.removedIngredients.length}
                          <span class="removed">
                            Çıkar: {line.removedIngredients.join(", ")}
                          </span>
                        {/if}
                        {#if line.note}
                          <span class="removed">Not: {line.note}</span>
                        {/if}
                      </span>
                      <span class="line-amount">
                        {formatCurrency(line.price * line.quantity)}
                      </span>
                    </div>
                  {/each}

                  {#if ticket.note}
                    <p class="ticket-note">Adisyon notu: {ticket.note}</p>
                  {/if}

                  <p class="ticket-meta">
                    Açıldı: {formatDateTime(ticket.createdAt)}
                    {#if ticket.closedAt}
                      · Kapatıldı: {formatDateTime(ticket.closedAt)}
                    {/if}
                  </p>
                </div>
              {/if}

              <div class="order-foot">
                {#if ticket.status === "open"}
                  <button class="btn sm outline" onclick={() => openInPos(ticket)}>
                    Aç
                  </button>
                {/if}
                <button
                  class="btn sm outline"
                  onclick={() => reprintReceipt(ticket.id)}
                  disabled={!hasPaidLines(ticket)}
                  title={hasPaidLines(ticket)
                    ? "Fişi yeniden yazdır"
                    : "Bu adisyonda ödenmiş kalem yok"}
                >
                  <Receipt size={14} />
                  Fiş
                </button>
                <button
                  class="btn sm ghost delete"
                  onclick={() => removeTicket(ticket)}
                  title="Adisyonu sil"
                  aria-label="{ticket.table} adisyonunu sil"
                >
                  <Trash2 size={14} />
                  Sil
                </button>
              </div>
            </li>
          {/each}
        </ul>
      </div>
    {/each}

    {#if hasMore}
      <button
        class="pill muted load-more"
        onclick={() => (visibleCount += PAGE_SIZE)}
      >
        Daha fazla göster ({filtered.length - visibleCount} adisyon)
      </button>
    {/if}
  {:else}
    <div class="empty card">
      <span class="mark"><ListOrdered size={22} /></span>
      <strong>
        {dateFilter === "today" && statusFilter === "all" && !search.trim()
          ? "Bugün henüz adisyon açılmadı"
          : "Filtrelere uyan adisyon yok"}
      </strong>
      <p>
        {dateFilter === "today" && statusFilter === "all" && !search.trim()
          ? "Sipariş ekranından adisyon açtığınızda burada listelenir."
          : "Tarih aralığını genişletin ya da durum filtresini değiştirin."}
      </p>
    </div>
  {/if}
</section>

<style>
  .order-list {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .list-toolbar {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    flex-wrap: wrap;
  }

  .list-toolbar .search {
    flex: 1 1 260px;
    background: var(--surface);
    border: 1px solid var(--border);
  }

  .toolbar-filters {
    display: flex;
    align-items: center;
    gap: var(--space-5);
    flex-wrap: wrap;
  }

  .filter-group {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .status-rail {
    display: flex;
    gap: var(--space-2);
    overflow-x: auto;
    padding-bottom: 2px;
    scrollbar-width: thin;
  }

  .list-summary {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    font-size: var(--text-sm);
  }

  .group {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .group-head {
    display: flex;
    align-items: baseline;
    gap: var(--space-3);
    font-size: var(--text-sm);
    font-weight: var(--weight-bold);
    letter-spacing: var(--tracking-caps);
    text-transform: uppercase;
    color: var(--fg-muted);
  }

  .group-head.table-group {
    font-size: var(--text-lg);
    letter-spacing: normal;
    text-transform: none;
    color: var(--fg);
  }

  .group-head span {
    font-size: var(--text-xs);
    letter-spacing: normal;
    text-transform: none;
    font-weight: var(--weight-regular);
  }

  .cards {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .order-card {
    display: flex;
    flex-direction: column;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-xl);
    box-shadow: var(--shadow-card);
    overflow: hidden;
  }

  .order-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    width: 100%;
    padding: var(--space-3) var(--space-4);
    border: 0;
    background: transparent;
    font: inherit;
    color: var(--fg);
    text-align: left;
    cursor: pointer;
    transition: background var(--motion-fast) var(--ease-out);
  }

  .order-head:hover { background: var(--muted); }

  .head-main {
    display: flex;
    align-items: center;
    gap: var(--space-3);
    min-width: 0;
    flex-wrap: wrap;
  }

  .table-name {
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
    white-space: nowrap;
  }

  .guest {
    font-size: var(--text-sm);
    color: var(--fg-muted);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .head-meta {
    display: flex;
    align-items: center;
    gap: var(--space-4);
    flex: none;
  }

  .meta-text,
  .meta-count {
    font-size: var(--text-sm);
    color: var(--fg-muted);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .amount {
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .chev {
    color: var(--fg-muted);
    transition: transform var(--motion-fast) var(--ease-out);
  }

  .order-card.expanded .chev { transform: rotate(180deg); }

  .order-lines {
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    border-top: 1px dashed var(--border);
    background: var(--muted);
  }

  .line {
    display: flex;
    align-items: baseline;
    gap: var(--space-3);
    font-size: var(--text-sm);
  }

  .qty {
    font-weight: var(--weight-bold);
    font-variant-numeric: tabular-nums;
    min-width: 28px;
  }

  .line-body {
    display: flex;
    flex-direction: column;
    gap: 2px;
    flex: 1 1 auto;
    min-width: 0;
  }

  .line-body strong { font-weight: var(--weight-medium); }

  .removed {
    font-size: var(--text-xs);
    color: var(--danger-strong);
  }

  .line.paid .qty { color: var(--fg-muted); }
  .line.paid strong { color: var(--fg-muted); }

  .line-amount {
    font-variant-numeric: tabular-nums;
    font-weight: var(--weight-semibold);
    white-space: nowrap;
  }

  .ticket-note {
    font-size: var(--text-sm);
    color: var(--fg);
    padding-top: var(--space-1);
  }

  .ticket-meta {
    font-size: var(--text-xs);
    color: var(--fg-muted);
  }

  .order-foot {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-3) var(--space-4);
    border-top: 1px solid var(--border);
  }

  .order-foot .delete {
    margin-left: auto;
    color: var(--danger-strong);
  }

  .load-more { align-self: center; }

  .filter-hint {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: var(--text-xs);
    color: var(--fg-muted);
  }

  @media (max-width: 767px) {
    .head-meta {
      flex-direction: column;
      align-items: flex-end;
      gap: 2px;
    }

    .amount { font-size: var(--text-base); }
    .list-toolbar .search { flex: 1 1 100%; }
    .toolbar-filters { width: 100%; gap: var(--space-3); }
  }
</style>
