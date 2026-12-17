'use strict';
/* HearthKeep PWA. Talks to the REST API when self-hosted; falls back to a
   fully interactive in-browser demo (localStorage) on static hosting. */
const $ = (s, el = document) => el.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = n => '$' + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: 2 });
let toastTimer;
function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 3200); }

/* ---------- demo backend ---------- */
const DEMO_KEY = 'hearthkeep_demo_v1';
function demoSeed() {
  const d = n => { const x = new Date(); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };
  const L = (id, name, parentId, icon) => ({ id, name, parentId, icon });
  const I = o => ({ quantity: 1, unit: 'pcs', minQuantity: 0, price: 0, currency: 'USD', category: 'General', tags: [], notes: '', icon: '📦', expiryDate: '', warrantyUntil: '', barcode: '', brand: '', serial: '', insured: false, lifespanYears: 0, purchaseDate: '', ...o });
  return {
    locations: [L('home', 'Home', '', '🏠'), L('kitchen', 'Kitchen', 'home', '🍳'), L('pantry', 'Pantry shelf', 'kitchen', '🥫'), L('fridge', 'Fridge', 'kitchen', '🧊'), L('living', 'Living room', 'home', '🛋️'), L('garage', 'Garage', 'home', '🚗'), L('office', 'Office', 'home', '💻')],
    items: [
      I({ id: 'i1', name: 'Basmati Rice', kind: 'consumable', category: 'Grains', locationId: 'pantry', quantity: 4, unit: 'kg', minQuantity: 2, price: 3.2, expiryDate: d(120), icon: '🍚', tags: ['staple'] }),
      I({ id: 'i2', name: 'Free-range Eggs', kind: 'consumable', category: 'Dairy & Eggs', locationId: 'fridge', quantity: 6, minQuantity: 6, price: 0.4, expiryDate: d(2), icon: '🥚' }),
      I({ id: 'i3', name: 'Whole Milk', kind: 'consumable', category: 'Dairy & Eggs', locationId: 'fridge', quantity: 1, unit: 'L', minQuantity: 2, price: 1.6, expiryDate: d(4), icon: '🥛' }),
      I({ id: 'i4', name: 'Red Lentils', kind: 'consumable', category: 'Grains', locationId: 'pantry', quantity: 2, unit: 'kg', minQuantity: 1, price: 2.4, expiryDate: d(200), icon: '🫘' }),
      I({ id: 'i5', name: 'Onions', kind: 'consumable', category: 'Produce', locationId: 'pantry', quantity: 8, minQuantity: 4, price: 0.3, expiryDate: d(18), icon: '🧅' }),
      I({ id: 'i6', name: 'Olive Oil', kind: 'consumable', category: 'Pantry', locationId: 'pantry', quantity: 1, unit: 'bottle', minQuantity: 1, price: 9, expiryDate: d(300), icon: '🫒' }),
      I({ id: 'i7', name: 'Cordless Drill', kind: 'tool', category: 'Tools', locationId: 'garage', price: 129, warrantyUntil: d(25), barcode: 'HK-DRILL-01', serial: 'DR-88412', icon: '🔩', insured: true, lifespanYears: 8, purchaseDate: d(-400) }),
      I({ id: 'i8', name: 'Laptop 14 inch', kind: 'appliance', category: 'Electronics', locationId: 'office', price: 1099, warrantyUntil: d(230), icon: '💻', insured: true, lifespanYears: 5, purchaseDate: d(-500) }),
      I({ id: 'i9', name: 'Sofa', kind: 'possession', category: 'Furniture', locationId: 'living', price: 749, icon: '🛋️', insured: true, lifespanYears: 10, purchaseDate: d(-900) }),
      I({ id: 'i10', name: 'Passport', kind: 'document', category: 'Documents', locationId: 'office', expiryDate: d(1500), icon: '🛂', tags: ['important'] }),
    ],
    shopping: [{ id: 's1', name: 'Whole Milk', quantity: 2, unit: 'L', done: false, note: 'Low stock' }, { id: 's2', name: 'Dish soap', quantity: 1, unit: 'bottle', done: false, note: '' }],
    maintenance: [
      { id: 'm1', title: 'Replace water filter', itemId: '', everyDays: 90, lastDone: d(-95), nextDue: d(-5), completions: 3, notes: 'Kitchen tap' },
      { id: 'm2', title: 'Clean fridge coils', itemId: '', everyDays: 180, lastDone: d(-170), nextDue: d(10), completions: 2, notes: '' },
    ],
    loans: [{ id: 'l1', itemId: 'i7', itemName: 'Cordless Drill', borrower: 'Neighbour Sam', lentAt: d(-12), dueDate: d(-2), returnedAt: '', notes: 'For shelf project' }],
    audit: [], events: [],
  };
}
let demo = null;
function demoDB() { if (!demo) { try { demo = JSON.parse(localStorage.getItem(DEMO_KEY)) || demoSeed(); } catch { demo = demoSeed(); } } return demo; }
function demoSave() { localStorage.setItem(DEMO_KEY, JSON.stringify(demo)); }

