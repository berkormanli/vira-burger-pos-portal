<script>
    import { X, Printer } from "lucide-svelte";

    let { order, onClose, onConfirmPrint } = $props();
    let isPrinting = $state(false);
    let printError = $state(null);

    const PRINTBRIDGE_URL = "http://localhost:9100";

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

    async function printToPrintBridge() {
        isPrinting = true;
        printError = null;

        // Build PrintBridge template payload
        const items = (order.products || []).map((p) => ({
            name: p.name,
            quantity: p.count || p.quantity || 1,
            unit_price_try: p.price,
            total_price_try: (p.count || p.quantity || 1) * p.price,
        }));

        const subtotal = items.reduce((sum, i) => sum + i.total_price_try, 0);

        const payload = {
            platform: "Getir Yemek",
            merchant: {
                name: "Vira Burger",
                district: order.delivery?.address?.district || "",
                neighborhood: "",
            },
            order: {
                order_time:
                    order.createdAt ||
                    order.created_at ||
                    new Date().toISOString(),
                order_type: "Food delivery",
            },
            customer: {
                name: `${order.client?.name || ""} ${order.client?.surname || ""}`.trim(),
                address: {
                    neighborhood: "",
                    street_address:
                        order.delivery?.address?.address ||
                        order.delivery?.address?.addressLine ||
                        "",
                    floor: order.delivery?.address?.floor || "",
                    apartment: order.delivery?.address?.aptNo || "",
                    district: order.delivery?.address?.district || "",
                    city: order.delivery?.address?.city || "",
                    description: order.delivery?.address?.description || "",
                },
                phone:
                    order.client?.clientPhoneNumber ||
                    order.client?.contactPhoneNumber ||
                    "",
            },
            items,
            totals: {
                subtotal_try: subtotal,
                delivery_fee_try: 0,
                vat: { included: true },
                total_try: order.payment?.amount || subtotal,
            },
            payment: {
                method:
                    order.payment?.method || order.paymentMethod || "Online",
                note: "",
            },
            notes: {
                customer_note: order.note || "",
            },
        };

        try {
            const response = await fetch(`${PRINTBRIDGE_URL}/print/template`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(payload),
            });

            if (!response.ok) {
                throw new Error(`PrintBridge error: ${response.status}`);
            }

            // Also notify backend
            if (onConfirmPrint) {
                onConfirmPrint(order.id);
            }
            onClose();
        } catch (err) {
            console.error("Print failed:", err);
            printError =
                err.message ||
                "Yazıcıya bağlanılamadı. PrintBridge çalışıyor mu?";
        } finally {
            isPrinting = false;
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
            <div class="receipt-preview">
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
                                {order.delivery.address.details}
                                {order.delivery.address.district}/{order
                                    .delivery.address.city}
                            </span>
                        </div>
                    {/if}
                </div>

                <div class="receipt-items">
                    {#each order.products as product}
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
                onclick={printToPrintBridge}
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

<style>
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
        max-width: 400px; /* Narrower for receipt feel */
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
        background: #f8f9fa; /* Light gray background */
        overflow-y: auto;
        display: flex;
        justify-content: center;
    }

    .receipt-preview {
        background: white;
        padding: var(--space-md);
        width: 100%;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.05);
        font-family: "Courier New", Courier, monospace; /* Receipt font */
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
