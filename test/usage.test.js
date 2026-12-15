const { test } = require('node:test');
const assert = require('node:assert/strict');
const { desktopToken, sessionValue, parseUsage, fetchUsage } = require('../out/usage');

test('never sends encrypted desktop values as tokens', () => {
  for (const value of ['', '  ', 'cursor-safe-storage:v1:abc\n', ' cursor-safe-storage:v2:abc']) {
    assert.equal(desktopToken(value), undefined);
  }
  assert.equal(desktopToken(' legacy\n'), 'legacy');
});

test('accepts one dashboard value and rejects extra cookies or headers', () => {
  assert.equal(sessionValue('WorkosCursorSessionToken=user%3A%3Atoken'), 'user%3A%3Atoken');
  assert.equal(sessionValue('user::token'), 'user::token');
  for (const value of ['user::token; unrelated=x', 'user::token\r\nx:test', 'abc', '']) {
    assert.equal(sessionValue(value), undefined);
  }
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

test('isolates credentials by endpoint and refuses redirects', async t => {
  const requests = [];
  t.mock.method(global, 'fetch', async (url, options) => {
    requests.push({url, options});
    return Response.json({individualUsage:{plan:{totalPercentUsed:7}}});
  });
  assert.equal((await fetchUsage({session:'user::abc'})).total, 7);
  await fetchUsage({token:'legacy'});
  assert.equal(requests[0].url, 'https://cursor.com/api/usage-summary');
  assert.deepEqual(requests[0].options.headers, {Cookie:'WorkosCursorSessionToken=user::abc'});
  assert.equal(new URL(requests[1].url).origin, 'https://api2.cursor.sh');
  assert.equal(requests[1].options.headers.Authorization, 'Bearer legacy');
  assert.equal(requests[1].options.headers.Cookie, undefined);
  for (const {options} of requests) assert.equal(options.redirect, 'error');
});

test('distinguishes expired sessions from outages', async t => {
  let status = 401;
  t.mock.method(global, 'fetch', async () => new Response('', {status}));
  assert.equal(await fetchUsage({session:'user::expired'}), null);
  status = 503;
  await assert.rejects(fetchUsage({token:'legacy'}), /HTTP 503/);
});
