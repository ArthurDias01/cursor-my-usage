# My Cursor Usage

See plan usage in the status bar. Hover for Cursor Models and Other Models. Click the percentage to open **Plan & Usage**. If Cursor omits the total, the status bar names the model group it shows.

## Connect on macOS

Older Cursor versions can use the local desktop session automatically. If you see **Cursor: Connect**, Cursor has encrypted the desktop session or the session is unavailable. The extension leaves encrypted credentials alone.

1. Sign in to the [Cursor dashboard](https://cursor.com/dashboard) with the same account you use in the editor.
2. In Chrome, open Developer Tools with **Option + Command + I**. Under **Application → Storage → Cookies → https://cursor.com**, select **WorkosCursorSessionToken**.
3. Copy only its value. Click **Cursor: Connect** in the status bar and paste into the masked prompt. Press Enter, then clear your clipboard.

**This cookie grants access to your account.** Never share it, paste it in chat, or put it in a settings file. Skip setup if you do not want the extension to use your dashboard session.

The extension checks the session before saving it in VS Code SecretStorage. When it expires, connect again. The dashboard session takes priority over the editor account. If you switch accounts, run **Cursor Usage: Disconnect Dashboard** to remove it, then connect the new account.

## Refresh

Usage refreshes every three minutes. Run **Cursor Usage: Refresh** to check immediately. **Cursor Usage: Open Plan & Usage** opens the editor settings even when disconnected. Some plans do not report percentages.

## Privacy

The extension sends the dashboard cookie only to `https://cursor.com/api/usage-summary`. Without a connected dashboard, it reads the local Cursor database with macOS `sqlite3` in read-only mode and uses an available plaintext access token only with `https://api2.cursor.sh/aiserver.v1.DashboardService/GetCurrentPeriodUsage`. Neither request follows redirects. The extension never logs credentials or sends analytics.

## License

MIT
