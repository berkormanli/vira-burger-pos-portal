/**
 * Printer profiles and the two ways a document reaches paper:
 *
 * - `browser`: the receipt is printed with the browser's own printing, from a
 *   hidden frame or a small window. Paper size, margins, layout, fonts, logo
 *   and QR are set per profile. Chrome started with `--kiosk-printing`, or
 *   Edge with the `SilentPrintingEnabled` policy, prints without a dialog.
 * - `printbridge`: ESC/POS bytes are posted to the PrintBridge service on the
 *   terminal (http://127.0.0.1:9100). No dialog, cutter and cash drawer
 *   included.
 *
 * Several profiles can be kept side by side so a terminal can switch between
 * paper widths, code tables and transports from the receipt screen.
 */

import { CODE_TABLES, ENCODINGS } from "./escpos.js";
import {
  calibrationBlocks,
  charsPerLine,
  codepageBlocks,
  kitchenBlocks,
  receiptBlocks,
  renderEscPos,
  testBlocks,
} from "./layout.js";
import {
  DARKNESS,
  FONT_OPTIONS,
  LAYOUTS,
  LOGO_STYLES,
  PAGE_MODES,
  fitThermal,
  fontOption,
  layoutOf,
  measurePage,
  pageGeometry,
  renderHtml,
  renderPrintPage,
} from "./html.js";
import { uid } from "../format.js";

const STORAGE_KEY = "vira_pos_print_v1";
/** Bumped when new ready-made profiles are added, so they reach old terminals. */
const PRESET_VERSION = 2;
const LEGACY_SETTINGS_KEY = "vira_pos_settings_v1";

export const DOCUMENT_KINDS = [
  { value: "receipt", label: "Müşteri fişi" },
  { value: "bill", label: "Ön adisyon (hesap)" },
  { value: "kitchen", label: "Mutfak fişi" },
  { value: "test", label: "Test fişi" },
  { value: "calibration", label: "Genişlik / hiza testi" },
  { value: "codepage", label: "Kod sayfası testi (ESC/POS)" },
];

export const TRANSPORTS = [
  {
    value: "browser",
    label: "Tarayıcı (bu bilgisayardan)",
    short: "Tarayıcı",
  },
  {
    value: "printbridge",
    label: "PrintBridge (ESC/POS servisi)",
    short: "PrintBridge",
  },
];

export const PRINT_METHODS = [
  { value: "iframe", label: "Gizli çerçeve (önerilen)" },
  { value: "popup", label: "Küçük pencere" },
];

export const SIZE_OPTIONS = [
  { value: "normal", label: "Normal" },
  { value: "tall", label: "Yüksek (2× boy)" },
  { value: "wide", label: "Geniş (2× en)" },
  { value: "double", label: "Büyük (2× en ve boy)" },
];

export const CUT_OPTIONS = [
  { value: "partial", label: "Kısmi kesim" },
  { value: "full", label: "Tam kesim" },
  { value: "none", label: "Kesme yok" },
];

export const DRAWER_OPTIONS = [
  { value: "never", label: "Açma" },
  { value: "cash", label: "Nakit ödemede aç" },
  { value: "always", label: "Her müşteri fişinde aç" },
];

export { CODE_TABLES, ENCODINGS, DARKNESS, FONT_OPTIONS, LAYOUTS, LOGO_STYLES, PAGE_MODES };
export { fitThermal, fontOption, layoutOf, pageGeometry };
export { fitPreview } from "./html.js";

export function defaultProfile(overrides = {}) {
  return {
    id: uid("printer"),
    name: "Yeni profil",
    transport: "browser",
    bridgeUrl: "http://127.0.0.1:9100",
    paper: "80",
    font: "A",
    charsPerLine: 0,
    encoding: "cp857",
    codeTable: 13,
    brandSize: "double",
    totalSize: "tall",
    kitchenSize: "double",
    invertTitle: false,
    cut: "partial",
    feedLines: 4,
    openDrawer: "never",
    beep: false,
    copies: 1,
    showUnitPrice: true,
    showIngredients: true,
    showNotes: true,
    showCashier: true,
    showVatNote: true,
    showQr: false,
    qrSizeMm: 0,
    // Browser output.
    browserLayout: "thermal",
    pageMode: "roll-auto",
    pageWidthMm: 0,
    pageHeightMm: 297,
    contentWidthMm: 0,
    contentAlign: "center",
    marginTop: 3,
    marginBottom: 3,
    marginLeft: 0,
    marginRight: 0,
    endFeedMm: 0,
    fontFamily: "courier",
    fontSizePt: 0,
    lineHeight: 1.25,
    darkness: "normal",
    currency: "TL",
    showLogo: false,
    logoWidth: 60,
    logoStyle: "gray",
    logoReplacesName: false,
    copyBreak: true,
    printMethod: "iframe",
    printDelay: 150,
    closePopup: true,
    ...overrides,
  };
}

