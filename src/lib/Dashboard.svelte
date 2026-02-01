<script>
    import {
        TrendingUp,
        ShoppingBag,
        DollarSign,
        Clock,
        CheckCircle,
        XCircle,
        FileText,
        Package,
    } from "lucide-svelte";

    let { orders = [] } = $props();

    // Calculate stats from orders
    let stats = $derived(() => {
        const today = new Date();
        today.setHours(0, 0, 0, 0);

        const todayOrders = orders.filter((o) => {
            const orderDate = new Date(o.created_at);
            orderDate.setHours(0, 0, 0, 0);
            return orderDate.getTime() === today.getTime();
        });

        const totalRevenue = orders.reduce(
            (sum, o) => sum + (o.payment?.amount || 0),
            0,
        );
        const todayRevenue = todayOrders.reduce(
            (sum, o) => sum + (o.payment?.amount || 0),
            0,
        );

        const statusCounts = {
            PREPARING: orders.filter((o) => o.status === "PREPARING").length,
            PREPARED: orders.filter((o) => o.status === "PREPARED").length,
            DELIVERED: orders.filter((o) => o.status === "DELIVERED").length,
            CANCELLED: orders.filter((o) => o.status === "CANCELLED").length,
        };

        const invoiceCounts = {
            PENDING: orders.filter(
                (o) => o.invoice_status === "PENDING" || !o.invoice_status,
            ).length,
            CREATED: orders.filter((o) => o.invoice_status === "CREATED")
                .length,
            FAILED: orders.filter((o) => o.invoice_status === "FAILED").length,
        };

        return {
            totalOrders: orders.length,
            todayOrders: todayOrders.length,
            totalRevenue,
            todayRevenue,
            statusCounts,
            invoiceCounts,
            activeOrders: statusCounts.PREPARING + statusCounts.PREPARED,
        };
    });

    function formatCurrency(amount) {
        return new Intl.NumberFormat("tr-TR", {
            style: "currency",
            currency: "TRY",
        }).format(amount);
    }
</script>

<section class="dashboard-section">
    <h2><TrendingUp size={24} /> Dashboard</h2>

    <div class="stats-grid">
        <!-- Today's Orders -->
        <div class="stat-card card">
            <div class="stat-icon today">
                <ShoppingBag size={24} />
            </div>
            <div class="stat-content">
                <span class="stat-value">{stats().todayOrders}</span>
                <span class="stat-label">Bugünkü Siparişler</span>
            </div>
        </div>

        <!-- Today's Revenue -->
        <div class="stat-card card">
            <div class="stat-icon revenue">
                <DollarSign size={24} />
            </div>
            <div class="stat-content">
                <span class="stat-value"
                    >{formatCurrency(stats().todayRevenue)}</span
                >
                <span class="stat-label">Bugünkü Gelir</span>
            </div>
        </div>

        <!-- Active Orders -->
        <div class="stat-card card">
            <div class="stat-icon active">
                <Clock size={24} />
            </div>
            <div class="stat-content">
                <span class="stat-value">{stats().activeOrders}</span>
                <span class="stat-label">Aktif Siparişler</span>
            </div>
        </div>

        <!-- Total Orders -->
        <div class="stat-card card">
            <div class="stat-icon total">
                <Package size={24} />
            </div>
            <div class="stat-content">
                <span class="stat-value">{stats().totalOrders}</span>
                <span class="stat-label">Toplam Sipariş</span>
            </div>
        </div>
    </div>

    <!-- Status Breakdown -->
    <div class="breakdown-section">
        <h3>Sipariş Durumları</h3>
        <div class="breakdown-grid">
            <div class="breakdown-item preparing">
                <Clock size={18} />
                <span class="breakdown-count"
                    >{stats().statusCounts.PREPARING}</span
                >
                <span class="breakdown-label">Hazırlanıyor</span>
            </div>
            <div class="breakdown-item prepared">
                <Package size={18} />
                <span class="breakdown-count"
                    >{stats().statusCounts.PREPARED}</span
                >
                <span class="breakdown-label">Hazır</span>
            </div>
            <div class="breakdown-item delivered">
                <CheckCircle size={18} />
                <span class="breakdown-count"
                    >{stats().statusCounts.DELIVERED}</span
                >
                <span class="breakdown-label">Teslim</span>
            </div>
            <div class="breakdown-item cancelled">
                <XCircle size={18} />
                <span class="breakdown-count"
                    >{stats().statusCounts.CANCELLED}</span
                >
                <span class="breakdown-label">İptal</span>
            </div>
        </div>
    </div>

    <!-- Invoice Breakdown -->
    <div class="breakdown-section">
        <h3>Fatura Durumları</h3>
        <div class="breakdown-grid">
            <div class="breakdown-item pending">
                <Clock size={18} />
                <span class="breakdown-count"
                    >{stats().invoiceCounts.PENDING}</span
                >
                <span class="breakdown-label">Bekliyor</span>
            </div>
            <div class="breakdown-item created">
                <FileText size={18} />
                <span class="breakdown-count"
                    >{stats().invoiceCounts.CREATED}</span
                >
                <span class="breakdown-label">Oluşturuldu</span>
            </div>
            <div class="breakdown-item failed">
                <XCircle size={18} />
                <span class="breakdown-count"
                    >{stats().invoiceCounts.FAILED}</span
                >
                <span class="breakdown-label">Başarısız</span>
            </div>
        </div>
    </div>

    <!-- Total Revenue -->
    <div class="total-revenue card">
        <div class="revenue-header">
            <DollarSign size={20} />
            <span>Toplam Ciro</span>
        </div>
        <span class="revenue-amount"
            >{formatCurrency(stats().totalRevenue)}</span
        >
    </div>
