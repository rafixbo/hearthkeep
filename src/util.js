'use strict';
const crypto = require('node:crypto');

const id = (prefix = 'id') => `${prefix}_${crypto.randomBytes(9).toString('base64url')}`;
const nowISO = () => new Date().toISOString();
const clamp = (n, lo, hi) => Math.min(hi, Math.max(lo, n));
const num = (v, d = 0) => { const n = Number(v); return Number.isFinite(n) ? n : d; };
const str = (v, d = '') => (v == null ? d : String(v).trim());
const arr = (v) => (Array.isArray(v) ? v : v == null || v === '' ? [] : String(v).split(',').map(s => s.trim()).filter(Boolean));
const DAY = 86400000;
function parseDate(v) { if (!v) return null; const d = new Date(v); return Number.isNaN(d.getTime()) ? null : d; }
function daysUntil(v, from = new Date()) { const d = parseDate(v); if (!d) return null; const a = Date.UTC(from.getFullYear(), from.getMonth(), from.getDate()); const b = Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()); return Math.round((b - a) / DAY); }
function addDays(date, days) { const d = new Date(date); d.setDate(d.getDate() + days); return d.toISOString().slice(0, 10); }
function escapeHtml(s) { return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }
function slug(s) { return str(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'item'; }

// Minimal RFC4180-ish CSV parser (quoted fields, commas, newlines inside quotes).
function parseCSV(text) {
  const rows = []; let row = [], field = '', inQ = false;
  const src = String(text).replace(/\r\n/g, '\n');
  for (let i = 0; i < src.length; i++) {
    const c = src[i];
    if (inQ) { if (c === '"') { if (src[i + 1] === '"') { field += '"'; i++; } else inQ = false; } else field += c; }
    else if (c === '"') inQ = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n') { row.push(field); rows.push(row); row = []; field = ''; }
    else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const clean = rows.filter(r => r.some(c => c.trim() !== ''));
  if (!clean.length) return [];
  const head = clean[0].map(h => h.trim());
  return clean.slice(1).map(r => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])));
}
function toCSV(rows, columns) {
  const esc = v => { const s = Array.isArray(v) ? v.join(';') : String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
  return [columns.join(','), ...rows.map(r => columns.map(c => esc(r[c])).join(','))].join('\n') + '\n';
}
module.exports = { id, nowISO, clamp, num, str, arr, parseDate, daysUntil, addDays, escapeHtml, slug, parseCSV, toCSV, DAY };
