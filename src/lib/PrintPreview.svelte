<script>
    import { X, Printer } from "lucide-svelte";
    import {
        getAddressLine,
        getAddressSubline,
        getDeliveryTypeLabel,
        getPaymentMethodLabel,
    } from "./order-meta.js";

    let { order, onClose, onConfirmPrint } = $props();
    let isPrinting = $state(false);
    let printError = $state(null);

    function formatCurrency(amount) {
        return new Intl.NumberFormat("tr-TR", {
            style: "currency",
            currency: "TRY",
        }).format(amount);
    }

    function formatDate(dateStr) {
        if (!dateStr) return "-";
        return new Date(dateStr).toLocaleString("tr-TR");
    }

    function handlePrint() {
        window.print();

        // Also notify backend if needed (optional feedback loop)
        if (onConfirmPrint) {
            onConfirmPrint(order.id);
        }
    }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<div class="modal-overlay" onclick={onClose}>
    <div class="modal-content card" onclick={(e) => e.stopPropagation()}>
        <div class="modal-header">
            <h2>Yazdırma Önizleme</h2>
            <button class="btn btn-icon btn-secondary" onclick={onClose}>
                <X size={20} />
            </button>
        </div>

        <div class="modal-body">
            <div class="receipt-preview-on-screen">
                <div class="receipt-header">
                    <h3>VIRA BURGER</h3>
                    <p>Millet Mah. Derya Cad.</p>
                    <p>Yıldırım / BURSA</p>
                    <p>Tel: 0224 360 50 50</p>
                </div>

                <div class="receipt-info">
                    <div class="row">
                        <span>Tarih:</span>
                        <span>{formatDate(order.created_at)}</span>
                    </div>
                    <div class="row">
                        <span>Sipariş No:</span>
                        <span>#{order.id}</span>
                    </div>
                    <div class="row">
                        <span>Müşteri:</span>
                        <span>{order.client?.name} {order.client?.surname}</span
                        >
                    </div>
                    {#if order.delivery?.address}
                        <div class="row address">
                            <span>Adres:</span>
                            <span>
                                {getAddressLine(order.delivery.address)}
                                <br />
                                <small
                                    >{getAddressSubline(
                                        order.delivery.address,
                                    )}</small
                                >
                            </span>
                        </div>
                    {/if}
                    <div class="row">
                        <span>Teslimat:</span>
                        <span>{getDeliveryTypeLabel(order)}</span>
                    </div>
                    <div class="row">
                        <span>Ödeme:</span>
                        <span>{getPaymentMethodLabel(order)}</span>
                    </div>
                </div>

                <div class="receipt-items">
                    {#each order.products || [] as product, index (`preview-${product.name}-${index}`)}
                        {@const qty = product.count || product.quantity || 1}
                        <div class="item">
                            <span class="qty">{qty}x</span>
                            <span class="name">
                                {product.name}
                                {#if product.option}
                                    <small>({product.option})</small>
                                {/if}
                            </span>
                            <span class="price">
                                {formatCurrency(product.price * qty)}
                            </span>
                        </div>
                    {/each}
                </div>

                <div class="receipt-total">
                    <div class="row subtotal">
                        <span>Toplam:</span>
                        <span>{formatCurrency(order.payment?.amount || 0)}</span
                        >
                    </div>
                </div>

                <div class="receipt-footer">
                    <p>Afiyet Olsun!</p>
                    <p>Bizi tercih ettiğiniz için teşekkürler.</p>
                </div>
            </div>
        </div>

        <div class="modal-footer">
            {#if printError}
                <div class="print-error">{printError}</div>
            {/if}
            <button
                class="btn btn-secondary"
                onclick={onClose}
                disabled={isPrinting}
            >
                İptal
            </button>
            <button
                class="btn btn-primary"
                onclick={handlePrint}
                disabled={isPrinting}
            >
                {#if isPrinting}
                    Yazdırılıyor...
                {:else}
                    <Printer size={16} />
                    Yazdır
                {/if}
            </button>
        </div>
    </div>
</div>

<!-- HIDDEN THERMAL RECEIPT FOR PRINTING -->
<div id="thermal-print-receipt">
    <div class="receipt-center">
        <div class="receipt-title">VIRA BURGER</div>
        <div class="receipt-address">
            Millet Mah. Derya Cad.<br />
            Yıldırım / BURSA<br />
            Tel: 0224 360 50 50
        </div>
    </div>

    <hr class="receipt-dashed" />

    <div class="receipt-meta">
        <div class="receipt-meta-row">
            <span>Sipariş: #{order.id}</span>
            <span>T: {order.table || "-"}</span>
        </div>
        <div class="receipt-meta-row">
            <span>{formatDate(order.created_at)}</span>
        </div>
        <div>Müşteri: {order.client?.name} {order.client?.surname}</div>
        <div>Teslimat: {getDeliveryTypeLabel(order)}</div>
        <div>Ödeme: {getPaymentMethodLabel(order)}</div>
        {#if order.delivery?.address}
            <div>Adres: {getAddressLine(order.delivery.address)}</div>
            <div>{getAddressSubline(order.delivery.address)}</div>
        {/if}
    </div>

    <hr class="receipt-dashed" />

    <table class="receipt-table">
        <tbody>
            {#each order.products || [] as product, index (`thermal-${product.name}-${index}`)}
                {@const qty = product.count || product.quantity || 1}
                <tr>
                    <td class="col-qty">{qty}x</td>
                    <td class="col-name">
                        {product.name}
                        {#if product.option}
                            <br /><small>({product.option})</small>
                        {/if}
                    </td>
                    <td class="col-price">
                        {formatCurrency(product.price * qty)}
                    </td>
                </tr>
            {/each}
        </tbody>
    </table>

    <hr class="receipt-dashed" />

    <table class="receipt-totals">
        <tbody>
            <tr class="grand-total">
                <td>TOPLAM</td>
                <td class="total-value"
                    >{formatCurrency(order.payment?.amount || 0)}</td
                >
            </tr>
        </tbody>
    </table>

    <hr class="receipt-dashed" />

    <div class="receipt-footer">
        Afiyet Olsun!<br />
        Bizi tercih ettiğiniz için teşekkürler!<br /><br />
        www.viraburger.com
    </div>

    <div class="receipt-order-id">VIRA-{order.id}</div>
</div>

<style>
    /* Screen Styles */
    .modal-overlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.7);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
        animation: fadeIn 0.2s ease-out;
        padding: var(--space-md);
    }

    .modal-content {
        width: 100%;
        max-width: 400px;
        max-height: 90vh;
        display: flex;
        flex-direction: column;
        animation: slideIn 0.3s ease-out;
    }

    .modal-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: var(--space-md);
        border-bottom: 1px solid var(--color-border);
    }

    .modal-body {
        padding: var(--space-lg);
        background: #f8f9fa;
        overflow-y: auto;
        display: flex;
        justify-content: center;
    }

    .receipt-preview-on-screen {
        background: white;
        padding: var(--space-md);
        width: 100%;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
        font-family: "Courier New", Courier, monospace;
        font-size: 14px;
        color: black;
        border: 1px dashed #ccc;
    }

    .receipt-header {
        text-align: center;
        margin-bottom: var(--space-md);
        padding-bottom: var(--space-sm);
        border-bottom: 1px dashed black;
    }

    .receipt-header h3 {
        font-size: 18px;
        font-weight: bold;
        margin-bottom: var(--space-xs);
    }

    .receipt-info {
        display: flex;
        flex-direction: column;
        gap: 4px;
        margin-bottom: var(--space-md);
        padding-bottom: var(--space-sm);
        border-bottom: 1px dashed black;
    }

    .row {
        display: flex;
        justify-content: space-between;
    }

    .row.address {
        flex-direction: column;
        gap: 2px;
        margin-top: 4px;
    }

    .receipt-items {
        display: flex;
        flex-direction: column;
        gap: 8px;
        margin-bottom: var(--space-md);
        padding-bottom: var(--space-sm);
        border-bottom: 1px dashed black;
    }

    .item {
        display: flex;
        align-items: flex-start;
        gap: 8px;
    }

    .item .qty {
        font-weight: bold;
        min-width: 24px;
    }

    .item .name {
        flex: 1;
        display: flex;
        flex-direction: column;
    }

    .item .name small {
        font-size: 12px;
        color: #666;
    }

    .receipt-total {
        margin-bottom: var(--space-md);
        padding-bottom: var(--space-sm);
        border-bottom: 1px dashed black;
    }

    .row.subtotal {
        font-weight: bold;
        font-size: 16px;
    }

    .receipt-footer {
        text-align: center;
        font-size: 12px;
        color: #444;
    }

    .modal-footer {
        padding: var(--space-md);
        border-top: 1px solid var(--color-border);
        display: flex;
        gap: var(--space-sm);
    }

    .modal-footer button:disabled {
        opacity: 0.6;
        cursor: not-allowed;
    }

    .print-error {
        width: 100%;
        padding: var(--space-sm);
        background: #fee;
        color: #c00;
        border-radius: var(--radius-sm);
        font-size: 13px;
        margin-bottom: var(--space-sm);
    }

    /* Print Specific Hidden Div */
    #thermal-print-receipt {
        display: none;
    }

    /* Print Styles */
    @page {
        margin: 0;
    }

    @media print {
        /* Hide everything */
        :global(body) * {
            visibility: hidden !important;
        }

        :global(html),
        :global(body) {
            margin: 0;
            padding: 0;
            width: 80mm;
            background: #fff;
        }

        /* Show only the thermal receipt */
        #thermal-print-receipt,
        #thermal-print-receipt * {
            visibility: visible !important;
        }

        #thermal-print-receipt {
            display: block !important;
            position: absolute;
            top: 0;
            left: 0;
            width: 80mm;
            box-sizing: border-box;
            padding: 0 4mm;
            font-family: "Courier New", Courier, monospace;
            font-size: 12px;
            line-height: 1.4;
            color: #000;
            background: #fff;
        }

        .receipt-center {
            text-align: center;
        }
        .receipt-title {
            font-size: 16px;
            font-weight: bold;
            margin-bottom: 2px;
        }
        .receipt-address {
            font-size: 11px;
            margin-bottom: 6px;
        }
        .receipt-dashed {
            border: none;
            border-top: 1px dashed #000;
            margin: 6px 0;
        }
        .receipt-meta {
            font-size: 11px;
        }
        .receipt-meta-row {
            display: flex;
            justify-content: space-between;
        }
        .receipt-table {
            width: 100%;
            border-collapse: collapse;
        }
        .receipt-table td {
            padding: 2px 0;
            vertical-align: top;
        }
        .receipt-table .col-qty {
            width: 24px;
        }
        .receipt-table .col-price {
            text-align: right;
            white-space: nowrap;
        }
        .receipt-totals {
            width: 100%;
        }
        .receipt-totals .total-value {
            text-align: right;
        }
        .receipt-totals .grand-total td {
            font-weight: bold;
            font-size: 14px;
            padding-top: 4px;
            border-top: 1px dashed #000;
        }
        .receipt-footer {
            text-align: center;
            font-size: 11px;
            margin-top: 4px;
        }
        .receipt-order-id {
            text-align: center;
            font-size: 10px;
            color: #555;
            margin-top: 8px;
        }
    }

    @keyframes fadeIn {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }

    @keyframes slideIn {
        from {
            transform: translateY(-20px);
            opacity: 0;
        }
        to {
            transform: translateY(0);
            opacity: 1;
        }
    }
</style>
