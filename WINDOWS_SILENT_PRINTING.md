# Windows Silent Printing Setup

This project uses normal browser printing via `window.print()`. On a dedicated Windows POS terminal, Microsoft Edge can be configured to print silently to the default printer so the native print dialog does not remain open.

## Recommended setup

1. Install the thermal printer with its Windows driver.
2. In Windows printer settings, set the **80 mm thermal printer** as the default printer.
3. In that printer's defaults/preferences, select the correct **80 mm receipt paper** profile and keep the desired default orientation/quality settings there.
4. Use Microsoft Edge version **144 or newer**.
5. Enable Edge's `SilentPrintingEnabled` policy.
6. Open the POS portal in Edge and use the existing **Yazdır / Fiş Yazdır** buttons as usual.

With the policy enabled, Edge sends the job directly to the default printer using that printer's default settings.

## Enable the Edge policy

### Option A — Group Policy

1. Install the Microsoft Edge policy templates if they are not already available on the machine.
2. Open **Group Policy Editor**.
3. Go to:

   `Administrative Templates > Microsoft Edge > Enable Silent Printing`

4. Set it to **Enabled**.
5. Restart Edge.

### Option B — Registry

Create or set the following value:

| Path | Value name | Type | Data |
| --- | --- | --- | --- |
| `HKEY_LOCAL_MACHINE\SOFTWARE\Policies\Microsoft\Edge` | `SilentPrintingEnabled` | `REG_DWORD` | `1` |

Then restart Edge.

## Important behavior

- Silent printing always uses the **default printer** and its **default printer settings**.
- If the default printer is wrong, the POS portal will silently print to the wrong device.
- If the thermal driver is configured with the wrong paper size, the page may be scaled or clipped even though the app layout is 80 mm-aware.
- The app still uses the same receipt buttons and `window.print()` call; silent printing is a workstation policy, not a JavaScript feature.

## Troubleshooting checklist

If receipts are not coming out correctly:

1. Confirm the thermal printer is the Windows default printer.
2. Confirm the printer defaults are set to the correct 80 mm receipt paper profile.
3. Confirm Edge is version 144+.
4. Confirm the Edge policy is enabled by opening:

   `edge://policy`

   and checking that `SilentPrintingEnabled` is present and enabled.
5. Restart Edge after changing policy or printer defaults.

## When to use PrintBridge instead

Use the existing PrintBridge approach if the project later needs:

- choosing among multiple printers from inside the app
- direct ESC/POS commands
- printer health/status checks
- no dependency on browser policy

For the current one-terminal setup, Edge silent printing is the simpler path.
