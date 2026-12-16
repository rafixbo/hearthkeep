'use strict';
const { num, str, arr, daysUntil, addDays, escapeHtml, clamp } = require('./util');

const KINDS = ['possession', 'consumable', 'appliance', 'tool', 'document', 'other'];
const ROLES = ['admin', 'member', 'viewer'];

function normalizeItem(input = {}, existing = {}) {
  const it = { ...existing };
  it.name = str(input.name ?? existing.name);
  if (!it.name) throw Object.assign(new Error('name is required'), { status: 400 });
  it.kind = KINDS.includes(input.kind) ? input.kind : (existing.kind || 'possession');
  it.category = str(input.category ?? existing.category, 'General') || 'General';
  it.locationId = str(input.locationId ?? existing.locationId);
  it.quantity = Math.max(0, num(input.quantity ?? existing.quantity, 1));
  it.unit = str(input.unit ?? existing.unit, 'pcs') || 'pcs';
  it.minQuantity = Math.max(0, num(input.minQuantity ?? existing.minQuantity, 0));
  it.price = Math.max(0, num(input.price ?? existing.price, 0));
  it.currency = str(input.currency ?? existing.currency, 'USD').toUpperCase().slice(0, 3) || 'USD';
  it.purchaseDate = str(input.purchaseDate ?? existing.purchaseDate);
  it.expiryDate = str(input.expiryDate ?? existing.expiryDate);
  it.warrantyUntil = str(input.warrantyUntil ?? existing.warrantyUntil);
  it.serial = str(input.serial ?? existing.serial);
  it.barcode = str(input.barcode ?? existing.barcode);
  it.brand = str(input.brand ?? existing.brand);
  it.tags = arr(input.tags ?? existing.tags).map(t => t.toLowerCase());
  it.notes = str(input.notes ?? existing.notes);
  it.icon = str(input.icon ?? existing.icon, '📦').slice(0, 4) || '📦';
  it.insured = Boolean(input.insured ?? existing.insured);
  it.lifespanYears = clamp(num(input.lifespanYears ?? existing.lifespanYears, 0), 0, 100);
  return it;
}

function expiryStatus(item, from = new Date()) {
  const d = daysUntil(item.expiryDate, from);
  if (d === null) return { level: 'none', days: null };
  if (d < 0) return { level: 'expired', days: d };
  if (d <= 3) return { level: 'critical', days: d };
  if (d <= 14) return { level: 'soon', days: d };
  return { level: 'ok', days: d };
}
function warrantyStatus(item, from = new Date()) {
  const d = daysUntil(item.warrantyUntil, from);
  if (d === null) return { level: 'none', days: null };
  if (d < 0) return { level: 'expired', days: d };
  if (d <= 30) return { level: 'expiring', days: d };
  return { level: 'active', days: d };
}
const isLowStock = (item) => item.minQuantity > 0 && item.quantity <= item.minQuantity;
const isOutOfStock = (item) => item.quantity <= 0;

function depreciatedValue(item, from = new Date()) {
  const base = num(item.price) * Math.max(1, num(item.quantity, 1));
  if (!item.lifespanYears || !item.purchaseDate) return Math.round(base * 100) / 100;
  const ageYears = Math.max(0, (from - new Date(item.purchaseDate)) / (365.25 * 86400000));
  const frac = clamp(1 - ageYears / item.lifespanYears, 0.05, 1);
  return Math.round(base * frac * 100) / 100;
}

function maintenanceDue(task, from = new Date()) {
  const d = daysUntil(task.nextDue, from);
  if (d === null) return { level: 'none', days: null };
  if (d < 0) return { level: 'overdue', days: d };
  if (d <= 7) return { level: 'due-soon', days: d };
  return { level: 'scheduled', days: d };
}
function completeMaintenance(task, on = new Date()) {
  const every = Math.max(1, num(task.everyDays, 30));
  return { ...task, lastDone: on.toISOString().slice(0, 10), nextDue: addDays(on, every), completions: num(task.completions) + 1 };
}
function loanStatus(loan, from = new Date()) {
  if (loan.returnedAt) return { level: 'returned', days: null };
  const d = daysUntil(loan.dueDate, from);
  if (d === null) return { level: 'open', days: null };
  if (d < 0) return { level: 'overdue', days: d };
  if (d <= 3) return { level: 'due-soon', days: d };
  return { level: 'open', days: d };
}

