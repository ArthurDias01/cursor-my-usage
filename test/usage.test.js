const { test } = require('node:test');
const assert = require('node:assert/strict');
const { desktopToken, parseUsage, fetchUsage } = require('../out/usage');

test('never sends encrypted desktop values as tokens', () => {
  for (const value of ['', '  ', 'cursor-safe-storage:v1:abc\n', ' cursor-safe-storage:v2:abc']) {
    assert.equal(desktopToken(value), undefined);
  }
  assert.equal(desktopToken(' legacy\n'), 'legacy');
});

test('keeps separate quotas and zero without inventing a total', () => {
  assert.deepEqual(parseUsage({individualUsage:{plan:{autoPercentUsed:12,apiPercentUsed:0}}}),
    {total:undefined,cursor:12,other:0});
  assert.equal(parseUsage({planUsage:{totalPercentUsed:'0'}}).total, 0);
  assert.equal(parseUsage({usage:{percentUsed:120}}).total, 100);
  for (const value of [null, undefined, false, ' ', 'bad']) {
    assert.throws(() => parseUsage({planUsage:{totalPercentUsed:value}}), /no plan percentages/);
  }
});

test('legacy requests stay on Cursor and refuse redirects', async t => {
  t.mock.method(global, 'fetch', async (url, options) => {
    assert.equal(new URL(url).origin, 'https://api2.cursor.sh');
    assert.equal(options.headers.Authorization, 'Bearer legacy');
    assert.equal(options.redirect, 'error');
    return Response.json({planUsage:{totalPercentUsed:7}});
  });
  assert.equal((await fetchUsage('legacy')).total, 7);
});

test('distinguishes expired sessions from outages', async t => {
  let status = 401;
  t.mock.method(global, 'fetch', async () => new Response('', {status}));
  assert.equal(await fetchUsage('expired'), null);
  status = 503;
  await assert.rejects(fetchUsage('legacy'), /HTTP 503/);
});
