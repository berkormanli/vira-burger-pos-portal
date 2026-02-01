<script>
    import {
        X,
        User,
        MapPin,
        Phone,
        CreditCard,
        Package,
        Clock,
        FileText,
        Printer,
        ExternalLink,
        Trash2,
        CheckCircle,
    } from "lucide-svelte";

    let {
        order,
        onClose,
        onGenerateInvoice,
        onPrint,
        onDeleteInvoice,
        onUpdateStatus,
    } = $props();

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

    function getStatusBadge(status) {
        const map = {
            PREPARING: { class: "badge-warning", text: "Hazırlanıyor" },
            PREPARED: { class: "badge-info", text: "Hazır" },
            DELIVERED: { class: "badge-success", text: "Teslim Edildi" },
            CANCELLED: { class: "badge-error", text: "İptal" },
        };
        return map[status] || { class: "badge-info", text: status };
    }

    function getInvoiceBadge(status) {
        const map = {
            PENDING: { class: "badge-warning", text: "Bekliyor" },
            CREATED: { class: "badge-success", text: "Oluşturuldu" },
            FAILED: { class: "badge-error", text: "Başarısız" },
        };
        return map[status] || { class: "badge-info", text: status || "Yok" };
    }
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<div class="modal-overlay" onclick={onClose}>
    <div class="modal-content card" onclick={(e) => e.stopPropagation()}>
        <div class="modal-header">
            <div class="header-left">
                <h2>Sipariş #{order.id}</h2>
                <span class="badge {getStatusBadge(order.status).class}">
                    {getStatusBadge(order.status).text}
                </span>
            </div>
            <button class="btn btn-icon btn-secondary" onclick={onClose}>
                <X size={20} />
            </button>
        </div>

        <div class="modal-body">
            <!-- Customer Info -->
            <section class="detail-section">
                <h3><User size={18} /> Müşteri Bilgileri</h3>
                <div class="info-grid">
                    <div class="info-item">
                        <span class="label">Ad Soyad</span>
                        <span class="value">
                            {order.client?.name || ""}
                            {order.client?.surname || ""}
                        </span>
                    </div>
                    {#if order.client?.phoneNumber}
                        <div class="info-item">
                            <span class="label"
                                ><Phone size={14} /> Telefon</span
                            >
                            <span class="value">{order.client.phoneNumber}</span
                            >
                        </div>
                    {/if}
                </div>
            </section>

            <!-- Delivery Address -->
            {#if order.delivery?.address}
                <section class="detail-section">
                    <h3><MapPin size={18} /> Teslimat Adresi</h3>
                    <div class="address-box">
                        <p class="address-line">
                            {order.delivery.address.details || ""}
                        </p>
                        <p class="address-sub">
                            {order.delivery.address.district || ""}
                            {order.delivery.address.city
                                ? `, ${order.delivery.address.city}`
                                : ""}
                        </p>
                    </div>
                </section>
            {/if}

            <!-- Products -->
            <section class="detail-section">
                <h3><Package size={18} /> Ürünler</h3>
                <div class="products-list">
                    {#each order.products || [] as product, i}
                        {@const qty = product.count || product.quantity || 1}
                        <div class="product-item">
                            <div class="product-info">
                                <span class="product-qty">{qty}x</span>
                                <span class="product-name">
                                    {product.name}
                                    {#if product.option}
                                        <span class="product-option"
                                            >({product.option})</span
                                        >
                                    {/if}
                                </span>
                            </div>
                            <span class="product-price"
                                >{formatCurrency(product.price * qty)}</span
                            >
                        </div>
                    {:else}
                        <p class="no-products">Ürün bilgisi bulunamadı</p>
                    {/each}
                </div>
            </section>

            <!-- Payment -->
            <section class="detail-section">
                <h3><CreditCard size={18} /> Ödeme</h3>
                <div class="payment-summary">
                    <div class="payment-row">
                        <span>Ödeme Yöntemi</span>
                        <span class="payment-method"
                            >{order.payment?.method || "Belirtilmemiş"}</span
                        >
                    </div>
                    <div class="payment-row total">
                        <span>Toplam</span>
                        <span class="total-amount"
                            >{formatCurrency(order.payment?.amount || 0)}</span
                        >
                    </div>
                </div>
            </section>

            <!-- Invoice Status -->
            <section class="detail-section">
                <h3><FileText size={18} /> Fatura Durumu</h3>
                <div class="invoice-info">
                    <span
                        class="badge {getInvoiceBadge(order.invoice_status)
                            .class}"
                    >
                        {getInvoiceBadge(order.invoice_status).text}
                    </span>
                    {#if order.invoice_uuid}
                        <span class="invoice-uuid">{order.invoice_uuid}</span>
                    {/if}
                </div>
            </section>

            <!-- Order Time -->
            {#if order.created_at}
                <section class="detail-section">
                    <h3><Clock size={18} /> Sipariş Zamanı</h3>
                    <p class="order-time">{formatDate(order.created_at)}</p>
                </section>
            {/if}
        </div>

        <div class="modal-footer">
            {#if order.invoice_status !== "CREATED"}
                <button
                    class="btn btn-primary"
                    onclick={() => {
                        onGenerateInvoice(order.id);
                        onClose();
                    }}
                >
                    <FileText size={16} />
                    Fatura Oluştur
                </button>
            {:else}
                <a
                    href={order.invoice_url}
                    target="_blank"
                    class="btn btn-success"
                >
                    <ExternalLink size={16} />
                    Faturayı Görüntüle
                </a>
                {#if order.invoice_uuid && onDeleteInvoice}
                    <button
                        class="btn btn-error"
                        onclick={() => {
                            onDeleteInvoice(order.invoice_uuid, order.id);
                            onClose();
                        }}
                    >
                        <Trash2 size={16} />
                        Sil
                    </button>
                {/if}
            {/if}

            <button
                class="btn btn-secondary"
                onclick={() => {
                    onPrint(order.id);
                    onClose();
                }}
            >
                <Printer size={16} />
                Yazdır
            </button>
        </div>

        {#if onUpdateStatus && order.status !== "DELIVERED" && order.status !== "CANCELLED"}
            <div class="modal-actions">
                {#if order.status === "PREPARING"}
                    <button
                        class="btn btn-info"
                        onclick={() => {
                            onUpdateStatus(order.id, "PREPARED");
                            onClose();
                        }}
                    >
                        <CheckCircle size={16} />
                        Siparişi Hazırla
                    </button>
                {:else if order.status === "PREPARED"}
                    <button
                        class="btn btn-success"
                        onclick={() => {
                            onUpdateStatus(order.id, "DELIVERED");
                            onClose();
                        }}
                    >
                        <CheckCircle size={16} />
                        Teslim Et
                    </button>
                {/if}
                <button
                    class="btn btn-secondary"
                    onclick={() => {
                        if (
                            confirm(
                                "Siparişi iptal etmek istediğinize emin misiniz?",
                            )
                        ) {
                            onUpdateStatus(order.id, "CANCELLED");
                            onClose();
                        }
                    }}
                    title="İptal Et"
                >
                    <Trash2 size={16} />
                    İptal
                </button>
            </div>
        {/if}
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

    @keyframes fadeIn {
        from {
            opacity: 0;
        }
        to {
            opacity: 1;
        }
    }

    .modal-content {
        width: 100%;
        max-width: 600px;
        max-height: 90vh;
        overflow-y: auto;
        animation: slideIn 0.3s ease-out;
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

    .modal-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding-bottom: var(--space-md);
        border-bottom: 1px solid var(--color-border);
        margin-bottom: var(--space-lg);
    }

    .header-left {
        display: flex;
        align-items: center;
        gap: var(--space-md);
    }

    .header-left h2 {
        font-size: var(--font-size-xl);
        color: var(--color-primary);
    }

    .modal-body {
        display: flex;
        flex-direction: column;
        gap: var(--space-lg);
    }

    .detail-section h3 {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        font-size: var(--font-size-md);
        margin-bottom: var(--space-sm);
        color: var(--color-text-muted);
    }

    .info-grid {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: var(--space-md);
    }

    .info-item .label {
        display: flex;
        align-items: center;
        gap: var(--space-xs);
        font-size: var(--font-size-xs);
        color: var(--color-text-muted);
        margin-bottom: var(--space-xs);
    }

    .info-item .value {
        font-weight: 500;
    }

    .address-box {
        background: var(--color-surface-light);
        padding: var(--space-md);
        border-radius: var(--radius-md);
    }

    .address-line {
        font-weight: 500;
    }

    .address-sub {
        font-size: var(--font-size-sm);
        color: var(--color-text-muted);
    }

    .products-list {
        display: flex;
        flex-direction: column;
        gap: var(--space-sm);
    }

    .product-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: var(--space-sm) var(--space-md);
        background: var(--color-surface-light);
        border-radius: var(--radius-sm);
    }

    .product-info {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
    }

    .product-qty {
        font-weight: 700;
        color: var(--color-primary);
        min-width: 30px;
    }

    .product-name {
        font-weight: 500;
    }

    .product-option {
        color: var(--color-text-muted);
        font-size: var(--font-size-sm);
    }

    .product-price {
        font-weight: 600;
        color: var(--color-success);
    }

    .no-products {
        color: var(--color-text-muted);
        font-style: italic;
    }

    .payment-summary {
        background: var(--color-surface-light);
        padding: var(--space-md);
        border-radius: var(--radius-md);
    }

    .payment-row {
        display: flex;
        justify-content: space-between;
        padding: var(--space-xs) 0;
    }

    .payment-row.total {
        border-top: 1px solid var(--color-border);
        margin-top: var(--space-sm);
        padding-top: var(--space-sm);
    }

    .payment-method {
        font-weight: 500;
    }

    .total-amount {
        font-size: var(--font-size-lg);
        font-weight: 700;
        color: var(--color-success);
    }

    .invoice-info {
        display: flex;
        align-items: center;
        gap: var(--space-md);
    }

    .invoice-uuid {
        font-family: monospace;
        font-size: var(--font-size-xs);
        color: var(--color-text-muted);
    }

    .order-time {
        font-weight: 500;
    }

    .modal-footer {
        display: flex;
        gap: var(--space-sm);
        margin-top: var(--space-lg);
        padding-top: var(--space-md);
        border-top: 1px solid var(--color-border);
    }

    .modal-footer .btn {
        flex: 1;
        justify-content: center;
    }

    .btn-error {
        background: var(--color-error);
        color: white;
    }

    .btn-error:hover {
        background: #e04040;
    }

    .modal-actions {
        display: flex;
        gap: var(--space-sm);
        padding: var(--space-md);
        background: var(--color-surface-light);
        border-top: 1px solid var(--color-border);
    }

    .modal-actions .btn {
        flex: 1;
        justify-content: center;
    }
</style>
