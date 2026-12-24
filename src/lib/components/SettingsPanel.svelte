<script>
  import {
    X,
    Save,
    Plus,
    Trash2,
    Download,
    Upload,
    CircleAlert,
    Printer,
    Volume2,
    LayoutGrid,
    Database,
    ChefHat,
    Percent,
  } from "lucide-svelte";
  import {
    settings,
    saveSettings,
    clampCommission,
    addTable,
    renameTable,
    removeTable,
    tableZones,
    addOnlineAutoItem,
    removeOnlineAutoItem,
  } from "../settings.svelte.js";
  import { pos, persistTickets, pushToast, sanitizeTicket } from "../pos.svelte.js";
  import { printing, savePrinting, loadPrinting, activeProfile } from "../printing/print.svelte.js";
  import { syncPocketBaseUrl } from "../pocketbase.js";
  import { menu, itemsOfCategory } from "../menu.svelte.js";
  import { recipeCost } from "../inventory.svelte.js";
  import { formatCurrency } from "../format.js";
  import { settingsSync } from "../settings-sync.svelte.js";
  import { ticketsSync, syncImportedTickets } from "../tickets-sync.svelte.js";
  import SearchSelect from "./SearchSelect.svelte";

  let { open = false, onClose, onReloadMenu } = $props();

  let dialogEl = $state();

  $effect(() => {
    if (!dialogEl) return;
    if (open && !dialogEl.open) {
      // Start from the stored values every time the sheet opens.
      pocketbaseUrl = settings.pocketbaseUrl;
      authCollection = settings.authCollection;
      soundEnabled = settings.soundEnabled;
      kitchenFlow = settings.kitchenFlow;
      trendyolCommission = settings.trendyolCommission;
      selectedAutoItemId = "";
      error = "";
      dialogEl.showModal();
    }
    if (!open && dialogEl.open) {
      dialogEl.close();
    }
  });

  let pocketbaseUrl = $state(settings.pocketbaseUrl);
  let authCollection = $state(settings.authCollection);
  let soundEnabled = $state(settings.soundEnabled);
  let kitchenFlow = $state(settings.kitchenFlow);
  let trendyolCommission = $state(settings.trendyolCommission);
  let selectedAutoItemId = $state("");
  let tableName = $state("");
  let tableZone = $state("Salon");
  let error = $state("");

  let zones = $derived([...new Set([...tableZones(), "Salon", "Teras"])]);
  let autoItemGroups = $derived(
    menu.categories
      .map((category) => ({
        label: category.name,
        options: itemsOfCategory(category.id)
          .filter((item) => !settings.onlineAutoItems.includes(item.id))
          .map((item) => ({ value: item.id, label: item.name })),
      }))
      .filter((group) => group.options.length > 0),
  );

  function applyConnection() {
    const url = pocketbaseUrl.trim();
    if (!url || !/^https?:\/\//i.test(url)) {
      error = "PocketBase adresi http:// ya da https:// ile başlamalı.";
      return;
    }
    settings.pocketbaseUrl = url;
    settings.authCollection = authCollection.trim() || "_superusers";
    syncPocketBaseUrl();
    saveSettings();
    error = "";
    pushToast("Bağlantı ayarları kaydedildi.", "success");
    onReloadMenu?.();
  }

  function applyTerminal() {
    settings.soundEnabled = soundEnabled;
    settings.kitchenFlow = kitchenFlow;
    settings.trendyolCommission = clampCommission(trendyolCommission);
    saveSettings();
    pushToast("Terminal ayarları kaydedildi.", "success");
  }

  function handleAddTable() {
    if (!tableName.trim()) return;
    addTable(tableZone, tableName);
    tableName = "";
    pushToast("Masa eklendi.", "success");
  }

  function handleAddOnlineAutoItem() {
    if (!selectedAutoItemId) return;
    if (addOnlineAutoItem(selectedAutoItemId)) {
      selectedAutoItemId = "";
      pushToast("Otomatik gider kalemi eklendi.", "success");
    }
  }

  function handleBackdrop(event) {
    if (event.target === dialogEl) onClose?.();
  }

  function exportBackup() {
    const payload = {
      exportedAt: new Date().toISOString(),
      settings: {
        pocketbaseUrl: settings.pocketbaseUrl,
        authCollection: settings.authCollection,
        soundEnabled: settings.soundEnabled,
        kitchenFlow: settings.kitchenFlow,
        trendyolCommission: settings.trendyolCommission,
        onlineAutoItems: [...settings.onlineAutoItems],
        tables: settings.tables,
      },
      tickets: pos.tickets,
      tableStates: pos.tableStates,
      printing: {
        profiles: printing.profiles,
        activeProfileId: printing.activeProfileId,
        kitchenProfileId: printing.kitchenProfileId,
        autoPrintReceipt: printing.autoPrintReceipt,
        autoPrintKitchen: printing.autoPrintKitchen,
        showPreviewAfterPayment: printing.showPreviewAfterPayment,
        business: printing.business,
      },
    };

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `vira-pos-yedek-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(url);
    pushToast("Yedek indirildi.", "success");
  }

  async function importBackup(event) {
    const file = event.currentTarget.files?.[0];
    if (!file) return;
    error = "";

    try {
      const parsed = JSON.parse(await file.text());
      if (!parsed || typeof parsed !== "object") {
        throw new Error("Yedek dosyası okunamadı.");
      }

      if (Array.isArray(parsed.tickets)) {
        pos.tickets = parsed.tickets.map(sanitizeTicket).filter(Boolean);
      }
      if (parsed.tableStates && typeof parsed.tableStates === "object") {
        pos.tableStates = parsed.tableStates;
      }
      if (parsed.settings?.tables?.length) {
        settings.tables = parsed.settings.tables
          .filter((table) => table && table.id && table.name)
          .map((table) => ({
            id: String(table.id),
            name: String(table.name),
            zone: String(table.zone || "Salon"),
          }));
      }
      if (parsed.settings?.trendyolCommission !== undefined) {
        settings.trendyolCommission = clampCommission(parsed.settings.trendyolCommission);
      }
      if (Array.isArray(parsed.settings?.onlineAutoItems)) {
        settings.onlineAutoItems = [
          ...new Set(
            parsed.settings.onlineAutoItems
              .map((id) => String(id || "").trim())
              .filter(Boolean),
          ),
        ];
      }
      if (Array.isArray(parsed.printing?.profiles) && parsed.printing.profiles.length) {
        Object.assign(printing, {
          profiles: parsed.printing.profiles,
          activeProfileId: parsed.printing.activeProfileId || parsed.printing.profiles[0].id,
          kitchenProfileId: parsed.printing.kitchenProfileId || "",
          autoPrintReceipt: Boolean(parsed.printing.autoPrintReceipt),
          autoPrintKitchen: Boolean(parsed.printing.autoPrintKitchen),
          showPreviewAfterPayment: parsed.printing.showPreviewAfterPayment !== false,
          business: { ...printing.business, ...(parsed.printing.business || {}) },
        });
        savePrinting();
        loadPrinting();
      }
      persistTickets();
      saveSettings();
      await syncImportedTickets(pos.tickets);
      pushToast("Yedek geri yüklendi.", "success");
    } catch (err) {
      error = err?.message || "Yedek geri yüklenemedi.";
    } finally {
      event.currentTarget.value = "";
    }
  }
</script>

<dialog
  class="sheet settings-sheet"
  bind:this={dialogEl}
  aria-label="Ayarlar"
  onclick={handleBackdrop}
  onclose={() => onClose?.()}
>
    <header class="sheet-head">
      <h2>Ayarlar</h2>
      <button class="btn icon" onclick={onClose} aria-label="Kapat">
        <X size={18} />
      </button>
    </header>

    <div class="sheet-body">
      {#if error}
        <p class="settings-error" role="alert">
          <CircleAlert size={16} />
          {error}
        </p>
      {/if}

      <section class="settings-group">
        <h3><Database size={16} /> Bağlantı</h3>
        <div class="field">
          <label for="set-pb-url">PocketBase adresi</label>
          <input
            id="set-pb-url"
            class="input"
            type="url"
            bind:value={pocketbaseUrl}
            placeholder="https://pocketbase.example.com"
          />
          <span class="help">Menü, ürünler ve personel hesapları bu adresten okunur.</span>
        </div>
        <div class="field">
          <label for="set-auth-collection">Yetkili koleksiyonu</label>
          <input
            id="set-auth-collection"
            class="input"
            type="text"
            bind:value={authCollection}
            placeholder="_superusers"
          />
          <span class="help">Personel girişi bu koleksiyondaki kayıtlar üzerinden yapılır.</span>
        </div>
        {#if menu.restaurants.length > 1}
          <div class="field">
            <label for="set-restaurant">Restoran</label>
            <select
              id="set-restaurant"
              class="select"
              value={menu.restaurantId}
              onchange={(event) => {
                menu.restaurantId = event.currentTarget.value;
                settings.restaurantId = event.currentTarget.value;
                saveSettings();
                onReloadMenu?.();
              }}
            >
              {#each menu.restaurants as restaurant (restaurant.id)}
                <option value={restaurant.id}>{restaurant.name}</option>
              {/each}
            </select>
            <span class="help">Bu terminalin menüsü seçilen restorandan okunur.</span>
          </div>
        {/if}
        <p class="help sync-state" class:warn={settingsSync.status === "error" || settingsSync.status === "local"}>
          {#if settingsSync.status === "synced"}
            Masalar, mutfak akışı ve yazıcı ayarları PocketBase'de bu restoranın tüm terminalleriyle ortak tutuluyor.
            Yazdırılan profil ve ses her terminalde ayrı.
          {:else if settingsSync.status === "pulling"}
            Ortak ayarlar PocketBase'den okunuyor…
          {:else if settingsSync.message}
            {settingsSync.message}
          {:else}
            Ortak ayarlar giriş yapıldıktan sonra PocketBase'den okunur.
          {/if}
        </p>
        <p class="help sync-state" class:warn={ticketsSync.status === "error" || ticketsSync.status === "local"}>
          {#if ticketsSync.status === "synced"}
            Adisyonlar PocketBase'de saklanıyor ve diğer terminallerle canlı paylaşılıyor.
          {:else if ticketsSync.status === "pulling"}
            Adisyonlar PocketBase'den okunuyor…
          {:else if ticketsSync.message}
            {ticketsSync.message}
          {:else}
            Adisyonlar giriş yapıldıktan sonra PocketBase'e senkronize edilir.
          {/if}
        </p>
        <button class="pill soft sm" onclick={applyConnection}>
          <Save size={14} />
          Bağlantıyı kaydet
        </button>
      </section>

      <section class="settings-group">
        <h3><Printer size={16} /> Yazıcı</h3>
        <p class="help">
          Aktif profil: <strong>{activeProfile()?.name}</strong>. Kağıt genişliği, Türkçe karakter
          tablosu, kesim, PrintBridge bağlantısı ve otomatik yazdırma Yazıcı ekranındadır.
        </p>
        <button
          class="pill soft sm"
          onclick={() => {
            pos.screen = "printers";
            onClose?.();
          }}
        >
          <Printer size={14} />
          Yazıcı ekranını aç
        </button>
      </section>

      <section class="settings-group">
        <h3><Volume2 size={16} /> Ses</h3>
        <label class="check">
          <input type="checkbox" bind:checked={soundEnabled} />
          <span class="box">
            {#if soundEnabled}
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="#fff"
                stroke-width="3"
                stroke-linecap="round"
                stroke-linejoin="round"
                width="12"
                height="12"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
            {/if}
          </span>
          <span>Yeni adisyon sesini çal</span>
        </label>
      </section>

      <section class="settings-group">
        <h3><ChefHat size={16} /> Mutfak takibi</h3>
        <label class="check">
          <input type="checkbox" bind:checked={kitchenFlow} />
          <span class="box">
            {#if kitchenFlow}
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="#fff"
                stroke-width="3"
                stroke-linecap="round"
                stroke-linejoin="round"
                width="12"
                height="12"
              >
                <path d="M20 6 9 17l-5-5" />
              </svg>
            {/if}
          </span>
          <span>Mutfak ekranını ve hazırlık adımlarını göster</span>
        </label>
        <p class="help">
          Kapalıyken adisyon açılır, mutfak fişi basılır ve ödeme alınınca masa boşalır;
          arada "Hazırlanıyor / Hazır" adımı yoktur.
        </p>
      </section>

      <section class="settings-group">
        <h3><Percent size={16} /> Online sipariş giderleri</h3>
        <div class="field">
          <label for="set-trendyol-commission">Trendyol komisyon oranı (%)</label>
          <input
            id="set-trendyol-commission"
            class="input"
            type="number"
            min="0"
            max="100"
            step="0.1"
            bind:value={trendyolCommission}
          />
          <span class="help">
            Online/Trendyol siparişlerinin raporlarda (Bugün ve Gider Raporu) net kârdan
            düşülecek komisyon yüzdesi. Tüm terminallerle paylaşılır.
          </span>
        </div>

        <div class="field">
          <span class="label">Otomatik eklenecek gider kalemleri (her online siparişe 1 adet)</span>
          {#if settings.onlineAutoItems.length}
            <ul class="auto-item-list">
              {#each settings.onlineAutoItems as itemId (itemId)}
                {@const item = menu.items.find((entry) => entry.id === itemId)}
                {@const cost = item ? recipeCost(item.id) : null}
                <li>
                  <div class="auto-item-info">
                    <strong class:muted={!item}>{item?.name || "Silinmiş ürün"}</strong>
                    <span class="help">
                      1 adet · 0 ₺
                      {#if item}
                        {#if cost !== null}
                          · Maliyet: {formatCurrency(cost)}
                        {:else}
                          · <span class="badge outline">Reçete yok</span>
                        {/if}
                      {/if}
                    </span>
                  </div>
                  <button
                    class="btn icon danger"
                    type="button"
                    onclick={() => removeOnlineAutoItem(itemId)}
                    aria-label="{item?.name || 'Kalemi'} kaldır"
                  >
                    <Trash2 size={15} />
                  </button>
                </li>
              {/each}
            </ul>
          {/if}
          <div class="add-auto-item">
            <SearchSelect
              bind:value={selectedAutoItemId}
              groups={autoItemGroups}
              placeholder="Menüden ürün seçin (ör. Benzin parası)"
              ariaLabel="Otomatik online gider kalemi"
              emptyText="Eşleşen ürün yok"
            />
            <button
              class="pill soft sm"
              type="button"
              onclick={handleAddOnlineAutoItem}
              disabled={!selectedAutoItemId}
            >
              <Plus size={14} />
              Ekle
            </button>
          </div>
          <span class="help">
            Menüde tanımlı 0 TL'lik gider ürünlerini (ör. Benzin parası, Paket gideri) seçin.
            Her online siparişe otomatik 1'er adet eklenir; reçete maliyetleri gider raporuna
            yansır, ciroyu değiştirmez.
          </span>
        </div>
      </section>

      <section class="settings-group">
        <h3><LayoutGrid size={16} /> Masalar</h3>
        <ul class="table-list">
          {#each settings.tables as table (table.id)}
            <li>
              <span class="table-zone label">{table.zone}</span>
              <input
                class="input"
                type="text"
                value={table.name}
                aria-label="{table.name} adı"
                onchange={(event) => renameTable(table.id, event.currentTarget.value)}
              />
              <button
                class="btn icon danger"
                onclick={() => removeTable(table.id)}
                aria-label="{table.name} masasını sil"
              >
                <Trash2 size={15} />
              </button>
            </li>
          {/each}
        </ul>
        <div class="add-table">
          <input
            class="input"
            type="text"
            placeholder="Masa adı"
            bind:value={tableName}
            onkeydown={(event) => event.key === "Enter" && handleAddTable()}
          />
          <select class="select" bind:value={tableZone}>
            {#each zones as zone (zone)}
              <option value={zone}>{zone}</option>
            {/each}
          </select>
          <button class="pill soft sm" onclick={handleAddTable}>
            <Plus size={14} />
            Ekle
          </button>
        </div>
      </section>

      <section class="settings-group">
        <h3><Download size={16} /> Yedek</h3>
        <p class="help">
          Adisyonlar ve masa listesi bu terminalde saklanır. JSON yedeği ile başka
          bir terminale aktarabilirsiniz.
        </p>
        <div class="backup-actions">
          <button class="btn outline" onclick={exportBackup}>
            <Download size={16} />
            Dışa aktar
          </button>
          <label class="btn outline">
            <Upload size={16} />
            İçe aktar
            <input
              class="visually-hidden"
              type="file"
              accept="application/json"
              onchange={importBackup}
            />
          </label>
        </div>
      </section>
    </div>

    <footer class="sheet-foot">
      <button class="pill muted" onclick={onClose}>Kapat</button>
      <button class="pill primary" onclick={() => {
          applyTerminal();
          onClose?.();
        }}>
        <Save size={16} />
        Kaydet
      </button>
    </footer>
</dialog>

<style>
  .settings-sheet { max-width: 620px; }
  .sheet-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    padding: var(--space-4) var(--space-5);
    border-bottom: 1px solid var(--border);
  }

  .sheet-head h2 {
    font-size: var(--text-lg);
    font-weight: var(--weight-bold);
  }

  .sheet-body {
    padding: var(--space-5);
    display: flex;
    flex-direction: column;
    gap: var(--space-6);
    overflow-y: auto;
  }

  .settings-error {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-3);
    border-radius: var(--radius-md);
    background: var(--danger-soft);
    color: var(--danger-strong);
    font-size: var(--text-sm);
  }

  .settings-group {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    align-items: flex-start;
  }

  .settings-group h3 {
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: var(--text-sm);
    font-weight: var(--weight-bold);
    letter-spacing: var(--tracking-caps);
    text-transform: uppercase;
    color: var(--fg-muted);
  }

  .settings-group .field { width: 100%; }

  .table-list {
    list-style: none;
    margin: 0;
    padding: 0;
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
    max-height: 260px;
    overflow-y: auto;
  }

  .table-list li {
    display: grid;
    grid-template-columns: 72px minmax(0, 1fr) auto;
    align-items: center;
    gap: var(--space-2);
  }

  .table-zone { overflow: hidden; text-overflow: ellipsis; }

  .add-table {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 140px auto;
    gap: var(--space-2);
    width: 100%;
    align-items: center;
  }

  .auto-item-list {
    list-style: none;
    margin: 0 0 var(--space-2);
    padding: 0;
    width: 100%;
    display: flex;
    flex-direction: column;
    gap: var(--space-2);
  }

  .auto-item-list li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
    background: var(--muted);
    border: 1px solid var(--border);
    border-radius: var(--radius-md);
  }

  .auto-item-info {
    display: flex;
    flex-direction: column;
    gap: 2px;
    min-width: 0;
  }

  .auto-item-info strong {
    font-size: var(--text-sm);
  }

  .add-auto-item {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    gap: var(--space-2);
    width: 100%;
    align-items: center;
  }

  .backup-actions { display: flex; gap: var(--space-2); }

  .btn.icon.danger { color: var(--danger-strong); }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    padding: 0;
    margin: -1px;
    overflow: hidden;
    clip: rect(0 0 0 0);
    white-space: nowrap;
    border: 0;
  }

  .sheet-foot {
    display: flex;
    align-items: center;
    justify-content: flex-end;
    gap: var(--space-2);
    padding: var(--space-4) var(--space-5);
    border-top: 1px solid var(--border);
  }

  @media (max-width: 767px) {
    .add-table { grid-template-columns: minmax(0, 1fr); }
    .table-list li { grid-template-columns: minmax(0, 1fr) auto; }
    .table-zone { display: none; }
  }
  .sync-state.warn { color: var(--warning-strong, #a15c00); }
</style>
