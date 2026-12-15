import { execFile } from 'child_process';
import { desktopToken, fetchUsage, sessionValue, Usage } from './usage';
import * as path from 'path';
import { promisify } from 'util';
import * as vscode from 'vscode';

const execFileAsync = promisify(execFile);
const REFRESH_INTERVAL_MS = 180000;
const CURSOR_USAGE_PINK = '#f778c6';
const CURSOR_SETTINGS_COMMAND = 'aiSettings.action.open';
const CURSOR_PLAN_USAGE_TAB = 'plan-usage';

let statusBarItem: vscode.StatusBarItem;
let usageBarItem: vscode.StatusBarItem;
let outputChannel: vscode.OutputChannel;

const SESSION = 'cursorDashboardSession';
const CONNECT = 'cursorMyUsage.connect';
const OPEN = 'cursorMyUsage.openPlanUsage';
let generation = 0;

export function activate(context: vscode.ExtensionContext) {
  outputChannel = vscode.window.createOutputChannel('Cursor My Usage');
  usageBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 101);
  usageBarItem.command = OPEN;
  usageBarItem.color = CURSOR_USAGE_PINK;
  statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
  const refresh = () => updateUsage(context.secrets);
  const interval = setInterval(refresh, REFRESH_INTERVAL_MS);
  context.subscriptions.push(
    outputChannel, usageBarItem, statusBarItem,
    { dispose: () => clearInterval(interval) },
    vscode.commands.registerCommand('cursorMyUsage.refresh', refresh),
    vscode.commands.registerCommand(OPEN, () =>
      vscode.commands.executeCommand(CURSOR_SETTINGS_COMMAND, CURSOR_PLAN_USAGE_TAB)),
    vscode.commands.registerCommand(CONNECT, async () => {
      const input = await vscode.window.showInputBox({
        title: 'Connect Cursor dashboard',
        prompt: 'Enter only the WorkosCursorSessionToken cookie value from cursor.com. Stored in SecretStorage. Never share it.',
        password: true,
        ignoreFocusOut: true,
        validateInput: value => sessionValue(value) ? undefined : 'Enter only the session cookie value.'
      });
      const session = input && sessionValue(input);
      if (!session) return;
      try {
        const usage = await fetchUsage({ session });
        if (!usage) {
          vscode.window.showErrorMessage('Cursor rejected this session. Sign in at cursor.com and try again.');
          return;
        }
        await context.secrets.store(SESSION, session);
        generation++;
        showUsage(usage);
      } catch {
        vscode.window.showErrorMessage('Could not verify dashboard usage. Check your connection and plan.');
      }
    }),
    vscode.commands.registerCommand('cursorMyUsage.disconnect', async () => {
      await context.secrets.delete(SESSION);
      await refresh();
    }),
    context.secrets.onDidChange(event => {
      if (event.key === SESSION) void refresh();
    })
  );
  void refresh();
}

function showMessage(text: string, tooltip: string, command: string) {
  usageBarItem.hide();
  statusBarItem.text = text;
  statusBarItem.tooltip = tooltip;
  statusBarItem.command = command;
  statusBarItem.show();
  outputChannel.appendLine(new Date().toISOString() + ' ' + tooltip);
}

function showUsage(usage: Usage) {
  const percent = Math.round(usage.total ?? usage.cursor ?? usage.other!);
  const label = usage.total !== undefined ? 'Cursor' : usage.cursor !== undefined ? 'Cursor Models' : 'Other Models';
  const tooltip = [
    ['Total', usage.total], ['Cursor Models', usage.cursor], ['Other Models', usage.other]
  ].map(([name, value]) => typeof value === 'number' ? name + ': ' + Math.round(value) + '%' : undefined)
    .filter(Boolean).join('\n');
  usageBarItem.text = renderUsageBar(percent);
  usageBarItem.tooltip = statusBarItem.tooltip = tooltip;
  statusBarItem.text = label + ': ' + percent + '%';
  statusBarItem.command = OPEN;
  usageBarItem.show();
  statusBarItem.show();
  outputChannel.appendLine(new Date().toISOString() + ' Usage refreshed');
}

async function updateUsage(secrets: vscode.SecretStorage) {
  const request = ++generation;
  try {
    const session = await secrets.get(SESSION);
    const token = session ? undefined : await getAccessToken();
    if (request !== generation) return;
    const usage = session ? await fetchUsage({ session }) : token ? await fetchUsage({ token }) : null;
    if (request !== generation) return;
    if (usage) return showUsage(usage);
    if (session && await secrets.get(SESSION) === session && request === generation) {
      await secrets.delete(SESSION);
      if (request !== generation) return;
    }
    showMessage('$(account) Cursor: Connect', session
      ? 'Dashboard session expired. Click to reconnect.'
      : 'Click to connect your Cursor dashboard. See extension README for setup.', CONNECT);
  } catch (error) {
    if (request !== generation) return;
    const message = error instanceof Error && /^Cursor returned (HTTP \d{3}|no plan percentages\.)$/.test(error.message)
      ? error.message : 'Could not load Cursor usage.';
    showMessage('$(warning) Cursor: Retry', message + ' Click to retry.', 'cursorMyUsage.refresh');
  }
}

async function getAccessToken() {
  const dbPath = path.join(process.env.HOME || '', 'Library/Application Support/Cursor/User/globalStorage/state.vscdb');
  try {
    const { stdout } = await execFileAsync('/usr/bin/sqlite3', [
      '-readonly', dbPath,
      "SELECT value FROM ItemTable WHERE key='cursorAuth/accessToken' LIMIT 1;"
    ]);
    return desktopToken(stdout);
  } catch {
    return undefined;
  }
}

function renderUsageBar(percent: number): string {
  // Thirteen cells × eight fill levels gives 104 visual steps. Every whole
  // percentage therefore gets its own state without making the status item wide.
  const cellCount = 13;
  const partialCells = ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉'];
  const clampedPercent = Math.max(0, Math.min(100, percent));
  const filledEighths = Math.round((clampedPercent / 100) * cellCount * 8);
  const fullCells = Math.floor(filledEighths / 8);
  const partialEighths = filledEighths % 8;
  const partialCell = partialEighths > 0 ? partialCells[partialEighths] : '';
  const emptyCells = cellCount - fullCells - (partialEighths > 0 ? 1 : 0);

  return `${'█'.repeat(fullCells)}${partialCell}${'░'.repeat(emptyCells)}`;
}

export function deactivate() { }
