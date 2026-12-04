<script>
  import {
    Printer,
    Plus,
    Copy,
    Trash2,
    PlugZap,
    LoaderCircle,
    CircleCheck,
    CircleAlert,
    Download,
    RotateCcw,
    Info,
    ImagePlus,
  } from "lucide-svelte";
  import {
    printing,
    savePrinting,
    setActiveProfile,
    updateProfile,
    addProfile,
    removeProfile,
    resetPresets,
    checkBridge,
    printDocument,
    previewHtml,
    documentBytes,
    sampleData,
    setLogoFromFile,
    removeLogo,
    fitPreview,
    pageGeometry,
    layoutOf,
    DOCUMENT_KINDS,
    TRANSPORTS,
    PRINT_METHODS,
    SIZE_OPTIONS,
    CUT_OPTIONS,
    DRAWER_OPTIONS,
    CODE_TABLES,
    ENCODINGS,
    PAGE_MODES,
    FONT_OPTIONS,
    DARKNESS,
    LAYOUTS,
    LOGO_STYLES,
  } from "../printing/print.svelte.js";
  import { charsPerLine, PRINTABLE_MM } from "../printing/layout.js";
  import { pushToast } from "../pos.svelte.js";

  let kind = $state("receipt");
  let busy = $state(false);
  let bridge = $state({ state: "idle", message: "" });
  let paperWrap = $state();

  let profile = $derived(
    printing.profiles.find((entry) => entry.id === printing.activeProfileId) ||
      printing.profiles[0],
  );
  let isBrowser = $derived(profile?.transport === "browser");
  let layout = $derived(layoutOf(profile));
  let geometry = $derived(pageGeometry(profile));
  let html = $derived(profile ? previewHtml(kind, sampleData(kind), profile) : "");
  let autoCpl = $derived(profile ? charsPerLine({ ...profile, charsPerLine: 0 }) : 48);
  let presetTable = $derived(
    CODE_TABLES.some((entry) => entry.value === Number(profile?.codeTable))
      ? String(profile.codeTable)
      : "custom",
  );
  let kinds = $derived(
    DOCUMENT_KINDS.filter((entry) => entry.value !== "codepage" || !isBrowser),
  );

  // The monospace preview is sized from the font's real glyph width.
  $effect(() => {
    html;
    if (!paperWrap) return;
    const frameId = requestAnimationFrame(() => fitPreview(paperWrap));
    return () => cancelAnimationFrame(frameId);
  });

  $effect(() => {
    if (isBrowser && kind === "codepage") kind = "calibration";
  });

  function set(field, value) {
    updateProfile(profile.id, { [field]: value });
  }

  function setNumber(field, value) {
    set(field, value === "" ? 0 : Number(value));
  }

  function setGlobal(field, value) {
    printing[field] = value;
    savePrinting();
  }

  function setBusiness(field, value) {
    printing.business = { ...printing.business, [field]: value };
    savePrinting();
  }

  async function testConnection() {
    bridge = { state: "checking", message: "Kontrol ediliyor…" };
    const result = await checkBridge(profile);
    bridge = { state: result.ok ? "ok" : "error", message: result.message };
  }

  async function printSample() {
    if (busy) return;
    busy = true;
    const result = await printDocument(kind, sampleData(kind), { profile, copies: 1 });
    busy = false;
    pushToast(result.message, result.ok ? "success" : "error");
  }

  function downloadBytes() {
    const bytes = documentBytes(kind, sampleData(kind), profile);
    const blob = new Blob([bytes], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${kind}-${profile.paper}mm-${profile.encoding}-t${profile.codeTable}.bin`;
    link.click();
    URL.revokeObjectURL(url);
  }

  async function handleLogo(event) {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";
    if (!file) return;
    try {
      await setLogoFromFile(file);
      if (!profile.showLogo) set("showLogo", true);
      pushToast("Logo yüklendi.", "success");
    } catch (error) {
      pushToast(error?.message || "Logo yüklenemedi.", "error");
    }
  }

  function handleRemove() {
    if (printing.profiles.length <= 1) return;
    if (!confirm(`"${profile.name}" profili silinsin mi?`)) return;
    removeProfile(profile.id);
  }

  $effect(() => {
    // A different profile may point at a different service.
    profile?.id;
    bridge = { state: "idle", message: "" };
  });
</script>

{#snippet toggle(checked, label, onchange, help = "")}
  <label class="check">
    <input type="checkbox" {checked} onchange={(event) => onchange(event.currentTarget.checked)} />
    <span class="box">
      {#if checked}
        <svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" width="12" height="12">
          <path d="M20 6 9 17l-5-5" />
        </svg>
      {/if}
    </span>
    <span class="check-text">
      {label}
      {#if help}<small>{help}</small>{/if}
    </span>
  </label>
{/snippet}

{#snippet numberField(label, field, { min = 0, max = 500, step = 1, placeholder = "", help = "" } = {})}
  <label class="field">
    <span>{label}</span>
    <input
      class="input"
      type="number"
      {min}
      {max}
      {step}
      {placeholder}
      value={profile[field] || (placeholder ? "" : 0)}
      onchange={(event) => setNumber(field, event.currentTarget.value)}
    />
    {#if help}<small class="help">{help}</small>{/if}
  </label>
{/snippet}

{#snippet sizeSelect(label, field)}
  <label class="field">
    <span>{label}</span>
    <select class="select" value={profile[field]} onchange={(event) => set(field, event.currentTarget.value)}>
      {#each SIZE_OPTIONS as entry (entry.value)}<option value={entry.value}>{entry.label}</option>{/each}
    </select>
  </label>
{/snippet}

{#snippet currencySeg()}
  <div class="field">
    <span>Para birimi</span>
    <div class="seg" role="group" aria-label="Para birimi">
      <button class:active={profile.currency !== "₺"} onclick={() => set("currency", "TL")}>1.250,00 TL</button>
      <button class:active={profile.currency === "₺"} onclick={() => set("currency", "₺")}>₺1.250,00</button>
    </div>
  </div>
{/snippet}

<section class="printers">
  <div class="config">
    <!-- Profile -->
    <section class="card group">
      <header class="group-head">
        <h2>Yazıcı profili</h2>
        <div class="group-actions">
          <button class="btn sm outline" onclick={() => addProfile()} title="Yeni profil">
            <Plus size={14} /> Yeni
          </button>
          <button class="btn sm outline" onclick={() => addProfile(profile.id)} title="Profili kopyala">
            <Copy size={14} /> Kopyala
          </button>
          <button
            class="btn sm outline danger-text"
            onclick={handleRemove}
            disabled={printing.profiles.length <= 1}
            title="Profili sil"
            aria-label="Profili sil"
          >
            <Trash2 size={14} />
          </button>
        </div>
      </header>

      <div class="profile-chips" role="group" aria-label="Aktif profil">
        {#each printing.profiles as entry (entry.id)}
          <button
            class="chip"
            aria-pressed={entry.id === profile.id}
            onclick={() => setActiveProfile(entry.id)}
          >
            <span class="dotmark {entry.transport === 'printbridge' ? 'bridge' : 'browser'}"></span>
            {entry.name}
          </button>
        {/each}
      </div>
      <p class="help">
        Seçili profil, Sipariş ekranındaki tüm fişlerde kullanılır. Ayarları değiştirdikçe
        önizleme anında güncellenir. Bir ayarı denemek için profili <strong>Kopyala</strong>,
        değiştir ve test bas; doğru olanı bulana kadar profiller arasında geçebilirsiniz.
      </p>

      <div class="grid-2">
        <label class="field">
          <span>Profil adı</span>
          <input class="input" type="text" value={profile.name} oninput={(event) => set("name", event.currentTarget.value)} />
        </label>
        <label class="field">
          <span>Mutfak fişi profili</span>
          <select
            class="select"
            value={printing.kitchenProfileId}
            onchange={(event) => setGlobal("kitchenProfileId", event.currentTarget.value)}
          >
            <option value="">Aktif profil ile aynı</option>
            {#each printing.profiles as entry (entry.id)}
              <option value={entry.id}>{entry.name}</option>
            {/each}
          </select>
        </label>
      </div>
    </section>

    <!-- Method -->
    <section class="card group">
      <header class="group-head"><h2>Yazdırma yöntemi</h2></header>
      <div class="seg" role="group" aria-label="Yazdırma yöntemi">
        {#each TRANSPORTS as entry (entry.value)}
          <button class:active={profile.transport === entry.value} onclick={() => set("transport", entry.value)}>
            {entry.label}
          </button>
        {/each}
      </div>

      {#if isBrowser}
        <div class="grid-3">
          <div class="field span-2">
            <span>Yazdırma şekli</span>
            <div class="seg" role="group" aria-label="Yazdırma şekli">
              {#each PRINT_METHODS as entry (entry.value)}
                <button class:active={profile.printMethod === entry.value} onclick={() => set("printMethod", entry.value)}>
                  {entry.label}
                </button>
              {/each}
            </div>
          </div>
          {@render numberField("Yazdırmadan önce bekle (ms)", "printDelay", { max: 5000, step: 50, help: "Logo geç yükleniyorsa artırın" })}
        </div>
        {#if profile.printMethod === "popup"}
          <div class="toggles">
            {@render toggle(profile.closePopup !== false, "Yazdırınca pencereyi kapat", (value) => set("closePopup", value))}
          </div>
        {/if}
        <div class="tip">
          <Info size={16} />
          <div>
            <strong>Tek tuşla, diyalogsuz yazdırma</strong>
            <p>
              Chrome'u <code>--kiosk-printing</code> ile başlatın (kısayol hedefinin sonuna ekleyin)
              ya da Edge'de <code>SilentPrintingEnabled</code> ilkesini açın. Fiş, varsayılan
              yazıcıya diyalog açılmadan gider. Fiş yazıcısını Windows'ta varsayılan yapın, sürücüde
              kağıdı 80/58 mm rulo seçin ve ölçeği %100 bırakın.
            </p>
          </div>
        </div>
      {:else}
        <div class="bridge-row">
          <label class="field grow">
            <span>PrintBridge adresi</span>
            <input
              class="input"
              type="url"
              value={profile.bridgeUrl}
              placeholder="http://127.0.0.1:9100"
              onchange={(event) => set("bridgeUrl", event.currentTarget.value.trim())}
            />
          </label>
          <button class="btn outline bridge-test" onclick={testConnection} disabled={bridge.state === "checking"}>
            {#if bridge.state === "checking"}
              <LoaderCircle class="spin" size={16} />
            {:else}
              <PlugZap size={16} />
            {/if}
            Bağlantıyı test et
          </button>
        </div>
        {#if bridge.message}
          <p class="bridge-status {bridge.state}" role="status">
            {#if bridge.state === "ok"}<CircleCheck size={15} />{:else if bridge.state === "error"}<CircleAlert size={15} />{/if}
            {bridge.message}
          </p>
        {/if}
        <p class="help">
          Fiş, ESC/POS komutları olarak terminaldeki PrintBridge servisine gönderilir: işletim
          sistemi diyaloğu açılmaz, kesici ve para çekmecesi de buradan yönetilir.
        </p>
      {/if}
    </section>

    {#if isBrowser}
      <!-- Page -->
      <section class="card group">
        <header class="group-head">
          <h2>Sayfa ve kağıt</h2>
          <span class="muted head-note">Sayfa {geometry.pageWidth} mm · içerik {geometry.content} mm</span>
        </header>
        <div class="grid-3">
          <div class="field">
            <span>Rulo genişliği</span>
            <div class="seg" role="group" aria-label="Rulo genişliği">
              <button class:active={profile.paper === "80"} onclick={() => set("paper", "80")}>80 mm</button>
              <button class:active={profile.paper === "58"} onclick={() => set("paper", "58")}>58 mm</button>
            </div>
          </div>
          <label class="field span-2">
            <span>Sayfa boyutu</span>
            <select class="select" value={profile.pageMode} onchange={(event) => set("pageMode", event.currentTarget.value)}>
              {#each PAGE_MODES as entry (entry.value)}<option value={entry.value}>{entry.label}</option>{/each}
            </select>
          </label>
        </div>

        <div class="grid-4">
          {#if profile.pageMode !== "A4" && profile.pageMode !== "A5"}
            {@render numberField("Sayfa genişliği (mm)", "pageWidthMm", { max: 300, step: 0.5, placeholder: `${profile.paper}`, help: "Boş: rulo genişliği" })}
          {/if}
          {#if profile.pageMode === "custom"}
            {@render numberField("Sayfa yüksekliği (mm)", "pageHeightMm", { max: 2000, step: 1, placeholder: "297" })}
          {/if}
          {@render numberField("İçerik genişliği (mm)", "contentWidthMm", { max: 300, step: 0.5, placeholder: `${PRINTABLE_MM[profile.paper]}`, help: "Yazdırılabilir alan; kenar kesiliyorsa azaltın" })}
          <div class="field">
            <span>Hizalama</span>
            <div class="seg" role="group" aria-label="İçerik hizası">
              <button class:active={profile.contentAlign !== "left"} onclick={() => set("contentAlign", "center")}>Orta</button>
              <button class:active={profile.contentAlign === "left"} onclick={() => set("contentAlign", "left")}>Sol</button>
            </div>
          </div>
        </div>

        <div class="grid-4">
          {@render numberField("Üst boşluk (mm)", "marginTop", { max: 50, step: 0.5 })}
          {@render numberField("Alt boşluk (mm)", "marginBottom", { max: 50, step: 0.5 })}
          {@render numberField("Sol boşluk (mm)", "marginLeft", { max: 50, step: 0.5 })}
          {@render numberField("Sağ boşluk (mm)", "marginRight", { max: 50, step: 0.5 })}
        </div>

        <div class="grid-4">
          {@render numberField("Sonda ek boşluk (mm)", "endFeedMm", { max: 80, step: 1, help: "Kesici / yırtma payı" })}
          <label class="field">
            <span>Müşteri fişi kopya</span>
            <select class="select" value={profile.copies} onchange={(event) => set("copies", Number(event.currentTarget.value))}>
              {#each [1, 2, 3] as count (count)}<option value={count}>{count}</option>{/each}
            </select>
          </label>
        </div>
        <div class="toggles">
          {@render toggle(profile.copyBreak !== false, "Her kopya ayrı sayfa (ayrı kesim)", (value) => set("copyBreak", value), "Kapalıysa kopyalar kesik çizgiyle alt alta basılır")}
        </div>
      </section>

      <!-- Type -->
      <section class="card group">
        <header class="group-head"><h2>Yazı ve düzen</h2></header>
        <div class="field">
          <span>Düzen</span>
          <div class="seg" role="group" aria-label="Fiş düzeni">
            {#each LAYOUTS as entry (entry.value)}
              <button class:active={layout === entry.value} onclick={() => set("browserLayout", entry.value)}>{entry.label}</button>
            {/each}
          </div>
        </div>

        <div class="grid-3">
          <label class="field">
            <span>Yazı tipi</span>
            <select class="select" value={profile.fontFamily} onchange={(event) => set("fontFamily", event.currentTarget.value)}>
              {#each FONT_OPTIONS as entry (entry.value)}
                <option value={entry.value} disabled={layout === "thermal" && !entry.mono}>
                  {entry.label}{layout === "thermal" && !entry.mono ? " (yalnız Modern)" : ""}
                </option>
              {/each}
            </select>
          </label>
          {#if layout === "thermal"}
            <div class="field">
              <span>Yazı sıklığı</span>
              <div class="seg" role="group" aria-label="Yazı sıklığı">
                <button class:active={profile.font === "A"} onclick={() => set("font", "A")}>Normal</button>
                <button class:active={profile.font === "B"} onclick={() => set("font", "B")}>Sık</button>
              </div>
            </div>
            {@render numberField("Satır başına karakter", "charsPerLine", { max: 96, placeholder: `Otomatik (${autoCpl})`, help: "Az karakter = büyük yazı" })}
          {:else}
            {@render numberField("Yazı boyutu (pt)", "fontSizePt", { max: 24, step: 0.5, placeholder: "Otomatik", help: "Boş: içerik genişliğine göre" })}
            {@render numberField("Satır aralığı", "lineHeight", { min: 1, max: 2, step: 0.05 })}
          {/if}
        </div>

        <div class="grid-3">
          <div class="field span-2">
            <span>Koyuluk</span>
            <div class="seg" role="group" aria-label="Yazı koyuluğu">
              {#each DARKNESS as entry (entry.value)}
                <button class:active={(profile.darkness || "normal") === entry.value} onclick={() => set("darkness", entry.value)}>{entry.label}</button>
              {/each}
            </div>
            <small class="help">Termal yazıcı sürücüleri ince yazıyı soluk basar; koyu daha okunaklıdır.</small>
          </div>
          {#if layout === "thermal"}
            {@render numberField("Satır aralığı", "lineHeight", { min: 1, max: 2, step: 0.05 })}
          {/if}
        </div>
        {@render currencySeg()}
      </section>

      <!-- Logo -->
      <section class="card group">
        <header class="group-head"><h2>Logo</h2></header>
        <div class="logo-row">
          <div class="logo-thumb">
            {#if printing.business.logo}
              <img src={printing.business.logo} alt="Fiş logosu" />
            {:else}
              <span class="muted">Logo yok</span>
            {/if}
          </div>
          <div class="logo-actions">
            <label class="btn outline">
              <ImagePlus size={16} />
              {printing.business.logo ? "Logoyu değiştir" : "Logo yükle"}
              <input class="visually-hidden" type="file" accept="image/*" onchange={handleLogo} />
            </label>
            {#if printing.business.logo}
              <button class="btn ghost danger-text" onclick={removeLogo}>
                <Trash2 size={16} />
                Kaldır
              </button>
            {/if}
          </div>
        </div>
        <div class="toggles">
          {@render toggle(profile.showLogo, "Bu profilde logoyu bas", (value) => set("showLogo", value))}
          {@render toggle(profile.logoReplacesName, "Logo varken işletme adını yazma", (value) => set("logoReplacesName", value))}
        </div>
        <div class="grid-2">
          {@render numberField("Logo genişliği (%)", "logoWidth", { min: 10, max: 100, step: 5 })}
          <label class="field">
            <span>Logo baskısı</span>
            <select class="select" value={profile.logoStyle} onchange={(event) => set("logoStyle", event.currentTarget.value)}>
              {#each LOGO_STYLES as entry (entry.value)}<option value={entry.value}>{entry.label}</option>{/each}
            </select>
          </label>
        </div>
      </section>
    {:else}
      <!-- ESC/POS paper and characters -->
      <section class="card group">
        <header class="group-head"><h2>Kağıt ve karakterler</h2></header>
        <div class="grid-3">
          <div class="field">
            <span>Kağıt genişliği</span>
            <div class="seg" role="group" aria-label="Kağıt genişliği">
              <button class:active={profile.paper === "80"} onclick={() => set("paper", "80")}>80 mm</button>
              <button class:active={profile.paper === "58"} onclick={() => set("paper", "58")}>58 mm</button>
            </div>
          </div>
          <div class="field">
            <span>Yazı tipi</span>
            <div class="seg" role="group" aria-label="Yazı tipi">
              <button class:active={profile.font === "A"} onclick={() => set("font", "A")}>Font A</button>
              <button class:active={profile.font === "B"} onclick={() => set("font", "B")}>Font B (küçük)</button>
            </div>
          </div>
          {@render numberField("Satır başına karakter", "charsPerLine", { max: 96, placeholder: `Otomatik (${autoCpl})`, help: "80 mm'de bazı yazıcılar 42 karakterdir." })}
        </div>

        <div class="grid-3">
          <label class="field">
            <span>Karakter kodlaması</span>
            <select class="select" value={profile.encoding} onchange={(event) => set("encoding", event.currentTarget.value)}>
              {#each ENCODINGS as entry (entry.value)}
                <option value={entry.value}>{entry.label}</option>
              {/each}
            </select>
          </label>
          <label class="field">
            <span>Kod tablosu (ESC t)</span>
            <select
              class="select"
              value={presetTable}
              onchange={(event) => {
                if (event.currentTarget.value !== "custom") set("codeTable", Number(event.currentTarget.value));
              }}
            >
              {#each CODE_TABLES as entry (entry.value)}
                <option value={String(entry.value)}>{entry.label}</option>
              {/each}
              <option value="custom">Özel numara…</option>
            </select>
          </label>
          <label class="field">
            <span>Tablo numarası</span>
            <input
              class="input"
              type="number"
              min="-1"
              max="255"
              value={profile.codeTable}
              onchange={(event) => set("codeTable", Number(event.currentTarget.value))}
            />
            <small class="help">Türkçe harfler bozuksa "Kod sayfası testi" basın.</small>
          </label>
        </div>
      </section>
    {/if}

    <!-- Content -->
    <section class="card group">
      <header class="group-head"><h2>Fiş içeriği</h2></header>
      <div class="grid-3">
        {@render sizeSelect("İşletme adı boyutu", "brandSize")}
        {@render sizeSelect("Toplam satırı boyutu", "totalSize")}
        {@render sizeSelect("Mutfak ürün satırı", "kitchenSize")}
      </div>
      <div class="toggles">
        {@render toggle(profile.showUnitPrice, "Birim fiyatı göster", (value) => set("showUnitPrice", value))}
        {@render toggle(profile.showIngredients, "Çıkarılan malzemeleri yaz", (value) => set("showIngredients", value))}
        {@render toggle(profile.showNotes, "Ürün ve adisyon notlarını yaz", (value) => set("showNotes", value))}
        {@render toggle(profile.showCashier, "Kasiyer adını yaz", (value) => set("showCashier", value))}
        {@render toggle(profile.showVatNote, "\"KDV dahildir\" satırı", (value) => set("showVatNote", value))}
        {@render toggle(profile.invertTitle, "Fiş başlığı ters (beyaz/siyah)", (value) => set("invertTitle", value))}
        {@render toggle(profile.showQr, "Alt bilgide QR kod", (value) => set("showQr", value), "İçeriği aşağıda, \"Fiş üst ve alt bilgisi\" bölümünde")}
      </div>
      {#if isBrowser && profile.showQr}
        <div class="grid-3">
          {@render numberField("QR boyutu (mm)", "qrSizeMm", { max: 80, step: 1, placeholder: `${Math.round(geometry.content * 0.4)}` })}
        </div>
      {/if}
    </section>

    {#if !isBrowser}
      <!-- End of slip -->
      <section class="card group">
        <header class="group-head"><h2>Kesim, çekmece, kopya</h2></header>
        <div class="grid-4">
          <label class="field">
            <span>Kesim</span>
            <select class="select" value={profile.cut} onchange={(event) => set("cut", event.currentTarget.value)}>
              {#each CUT_OPTIONS as entry (entry.value)}<option value={entry.value}>{entry.label}</option>{/each}
            </select>
          </label>
          <label class="field">
            <span>Kesim öncesi boşluk</span>
            <input class="input" type="number" min="0" max="12" value={profile.feedLines} onchange={(event) => set("feedLines", Number(event.currentTarget.value))} />
          </label>
          <label class="field">
            <span>Para çekmecesi</span>
            <select class="select" value={profile.openDrawer} onchange={(event) => set("openDrawer", event.currentTarget.value)}>
              {#each DRAWER_OPTIONS as entry (entry.value)}<option value={entry.value}>{entry.label}</option>{/each}
            </select>
          </label>
          <label class="field">
            <span>Müşteri fişi kopya</span>
            <select class="select" value={profile.copies} onchange={(event) => set("copies", Number(event.currentTarget.value))}>
              {#each [1, 2, 3] as count (count)}<option value={count}>{count}</option>{/each}
            </select>
          </label>
        </div>
        <div class="toggles">
          {@render toggle(profile.beep, "Yazdırınca yazıcı bip sesi çalsın", (value) => set("beep", value), "Destekleyen yazıcılarda")}
        </div>
      </section>
    {/if}

    <!-- Automation -->
    <section class="card group">
      <header class="group-head"><h2>Otomatik yazdırma</h2></header>
      <div class="toggles">
        {@render toggle(printing.autoPrintReceipt, "Ödeme alınınca müşteri fişini otomatik yazdır", (value) => setGlobal("autoPrintReceipt", value))}
        {@render toggle(printing.showPreviewAfterPayment, "Ödemeden sonra fiş önizlemesini göster", (value) => setGlobal("showPreviewAfterPayment", value), "Kapalıysa ve otomatik yazdırma açıksa, ödeme tek dokunuşta biter")}
        {@render toggle(printing.autoPrintKitchen, "Adisyon açılınca mutfak fişini otomatik yazdır", (value) => setGlobal("autoPrintKitchen", value), "Sonradan eklenen ürünler Adisyon panelindeki \"Mutfağa gönder\" ile yalnızca yenileri basar")}
      </div>
    </section>

    <!-- Business -->
    <section class="card group">
      <header class="group-head"><h2>Fiş üst ve alt bilgisi</h2></header>
      <div class="grid-2">
        <label class="field">
          <span>İşletme adı</span>
          <input class="input" type="text" value={printing.business.name} oninput={(event) => setBusiness("name", event.currentTarget.value)} />
        </label>
        <label class="field">
          <span>Alt başlık</span>
          <input class="input" type="text" placeholder="Örn. Kadıköy Şubesi" value={printing.business.subtitle} oninput={(event) => setBusiness("subtitle", event.currentTarget.value)} />
        </label>
      </div>
      <label class="field">
        <span>Adres / telefon (her satır ayrı)</span>
        <textarea class="textarea" rows="2" placeholder={"Caferağa Mah. ...\nTel: 0216 ..."} value={printing.business.headerLines} oninput={(event) => setBusiness("headerLines", event.currentTarget.value)}></textarea>
      </label>
      <label class="field">
        <span>Alt bilgi</span>
        <textarea class="textarea" rows="2" value={printing.business.footer} oninput={(event) => setBusiness("footer", event.currentTarget.value)}></textarea>
      </label>
      <div class="grid-2">
        <label class="field">
          <span>QR kod içeriği</span>
          <input class="input" type="text" placeholder="https://instagram.com/…" value={printing.business.qrText} oninput={(event) => setBusiness("qrText", event.currentTarget.value)} />
        </label>
        <label class="field">
          <span>QR altı yazısı</span>
          <input class="input" type="text" placeholder="Bizi takip edin" value={printing.business.qrCaption} oninput={(event) => setBusiness("qrCaption", event.currentTarget.value)} />
        </label>
      </div>
    </section>

    <button class="btn sm ghost reset" onclick={resetPresets}>
      <RotateCcw size={14} />
      Hazır profilleri geri yükle
    </button>
  </div>

  <!-- Preview -->
  <aside class="preview card">
    <header class="group-head">
      <h2>Önizleme</h2>
      <span class="muted cpl">
        {#if isBrowser}
          {geometry.pageWidth} mm sayfa · {layout === "modern" ? "Modern" : `${charsPerLine(profile)} karakter`}
        {:else}
          {profile.paper} mm · {charsPerLine(profile)} karakter
        {/if}
      </span>
    </header>

    <div class="kind-rail" role="group" aria-label="Belge türü">
      {#each kinds as entry (entry.value)}
        <button class="chip" aria-pressed={kind === entry.value} onclick={() => (kind = entry.value)}>
          {entry.label}
        </button>
      {/each}
    </div>

    {#if kind === "codepage"}
      <p class="help">
        Her satır farklı bir kod tablosu seçip Türkçe harfleri basar. Kağıtta doğru okunan satırın
        numarasını ve kodlamasını bu profile girin. Ekran önizlemesi bozulmayı gösteremez.
      </p>
    {:else if kind === "calibration"}
      <p class="help">
        Cetvel içerik genişliği kadardır. Sağ ucu kesiliyorsa içerik genişliğini azaltın, kağıt
        kenarında boşluk kalıyorsa artırın; kaymışsa sol boşlukla düzeltin.
      </p>
    {/if}

    <div class="paper-wrap" bind:this={paperWrap}>
      <div
        class="paper"
        style={isBrowser
          ? `padding:${profile.marginTop}mm ${profile.marginRight}mm ${profile.marginBottom}mm ${profile.marginLeft}mm;width:${geometry.pageWidth}mm;align-items:${profile.contentAlign === "left" ? "flex-start" : "center"}`
          : ""}
      >
        {@html html}
      </div>
    </div>

    <div class="preview-actions">
      <button class="pill primary" onclick={printSample} disabled={busy}>
        {#if busy}<LoaderCircle class="spin" size={16} />{:else}<Printer size={16} />{/if}
        Örnek yazdır
      </button>
      {#if !isBrowser}
        <button
          class="btn outline"
          onclick={downloadBytes}
          title="ESC/POS çıktısını dosya olarak indir (hata ayıklama)"
        >
          <Download size={16} />
          .bin
        </button>
      {/if}
    </div>
    {#if printing.job.message}
      <p class="job {printing.job.state}" role="status">{printing.job.message}</p>
    {/if}
  </aside>
</section>

<style>
  .printers {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(320px, 400px);
    gap: var(--space-4);
    align-items: start;
  }

  .config {
    display: flex;
    flex-direction: column;
    gap: var(--space-4);
    min-width: 0;
  }

  .group {
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
  }

  .group-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: var(--space-3);
    flex-wrap: wrap;
  }

  .group-head h2 {
    font-size: var(--text-base);
    font-weight: var(--weight-bold);
  }

  .head-note { font-size: var(--text-xs); font-variant-numeric: tabular-nums; }

  .group-actions { display: flex; gap: var(--space-2); }
  .danger-text { color: var(--danger-strong); }

  .profile-chips, .kind-rail {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2);
  }

  .profile-chips .chip { min-height: 40px; }

  .dotmark.bridge { background: var(--success); }
  .dotmark.browser { background: var(--info); }

  .grid-2, .grid-3, .grid-4 {
    display: grid;
    gap: var(--space-3);
    align-items: start;
  }

  .grid-2 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .grid-3 { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .grid-4 { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .span-2 { grid-column: span 2; }

  .field small.help { font-weight: var(--weight-regular); }

  .seg { flex-wrap: wrap; }

  .bridge-row {
    display: flex;
    align-items: flex-end;
    gap: var(--space-2);
  }

  .bridge-row .grow { flex: 1 1 auto; min-width: 0; }
  .bridge-test { height: 40px; }

  .bridge-status {
    display: flex;
    align-items: center;
    gap: var(--space-2);
    padding: var(--space-2) var(--space-3);
    border-radius: var(--radius-md);
    font-size: var(--text-sm);
    background: var(--muted);
  }

  .bridge-status.ok { background: var(--success-soft); color: var(--success-strong); }
  .bridge-status.error { background: var(--danger-soft); color: var(--danger-strong); }

  .tip {
    display: flex;
    gap: var(--space-3);
    padding: var(--space-3) var(--space-4);
    border-radius: var(--radius-lg);
    background: var(--info-soft);
    color: var(--info-strong);
    font-size: var(--text-sm);
  }

  .tip :global(svg) { flex: none; margin-top: 2px; }
  .tip p { margin-top: 2px; color: var(--fg); }
  .tip code {
    font-family: var(--font-mono);
    font-size: var(--text-xs);
    background: rgba(255, 255, 255, .7);
    padding: 1px 5px;
    border-radius: 6px;
  }

  .toggles {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: var(--space-3) var(--space-4);
  }

  .check { align-items: flex-start; }
  .check .box { margin-top: 2px; }
  .check-text { display: flex; flex-direction: column; }
  .check-text small { font-size: var(--text-xs); color: var(--fg-muted); }

  .logo-row {
    display: flex;
    align-items: center;
    gap: var(--space-4);
  }

  .logo-thumb {
    width: 120px;
    height: 72px;
    flex: none;
    display: grid;
    place-items: center;
    border: 1px dashed var(--border);
    border-radius: var(--radius-md);
    background: #fff;
    font-size: var(--text-xs);
    overflow: hidden;
  }

  .logo-thumb img { max-width: 100%; max-height: 100%; object-fit: contain; }
  .logo-actions { display: flex; flex-wrap: wrap; gap: var(--space-2); }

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

  .reset { align-self: flex-start; color: var(--fg-muted); }

  .preview {
    position: sticky;
    top: 0;
    display: flex;
    flex-direction: column;
    gap: var(--space-3);
    max-height: calc(100vh - 140px);
    overflow-y: auto;
  }

  .cpl { font-size: var(--text-xs); font-variant-numeric: tabular-nums; }

  .kind-rail .chip { padding: 5px 12px; font-size: var(--text-xs); }

  .paper-wrap {
    display: flex;
    justify-content: center;
    padding: var(--space-3) var(--space-2);
    background: var(--muted);
    border-radius: var(--radius-lg);
    overflow-x: auto;
  }

  .paper {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    align-items: center;
    flex: none;
    padding: 4mm 1.5mm;
    background: #fff;
    box-shadow: var(--shadow-card);
    border-radius: 2px;
  }

  .preview-actions {
    display: flex;
    gap: var(--space-2);
  }

  .preview-actions .pill { flex: 1 1 auto; }
  .preview-actions .btn { height: auto; }

  .job { font-size: var(--text-xs); color: var(--fg-muted); }
  .job.error { color: var(--danger-strong); }
  .job.done { color: var(--success-strong); }

  @media (max-width: 1279px) {
    .printers { grid-template-columns: minmax(0, 1fr) 340px; }
    .grid-4 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .grid-3 { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .span-2 { grid-column: 1 / -1; }
    .toggles { grid-template-columns: minmax(0, 1fr); }
  }

  @media (max-width: 1023px) {
    .printers { grid-template-columns: minmax(0, 1fr); }
    .preview { position: static; max-height: none; order: -1; }
  }

  @media (max-width: 767px) {
    .grid-2, .grid-3, .grid-4 { grid-template-columns: minmax(0, 1fr); }
    .bridge-row { flex-direction: column; align-items: stretch; }
    .logo-row { flex-direction: column; align-items: flex-start; }
  }
</style>
