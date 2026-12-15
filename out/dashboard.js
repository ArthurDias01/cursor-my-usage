"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.Dashboard = void 0;
exports.parseDashboard = parseDashboard;
const child_process_1 = require("child_process");
const promises_1 = require("fs/promises");
const os_1 = require("os");
const path_1 = require("path");
const util_1 = require("util");
const usage_1 = require("./usage");
const run = (0, util_1.promisify)(child_process_1.execFile);
const chromePath = 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));
function parseDashboard(html) {
    const pre = html.match(/<pre(?:\s[^>]*)?>([\s\S]*?)<\/pre>/i);
    if (!pre)
        throw new Error('Dashboard unavailable');
    const data = JSON.parse(pre[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
    if (data?.error === 'not_authenticated')
        return null;
    return (0, usage_1.parseUsage)(data);
}
class Dashboard {
    constructor(storage) {
        this.profile = (0, path_1.join)(storage, 'dashboard-chrome');
    }
    async exists() {
        try {
            await (0, promises_1.access)(this.profile);
            return true;
        }
        catch (error) {
            if (error.code === 'ENOENT')
                return false;
            throw error;
        }
    }
    async launch(interactive) {
        const chrome = await (0, promises_1.access)('/' + chromePath).then(() => '/' + chromePath, () => (0, path_1.join)((0, os_1.homedir)(), chromePath));
        const args = [
            '--user-data-dir=' + this.profile, '--no-first-run', '--no-default-browser-check',
            '--disable-sync', '--disable-background-mode',
            ...(interactive ? ['--app=https://cursor.com/dashboard'] :
                ['--headless', '--dump-dom', 'https://cursor.com/api/usage-summary'])
        ];
        const task = run(chrome, args, { timeout: interactive ? 0 : 30000, maxBuffer: 2 ** 20 });
        if (!interactive)
            return task;
        this.signIn = task.child;
        try {
            return await task;
        }
        catch (error) {
            if (task.child.killed && task.child.signalCode === 'SIGTERM')
                return { stdout: '' };
            throw error;
        }
        finally {
            this.signIn = undefined;
        }
    }
    finishSignIn() {
        // Closing the last window on macOS can leave the profile in use.
        this.signIn?.kill('SIGTERM');
    }
    // Each editor window has its own extension host. Serialize Chrome launches
    // across hosts so background refresh cannot open tabs in the sign-in window.
    async exclusive(operation) {
        const lock = this.profile + '.lock';
        await (0, promises_1.mkdir)((0, path_1.dirname)(this.profile), { recursive: true, mode: 0o700 });
        for (let attempt = 0;; attempt++) {
            try {
                await (0, promises_1.symlink)(String(process.pid), lock);
                break;
            }
            catch (error) {
                if (error.code !== 'EEXIST' || attempt >= 30)
                    throw error;
                const pid = Number(await (0, promises_1.readlink)(lock).catch(() => ''));
                if (pid > 0) {
                    try {
                        process.kill(pid, 0);
                    }
                    catch (err) {
                        if (err.code === 'ESRCH')
                            await (0, promises_1.unlink)(lock).catch(() => { });
                    }
                }
                await wait(500);
            }
        }
        try {
            return await operation();
        }
        finally {
            await (0, promises_1.unlink)(lock);
        }
    }
    async connect() {
        return this.exclusive(async () => {
            await (0, promises_1.mkdir)(this.profile, { recursive: true, mode: 0o700 });
            await this.launch(true);
            return this.load();
        });
    }
    read() {
        if (!this.pending) {
            this.pending = this.exclusive(() => this.load()).finally(() => { this.pending = undefined; });
        }
        return this.pending;
    }
    async load() {
        if (!await this.exists())
            return null;
        const { stdout } = await this.launch(false);
        return parseDashboard(stdout);
    }
    async disconnect() {
        return this.exclusive(async () => {
            await (0, promises_1.rm)(this.profile, { recursive: true, force: true });
        });
    }
}
exports.Dashboard = Dashboard;
//# sourceMappingURL=dashboard.js.map