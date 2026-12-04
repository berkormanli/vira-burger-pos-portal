<script>
  import { LogIn, LoaderCircle, CircleAlert, ChevronRight } from "lucide-svelte";
  import { signIn, session } from "../session.svelte.js";
  import { settings } from "../settings.svelte.js";

  let identity = $state("");
  let password = $state("");

  async function handleSubmit(event) {
    event.preventDefault();
    if (!identity.trim() || !password) return;
    await signIn(identity, password);
  }
</script>

<main class="login">
  <section class="login-card">
    <div class="login-brand" aria-hidden="true">
      <span class="brand-mark">V</span>
      <div>
        <h1>Vira Burger</h1>
        <p>POS Terminali</p>
      </div>
    </div>

    <form class="login-form" onsubmit={handleSubmit}>
      <div class="field">
        <label for="login-identity">Kullanıcı</label>
        <input
          id="login-identity"
          class="input"
          type="text"
          autocomplete="username"
          bind:value={identity}
          placeholder="E-posta veya kullanıcı adı"
        />
      </div>

      <div class="field">
        <label for="login-password">Şifre</label>
        <input
          id="login-password"
          class="input"
          type="password"
          autocomplete="current-password"
          bind:value={password}
          placeholder="Şifreniz"
        />
      </div>

      {#if session.error}
        <p class="login-error" role="alert">
          <CircleAlert size={16} />
          {session.error}
        </p>
      {/if}

      <button
        class="pill ink login-submit"
        type="submit"
        disabled={session.status === "loading" || !identity.trim() || !password}
      >
        {#if session.status === "loading"}
          <LoaderCircle class="spin" size={16} />
          Giriş yapılıyor
        {:else}
          <LogIn size={16} />
          Giriş yap
          <ChevronRight size={16} />
        {/if}
      </button>
    </form>

    <p class="login-foot muted">
      Personel hesabı PocketBase üzerinden doğrulanır.
      <span class="nowrap">{settings.pocketbaseUrl}</span>
    </p>
  </section>
</main>

<style>
  .login {
    min-height: 100vh;
    display: grid;
    place-items: center;
    padding: var(--space-6);
    background: var(--canvas);
  }

  .login-card {
    width: 100%;
    max-width: 400px;
    background: var(--surface);
    border: 1px solid var(--border);
    border-radius: var(--radius-3xl);
    box-shadow: var(--shadow-card);
    padding: var(--space-8);
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
  }

  .login-brand {
    display: flex;
    align-items: center;
    gap: var(--space-3);
  }

  .brand-mark {
    display: grid;
    place-items: center;
    width: 48px;
    height: 48px;
    border-radius: var(--radius-lg);
    background: var(--accent);
    color: var(--fg-on-accent);
    font-family: var(--font-display);
    font-weight: var(--weight-extrabold);
    font-size: var(--text-2xl);
    letter-spacing: -0.03em;
  }

  .login-brand h1 {
    font-size: var(--text-xl);
    font-weight: var(--weight-bold);
  }

  .login-brand p {
    font-size: var(--text-sm);
    color: var(--fg-muted);
  }

  .login-form {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
  }

  .login-error {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--danger-soft);
    color: var(--danger-strong);
    font-size: var(--text-sm);
  }

  .login-submit {
    width: 100%;
    height: 44px;
  }

  .login-foot {
    font-size: var(--text-xs);
    line-height: 1.5;
    word-break: break-all;
  }

  :global(.spin) { animation: rotate 1s linear infinite; }

  @keyframes rotate {
    to { transform: rotate(360deg); }
  }
</style>
