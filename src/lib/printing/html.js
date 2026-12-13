/**
 * HTML output of receipts, for the on-screen preview and for printing from
 * the browser.
 *
 * Two layouts:
 * - `thermal`: fixed-width text exactly like an ESC/POS printer lays it out,
 *   set in a monospace font sized so `charsPerLine` characters fill the
 *   content width.
 * - `modern`: proportional type with real alignment, a smaller secondary
 *   size, "₺", the logo and a drawn QR code.
 */

import { charsPerLine, currencyOf, toLines, PRINTABLE_MM } from "./layout.js";
import { qrSvg } from "./qr.js";

export const LAYOUTS = [
  { value: "thermal", label: "Termal (eş aralıklı, yazıcıyla birebir)" },
  { value: "modern", label: "Modern (orantılı yazı, ₺, logo)" },
];

export const PAGE_MODES = [
  { value: "roll-auto", label: "Rulo · uzunluk içeriğe göre ölçülsün" },
  { value: "roll-driver", label: "Rulo · uzunluğu yazıcı sürücüsü belirlesin" },
  { value: "custom", label: "Özel boyut (genişlik × yükseklik)" },
  { value: "A5", label: "A5 sayfa (148 × 210 mm)" },
  { value: "A4", label: "A4 sayfa (210 × 297 mm)" },
];

export const FONT_OPTIONS = [
  { value: "courier", label: "Courier New", css: '"Courier New", Courier, monospace', mono: true },
  { value: "consolas", label: "Consolas", css: 'Consolas, "Courier New", monospace', mono: true },
  { value: "lucida", label: "Lucida Console", css: '"Lucida Console", "Courier New", monospace', mono: true },
  { value: "mono", label: "Sistem eş aralıklı", css: 'ui-monospace, Menlo, Consolas, "Courier New", monospace', mono: true },
  { value: "arial", label: "Arial", css: 'Arial, "Helvetica Neue", Helvetica, sans-serif' },
  { value: "segoe", label: "Segoe UI / sistem yazısı", css: '"Segoe UI", system-ui, -apple-system, sans-serif' },
  { value: "tahoma", label: "Tahoma", css: "Tahoma, Verdana, sans-serif" },
  { value: "verdana", label: "Verdana", css: "Verdana, Geneva, sans-serif" },
  { value: "georgia", label: "Georgia (tırnaklı)", css: 'Georgia, "Times New Roman", serif' },
];

export const DARKNESS = [
  // Darkness thickens the strokes rather than the weight, so bold text
  // stays distinguishable in fonts that only ship regular and bold.
  { value: "normal", label: "Normal", weight: 400, bold: 700, stroke: "0px" },
  { value: "dark", label: "Koyu", weight: 400, bold: 800, stroke: "0.3px" },
  { value: "darker", label: "Çok koyu", weight: 500, bold: 900, stroke: "0.55px" },
];

export const LOGO_STYLES = [
  { value: "original", label: "Orijinal" },
  { value: "gray", label: "Gri tonlama" },
  { value: "mono", label: "Siyah-beyaz (termal için net)" },
];

const LOGO_FILTER = {
  original: "none",
  gray: "grayscale(1)",
  mono: "grayscale(1) contrast(6) brightness(1.15)",
};

export function fontOption(value, layout = "thermal") {
  const option = FONT_OPTIONS.find((entry) => entry.value === value) || FONT_OPTIONS[0];
  // The thermal layout aligns columns with spaces: it needs a monospace font.
  if (layout === "thermal" && !option.mono) return FONT_OPTIONS[0];
  return option;
}

/** Page and content size in millimetres. */
export function pageGeometry(profile) {
  const browser = profile?.transport === "browser";
  const paper = profile?.paper === "58" ? 58 : 80;
  const mode = browser ? profile.pageMode || "roll-auto" : "roll-driver";

  let pageWidth = browser && Number(profile.pageWidthMm) > 0 ? Number(profile.pageWidthMm) : paper;
  let pageHeight = null;
  if (mode === "A4") {
    pageWidth = 210;
    pageHeight = 297;
  } else if (mode === "A5") {
    pageWidth = 148;
    pageHeight = 210;
  } else if (mode === "custom") {
    pageHeight = Number(profile.pageHeightMm) > 0 ? Number(profile.pageHeightMm) : 297;
  }

  const fallback = PRINTABLE_MM[profile?.paper] || 72;
  const wanted = browser && Number(profile.contentWidthMm) > 0 ? Number(profile.contentWidthMm) : fallback;
  return { mode, pageWidth, pageHeight, content: Math.min(wanted, pageWidth) };
}

