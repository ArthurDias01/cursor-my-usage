# My Cursor Usage

See Cursor plan usage in the status bar. Hover for Cursor Models and Other Models. Click the percentage to open **Plan & Usage**. If Cursor omits the total, the status bar names the model group it shows.

## Connect on macOS

Older Cursor versions can use the local desktop session automatically. When Cursor encrypts its session, **Cursor: Connect** opens a separate Google Chrome window.

1. Click **Cursor: Connect** or run **Cursor Usage: Connect Dashboard**.
2. Sign in at cursor.com with the account you use in the editor.
3. Once the dashboard loads, return to the editor and click **Cursor: Done** in the status bar. This closes the dedicated Chrome window and checks your usage.

Chrome remembers the sign-in for automatic refreshes. No copying cookies or API keys. If your session expires, click **Cursor: Connect** again. Users upgrading from 1.0.8 will need to sign in once. The extension removes the previous manually entered session from SecretStorage.

The connected dashboard takes priority over the desktop account. To change accounts, run **Cursor Usage: Disconnect Dashboard** and confirm removal of the dedicated browser profile. Then connect again.

## Refresh

Usage refreshes every three minutes. Run **Cursor Usage: Refresh** to check immediately. **Cursor Usage: Open Plan & Usage** opens the editor settings even when disconnected. Some plans do not report percentages.

## Privacy and requirements

The dashboard flow requires Google Chrome in `/Applications` or `~/Applications` on macOS. Chrome stores sign-in data in a separate profile inside the extension's local storage. Use that window only for Cursor. Disconnect before uninstalling to remove this profile.

For each refresh, the extension launches Chrome in the background to load `https://cursor.com/api/usage-summary` and reads the percentages from the page. It does not read browser cookies or use your regular Chrome profile.

Without a connected dashboard, the extension checks the local Cursor database with macOS `sqlite3` in read-only mode. It skips encrypted tokens and uses a legacy plaintext token only with `https://api2.cursor.sh/aiserver.v1.DashboardService/GetCurrentPeriodUsage`. The extension never logs credentials or sends analytics.

## License

MIT
