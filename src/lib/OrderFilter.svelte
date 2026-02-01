<script>
    import { Search, X, Filter, Calendar } from "lucide-svelte";

    let {
        searchQuery = "",
        statusFilter = "all",
        invoiceFilter = "all",
        dateFilter = "all",
        onSearchChange,
        onStatusChange,
        onInvoiceChange,
        onDateChange,
        onClear,
    } = $props();

    const statusOptions = [
        { value: "all", label: "Tüm Durumlar" },
        { value: "PREPARING", label: "Hazırlanıyor" },
        { value: "PREPARED", label: "Hazır" },
        { value: "DELIVERED", label: "Teslim Edildi" },
        { value: "CANCELLED", label: "İptal" },
    ];

    const invoiceOptions = [
        { value: "all", label: "Tüm Faturalar" },
        { value: "PENDING", label: "Bekliyor" },
        { value: "CREATED", label: "Oluşturuldu" },
        { value: "FAILED", label: "Başarısız" },
    ];

    const dateOptions = [
        { value: "all", label: "Tüm Tarihler" },
        { value: "today", label: "Bugün" },
        { value: "week", label: "Bu Hafta" },
        { value: "month", label: "Bu Ay" },
    ];

    let hasFilters = $derived(
        searchQuery ||
            statusFilter !== "all" ||
            invoiceFilter !== "all" ||
            dateFilter !== "all",
    );
</script>

<div class="filter-bar card">
    <div class="search-box">
        <Search size={18} class="search-icon" />
        <input
            type="text"
            placeholder="Müşteri adı veya sipariş no..."
            value={searchQuery}
            oninput={(e) => onSearchChange(e.target.value)}
        />
        {#if searchQuery}
            <button class="clear-btn" onclick={() => onSearchChange("")}>
                <X size={16} />
            </button>
        {/if}
    </div>

    <div class="filter-group">
        <Filter size={16} />
        <select
            value={statusFilter}
            onchange={(e) => onStatusChange(e.target.value)}
        >
            {#each statusOptions as opt}
                <option value={opt.value}>{opt.label}</option>
            {/each}
        </select>
    </div>

    <div class="filter-group">
        <select
            value={invoiceFilter}
            onchange={(e) => onInvoiceChange(e.target.value)}
        >
            {#each invoiceOptions as opt}
                <option value={opt.value}>{opt.label}</option>
            {/each}
        </select>
    </div>

    <div class="filter-group">
        <Calendar size={16} />
        <select
            value={dateFilter}
            onchange={(e) => onDateChange(e.target.value)}
        >
            {#each dateOptions as opt}
                <option value={opt.value}>{opt.label}</option>
            {/each}
        </select>
    </div>

    {#if hasFilters}
        <button class="btn btn-secondary clear-all" onclick={onClear}>
            <X size={14} />
            Temizle
        </button>
    {/if}
</div>

<style>
    .filter-bar {
        display: flex;
        align-items: center;
        gap: var(--space-md);
        padding: var(--space-md);
        margin-bottom: var(--space-lg);
        flex-wrap: wrap;
    }

    .search-box {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        flex: 1;
        min-width: 200px;
        background: var(--color-surface-light);
        border-radius: var(--radius-md);
        padding: var(--space-sm) var(--space-md);
        border: 1px solid var(--color-border);
        transition: border-color var(--transition-fast);
    }

    .search-box:focus-within {
        border-color: var(--color-primary);
    }

    .search-box input {
        flex: 1;
        border: none;
        background: transparent;
        font-size: var(--font-size-sm);
        color: var(--color-text);
        outline: none;
    }

    .search-box input::placeholder {
        color: var(--color-text-muted);
    }

    :global(.search-icon) {
        color: var(--color-text-muted);
        flex-shrink: 0;
    }

    .clear-btn {
        display: flex;
        align-items: center;
        justify-content: center;
        background: none;
        border: none;
        color: var(--color-text-muted);
        cursor: pointer;
        padding: var(--space-xs);
        border-radius: var(--radius-sm);
    }

    .clear-btn:hover {
        color: var(--color-text);
        background: var(--color-border);
    }

    .filter-group {
        display: flex;
        align-items: center;
        gap: var(--space-xs);
        color: var(--color-text-muted);
    }

    .filter-group select {
        padding: var(--space-sm) var(--space-md);
        border: 1px solid var(--color-border);
        border-radius: var(--radius-md);
        background: var(--color-surface-light);
        color: var(--color-text);
        font-size: var(--font-size-sm);
        cursor: pointer;
        outline: none;
        transition: border-color var(--transition-fast);
    }

    .filter-group select:focus {
        border-color: var(--color-primary);
    }

    .clear-all {
        gap: var(--space-xs);
        font-size: var(--font-size-xs);
        padding: var(--space-xs) var(--space-sm);
    }
</style>
