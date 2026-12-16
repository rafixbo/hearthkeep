#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { createServer } = require('./server');
const { Store, seedDB } = require('./store');
const domain = require('./domain');
const { num, toCSV } = require('./util');

const cmd = process.argv[2] || 'serve';
const dataFile = process.env.DATA_FILE || path.join(__dirname, '..', 'data', 'hearthkeep.json');
function loadStore() { const s = new Store(dataFile); s.load(); return s; }

if (cmd === 'serve') {
  const port = num(process.env.PORT, 4173); const host = process.env.HOST || '0.0.0.0';
  createServer({ dataFile }).listen(port, host, () => console.log(`HearthKeep listening on http://${host}:${port} (data: ${dataFile})`));
} else if (cmd === 'seed') {
  const s = new Store(dataFile); s.db = seedDB(process.env.ADMIN_USER || 'admin', process.env.ADMIN_PASSWORD || 'hearthkeep'); s.save();
  console.log(`Seeded demo household at ${dataFile} (${s.db.items.length} items, ${s.db.locations.length} locations)`);
} else if (cmd === 'backup') {
  const s = loadStore(); const out = process.argv[3] || `hearthkeep-backup-${new Date().toISOString().slice(0, 10)}.json`;
  const { users, sessions, tokens, ...rest } = s.db;
  fs.writeFileSync(out, JSON.stringify({ exportedAt: new Date().toISOString(), ...rest }, null, 2));
  console.log(`Backup written to ${out}`);
} else if (cmd === 'export-csv') {
  const s = loadStore(); const out = process.argv[3] || 'hearthkeep-items.csv';
  fs.writeFileSync(out, toCSV(s.db.items, ['name', 'kind', 'category', 'quantity', 'unit', 'minQuantity', 'price', 'currency', 'expiryDate', 'warrantyUntil', 'barcode', 'brand', 'tags', 'notes']));
  console.log(`CSV written to ${out} (${s.db.items.length} items)`);
} else if (cmd === 'doctor') {
  const s = loadStore(); const a = domain.analytics(s.db); const alerts = domain.buildAlerts(s.db);
  console.log(JSON.stringify({ ok: true, dataFile, node: process.version, analytics: a, alerts: alerts.length, topAlerts: alerts.slice(0, 5) }, null, 2));
} else if (cmd === 'alerts') {
  const s = loadStore(); for (const a of domain.buildAlerts(s.db)) console.log(`[${a.severity}] ${a.title}`);
} else {
  console.log('Usage: hearthkeep <serve|seed|backup [file]|export-csv [file]|doctor|alerts>');
  process.exit(cmd === 'help' || cmd === '--help' ? 0 : 1);
}
