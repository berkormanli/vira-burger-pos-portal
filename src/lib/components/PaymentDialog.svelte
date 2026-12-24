<script>
  import { X, Banknote, CreditCard, CircleAlert, Minus, Plus } from "lucide-svelte";
  import {
    pos,
    closePayment,
    setPaymentMethod,
    setPaymentQuantity,
    setAllPaymentQuantities,
    settlePayment,
  } from "../pos.svelte.js";
  import { formatCurrency } from "../format.js";
  import { printing } from "../printing/print.svelte.js";
  import { printReceipt } from "../printing/actions.js";

  let dialogEl = $state();

  $effect(() => {
    if (!dialogEl) return;
    if (pos.payment && !dialogEl.open) {
      dialogEl.showModal();
    }
    if (!pos.payment && dialogEl.open) {
      dialogEl.close();
    }
  });

  let openLines = $derived(pos.order.lines.filter((line) => line.status === "open"));

  function qtyOf(line) {
    const raw = Number(pos.payment?.quantities?.[line.lineId] ?? 0);
    if (!Number.isFinite(raw)) return 0;
    return Math.min(line.quantity, Math.max(0, Math.floor(raw)));
  }

  let selectedCount = $derived(
    openLines.reduce((sum, line) => sum + qtyOf(line), 0),
  );
  let selectedTotal = $derived(
    openLines.reduce((sum, line) => sum + line.price * qtyOf(line), 0),
  );

  function dismiss() {
    dialogEl?.close();
  }

  function handleBackdrop(event) {
    if (event.target === dialogEl) dismiss();
  }

  let tendered = $derived(Number(pos.payment?.tendered) || 0);
  let change = $derived(tendered - selectedTotal);
  let quickAmounts = $derived.by(() => {
    const total = selectedTotal;
    if (!total) return [];
    const options = new Set();
    for (const step of [50, 100, 200, 500, 1000]) {
      // The next banknote-friendly amount above the total.
      let rounded = Math.ceil(total / step) * step;
      if (rounded <= total) rounded += step;
      options.add(rounded);
    }
    return [...options].sort((a, b) => a - b).slice(0, 4);
  });

  function setTendered(value) {
    if (pos.payment) pos.payment.tendered = value === "" ? "" : String(value);
  }

  async function confirm() {
    if (pos.payment?.method === "cash" && tendered > 0 && change < 0) return;
    const showPreview = printing.showPreviewAfterPayment || !printing.autoPrintReceipt;
    const receipt = settlePayment({ preview: showPreview });
    if (receipt && printing.autoPrintReceipt) {
      await printReceipt(receipt);
    }
  }
</script>

<dialog
  class="sheet"
  bind:this={dialogEl}
  aria-label="Ödeme al"
  onclick={handleBackdrop}
  onclose={closePayment}
