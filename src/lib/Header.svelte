<script>
    import {
        RefreshCw,
        Wifi,
        LogOut,
        User,
        Settings as SettingsIcon,
        Shield,
        ShieldOff,
        Volume2,
        VolumeX,
        Menu,
    } from "lucide-svelte";
    import { onMount } from "svelte";

    let {
        onRefresh,
        user = null,
        onLogout,
        onOpenSettings,
        soundMuted = false,
        onToggleMute,
        onToggleSidebar,
    } = $props();

    let gibStatus = $state({ logged_in: false, username: "" });

    async function checkGibStatus() {
        try {
            const token = localStorage.getItem("auth_token");
            const res = await fetch(
                `${import.meta.env.VITE_API_URL || "https://api.viraburger.com/api/v1"}/auth/gib/status`,
                {
                    headers: { Authorization: `Bearer ${token}` },
                },
            );
            if (res.ok) {
                gibStatus = await res.json();
            }
        } catch (e) {
            console.error("GIB status check failed");
        }
    }

    onMount(() => {
        checkGibStatus();
        // Check every 30 seconds
        const interval = setInterval(checkGibStatus, 30000);
        return () => clearInterval(interval);
    });
</script>

<header class="header glass">
    <div class="header-left">
        <button class="btn btn-icon menu-btn" onclick={onToggleSidebar}>
            <Menu size={20} />
        </button>
        <div class="status-indicator">
            <Wifi size={16} />
            <span>Çevrimiçi</span>
        </div>
    </div>

    <div class="header-right">
        <!-- Sound Toggle -->
        <button
            class="btn btn-icon sound-toggle"
            class:muted={soundMuted}
            onclick={onToggleMute}
            title={soundMuted ? "Sesi aç" : "Sesi kapat"}
        >
            {#if soundMuted}
                <VolumeX size={18} />
            {:else}
                <Volume2 size={18} />
            {/if}
        </button>

        <!-- GİB Status -->
        <button
            class="gib-status"
            class:connected={gibStatus.logged_in}
            onclick={onOpenSettings}
            title={gibStatus.logged_in
                ? `GİB: ${gibStatus.username}`
                : "GİB'e bağlı değil - Ayarlara git"}
        >
            {#if gibStatus.logged_in}
                <Shield size={16} />
                <span>GİB</span>
            {:else}
                <ShieldOff size={16} />
                <span>GİB Bağlantısız</span>
            {/if}
        </button>

        {#if user}
            <div class="user-info">
                <User size={16} />
                <span>{user.username}</span>
            </div>
        {/if}

        <button class="btn btn-secondary btn-yeni">
            Yeni
            <span class="badge-yeni">Yeni</span>
        </button>

        <button class="btn btn-secondary" onclick={onRefresh}>
            <RefreshCw size={16} />
            Yenile
        </button>

        <button class="btn btn-secondary" onclick={onOpenSettings}>
            <SettingsIcon size={16} />
        </button>

        {#if onLogout}
            <button class="btn btn-secondary logout-btn" onclick={onLogout}>
                <LogOut size={16} />
            </button>
        {/if}
    </div>
</header>

<style>
    .header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: var(--space-md) var(--space-lg);
        border-bottom: 1px solid var(--color-border);
    }

    .header-left {
        display: flex;
        align-items: center;
        gap: var(--space-lg);
    }

    .header-right {
        display: flex;
        align-items: center;
        gap: var(--space-md);
    }

    .status-indicator {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        font-size: var(--font-size-sm);
        color: var(--color-success);
    }

    .gib-status {
        display: flex;
        align-items: center;
        gap: var(--space-xs);
        padding: var(--space-xs) var(--space-sm);
        border-radius: var(--radius-md);
        font-size: var(--font-size-xs);
        font-weight: 500;
        border: 1px solid var(--color-error);
        background: rgba(255, 82, 82, 0.1);
        color: var(--color-error);
        cursor: pointer;
        transition: all var(--transition-fast);
    }

    .gib-status:hover {
        background: rgba(255, 82, 82, 0.2);
    }

    .gib-status.connected {
        border-color: var(--color-success);
        background: rgba(0, 200, 83, 0.1);
        color: var(--color-success);
    }

    .gib-status.connected:hover {
        background: rgba(0, 200, 83, 0.2);
    }

    .user-info {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        padding: var(--space-sm) var(--space-md);
        background: var(--color-surface-light);
        border-radius: var(--radius-md);
        font-size: var(--font-size-sm);
    }

    .logout-btn {
        color: var(--color-error);
    }

    .logout-btn:hover {
        background: rgba(255, 82, 82, 0.1);
    }

    .btn-yeni {
        position: relative;
    }

    .badge-yeni {
        position: absolute;
        top: -6px;
        right: -6px;
        background: var(--color-error);
        color: white;
        font-size: 10px;
        padding: 2px 5px;
        border-radius: 8px;
        font-weight: 700;
        line-height: 1;
        box-shadow: 0 2px 4px rgba(0, 0, 0, 0.1);
        border: 2px solid var(--color-surface);
    }

    .menu-btn {
        display: none;
        margin-right: var(--space-md);
    }

    @media (max-width: 768px) {
        .menu-btn {
            display: flex;
        }

        .user-info {
            display: none;
        }

        .header {
            padding: var(--space-sm) var(--space-md);
        }
    }
</style>
