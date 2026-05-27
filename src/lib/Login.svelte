<script>
    import { Lock, User, LogIn, AlertCircle } from "lucide-svelte";
    import { pb } from "./pocketbase.js";

    let { onLogin } = $props();

    let username = $state("");
    let password = $state("");
    let loading = $state(false);
    let error = $state("");

    async function handleSubmit(e) {
        e.preventDefault();
        loading = true;
        error = "";

        try {
            const baseUrl =
                import.meta.env.VITE_API_URL || "https://api.viraburger.com/api/v1";
            const res = await fetch(`${baseUrl}/auth/login`, {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ username, password }),
            });

            const data = await res.json();

            if (!res.ok) {
                throw new Error(data.error || "Giriş başarısız");
            }

            try {
                await pb.collection('_superusers').authWithPassword(username, password);
            } catch (err) {
                console.error("PocketBase auth failed:", err);
                throw new Error("Veritabanı yetkilendirmesi başarısız. Lütfen bilgilerinizi kontrol edin.");
            }

            // Store token
            localStorage.setItem("auth_token", data.token);
            localStorage.setItem("user", JSON.stringify(data.user));

            onLogin(data.user);
        } catch (e) {
            error = e.message;
            // For demo: accept any credentials
            if (username && password) {
                try {
                    await pb.collection('_superusers').authWithPassword(username, password);
                } catch (err) {
                    console.error("PocketBase demo auth failed:", err);
                    return; // Stop demo login if PB auth fails so they see the error
                }
                
                localStorage.setItem("auth_token", "demo-token");
                localStorage.setItem(
                    "user",
                    JSON.stringify({ username, role: "admin" }),
                );
                onLogin({ username, role: "admin" });
            }
        } finally {
            loading = false;
        }
    }
</script>

<div class="login-container">
    <div class="login-card glass">
        <div class="login-header">
            <div class="logo">
                <svg width="48" height="48" viewBox="0 0 32 32" fill="none">
                    <circle
                        cx="16"
                        cy="16"
                        r="14"
                        fill="var(--color-primary)"
                    />
                    <path
                        d="M8 18h16M8 14h16M10 10h12a2 2 0 012 2v8a2 2 0 01-2 2H10a2 2 0 01-2-2v-8a2 2 0 012-2z"
                        stroke="white"
                        stroke-width="2"
                        fill="none"
                    />
                </svg>
            </div>
            <h1>Vira Burger</h1>
            <p class="subtitle">POS Portal Girişi</p>
        </div>

        <form class="login-form" onsubmit={handleSubmit}>
            {#if error}
                <div class="error-message">
                    <AlertCircle size={16} />
                    <span>{error}</span>
                </div>
            {/if}

            <div class="form-group">
                <label for="username">
                    <User size={16} />
                    Kullanıcı Adı
                </label>
                <input
                    type="text"
                    id="username"
                    bind:value={username}
                    placeholder="Kullanıcı adınızı girin"
                    required
                    disabled={loading}
                />
            </div>

            <div class="form-group">
                <label for="password">
                    <Lock size={16} />
                    Şifre
                </label>
                <input
                    type="password"
                    id="password"
                    bind:value={password}
                    placeholder="Şifrenizi girin"
                    required
                    disabled={loading}
                />
            </div>

            <button
                type="submit"
                class="btn btn-primary login-btn"
                disabled={loading}
            >
                {#if loading}
                    <span class="spinner-small"></span>
                    Giriş yapılıyor...
                {:else}
                    <LogIn size={18} />
                    Giriş Yap
                {/if}
            </button>
        </form>

        <p class="demo-hint">
            Demo: Herhangi bir kullanıcı adı ve şifre ile giriş yapabilirsiniz
        </p>
    </div>
</div>

<style>
    .login-container {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: var(--space-lg);
        background: linear-gradient(
            135deg,
            var(--color-background) 0%,
            #0f0f23 100%
        );
    }

    .login-card {
        width: 100%;
        max-width: 400px;
        padding: var(--space-2xl);
        border-radius: var(--radius-xl);
        animation: fadeIn 0.5s ease-out;
    }

    .login-header {
        text-align: center;
        margin-bottom: var(--space-xl);
    }

    .logo {
        display: flex;
        justify-content: center;
        margin-bottom: var(--space-md);
    }

    .login-header h1 {
        font-size: var(--font-size-2xl);
        font-weight: 700;
        background: linear-gradient(135deg, var(--color-primary), #ff9f6b);
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
        background-clip: text;
        margin-bottom: var(--space-xs);
    }

    .subtitle {
        color: var(--color-text-muted);
        font-size: var(--font-size-sm);
    }

    .login-form {
        display: flex;
        flex-direction: column;
        gap: var(--space-lg);
    }

    .form-group {
        display: flex;
        flex-direction: column;
        gap: var(--space-sm);
    }

    .form-group label {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        font-size: var(--font-size-sm);
        color: var(--color-text-muted);
    }

    .form-group input {
        padding: var(--space-md);
        border: 1px solid var(--color-border);
        border-radius: var(--radius-md);
        background: var(--color-surface);
        color: var(--color-text);
        font-size: var(--font-size-md);
        transition:
            border-color var(--transition-fast),
            box-shadow var(--transition-fast);
    }

    .form-group input:focus {
        outline: none;
        border-color: var(--color-primary);
        box-shadow: 0 0 0 3px rgba(255, 107, 53, 0.2);
    }

    .form-group input::placeholder {
        color: var(--color-text-muted);
        opacity: 0.6;
    }

    .form-group input:disabled {
        opacity: 0.6;
        cursor: not-allowed;
    }

    .login-btn {
        padding: var(--space-md);
        font-size: var(--font-size-md);
        margin-top: var(--space-sm);
    }

    .login-btn:disabled {
        opacity: 0.7;
        cursor: not-allowed;
    }

    .error-message {
        display: flex;
        align-items: center;
        gap: var(--space-sm);
        padding: var(--space-md);
        background: rgba(255, 82, 82, 0.1);
        border: 1px solid var(--color-error);
        border-radius: var(--radius-md);
        color: var(--color-error);
        font-size: var(--font-size-sm);
    }

    .spinner-small {
        width: 18px;
        height: 18px;
        border: 2px solid rgba(255, 255, 255, 0.3);
        border-top-color: white;
        border-radius: 50%;
        animation: spin 1s linear infinite;
    }

    .demo-hint {
        text-align: center;
        font-size: var(--font-size-xs);
        color: var(--color-text-muted);
        margin-top: var(--space-lg);
        opacity: 0.7;
    }

    @keyframes spin {
        to {
            transform: rotate(360deg);
        }
    }

    @keyframes fadeIn {
        from {
            opacity: 0;
            transform: translateY(20px);
        }
        to {
            opacity: 1;
            transform: translateY(0);
        }
    }
</style>
