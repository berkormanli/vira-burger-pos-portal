<script>
    import { CheckCircle, XCircle, AlertTriangle, Info } from "lucide-svelte";

    let { message, type = "info" } = $props();

    const icons = {
        success: CheckCircle,
        error: XCircle,
        warning: AlertTriangle,
        info: Info,
    };

    const Icon = $derived(icons[type] || Info);
</script>

<div class="toast toast-{type} animate-fade-in">
    <svelte:component this={Icon} size={18} />
    <span class="toast-message">{message}</span>
</div>

<style>
    .toast {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        padding: var(--space-md) var(--space-lg);
        border-radius: var(--radius-md);
        font-size: var(--font-size-sm);
        box-shadow: var(--shadow-lg);
        min-width: 280px;
    }

    .toast-success {
        background: linear-gradient(
            135deg,
            rgba(0, 200, 83, 0.9),
            rgba(0, 150, 60, 0.9)
        );
        color: white;
    }

    .toast-error {
        background: linear-gradient(
            135deg,
            rgba(255, 82, 82, 0.9),
            rgba(200, 50, 50, 0.9)
        );
        color: white;
    }

    .toast-warning {
        background: linear-gradient(
            135deg,
            rgba(255, 179, 0, 0.9),
            rgba(200, 140, 0, 0.9)
        );
        color: #1a1a1a;
    }

    .toast-info {
        background: linear-gradient(
            135deg,
            rgba(100, 180, 255, 0.9),
            rgba(80, 150, 230, 0.9)
        );
        color: white;
    }

    .toast-message {
        flex: 1;
    }
</style>
