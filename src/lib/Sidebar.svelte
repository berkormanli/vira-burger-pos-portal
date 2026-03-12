<script>
    import {
        LayoutDashboard,
        ShoppingBag,
        FileText,
        ChefHat,
        Settings as SettingsIcon,
    } from "lucide-svelte";

    let {
        currentPage = "dashboard",
        isOpen = false,
        onNavigate,
        onOpenSettings,
        onClose,
    } = $props();

    const navItems = [
        { id: "dashboard", label: "Dashboard", icon: LayoutDashboard },
        { id: "orders", label: "Siparişler", icon: ShoppingBag },
        { id: "invoices", label: "Faturalar", icon: FileText },
        { id: "inhouse", label: "Salon Adisyon", icon: ChefHat },
    ];
</script>

<aside class="sidebar glass {isOpen ? 'open' : ''}">
    <div class="sidebar-header">
        <div class="logo">
            <svg width="40" height="40" viewBox="0 0 32 32" fill="none">
                <circle cx="16" cy="16" r="14" fill="var(--color-primary)" />
                <path
                    d="M8 18h16M8 14h16M10 10h12a2 2 0 012 2v8a2 2 0 01-2 2H10a2 2 0 01-2-2v-8a2 2 0 012-2z"
                    stroke="white"
                    stroke-width="2"
                    fill="none"
                />
            </svg>
            <div class="logo-text">
                <span class="brand">Vira Burger</span>
                <span class="subtitle">POS Portal</span>
            </div>
        </div>
    </div>

    <nav class="sidebar-nav">
        {#each navItems as item (item.id)}
            {@const Icon = item.icon}
            <button
                class="nav-item"
                class:active={currentPage === item.id}
                onclick={() => onNavigate(item.id)}
            >
                <Icon size={20} />
                <span>{item.label}</span>
            </button>
        {/each}
    </nav>

    <div class="sidebar-footer">
        <button class="nav-item" onclick={onOpenSettings}>
            <SettingsIcon size={20} />
            <span>Ayarlar</span>
        </button>
    </div>
</aside>

{#if isOpen}
    <!-- svelte-ignore a11y_click_events_have_key_events -->
    <!-- svelte-ignore a11y_no_static_element_interactions -->
    <div class="sidebar-overlay" onclick={onClose}></div>
{/if}

<style>
    .sidebar {
        width: 240px;
        height: 100vh;
        display: flex;
        flex-direction: column;
        border-right: 1px solid var(--color-border);
        position: fixed;
        left: 0;
        top: 0;
        z-index: 100;
    }

    .sidebar-header {
        padding: var(--space-lg);
        border-bottom: 1px solid var(--color-border);
    }

    .logo {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
    }

    .logo-text {
        display: flex;
        flex-direction: column;
    }

    .brand {
        font-size: var(--font-size-lg);
        font-weight: 700;
        background: linear-gradient(135deg, var(--color-primary), #ff9f6b);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
        line-height: 1.2;
    }

    .subtitle {
        font-size: var(--font-size-xs);
        color: var(--color-text-muted);
    }

    .sidebar-nav {
        flex: 1;
        padding: var(--space-md);
        display: flex;
        flex-direction: column;
        gap: var(--space-xs);
    }

    .nav-item {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        padding: var(--space-sm) var(--space-md);
        border-radius: var(--radius-md);
        background: transparent;
        border: none;
        color: var(--color-text-muted);
        font-size: var(--font-size-sm);
        cursor: pointer;
        transition: all var(--transition-fast);
        width: 100%;
        text-align: left;
    }

    .nav-item:hover {
        background: var(--color-surface-light);
        color: var(--color-text);
    }

    .nav-item.active {
        background: linear-gradient(135deg, var(--color-primary), #ff9f6b);
        color: white;
        font-weight: 500;
    }

    .sidebar-footer {
        padding: var(--space-md);
        border-top: 1px solid var(--color-border);
    }

    @media (max-width: 768px) {
        .sidebar {
            transform: translateX(-100%);
            transition: transform 0.3s ease-in-out;
            box-shadow: 2px 0 10px rgba(0, 0, 0, 0.1);
        }

        .sidebar.open {
            transform: translateX(0);
        }

        .sidebar-overlay {
            position: fixed;
            inset: 0;
            background: rgba(0, 0, 0, 0.5);
            z-index: 90;
            backdrop-filter: blur(2px);
            animation: fadeIn 0.2s ease-out;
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
</style>
