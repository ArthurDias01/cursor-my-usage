"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.activate = activate;
exports.deactivate = deactivate;
const child_process_1 = require("child_process");
const usage_1 = require("./usage");
const dashboard_1 = require("./dashboard");
const path = __importStar(require("path"));
const util_1 = require("util");
const vscode = __importStar(require("vscode"));
const execFileAsync = (0, util_1.promisify)(child_process_1.execFile);
const REFRESH_INTERVAL_MS = 180000;
const CURSOR_USAGE_PINK = '#f778c6';
const CURSOR_SETTINGS_COMMAND = 'aiSettings.action.open';
const CURSOR_PLAN_USAGE_TAB = 'plan-usage';
let statusBarItem;
let usageBarItem;
let outputChannel;
let busy = false;
const CONNECT = 'cursorMyUsage.connect';
const OPEN = 'cursorMyUsage.openPlanUsage';
let generation = 0;
function activate(context) {
    outputChannel = vscode.window.createOutputChannel('Cursor My Usage');
    usageBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 101);
    usageBarItem.command = OPEN;
    usageBarItem.color = CURSOR_USAGE_PINK;
    statusBarItem = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Right, 100);
    const dashboard = new dashboard_1.Dashboard(context.globalStorageUri.fsPath);
    const refresh = () => busy ? undefined : updateUsage(dashboard);
    void context.secrets.delete('cursorDashboardSession').then(undefined, () => {
        outputChannel.appendLine('Could not remove the previous dashboard secret.');
    });
    const interval = setInterval(refresh, REFRESH_INTERVAL_MS);
    context.subscriptions.push(outputChannel, usageBarItem, statusBarItem, { dispose: () => dashboard.finishSignIn() }, { dispose: () => clearInterval(interval) }, vscode.commands.registerCommand('cursorMyUsage.refresh', refresh), vscode.commands.registerCommand(OPEN, () => vscode.commands.executeCommand(CURSOR_SETTINGS_COMMAND, CURSOR_PLAN_USAGE_TAB)), vscode.commands.registerCommand(CONNECT, async () => {
        if (busy) {
            dashboard.finishSignIn();
            return;
        }
        busy = true;
        const attempt = ++generation;
        showMessage('$(check) Cursor: Done', 'Click after signing in to close the dedicated Chrome window and check usage.', CONNECT);
        void vscode.window.showInformationMessage('Sign in to Cursor in the separate Chrome window. When the dashboard loads, click Done to close it and check usage.', 'Done').then(answer => {
            if (answer === 'Done' && generation === attempt)
                dashboard.finishSignIn();
        });
        try {
            const usage = await dashboard.connect();
            if (usage)
                showUsage(usage);
            else
                showConnect();
        }
        catch (error) {
            showFailure(error);
        }
        finally {
            busy = false;
        }
    }), vscode.commands.registerCommand('cursorMyUsage.disconnect', async () => {
        if (busy)
            return;
        const answer = await vscode.window.showWarningMessage('Remove the dedicated My Cursor Usage Chrome profile and its sign-in data?', { modal: true }, 'Disconnect');
        if (!answer || busy)
            return;
        busy = true;
        generation++;
        try {
            await dashboard.disconnect();
            await context.secrets.delete('cursorDashboardSession');
        }
        catch {
            vscode.window.showErrorMessage('Could not disconnect. Close the dashboard window and try again.');
        }
        finally {
            busy = false;
            await refresh();
        }
    }));
    void refresh();
}
function showMessage(text, tooltip, command) {
    usageBarItem.hide();
    statusBarItem.text = text;
    statusBarItem.tooltip = tooltip;
    statusBarItem.command = command;
    statusBarItem.show();
    outputChannel.appendLine(new Date().toISOString() + ' ' + tooltip);
}
function showUsage(usage) {
    const percent = Math.round(usage.total ?? usage.cursor ?? usage.other);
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
function showConnect() {
    showMessage('$(account) Cursor: Connect', 'Sign in to Cursor in a separate Chrome window, then click Done here.', CONNECT);
}
function showFailure(error) {
    if (error?.code === 'ENOENT') {
        showMessage('$(warning) Cursor: Chrome required', 'Install Google Chrome for macOS, then click to connect.', CONNECT);
        return;
    }
    const message = error instanceof Error && /^Cursor returned (HTTP \d{3}|no plan percentages\.)$/.test(error.message)
        ? error.message : 'Could not load Cursor usage.';
    showMessage('$(warning) Cursor: Retry', message + ' Click to retry.', 'cursorMyUsage.refresh');
}
async function updateUsage(dashboard) {
    const request = ++generation;
    try {
        const connected = await dashboard.exists();
        const token = connected ? undefined : await getAccessToken();
        if (request !== generation)
            return;
        const usage = connected ? await dashboard.read() : token ? await (0, usage_1.fetchUsage)(token) : null;
        if (request !== generation)
            return;
        if (usage)
            showUsage(usage);
        else
            showConnect();
    }
    catch (error) {
        if (request === generation)
            showFailure(error);
    }
}
async function getAccessToken() {
    const dbPath = path.join(process.env.HOME || '', 'Library/Application Support/Cursor/User/globalStorage/state.vscdb');
    try {
        const { stdout } = await execFileAsync('/usr/bin/sqlite3', [
            '-readonly', dbPath,
            "SELECT value FROM ItemTable WHERE key='cursorAuth/accessToken' LIMIT 1;"
        ]);
        return (0, usage_1.desktopToken)(stdout);
    }
    catch {
        return undefined;
    }
}
function renderUsageBar(percent) {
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
function deactivate() { }
//# sourceMappingURL=extension.js.map