>
  <header class="sheet-head">
    <h2>Ödeme Al</h2>
    <button class="btn icon" onclick={dismiss} aria-label="Kapat">
      <X size={18} />
    </button>
  </header>

  <div class="sheet-body">
    <div class="pay-head">
      <span class="label">Ödenecek kalemler</span>
      <div class="pay-quick">
        <button class="btn sm ghost" onclick={() => setAllPaymentQuantities(true)}>Tümü</button>
        <button class="btn sm ghost" onclick={() => setAllPaymentQuantities(false)}>Sıfırla</button>
      </div>
    </div>

    {#if openLines.length}
      <ul class="pay-list">
        {#each openLines as line (line.lineId)}
          {@const qty = qtyOf(line)}
          <li class="pay-row" class:inactive={qty === 0}>
            <div class="pay-item">
              <strong class="pay-name">{line.name}</strong>
              <span class="pay-unit muted">
                {qty}/{line.quantity} adet · {formatCurrency(line.price)}
              </span>
            </div>
            <div class="stepper pay-stepper">
              <button
                type="button"
                onclick={() => setPaymentQuantity(line.lineId, qty - 1)}
                disabled={qty <= 0}
                aria-label="{line.name} adedini azalt"
              >
                <Minus />
              </button>
              <b>{qty}</b>
              <button
                type="button"
                class="add"
                onclick={() => setPaymentQuantity(line.lineId, qty + 1)}
                disabled={qty >= line.quantity}
                aria-label="{line.name} adedini artır"
              >
                <Plus />
              </button>
            </div>
            <span class="pay-amount nowrap">
              {formatCurrency(line.price * qty)}
            </span>
          </li>
        {/each}
      </ul>
    {:else}
      <p class="empty-note">
        <CircleAlert size={16} />
        Ödenecek açık kalem yok.
      </p>
    {/if}

    <div class="field">
      <span class="label">Ödeme yöntemi</span>
      <div class="seg" role="group" aria-label="Ödeme yöntemi">
        <button
          class:active={pos.payment?.method === "cash"}
          onclick={() => setPaymentMethod("cash")}
        >
          <Banknote size={15} />
          Nakit
        </button>
        <button
          class:active={pos.payment?.method === "card"}
          onclick={() => setPaymentMethod("card")}
        >
          <CreditCard size={15} />
          Kart
        </button>
      </div>
    </div>

    {#if pos.payment?.method === "cash"}
      <div class="field">
        <label for="pay-tendered">Alınan nakit (opsiyonel)</label>
        <div class="tender-row">
          <input
            id="pay-tendered"
            class="input tender-input"
            type="number"
            inputmode="decimal"
            min="0"
            step="0.01"
            placeholder={selectedTotal.toFixed(2)}
            value={pos.payment?.tendered ?? ""}
            oninput={(event) => setTendered(event.currentTarget.value)}
          />
          <button class="chip" onclick={() => setTendered(selectedTotal)}>Tam</button>
          {#each quickAmounts as amount (amount)}
            <button class="chip" onclick={() => setTendered(amount)}>
              {formatCurrency(amount).replace(",00", "")}
            </button>
          {/each}
        </div>
        {#if tendered > 0}
          <p class="change" class:short={change < 0}>
            {#if change < 0}
              Eksik: <strong>{formatCurrency(-change)}</strong>
            {:else}
              Para üstü: <strong>{formatCurrency(change)}</strong>
            {/if}
          </p>
        {/if}
      </div>
    {/if}

    <p class="print-hint muted">
      {#if printing.autoPrintReceipt}
        Fiş ödemeyle birlikte otomatik yazdırılır.
      {:else}
        Fiş, ödemeden sonra önizlemeden yazdırılır.
      {/if}
    </p>
  </div>

  <footer class="sheet-foot">
    <div class="pay-total">
      <span>Toplam</span>
      <strong>{formatCurrency(selectedTotal)}</strong>
    </div>
    <div class="foot-actions">
      <button class="pill muted" onclick={dismiss}>Vazgeç</button>
      <button
        class="pill primary"
        onclick={confirm}
        disabled={selectedCount === 0 ||
          (pos.payment?.method === "cash" && tendered > 0 && change < 0)}
      >
        {printing.autoPrintReceipt ? "Öde ve Fiş Yazdır" : "Ödemeyi Tamamla"}
      </button>
    </div>
  </footer>
</dialog>

<style>
  .sheet-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-4) var(--space-5);
    border-bottom: 1px solid var(--border);
  }

  .sheet-head h2 {
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
  }

  .sheet-body {
    padding: var(--space-5);
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    overflow-y: auto;
  }

  .pay-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
  }

  .pay-quick {
    display: flex;
    gap: var(--space-1);
  }

  .pay-list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    border: 1px solid var(--border);
    border-radius: var(--radius-lg);
    overflow: hidden;
  }

  .pay-list li + li { border-top: 1px solid var(--border); }

  .pay-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(80px, auto);
    align-items: center;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    transition: background var(--motion-fast) var(--ease-out), opacity var(--motion-fast) var(--ease-out);
  }

  .pay-row:hover { background: var(--muted); }
  .pay-row.inactive { opacity: 0.52; }

  .pay-item {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .pay-name {
    font-size: var(--text-sm);
    font-weight: var(--weight-semibold);
    overflow: hidden;
    text-overflow: ellipsis;
  }

  .pay-unit {
    font-size: var(--text-xs);
    font-variant-numeric: tabular-nums;
  }

  .pay-stepper { flex: none; }

  .pay-amount {
    font-size: var(--text-sm);
    font-weight: var(--weight-bold);
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  .empty-note {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-sm);
    color: var(--fg-muted);
  }

  .sheet-foot {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    padding: var(--space-4) var(--space-5);
    border-top: 1px solid var(--border);
  }

  .pay-total {
    display: flex;
    align-items: baseline;
    gap: var(--space-2);
  }

  .pay-total span { font-size: var(--text-sm); color: var(--fg-muted); }

  .pay-total strong {
    font-size: var(--text-xl);
    font-weight: var(--weight-bold);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .foot-actions { display: flex; gap: var(--space-2); }

  .tender-row {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: var(--space-2);
  }

  .tender-input {
    width: 140px;
    flex: none;
    font-variant-numeric: tabular-nums;
  }

  .tender-row .chip { min-height: 40px; font-variant-numeric: tabular-nums; }

  .change {
    font-size: var(--text-base);
    color: var(--success-strong);
  }

  .change strong { font-variant-numeric: tabular-nums; }
  .change.short { color: var(--danger-strong); }

  .print-hint { font-size: var(--text-xs); }

  @media (max-width: 767px) {
    .sheet-foot { flex-direction: column; align-items: stretch; }
    .foot-actions .pill { flex: 1 1 auto; }
  }
</style>