export function layoutOf(profile) {
  return profile?.transport === "browser" && profile.browserLayout === "modern" ? "modern" : "thermal";
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function rulerSvg(widthMm) {
  const whole = Math.floor(widthMm);
  let ticks = "";
  let labels = "";
  for (let i = 0; i <= whole; i += 1) {
    const height = i % 10 === 0 ? 5 : i % 5 === 0 ? 3.5 : 2;
    ticks += `<line x1="${i}" x2="${i}" y1="0" y2="${height}"/>`;
    if (i % 10 === 0 && i > 0 && i < whole) {
      labels += `<text x="${i}" y="8.8" text-anchor="middle">${i}</text>`;
    }
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${widthMm} 10" style="width:${widthMm}mm;height:10mm;display:block" stroke="#000" stroke-width="0.25" font-size="3.2" font-family="Arial, sans-serif"><rect x="0.125" y="0.125" width="${widthMm - 0.25}" height="9.75" fill="none"/>${ticks}<g stroke="none" fill="#000">${labels}</g></svg>`;
}

function qrMarkup(data) {
  try {
    return `<div class="r-qr">${qrSvg(data, { ecl: "M", quiet: 2 })}</div>`;
  } catch {
    return `<div class="r-qr-error">QR: içerik çok uzun</div>`;
  }
}

function logoMarkup(business) {
  if (!business?.logo) return "";
  return `<div class="r-logo"><img src="${escapeHtml(business.logo)}" alt=""></div>`;
}

function sizeClass(block) {
  const w = block.w || 1;
  const h = block.h || 1;
  if (w === 2 && h === 2) return "x2";
  if (h === 2) return "tall";
  if (w === 2) return "wide";
  return "";
}

function styleVars(profile) {
  const browser = profile.transport === "browser";
  const geo = pageGeometry(profile);
  const layout = layoutOf(profile);
  const font = fontOption(browser ? profile.fontFamily : "courier", layout);
  const dark = DARKNESS.find((entry) => entry.value === (browser ? profile.darkness : "normal")) || DARKNESS[0];
  const lineHeight = browser ? Math.max(1, Math.min(2, Number(profile.lineHeight) || 1.25)) : 1.25;
  const autoSize = Math.round((geo.content / 72) * 9 * 10) / 10;
  const fontSize = browser && Number(profile.fontSizePt) > 0 ? Number(profile.fontSizePt) : autoSize;
  const qr = browser && Number(profile.qrSizeMm) > 0 ? Number(profile.qrSizeMm) : Math.round(geo.content * 0.4);
  const logoWidth = Math.max(10, Math.min(100, Number(profile.logoWidth) || 60));
  const logoFilter = LOGO_FILTER[profile.logoStyle] || LOGO_FILTER.gray;

  return [
    `--content:${geo.content}mm`,
    `--cpl:${charsPerLine(profile)}`,
    `--font:${font.css}`,
    `--weight:${dark.weight}`,
    `--bold:${dark.bold}`,
    `--stroke:${dark.stroke}`,
    `--lh:${lineHeight}`,
    `--fs:${fontSize}pt`,
    `--qr:${qr}mm`,
    `--logo:${logoWidth}%`,
    `--logo-filter:${logoFilter}`,
  ].join(";");
}

function thermalBody(blocks, profile, business) {
  const browser = profile.transport === "browser";
  const geo = pageGeometry(profile);
  const lines = toLines(blocks, charsPerLine(profile), { normalize: !browser });

  return lines
    .map((line) => {
      if (line.qr) return qrMarkup(line.qr);
      if (line.logo) return logoMarkup(business);
      if (line.ruler && browser) {
        return `<div class="r-ruler">${rulerSvg(geo.content)}</div><div class="rl">${escapeHtml(line.text)}</div>`;
      }
      const classes = ["rl"];
      if (line.bold) classes.push("b");
      if (line.invert) classes.push("inv");
      const size = sizeClass(line);
      if (size) classes.push(size);
      return `<div class="${classes.join(" ")}">${escapeHtml(line.text) || "&nbsp;"}</div>`;
    })
    .join("");
}

function modernBody(blocks, profile, business) {
  const geo = pageGeometry(profile);
  return blocks
    .map((block) => {
      const classes = [];
      if (block.bold) classes.push("b");
      if (block.invert) classes.push("inv");
      if (block.small) classes.push("small");
      const size = sizeClass(block);
      if (size) classes.push(size);
      const hang = block.hang ? ` style="padding-left:${block.hang * 0.55}em;text-indent:-${block.hang * 0.55}em"` : "";

      switch (block.t) {
        case "text":
        case "cp":
          return `<div class="m-line a-${block.align || "left"} ${classes.join(" ")}"${hang}>${escapeHtml(block.text)}</div>`;
        case "row":
          return `<div class="m-row ${classes.join(" ")}"><span class="m-l"${hang}>${escapeHtml(block.left)}</span><span class="m-r">${escapeHtml(block.right ?? "")}</span></div>`;
        case "rule": {
          const kind = block.ch === "=" ? "double" : block.ch === "." ? "dotted" : "dashed";
          return `<div class="m-rule ${kind}"></div>`;
        }
        case "feed":
          return `<div class="m-feed" style="height:${(block.n || 1) * 0.6}em"></div>`;
        case "qr":
          return qrMarkup(block.data);
        case "logo":
          return logoMarkup(business);
        case "ruler":
          return `<div class="r-ruler">${rulerSvg(geo.content)}</div>`;
        default:
          return "";
      }
    })
    .join("");
}

/** Receipt markup, styled by RECEIPT_CSS. */
export function renderHtml(blocks, profile, business = {}) {
  const layout = layoutOf(profile);
  const body = layout === "modern" ? modernBody(blocks, profile, business) : thermalBody(blocks, profile, business);
  return `<div class="receipt-paper ${layout}" style="${escapeHtml(styleVars(profile))}">${body}</div>`;
}

/**
 * Fits monospace receipts exactly: measures the real glyph width of the
 * font that was picked (fallback fonts differ) and sizes the type so
 * `charsPerLine` characters span the content width.
 */
export function fitThermal(root) {
  if (!root) return;
  const doc = root.ownerDocument || root;
  for (const paper of root.querySelectorAll(".receipt-paper.thermal")) {
    const probe = doc.createElement("span");
    probe.textContent = "0".repeat(100);
    probe.style.cssText =
      "position:absolute;visibility:hidden;white-space:pre;font-size:100px;letter-spacing:0;font-family:inherit;font-weight:inherit;";
    paper.appendChild(probe);
    const ratio = probe.getBoundingClientRect().width / 100 / 100;
    probe.remove();
    if (ratio > 0.3 && ratio < 1) paper.style.setProperty("--ratio", ratio.toFixed(4));
  }
}

/**
 * Prepares an on-screen preview: fits the monospace type, then scales the
 * paper down (never up) so the whole width is visible.
 */
export function fitPreview(wrap) {
  if (!wrap) return;
  fitThermal(wrap);
  const paper = wrap.firstElementChild;
  if (!paper) return;
  paper.style.zoom = "";
  const style = getComputedStyle(wrap);
  const available = wrap.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
  const width = paper.getBoundingClientRect().width;
  if (width > available && available > 0) paper.style.zoom = String(available / width);
}

export const RECEIPT_CSS = `
.receipt-paper {
  box-sizing: content-box;
  width: var(--content);
  color: #000;
  background: #fff;
  font-family: var(--font);
  font-weight: var(--weight);
  -webkit-text-stroke: var(--stroke) #000;
  line-height: var(--lh);
  -webkit-print-color-adjust: exact;
  print-color-adjust: exact;
  overflow: hidden;
}
.receipt-paper .b { font-weight: var(--bold); }
.receipt-paper .inv { background: #000; color: #fff; -webkit-text-stroke: 0; }
.receipt-paper svg { color: #000; }

/* Thermal: fixed-width lines. */
.receipt-paper.thermal { font-size: calc(var(--content) / (var(--cpl) * var(--ratio, 0.6))); }
.receipt-paper.thermal .rl { white-space: pre; overflow: hidden; height: calc(var(--lh) * 1em); }
.receipt-paper.thermal .x2 { font-size: 2em; }
.receipt-paper.thermal .tall { transform: scaleY(2); transform-origin: top left; margin-bottom: calc(var(--lh) * 1em); }
.receipt-paper.thermal .wide { font-size: 2em; transform: scaleY(.5); transform-origin: top left; margin-bottom: calc(var(--lh) * -.5em); }

/* Modern: proportional type. */
.receipt-paper.modern { font-size: var(--fs); }
.receipt-paper.modern .m-line { white-space: pre-wrap; overflow-wrap: anywhere; }
.receipt-paper.modern .a-center { text-align: center; }
.receipt-paper.modern .a-right { text-align: right; }
.receipt-paper.modern .m-row { display: flex; align-items: baseline; justify-content: space-between; gap: 1.5mm; }
.receipt-paper.modern .m-l { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
.receipt-paper.modern .m-r { flex: none; white-space: nowrap; font-variant-numeric: tabular-nums; }
.receipt-paper.modern .small { font-size: .85em; }
.receipt-paper.modern .tall { font-size: 1.3em; }
.receipt-paper.modern .wide { font-size: 1.3em; letter-spacing: .06em; }
.receipt-paper.modern .x2 { font-size: 1.7em; line-height: 1.15; }
.receipt-paper.modern .inv { padding: .15em .4em; }
.receipt-paper.modern .m-rule { margin: 1mm 0; border-top: 0.3mm dashed #000; }
.receipt-paper.modern .m-rule.double { border-top: 0.6mm double #000; height: 0; padding-top: 0.6mm; }
.receipt-paper.modern .m-rule.dotted { border-top-style: dotted; }

/* Shared pieces. */
.receipt-paper .r-logo { display: flex; justify-content: center; padding: 0 0 1.5mm; }
.receipt-paper .r-logo img { width: var(--logo); height: auto; filter: var(--logo-filter); image-rendering: auto; }
.receipt-paper .r-qr { display: flex; justify-content: center; padding: 1.5mm 0; }
.receipt-paper .r-qr svg { width: var(--qr); height: var(--qr); display: block; }
.receipt-paper .r-qr-error { text-align: center; font-size: .85em; }
.receipt-paper .r-ruler { padding: 1mm 0; }
`;

/**
 * A standalone page for browser printing. With the `roll-auto` page mode the
 * page height is set after the receipt is laid out (see measurePage).
 */
export function renderPrintPage(blocks, profile, business, { copies = 1, title = "Fiş" } = {}) {
  const geo = pageGeometry(profile);
  const total = Math.max(1, Math.min(5, Number(copies) || 1));
  const inner = renderHtml(blocks, profile, business);
  const margin = (key, fallback) => Math.max(0, Number(profile[key] ?? fallback) || 0);
  const top = margin("marginTop", 3);
  const right = margin("marginRight", 0);
  const bottom = margin("marginBottom", 3);
  const left = margin("marginLeft", 0);
  const endFeed = margin("endFeedMm", 0);
  const align = profile.contentAlign === "left" ? "flex-start" : "center";
  const pageBreak = profile.copyBreak !== false;

  let size = "";
  if (geo.mode === "A4" || geo.mode === "A5") size = `size: ${geo.mode} portrait;`;
  else if (geo.mode === "custom") size = `size: ${geo.pageWidth}mm ${geo.pageHeight}mm;`;
  else if (geo.mode === "roll-auto") size = `size: ${geo.pageWidth}mm ${geo.pageWidth * 4}mm;`;

  const copiesHtml = Array.from(
    { length: total },
    () => `<section class="copy">${inner}${endFeed ? `<div class="end-feed" style="height:${endFeed}mm"></div>` : ""}</section>`,
  ).join("");

  return `<!doctype html><html lang="tr"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title>
<style id="page-size">@page { ${size} margin: 0; }</style>
<style>
html, body { margin: 0; padding: 0; background: #fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
body { width: ${geo.pageWidth}mm; }
.copy {
  box-sizing: border-box;
  width: ${geo.pageWidth}mm;
  padding: ${top}mm ${right}mm ${bottom}mm ${left}mm;
  display: flex;
  flex-direction: column;
  align-items: ${align};
  ${pageBreak ? "break-after: page;" : ""}
}
.copy:last-child { break-after: auto; }
${pageBreak ? "" : ".copy + .copy { border-top: 0.3mm dashed #000; }"}
${RECEIPT_CSS}
</style></head><body>${copiesHtml}</body></html>`;
}

/**
 * Sets the page height of a `roll-auto` print page to the height of its
 * content, so the printer feeds exactly one receipt of paper.
 */
export function measurePage(doc, profile) {
  const geo = pageGeometry(profile);
  if (geo.mode !== "roll-auto") return null;
  const copies = doc.querySelectorAll(".copy");
  const pageBreak = profile.copyBreak !== false;
  const heightPx = pageBreak && copies.length
    ? Math.max(...[...copies].map((copy) => copy.getBoundingClientRect().height))
    : doc.body.scrollHeight;
  // A page shorter than it is wide counts as landscape, and the browser then
  // prints a short slip sideways. Keep the page at least a little taller
  // than wide so it always stays portrait.
  const heightMm = Math.max(Math.ceil((heightPx * 25.4) / 96) + 1, geo.pageWidth + 2);
  const style = doc.getElementById("page-size");
  if (style) style.textContent = `@page { size: ${geo.pageWidth}mm ${heightMm}mm; margin: 0; }`;
  return heightMm;
}

export { currencyOf };
