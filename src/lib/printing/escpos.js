/**
 * ESC/POS byte builder for thermal receipt printers.
 *
 * Turkish letters are the usual source of garbled receipts: every printer
 * model maps its code tables (ESC t n) differently. The encoders below cover
 * the tables Turkish printers ship with, and the profile decides which table
 * number to select, so a terminal can try each combination until one prints
 * "ÇĞİÖŞÜ çğıöşü" correctly.
 */

const ESC = 0x1b;
const GS = 0x1d;
const LF = 0x0a;

/* ── Encoders ─────────────────────────────────────────────────────────── */

const CP857 = {
  "Ç": 0x80, "ü": 0x81, "é": 0x82, "â": 0x83, "ä": 0x84, "à": 0x85, "å": 0x86,
  "ç": 0x87, "ê": 0x88, "ë": 0x89, "è": 0x8a, "ï": 0x8b, "î": 0x8c, "ı": 0x8d,
  "Ä": 0x8e, "Å": 0x8f, "É": 0x90, "æ": 0x91, "Æ": 0x92, "ô": 0x93, "ö": 0x94,
  "ò": 0x95, "û": 0x96, "ù": 0x97, "İ": 0x98, "Ö": 0x99, "Ü": 0x9a, "£": 0x9c,
  "Ş": 0x9e, "ş": 0x9f, "á": 0xa0, "í": 0xa1, "ó": 0xa2, "ú": 0xa3, "ñ": 0xa4,
  "Ñ": 0xa5, "Ğ": 0xa6, "ğ": 0xa7, "°": 0xf8, "·": 0xfa,
};

const CP1254_EXTRA = {
  "Ğ": 0xd0, "ğ": 0xf0, "İ": 0xdd, "ı": 0xfd, "Ş": 0xde, "ş": 0xfe, "€": 0x80,
};

const TRANSLIT = {
  "Ç": "C", "ç": "c", "Ğ": "G", "ğ": "g", "İ": "I", "ı": "i", "Ö": "O", "ö": "o",
  "Ş": "S", "ş": "s", "Ü": "U", "ü": "u", "Â": "A", "â": "a", "Î": "I", "î": "i",
  "Û": "U", "û": "u", "é": "e", "è": "e", "ê": "e", "à": "a", "á": "a",
};

/** Characters no table has; replaced before encoding in every mode. */
const COMMON = {
  "₺": "TL", "’": "'", "‘": "'", "“": '"', "”": '"', "–": "-", "—": "-",
  "…": "...", "•": "*", "×": "x", " ": " ",
};

export const ENCODINGS = [
  { value: "cp857", label: "CP857 (DOS Türkçe)" },
  { value: "cp1254", label: "Windows-1254 / ISO-8859-9" },
  { value: "ascii", label: "ASCII (Türkçe harfsiz: ş→s)" },
  { value: "utf8", label: "UTF-8 (yalnızca destekleyen yazıcılar)" },
];

/** ESC t n presets. The right number depends on the printer firmware. */
export const CODE_TABLES = [
  { value: 13, label: "13 — PC857 Türkçe (Epson ve çoğu klon)" },
  { value: 61, label: "61 — PC857 (bazı Xprinter / Rongta)" },
  { value: 48, label: "48 — WPC1254 Türkçe (Epson TM)" },
  { value: 53, label: "53 — WPC1254 (PrintBridge varsayılanı)" },
  { value: 32, label: "32 — WPC1254 (bazı Sewoo / Bixolon)" },
  { value: 0, label: "0 — PC437 (varsayılan tablo)" },
  { value: -1, label: "Gönderme — yazıcının kendi ayarı" },
];

/**
 * Candidates printed on the code-page test slip: each line selects a table
 * and prints the Turkish alphabet in the matching encoding.
 */
export const CODEPAGE_CANDIDATES = [
  { table: 13, encoding: "cp857" },
  { table: 61, encoding: "cp857" },
  { table: 48, encoding: "cp1254" },
  { table: 53, encoding: "cp1254" },
  { table: 32, encoding: "cp1254" },
  { table: 46, encoding: "cp1254" },
  { table: 255, encoding: "utf8" },
];

export function normalizeText(text) {
  let out = "";
  for (const ch of String(text ?? "")) out += COMMON[ch] ?? ch;
  return out;
}

export function transliterate(text) {
  let out = "";
  for (const ch of normalizeText(text)) {
    const mapped = TRANSLIT[ch] ?? ch;
    out += mapped.charCodeAt(0) < 0x80 ? mapped : "?";
  }
  return out;
}

