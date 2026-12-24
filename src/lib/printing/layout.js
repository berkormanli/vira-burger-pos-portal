/**
 * Receipt layout. Every printed document is first laid out as a list of
 * blocks (text, two-column rows, rules, QR, logo…). The same blocks are then
 * rendered to ESC/POS bytes (below) or to HTML for the browser (html.js), so
 * the preview on screen matches what is printed.
 */

import { EscPosBuilder, CODEPAGE_CANDIDATES, normalizeText } from "./escpos.js";

/* ── Geometry ─────────────────────────────────────────────────────────── */

const AUTO_CPL = {
  "80": { A: 48, B: 64 },
  "58": { A: 32, B: 42 },
};

/** Printable width of the paper, in millimetres. */
export const PRINTABLE_MM = { "80": 72, "58": 48 };

export function charsPerLine(profile) {
  const custom = Number(profile?.charsPerLine);
  if (Number.isFinite(custom) && custom >= 16 && custom <= 96) return Math.round(custom);
  const paper = AUTO_CPL[profile?.paper] || AUTO_CPL["80"];
  return paper[profile?.font === "B" ? "B" : "A"];
}

function sizeOf(value) {
  if (value === "double") return { w: 2, h: 2 };
  if (value === "tall") return { w: 1, h: 2 };
  if (value === "wide") return { w: 2, h: 1 };
  return { w: 1, h: 1 };
}

/* ── Text helpers ─────────────────────────────────────────────────────── */

