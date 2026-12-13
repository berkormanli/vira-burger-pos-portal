<script>
  import {
    Settings,
    LogOut,
    Volume2,
    VolumeX,
    RefreshCw,
    Printer,
  } from "lucide-svelte";
  import { pos } from "../pos.svelte.js";
  import { menu } from "../menu.svelte.js";
  import { settings, saveSettings } from "../settings.svelte.js";
  import { printing, setActiveProfile } from "../printing/print.svelte.js";
  import { sessionDisplayName, signOut } from "../session.svelte.js";
  import { formatTime } from "../format.js";

  let { onOpenSettings, onReloadMenu } = $props();

  const screenMeta = {
    pos: { title: "Sipariş", hint: "Menüden ürün ekle, adisyonu aç ve ödemeyi al." },
    tables: { title: "Masalar", hint: "Masa durumunu izle, boş masadan adisyon başlat." },
    kitchen: { title: "Mutfak", hint: "Açık adisyonları hazırlık durumuna göre yönet." },
    orders: {
      title: "Adisyonlar",
      hint: "Günün özeti ve tüm adisyonların filtreli listesi.",
    },
    menu: { title: "Menü", hint: "Kategorileri ve ürünleri PocketBase üzerinden yönet." },
    inventory: {
      title: "Envanter",
      hint: "Ürün reçetelerini ve malzeme fiyatlarını gir, satışların malzeme giderini izle.",
    },
    printers: {
      title: "Yazıcı",
      hint: "Fiş profillerini dene, test bas, Türkçe karakter ve kesim ayarını bul.",
    },
  };

  let now = $state(new Date());
  let meta = $derived(screenMeta[pos.screen] || screenMeta.pos);

  $effect(() => {
    const timer = window.setInterval(() => {
      now = new Date();
    }, 20000);
    return () => window.clearInterval(timer);
  });

  function handleRestaurantChange(event) {
    menu.restaurantId = event.currentTarget.value;
    settings.restaurantId = event.currentTarget.value;
    saveSettings();
    onReloadMenu?.();
  }

  function toggleSound() {
    settings.soundEnabled = !settings.soundEnabled;
    saveSettings();
  }
</script>

<header class="topbar">
  <div class="topbar-title">
    <h1>{meta.title}</h1>
    <p>{meta.hint}</p>
  </div>

  <div class="topbar-actions">
    {#if menu.restaurants.length > 1}
      <label class="field topbar-field">
        <span class="label">Restoran</span>
        <select
          class="select"
          aria-label="Restoran"
          value={menu.restaurantId}
          onchange={handleRestaurantChange}
        >
          {#each menu.restaurants as restaurant (restaurant.id)}
            <option value={restaurant.id}>{restaurant.name}</option>
          {/each}
        </select>
      </label>
    {:else if menu.restaurants.length === 1}
      <span class="restaurant-chip">
        {menu.restaurants[0].name}
      </span>
    {/if}

    <label class="printer-chip" title="Aktif yazıcı profili">
      <Printer size={15} />
      <select
        value={printing.activeProfileId}
        onchange={(event) => setActiveProfile(event.currentTarget.value)}
        aria-label="Aktif yazıcı profili"
      >
        {#each printing.profiles as profile (profile.id)}
          <option value={profile.id}>{profile.name}</option>
        {/each}
      </select>
    </label>

    <span class="clock">{formatTime(now)}</span>

    <button
      class="btn icon"
      class:ghosted={!settings.soundEnabled}
      onclick={toggleSound}
      title={settings.soundEnabled ? "Sesi kapat" : "Sesi aç"}
      aria-label={settings.soundEnabled ? "Sesi kapat" : "Sesi aç"}
    >
      {#if settings.soundEnabled}
        <Volume2 />
      {:else}
        <VolumeX />
      {/if}
    </button>

    <button
      class="btn icon"
      onclick={onReloadMenu}
      title="Menüyü yenile"
      aria-label="Menüyü yenile"
    >
      <RefreshCw />
    </button>

    <button
      class="btn icon"
      onclick={onOpenSettings}
      title="Ayarlar"
      aria-label="Ayarlar"
    >
      <Settings />
    </button>

    <div class="user-chip">
      <span class="user-name">{sessionDisplayName()}</span>
      <button
        class="btn icon"
        onclick={signOut}
        title="Çıkış yap"
        aria-label="Çıkış yap"
      >
        <LogOut />
      </button>
    </div>
  </div>
</header>

<style>
  .topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-4);
    padding: var(--space-4) var(--space-6);
    background: var(--surface);
    border-bottom: 1px solid var(--border);
  }

  .topbar-title { min-width: 0; }

  .topbar-title h1 {
    font-size: var(--text-xl);
    font-weight: var(--weight-bold);
  }

  .topbar-title p {
    margin-top: 2px;
    font-size: var(--text-sm);
    color: var(--fg-muted);
  }

  .topbar-actions {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    flex: none;
  }

  .printer-chip {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    height: 36px;
    padding: 0 var(--space-3);
    border: 1px solid var(--border);
    border-radius: var(--radius-pill);
    background: var(--surface);
    color: var(--fg-muted);
    cursor: pointer;
  }

  .printer-chip select {
    max-width: 150px;
    border: 0;
    background: transparent;
    font: inherit;
    font-size: var(--text-xs);
    font-weight: var(--weight-semibold);
    color: var(--fg);
    text-overflow: ellipsis;
    cursor: pointer;
  }

  .printer-chip select:focus-visible { outline: none; }
  .printer-chip:focus-within { border-color: var(--accent); }

  .topbar-field { min-width: 168px; }
  .topbar-field .label { display: none; }
  .topbar-field .select { min-height: 36px; padding-top: 6px; padding-bottom: 6px; }

  .restaurant-chip {
    padding: 6px 14px;
    border-radius: var(--radius-pill);
    background: var(--muted);
    font-size: var(--text-sm);
    font-weight: var(--weight-semibold);
    white-space: nowrap;
  }

  .clock {
    font-size: var(--text-sm);
    font-weight: var(--weight-semibold);
    font-variant-numeric: tabular-nums;
    color: var(--fg-muted);
    white-space: nowrap;
  }

  .ghosted { color: var(--fg-muted); }

  .user-chip {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-1) var(--space-1) var(--space-1) var(--space-4);
    background: var(--muted);
    border-radius: var(--radius-pill);
  }

  .user-name {
    font-size: var(--text-sm);
    font-weight: var(--weight-semibold);
    max-width: 140px;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  @media (max-width: 1365px) {
    .topbar { padding: var(--space-3) var(--space-5); }
    .topbar-title p { display: none; }
    .user-name { max-width: 96px; }
  }

  @media (max-width: 1279px) {
    .topbar { padding: var(--space-3) var(--space-4); }
    .clock, .user-name, .restaurant-chip { display: none; }
    .user-chip { padding: var(--space-1); }
    .topbar-field { min-width: 0; }
    .topbar-field .select { max-width: 140px; }
    .printer-chip select { max-width: 120px; }
  }

  @media (max-width: 1100px) {
    /* The restaurant is also chosen in Ayarlar → Bağlantı. */
    .topbar-field { display: none; }
  }

  @media (max-width: 767px) {
    .printer-chip { display: none; }
  }
</style>
