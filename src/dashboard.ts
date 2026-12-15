import { ChildProcess, execFile } from 'child_process';
import { access, mkdir, readlink, rm, symlink, unlink } from 'fs/promises';
import { homedir } from 'os';
import { dirname, join } from 'path';
import { promisify } from 'util';
import { parseUsage, Usage } from './usage';

const run = promisify(execFile);
const chromePath = 'Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export function parseDashboard(html: string): Usage | null {
  const pre = html.match(/<pre(?:\s[^>]*)?>([\s\S]*?)<\/pre>/i);
  if (!pre) throw new Error('Dashboard unavailable');
  const data = JSON.parse(pre[1].replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'));
  if (data?.error === 'not_authenticated') return null;
  return parseUsage(data);
}

export class Dashboard {
  private readonly profile: string;
  private signIn?: ChildProcess;
  private pending?: Promise<Usage | null>;

  constructor(storage: string) {
    this.profile = join(storage, 'dashboard-chrome');
  }

  async exists() {
    try {
      await access(this.profile);
      return true;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code === 'ENOENT') return false;
      throw error;
    }
  }

  private async launch(interactive: boolean) {
    const chrome = await access('/' + chromePath).then(() => '/' + chromePath, () => join(homedir(), chromePath));
    const args = [
      '--user-data-dir=' + this.profile, '--no-first-run', '--no-default-browser-check',
      '--disable-sync', '--disable-background-mode',
      ...(interactive ? ['--app=https://cursor.com/dashboard'] :
        ['--headless', '--dump-dom', 'https://cursor.com/api/usage-summary'])
    ];
    const task = run(chrome, args, { timeout: interactive ? 0 : 30000, maxBuffer: 2 ** 20 });
    if (!interactive) return task;
    this.signIn = task.child;
    try {
      return await task;
    } catch (error) {
      if (task.child.killed && task.child.signalCode === 'SIGTERM') return { stdout: '' };
      throw error;
    } finally {
      this.signIn = undefined;
    }
  }

  finishSignIn() {
    // Closing the last window on macOS can leave the profile in use.
    this.signIn?.kill('SIGTERM');
  }

  // Each editor window has its own extension host. Serialize Chrome launches
  // across hosts so background refresh cannot open tabs in the sign-in window.
  private async exclusive<T>(operation: () => Promise<T>): Promise<T> {
    const lock = this.profile + '.lock';
    await mkdir(dirname(this.profile), { recursive: true, mode: 0o700 });
    for (let attempt = 0; ; attempt++) {
      try {
        await symlink(String(process.pid), lock);
        break;
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'EEXIST' || attempt >= 30) throw error;
        const pid = Number(await readlink(lock).catch(() => ''));
        if (pid > 0) {
          try { process.kill(pid, 0); } catch (err) {
            if ((err as NodeJS.ErrnoException).code === 'ESRCH') await unlink(lock).catch(() => {});
          }
        }
        await wait(500);
      }
    }
    try {
      return await operation();
    } finally {
      await unlink(lock);
    }
  }

  async connect() {
    return this.exclusive(async () => {
      await mkdir(this.profile, { recursive: true, mode: 0o700 });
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

  private async load() {
    if (!await this.exists()) return null;
    const { stdout } = await this.launch(false);
    return parseDashboard(stdout);
  }

  async disconnect() {
    return this.exclusive(async () => {
      await rm(this.profile, { recursive: true, force: true });
    });
  }
}
