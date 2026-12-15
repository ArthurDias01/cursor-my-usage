const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

test('encrypted desktop → browser login → auto refresh → expired → disconnect', async t => {
  const commands = {}, items = [], deleted = [];
  let connected = false, expired = false, tick;
  t.mock.method(global, 'setInterval', (fn, delay) => {
    assert.equal(delay, 180000);
    tick = fn;
  });
  const vscode = {
    StatusBarAlignment: {Right: 1},
    commands: { registerCommand(name, fn) { commands[name] = fn; } },
    window: {
      createOutputChannel: () => ({appendLine() {}}),
      createStatusBarItem() {
        const item = {show() {this.visible=true},hide() {this.visible=false}};
        items.push(item);
        return item;
      },
      async showInformationMessage() {},
      showWarningMessage: async () => 'Disconnect'
    }
  };
  class Dashboard {
    async exists() { return connected; }
    async connect() { connected = true; return {cursor:12,other:0}; }
    async read() { return expired ? null : {cursor:13,other:0}; }
    async disconnect() { connected = false; }
  }
  const original = Module._load;
  t.mock.method(Module, '_load', function (id, ...args) {
    if (id === 'vscode') return vscode;
    if (id === './dashboard') return {Dashboard};
    if (id === 'child_process') return {execFile: (file, argv, cb) => cb(null, {stdout:'cursor-safe-storage:v1:encrypted'})};
    return original.call(this, id, ...args);
  });
  const fetch = t.mock.method(global, 'fetch', async () => { throw Error('unexpected request'); });
  require('../out/extension').activate({ subscriptions: [], globalStorageUri:{fsPath:'/unused'},
    secrets: {delete: async key => deleted.push(key)} });
  await commands['cursorMyUsage.refresh']();
  const [bar, label] = items;
  assert.equal(label.command, 'cursorMyUsage.connect');
  assert.deepEqual(deleted, ['cursorDashboardSession']);
  await commands[label.command]();
  assert.equal(label.text, 'Cursor Models: 12%');
  assert.match(label.tooltip, /Other Models: 0%/);
  assert.equal(bar.visible, true);
  await tick();
  assert.equal(label.text, 'Cursor Models: 13%');
  expired = true;
  await tick();
  assert.equal(bar.visible, false);
  assert.equal(label.command, 'cursorMyUsage.connect');
  await commands['cursorMyUsage.disconnect']();
  assert.equal(connected, false);
  assert.equal(fetch.mock.callCount(), 0);
});
