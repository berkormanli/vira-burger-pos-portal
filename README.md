# Vira Burger POS Portal

Point-of-sale terminal for Vira Burger. The cashier takes an order from the
menu, opens it on a table, sends it to the kitchen, takes payment and prints
the receipt.

The menu lives in **PocketBase** — categories, products, prices, ingredients
and product photos are read from there and edited in place from the **Menü**
screen. Everything else (open tickets, table roster, terminal preferences)
is local to the terminal.

## Local development

```bash
pnpm install
pnpm dev
```

Build for production:

```bash
pnpm build
pnpm preview
```

## Screens

| Screen | What it does |
| --- | --- |
| **Sipariş** | Product grid from PocketBase, with the order panel: quantities, ingredient removals, per-line notes, table, guest and total. |
| **Masalar** | Floor plan with table status (boş / dolu / rezerve / temizleniyor). Opening a table starts or resumes its ticket. |
| **Mutfak** | Kitchen board — *Yeni → Hazırlanıyor → Hazır*. Tickets older than 20 minutes are flagged as late. |
| **Adisyonlar** | Two views. *Bugün* — today's revenue, completed tickets, average ticket and best sellers. *Tüm Adisyonlar* — every ticket grouped by table (switchable to day), with status filters (Tümü / Açık / Yeni / Hazırlanıyor / Hazır / Geç / Tamamlandı), a date range, search, expandable line items, and receipt reprint. |
| **Menü** | Category and product management, written straight to PocketBase. Product photos are uploaded from the terminal. |
| **Yazıcı** | Printer profiles with a live, character-exact receipt preview: transport (PrintBridge or browser), paper width, font, characters per line, encoding and ESC/POS code table, sizes, cut, cash drawer, copies, header/footer and QR. Prints sample receipts, bills, kitchen slips, a test slip and a code-page test. |
| **Ayarlar** | PocketBase address, auth collection and restaurant, sound, table roster, JSON backup (including printer profiles). |

## PocketBase

- Base URL: `VITE_POCKETBASE_URL`, or change it in **Ayarlar → Bağlantı**.
- Collections used: `restaurants`, `menu_categories`, `menu_items` — see
  [`pocketbase_schema.md`](./pocketbase_schema.md).
- Terminal login authenticates against the collection configured in
  **Ayarlar → Yetkili koleksiyonu** (`_superusers` by default). Point it at a
  staff collection to give cashiers their own accounts.
- Menu changes are written per record, so product photos and other
  restaurants' menus are never lost by an edit.
- If PocketBase cannot be reached, the terminal keeps working with the bundled
  default menu and says so; **Menü → Varsayılan menüyü aktar** pushes that menu
  into PocketBase once the connection is back.

## Receipt printing

Every printed document (customer receipt, bill or "ön adisyon", kitchen slip,
test slip, width test) is laid out once as blocks and rendered either to HTML
for the browser or to ESC/POS bytes (`src/lib/printing/`). The preview on the
**Yazıcı** screen and in the receipt dialog is the printed output.

A **printer profile** bundles one setup. Profiles are kept side by side and the
active one is switched from the top bar, the receipt preview and the Yazıcı
screen, so settings can be tried one after the other. Ready-made profiles:
Tarayıcı 80 mm Termal, Tarayıcı 80 mm Modern, Tarayıcı 58 mm Termal,
Tarayıcı A5 (office printer), and three PrintBridge profiles.

### Printing from the browser (default)

| Setting | Options |
| --- | --- |
| Yazdırma şekli | Hidden frame (default) or a small window that closes after printing; wait time before printing |
| Sayfa boyutu | Roll with the page height **measured from the receipt** (no wasted paper), roll with the driver's paper length, custom W × H, A5, A4 |
| Geometry | Roll width 80/58 mm, page width, printable content width, centre/left alignment, top/bottom/left/right margins, extra blank space at the end |
| Düzen | **Termal**: monospace, column-aligned like a thermal printer, characters per line, normal/condensed. **Modern**: proportional font, real alignment, smaller secondary lines |
| Type | Courier New, Consolas, Lucida Console, system mono, Arial, Segoe UI, Tahoma, Verdana, Georgia; size (pt), line height, darkness (normal / dark / darker) |
| Currency | `1.250,00 TL` or `₺1.250,00` |
| Logo | Upload once; per profile: on/off, width %, original / greyscale / black-and-white, logo instead of the business name |
| QR code | Drawn in the page (no printer support needed), size in mm |
| Copies | 1–3, each on its own page (own cut) or one after another |

Monospace receipts are sized from the real glyph width of the chosen font, so
a missing font falls back without breaking the columns. **Genişlik / hiza
testi** prints a millimetre ruler across the content width to find the
printable width and the left offset of a printer.

To print with one tap and no dialog, start Chrome with `--kiosk-printing` or
enable Edge's `SilentPrintingEnabled` policy; the receipt then goes straight to
the default printer. See [`WINDOWS_SILENT_PRINTING.md`](./WINDOWS_SILENT_PRINTING.md).

### PrintBridge (optional)

PrintBridge profiles post ESC/POS bytes to the PrintBridge service on the
terminal (`POST {bridge}/print/raw`, falling back to `/raw`) and control the
cutter, cash drawer, code tables and the printer's own QR codes. If Turkish
letters come out garbled, print **Kod sayfası testi** and enter the table
number and encoding of the line that reads correctly. **.bin** downloads the
raw bytes for debugging. See [`PRINTBRIDGE_README.md`](./PRINTBRIDGE_README.md).

### Automation

Yazıcı → Otomatik yazdırma: print the customer receipt when the payment is
taken, skip the preview for a one-tap checkout, and print the kitchen slip
when a ticket is opened. Items added later are sent with **Mutfağa gönder**,
which prints only what the kitchen has not received yet.

## Local data

Tickets, table states and terminal settings are stored in this browser:

| Key | Contents |
| --- | --- |
| `vira_pos_tickets_v1` | Open and completed tickets |
| `vira_pos_table_states_v1` | Reserved / cleaning table flags |
| `vira_pos_settings_v1` | Terminal settings and table roster |
| `vira_pos_print_v1` | Printer profiles, automation, receipt header/footer and logo |

Use **Ayarlar → Yedek** to export and restore them as a JSON file.

## Retired integrations

The former Getir delivery-order sync, GİB invoice generation and the related
backend API documentation are no longer part of this frontend. The documents
kept in the repository describe that retired stack and are not used by the app.
