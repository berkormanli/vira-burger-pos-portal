<script>
  import { Printer, X, Settings2, LoaderCircle } from "lucide-svelte";
  import { pos, closeReceipt, paymentMethodLabel } from "../pos.svelte.js";
  import {
    printing,
    activeProfile,
    setActiveProfile,
    previewHtml,
    pageGeometry,
    fitPreview,
    TRANSPORTS,
  } from "../printing/print.svelte.js";
  import { printReceipt } from "../printing/actions.js";
  import { formatCurrency } from "../format.js";

  let dialogEl = $state();
  let copies = $state(1);
  let busy = $state(false);

  $effect(() => {
    if (!dialogEl) return;
    if (pos.receipt && !dialogEl.open) {
      copies = activeProfile()?.copies || 1;
      dialogEl.showModal();
    }
    if (!pos.receipt && dialogEl.open) {
      dialogEl.close();
    }
  });

  let receipt = $derived(pos.receipt);
  let profile = $derived(
    printing.profiles.find((entry) => entry.id === printing.activeProfileId) ||
      printing.profiles[0],
  );
  let html = $derived(receipt && profile ? previewHtml("receipt", receipt, profile) : "");
  let transport = $derived(TRANSPORTS.find((entry) => entry.value === profile?.transport));
  let geometry = $derived(profile ? pageGeometry(profile) : null);
  let paperWrap = $state();

  $effect(() => {
    html;
    if (!paperWrap) return;
    const frameId = requestAnimationFrame(() => fitPreview(paperWrap));
    return () => cancelAnimationFrame(frameId);
  });

  function dismiss() {
    dialogEl?.close();
  }

  function handleBackdrop(event) {
    if (event.target === dialogEl) dismiss();
  }

  async function handlePrint({ close = false } = {}) {
    if (!receipt || busy) return;
    busy = true;
    const result = await printReceipt(receipt, { copies });
    busy = false;
    if (result.ok && close) dismiss();
  }

  function openPrinterScreen() {
    pos.screen = "printers";
    dismiss();
  }
</script>

<dialog
  class="sheet receipt-sheet"
  bind:this={dialogEl}
  aria-label="Fiş önizleme"
  onclick={handleBackdrop}
  onclose={closeReceipt}
>
  {#if receipt}
    <header class="sheet-head">
      <div>
        <h2>Fiş {receipt.id}</h2>
        <p class="muted head-sub">
          {receipt.table} · {formatCurrency(receipt.total)}
          · {paymentMethodLabel(receipt.method)}
        </p>
      </div>
      <button class="btn icon" onclick={dismiss} aria-label="Kapat">
        <X size={18} />
      </button>
    </header>

    <div class="sheet-body">
      <div class="profile-bar">
        <label class="field grow">
          <span>Yazıcı profili</span>
          <select
            class="select"
            value={printing.activeProfileId}
            onchange={(event) => setActiveProfile(event.currentTarget.value)}
          >
            {#each printing.profiles as entry (entry.id)}
              <option value={entry.id}>{entry.name}</option>
            {/each}
          </select>
        </label>
        <label class="field copies">
          <span>Kopya</span>
          <select class="select" bind:value={copies}>
            {#each [1, 2, 3] as count (count)}
              <option value={count}>{count}</option>
            {/each}
          </select>
        </label>
        <button
          class="btn icon outline"
          onclick={openPrinterScreen}
          title="Yazıcı ayarları"
          aria-label="Yazıcı ayarları"
        >
          <Settings2 size={16} />
        </button>
      </div>

      <p class="transport-note">
        <span class="badge {profile?.transport === 'printbridge' ? 'ok' : 'info'}">
          {transport?.short}
        </span>
        {#if profile?.transport === "printbridge"}
          Diyalog açılmadan doğrudan yazıcıya gider.
        {:else}
          Tarayıcıdan basılır; kiosk modunda (Chrome <code>--kiosk-printing</code>) diyalog açılmaz.
        {/if}
      </p>

      <div class="paper-wrap" bind:this={paperWrap}>
        <div
          class="paper"
          style={profile?.transport === "browser"
            ? `padding:${profile.marginTop}mm ${profile.marginRight}mm ${profile.marginBottom}mm ${profile.marginLeft}mm;width:${geometry.pageWidth}mm;align-items:${profile.contentAlign === "left" ? "flex-start" : "center"}`
            : ""}
        >
          {@html html}
        </div>
      </div>
    </div>

    <footer class="sheet-foot">
      {#if printing.job.state === "error"}
        <span class="job-error" role="alert">{printing.job.message}</span>
      {/if}
      <button class="pill muted" onclick={dismiss}>Kapat</button>
      <button class="pill primary" onclick={() => handlePrint({ close: true })} disabled={busy}>
        {#if busy}
          <LoaderCircle class="spin" size={16} />
        {:else}
          <Printer size={16} />
        {/if}
        Yazdır
      </button>
    </footer>
  {/if}
</dialog>

<style>
  .receipt-sheet { max-width: 520px; }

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

  .head-sub { font-size: var(--text-sm); font-variant-numeric: tabular-nums; }

  .sheet-body {
    padding: var(--space-4) var(--space-5);
    overflow-y: auto;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .profile-bar {
    display: flex;
    align-items: flex-end;
    gap: var(--space-2);
  }

  .profile-bar .grow { flex: 1 1 auto; min-width: 0; }
  .profile-bar .copies { width: 84px; flex: none; }
  .profile-bar .btn.icon { height: 40px; width: 40px; flex: none; }

  .transport-note {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    font-size: var(--text-xs);
    color: var(--fg-muted);
  }

  .badge.ok { background: var(--success-soft); color: var(--success-strong); }
  .badge.info { background: var(--info-soft); color: var(--info-strong); }
  .transport-note code { font-family: var(--font-mono); font-size: 11px; }

  .paper-wrap {
    display: flex;
    justify-content: center;
    padding: var(--space-3) var(--space-2);
    background: var(--muted);
    border-radius: var(--radius-lg);
  }

  .paper {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    flex: none;
    padding: 4mm 1.5mm;
    background: #fff;
    box-shadow: var(--shadow-card);
    border-radius: 2px;
  }

  .sheet-foot {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-2);
    padding: var(--space-4) var(--space-5);
    border-top: 1px solid var(--border);
  }

  .job-error {
    margin-right: auto;
    font-size: var(--text-xs);
    color: var(--danger-strong);
  }
</style>
