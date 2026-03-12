<script>
    import {
        Save,
        Key,
        User,
        X,
        CheckCircle,
        AlertCircle,
        Settings as SettingsIcon,
        RefreshCw,
        Shield,
    } from "lucide-svelte";

    let { onClose, onSaved } = $props();

    let gibUsername = $state("");
    let gibPassword = $state("");
    let captchaSolution = $state("");
    let captchaImage = $state("");
    let captchaId = $state("");
    let loading = $state(false);
    let gibStatus = $state({ logged_in: false, username: "" });
    let status = $state(null);

    const API_BASE =
        import.meta.env.VITE_API_URL || "https://api.viraburger.com/api/v1";

    async function loadStatus() {
        try {
            const token = localStorage.getItem("auth_token");
            const res = await fetch(`${API_BASE}/auth/gib/status`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (res.ok) {
                gibStatus = await res.json();
                if (gibStatus.username) {
                    gibUsername = gibStatus.username;
                }
            }
        } catch (e) {
            console.error("Failed to load GIB status");
        }
    }

    async function loadCaptcha() {
        loading = true;
        status = null;
        try {
            const token = localStorage.getItem("auth_token");
            const res = await fetch(`${API_BASE}/auth/gib/captcha`, {
                headers: { Authorization: `Bearer ${token}` },
            });
            if (res.ok) {
                const data = await res.json();
                captchaImage = data.image;
                captchaId = data.captcha_id;
                captchaSolution = "";
            } else {
                status = { type: "error", message: "Captcha yüklenemedi" };
            }
        } catch (e) {
            status = { type: "error", message: "Captcha yüklenemedi" };
        } finally {
            loading = false;
        }
    }

    async function loginWithCaptcha() {
        if (!gibUsername || !gibPassword || !captchaSolution) {
            status = { type: "error", message: "Tüm alanları doldurun" };
            return;
        }

        loading = true;
        status = null;
        try {
            const token = localStorage.getItem("auth_token");
            const res = await fetch(`${API_BASE}/auth/gib/login`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                    Authorization: `Bearer ${token}`,
                },
                body: JSON.stringify({
                    username: gibUsername,
                    password: gibPassword,
                    captcha: captchaSolution,
                    captcha_id: captchaId,
                }),
            });
            const data = await res.json();

            if (data.success) {
                status = { type: "success", message: "GİB girişi başarılı!" };
                gibStatus.logged_in = true;
                onSaved?.();
            } else {
                status = {
                    type: "error",
                    message: data.error || "Giriş başarısız",
                };
                await loadCaptcha(); // Refresh captcha on failure
            }
        } catch (e) {
            status = { type: "error", message: "Bağlantı hatası" };
        } finally {
            loading = false;
        }
    }

    $effect(() => {
        loadStatus();
        loadCaptcha();
    });
</script>