/** The ready-made profiles a terminal starts with, one per common setup. */
function presetProfiles(legacyPaper = "80") {
  return [
    defaultProfile({
      id: "preset-browser",
      name: `Tarayıcı · ${legacyPaper} mm · Termal`,
      transport: "browser",
      paper: legacyPaper,
    }),
    defaultProfile({
      id: "preset-browser-modern",
      name: "Tarayıcı · 80 mm · Modern",
      transport: "browser",
      paper: "80",
      browserLayout: "modern",
      fontFamily: "arial",
      currency: "₺",
      darkness: "dark",
      showLogo: true,
      brandSize: "double",
    }),
    defaultProfile({
      id: "preset-browser-58",
      name: "Tarayıcı · 58 mm · Termal",
      transport: "browser",
      paper: "58",
      brandSize: "tall",
      kitchenSize: "tall",
      darkness: "dark",
    }),
    defaultProfile({
      id: "preset-browser-a5",
      name: "Tarayıcı · A5 (ofis yazıcısı)",
      transport: "browser",
      paper: "80",
      browserLayout: "modern",
      pageMode: "A5",
      contentWidthMm: 110,
      marginTop: 10,
      marginBottom: 10,
      fontFamily: "segoe",
      fontSizePt: 11,
      currency: "₺",
      showLogo: true,
    }),
    defaultProfile({
      id: "preset-bridge-80-857",
      name: "PrintBridge · 80 mm · PC857",
      transport: "printbridge",
      paper: "80",
      encoding: "cp857",
      codeTable: 13,
    }),
    defaultProfile({
      id: "preset-bridge-80-1254",
      name: "PrintBridge · 80 mm · WPC1254",
      transport: "printbridge",
      paper: "80",
      encoding: "cp1254",
      codeTable: 53,
    }),
    defaultProfile({
      id: "preset-bridge-58-857",
      name: "PrintBridge · 58 mm · PC857",
      transport: "printbridge",
      paper: "58",
      encoding: "cp857",
      codeTable: 13,
      brandSize: "tall",
      kitchenSize: "tall",
    }),
  ];
}

const DEFAULT_BUSINESS = {
  name: "VIRA BURGER",
  subtitle: "",
  headerLines: "",
  footer: "Bizi tercih ettiğiniz için teşekkürler!\nMali değeri yoktur.",
  qrText: "",
  qrCaption: "",
  /** Logo as a data URL; drawn only on browser output. */
  logo: "",
};

export const printing = $state({
  profiles: [],
  activeProfileId: "",
  kitchenProfileId: "",
  autoPrintReceipt: false,
  autoPrintKitchen: false,
  showPreviewAfterPayment: true,
  business: { ...DEFAULT_BUSINESS },
  /** Live status of the last job, shown next to print buttons. */
  job: { state: "idle", message: "" },
});

function sanitizeProfile(raw) {
  if (!raw || typeof raw !== "object" || !raw.id) return null;
  const base = defaultProfile();
  const profile = { ...base, ...raw };
  // Profiles saved before the browser options existed.
  if (raw.browserMargin !== undefined && raw.marginTop === undefined) {
    profile.marginTop = Number(raw.browserMargin) || 0;
    profile.marginBottom = Number(raw.browserMargin) || 0;
  }
  delete profile.browserMargin;
  profile.paper = profile.paper === "58" ? "58" : "80";
  profile.font = profile.font === "B" ? "B" : "A";
  profile.transport = profile.transport === "browser" ? "browser" : "printbridge";
  profile.codeTable = Number.isFinite(Number(profile.codeTable)) ? Number(profile.codeTable) : 13;
  profile.feedLines = Math.max(0, Math.min(12, Number(profile.feedLines) || 0));
  profile.copies = Math.max(1, Math.min(5, Number(profile.copies) || 1));
  profile.charsPerLine = Number(profile.charsPerLine) || 0;
  for (const key of ["pageWidthMm", "pageHeightMm", "contentWidthMm", "marginTop", "marginBottom", "marginLeft", "marginRight", "endFeedMm", "fontSizePt", "qrSizeMm", "printDelay"]) {
    profile[key] = Math.max(0, Number(profile[key]) || 0);
  }
  profile.lineHeight = Math.max(1, Math.min(2, Number(profile.lineHeight) || 1.25));
  profile.logoWidth = Math.max(10, Math.min(100, Number(profile.logoWidth) || 60));
  if (!PAGE_MODES.some((entry) => entry.value === profile.pageMode)) profile.pageMode = "roll-auto";
  if (!FONT_OPTIONS.some((entry) => entry.value === profile.fontFamily)) profile.fontFamily = "courier";
  if (profile.browserLayout !== "modern") profile.browserLayout = "thermal";
  if (profile.browserLayout === "thermal") profile.fontFamily = fontOption(profile.fontFamily, "thermal").value;
  return profile;
}