function buildAlerts(db, from = new Date()) {
  const alerts = [];
  for (const item of db.items) {
    const e = expiryStatus(item, from);
    if (e.level === 'expired') alerts.push({ type: 'expired', severity: 'high', itemId: item.id, title: `${item.name} expired ${Math.abs(e.days)}d ago`, days: e.days });
    else if (e.level === 'critical' || e.level === 'soon') alerts.push({ type: 'expiring', severity: e.level === 'critical' ? 'high' : 'medium', itemId: item.id, title: `${item.name} expires in ${e.days}d`, days: e.days });
    const w = warrantyStatus(item, from);
    if (w.level === 'expiring') alerts.push({ type: 'warranty', severity: 'medium', itemId: item.id, title: `${item.name} warranty ends in ${w.days}d`, days: w.days });
    if (isOutOfStock(item) && item.kind === 'consumable') alerts.push({ type: 'out-of-stock', severity: 'high', itemId: item.id, title: `${item.name} is out of stock`, days: null });
    else if (isLowStock(item)) alerts.push({ type: 'low-stock', severity: 'medium', itemId: item.id, title: `${item.name} is low (${item.quantity} ${item.unit} left)`, days: null });
  }
  for (const t of db.maintenance) { const s = maintenanceDue(t, from); if (s.level === 'overdue' || s.level === 'due-soon') alerts.push({ type: 'maintenance', severity: s.level === 'overdue' ? 'high' : 'medium', itemId: t.itemId || '', title: `${t.title} ${s.level === 'overdue' ? `overdue by ${Math.abs(s.days)}d` : `due in ${s.days}d`}`, days: s.days }); }
  for (const l of db.loans) { const s = loanStatus(l, from); if (s.level === 'overdue') alerts.push({ type: 'loan', severity: 'high', itemId: l.itemId, title: `${l.itemName || 'Item'} loan to ${l.borrower} overdue by ${Math.abs(s.days)}d`, days: s.days }); }
  const rank = { high: 0, medium: 1, low: 2 };
  return alerts.sort((a, b) => rank[a.severity] - rank[b.severity] || (a.days ?? 999) - (b.days ?? 999));
}

function shoppingSuggestions(db) {
  const open = new Set(db.shopping.filter(s => !s.done).map(s => s.name.toLowerCase()));
  return db.items.filter(i => (isLowStock(i) || (isOutOfStock(i) && i.kind === 'consumable')) && !open.has(i.name.toLowerCase()))
    .map(i => ({ name: i.name, quantity: Math.max(1, (i.minQuantity || 1) * 2 - i.quantity), unit: i.unit, reason: isOutOfStock(i) ? 'out of stock' : 'below minimum', itemId: i.id }));
}

const RECIPES = [
  { name: 'Pantry Fried Rice', needs: ['rice', 'egg', 'onion', 'oil'], minutes: 20 },
  { name: 'Lentil Soup', needs: ['lentil', 'onion', 'garlic', 'oil'], minutes: 35 },
  { name: 'Pasta Night', needs: ['pasta', 'tomato', 'garlic', 'cheese'], minutes: 25 },
  { name: 'Oat Breakfast Bowl', needs: ['oats', 'milk', 'banana', 'honey'], minutes: 10 },
  { name: 'Chickpea Curry', needs: ['chickpea', 'onion', 'tomato', 'rice'], minutes: 40 },
  { name: 'Potato Hash', needs: ['potato', 'onion', 'egg', 'oil'], minutes: 30 },
];
function recipeSuggestions(db) {
  const stock = db.items.filter(i => i.quantity > 0).map(i => i.name.toLowerCase());
  return RECIPES.map(r => {
    const have = r.needs.filter(n => stock.some(s => s.includes(n)));
    return { ...r, have, missing: r.needs.filter(n => !have.includes(n)), score: have.length / r.needs.length };
  }).filter(r => r.have.length).sort((a, b) => b.score - a.score);
}

function findDuplicates(items) {
  const seen = new Map(); const dupes = [];
  for (const i of items) {
    const key = i.barcode ? `b:${i.barcode}` : `n:${i.name.toLowerCase()}|${i.locationId || ''}`;
    if (seen.has(key)) dupes.push({ a: seen.get(key), b: i.id, key }); else seen.set(key, i.id);
  }
  return dupes;
}

function searchItems(items, q) {
  const needle = str(q).toLowerCase(); if (!needle) return items;
  const score = (i) => {
    const fields = [i.name, i.brand, i.category, i.serial, i.barcode, i.notes, ...(i.tags || [])].join(' ').toLowerCase();
    if (i.name.toLowerCase() === needle) return 100;
    if (i.name.toLowerCase().startsWith(needle)) return 80;
    if (i.barcode === needle || i.serial.toLowerCase() === needle) return 90;
    return fields.includes(needle) ? 40 : 0;
  };
  return items.map(i => [score(i), i]).filter(([s]) => s > 0).sort((a, b) => b[0] - a[0]).map(([, i]) => i);
}