export function encodeText(text, encoding = "cp857") {
  const clean = normalizeText(text);

  if (encoding === "utf8") {
    return Array.from(new TextEncoder().encode(clean));
  }
  if (encoding === "ascii") {
    return Array.from(transliterate(clean), (ch) => ch.charCodeAt(0));
  }

  const bytes = [];
  for (const ch of clean) {
    const code = ch.codePointAt(0);
    if (code < 0x80) {
      bytes.push(code);
      continue;
    }
    if (encoding === "cp857") {
      if (CP857[ch] !== undefined) {
        bytes.push(CP857[ch]);
        continue;
      }
    } else if (encoding === "cp1254") {
      if (CP1254_EXTRA[ch] !== undefined) {
        bytes.push(CP1254_EXTRA[ch]);
        continue;
      }
      // Latin-1 letters keep their code points in Windows-1254.
      if (code >= 0xa0 && code <= 0xff && !"ÐðÝýÞþ".includes(ch)) {
        bytes.push(code);
        continue;
      }
    }
    const fallback = TRANSLIT[ch];
    if (fallback) bytes.push(fallback.charCodeAt(0));
    else bytes.push(0x3f);
  }
  return bytes;
}

/* ── Builder ──────────────────────────────────────────────────────────── */

export class EscPosBuilder {
  constructor({ encoding = "cp857", codeTable = 13 } = {}) {
    this.encoding = encoding;
    this.codeTable = codeTable;
    this.bytes = [];
  }

  raw(list) {
    for (const value of list) this.bytes.push(value & 0xff);
    return this;
  }

  init() {
    this.raw([ESC, 0x40]);
    // International character set: USA, so 0x20–0x7F stay plain ASCII.
    this.raw([ESC, 0x52, 0x00]);
    if (this.codeTable >= 0 && this.codeTable <= 255) {
      this.raw([ESC, 0x74, this.codeTable]);
    }
    return this;
  }

  codeTableSelect(table) {
    if (table >= 0 && table <= 255) this.raw([ESC, 0x74, table]);
    return this;
  }

  text(value, encoding = this.encoding) {
    return this.raw(encodeText(value, encoding));
  }

  line(value = "", encoding = this.encoding) {
    return this.text(value, encoding).raw([LF]);
  }

  newline(count = 1) {
    for (let i = 0; i < count; i += 1) this.bytes.push(LF);
    return this;
  }

  feed(lines = 1) {
    if (lines <= 0) return this;
    return this.raw([ESC, 0x64, Math.min(255, lines)]);
  }

  align(value = "left") {
    const n = value === "center" ? 1 : value === "right" ? 2 : 0;
    return this.raw([ESC, 0x61, n]);
  }

  bold(on = true) {
    return this.raw([ESC, 0x45, on ? 1 : 0]);
  }

  underline(on = true) {
    return this.raw([ESC, 0x2d, on ? 1 : 0]);
  }

  invert(on = true) {
    return this.raw([GS, 0x42, on ? 1 : 0]);
  }

  font(value = "A") {
    return this.raw([ESC, 0x4d, value === "B" ? 1 : 0]);
  }

  /** Character size, 1–8 in each direction. */
  size(width = 1, height = 1) {
    const w = Math.max(1, Math.min(8, width)) - 1;
    const h = Math.max(1, Math.min(8, height)) - 1;
    return this.raw([GS, 0x21, (w << 4) | h]);
  }

  qr(data, { size = 6, level = "M" } = {}) {
    const payload = Array.from(new TextEncoder().encode(String(data)));
    const levels = { L: 48, M: 49, Q: 50, H: 51 };
    const storeLength = payload.length + 3;
    return this
      .raw([GS, 0x28, 0x6b, 4, 0, 0x31, 0x41, 0x32, 0x00]) // model 2
      .raw([GS, 0x28, 0x6b, 3, 0, 0x31, 0x43, Math.max(1, Math.min(16, size))])
      .raw([GS, 0x28, 0x6b, 3, 0, 0x31, 0x45, levels[level] || 49])
      .raw([GS, 0x28, 0x6b, storeLength & 0xff, storeLength >> 8, 0x31, 0x50, 0x30])
      .raw(payload)
      .raw([GS, 0x28, 0x6b, 3, 0, 0x31, 0x51, 0x30]);
  }

  cut(mode = "partial") {
    if (mode === "none") return this;
    return this.raw([GS, 0x56, mode === "full" ? 0 : 1]);
  }

  /** Kicks the cash drawer connected to the printer (pin 2). */
  openDrawer() {
    return this.raw([ESC, 0x70, 0x00, 0x19, 0xfa]);
  }

  beep(times = 1) {
    return this.raw([ESC, 0x42, Math.max(1, Math.min(9, times)), 2]);
  }

  build() {
    return Uint8Array.from(this.bytes);
  }
}
