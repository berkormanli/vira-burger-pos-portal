<script>
  import { X, Banknote, CreditCard, CircleAlert } from "lucide-svelte";
  import {
    pos,
    closePayment,
    setPaymentMethod,
    settlePayment,
  } from "../pos.svelte.js";
  import { formatCurrency } from "../format.js";
  import { printing } from "../printing/print.svelte.js";
  import { printReceipt } from "../printing/actions.js";

  let dialogEl = $state();
  let selected = $state([]);

  $effect(() => {
    if (!dialogEl) return;
    if (pos.payment && !dialogEl.open) {
      dialogEl.showModal();
    }
    if (!pos.payment && dialogEl.open) {
      dialogEl.close();
    }
  });

  $effect(() => {
    if (pos.payment) {
      selected = [...pos.payment.lineIds];
    }
  });

  let openLines = $derived(pos.order.lines.filter((line) => line.status === "open"));
  let selectedLines = $derived(
    openLines.filter((line) => selected.includes(line.lineId)),
  );
  let selectedTotal = $derived(
    selectedLines.reduce((sum, line) => sum + line.price * line.quantity, 0),
  );

  function toggle(lineId) {
    selected = selected.includes(lineId)
      ? selected.filter((entry) => entry !== lineId)
      : [...selected, lineId];
    if (pos.payment) {
      pos.payment.lineIds = selected;
    }
  }

  function selectAll() {
    selected = openLines.map((line) => line.lineId);
    if (pos.payment) pos.payment.lineIds = selected;
  }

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
      <button class="btn sm ghost" onclick={selectAll}>Tümünü seç</button>
    </div>

    {#if openLines.length}
      <ul class="pay-list">
        {#each openLines as line (line.lineId)}
          <li>
            <label class="check">
              <input
                type="checkbox"
                checked={selected.includes(line.lineId)}
                onchange={() => toggle(line.lineId)}
              />
              <span class="box">
                {#if selected.includes(line.lineId)}
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#fff"
                    stroke-width="3"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    width="12"
                    height="12"
                  >
                    <path d="M20 6 9 17l-5-5" />
                  </svg>
                {/if}
              </span>
              <span class="pay-name">
                {line.quantity}x {line.name}
              </span>
              <span class="pay-amount nowrap">
                {formatCurrency(line.price * line.quantity)}
              </span>
            </label>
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
        disabled={!selected.length ||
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
  .pay-list .check { width: 100%; padding: var(--space-3) var(--space-4); }
  .pay-list .check:hover { background: var(--muted); }

  .pay-name {
    flex: 1 1 auto;
    min-width: 0;
    font-size: var(--text-sm);
  }

  .pay-amount {
    font-size: var(--text-sm);
    font-weight: var(--weight-semibold);
    font-variant-numeric: tabular-nums;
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