function analytics(db, from = new Date()) {
  const byCategory = {}, byKind = {}, byLocation = {};
  let totalValue = 0, currentValue = 0, insuredValue = 0;
  for (const i of db.items) {
    const v = num(i.price) * Math.max(1, num(i.quantity, 1));
    totalValue += v; currentValue += depreciatedValue(i, from); if (i.insured) insuredValue += v;
    byCategory[i.category] = (byCategory[i.category] || 0) + 1;
    byKind[i.kind] = (byKind[i.kind] || 0) + 1;
    const loc = db.locations.find(l => l.id === i.locationId);
    const key = loc ? loc.name : 'Unplaced'; byLocation[key] = (byLocation[key] || 0) + 1;
  }
  const waste = db.events.filter(e => e.type === 'waste');
  const consumed = db.events.filter(e => e.type === 'consume');
  return {
    itemCount: db.items.length, locationCount: db.locations.length,
    totalValue: Math.round(totalValue * 100) / 100, currentValue: Math.round(currentValue * 100) / 100,
    insuredValue: Math.round(insuredValue * 100) / 100,
    expiringSoon: db.items.filter(i => ['critical', 'soon'].includes(expiryStatus(i, from).level)).length,
    expired: db.items.filter(i => expiryStatus(i, from).level === 'expired').length,
    lowStock: db.items.filter(isLowStock).length,
    warrantiesActive: db.items.filter(i => warrantyStatus(i, from).level === 'active').length,
    loansOpen: db.loans.filter(l => !l.returnedAt).length,
    maintenanceOverdue: db.maintenance.filter(t => maintenanceDue(t, from).level === 'overdue').length,
    shoppingOpen: db.shopping.filter(s => !s.done).length,
    wasteEvents: waste.length, consumeEvents: consumed.length,
    byCategory, byKind, byLocation,
  };
}

// Deterministic pseudo-QR label (visual code derived from the item id; scanners
// should use the printed code text / barcode field). Honest, dependency-free.
function labelSVG(item, locationName = '') {
  let seed = 0; const code = item.barcode || item.id;
  for (const c of code) seed = (seed * 31 + c.charCodeAt(0)) >>> 0;
  const rnd = () => { seed = (seed * 1103515245 + 12345) >>> 0; return seed / 4294967296; };
  const cells = [];
  for (let y = 0; y < 21; y++) for (let x = 0; x < 21; x++) {
    const finder = (x < 7 && y < 7) || (x > 13 && y < 7) || (x < 7 && y > 13);
    const on = finder ? (x === 0 || x === 6 || y === 0 || y === 6 || (x > 1 && x < 5 && y > 1 && y < 5) || x === 14 || x === 20 || y === 14 || y === 20) : rnd() > 0.52;
    if (on) cells.push(`<rect x="${x * 6}" y="${y * 6}" width="6" height="6"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="180" viewBox="0 0 360 180"><rect width="360" height="180" fill="#fff"/><g fill="#111" transform="translate(14,14) scale(1.2)">${cells.join('')}</g><text x="185" y="55" font-family="sans-serif" font-size="19" font-weight="700" fill="#111">${escapeHtml(item.name.slice(0, 22))}</text><text x="185" y="82" font-family="sans-serif" font-size="14" fill="#444">${escapeHtml(locationName || item.category || '')}</text><text x="185" y="108" font-family="monospace" font-size="13" fill="#111">${escapeHtml(code)}</text><text x="185" y="140" font-family="sans-serif" font-size="12" fill="#777">HearthKeep</text></svg>`;
}

function locationPath(locations, id) {
  const parts = []; let cur = locations.find(l => l.id === id); const guard = new Set();
  while (cur && !guard.has(cur.id)) { guard.add(cur.id); parts.unshift(cur.name); cur = locations.find(l => l.id === cur.parentId); }
  return parts.join(' / ');
}

module.exports = { KINDS, ROLES, normalizeItem, expiryStatus, warrantyStatus, isLowStock, isOutOfStock, depreciatedValue, maintenanceDue, completeMaintenance, loanStatus, buildAlerts, shoppingSuggestions, recipeSuggestions, findDuplicates, searchItems, analytics, labelSVG, locationPath, RECIPES };
