'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { id, nowISO, addDays } = require('./util');
const { hashPassword } = require('./auth');

function emptyDB() {
  return { version: 1, users: [], sessions: [], tokens: [], locations: [], items: [], shopping: [], maintenance: [], loans: [], events: [], audit: [] };
}

function seedDB(adminUser = 'admin', adminPassword = 'hearthkeep') {
  const db = emptyDB(); const today = new Date();
  db.users.push({ id: id('usr'), username: adminUser, role: 'admin', passwordHash: hashPassword(adminPassword), createdAt: nowISO() });
  const loc = (name, parentId = '', icon = '🏠') => { const l = { id: id('loc'), name, parentId, icon, createdAt: nowISO() }; db.locations.push(l); return l; };
  const home = loc('Home'); const kitchen = loc('Kitchen', home.id, '🍳'); const pantry = loc('Pantry shelf', kitchen.id, '🥫');
  const fridge = loc('Fridge', kitchen.id, '🧊'); const living = loc('Living room', home.id, '🛋️'); const garage = loc('Garage', home.id, '🚗'); const office = loc('Office', home.id, '💻');
  const item = (o) => db.items.push({ id: id('itm'), createdAt: nowISO(), updatedAt: nowISO(), ...o });
  item({ name: 'Basmati Rice', kind: 'consumable', category: 'Grains', locationId: pantry.id, quantity: 4, unit: 'kg', minQuantity: 2, price: 3.2, currency: 'USD', expiryDate: addDays(today, 120), barcode: '890123456001', brand: 'House', tags: ['staple'], notes: '', icon: '🍚', insured: false, lifespanYears: 0, purchaseDate: addDays(today, -20), warrantyUntil: '', serial: '' });
  item({ name: 'Free-range Eggs', kind: 'consumable', category: 'Dairy & Eggs', locationId: fridge.id, quantity: 6, unit: 'pcs', minQuantity: 6, price: 0.4, currency: 'USD', expiryDate: addDays(today, 2), barcode: '', brand: '', tags: ['breakfast'], notes: 'Use first', icon: '🥚', insured: false, lifespanYears: 0, purchaseDate: addDays(today, -5), warrantyUntil: '', serial: '' });
  item({ name: 'Whole Milk', kind: 'consumable', category: 'Dairy & Eggs', locationId: fridge.id, quantity: 1, unit: 'L', minQuantity: 2, price: 1.6, currency: 'USD', expiryDate: addDays(today, 4), barcode: '', brand: '', tags: [], notes: '', icon: '🥛', insured: false, lifespanYears: 0, purchaseDate: addDays(today, -3), warrantyUntil: '', serial: '' });
  item({ name: 'Red Lentils', kind: 'consumable', category: 'Grains', locationId: pantry.id, quantity: 2, unit: 'kg', minQuantity: 1, price: 2.4, currency: 'USD', expiryDate: addDays(today, 200), barcode: '', brand: '', tags: ['staple'], notes: '', icon: '🫘', insured: false, lifespanYears: 0, purchaseDate: addDays(today, -40), warrantyUntil: '', serial: '' });
  item({ name: 'Onions', kind: 'consumable', category: 'Produce', locationId: pantry.id, quantity: 8, unit: 'pcs', minQuantity: 4, price: 0.3, currency: 'USD', expiryDate: addDays(today, 18), barcode: '', brand: '', tags: [], notes: '', icon: '🧅', insured: false, lifespanYears: 0, purchaseDate: addDays(today, -6), warrantyUntil: '', serial: '' });
  item({ name: 'Olive Oil', kind: 'consumable', category: 'Pantry', locationId: pantry.id, quantity: 1, unit: 'bottle', minQuantity: 1, price: 9, currency: 'USD', expiryDate: addDays(today, 300), barcode: '', brand: '', tags: [], notes: '', icon: '🫒', insured: false, lifespanYears: 0, purchaseDate: addDays(today, -60), warrantyUntil: '', serial: '' });
  item({ name: 'Cordless Drill', kind: 'tool', category: 'Tools', locationId: garage.id, quantity: 1, unit: 'pcs', minQuantity: 0, price: 129, currency: 'USD', expiryDate: '', barcode: 'HK-DRILL-01', brand: 'ExampleTools', tags: ['power'], notes: 'Two batteries', icon: '🔩', insured: true, lifespanYears: 8, purchaseDate: addDays(today, -400), warrantyUntil: addDays(today, 25), serial: 'DR-88412' });
  item({ name: 'Laptop 14 inch', kind: 'appliance', category: 'Electronics', locationId: office.id, quantity: 1, unit: 'pcs', minQuantity: 0, price: 1099, currency: 'USD', expiryDate: '', barcode: '', brand: 'ExampleBook', tags: ['work'], notes: '', icon: '💻', insured: true, lifespanYears: 5, purchaseDate: addDays(today, -500), warrantyUntil: addDays(today, 230), serial: 'LT-2024-991' });
  item({ name: 'Sofa', kind: 'possession', category: 'Furniture', locationId: living.id, quantity: 1, unit: 'pcs', minQuantity: 0, price: 749, currency: 'USD', expiryDate: '', barcode: '', brand: '', tags: [], notes: 'Fabric, grey', icon: '🛋️', insured: true, lifespanYears: 10, purchaseDate: addDays(today, -900), warrantyUntil: '', serial: '' });
  item({ name: 'Passport', kind: 'document', category: 'Documents', locationId: office.id, quantity: 1, unit: 'pcs', minQuantity: 0, price: 0, currency: 'USD', expiryDate: addDays(today, 1500), barcode: '', brand: '', tags: ['important'], notes: 'Fireproof pouch', icon: '🛂', insured: false, lifespanYears: 0, purchaseDate: '', warrantyUntil: '', serial: '' });
  db.shopping.push(
    { id: id('shop'), name: 'Whole Milk', quantity: 2, unit: 'L', done: false, note: 'Low stock', createdAt: nowISO() },
    { id: id('shop'), name: 'Dish soap', quantity: 1, unit: 'bottle', done: false, note: '', createdAt: nowISO() },
  );
  const drill = db.items.find(i => i.name === 'Cordless Drill');
  db.maintenance.push(
    { id: id('mnt'), title: 'Replace water filter', itemId: '', everyDays: 90, lastDone: addDays(today, -95), nextDue: addDays(today, -5), completions: 3, notes: 'Kitchen tap', createdAt: nowISO() },
    { id: id('mnt'), title: 'Service drill batteries', itemId: drill.id, everyDays: 180, lastDone: addDays(today, -100), nextDue: addDays(today, 80), completions: 1, notes: '', createdAt: nowISO() },
    { id: id('mnt'), title: 'Clean fridge coils', itemId: '', everyDays: 180, lastDone: addDays(today, -170), nextDue: addDays(today, 10), completions: 2, notes: '', createdAt: nowISO() },
  );
  db.loans.push({ id: id('loan'), itemId: drill.id, itemName: drill.name, borrower: 'Neighbour Sam', lentAt: addDays(today, -12), dueDate: addDays(today, -2), returnedAt: '', notes: 'For shelf project', createdAt: nowISO() });
  db.audit.push({ id: id('aud'), at: nowISO(), actor: 'system', action: 'seed', detail: 'Demo household created' });
  return db;
}

class Store {
  constructor(file) { this.file = file; this.db = null; }
  load() {
    if (this.file && fs.existsSync(this.file)) {
      const raw = fs.readFileSync(this.file, 'utf8');
      this.db = { ...emptyDB(), ...JSON.parse(raw) };
    } else {
      this.db = seedDB(process.env.ADMIN_USER || 'admin', process.env.ADMIN_PASSWORD || 'hearthkeep');
      this.save();
    }
    return this.db;
  }
  save() {
    if (!this.file) return;
    fs.mkdirSync(path.dirname(path.resolve(this.file)), { recursive: true });
    const tmp = `${this.file}.tmp`;
    fs.writeFileSync(tmp, JSON.stringify(this.db, null, 2));
    fs.renameSync(tmp, this.file);
  }
  audit(actor, action, detail) {
    this.db.audit.unshift({ id: id('aud'), at: nowISO(), actor, action, detail });
    this.db.audit = this.db.audit.slice(0, 500);
  }
}
module.exports = { Store, emptyDB, seedDB };
