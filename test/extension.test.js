const { test } = require('node:test');
const assert = require('node:assert/strict');
const Module = require('node:module');

test('encrypted desktop session → connect → refresh → rejected session → reconnect', async t => {
  const commands = {}, items = [], logs = [], values = new Map();
  const vscode = {
    StatusBarAlignment: {Right: 1},
    commands: { registerCommand(name, fn) { commands[name] = fn; } },
    window: {
      createOutputChannel: () => ({appendLine: line => logs.push(line)}),
      createStatusBarItem() {
        const item = {show() {this.visible=true},hide() {this.visible=false}};
        items.push(item);
        return item;
      },
      showInputBox: async options => {
        assert.equal(options.password, true);
        return 'user::private';
      }
    }
  };
  const original = Module._load;
  t.mock.method(Module, '_load', function (id, ...args) {
    if (id === 'vscode') return vscode;
    if (id === 'child_process') return {execFile: (file, argv, cb) => cb(null, {stdout:'cursor-safe-storage:v1:encrypted'})};
    return original.call(this, id, ...args);
  });
  let status = 200;
  const fetch = t.mock.method(global, 'fetch', async () =>
    Response.json({individualUsage:{plan:{autoPercentUsed:12,apiPercentUsed:0}}}, {status}));
  const subscriptions = [];
  t.after(() => subscriptions.forEach(item => item?.dispose?.()));
  require('../out/extension').activate({ subscriptions, secrets: {
    store: async (key, value) => values.set(key, value),
    get: async key => values.get(key),
    delete: async key => values.delete(key),
    onDidChange() {}
  }});
  await commands['cursorMyUsage.refresh']();
  const [bar, label] = items;
  assert.equal(fetch.mock.callCount(), 0);
  assert.equal(label.command, 'cursorMyUsage.connect');
  await commands[label.command]();
  assert.equal(values.size, 1);
  assert.equal(label.text, 'Cursor Models: 12%');
  assert.match(label.tooltip, /Other Models: 0%/);
  assert.equal(bar.visible, true);
  await commands['cursorMyUsage.refresh']();
  assert.equal(fetch.mock.callCount(), 2);
  status = 401;
  await commands['cursorMyUsage.refresh']();
  assert.equal(values.size, 0);
  assert.equal(bar.visible, false);
  assert.equal(label.command, 'cursorMyUsage.connect');
  assert.doesNotMatch(logs.join(' '), /private|encrypted/);
});
