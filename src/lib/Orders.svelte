<script>
    import {
        User,
        FileText,
        Printer,
        ExternalLink,
        ClipboardList,
        Trash2,
        CheckCircle,
        Clock,
        Eye,
    } from "lucide-svelte";

    let {
        orders = [],
        onGenerateInvoice,
        onPrint,
        onDeleteInvoice,
        onSelectOrder,
        onUpdateStatus,
    } = $props();

    // Separate active and completed orders
    let activeOrders = $derived(
        orders.filter(
            (o) => o.status !== "DELIVERED" && o.status !== "CANCELLED",
        ),
    );
    let completedOrders = $derived(
        orders.filter(
            (o) => o.status === "DELIVERED" || o.status === "CANCELLED",
        ),
    );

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

    function formatCurrency(amount) {
        return new Intl.NumberFormat("tr-TR", {
            style: "currency",
            currency: "TRY",
        }).format(amount);
    }
</script>

<section class="orders-section">
    <!-- Active Orders -->
    <div class="section-header">
        <h2><Clock size={24} /> Aktif Siparişler</h2>
        <span class="order-count">{activeOrders.length} sipariş</span>
    </div>

    <div class="orders-grid">
        {#each activeOrders as order (order.id)}
            <div
                class="order-card card animate-fade-in clickable"
                onclick={() => onSelectOrder?.(order)}
            >
                <div class="order-header">
                    <span class="order-id">#{order.id}</span>
                    <span class="badge {getStatusBadge(order.status).class}">
                        {getStatusBadge(order.status).text}
                    </span>
                </div>

                <div class="order-body">
                    <div class="customer-info">
                        <User size={18} class="customer-icon" />
                        <span class="customer-name">
                            {order.client?.name || "Müşteri"}
                            {order.client?.surname || ""}
                        </span>
                    </div>

                    <div class="order-total">
                        <span class="total-label">Toplam</span>
                        <span class="total-amount"
                            >{formatCurrency(order.payment?.amount || 0)}</span
                        >
                    </div>

                    <div class="invoice-status">
                        <span class="invoice-label">Fatura:</span>
                        <span
                            class="badge {getInvoiceBadge(order.invoice_status)
                                .class}"
                        >
                            {getInvoiceBadge(order.invoice_status).text}
                        </span>
                    </div>
                </div>

                <div class="order-actions">
                    {#if order.invoice_status !== "CREATED"}
                        <button
                            class="btn btn-primary action-btn"
                            onclick={() => onGenerateInvoice(order.id)}
                        >
                            <FileText size={16} />
                            Fatura Oluştur
                        </button>
                    {:else}
                        <a
                            href={order.invoice_url}
                            target="_blank"
                            class="btn btn-success action-btn"
                        >
                            <ExternalLink size={16} />
                            Görüntüle
                        </a>
                        {#if order.invoice_uuid && onDeleteInvoice}
                            <button
                                class="btn btn-error action-btn-small"
                                onclick={() =>
                                    onDeleteInvoice(
                                        order.invoice_uuid,
                                        order.id,
                                    )}
                                title="Faturayı Sil"
                            >
                                <Trash2 size={16} />
                            </button>
                        {/if}
                    {/if}
                    <button
                        class="btn btn-secondary action-btn"
                        onclick={(e) => {
                            e.stopPropagation();
                            onPrint(order.id);
                        }}
                    >
                        <Printer size={16} />
                        Yazdır
                    </button>
                </div>

                {#if onUpdateStatus && order.status !== "DELIVERED" && order.status !== "CANCELLED"}
                    <div class="card-footer-actions">
                        {#if order.status === "PREPARING"}
                            <button
                                class="btn btn-info btn-block"
                                onclick={(e) => {
                                    e.stopPropagation();
                                    onUpdateStatus(order.id, "PREPARED");
                                }}
                            >
                                <CheckCircle size={16} />
                                Hazırla
                            </button>
                        {:else if order.status === "PREPARED"}
                            <button
                                class="btn btn-success btn-block"
                                onclick={(e) => {
                                    e.stopPropagation();
                                    onUpdateStatus(order.id, "DELIVERED");
                                }}
                            >
                                <CheckCircle size={16} />
                                Teslim Et
                            </button>
                        {/if}
                        <button
                            class="btn btn-secondary"
                            onclick={(e) => {
                                e.stopPropagation();
                                if (
                                    confirm(
                                        "Siparişi iptal etmek istediğinize emin misiniz?",
                                    )
                                )
                                    onUpdateStatus(order.id, "CANCELLED");
                            }}
                            title="İptal Et"
                        >
                            <Trash2 size={16} />
                        </button>
                    </div>
                {/if}
            </div>
        {:else}
            <div class="empty-state">
                <Clock size={48} strokeWidth={1} />
                <p>Aktif sipariş bulunmuyor</p>
            </div>
        {/each}
    </div>

    <!-- Completed Orders -->
    {#if completedOrders.length > 0}
        <div class="section-header completed-header">
            <h2><CheckCircle size={24} /> Tamamlanan Siparişler</h2>
            <span class="order-count">{completedOrders.length} sipariş</span>
        </div>

        <div class="orders-grid completed-grid">
            {#each completedOrders as order (order.id)}
                <div
                    class="order-card card completed-card animate-fade-in clickable"
                    onclick={() => onSelectOrder?.(order)}
                >
                    <div class="order-header">
                        <span class="order-id">#{order.id}</span>
                        <span
                            class="badge {getStatusBadge(order.status).class}"
                        >
                            {getStatusBadge(order.status).text}
                        </span>
                    </div>

                    <div class="order-body">
                        <div class="customer-info">
                            <User size={18} class="customer-icon" />
                            <span class="customer-name">
                                {order.client?.name || "Müşteri"}
                                {order.client?.surname || ""}
                            </span>
                        </div>

                        <div class="order-total">
                            <span class="total-label">Toplam</span>
                            <span class="total-amount"
                                >{formatCurrency(
                                    order.payment?.amount || 0,
                                )}</span
                            >
                        </div>

                        <div class="invoice-status">
                            <span class="invoice-label">Fatura:</span>
                            <span
                                class="badge {getInvoiceBadge(
                                    order.invoice_status,
                                ).class}"
                            >
                                {getInvoiceBadge(order.invoice_status).text}
                            </span>
                            {#if order.invoice_uuid}
                                <span class="invoice-uuid"
                                    >{order.invoice_uuid.slice(0, 8)}...</span
                                >
                            {/if}
                        </div>
                    </div>

                    <div class="order-actions">
                        {#if order.invoice_status !== "CREATED"}
                            <button
                                class="btn btn-primary action-btn"
                                onclick={() => onGenerateInvoice(order.id)}
                            >
                                <FileText size={16} />
                                Fatura Oluştur
                            </button>
                        {:else}
                            <a
                                href={order.invoice_url}
                                target="_blank"
                                class="btn btn-success action-btn"
                            >
                                <ExternalLink size={16} />
                                Görüntüle
                            </a>
                            {#if order.invoice_uuid && onDeleteInvoice}
                                <button
                                    class="btn btn-error action-btn-small"
                                    onclick={() =>
                                        onDeleteInvoice(
                                            order.invoice_uuid,
                                            order.id,
                                        )}
                                    title="Faturayı Sil"
                                >
                                    <Trash2 size={16} />
                                </button>
                            {/if}
                        {/if}

                        <button
                            class="btn btn-secondary action-btn"
                            onclick={() => onPrint(order.id)}
                        >
                            <Printer size={16} />
                            Yazdır
                        </button>
                    </div>
                </div>
            {/each}
        </div>
    {/if}
</section>

<style>
    .orders-section {
        padding: var(--space-md) 0;
    }

    .section-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: var(--space-lg);
    }

    .section-header h2 {
        font-size: var(--font-size-xl);
        display: flex;
        align-items: center;
        gap: var(--space-sm);
    }

    .completed-header {
        margin-top: var(--space-2xl);
        padding-top: var(--space-lg);
        border-top: 1px solid var(--color-border);
    }

    .completed-header h2 {
        color: var(--color-text-muted);
    }

    .order-count {
        color: var(--color-text-muted);
        font-size: var(--font-size-sm);
    }

    .orders-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(320px, 1fr));
        gap: var(--space-lg);
    }

    .completed-grid {
        opacity: 0.8;
    }

    .order-card {
        display: flex;
        flex-direction: column;
        transition:
            transform var(--transition-fast),
            box-shadow var(--transition-fast);
    }

    .order-card:hover {
        transform: translateY(-4px);
        box-shadow: var(--shadow-lg);
    }

    .completed-card {
        opacity: 0.7;
    }

    .completed-card:hover {
        opacity: 1;
    }

    .clickable {
        cursor: pointer;
    }

    .order-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding-bottom: var(--space-md);
        border-bottom: 1px solid var(--color-border);
        margin-bottom: var(--space-md);
    }

    .order-id {
        font-weight: 600;
        font-size: var(--font-size-lg);
        color: var(--color-primary);
    }

    .order-body {
        flex: 1;
        display: flex;
        flex-direction: column;
        gap: var(--space-md);
    }

    .customer-info {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
    }

    :global(.customer-info .customer-icon) {
        color: var(--color-text-muted);
    }

    .customer-name {
        font-weight: 500;
    }

    .order-total {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: var(--space-sm) var(--space-md);
        background: var(--color-surface-light);
        border-radius: var(--radius-md);
    }

    .total-label {
        color: var(--color-text-muted);
        font-size: var(--font-size-sm);
    }

    .total-amount {
        font-size: var(--font-size-lg);
        font-weight: 700;
        color: var(--color-success);
    }

    .invoice-status {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
    }

    .invoice-label {
        color: var(--color-text-muted);
        font-size: var(--font-size-sm);
    }

    .order-actions {
        display: flex;
        gap: var(--space-sm);
        margin-top: var(--space-lg);
        padding-top: var(--space-md);
        border-top: 1px solid var(--color-border);
    }

    .action-btn {
        flex: 1;
        justify-content: center;
    }

    .action-btn-small {
        flex: 0;
        padding: var(--space-sm);
    }

    .btn-error {
        background: var(--color-error);
        color: white;
    }

    .btn-error:hover {
        background: #e04040;
    }

    .invoice-uuid {
        font-size: var(--font-size-xs);
        color: var(--color-text-muted);
        font-family: monospace;
    }

    .empty-state {
        grid-column: 1 / -1;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: var(--space-2xl);
        color: var(--color-text-muted);
        gap: var(--space-md);
    }
</style>