const moneyFormatter = new Intl.NumberFormat("tr-TR", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** ESC/POS code tables have no "₺", so only browser output can use it. */
export function currencyOf(profile) {
  return profile?.transport === "browser" && profile?.currency === "₺" ? "₺" : "TL";
}

export function money(amount, currency = "TL") {
  const value = moneyFormatter.format(Number(amount) || 0);
  return currency === "₺" ? `₺${value}` : `${value} TL`;
}

function stamp(value) {
  const date = value ? new Date(value) : new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${pad(date.getDate())}.${pad(date.getMonth() + 1)}.${date.getFullYear()} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function length(text) {
  return [...text].length;
}

/**
 * Word-wraps `text` to `width` characters. Leading spaces are an indent kept
 * on every line; `hang` indents continuation lines under the first word.
 */
export function wrap(text, width, hang = 0, normalize = true) {
  const normalized = normalize ? normalizeText(text) : String(text ?? "").replace(/ /g, " ");
  const indent = normalized.match(/^ */)[0];
  if (indent) {
    return wrap(normalized.slice(indent.length), Math.max(4, width - indent.length), hang, false).map(
      (line) => indent + line,
    );
  }
  if (hang > 0) {
    const [first, ...rest] = wrap(normalized, width, 0, false);
    if (!rest.length) return [first];
    const tail = wrap(rest.join(" "), Math.max(4, width - hang), 0, false);
    return [first, ...tail.map((line) => " ".repeat(hang) + line)];
  }

  const out = [];
  const source = normalized.replace(/\s+/g, " ").trim();
  if (!source) return [""];

  let current = "";
  for (const word of source.split(" ")) {
    let rest = word;
    while (length(rest) > width) {
      if (current) {
        out.push(current);
        current = "";
      }
      out.push([...rest].slice(0, width).join(""));
      rest = [...rest].slice(width).join("");
    }
    if (!rest) continue;
    if (!current) current = rest;
    else if (length(current) + 1 + length(rest) <= width) current += ` ${rest}`;
    else {
      out.push(current);
      current = rest;
    }
  }
  if (current) out.push(current);
  return out;
}

function pad(text, width, align) {
  const gap = Math.max(0, width - length(text));
  if (align === "right") return " ".repeat(gap) + text;
  if (align === "center") {
    const left = Math.floor(gap / 2);
    return " ".repeat(left) + text + " ".repeat(gap - left);
  }
  return text + " ".repeat(gap);
}

/** "0----5----10---…" sized to the line, for alignment tests. */
export function charRuler(width) {
  let out = "";
  while (out.length < width) {
    const n = out.length;
    if (n % 10 === 0) {
      const label = String(n / 10);
      out += label;
    } else {
      out += n % 5 === 0 ? "+" : "-";
    }
  }
  return out.slice(0, width - 1) + "|";
}

/* ── Block → lines ────────────────────────────────────────────────────── */

/**
 * Expands blocks into fixed-width lines. Each line carries its own style and
 * is already padded to the full width, so alignment is identical on paper
 * and in the monospace preview.
 */
export function toLines(blocks, cpl, { normalize = true } = {}) {
  const lines = [];

  for (const block of blocks) {
    const w = block.w || 1;
    const h = block.h || 1;
    const width = Math.max(8, Math.floor(cpl / w));
    const style = { w, h, bold: Boolean(block.bold), invert: Boolean(block.invert) };

    if (block.t === "text") {
      for (const part of wrap(block.text, width, block.hang || 0, normalize)) {
        lines.push({ ...style, text: pad(part, width, block.align || "left") });
      }
    } else if (block.t === "row") {
      const right = normalize ? normalizeText(block.right ?? "") : String(block.right ?? "");
      const leftWidth = Math.max(4, width - length(right) - 1);
      const parts = wrap(block.left, leftWidth, block.hang || 0, normalize);
      parts.forEach((part, index) => {
        const tail = index === parts.length - 1 ? right : "";
        const filler = width - length(part) - length(tail);
        lines.push({ ...style, text: part + " ".repeat(Math.max(1, filler)) + tail });
      });
    } else if (block.t === "rule") {
      lines.push({ ...style, text: (block.ch || "-").repeat(width) });
    } else if (block.t === "feed") {
      for (let i = 0; i < (block.n || 1); i += 1) lines.push({ w: 1, h: 1, text: "" });
    } else if (block.t === "qr") {
      lines.push({ qr: block.data });
    } else if (block.t === "logo") {
      lines.push({ logo: true });
    } else if (block.t === "ruler") {
      lines.push({ ruler: true, w: 1, h: 1, text: charRuler(cpl) });
    } else if (block.t === "cp") {
      lines.push({ ...style, text: block.text, cp: { table: block.table, encoding: block.encoding } });
    }
  }

  return lines;
}

/* ── ESC/POS ──────────────────────────────────────────────────────────── */

export function renderEscPos(blocks, profile, { drawer = false, copies = 1 } = {}) {
  const cpl = charsPerLine(profile);
  const lines = toLines(blocks, cpl);
  const table = Number(profile.codeTable);
  const builder = new EscPosBuilder({
    encoding: profile.encoding || "cp857",
    codeTable: Number.isFinite(table) ? table : 13,
  });

  const total = Math.max(1, Math.min(5, Number(copies) || 1));
  for (let copy = 0; copy < total; copy += 1) {
    builder.init().font(profile.font === "B" ? "B" : "A").align("left");
    if (copy === 0 && drawer) builder.openDrawer();

    let current = { w: 1, h: 1, bold: false, invert: false };
    for (const line of lines) {
      // Logos are only drawn by the browser renderer.
      if (line.logo) continue;
      if (line.qr) {
        builder.align("center").qr(line.qr, { size: profile.paper === "58" ? 5 : 6 }).newline().align("left");
        continue;
      }
      if (line.w !== current.w || line.h !== current.h) builder.size(line.w, line.h);
      if (line.bold !== current.bold) builder.bold(line.bold);
      if (line.invert !== current.invert) builder.invert(line.invert);
      current = { w: line.w, h: line.h, bold: line.bold, invert: line.invert };

      if (line.cp) {
        builder.codeTableSelect(line.cp.table).line(line.text, line.cp.encoding);
        if (table >= 0 && table <= 255) builder.codeTableSelect(table);
      } else {
        builder.line(line.text);
      }
    }

    builder.size(1, 1).bold(false).invert(false);
    builder.feed(Math.max(0, Number(profile.feedLines ?? 4)));
    builder.cut(profile.cut || "partial");
    if (profile.beep) builder.beep(1);
  }

  return builder.build();
}

/* ── Documents ────────────────────────────────────────────────────────── */

function wantsLogo(profile, business) {
  return profile.transport === "browser" && profile.showLogo && Boolean(business.logo);
}

function headerBlocks(profile, business, title) {
  const blocks = [];
  if (wantsLogo(profile, business)) blocks.push({ t: "logo" });
  const brand = sizeOf(profile.brandSize || "double");
  if (business.name && !(wantsLogo(profile, business) && profile.logoReplacesName)) {
    blocks.push({ t: "text", text: business.name, align: "center", bold: true, ...brand });
  }
  if (business.subtitle) blocks.push({ t: "text", text: business.subtitle, align: "center" });
  for (const line of String(business.headerLines || "").split("\n")) {
    if (line.trim()) blocks.push({ t: "text", text: line.trim(), align: "center" });
  }
  if (title) {
    blocks.push({ t: "feed", n: 1 });
    blocks.push({ t: "text", text: title, align: "center", bold: true, invert: Boolean(profile.invertTitle) });
  }
  blocks.push({ t: "rule", ch: "=" });
  return blocks;
}

function footerBlocks(profile, business) {
  const blocks = [];
  const footer = String(business.footer || "").split("\n").filter((line) => line.trim());
  if (footer.length) {
    blocks.push({ t: "feed", n: 1 });
    for (const line of footer) blocks.push({ t: "text", text: line.trim(), align: "center" });
  }
  if (profile.showQr && business.qrText?.trim()) {
    blocks.push({ t: "feed", n: 1 });
    blocks.push({ t: "qr", data: business.qrText.trim() });
    if (business.qrCaption?.trim()) {
      blocks.push({ t: "text", text: business.qrCaption.trim(), align: "center" });
    }
  }
  return blocks;
}

function itemBlocks(lines, profile, { prices = true } = {}) {
  const currency = currencyOf(profile);
  const blocks = [];
  for (const line of lines) {
    const qty = `${line.quantity}x `;
    if (prices) {
      blocks.push({
        t: "row",
        left: `${qty}${line.name}`,
        right: money(line.price * line.quantity, currency),
        hang: qty.length,
      });
      if (profile.showUnitPrice && line.quantity > 1) {
        blocks.push({ t: "text", text: `   ${line.quantity} x ${money(line.price, currency)}`, small: true });
      }
    } else {
      blocks.push({ t: "text", text: `${qty}${line.name}`, hang: qty.length });
    }
    if (profile.showIngredients && line.removedIngredients?.length) {
      blocks.push({ t: "text", text: `   - Çıkar: ${line.removedIngredients.join(", ")}`, small: true });
    }
    if (profile.showNotes && line.note) {
      blocks.push({ t: "text", text: `   - Not: ${line.note}`, small: true });
    }
  }
  return blocks;
}

/**
 * Customer receipt (`receipt`) or the bill handed over before payment
 * (`bill`, "ön adisyon").
 */
export function receiptBlocks(data, profile, business, { kind = "receipt" } = {}) {
  const currency = currencyOf(profile);
  const isBill = kind === "bill";
  const blocks = headerBlocks(profile, business, isBill ? "ÖN ADİSYON / HESAP" : "SATIŞ FİŞİ");

  blocks.push({ t: "row", left: isBill ? "Adisyon" : "Fiş No", right: data.id || "-" });
  blocks.push({ t: "row", left: "Masa", right: data.table || "-" });
  if (data.guestName) blocks.push({ t: "row", left: "Müşteri", right: data.guestName });
  blocks.push({ t: "row", left: "Tarih", right: stamp(data.createdAt) });
  if (profile.showCashier && data.cashier) blocks.push({ t: "row", left: "Kasiyer", right: data.cashier });
  blocks.push({ t: "rule" });

  blocks.push(...itemBlocks(data.lines || [], profile));
  if (profile.showNotes && data.note) {
    blocks.push({ t: "text", text: `Not: ${data.note}` });
  }
  blocks.push({ t: "rule" });

  const itemCount = (data.lines || []).reduce((sum, line) => sum + line.quantity, 0);
  blocks.push({ t: "row", left: `${itemCount} ürün`, right: "", small: true });
  blocks.push({
    t: "row",
    left: isBill ? "ÖDENECEK" : "TOPLAM",
    right: money(data.total, currency),
    bold: true,
    ...sizeOf(profile.totalSize || "tall"),
  });

  if (!isBill) {
    blocks.push({ t: "row", left: "Ödeme", right: { card: "Kredi Kartı", online: "Online ödeme" }[data.method] || "Nakit" });
    if (data.method === "cash" && Number(data.tendered) > 0) {
      blocks.push({ t: "row", left: "Alınan", right: money(data.tendered, currency) });
      blocks.push({ t: "row", left: "Para üstü", right: money(data.change, currency), bold: true });
    }
  } else {
    blocks.push({ t: "feed", n: 1 });
    blocks.push({ t: "text", text: "Ödeme henüz alınmamıştır.", align: "center" });
  }

  if (profile.showVatNote) {
    blocks.push({ t: "text", text: "Fiyatlarımıza KDV dahildir.", align: "center", small: true });
  }

  blocks.push(...footerBlocks(profile, business));
  return blocks;
}

/** Kitchen slip: large type, no prices. */
export function kitchenBlocks(data, profile) {
  const big = sizeOf(profile.kitchenSize || "double");
  const blocks = [];
  blocks.push({
    t: "text",
    text: data.addition
      ? "MUTFAK · EK SİPARİŞ"
      : data.reprint
        ? "MUTFAK FİŞİ (TEKRAR)"
        : "MUTFAK FİŞİ",
    align: "center",
    bold: true,
    invert: true,
  });
  blocks.push({ t: "text", text: data.table || "-", align: "center", bold: true, w: 2, h: 2 });
  if (data.guestName) blocks.push({ t: "text", text: data.guestName, align: "center" });
  blocks.push({ t: "row", left: `Adisyon ${data.ticketId || "-"}`, right: stamp(data.createdAt) });
  if (profile.showCashier && data.cashier) blocks.push({ t: "row", left: "Kasiyer", right: data.cashier });
  blocks.push({ t: "rule", ch: "=" });

  for (const line of data.lines || []) {
    const qty = `${line.quantity} x `;
    blocks.push({ t: "text", text: `${qty}${line.name}`, bold: true, hang: qty.length, ...big });
    if (line.removedIngredients?.length) {
      blocks.push({ t: "text", text: `  >> ÇIKAR: ${line.removedIngredients.join(", ")}`, bold: true });
    }
    if (line.note) blocks.push({ t: "text", text: `  >> NOT: ${line.note}`, bold: true });
    blocks.push({ t: "rule", ch: "." });
  }

  if (data.note) {
    blocks.push({ t: "text", text: `ADİSYON NOTU: ${data.note}`, bold: true });
  }
  return blocks;
}

/** Shows every style the profile can produce. */
export function testBlocks(profile, business, profileSummary = []) {
  const currency = currencyOf(profile);
  const cpl = charsPerLine(profile);
  const blocks = headerBlocks(profile, business, "YAZICI TEST FİŞİ");
  blocks.push({ t: "text", text: `Profil: ${profile.name}` });
  for (const line of profileSummary) blocks.push({ t: "text", text: line, small: true });
  blocks.push({ t: "rule" });
  blocks.push({ t: "text", text: "Türkçe: ÇĞİÖŞÜ çğıöşü" });
  blocks.push({ t: "text", text: `Para: ${money(1234.5, currency)}` });
  blocks.push({ t: "text", text: "1234567890".repeat(Math.ceil(cpl / 10)).slice(0, cpl) });
  blocks.push({ t: "rule" });
  blocks.push({ t: "text", text: "Sola dayalı" });
  blocks.push({ t: "text", text: "Ortalı", align: "center" });
  blocks.push({ t: "text", text: "Sağa dayalı", align: "right" });
  blocks.push({ t: "text", text: "Kalın yazı", bold: true });
  blocks.push({ t: "text", text: " Ters (beyaz/siyah) ", invert: true, align: "center" });
  blocks.push({ t: "text", text: "Yüksek", h: 2 });
  blocks.push({ t: "text", text: "Geniş", w: 2 });
  blocks.push({ t: "text", text: "İki kat", w: 2, h: 2, bold: true });
  blocks.push({ t: "rule" });
  blocks.push({ t: "row", left: "2x Vira Burger", right: money(920, currency), hang: 3 });
  blocks.push({ t: "row", left: "1x Çok uzun isimli bir ürün satır kaydırmayı dener", right: money(90, currency), hang: 3 });
  blocks.push({ t: "row", left: "TOPLAM", right: money(1010, currency), bold: true, ...sizeOf(profile.totalSize || "tall") });
  if (profile.showQr && business.qrText?.trim()) {
    blocks.push({ t: "qr", data: business.qrText.trim() });
  }
  blocks.push({ t: "text", text: "Kesim aşağıda olmalı", align: "center" });
  return blocks;
}

/**
 * Prints the Turkish alphabet under every candidate code table. The line
 * that reads correctly tells which "ESC t" number and encoding to use.
 */
export function codepageBlocks(profile) {
  const blocks = [];
  blocks.push({ t: "text", text: "KOD SAYFASI TESTİ", align: "center", bold: true });
  blocks.push({ t: "text", text: "Dogru okunan satirin numarasini", align: "center" });
  blocks.push({ t: "text", text: "profilde secin.", align: "center" });
  blocks.push({ t: "rule" });
  for (const candidate of CODEPAGE_CANDIDATES) {
    const label = candidate.table === 255 ? "UTF-8" : `t=${candidate.table} ${candidate.encoding}`;
    blocks.push({ t: "text", text: `[${label}]`, bold: true });
    blocks.push({
      t: "cp",
      table: candidate.table,
      encoding: candidate.encoding,
      text: "ÇĞİÖŞÜ çğıöşü",
    });
  }
  blocks.push({ t: "rule" });
  blocks.push({ t: "text", text: `Profil: ${profile.name}` });
  return blocks;
}

/**
 * Width and alignment test: a millimetre ruler (browser) or a character
 * ruler (ESC/POS) across the full line, plus edge markers.
 */
export function calibrationBlocks(profile, summary = []) {
  const blocks = [];
  blocks.push({ t: "text", text: "GENİŞLİK VE HİZA TESTİ", align: "center", bold: true });
  for (const line of summary) blocks.push({ t: "text", text: line, align: "center", small: true });
  blocks.push({ t: "rule", ch: "=" });
  blocks.push({ t: "ruler" });
  blocks.push({ t: "text", text: "|< sol kenar", align: "left" });
  blocks.push({ t: "text", text: "ortalı", align: "center" });
  blocks.push({ t: "text", text: "sağ kenar >|", align: "right" });
  blocks.push({ t: "rule" });
  blocks.push({ t: "text", text: "Cetvelin sağ ucu kesiliyorsa içerik genişliğini azaltın; sağda boşluk kalıyorsa artırın. Sola/sağa kaymışsa sol boşluğu ayarlayın.", small: true });
  blocks.push({ t: "rule" });
  blocks.push({ t: "text", text: "Normal yazı: Vira Burger ÇĞİÖŞÜ" });
  blocks.push({ t: "text", text: "Kalın yazı: Vira Burger ÇĞİÖŞÜ", bold: true });
  blocks.push({ t: "text", text: "Küçük yazı: Malzeme ve not satırları", small: true });
  blocks.push({ t: "text", text: "Alt kenar — kesim bunun altında", align: "center" });
  return blocks;
}