/** Hints from the settings of the first app version, used on a first run. */
function legacyHints() {
  const hints = { paper: "80", autoPrint: false };
  try {
    const legacy = JSON.parse(window.localStorage.getItem(LEGACY_SETTINGS_KEY) || "null");
    if (legacy?.printerWidth === "58mm") hints.paper = "58";
    if (legacy?.autoPrint === true) hints.autoPrint = true;
  } catch {
    // Old settings are only a hint for the first run.
  }
  return hints;
}

export function loadPrinting() {
  if (typeof window === "undefined") return;

  const hints = legacyHints();
  try {
    const raw = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "null");
    if (raw && typeof raw === "object") {
      applyPrinting(raw);
    } else {
      printing.profiles = presetProfiles(hints.paper);
      // Until a PrintBridge is confirmed, the browser profile is the safe start.
      printing.activeProfileId = "preset-browser";
      printing.autoPrintReceipt = hints.autoPrint;
    }
  } catch (error) {
    console.error("Yazıcı ayarları okunamadı:", error);
    printing.profiles = presetProfiles(hints.paper);
    printing.activeProfileId = "preset-browser";
  }

  if (!printing.profiles.some((profile) => profile.id === printing.activeProfileId)) {
    printing.activeProfileId = printing.profiles[0].id;
  }
}

/**
 * Applies stored printer settings (from localStorage or PocketBase). With
 * `keepDeviceChoice`, the printer this terminal prints receipts and kitchen
 * slips on is kept when it still exists: that choice belongs to the device.
 */
export function applyPrinting(raw, { keepDeviceChoice = false } = {}) {
  if (!raw || typeof raw !== "object") return;
  const hints = typeof window === "undefined" ? { paper: "80" } : legacyHints();

  let profiles = Array.isArray(raw.profiles)
    ? raw.profiles.map(sanitizeProfile).filter(Boolean)
    : [];
  if ((raw.presetVersion || 1) < PRESET_VERSION) {
    // Add the ready-made profiles this terminal has not seen yet.
    const known = new Set(profiles.map((profile) => profile.id));
    profiles = [
      ...profiles,
      ...presetProfiles(hints.paper).filter((profile) => !known.has(profile.id)),
    ];
  }
  // Browser profiles first: they are what this terminal prints with.
  profiles = [
    ...profiles.filter((profile) => profile.transport === "browser"),
    ...profiles.filter((profile) => profile.transport !== "browser"),
  ];

  const previousActive = printing.activeProfileId;
  const previousKitchen = printing.kitchenProfileId;
  printing.profiles = profiles.length ? profiles : presetProfiles(hints.paper);
  const exists = (id) => Boolean(id) && printing.profiles.some((profile) => profile.id === id);

  printing.activeProfileId =
    keepDeviceChoice && exists(previousActive)
      ? previousActive
      : raw.activeProfileId || printing.profiles[0].id;
  printing.kitchenProfileId =
    keepDeviceChoice && (previousKitchen === "" || exists(previousKitchen))
      ? previousKitchen
      : raw.kitchenProfileId || "";
  printing.autoPrintReceipt = Boolean(raw.autoPrintReceipt);
  printing.autoPrintKitchen = Boolean(raw.autoPrintKitchen);
  printing.showPreviewAfterPayment = raw.showPreviewAfterPayment !== false;
  printing.business = { ...DEFAULT_BUSINESS, ...(raw.business || {}) };

  if (!exists(printing.activeProfileId)) {
    printing.activeProfileId = printing.profiles[0].id;
  }
}

