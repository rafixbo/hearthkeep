'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { Store } = require('./store');
const { verifyPassword, hashPassword, newToken, hashToken, canWrite, isAdmin } = require('./auth');
const domain = require('./domain');
const { id, nowISO, str, num, parseCSV, toCSV, addDays } = require('./util');

const PUBLIC = path.join(__dirname, '..', 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.ico': 'image/x-icon' };

function createServer({ dataFile = process.env.DATA_FILE || path.join(__dirname, '..', 'data', 'hearthkeep.json'), store } = {}) {
  const st = store || new Store(dataFile);
  if (!st.db) st.load();
  const db = () => st.db;
  const ttlMs = num(process.env.SESSION_TTL_HOURS, 24 * 7) * 3600000;

  function send(res, status, body, type = 'application/json; charset=utf-8', headers = {}) {
    const payload = type.startsWith('application/json') ? JSON.stringify(body) : body;
    res.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', ...headers });
    res.end(payload);
  }
  const fail = (res, status, message) => send(res, status, { error: message });
  function readBody(req) {
    return new Promise((resolve, reject) => {
      let size = 0; const chunks = [];
      req.on('data', c => { size += c.length; if (size > 5 * 1024 * 1024) reject(Object.assign(new Error('body too large'), { status: 413 })); else chunks.push(c); });
      req.on('end', () => { const raw = Buffer.concat(chunks).toString('utf8'); if (!raw) return resolve({}); try { resolve(JSON.parse(raw)); } catch { resolve({ raw }); } });
      req.on('error', reject);
    });
  }
  function authUser(req) {
    const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
    const cookie = Object.fromEntries(String(req.headers.cookie || '').split(';').map(s => s.trim().split('=').map(decodeURIComponent)).filter(p => p[0]));
    const token = bearer || cookie.hk_session || '';
    if (!token) return null;
    const hashed = hashToken(token);
    const sess = db().sessions.find(s => s.tokenHash === hashed && new Date(s.expiresAt) > new Date());
    if (sess) return db().users.find(u => u.id === sess.userId) || null;
    const api = db().tokens.find(t => t.tokenHash === hashed);
    if (api) { api.lastUsedAt = nowISO(); return db().users.find(u => u.id === api.userId) || null; }
    return null;
  }
  const publicUser = u => u && ({ id: u.id, username: u.username, role: u.role, createdAt: u.createdAt });
  const enrich = item => ({ ...item, expiry: domain.expiryStatus(item), warranty: domain.warrantyStatus(item), lowStock: domain.isLowStock(item), currentValue: domain.depreciatedValue(item), locationPath: domain.locationPath(db().locations, item.locationId) });

  const SINGULAR = { items: 'item', locations: 'location', shopping: 'shopping', maintenance: 'maintenance', loans: 'loan' };
  const collections = {
    items: { list: () => db().items.map(enrich), create: (b, user) => { const it = { id: id('itm'), ...domain.normalizeItem(b), createdAt: nowISO(), updatedAt: nowISO() }; db().items.unshift(it); st.audit(user.username, 'item.create', it.name); return enrich(it); },
      update: (found, b, user) => { Object.assign(found, domain.normalizeItem(b, found), { updatedAt: nowISO() }); st.audit(user.username, 'item.update', found.name); return enrich(found); } },
    locations: { list: () => db().locations.map(l => ({ ...l, path: domain.locationPath(db().locations, l.id), itemCount: db().items.filter(i => i.locationId === l.id).length })),
      create: (b) => { if (!str(b.name)) throw Object.assign(new Error('name is required'), { status: 400 }); const l = { id: id('loc'), name: str(b.name), parentId: str(b.parentId), icon: str(b.icon, '📍').slice(0, 4), createdAt: nowISO() }; db().locations.push(l); return l; },
      update: (found, b) => { found.name = str(b.name, found.name); found.parentId = str(b.parentId ?? found.parentId); found.icon = str(b.icon, found.icon).slice(0, 4); return found; } },
    shopping: { list: () => db().shopping,
      create: (b) => { if (!str(b.name)) throw Object.assign(new Error('name is required'), { status: 400 }); const s = { id: id('shop'), name: str(b.name), quantity: Math.max(0, num(b.quantity, 1)), unit: str(b.unit, 'pcs'), done: Boolean(b.done), note: str(b.note), createdAt: nowISO() }; db().shopping.unshift(s); return s; },
      update: (found, b) => { Object.assign(found, { name: str(b.name, found.name), quantity: Math.max(0, num(b.quantity, found.quantity)), unit: str(b.unit, found.unit), done: b.done ?? found.done, note: str(b.note ?? found.note) }); return found; } },
    maintenance: { list: () => db().maintenance.map(t => ({ ...t, due: domain.maintenanceDue(t) })),
      create: (b) => { if (!str(b.title)) throw Object.assign(new Error('title is required'), { status: 400 }); const t = { id: id('mnt'), title: str(b.title), itemId: str(b.itemId), everyDays: Math.max(1, num(b.everyDays, 90)), lastDone: str(b.lastDone), nextDue: str(b.nextDue) || addDays(new Date(), num(b.everyDays, 90)), completions: 0, notes: str(b.notes), createdAt: nowISO() }; db().maintenance.unshift(t); return t; },
      update: (found, b) => { Object.assign(found, { title: str(b.title, found.title), itemId: str(b.itemId ?? found.itemId), everyDays: Math.max(1, num(b.everyDays, found.everyDays)), nextDue: str(b.nextDue, found.nextDue), notes: str(b.notes ?? found.notes) }); return found; } },
    loans: { list: () => db().loans.map(l => ({ ...l, status: domain.loanStatus(l) })),
      create: (b) => { const item = db().items.find(i => i.id === b.itemId); if (!item) throw Object.assign(new Error('item not found'), { status: 404 }); if (!str(b.borrower)) throw Object.assign(new Error('borrower is required'), { status: 400 }); const l = { id: id('loan'), itemId: item.id, itemName: item.name, borrower: str(b.borrower), lentAt: str(b.lentAt) || nowISO().slice(0, 10), dueDate: str(b.dueDate), returnedAt: '', notes: str(b.notes), createdAt: nowISO() }; db().loans.unshift(l); return l; },
      update: (found, b) => { Object.assign(found, { borrower: str(b.borrower, found.borrower), dueDate: str(b.dueDate, found.dueDate), returnedAt: str(b.returnedAt ?? found.returnedAt), notes: str(b.notes ?? found.notes) }); return found; } },
  };

  async function api(req, res, url) {
    const parts = url.pathname.split('/').filter(Boolean); // api, ...
    const route = parts[1] || '';
    if (route === 'health') return send(res, 200, { ok: true, app: 'hearthkeep', version: '1.0.0', items: db().items.length });
    const body = ['POST', 'PUT', 'PATCH'].includes(req.method) ? await readBody(req) : {};
    if (route === 'auth' && parts[2] === 'login' && req.method === 'POST') {
      const user = db().users.find(u => u.username === str(body.username));
      if (!user || !verifyPassword(body.password || '', user.passwordHash)) return fail(res, 401, 'Invalid username or password');
      const token = newToken('sess');
      db().sessions.push({ id: id('ses'), userId: user.id, tokenHash: hashToken(token), expiresAt: new Date(Date.now() + ttlMs).toISOString(), createdAt: nowISO() });
      st.save();
      return send(res, 200, { user: publicUser(user) }, 'application/json; charset=utf-8', { 'Set-Cookie': `hk_session=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${Math.floor(ttlMs / 1000)}` });
    }
    const user = authUser(req);
    if (!user) return fail(res, 401, 'Authentication required');
    if (route === 'auth' && parts[2] === 'logout') { send(res, 200, { ok: true }, 'application/json; charset=utf-8', { 'Set-Cookie': 'hk_session=; HttpOnly; Path=/; Max-Age=0' }); return; }
    if (route === 'me') return send(res, 200, { user: publicUser(user) });
    const write = req.method !== 'GET';
    if (write && !canWrite(user.role)) return fail(res, 403, 'Viewer accounts are read-only');

    if (route === 'analytics') return send(res, 200, domain.analytics(db()));
    if (route === 'alerts') return send(res, 200, { alerts: domain.buildAlerts(db()) });
    if (route === 'search') return send(res, 200, { items: domain.searchItems(db().items, url.searchParams.get('q') || '').map(enrich) });
    if (route === 'suggestions') return send(res, 200, { shopping: domain.shoppingSuggestions(db()), recipes: domain.recipeSuggestions(db()), duplicates: domain.findDuplicates(db().items) });
    if (route === 'audit') return send(res, 200, { audit: db().audit.slice(0, 100), events: db().events.slice(0, 100) });
    if (route === 'export') {
      const { users, sessions, tokens, ...rest } = db();
      if (url.searchParams.get('format') === 'csv') return send(res, 200, toCSV(db().items, ['name', 'kind', 'category', 'quantity', 'unit', 'minQuantity', 'price', 'currency', 'expiryDate', 'warrantyUntil', 'barcode', 'brand', 'tags', 'notes']), 'text/csv; charset=utf-8', { 'Content-Disposition': 'attachment; filename="hearthkeep-items.csv"' });
      return send(res, 200, { exportedAt: nowISO(), ...rest }, 'application/json; charset=utf-8', { 'Content-Disposition': 'attachment; filename="hearthkeep-backup.json"' });
    }
    if (route === 'import' && req.method === 'POST') {
      let rows = [];
      if (Array.isArray(body.items)) rows = body.items;
      else if (typeof body.csv === 'string') rows = parseCSV(body.csv);
      else if (body.raw) { try { rows = JSON.parse(body.raw).items || []; } catch { rows = parseCSV(body.raw); } }
      let created = 0; const errors = [];
      for (const row of rows) { try { const it = { id: id('itm'), ...domain.normalizeItem(row), createdAt: nowISO(), updatedAt: nowISO() }; db().items.unshift(it); created++; } catch (e) { errors.push(e.message); } }
      st.audit(user.username, 'import', `${created} items`); st.save();
      return send(res, 200, { created, errors });
    }
    if (route === 'users') {
      if (!isAdmin(user.role)) return fail(res, 403, 'Admin only');
      if (req.method === 'GET') return send(res, 200, { users: db().users.map(publicUser) });
      if (req.method === 'POST') {
        if (!str(body.username) || !str(body.password)) return fail(res, 400, 'username and password required');
        if (db().users.some(u => u.username === str(body.username))) return fail(res, 409, 'username already exists');
        const u = { id: id('usr'), username: str(body.username), role: domain.ROLES.includes(body.role) ? body.role : 'member', passwordHash: hashPassword(body.password), createdAt: nowISO() };
        db().users.push(u); st.audit(user.username, 'user.create', u.username); st.save();
        return send(res, 201, { user: publicUser(u) });
      }
    }
    if (route === 'tokens') {
      if (req.method === 'GET') return send(res, 200, { tokens: db().tokens.filter(t => t.userId === user.id).map(({ tokenHash, ...t }) => t) });
      if (req.method === 'POST') { const token = newToken('hk'); const rec = { id: id('tok'), userId: user.id, name: str(body.name, 'API token'), tokenHash: hashToken(token), createdAt: nowISO(), lastUsedAt: '' }; db().tokens.push(rec); st.save(); return send(res, 201, { token, id: rec.id, name: rec.name }); }
      if (req.method === 'DELETE' && parts[2]) { db().tokens = db().tokens.filter(t => !(t.id === parts[2] && t.userId === user.id)); st.save(); return send(res, 200, { ok: true }); }
    }
    if (route === 'shopping' && parts[2] === 'suggest' && req.method === 'POST') {
      const added = domain.shoppingSuggestions(db()).map(s => { const rec = { id: id('shop'), name: s.name, quantity: s.quantity, unit: s.unit, done: false, note: s.reason, createdAt: nowISO() }; db().shopping.unshift(rec); return rec; });
      st.save(); return send(res, 201, { added });
    }
    if (collections[route]) {
      const col = collections[route]; const coll = db()[route];
      if (req.method === 'GET' && !parts[2]) {
        let list = col.list();
        if (route === 'items') {
          const q = url.searchParams.get('q'); const kind = url.searchParams.get('kind'); const cat = url.searchParams.get('category'); const locId = url.searchParams.get('locationId');
          if (q) { const ids = new Set(domain.searchItems(db().items, q).map(i => i.id)); list = list.filter(i => ids.has(i.id)); }
          if (kind) list = list.filter(i => i.kind === kind);
          if (cat) list = list.filter(i => i.category === cat);
          if (locId) list = list.filter(i => i.locationId === locId);
        }
        return send(res, 200, { [route]: list });
      }
      if (req.method === 'POST' && !parts[2]) { const created = col.create(body, user); st.save(); return send(res, 201, { [SINGULAR[route]]: created }); }
      const found = coll.find(x => x.id === parts[2]);
      if (!found) return fail(res, 404, 'Not found');
      if (req.method === 'GET' && route === 'items' && parts[3] === 'label.svg') return send(res, 200, domain.labelSVG(found, domain.locationPath(db().locations, found.locationId)), 'image/svg+xml');
      if (req.method === 'POST' && route === 'items' && (parts[3] === 'consume' || parts[3] === 'waste' || parts[3] === 'restock')) {
        const amount = Math.max(0, num(body.amount, 1));
        if (parts[3] === 'restock') found.quantity += amount; else found.quantity = Math.max(0, found.quantity - amount);
        found.updatedAt = nowISO();
        db().events.unshift({ id: id('evt'), type: parts[3], itemId: found.id, itemName: found.name, amount, at: nowISO(), actor: user.username });
        st.audit(user.username, `item.${parts[3]}`, `${found.name} x${amount}`); st.save();
        return send(res, 200, { item: enrich(found) });
      }
      if (req.method === 'POST' && route === 'maintenance' && parts[3] === 'complete') { Object.assign(found, domain.completeMaintenance(found)); st.audit(user.username, 'maintenance.complete', found.title); st.save(); return send(res, 200, { maintenance: found }); }
      if (req.method === 'POST' && route === 'loans' && parts[3] === 'return') { found.returnedAt = nowISO().slice(0, 10); st.save(); return send(res, 200, { loan: found }); }
      if (req.method === 'POST' && route === 'shopping' && parts[3] === 'receive') {
        found.done = true;
        const existing = db().items.find(i => i.name.toLowerCase() === found.name.toLowerCase());
        if (existing) existing.quantity += num(found.quantity, 1);
        else db().items.unshift({ id: id('itm'), ...domain.normalizeItem({ name: found.name, kind: 'consumable', quantity: found.quantity, unit: found.unit }), createdAt: nowISO(), updatedAt: nowISO() });
        st.save(); return send(res, 200, { shopping: found });
      }
      if (['PUT', 'PATCH'].includes(req.method)) { const updated = col.update(found, body, user); st.save(); return send(res, 200, { [SINGULAR[route]]: updated }); }
      if (req.method === 'DELETE') { db()[route] = coll.filter(x => x.id !== found.id); st.audit(user.username, `${route}.delete`, found.name || found.title || found.id); st.save(); return send(res, 200, { ok: true }); }
    }
    return fail(res, 404, 'Unknown endpoint');
  }

  const server = http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname.startsWith('/api/')) return await api(req, res, url);
      let file = url.pathname === '/' ? '/index.html' : url.pathname;
      const full = path.normalize(path.join(PUBLIC, file));
      if (!full.startsWith(PUBLIC) || !fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        // SPA fallback
        return send(res, 200, fs.readFileSync(path.join(PUBLIC, 'index.html'), 'utf8'), MIME['.html']);
      }
      return send(res, 200, fs.readFileSync(full), MIME[path.extname(full)] || 'application/octet-stream');
    } catch (e) { return fail(res, e.status || 500, e.message || 'Server error'); }
  });
  server.store = st;
  return server;
}
if (require.main === module) {
  const port = num(process.env.PORT, 4173); const host = process.env.HOST || '0.0.0.0';
  createServer().listen(port, host, () => console.log(`HearthKeep listening on http://${host}:${port}`));
}
module.exports = { createServer };