</section>

<style>
    .dashboard-section {
        padding: var(--space-md) 0;
        margin-bottom: var(--space-xl);
    }

    .dashboard-section h2 {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        font-size: var(--font-size-xl);
        margin-bottom: var(--space-lg);
    }

    .stats-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
        gap: var(--space-md);
        margin-bottom: var(--space-xl);
    }

    .stat-card {
        display: flex;
        align-items: center;
        gap: var(--space-md);
        padding: var(--space-lg);
    }

    .stat-icon {
        width: 48px;
        height: 48px;
        border-radius: var(--radius-md);
        display: flex;
        align-items: center;
        justify-content: center;
        flex-shrink: 0;
    }

    .stat-icon.today {
        background: linear-gradient(135deg, #667eea 0%, #764ba2 100%);
        color: white;
    }

    .stat-icon.revenue {
        background: linear-gradient(135deg, #11998e 0%, #38ef7d 100%);
        color: white;
    }

    .stat-icon.active {
        background: linear-gradient(135deg, #f093fb 0%, #f5576c 100%);
        color: white;
    }

    .stat-icon.total {
        background: linear-gradient(135deg, #4facfe 0%, #00f2fe 100%);
        color: white;
    }

    .stat-content {
        display: flex;
        flex-direction: column;
    }

    .stat-value {
        font-size: var(--font-size-2xl);
        font-weight: 700;
        line-height: 1;
    }

    .stat-label {
        font-size: var(--font-size-sm);
        color: var(--color-text-muted);
        margin-top: var(--space-xs);
    }

    .breakdown-section {
        margin-bottom: var(--space-lg);
    }

    .breakdown-section h3 {
        font-size: var(--font-size-md);
        color: var(--color-text-muted);
        margin-bottom: var(--space-md);
    }

    .breakdown-grid {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(120px, 1fr));
        gap: var(--space-sm);
    }

    .breakdown-item {
        display: flex;
        flex-direction: column;
        align-items: center;
        padding: var(--space-md);
        background: var(--color-surface);
        border-radius: var(--radius-md);
        border: 1px solid var(--color-border);
        text-align: center;
    }

    .breakdown-count {
        font-size: var(--font-size-xl);
        font-weight: 700;
        margin: var(--space-xs) 0;
    }

    .breakdown-label {
        font-size: var(--font-size-xs);
        color: var(--color-text-muted);
    }

    .breakdown-item.preparing {
        border-color: var(--color-warning);
        color: var(--color-warning);
    }

    .breakdown-item.prepared {
        border-color: var(--color-info);
        color: var(--color-info);
    }

    .breakdown-item.delivered {
        border-color: var(--color-success);
        color: var(--color-success);
    }

    .breakdown-item.cancelled {
        border-color: var(--color-error);
        color: var(--color-error);
    }

    .breakdown-item.pending {
        border-color: var(--color-warning);
        color: var(--color-warning);
    }

    .breakdown-item.created {
        border-color: var(--color-success);
        color: var(--color-success);
    }

    .breakdown-item.failed {
        border-color: var(--color-error);
        color: var(--color-error);
    }

    .total-revenue {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: var(--space-lg);
        background: linear-gradient(
            135deg,
            rgba(17, 153, 142, 0.1) 0%,
            rgba(56, 239, 125, 0.1) 100%
        );
        border: 1px solid var(--color-success);
    }

    .revenue-header {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        color: var(--color-success);
        font-weight: 500;
    }

    .revenue-amount {
        font-size: var(--font-size-2xl);
        font-weight: 700;
        color: var(--color-success);
    }
</style>