/** Printer settings as stored (localStorage and PocketBase). */
export function printingSnapshot() {
  return {
    presetVersion: PRESET_VERSION,
    profiles: $state.snapshot(printing.profiles),
    activeProfileId: printing.activeProfileId,
    kitchenProfileId: printing.kitchenProfileId,
    autoPrintReceipt: printing.autoPrintReceipt,
    autoPrintKitchen: printing.autoPrintKitchen,
    showPreviewAfterPayment: printing.showPreviewAfterPayment,
    business: $state.snapshot(printing.business),
  };
}

export const PRINTING_STORAGE_KEY = STORAGE_KEY;

/** Set by settings-sync.js: called after every local save. */
let saveHook = null;
export function onPrintingSaved(fn) {
  saveHook = fn;
}

export function savePrinting() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(printingSnapshot()));
  } catch (error) {
    console.error("Yazıcı ayarları kaydedilemedi:", error);
  }
  saveHook?.();
}

/** Writes the local cache only, without notifying the sync. */
export function cachePrinting() {
  const hook = saveHook;
  saveHook = null;
  try {
    savePrinting();
  } finally {
    saveHook = hook;
  }
}

loadPrinting();

/* ── Profiles ─────────────────────────────────────────────────────────── */

export function profileById(id) {
  return printing.profiles.find((profile) => profile.id === id) || null;
}

export function activeProfile() {
  return profileById(printing.activeProfileId) || printing.profiles[0];
}

export function kitchenProfile() {
  return profileById(printing.kitchenProfileId) || activeProfile();
}

export function setActiveProfile(id) {
  if (!profileById(id)) return;
  printing.activeProfileId = id;
  savePrinting();
}

export function updateProfile(id, patch) {
  printing.profiles = printing.profiles.map((profile) =>
    profile.id === id ? sanitizeProfile({ ...profile, ...patch }) : profile,
  );
  savePrinting();
}

export function addProfile(fromId = null) {
  const source = fromId ? profileById(fromId) : null;
  const profile = defaultProfile(
    source
      ? { ...source, id: uid("printer"), name: `${source.name} (kopya)` }
      : {},
  );
  printing.profiles = [...printing.profiles, profile];
  printing.activeProfileId = profile.id;
  savePrinting();
  return profile;
}

export function removeProfile(id) {
  if (printing.profiles.length <= 1) return false;
  printing.profiles = printing.profiles.filter((profile) => profile.id !== id);
  if (printing.activeProfileId === id) printing.activeProfileId = printing.profiles[0].id;
  if (printing.kitchenProfileId === id) printing.kitchenProfileId = "";
  savePrinting();
  return true;
}

export function resetPresets() {
  const presets = presetProfiles();
  const custom = printing.profiles.filter((profile) => !profile.id.startsWith("preset-"));
  printing.profiles = [...presets, ...custom];
  if (!profileById(printing.activeProfileId)) printing.activeProfileId = presets[0].id;
  savePrinting();
}

export function profileSummary(profile) {
  if (profile.transport === "browser") {
    const geo = pageGeometry(profile);
    const page = PAGE_MODES.find((entry) => entry.value === geo.mode)?.label || geo.mode;
    const font = fontOption(profile.fontFamily, layoutOf(profile));
    return [
      `Sayfa: ${geo.pageWidth} mm · ${page}`,
      `İçerik: ${geo.content} mm · ${layoutOf(profile) === "modern" ? "Modern" : `Termal ${charsPerLine(profile)} karakter`}`,
      `Yazı: ${font.label} · ${DARKNESS.find((entry) => entry.value === profile.darkness)?.label || "Normal"}`,
      `Boşluk: üst ${profile.marginTop} · alt ${profile.marginBottom} · sol ${profile.marginLeft} · sağ ${profile.marginRight} mm`,
    ];
  }
  const encoding = ENCODINGS.find((entry) => entry.value === profile.encoding)?.label || profile.encoding;
  const table = Number(profile.codeTable) < 0 ? "gönderilmez" : profile.codeTable;
  return [
    `Kağıt: ${profile.paper} mm · Font ${profile.font} · ${charsPerLine(profile)} karakter`,
    `Karakter: ${encoding}`,
    `ESC t: ${table}`,
    `Kesim: ${CUT_OPTIONS.find((entry) => entry.value === profile.cut)?.label || profile.cut} · ${profile.feedLines} satır boşluk`,
  ];
}