<!-- svelte-ignore a11y_no_static_element_interactions -->
<!-- svelte-ignore a11y_click_events_have_key_events -->
<div class="modal-overlay" onclick={onClose}>
    <div class="modal-content card" onclick={(e) => e.stopPropagation()}>
        <div class="modal-header">
            <h2><SettingsIcon size={24} /> GİB e-Arşiv Ayarları</h2>
            <button class="btn btn-icon btn-secondary" onclick={onClose}>
                <X size={20} />
            </button>
        </div>

        <div class="modal-body">
            {#if gibStatus.logged_in}
                <div class="status-banner status-success">
                    <CheckCircle size={18} />
                    <span>GİB'e bağlı: {gibStatus.username}</span>
                </div>
            {/if}

            <section class="settings-section">
                <h3><Shield size={18} /> GİB Giriş Bilgileri</h3>
                <p class="section-desc">
                    e-Arşiv Portal giriş bilgilerinizi girin ve captcha'yı
                    çözün.
                </p>

                {#if status}
                    <div class="status-message status-{status.type}">
                        {#if status.type === "success"}
                            <CheckCircle size={16} />
                        {:else}
                            <AlertCircle size={16} />
                        {/if}
                        <span>{status.message}</span>
                    </div>
                {/if}

                <div class="form-row">
                    <div class="form-group">
                        <label for="gib-username">
                            <User size={16} />
                            VKN/TCKN
                        </label>
                        <input
                            type="text"
                            id="gib-username"
                            bind:value={gibUsername}
                            placeholder="Kullanıcı No"
                            disabled={loading}
                        />
                    </div>

                    <div class="form-group">
                        <label for="gib-password">
                            <Key size={16} />
                            Şifre
                        </label>
                        <input
                            type="password"
                            id="gib-password"
                            bind:value={gibPassword}
                            placeholder="Şifre"
                            disabled={loading}
                        />
                    </div>
                </div>

                <div class="captcha-section">
                    <div class="captcha-header">
                        <span>Güvenlik Kodu</span>
                        <button
                            class="btn btn-sm btn-secondary"
                            onclick={loadCaptcha}
                            disabled={loading}
                        >
                            <RefreshCw size={14} />
                            Yenile
                        </button>
                    </div>

                    {#if captchaImage}
                        <div class="captcha-image">
                            <img
                                src="data:image/png;base64,{captchaImage}"
                                alt="Captcha"
                            />
                        </div>
                    {:else}
                        <div class="captcha-loading">
                            <div class="spinner-small"></div>
                            <span>Captcha yükleniyor...</span>
                        </div>
                    {/if}

                    <div class="form-group">
                        <input
                            type="text"
                            id="captcha"
                            bind:value={captchaSolution}
                            placeholder="Captcha kodunu girin"
                            disabled={loading || !captchaImage}
                            autocomplete="off"
                        />
                    </div>
                </div>

                <button
                    class="btn btn-primary login-btn"
                    onclick={loginWithCaptcha}
                    disabled={loading ||
                        !gibUsername ||
                        !gibPassword ||
                        !captchaSolution}
                >
                    {#if loading}
                        <span class="spinner-small"></span>
                        Giriş yapılıyor...
                    {:else}
                        <Key size={16} />
                        GİB'e Giriş Yap
                    {/if}
                </button>
            </section>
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
    }

    .modal-content {
        width: 100%;
        max-width: 480px;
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

    .modal-header h2 {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        font-size: var(--font-size-lg);
    }

    .modal-body {
        display: flex;
        flex-direction: column;
        gap: var(--space-lg);
    }

    .status-banner {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        padding: var(--space-md);
        border-radius: var(--radius-md);
        font-size: var(--font-size-sm);
    }

    .status-banner.status-success {
        background: rgba(0, 200, 83, 0.1);
        border: 1px solid var(--color-success);
        color: var(--color-success);
    }

    .settings-section h3 {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        font-size: var(--font-size-md);
        margin-bottom: var(--space-sm);
    }

    .section-desc {
        color: var(--color-text-muted);
        font-size: var(--font-size-sm);
        margin-bottom: var(--space-lg);
    }

    .form-row {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: var(--space-md);
    }

    .form-group {
        display: flex;
        flex-direction: column;
        gap: var(--space-xs);
        margin-bottom: var(--space-md);
    }

    .form-group label {
        display: flex;
        align-items: center;
        gap: var(--space-xs);
        font-size: var(--font-size-sm);
        color: var(--color-text-muted);
    }

    .form-group input {
        padding: var(--space-sm) var(--space-md);
        border: 1px solid var(--color-border);
        border-radius: var(--radius-md);
        background: var(--color-surface);
        color: var(--color-text);
        font-size: var(--font-size-md);
        transition: border-color var(--transition-fast);
    }

    .form-group input:focus {
        outline: none;
        border-color: var(--color-primary);
    }

    .captcha-section {
        background: var(--color-surface-light);
        border-radius: var(--radius-md);
        padding: var(--space-md);
        margin-bottom: var(--space-md);
    }

    .captcha-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: var(--space-sm);
        font-size: var(--font-size-sm);
        color: var(--color-text-muted);
    }

    .captcha-image {
        background: white;
        border-radius: var(--radius-sm);
        padding: var(--space-sm);
        margin-bottom: var(--space-md);
        text-align: center;
    }

    .captcha-image img {
        max-width: 100%;
        height: auto;
    }

    .captcha-loading {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: var(--space-sm);
        padding: var(--space-lg);
        color: var(--color-text-muted);
        font-size: var(--font-size-sm);
    }

    .login-btn {
        width: 100%;
        padding: var(--space-md);
        font-size: var(--font-size-md);
    }

    .status-message {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        padding: var(--space-md);
        border-radius: var(--radius-md);
        font-size: var(--font-size-sm);
        margin-bottom: var(--space-md);
    }

    .status-success {
        background: rgba(0, 200, 83, 0.1);
        border: 1px solid var(--color-success);
        color: var(--color-success);
    }

    .status-error {
        background: rgba(255, 82, 82, 0.1);
        border: 1px solid var(--color-error);
        color: var(--color-error);
    }

    .spinner-small {
        width: 16px;
        height: 16px;
        border: 2px solid rgba(255, 255, 255, 0.3);
        border-top-color: currentColor;
        border-radius: 50%;
        animation: spin 1s linear infinite;
    }

    @keyframes spin {
        to {
            transform: rotate(360deg);
        }
    }

    .btn-sm {
        padding: var(--space-xs) var(--space-sm);
        font-size: var(--font-size-xs);
    }
</style>
