<script>
    import { Printer, X } from "lucide-svelte";

    let { tab, partial = false, onClose } = $props();

    function formatCurrency(amount) {
        return new Intl.NumberFormat("tr-TR", {
            style: "currency",
            currency: "TRY",
        }).format(amount || 0);
    }

    function formatDate(value) {
        if (!value) return "-";
        return new Date(value).toLocaleString("tr-TR");
    }

    function handlePrint() {
        window.print();
    }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<div class="modal-overlay" onclick={onClose}>
    <div class="modal-content card" onclick={(event) => event.stopPropagation()}>
        <div class="modal-header">
            <h2>{partial ? "Kısmi Ödeme Fişi" : "Adisyon Fişi"}</h2>
            <button class="btn btn-icon btn-secondary" onclick={onClose}>
                <X size={20} />
            </button>
        </div>

        <div class="modal-body">
            <div class="receipt-preview-on-screen">
                <div class="receipt-header">
                    <h3>VIRA BURGER</h3>
                    <p>{partial ? "Kısmi Ödeme" : "Salon Adisyon"}</p>
                </div>

                <div class="receipt-info">
                    <div><span>Adisyon:</span> <strong>{tab.id}</strong></div>
                    <div><span>Masa:</span> <strong>{tab.table}</strong></div>
                    {#if tab.guestName}
                        <div><span>Müşteri:</span> <strong>{tab.guestName}</strong></div>
                    {/if}
                    <div><span>Açılış:</span> <strong>{formatDate(tab.createdAt)}</strong></div>
                    {#if partial && tab.paidReceiptId}
                        <div><span>Makbuz:</span> <strong>{tab.paidReceiptId}</strong></div>
                    {/if}
                </div>

                <div class="receipt-items">
                    {#each tab.items as item (item.lineId)}
                        <div class="item">
                            <span>{item.quantity}x</span>
                            <div>
                                <strong>{item.name}</strong>
                                {#if item.removedIngredients.length}
                                    <small>Çıkar: {item.removedIngredients.join(", ")}</small>
                                {/if}
                                {#if item.note}
                                    <small>Not: {item.note}</small>
                                {/if}
                            </div>
                            <strong>{formatCurrency(item.price * item.quantity)}</strong>
                        </div>
                    {/each}
                </div>

                {#if tab.note}
                    <p class="general-note">Genel not: {tab.note}</p>
                {/if}

                <div class="receipt-total">
                    <span>{partial ? "KISMİ ÖDEME" : "TOPLAM"}</span>
                    <strong>{formatCurrency(tab.total)}</strong>
                </div>
            </div>
        </div>

        <div class="modal-footer">
            <button class="btn btn-secondary" onclick={onClose}>Kapat</button>
            <button class="btn btn-primary" onclick={handlePrint}>
                <Printer size={16} />
                Yazdır
            </button>
        </div>
    </div>
</div>

<div id="inhouse-thermal-receipt">
    <div class="center">
        <strong>VIRA BURGER</strong><br />
        {partial ? "Kısmi Ödeme" : "Salon Adisyon"}
    </div>
    <hr />
    <div>Adisyon: {tab.id}</div>
    <div>Masa: {tab.table}</div>
    {#if tab.guestName}
        <div>Müşteri: {tab.guestName}</div>
    {/if}
    <div>Açılış: {formatDate(tab.createdAt)}</div>
    {#if partial && tab.paidReceiptId}
        <div>Makbuz: {tab.paidReceiptId}</div>
    {/if}
    <hr />
    {#each tab.items as item (item.lineId)}
        <div class="thermal-line">
            <span>{item.quantity}x {item.name}</span>
            <span>{formatCurrency(item.price * item.quantity)}</span>
        </div>
        {#if item.removedIngredients.length}
            <small>Çıkar: {item.removedIngredients.join(", ")}</small>
        {/if}
        {#if item.note}
            <small>Not: {item.note}</small>
        {/if}
    {/each}
    {#if tab.note}
        <hr />
        <div>Genel not: {tab.note}</div>
    {/if}
    <hr />
    <div class="thermal-line total">
        <strong>{partial ? "KISMİ ÖDEME" : "TOPLAM"}</strong>
        <strong>{formatCurrency(tab.total)}</strong>
    </div>
</div>

<style>
    @page {
        margin: 0;
    }

    .modal-overlay {
        position: fixed;
        inset: 0;
        z-index: 1000;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: var(--space-md);
        background: rgba(0, 0, 0, 0.7);
    }

    .modal-content {
        width: 100%;
        max-width: 460px;
        max-height: 90vh;
        display: flex;
        flex-direction: column;
    }

    .modal-header,
    .modal-footer {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-sm);
        padding: var(--space-md);
    }

    .modal-header {
        border-bottom: 1px solid var(--color-border);
    }

    .modal-footer {
        justify-content: flex-end;
        border-top: 1px solid var(--color-border);
    }

    .modal-body {
        overflow-y: auto;
        padding: var(--space-md);
    }

    .receipt-preview-on-screen {
        display: flex;
        flex-direction: column;
        gap: var(--space-md);
    }

    .receipt-header {
        text-align: center;
    }

    .receipt-info {
        display: flex;
        flex-direction: column;
        gap: 4px;
        font-size: var(--font-size-sm);
    }

    .receipt-info span {
        color: var(--color-text-muted);
    }

    .receipt-items {
        display: flex;
        flex-direction: column;
        gap: var(--space-sm);
        padding: var(--space-md) 0;
        border-top: 1px dashed var(--color-border);
        border-bottom: 1px dashed var(--color-border);
    }

    .item {
        display: grid;
        grid-template-columns: auto 1fr auto;
        gap: var(--space-sm);
        align-items: start;
        font-size: var(--font-size-sm);
    }

    .item div {
        display: flex;
        flex-direction: column;
    }

    .item small,
    .general-note {
        color: var(--color-text-muted);
    }

    .receipt-total {
        display: flex;
        justify-content: space-between;
        font-size: var(--font-size-lg);
    }

    #inhouse-thermal-receipt {
        display: none;
    }

    @media print {
        :global(body *) {
            visibility: hidden;
        }

        :global(html),
        :global(body) {
            margin: 0;
            padding: 0;
            width: 80mm;
            background: #fff;
        }

        #inhouse-thermal-receipt,
        #inhouse-thermal-receipt * {
            visibility: visible;
        }

        #inhouse-thermal-receipt {
            display: block;
            position: absolute;
            top: 0;
            left: 0;
            width: 80mm;
            box-sizing: border-box;
            padding: 0 4mm;
            color: #000;
            background: #fff;
            font-size: 12px;
            line-height: 1.35;
        }

        .center {
            text-align: center;
        }

        .thermal-line {
            display: flex;
            justify-content: space-between;
            gap: 8px;
        }

        small {
            display: block;
        }

        .total {
            font-size: 14px;
        }
    }
</style>
