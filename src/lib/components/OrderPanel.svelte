<script>
  import {
    Plus,
    Minus,
    Trash2,
    StickyNote,
    ChevronDown,
    ChevronRight,
    ChevronUp,
    Receipt,
    ShoppingBag,
    CircleCheck,
    X,
    Printer,
    ChefHat,
  } from "lucide-svelte";
  import {
    pos,
    orderTotal,
    orderCount,
    changeQuantity,
    removeLine,
    toggleIngredient,
    setLineNote,
    setOrderGuestName,
    setOrderNote,
    commitOrder,
    openPayment,
    resetOrder,
    unsentLines,
    deleteTicket,
  } from "../pos.svelte.js";
  import { printing } from "../printing/print.svelte.js";
  import { printBill, sendToKitchen } from "../printing/actions.js";
  import { settings } from "../settings.svelte.js";
  import { formatCurrency } from "../format.js";

  let expanded = $state({});
  let sheetOpen = $state(false);

  let total = $derived(orderTotal());
  let count = $derived(orderCount());
  let openLines = $derived(pos.order.lines.filter((line) => line.status === "open"));
  let remaining = $derived(
    openLines.reduce((sum, line) => sum + line.price * line.quantity, 0),
  );
  let paidTotal = $derived(total - remaining);
  let isOpenTicket = $derived(Boolean(pos.order.ticketId));
  let ticket = $derived(pos.tickets.find((entry) => entry.id === pos.order.ticketId));
  let unsentCount = $derived(
    unsentLines(ticket).reduce((sum, line) => sum + line.quantity, 0),
  );

  async function handleCommit() {
    const created = commitOrder();
    if (created && printing.autoPrintKitchen) {
      await sendToKitchen(created.id, { quiet: true });
    }
  }

  function handleDelete() {
    if (!ticket) return;
    const paid = ticket.items.some((line) => line.status === "paid");
    const message = paid
      ? `${ticket.table} adisyonu silinsin mi? Ödenmiş tutarı da günün satışlarından düşer.`
      : `${ticket.table} adisyonu silinsin mi?`;
    if (!confirm(message)) return;
    deleteTicket(ticket.id);
  }

  function toggleLine(lineId) {
    expanded = { ...expanded, [lineId]: !expanded[lineId] };
  }
</script>