/* ── Documents ────────────────────────────────────────────────────────── */

/** Lays out a document for a profile. */
export function documentBlocks(kind, data, profile) {
  const business = printing.business;
  if (kind === "kitchen") return kitchenBlocks(data, profile);
  if (kind === "test") return testBlocks(profile, business, profileSummary(profile));
  if (kind === "codepage") return codepageBlocks(profile);
  if (kind === "calibration") {
    const geo = pageGeometry(profile);
    return calibrationBlocks(profile, [
      profile.transport === "browser"
        ? `Sayfa ${geo.pageWidth} mm · İçerik ${geo.content} mm`
        : `${profile.paper} mm · ${charsPerLine(profile)} karakter`,
    ]);
  }
  return receiptBlocks(data, profile, business, { kind });
}

export function previewHtml(kind, data, profile) {
  return renderHtml(documentBlocks(kind, data, profile), profile, printing.business);
}

/* ── Logo ─────────────────────────────────────────────────────────────── */

/**
 * Stores an uploaded logo, scaled to at most 576 px wide (the dot width of an
 * 80 mm printer) on a white background.
 */
export async function setLogoFromFile(file) {
  if (!file) return;
  if (!file.type.startsWith("image/")) throw new Error("Bir görsel dosyası seçin.");
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 576 / bitmap.width);
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close?.();

  let url = canvas.toDataURL("image/png");
  if (url.length > 300_000) url = canvas.toDataURL("image/jpeg", 0.85);
  printing.business = { ...printing.business, logo: url };
  savePrinting();
}

export function removeLogo() {
  printing.business = { ...printing.business, logo: "" };
  savePrinting();
}

/* ── Transports ───────────────────────────────────────────────────────── */

function bridgeBase(profile) {
  return String(profile.bridgeUrl || "http://127.0.0.1:9100").trim().replace(/\/+$/, "");
}

async function fetchWithTimeout(url, options = {}, timeout = 8000) {
  const controller = new AbortController();
  const timer = window.setTimeout(() => controller.abort(), timeout);
  try {
    return await fetch(url, { ...options, signal: controller.signal });
  } finally {
    window.clearTimeout(timer);
  }
}

function describeBridgeError(error) {
  if (error?.name === "AbortError") {
    return "PrintBridge yanıt vermedi (zaman aşımı).";
  }
  if (error instanceof TypeError) {
    return "PrintBridge'e ulaşılamadı. Servis çalışıyor mu, adres doğru mu?";
  }
  return error?.message || "PrintBridge hatası.";
}

/**
 * Sends raw ESC/POS bytes. The service exposes `/print/raw`; older builds
 * use `/raw`, which is tried when the first one is missing.
 */
async function sendToBridge(profile, bytes) {
  const base = bridgeBase(profile);
  const body = JSON.stringify({ data: Array.from(bytes) });
  const headers = { "Content-Type": "application/json" };

  let response = await fetchWithTimeout(`${base}/print/raw`, { method: "POST", headers, body });
  if (response.status === 404 || response.status === 405) {
    response = await fetchWithTimeout(`${base}/raw`, { method: "POST", headers, body });
  }
  if (!response.ok) {
    const text = (await response.text().catch(() => "")).trim();
    throw new Error(text || `PrintBridge ${response.status} döndürdü.`);
  }
}

export async function checkBridge(profile) {
  const base = bridgeBase(profile);
  try {
    const health = await fetchWithTimeout(`${base}/health`, {}, 4000);
    if (!health.ok) throw new Error(`PrintBridge ${health.status} döndürdü.`);
    let status = null;
    try {
      const response = await fetchWithTimeout(`${base}/status`, {}, 4000);
      if (response.ok) status = await response.json();
    } catch {
      // /status is optional.
    }
    const connected = status?.connected;
    return {
      ok: true,
      message:
        connected === false
          ? "Servis çalışıyor ama yazıcı bağlı değil."
          : connected === true
            ? "Servis çalışıyor, yazıcı bağlı."
            : "Servis çalışıyor.",
      status,
    };
  } catch (error) {
    return { ok: false, message: describeBridgeError(error) };
  }
}

let frame = null;