/* ---------- shared mini-domain (demo + display helpers) ---------- */
const daysUntil = v => { if (!v) return null; const a = new Date(); a.setHours(0, 0, 0, 0); const b = new Date(v); b.setHours(0, 0, 0, 0); return Math.round((b - a) / 86400000); };
function expiryChip(i) { const d = daysUntil(i.expiryDate); if (d === null) return ''; if (d < 0) return `<span class="chip bad">expired ${-d}d ago</span>`; if (d <= 3) return `<span class="chip bad">expires in ${d}d</span>`; if (d <= 14) return `<span class="chip warn">expires in ${d}d</span>`; return `<span class="chip ok">expires in ${d}d</span>`; }
function warrantyChip(i) { const d = daysUntil(i.warrantyUntil); if (d === null) return ''; if (d < 0) return `<span class="chip">warranty ended</span>`; if (d <= 30) return `<span class="chip warn">warranty ends in ${d}d</span>`; return `<span class="chip ok">warranty ${d}d left</span>`; }
function computeAlerts(db) {
  const out = [];
  for (const i of db.items) { const d = daysUntil(i.expiryDate); if (d !== null && d < 0) out.push({ severity: 'high', title: `${i.name} expired ${-d}d ago` }); else if (d !== null && d <= 14) out.push({ severity: d <= 3 ? 'high' : 'medium', title: `${i.name} expires in ${d}d` });
    const w = daysUntil(i.warrantyUntil); if (w !== null && w >= 0 && w <= 30) out.push({ severity: 'medium', title: `${i.name} warranty ends in ${w}d` });
    if (i.kind === 'consumable' && i.quantity <= 0) out.push({ severity: 'high', title: `${i.name} is out of stock` }); else if (i.minQuantity > 0 && i.quantity <= i.minQuantity) out.push({ severity: 'medium', title: `${i.name} is low (${i.quantity} ${i.unit} left)` }); }
  for (const t of db.maintenance) { const d = daysUntil(t.nextDue); if (d !== null && d < 0) out.push({ severity: 'high', title: `${t.title} overdue by ${-d}d` }); else if (d !== null && d <= 7) out.push({ severity: 'medium', title: `${t.title} due in ${d}d` }); }
  for (const l of db.loans) { const d = daysUntil(l.dueDate); if (!l.returnedAt && d !== null && d < 0) out.push({ severity: 'high', title: `${l.itemName} loan to ${l.borrower} overdue by ${-d}d` }); }
  return out;
}
function computeAnalytics(db) {
  const byCategory = {}, byKind = {}, byLocation = {}; let totalValue = 0, insuredValue = 0;
  for (const i of db.items) { const v = (i.price || 0) * Math.max(1, i.quantity || 1); totalValue += v; if (i.insured) insuredValue += v; byCategory[i.category] = (byCategory[i.category] || 0) + 1; byKind[i.kind] = (byKind[i.kind] || 0) + 1; const loc = db.locations.find(l => l.id === i.locationId); const k = loc ? loc.name : 'Unplaced'; byLocation[k] = (byLocation[k] || 0) + 1; }
  return { itemCount: db.items.length, locationCount: db.locations.length, totalValue, currentValue: totalValue, insuredValue, expiringSoon: db.items.filter(i => { const d = daysUntil(i.expiryDate); return d !== null && d >= 0 && d <= 14; }).length, expired: db.items.filter(i => { const d = daysUntil(i.expiryDate); return d !== null && d < 0; }).length, lowStock: db.items.filter(i => i.minQuantity > 0 && i.quantity <= i.minQuantity).length, warrantiesActive: db.items.filter(i => { const d = daysUntil(i.warrantyUntil); return d !== null && d > 30; }).length, loansOpen: db.loans.filter(l => !l.returnedAt).length, maintenanceOverdue: db.maintenance.filter(t => daysUntil(t.nextDue) < 0).length, shoppingOpen: db.shopping.filter(s => !s.done).length, wasteEvents: 0, consumeEvents: 0, byCategory, byKind, byLocation };
}

