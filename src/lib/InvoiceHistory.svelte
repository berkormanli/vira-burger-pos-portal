<script>
    import {
        FileText,
        ExternalLink,
        Trash2,
        Calendar,
        User,
        DollarSign,
        Search,
        Filter,
    } from "lucide-svelte";

    let { orders = [], onDeleteInvoice } = $props();

    // Keep derived values as plain data, not callable wrappers.
    function buildInvoices() {
        return orders
            .filter((o) => o.invoice_status === "CREATED" && o.invoice_uuid)
            .map((o) => ({
                uuid: o.invoice_uuid,
                url: o.invoice_url,
                orderId: o.id,
                customerName:
                    `${o.client?.name || ""} ${o.client?.surname || ""}`.trim(),
                amount: o.payment?.amount || 0,
                createdAt: o.created_at || o.createdAt,
                status: o.invoice_status,
            }))
            .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
    }

    let invoices = $derived(buildInvoices());

    let searchQuery = $state("");

    function buildFilteredInvoices() {
        if (!searchQuery) return invoices;
        const q = searchQuery.toLowerCase();
        return invoices.filter(
            (inv) =>
                inv.uuid?.toLowerCase().includes(q) ||
                inv.customerName?.toLowerCase().includes(q) ||
                inv.orderId?.toString().includes(q),
        );
    }

    let filteredInvoices = $derived(buildFilteredInvoices());

    function formatCurrency(amount) {
        return new Intl.NumberFormat("tr-TR", {
            style: "currency",
            currency: "TRY",
        }).format(amount);
    }

    function formatDate(dateStr) {
        if (!dateStr) return "-";
        return new Date(dateStr).toLocaleString("tr-TR", {
            day: "2-digit",
            month: "2-digit",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
        });
    }
</script>

<section class="invoice-history">
    <div class="section-header">
        <h2><FileText size={24} /> Fatura Geçmişi</h2>
        <span class="invoice-count">{invoices.length} fatura</span>
    </div>

    <!-- Search -->
    <div class="search-bar card">
        <Search size={18} />
        <input
            type="text"
            placeholder="Fatura UUID, müşteri adı veya sipariş no..."
            bind:value={searchQuery}
        />
    </div>

    <!-- Invoice List -->
    <div class="invoice-list">
        {#each filteredInvoices as invoice (invoice.uuid)}
            <div class="invoice-card card">
                <div class="invoice-main">
                    <div class="invoice-icon">
                        <FileText size={24} />
                    </div>

                    <div class="invoice-details">
                        <div class="invoice-header">
                            <span class="invoice-id"
                                >Sipariş #{invoice.orderId}</span
                            >
                            <span class="badge badge-success">Oluşturuldu</span>
                        </div>

                        <div class="invoice-meta">
                            <span class="meta-item">
                                <User size={14} />
                                {invoice.customerName || "İsimsiz Müşteri"}
                            </span>
                            <span class="meta-item">
                                <Calendar size={14} />
                                {formatDate(invoice.createdAt)}
                            </span>
                            <span class="meta-item amount">
                                <DollarSign size={14} />
                                {formatCurrency(invoice.amount)}
                            </span>
                        </div>

                        <div class="invoice-uuid">
                            {invoice.uuid}
                        </div>
                    </div>
                </div>

                <div class="invoice-actions">
                    {#if invoice.url}
                        <a
                            href={invoice.url}
                            target="_blank"
                            class="btn btn-primary btn-sm"
                        >
                            <ExternalLink size={14} />
                            Görüntüle
                        </a>
                    {/if}
                    {#if onDeleteInvoice}
                        <button
                            class="btn btn-error btn-sm"
                            onclick={() =>
                                onDeleteInvoice(invoice.uuid, invoice.orderId)}
                        >
                            <Trash2 size={14} />
                            Sil
                        </button>
                    {/if}
                </div>
            </div>
        {:else}
            <div class="empty-state card">
                <FileText size={48} strokeWidth={1} />
                <p>Henüz oluşturulmuş fatura bulunmuyor</p>
            </div>
        {/each}
    </div>
</section>

<style>
    .invoice-history {
        padding: var(--space-md) 0;
    }

    .section-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        margin-bottom: var(--space-lg);
    }

    .section-header h2 {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        font-size: var(--font-size-xl);
    }

    .invoice-count {
        color: var(--color-text-muted);
        font-size: var(--font-size-sm);
    }

    .search-bar {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        padding: var(--space-sm) var(--space-md);
        margin-bottom: var(--space-lg);
    }

    .search-bar input {
        flex: 1;
        border: none;
        background: transparent;
        font-size: var(--font-size-sm);
        color: var(--color-text);
        outline: none;
    }

    .search-bar input::placeholder {
        color: var(--color-text-muted);
    }

    .invoice-list {
        display: flex;
        flex-direction: column;
        gap: var(--space-md);
    }

    .invoice-card {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: var(--space-md);
        transition: transform var(--transition-fast);
    }

    .invoice-card:hover {
        transform: translateX(4px);
    }

    .invoice-main {
        display: flex;
        align-items: flex-start;
        gap: var(--space-md);
        flex: 1;
    }

    .invoice-icon {
        width: 48px;
        height: 48px;
        border-radius: var(--radius-md);
        background: linear-gradient(135deg, var(--color-primary), #ff9f6b);
        display: flex;
        align-items: center;
        justify-content: center;
        color: white;
        flex-shrink: 0;
    }

    .invoice-details {
        flex: 1;
    }

    .invoice-header {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        margin-bottom: var(--space-xs);
    }

    .invoice-id {
        font-weight: 600;
        font-size: var(--font-size-md);
    }

    .invoice-meta {
        display: flex;
        flex-wrap: wrap;
        gap: var(--space-md);
        margin-bottom: var(--space-xs);
    }

    .meta-item {
        display: flex;
        align-items: center;
        gap: var(--space-xs);
        font-size: var(--font-size-sm);
        color: var(--color-text-muted);
    }

    .meta-item.amount {
        color: var(--color-success);
        font-weight: 600;
    }

    .invoice-uuid {
        font-family: monospace;
        font-size: var(--font-size-xs);
        color: var(--color-text-muted);
        opacity: 0.7;
    }

    .invoice-actions {
        display: flex;
        gap: var(--space-sm);
        flex-shrink: 0;
    }

    .btn-sm {
        font-size: var(--font-size-xs);
        padding: var(--space-xs) var(--space-sm);
        gap: var(--space-xs);
    }

    .btn-error {
        background: var(--color-error);
        color: white;
    }

    .btn-error:hover {
        background: #e04040;
    }

    .empty-state {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        padding: var(--space-2xl);
        color: var(--color-text-muted);
        gap: var(--space-md);
        text-align: center;
    }
</style>
