// Run with node frontend/test-shop.mjs. Neither real credentials nor AWS calls are used.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const fixture = async file => {
  const source = readFileSync(new URL('./src/' + file, import.meta.url), 'utf8')
    .replace('import.meta.env.VITE_BACKEND_URL', "''");
  return import('data:text/javascript;base64,' + Buffer.from(source).toString('base64'));
};
const { fetchAllCloudData, fetchShopImages } = await fixture('services/grobotApi.js');
const { confidenceText } = await fixture('utils/sighting.js');
const calls = [];
const shopId = 'SHOP-002';
const events = Array.from({ length: 129 }, (_, i) => ({
  shop_id: shopId, event_id: shopId + '-F' + (900 - i),
}));
Object.defineProperty(globalThis, 'localStorage', { value: { getItem: () => 'fixture' } });
globalThis.fetch = async (url, { headers }) => {
  const u = new URL(url, 'https://test.invalid');
  calls.push([u, headers.Authorization]);
  const start = Number(u.searchParams.get('offset'));
  const items = u.pathname.endsWith('/events') || u.pathname.endsWith('/images') ? events : [];
  return { ok: true, status: 200, json: async () => ({
    items: items.slice(start, start + 100), total: items.length,
    next_offset: start + 100 < items.length ? start + 100 : null,
  }) };
};
const result = await fetchAllCloudData({ shopId });
assert.equal(result.events.length, 129);
assert.equal(calls.length, 5);
assert.equal(result.images.length, 100);
assert.equal((await fetchShopImages(shopId, 100, events.at(-1).event_id)).length, 129);
assert(calls.every(([u, token]) => token === 'Bearer fixture' && u.searchParams.get('shop_id') === shopId));
const score = confidence => confidenceText({ detection_mode: 'ML', confidence });
assert.equal(score('0.80943'), '80.94%');
assert.equal(score(0), '0.00%');
for (const input of ['', null, -1, 1.1, 'invalid']) assert.equal(score(input), 'Unavailable');
assert.equal(confidenceText({ confidence: 1, detection_mode: 'SIMULATED' }), 'Unavailable');
console.log('PASS shop pagination, scoped requests, older image lookup and ML scores');