/* ---------- API layer ---------- */
let mode = 'api'; let me = null;
async function api(path, opts = {}) {
  if (mode === 'demo') return demoApi(path, opts);
  const res = await fetch(path.replace(/^\//, ''), { headers: { 'Content-Type': 'application/json' }, ...opts, body: opts.body ? JSON.stringify(opts.body) : undefined });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}
function demoApi(path, opts = {}) {
  const db = demoDB(); const method = opts.method || 'GET'; const body = opts.body || {};
  const parts = path.split('?')[0].split('/').filter(Boolean); const route = parts[1];
  const uid = p => p + Math.random().toString(36).slice(2, 9);
  if (route === 'me') return { user: { username: 'demo', role: 'admin' } };
  if (route === 'analytics') return computeAnalytics(db);
  if (route === 'alerts') return { alerts: computeAlerts(db) };
  if (route === 'suggestions') {
    const open = new Set(db.shopping.filter(s => !s.done).map(s => s.name.toLowerCase()));
    const shopping = db.items.filter(i => ((i.minQuantity > 0 && i.quantity <= i.minQuantity) || (i.kind === 'consumable' && i.quantity <= 0)) && !open.has(i.name.toLowerCase())).map(i => ({ name: i.name, quantity: Math.max(1, (i.minQuantity || 1) * 2 - i.quantity), unit: i.unit, reason: i.quantity <= 0 ? 'out of stock' : 'below minimum' }));
    const stock = db.items.filter(i => i.quantity > 0).map(i => i.name.toLowerCase());
    const recipes = [{ name: 'Pantry Fried Rice', needs: ['rice', 'egg', 'onion', 'oil'], minutes: 20 }, { name: 'Lentil Soup', needs: ['lentil', 'onion', 'garlic', 'oil'], minutes: 35 }, { name: 'Oat Breakfast Bowl', needs: ['oats', 'milk', 'banana', 'honey'], minutes: 10 }]
      .map(r => { const have = r.needs.filter(n => stock.some(s => s.includes(n))); return { ...r, have, missing: r.needs.filter(n => !have.includes(n)), score: have.length / r.needs.length }; }).filter(r => r.have.length);
    return { shopping, recipes, duplicates: [] };
  }
  if (route === 'audit') return { audit: db.audit || [], events: db.events || [] };
  if (route === 'export') return db;
  if (route === 'shopping' && parts[2] === 'suggest' && method === 'POST') { const s = demoApi('/api/suggestions').shopping; const added = s.map(x => { const r = { id: uid('s'), done: false, note: x.reason, ...x }; db.shopping.unshift(r); return r; }); demoSave(); return { added }; }
  const coll = db[route];
  if (Array.isArray(coll)) {
    if (method === 'GET' && !parts[2]) return { [route]: coll };
    if (method === 'POST' && !parts[2]) { const rec = { id: uid(route[0]), ...body }; if (route === 'loans') { const it = db.items.find(i => i.id === body.itemId); rec.itemName = it ? it.name : ''; rec.returnedAt = ''; } if (route === 'maintenance') { rec.completions = 0; if (!rec.nextDue) { const x = new Date(); x.setDate(x.getDate() + Number(rec.everyDays || 90)); rec.nextDue = x.toISOString().slice(0, 10); } } coll.unshift(rec); demoSave(); return { [route.slice(0, -1)]: rec }; }
    const found = coll.find(x => x.id === parts[2]);
    if (!found) throw new Error('Not found');
    if (method === 'POST' && ['consume', 'waste', 'restock'].includes(parts[3])) { const a = Number(body.amount || 1); found.quantity = parts[3] === 'restock' ? found.quantity + a : Math.max(0, found.quantity - a); demoSave(); return { item: found }; }
    if (method === 'POST' && parts[3] === 'complete') { found.completions = (found.completions || 0) + 1; found.lastDone = new Date().toISOString().slice(0, 10); const x = new Date(); x.setDate(x.getDate() + Number(found.everyDays || 90)); found.nextDue = x.toISOString().slice(0, 10); demoSave(); return { maintenance: found }; }
    if (method === 'POST' && parts[3] === 'return') { found.returnedAt = new Date().toISOString().slice(0, 10); demoSave(); return { loan: found }; }
    if (method === 'POST' && parts[3] === 'receive') { found.done = true; const ex = db.items.find(i => i.name.toLowerCase() === found.name.toLowerCase()); if (ex) ex.quantity += Number(found.quantity || 1); else db.items.unshift({ id: uid('i'), name: found.name, kind: 'consumable', category: 'General', locationId: '', quantity: found.quantity, unit: found.unit, minQuantity: 0, price: 0, tags: [], icon: '📦', expiryDate: '', warrantyUntil: '' }); demoSave(); return { shopping: found }; }
    if (method === 'PUT' || method === 'PATCH') { Object.assign(found, body); demoSave(); return { [route.slice(0, -1)]: found }; }
    if (method === 'DELETE') { db[route] = coll.filter(x => x.id !== found.id); demoSave(); return { ok: true }; }
  }
  throw new Error('Not available in demo');
}

/* ---------- state + rendering ---------- */
let view = 'dashboard'; let state = { items: [], locations: [], shopping: [], maintenance: [], loans: [], analytics: null, alerts: [], suggestions: null };
const VIEWS = [['dashboard', '🏠', 'Dashboard'], ['items', '📦', 'Items'], ['pantry', '🥫', 'Pantry'], ['locations', '📍', 'Locations'], ['shopping', '🛒', 'Shopping'], ['maintenance', '🔧', 'Maintenance'], ['loans', '🤝', 'Loans'], ['analytics', '📊', 'Analytics'], ['settings', '⚙️', 'Settings']];
async function load() {
  const [items, locations, shopping, maintenance, loans, analytics, alerts, suggestions] = await Promise.all([
    api('/api/items'), api('/api/locations'), api('/api/shopping'), api('/api/maintenance'), api('/api/loans'), api('/api/analytics'), api('/api/alerts'), api('/api/suggestions'),
  ]);
  state = { items: items.items, locations: locations.locations, shopping: shopping.shopping, maintenance: maintenance.maintenance, loans: loans.loans, analytics, alerts: alerts.alerts, suggestions };
  render();
}
const locName = id => { const l = state.locations.find(x => x.id === id); return l ? (l.path || l.name) : 'Unplaced'; };
function shell(title, sub, body, actions = '') {
  $('#app').innerHTML = `<div class="layout">
    <aside class="side"><div class="brand"><img src="icon.svg" alt=""><div><b>HearthKeep</b><small>your home, remembered</small></div></div>
    <nav class="nav">${VIEWS.map(([v, icon, label]) => `<button data-view="${v}" class="${view === v ? 'active' : ''}">${icon} ${label}</button>`).join('')}</nav>
    <div class="spacer"></div><div class="who">${mode === 'demo' ? 'Demo mode — data stays in this browser.' : `Signed in as <b>${esc(me?.username || '')}</b> (${esc(me?.role || '')})`}</div>
    <button class="btn ghost small" id="themeBtn">${document.documentElement.dataset.theme === 'dark' ? '☀️ Light' : '🌙 Dark'}</button>
    ${mode === 'api' ? '<button class="btn ghost small" id="logoutBtn">Sign out</button>' : ''}</aside>
    <main class="main"><div class="top"><div><h1>${title}</h1><p>${sub}</p></div><div>${actions}</div></div>${body}</main></div>`;
  document.querySelectorAll('[data-view]').forEach(b => b.onclick = () => { view = b.dataset.view; render(); });
  $('#themeBtn').onclick = () => { const next = document.documentElement.dataset.theme === 'dark' ? '' : 'dark'; document.documentElement.dataset.theme = next; localStorage.setItem('hk_theme', next); render(); };
  const lo = $('#logoutBtn'); if (lo) lo.onclick = async () => { await api('/api/auth/logout', { method: 'POST' }).catch(() => {}); location.reload(); };
}
function itemCard(i) {
  return `<article class="card item"><div class="ico">${esc(i.icon || '📦')}</div><div style="flex:1">
    <h3>${esc(i.name)}</h3><div class="meta">${esc(i.quantity)} ${esc(i.unit)} · ${esc(locName(i.locationId))}<br>${esc(i.category)}${i.brand ? ' · ' + esc(i.brand) : ''}${i.price ? ' · ' + money(i.price) : ''}</div>
    <div>${expiryChip(i)}${warrantyChip(i)}${i.minQuantity > 0 && i.quantity <= i.minQuantity ? '<span class="chip warn">low stock</span>' : ''}${(i.tags || []).map(t => `<span class="chip">#${esc(t)}</span>`).join('')}</div>
    <div style="margin-top:10px;display:flex;gap:6px;flex-wrap:wrap">
      ${i.kind === 'consumable' ? `<button class="btn ghost small" data-act="consume" data-id="${i.id}">Use 1</button><button class="btn ghost small" data-act="restock" data-id="${i.id}">Restock</button>` : ''}
      <button class="btn ghost small" data-act="edit" data-id="${i.id}">Edit</button>
      <button class="btn ghost small" data-act="label" data-id="${i.id}">Label</button>
      <button class="btn ghost small" data-act="delete" data-id="${i.id}">Delete</button>
    </div></div></article>`;
}
function bindItemActions() {
  document.querySelectorAll('[data-act]').forEach(b => b.onclick = async () => {
    const item = state.items.find(i => i.id === b.dataset.id);
    try {
      if (b.dataset.act === 'edit') return itemForm(item);
      if (b.dataset.act === 'label') { if (mode === 'demo') return toast(`Label code: ${item.barcode || item.id} (printable labels need the self-hosted server)`); window.open(`api/items/${item.id}/label.svg`, '_blank'); return; }
      if (b.dataset.act === 'delete' && !confirm(`Delete ${item.name}?`)) return;
      await api(`/api/items/${item.id}${b.dataset.act === 'delete' ? '' : '/' + b.dataset.act}`, { method: b.dataset.act === 'delete' ? 'DELETE' : 'POST', body: { amount: 1 } });
      toast('Done'); load();
    } catch (e) { toast(e.message); }
  });
}
function render() {
  const a = state.analytics || {};
  if (view === 'dashboard') {
    shell('Dashboard', 'What needs attention at home today', `
      <section class="cards">
        ${[['📦 Items tracked', a.itemCount], ['💰 Household value', money(a.totalValue)], ['⏳ Expiring soon', a.expiringSoon], ['🛒 Shopping open', a.shoppingOpen], ['🔧 Maintenance overdue', a.maintenanceOverdue], ['🤝 Loans out', a.loansOpen]].map(([l, v]) => `<div class="card"><div class="big">${v ?? 0}</div><div class="lbl">${l}</div></div>`).join('')}
      </section>
      <h2>Alerts</h2>${state.alerts.length ? `<div class="grid">${state.alerts.map(x => `<div class="card alert"><span class="dot ${x.severity}"></span><div>${esc(x.title)}</div></div>`).join('')}</div>` : '<div class="card empty">All quiet. Nothing expiring, overdue or low.</div>'}
      <h2>Cook from the pantry</h2><div class="grid">${(state.suggestions?.recipes || []).map(r => `<div class="card"><h3 style="margin-top:0">🍳 ${esc(r.name)}</h3><div class="meta">${r.minutes} min · have ${r.have.map(esc).join(', ')}${r.missing.length ? `<br>Missing: ${r.missing.map(esc).join(', ')}` : '<br>Everything is in stock'}</div><div class="bar" style="margin-top:10px"><i style="width:${Math.round(r.score * 100)}%"></i></div></div>`).join('') || '<div class="card empty">Add pantry staples to see recipe ideas.</div>'}</div>`,
      '<button class="btn" id="addItem">+ Add item</button>');
    $('#addItem').onclick = () => itemForm();
  } else if (view === 'items' || view === 'pantry') {
    const isPantry = view === 'pantry';
    shell(isPantry ? 'Pantry' : 'Items', isPantry ? 'Consumables, expiry dates and low-stock levels' : 'Everything you own, and where it lives', `
      <div class="toolbar"><input type="search" id="q" placeholder="Search name, brand, barcode, tag…" aria-label="Search items">
      <select id="kind"><option value="">All kinds</option>${['possession', 'consumable', 'appliance', 'tool', 'document', 'other'].map(k => `<option>${k}</option>`).join('')}</select>
      <select id="sort"><option value="name">Sort: name</option><option value="expiry">Sort: expiry</option><option value="value">Sort: value</option><option value="quantity">Sort: quantity</option></select></div>
      <div class="grid" id="itemGrid"></div>`, '<button class="btn" id="addItem">+ Add item</button>');
    $('#addItem').onclick = () => itemForm(isPantry ? { kind: 'consumable' } : {});
    const draw = () => {
      const q = $('#q').value.toLowerCase(); const kind = $('#kind').value; const sort = $('#sort').value;
      let list = state.items.filter(i => (!isPantry || i.kind === 'consumable') && (!kind || i.kind === kind) && (!q || [i.name, i.brand, i.category, i.barcode, i.serial, ...(i.tags || [])].join(' ').toLowerCase().includes(q)));
      list.sort((x, y) => sort === 'expiry' ? String(x.expiryDate || '9999').localeCompare(String(y.expiryDate || '9999')) : sort === 'value' ? (y.price || 0) - (x.price || 0) : sort === 'quantity' ? y.quantity - x.quantity : x.name.localeCompare(y.name));
      $('#itemGrid').innerHTML = list.length ? list.map(itemCard).join('') : '<div class="card empty">No items match. Add your first one.</div>';
      bindItemActions();
    };
    ['q', 'kind', 'sort'].forEach(id => $('#' + id).addEventListener('input', draw)); draw();
  } else if (view === 'locations') {
    shell('Locations', 'Rooms, shelves and boxes — nested as deep as you like', `
      <div class="grid">${state.locations.map(l => `<div class="card"><h3 style="margin-top:0">${esc(l.icon || '📍')} ${esc(l.name)}</h3><div class="meta">${esc(l.path || l.name)}<br>${state.items.filter(i => i.locationId === l.id).length} items here</div><div style="margin-top:10px"><button class="btn ghost small" data-del-loc="${l.id}">Delete</button></div></div>`).join('')}</div>`,
      '<button class="btn" id="addLoc">+ Add location</button>');
    $('#addLoc').onclick = () => genericForm('Add location', [['name', 'Name', 'text', ''], ['parentId', 'Parent', 'location', ''], ['icon', 'Icon (emoji)', 'text', '📍']], async v => { await api('/api/locations', { method: 'POST', body: v }); load(); });
    document.querySelectorAll('[data-del-loc]').forEach(b => b.onclick = async () => { if (confirm('Delete this location? Items become unplaced.')) { await api(`/api/locations/${b.dataset.delLoc}`, { method: 'DELETE' }); load(); } });
  } else if (view === 'shopping') {
    shell('Shopping list', 'Built by hand, or auto-filled from low stock', `
      <div class="toolbar"><button class="btn ghost" id="suggestBtn">✨ Add low-stock suggestions (${state.suggestions?.shopping?.length || 0})</button></div>
      <div class="grid">${state.shopping.map(s => `<div class="card"><h3 style="margin-top:0;${s.done ? 'text-decoration:line-through;color:var(--muted)' : ''}">${esc(s.name)}</h3><div class="meta">${esc(s.quantity)} ${esc(s.unit)}${s.note ? ' · ' + esc(s.note) : ''}</div>
      <div style="margin-top:10px;display:flex;gap:6px">${s.done ? '' : `<button class="btn small" data-receive="${s.id}">Bought → pantry</button>`}<button class="btn ghost small" data-del-shop="${s.id}">Remove</button></div></div>`).join('') || '<div class="card empty">List is empty.</div>'}</div>`,
      '<button class="btn" id="addShop">+ Add to list</button>');
    $('#addShop').onclick = () => genericForm('Add to shopping list', [['name', 'Name', 'text', ''], ['quantity', 'Quantity', 'number', 1], ['unit', 'Unit', 'text', 'pcs'], ['note', 'Note', 'text', '']], async v => { await api('/api/shopping', { method: 'POST', body: v }); load(); });
    $('#suggestBtn').onclick = async () => { const r = await api('/api/shopping/suggest', { method: 'POST', body: {} }); toast(`Added ${r.added.length} suggestions`); load(); };
    document.querySelectorAll('[data-receive]').forEach(b => b.onclick = async () => { await api(`/api/shopping/${b.dataset.receive}/receive`, { method: 'POST', body: {} }); toast('Moved into inventory'); load(); });
    document.querySelectorAll('[data-del-shop]').forEach(b => b.onclick = async () => { await api(`/api/shopping/${b.dataset.delShop}`, { method: 'DELETE' }); load(); });
  } else if (view === 'maintenance') {
    shell('Maintenance', 'Recurring home care, never forgotten', `<div class="grid">${state.maintenance.map(t => { const d = daysUntil(t.nextDue); return `<div class="card"><h3 style="margin-top:0">🔧 ${esc(t.title)}</h3><div class="meta">Every ${esc(t.everyDays)} days · done ${esc(t.completions || 0)}×<br>${d < 0 ? `<span class="chip bad">overdue by ${-d}d</span>` : d <= 7 ? `<span class="chip warn">due in ${d}d</span>` : `<span class="chip ok">due in ${d}d</span>`} ${esc(t.notes || '')}</div><div style="margin-top:10px;display:flex;gap:6px"><button class="btn small" data-complete="${t.id}">Mark done</button><button class="btn ghost small" data-del-mnt="${t.id}">Delete</button></div></div>`; }).join('') || '<div class="card empty">No maintenance tasks yet.</div>'}</div>`,
      '<button class="btn" id="addMnt">+ Add task</button>');
    $('#addMnt').onclick = () => genericForm('Add maintenance task', [['title', 'Title', 'text', ''], ['everyDays', 'Repeat every (days)', 'number', 90], ['nextDue', 'Next due', 'date', ''], ['notes', 'Notes', 'text', '']], async v => { await api('/api/maintenance', { method: 'POST', body: v }); load(); });
    document.querySelectorAll('[data-complete]').forEach(b => b.onclick = async () => { await api(`/api/maintenance/${b.dataset.complete}/complete`, { method: 'POST', body: {} }); toast('Done — next date scheduled'); load(); });
    document.querySelectorAll('[data-del-mnt]').forEach(b => b.onclick = async () => { await api(`/api/maintenance/${b.dataset.delMnt}`, { method: 'DELETE' }); load(); });
  } else if (view === 'loans') {
    shell('Loans', 'Who borrowed what, and when it should come back', `<div class="grid">${state.loans.map(l => { const d = daysUntil(l.dueDate); return `<div class="card"><h3 style="margin-top:0">🤝 ${esc(l.itemName)}</h3><div class="meta">With <b>${esc(l.borrower)}</b> since ${esc(l.lentAt)}${l.returnedAt ? `<br><span class="chip ok">returned ${esc(l.returnedAt)}</span>` : d !== null && d < 0 ? `<br><span class="chip bad">overdue by ${-d}d</span>` : `<br>Due ${esc(l.dueDate || '—')}`}${l.notes ? '<br>' + esc(l.notes) : ''}</div>${l.returnedAt ? '' : `<div style="margin-top:10px"><button class="btn small" data-return="${l.id}">Mark returned</button></div>`}</div>`; }).join('') || '<div class="card empty">Nothing lent out.</div>'}</div>`,
      '<button class="btn" id="addLoan">+ Lend item</button>');
    $('#addLoan').onclick = () => genericForm('Lend an item', [['itemId', 'Item', 'item', ''], ['borrower', 'Borrower', 'text', ''], ['dueDate', 'Due back', 'date', ''], ['notes', 'Notes', 'text', '']], async v => { await api('/api/loans', { method: 'POST', body: v }); load(); });
    document.querySelectorAll('[data-return]').forEach(b => b.onclick = async () => { await api(`/api/loans/${b.dataset.return}/return`, { method: 'POST', body: {} }); load(); });
  } else if (view === 'analytics') {
    const bars = obj => { const max = Math.max(1, ...Object.values(obj || {})); return Object.entries(obj || {}).sort((x, y) => y[1] - x[1]).map(([k, v]) => `<div style="margin:8px 0"><div style="display:flex;justify-content:space-between;font-size:14px"><span>${esc(k)}</span><b>${v}</b></div><div class="bar"><i style="width:${Math.round(v / max * 100)}%"></i></div></div>`).join('') || '<p class="meta">No data yet.</p>'; };
    shell('Analytics', 'The shape and value of your household', `
      <section class="cards">${[['Total value', money(a.totalValue)], ['Current (depreciated)', money(a.currentValue)], ['Insured value', money(a.insuredValue)], ['Active warranties', a.warrantiesActive], ['Expired items', a.expired], ['Low stock', a.lowStock]].map(([l, v]) => `<div class="card"><div class="big">${v ?? 0}</div><div class="lbl">${l}</div></div>`).join('')}</section>
      <div class="grid"><div class="card"><h3 style="margin-top:0">By category</h3>${bars(a.byCategory)}</div><div class="card"><h3 style="margin-top:0">By location</h3>${bars(a.byLocation)}</div><div class="card"><h3 style="margin-top:0">By kind</h3>${bars(a.byKind)}</div></div>`);
  } else if (view === 'settings') {
    shell('Settings', 'Backup, import, users and API access', `<div class="grid">
      <div class="card"><h3 style="margin-top:0">Backup & export</h3><p class="meta">Download everything as JSON, or items as CSV. Your data, your file.</p>
      <button class="btn small" id="expJson">Export JSON</button> <button class="btn ghost small" id="expCsv">Export CSV</button></div>
      <div class="card"><h3 style="margin-top:0">Import</h3><p class="meta">Paste CSV with a header row (name,kind,category,quantity,unit,price,expiryDate…).</p>
      <textarea id="importText" rows="5" style="width:100%" placeholder="name,kind,quantity,unit&#10;Coffee,consumable,2,bag"></textarea><br><br><button class="btn small" id="importBtn">Import items</button></div>
      <div class="card"><h3 style="margin-top:0">Household members</h3><p class="meta">${mode === 'demo' ? 'Multi-user accounts (admin / member / viewer) run on the self-hosted server.' : 'Admins can add member and viewer accounts from the API or CLI docs.'}</p>
      ${mode === 'api' && me?.role === 'admin' ? '<button class="btn small" id="addUser">+ Add user</button>' : ''}</div>
      <div class="card"><h3 style="margin-top:0">API tokens</h3><p class="meta">Use a Bearer token for scripts, bots and home automation.</p>
      ${mode === 'api' ? '<button class="btn small" id="addToken">Create token</button><div id="tokenOut" class="meta" style="word-break:break-all;margin-top:8px"></div>' : '<p class="meta">Available when self-hosted.</p>'}</div>
      ${mode === 'demo' ? '<div class="card"><h3 style="margin-top:0">Demo data</h3><p class="meta">Reset the sample household in this browser.</p><button class="btn ghost small" id="resetDemo">Reset demo</button></div>' : ''}
    </div>`);
    const download = (name, text, type) => { const aEl = document.createElement('a'); aEl.href = URL.createObjectURL(new Blob([text], { type })); aEl.download = name; aEl.click(); };
    $('#expJson').onclick = async () => download('hearthkeep-backup.json', JSON.stringify(await api('/api/export'), null, 2), 'application/json');
    $('#expCsv').onclick = async () => { if (mode === 'demo') { const rows = [['name', 'kind', 'category', 'quantity', 'unit', 'price', 'expiryDate'], ...state.items.map(i => [i.name, i.kind, i.category, i.quantity, i.unit, i.price, i.expiryDate])]; return download('hearthkeep-items.csv', rows.map(r => r.join(',')).join('\n'), 'text/csv'); } location.href = 'api/export?format=csv'; };
    $('#importBtn').onclick = async () => { const text = $('#importText').value.trim(); if (!text) return toast('Paste CSV first'); try { if (mode === 'demo') { const [head, ...lines] = text.split('\n'); const cols = head.split(',').map(s => s.trim()); const db = demoDB(); let n = 0; for (const line of lines) { if (!line.trim()) continue; const vals = line.split(','); const row = Object.fromEntries(cols.map((c, idx) => [c, (vals[idx] || '').trim()])); if (row.name) { db.items.unshift({ id: 'i' + Math.random().toString(36).slice(2, 9), kind: 'possession', category: 'General', locationId: '', quantity: Number(row.quantity || 1), unit: row.unit || 'pcs', minQuantity: 0, price: Number(row.price || 0), tags: [], icon: '📦', expiryDate: row.expiryDate || '', warrantyUntil: '', ...row, quantity: Number(row.quantity || 1), price: Number(row.price || 0) }); n++; } } demoSave(); toast(`Imported ${n} items`); load(); } else { const r = await api('/api/import', { method: 'POST', body: { csv: text } }); toast(`Imported ${r.created} items`); load(); } } catch (e) { toast(e.message); } };
    const au = $('#addUser'); if (au) au.onclick = () => genericForm('Add household member', [['username', 'Username', 'text', ''], ['password', 'Password', 'password', ''], ['role', 'Role (admin/member/viewer)', 'text', 'member']], async v => { await api('/api/users', { method: 'POST', body: v }); toast('User created'); });
    const at = $('#addToken'); if (at) at.onclick = async () => { const r = await api('/api/tokens', { method: 'POST', body: { name: 'Web token' } }); $('#tokenOut').textContent = 'Copy now, shown once: ' + r.token; };
    const rd = $('#resetDemo'); if (rd) rd.onclick = () => { localStorage.removeItem(DEMO_KEY); demo = null; load(); toast('Demo reset'); };
  }
}

/* ---------- forms ---------- */
function modal(title, inner) {
  const bg = document.createElement('div'); bg.className = 'modal-bg';
  bg.innerHTML = `<div class="modal" role="dialog" aria-label="${esc(title)}"><h2>${esc(title)}</h2>${inner}</div>`;
  bg.onclick = e => { if (e.target === bg) bg.remove(); };
  document.body.appendChild(bg); return bg;
}
function genericForm(title, fields, onSubmit) {
  const fieldHtml = ([name, label, type, val]) => {
    if (type === 'location') return `<label>${label}<select name="${name}"><option value="">— none —</option>${state.locations.map(l => `<option value="${l.id}">${esc(l.path || l.name)}</option>`).join('')}</select></label>`;
    if (type === 'item') return `<label>${label}<select name="${name}">${state.items.map(i => `<option value="${i.id}">${esc(i.icon)} ${esc(i.name)}</option>`).join('')}</select></label>`;
    return `<label>${label}<input name="${name}" type="${type}" value="${esc(val)}"></label>`;
  };
  const bg = modal(title, `<form class="form">${fields.map(fieldHtml).join('')}<div class="wide" style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn ghost" data-cancel>Cancel</button><button class="btn">Save</button></div></form>`);
  bg.querySelector('[data-cancel]').onclick = () => bg.remove();
  bg.querySelector('form').onsubmit = async e => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); for (const [name, , type] of fields) if (type === 'number') v[name] = Number(v[name]); try { await onSubmit(v); bg.remove(); toast('Saved'); } catch (err) { toast(err.message); } };
}
function itemForm(existing = {}) {
  const i = { name: '', kind: 'possession', category: 'General', locationId: '', quantity: 1, unit: 'pcs', minQuantity: 0, price: 0, expiryDate: '', warrantyUntil: '', purchaseDate: '', barcode: '', brand: '', serial: '', icon: '📦', tags: [], notes: '', insured: false, lifespanYears: 0, ...existing };
  const bg = modal(existing.id ? 'Edit item' : 'Add item', `<form class="form">
    <label class="wide">Name<input name="name" required value="${esc(i.name)}"></label>
    <label>Kind<select name="kind">${['possession', 'consumable', 'appliance', 'tool', 'document', 'other'].map(k => `<option ${i.kind === k ? 'selected' : ''}>${k}</option>`).join('')}</select></label>
    <label>Category<input name="category" value="${esc(i.category)}"></label>
    <label>Location<select name="locationId"><option value="">Unplaced</option>${state.locations.map(l => `<option value="${l.id}" ${i.locationId === l.id ? 'selected' : ''}>${esc(l.path || l.name)}</option>`).join('')}</select></label>
    <label>Icon (emoji)<input name="icon" value="${esc(i.icon)}"></label>
    <label>Quantity<input name="quantity" type="number" step="any" value="${esc(i.quantity)}"></label>
    <label>Unit<input name="unit" value="${esc(i.unit)}"></label>
    <label>Minimum (low-stock alert)<input name="minQuantity" type="number" step="any" value="${esc(i.minQuantity)}"></label>
    <label>Price<input name="price" type="number" step="any" value="${esc(i.price)}"></label>
    <label>Expiry date<input name="expiryDate" type="date" value="${esc(i.expiryDate)}"></label>
    <label>Warranty until<input name="warrantyUntil" type="date" value="${esc(i.warrantyUntil)}"></label>
    <label>Purchase date<input name="purchaseDate" type="date" value="${esc(i.purchaseDate)}"></label>
    <label>Lifespan (years)<input name="lifespanYears" type="number" step="any" value="${esc(i.lifespanYears)}"></label>
    <label>Brand<input name="brand" value="${esc(i.brand)}"></label>
    <label>Barcode / code<input name="barcode" value="${esc(i.barcode)}"></label>
    <label>Serial<input name="serial" value="${esc(i.serial)}"></label>
    <label>Tags (comma separated)<input name="tags" value="${esc((i.tags || []).join(', '))}"></label>
    <label class="wide">Notes<textarea name="notes" rows="2">${esc(i.notes)}</textarea></label>
    <label><span><input type="checkbox" name="insured" ${i.insured ? 'checked' : ''}> Insured</span></label>
    <div class="wide" style="display:flex;gap:8px;justify-content:flex-end"><button type="button" class="btn ghost" data-cancel>Cancel</button><button class="btn">Save item</button></div></form>`);
  bg.querySelector('[data-cancel]').onclick = () => bg.remove();
  bg.querySelector('form').onsubmit = async e => {
    e.preventDefault(); const v = Object.fromEntries(new FormData(e.target));
    v.insured = Boolean(e.target.insured.checked);
    ['quantity', 'minQuantity', 'price', 'lifespanYears'].forEach(k => v[k] = Number(v[k] || 0));
    v.tags = String(v.tags || '').split(',').map(s => s.trim()).filter(Boolean);
    try { if (existing.id) await api(`/api/items/${existing.id}`, { method: 'PUT', body: v }); else await api('/api/items', { method: 'POST', body: v }); bg.remove(); toast('Saved'); load(); } catch (err) { toast(err.message); }
  };
}
function loginScreen() {
  $('#app').innerHTML = `<div class="login"><div class="card"><div class="brand"><img src="icon.svg" alt=""><div><b>HearthKeep</b><small>your home, remembered</small></div></div>
  <form id="loginForm"><label>Username<input name="username" required autocomplete="username" value="admin"></label>
  <label>Password<input name="password" type="password" required autocomplete="current-password"></label>
  <button class="btn">Sign in</button><p class="meta">First run seeds a demo household. Default password is <code>hearthkeep</code> unless ADMIN_PASSWORD was set — change it by creating your own admin and removing the default.</p></form></div></div>`;
  $('#loginForm').onsubmit = async e => { e.preventDefault(); const v = Object.fromEntries(new FormData(e.target)); try { const r = await api('/api/auth/login', { method: 'POST', body: v }); me = r.user; load(); } catch (err) { toast(err.message); } };
}

/* ---------- boot ---------- */
(async function boot() {
  document.documentElement.dataset.theme = localStorage.getItem('hk_theme') || '';
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  try {
    const res = await fetch('api/health');
    if (!res.ok) throw new Error('no api');
    mode = 'api';
    try { me = (await api('/api/me')).user; load(); } catch { loginScreen(); }
  } catch { mode = 'demo'; me = { username: 'demo', role: 'admin' }; load(); }
})();