<aside class="order-panel" class:open={sheetOpen} aria-label="Adisyon">
  <header class="panel-head">
    <div class="panel-head-row">
      <h2>Adisyon</h2>
      <div class="head-actions">
        {#if isOpenTicket}
          <span class="status occupied">Açık</span>
        {/if}
        <button
          class="btn icon sheet-close"
          onclick={() => (sheetOpen = false)}
          aria-label="Adisyon panelini kapat"
        >
          <X size={18} />
        </button>
      </div>
    </div>

    <div class="panel-meta">
      <span class="muted">{count} ürün</span>
      {#if pos.order.guestName}
        <span class="guest-chip">{pos.order.guestName}</span>
      {/if}
    </div>

    <div class="field">
      <label for="order-table">Masa</label>
      <select
        id="order-table"
        class="select"
        value={pos.order.tableId}
        disabled={isOpenTicket}
        onchange={(event) => {
          const table = settings.tables.find(
            (entry) => entry.id === event.currentTarget.value,
          );
          pos.order.tableId = event.currentTarget.value;
          pos.order.tableName = table?.name || "";
        }}
      >
        <option value="">Masa seçin</option>
        {#if pos.order.tableId && !settings.tables.some((table) => table.id === pos.order.tableId)}
          <option value={pos.order.tableId}>{pos.order.tableName}</option>
        {/if}
        {#each settings.tables as table (table.id)}
          <option value={table.id}>{table.name}</option>
        {/each}
      </select>
    </div>

    <div class="field">
      <label for="order-guest">Müşteri (opsiyonel)</label>
      <input
        id="order-guest"
        class="input"
        type="text"
        placeholder="Örn. Ahmet"
        value={pos.order.guestName}
        oninput={(event) => setOrderGuestName(event.currentTarget.value)}
      />
    </div>
  </header>

  <div class="panel-lines">
    {#if pos.order.lines.length}
      {#each pos.order.lines as line (line.lineId)}
        {@const isPaid = line.status === "paid"}
        <article class="line" class:paid={isPaid}>
          <div class="line-top">
            <div class="line-name">
              <strong>{line.name}</strong>
              {#if isPaid}
                <span class="paid-tag">
                  <CircleCheck size={12} />
                  Ödendi
                </span>
              {/if}
            </div>
            <span class="line-amount nowrap">
              {formatCurrency(line.price * line.quantity)}
            </span>
          </div>

          <div class="line-controls">
            <div class="stepper">
              <button
                onclick={() => changeQuantity(line.lineId, -1)}
                disabled={isPaid}
                aria-label="Azalt"
              >
                <Minus />
              </button>
              <b>{line.quantity}</b>
              <button
                class="add"
                onclick={() => changeQuantity(line.lineId, 1)}
                disabled={isPaid}
                aria-label="Artır"
              >
                <Plus />
              </button>
            </div>

            <button
              class="btn sm ghost toggle"
              aria-expanded={expanded[line.lineId] ? "true" : "false"}
              onclick={() => toggleLine(line.lineId)}
            >
              {#if expanded[line.lineId]}
                <ChevronDown size={14} />
              {:else}
                <ChevronRight size={14} />
              {/if}
              Malzeme
              {#if line.removedIngredients.length}
                <span class="badge danger">{line.removedIngredients.length}</span>
              {/if}
            </button>

            <button
              class="btn sm ghost remove"
              onclick={() => removeLine(line.lineId)}
              disabled={isPaid}
              aria-label="{line.name} satırını sil"
              title="Satırı sil"
            >
              <Trash2 size={14} />
            </button>
          </div>

          {#if expanded[line.lineId]}
            <div class="line-detail">
              {#if line.ingredients.length}
                <p class="detail-label">Malzemeyi çıkarmak için tıklayın</p>
                <div class="ingredient-pills">
                  {#each line.ingredients as ingredient (ingredient)}
                    <button
                      class="chip ingredient"
                      class:removed={line.removedIngredients.includes(ingredient)}
                      disabled={isPaid}
                      aria-pressed={line.removedIngredients.includes(ingredient)}
                      onclick={() => toggleIngredient(line.lineId, ingredient)}
                    >
                      {ingredient}
                    </button>
                  {/each}
                </div>
              {/if}

              <label class="field">
                <span class="detail-label">
                  <StickyNote size={13} />
                  Ürün notu
                </span>
                <textarea
                  class="textarea"
                  rows="2"
                  placeholder="Örn. Sos ayrı olsun"
                  value={line.note}
                  disabled={isPaid}
                  oninput={(event) => setLineNote(line.lineId, event.currentTarget.value)}
                ></textarea>
              </label>
            </div>
          {/if}
        </article>
      {/each}
    {:else}
      <div class="empty">
        <span class="mark"><ShoppingBag size={22} /></span>
        <strong>Sepet boş</strong>
        <p>Menüden ürün ekleyerek adisyonu oluşturun.</p>
      </div>
    {/if}
  </div>

  {#if isOpenTicket}
    <div class="field panel-note">
      <label for="order-note">Adisyon notu</label>
      <textarea
        id="order-note"
        class="textarea"
        rows="2"
        placeholder="Örn. Önce içecekler"
        value={pos.order.note}
        oninput={(event) => setOrderNote(event.currentTarget.value)}
      ></textarea>
    </div>
  {/if}

  <footer class="panel-foot">
    {#if paidTotal > 0}
      <div class="paid-row">
        <span>Ödenen</span>
        <span class="nowrap">{formatCurrency(paidTotal)}</span>
      </div>
    {/if}
    <div class="total-row">
      <span>{paidTotal > 0 ? "Kalan" : "Toplam"}</span>
      <strong>{formatCurrency(remaining)}</strong>
    </div>

    {#if isOpenTicket}
      <div class="panel-tools">
        <button
          class="btn sm outline"
          onclick={() => sendToKitchen(pos.order.ticketId, { fallbackToAll: true })}
          disabled={!openLines.length}
          title={unsentCount ? "Yeni ürünleri mutfağa yazdır" : "Mutfak fişini tekrar yazdır"}
        >
          <ChefHat size={14} />
          Mutfağa gönder
          {#if unsentCount}
            <span class="badge primary">{unsentCount}</span>
          {/if}
        </button>
        <button
          class="btn sm outline"
          onclick={() => printBill()}
          disabled={!openLines.length}
          title="Ödeme öncesi hesap fişi"
        >
          <Printer size={14} />
          Hesap fişi
        </button>
        <button
          class="btn sm ghost delete-ticket"
          onclick={handleDelete}
          title="Adisyonu sil"
          aria-label="Adisyonu sil"
        >
          <Trash2 size={14} />
        </button>
      </div>
    {/if}

    <div class="panel-actions">
      {#if isOpenTicket}
        <button
          class="pill primary"
          onclick={() => openPayment()}
          disabled={!openLines.length}
        >
          <Receipt size={16} />
          Ödeme Al
        </button>
        <button class="pill muted" onclick={resetOrder}>Yeni</button>
      {:else}
        <button
          class="pill primary"
          onclick={handleCommit}
          disabled={!pos.order.lines.length}
        >
          <Receipt size={16} />
          Adisyonu Aç
        </button>
        <button
          class="pill muted"
          onclick={resetOrder}
          disabled={!pos.order.lines.length}
        >
          Temizle
        </button>
      {/if}
    </div>
  </footer>
</aside>

<button
  class="cart-bar"
  onclick={() => (sheetOpen = true)}
  aria-label="Adisyon panelini aç"
>
  <span class="cart-count">{count} ürün</span>
  <strong class="cart-total">{formatCurrency(total)}</strong>
  <ChevronUp size={18} />
</button>

<style>
  .order-panel {
    width: 340px;
    flex: none;
    display: flex;
    flex-direction: column;
    background: var(--surface);
    border-left: 1px solid var(--border);
    min-height: 0;
  }

  .panel-head {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding: var(--space-4);
    border-bottom: 1px solid var(--border);
  }

  .panel-head-row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .panel-head h2 {
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
  }

  .panel-meta {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-sm);
  }

  .guest-chip {
    padding: 2px 10px;
    border-radius: var(--radius-pill);
    background: var(--muted);
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
  }

  .panel-lines {
    flex: 1 1 auto;
    overflow-y: auto;
    padding: var(--space-3) var(--space-4);
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .line {
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    padding: var(--space-3);
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    background: var(--surface);
  }

  .line.paid {
    background: var(--muted);
    border-color: transparent;
  }

  .line-top {
    display: flex;
    align-items: flex-start;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .line-name {
    display: flex;
    flex-direction: column;
    gap: 4px;
    min-width: 0;
  }

  .line-name strong {
    font-size: var(--text-sm);
    font-weight: var(--weight-semibold);
    line-height: 1.35;
  }

  .line-amount {
    font-size: var(--text-sm);
    font-weight: var(--weight-bold);
    font-variant-numeric: tabular-nums;
  }

  .paid-tag {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    color: var(--success-strong);
  }

  .line-controls {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .toggle { margin-left: auto; color: var(--fg-muted); }
  .remove { color: var(--danger-strong); }

  .line-detail {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    padding-top: var(--space-2);
    border-top: 1px dashed var(--border);
  }

  .detail-label {
    display: flex;
    align-items: center;
    gap: 5px;
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    color: var(--fg-muted);
  }

  .ingredient-pills {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-1);
    margin-top: 6px;
  }

  .chip.ingredient {
    padding: 3px 10px;
    font-size: var(--text-xs);
    border-radius: var(--radius-pill);
  }

  .chip.ingredient[aria-pressed="true"] {
    background: var(--danger-soft);
    border-color: var(--danger);
    color: var(--danger-strong);
    text-decoration: line-through;
  }

  .panel-note {
    padding: 0 var(--space-4) var(--space-3);
  }

  .panel-note .textarea { min-height: 64px; }

  .panel-foot {
    padding: var(--space-4);
    border-top: 1px solid var(--border);
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .total-row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .total-row span {
    font-size: var(--text-sm);
    color: var(--fg-muted);
  }

  .total-row strong {
    font-size: var(--text-2xl);
    font-weight: var(--weight-bold);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .panel-actions {
    display: flex;
    gap: var(--space-2);
  }

  .panel-actions .pill { min-height: 48px; }

  .panel-tools {
    display: grid;
    grid-template-columns: 1fr 1fr auto;
    gap: var(--space-2);
  }

  .panel-tools .btn { padding: 0 var(--space-2); }
  .panel-tools .delete-ticket { color: var(--danger-strong); }
  .panel-tools .badge { padding: 0 6px; border-radius: var(--radius-pill); }

  .paid-row {
    display: flex;
    justify-content: space-between;
    font-size: var(--text-xs);
    color: var(--success-strong);
    font-variant-numeric: tabular-nums;
    margin-bottom: calc(var(--space-2) * -1);
  }

  .chip.ingredient[disabled] { opacity: .6; cursor: not-allowed; }

  .panel-actions .pill { flex: 1 1 auto; }

  .head-actions {
    display: flex;
    align-items: center;
    gap: var(--space-2);
  }

  .sheet-close { display: none; }

  .cart-bar { display: none; }

  @media (max-width: 1279px) {
    .order-panel {
      width: 310px;
    }
  }

  @media (max-width: 767px) {
    .order-panel {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 76px;
      width: 100%;
      max-height: 68vh;
      border-left: 0;
      border-top: 1px solid var(--border);
      border-radius: var(--radius-3xl) var(--radius-3xl) 0 0;
      box-shadow: var(--shadow-pop);
      z-index: 55;
      transform: translateY(112%);
      transition: transform var(--motion-base) var(--ease-out);
    }

    .order-panel.open { transform: none; }
    .sheet-close { display: inline-flex; }

    .cart-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--space-3);
      position: fixed;
      left: 0;
      right: 0;
      bottom: 76px;
      padding: var(--space-3) var(--space-4);
      background: var(--ink);
      color: var(--fg-on-ink);
      border: 0;
      font: inherit;
      font-size: var(--text-sm);
      cursor: pointer;
      z-index: 54;
    }

    .cart-count { opacity: .75; }
    .cart-total { font-size: var(--text-base); font-weight: var(--weight-bold); font-variant-numeric: tabular-nums; }
  }
</style>