function wait(ms) {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

/** Lays out the page (fonts, images, page height) and prints it. */
async function prepareAndPrint(target, profile) {
  const doc = target.document;
  await Promise.all(
    [...doc.images].map((img) => (img.decode ? img.decode().catch(() => {}) : null)),
  );
  try {
    await doc.fonts?.ready;
  } catch {
    // Font loading is best effort.
  }
  fitThermal(doc.body);
  measurePage(doc, profile);
  await wait(Math.max(0, Math.min(5000, Number(profile.printDelay) || 0)));
  target.focus();
  target.print();
}

async function printInFrame(html, profile) {
  frame?.remove();
  frame = document.createElement("iframe");
  frame.setAttribute("aria-hidden", "true");
  frame.tabIndex = -1;
  // Off-screen but laid out at a real size, so the page can be measured.
  frame.style.cssText =
    "position:fixed;left:-10000px;top:0;width:1200px;height:1200px;border:0;";
  document.body.appendChild(frame);

  const doc = frame.contentDocument;
  doc.open();
  doc.write(html);
  doc.close();
  await prepareAndPrint(frame.contentWindow, profile);
}

async function printInPopup(html, profile) {
  const geo = pageGeometry(profile);
  const width = Math.round((geo.pageWidth * 96) / 25.4) + 40;
  const popup = window.open("", "vira-pos-print", `popup=yes,width=${Math.max(320, width)},height=720`);
  if (!popup) {
    throw new Error("Açılır pencere engellendi. Tarayıcıda bu siteye izin verin ya da \"Gizli çerçeve\" yöntemini seçin.");
  }
  popup.document.open();
  popup.document.write(html);
  popup.document.close();
  await prepareAndPrint(popup, profile);
  if (profile.closePopup !== false) popup.close();
}

/**
 * Prints a document with a profile.
 * @param {"receipt"|"bill"|"kitchen"|"test"|"codepage"} kind
 */
export async function printDocument(kind, data = {}, { profile = null, copies = null } = {}) {
  const target = profile || (kind === "kitchen" ? kitchenProfile() : activeProfile());
  if (!target) {
    return { ok: false, message: "Yazıcı profili yok." };
  }

  const blocks = documentBlocks(kind, data, target);
  const count = copies ?? (kind === "receipt" || kind === "bill" ? target.copies : 1);
  printing.job = { state: "printing", message: `${target.name} yazdırılıyor…` };

  try {
    if (target.transport === "printbridge") {
      const drawer =
        kind === "receipt" &&
        (target.openDrawer === "always" ||
          (target.openDrawer === "cash" && data?.method === "cash"));
      await sendToBridge(target, renderEscPos(blocks, target, { drawer, copies: count }));
    } else {
      const page = renderPrintPage(blocks, target, printing.business, {
        copies: count,
        title: DOCUMENT_KINDS.find((entry) => entry.value === kind)?.label,
      });
      if (target.printMethod === "popup") await printInPopup(page, target);
      else await printInFrame(page, target);
    }
    const message =
      target.transport === "printbridge"
        ? `Yazıcıya gönderildi · ${target.name}`
        : `Yazdırıldı · ${target.name}`;
    printing.job = { state: "done", message };
    return { ok: true, message };
  } catch (error) {
    const message =
      target.transport === "printbridge"
        ? describeBridgeError(error)
        : error?.message || "Yazdırılamadı.";
    printing.job = { state: "error", message };
    return { ok: false, message };
  }
}

/** Bytes of a document, for the "download .bin" debug action. */
export function documentBytes(kind, data, profile) {
  return renderEscPos(documentBlocks(kind, data, profile), profile, { copies: 1 });
}

/* ── Sample data for the preview and test prints ──────────────────────── */

export function sampleData(kind) {
  const now = new Date().toISOString();
  const lines = [
    { name: "Vira Burger", quantity: 2, price: 460, removedIngredients: ["Füme antrikot"], note: "" },
    { name: "Trüf & Parmesanlı Patates", quantity: 1, price: 120, removedIngredients: [], note: "Az tuzlu" },
    { name: "Ayran", quantity: 2, price: 60, removedIngredients: [], note: "" },
  ];
  const total = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  if (kind === "kitchen") {
    return { table: "Masa 4", guestName: "Ahmet", ticketId: "A-123456", createdAt: now, note: "Önce içecekler", lines, cashier: "Kasiyer" };
  }
  return {
    id: kind === "bill" ? "A-123456" : "F-123456",
    table: "Masa 4",
    guestName: "Ahmet",
    note: "",
    method: "cash",
    createdAt: now,
    total,
    tendered: 1200,
    change: 1200 - total,
    cashier: "Kasiyer",
    lines,
  };
}
