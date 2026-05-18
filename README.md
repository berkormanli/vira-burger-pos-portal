# Vira Burger POS Portal

Frontend portal for order handling, invoices, printing, and local **Salon Adisyon** workflows.

## Local development

```bash
pnpm install
pnpm dev
```

## Receipt printing

The app uses browser printing for receipt previews. For a dedicated Windows POS terminal, see:

- [`WINDOWS_SILENT_PRINTING.md`](./WINDOWS_SILENT_PRINTING.md) — recommended setup for one-click thermal receipt printing with Microsoft Edge
- [`PRINTBRIDGE_README.md`](./PRINTBRIDGE_README.md) — alternative direct-print architecture if the project later needs printer selection or ESC/POS control from the app itself

## Salon Adisyon local data

`Salon Adisyon` is intentionally local-first for the current single-terminal setup:

- menu categories and items are stored in browser `localStorage`
- open tabs are stored locally
- the screen includes JSON export/import for local backup and restore
