'use strict';
const test = require('node:test'); const assert = require('node:assert');
const fs = require('node:fs'); const os = require('node:os'); const path = require('node:path');
const { createServer } = require('../src/server');
const { hashPassword, verifyPassword, newToken, hashToken } = require('../src/auth');

let server, base, cookie;
test.before(async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'hk-'));
  server = createServer({ dataFile: path.join(dir, 'db.json') });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
test.after(() => server.close());
async function call(method, p, body, headers = {}) {
  const res = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...headers }, body: body ? JSON.stringify(body) : undefined });
  const text = await res.text(); let data; try { data = JSON.parse(text); } catch { data = text; }
  return { status: res.status, data, headers: res.headers };
}

test('password hash round trip', () => { const h = hashPassword('secret123'); assert.ok(verifyPassword('secret123', h)); assert.ok(!verifyPassword('wrong', h)); assert.ok(!h.includes('secret123')); });
test('token hashing is one-way', () => { const t = newToken(); assert.notEqual(hashToken(t), t); assert.equal(hashToken(t), hashToken(t)); });
test('health is public', async () => { const r = await call('GET', '/api/health'); assert.equal(r.status, 200); assert.equal(r.data.app, 'hearthkeep'); });
test('unauthenticated API is rejected', async () => { const r = await call('GET', '/api/items'); assert.equal(r.status, 401); });
test('wrong password rejected', async () => { const r = await call('POST', '/api/auth/login', { username: 'admin', password: 'nope' }); assert.equal(r.status, 401); });
test('login sets httpOnly cookie', async () => { const r = await call('POST', '/api/auth/login', { username: 'admin', password: 'hearthkeep' }); assert.equal(r.status, 200); cookie = r.headers.get('set-cookie').split(';')[0]; assert.ok(r.headers.get('set-cookie').includes('HttpOnly')); });
test('me returns admin', async () => { const r = await call('GET', '/api/me'); assert.equal(r.data.user.role, 'admin'); });
test('seeded items listed with enrichment', async () => { const r = await call('GET', '/api/items'); assert.equal(r.data.items.length, 10); assert.ok(r.data.items[0].locationPath !== undefined); });
test('search filter works', async () => { const r = await call('GET', '/api/items?q=rice'); assert.ok(r.data.items.some(i => i.name.includes('Rice'))); });
test('kind filter works', async () => { const r = await call('GET', '/api/items?kind=consumable'); assert.ok(r.data.items.every(i => i.kind === 'consumable')); });
test('create, update, delete item', async () => {
  const c = await call('POST', '/api/items', { name: 'Coffee Beans', kind: 'consumable', quantity: 2, unit: 'bag', minQuantity: 1 });
  assert.equal(c.status, 201); const id = c.data.item.id;
  const up = await call('PUT', `/api/items/${id}`, { quantity: 5 }); assert.equal(up.data.item.quantity, 5);
  const del = await call('DELETE', `/api/items/${id}`); assert.equal(del.status, 200);
  const again = await call('DELETE', `/api/items/${id}`); assert.equal(again.status, 404);
});
test('create item without name is 400', async () => { const r = await call('POST', '/api/items', { quantity: 1 }); assert.equal(r.status, 400); });
test('consume and restock adjust quantity and log events', async () => {
  const items = (await call('GET', '/api/items?q=milk')).data.items; const milk = items.find(i => i.name === 'Whole Milk');
  const c = await call('POST', `/api/items/${milk.id}/consume`, { amount: 1 }); assert.equal(c.data.item.quantity, 0);
  const r = await call('POST', `/api/items/${milk.id}/restock`, { amount: 3 }); assert.equal(r.data.item.quantity, 3);
  const audit = await call('GET', '/api/audit'); assert.ok(audit.data.events.length >= 2);
});
test('label.svg renders', async () => { const items = (await call('GET', '/api/items')).data.items; const r = await call('GET', `/api/items/${items[0].id}/label.svg`); assert.equal(r.status, 200); assert.ok(String(r.data).includes('<svg')); });
test('locations CRUD with path', async () => { const c = await call('POST', '/api/locations', { name: 'Attic', icon: '🪜' }); assert.equal(c.status, 201); const list = await call('GET', '/api/locations'); assert.ok(list.data.locations.some(l => l.name === 'Attic')); });
test('shopping suggest + receive moves into inventory', async () => {
  const before = (await call('GET', '/api/items')).data.items.length;
  const c = await call('POST', '/api/shopping', { name: 'Pasta', quantity: 2, unit: 'pack' });
  const r = await call('POST', `/api/shopping/${c.data.shopping.id}/receive`, {}); assert.equal(r.data.shopping.done, true);
  const after = (await call('GET', '/api/items')).data.items; assert.equal(after.length, before + 1); assert.ok(after.some(i => i.name === 'Pasta'));
});
test('maintenance complete reschedules', async () => { const list = (await call('GET', '/api/maintenance')).data.maintenance; const t = list[0]; const r = await call('POST', `/api/maintenance/${t.id}/complete`, {}); assert.ok(r.data.maintenance.nextDue > new Date().toISOString().slice(0, 10)); });
test('loan create and return', async () => { const items = (await call('GET', '/api/items')).data.items; const c = await call('POST', '/api/loans', { itemId: items[0].id, borrower: 'Alex', dueDate: '2027-01-01' }); assert.equal(c.status, 201); const r = await call('POST', `/api/loans/${c.data.loan.id}/return`, {}); assert.ok(r.data.loan.returnedAt); });
test('loan for missing item is 404', async () => { const r = await call('POST', '/api/loans', { itemId: 'nope', borrower: 'Alex' }); assert.equal(r.status, 404); });
test('analytics and alerts endpoints', async () => { const a = await call('GET', '/api/analytics'); assert.ok(a.data.itemCount >= 10); const al = await call('GET', '/api/alerts'); assert.ok(Array.isArray(al.data.alerts)); });
test('suggestions endpoint', async () => { const r = await call('GET', '/api/suggestions'); assert.ok(Array.isArray(r.data.shopping)); assert.ok(Array.isArray(r.data.recipes)); });
test('CSV import creates items', async () => { const r = await call('POST', '/api/import', { csv: 'name,kind,quantity,unit\nTea,consumable,3,box\nHoney,consumable,1,jar' }); assert.equal(r.data.created, 2); });
test('export JSON excludes credentials', async () => { const r = await call('GET', '/api/export'); assert.ok(Array.isArray(r.data.items)); assert.equal(r.data.users, undefined); assert.ok(!JSON.stringify(r.data).includes('passwordHash')); });
test('export CSV', async () => { const r = await call('GET', '/api/export?format=csv'); assert.ok(String(r.data).startsWith('name,kind')); });
test('API token authenticates', async () => { const t = await call('POST', '/api/tokens', { name: 'test' }); assert.ok(t.data.token.startsWith('hk_')); const saved = cookie; cookie = ''; const r = await call('GET', '/api/me', null, { Authorization: `Bearer ${t.data.token}` }); assert.equal(r.status, 200); cookie = saved; });
test('viewer is read-only', async () => {
  await call('POST', '/api/users', { username: 'viewer1', password: 'viewerpass', role: 'viewer' });
  const saved = cookie; cookie = '';
  const login = await call('POST', '/api/auth/login', { username: 'viewer1', password: 'viewerpass' }); cookie = login.headers.get('set-cookie').split(';')[0];
  const read = await call('GET', '/api/items'); assert.equal(read.status, 200);
  const write = await call('POST', '/api/items', { name: 'Nope' }); assert.equal(write.status, 403);
  cookie = saved;
});
test('duplicate username is 409', async () => { const r = await call('POST', '/api/users', { username: 'admin', password: 'x123456' }); assert.equal(r.status, 409); });
test('static index and SPA fallback', async () => { const a = await fetch(base + '/'); assert.ok((await a.text()).includes('HearthKeep')); const b = await fetch(base + '/some/route'); assert.equal(b.status, 200); });
test('unknown endpoint 404', async () => { const r = await call('GET', '/api/nope'); assert.equal(r.status, 404); });
