const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, rm, writeFile, readFile } = require('node:fs/promises');
const { join } = require('node:path');
const { tmpdir } = require('node:os');
const { Dashboard, parseDashboard } = require('../out/dashboard');

const html = '<html><body><pre>{"individualUsage":{"plan":{"autoPercentUsed":12,"apiPercentUsed":0}}}</pre></body></html>';

test('distinguishes Chrome JSON, signed-out responses, and error pages', () => {
  assert.deepEqual(parseDashboard(html), {cursor:12,other:0,total:undefined});
  assert.equal(parseDashboard('<pre>{"error":"not_authenticated"}</pre>'), null);
  assert.throws(() => parseDashboard('<html>offline</html>'));
  assert.throws(() => parseDashboard('<pre>{"error":"server_error"}</pre>'));
});

test('sign-in, concurrent refresh across windows, and scoped disconnect', async t => {
  const dir = await mkdtemp(join(tmpdir(), 'cmu-'));
  t.after(() => rm(dir, {recursive:true,force:true}));
  await writeFile(join(dir, 'keep'), 'ok');
  const first = new Dashboard(dir), second = new Dashboard(dir);
  const launches = [];
  let running = false;
  for (const dashboard of [first, second]) {
    dashboard.launch = async interactive => {
      assert.equal(running, false);
      running = true;
      launches.push(interactive);
      await new Promise(resolve => setTimeout(resolve, 10));
      running = false;
      return {stdout:interactive ? '' : html};
    };
  }
  assert.equal(await first.read(), null);
  assert.equal((await first.connect()).cursor, 12);
  const results = await Promise.all([first.read(),first.read(),second.read()]);
  assert.deepEqual(results.map(usage => usage.cursor), [12,12,12]);
  assert.deepEqual(launches, [true,false,false,false]);
  await second.disconnect();
  assert.equal(await first.exists(), false);
  assert.equal(await readFile(join(dir, 'keep'), 'utf8'), 'ok');
});
