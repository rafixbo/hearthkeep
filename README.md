<p align="center"><img src="assets/banner.png" alt="HearthKeep — possessions + pantry + warranties + maintenance, one self-hosted home OS" width="100%"></p>

<p align="center">
  <a href="https://github.com/rafixbo/hearthkeep/actions/workflows/ci.yml"><img src="https://github.com/rafixbo/hearthkeep/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="https://github.com/rafixbo/hearthkeep/releases"><img src="https://img.shields.io/github/v/release/rafixbo/hearthkeep" alt="Release"></a>
  <img src="https://img.shields.io/badge/node-%3E%3D20-brightgreen" alt="Node >= 20">
  <img src="https://img.shields.io/badge/dependencies-0-blue" alt="Zero dependencies">
  <a href="LICENSE"><img src="https://img.shields.io/badge/license-MIT-green" alt="MIT license"></a>
</p>

<p align="center"><b>Your home, remembered.</b> One self-hosted app for everything a household owns and uses up —<br>
possessions, pantry expiry, warranties, maintenance, lending and shopping — instead of running two or three separate tools.</p>

<p align="center">
  <a href="https://rafixbo.github.io/hearthkeep/"><b>▶ Live demo</b></a> ·
  <a href="docs/SELF_HOSTING.md">Self-hosting guide</a> ·
  <a href="docs/API.md">API reference</a> ·
  <a href="docs/RESEARCH.md">Why this exists</a>
</p>

<p align="center"><img src="assets/screenshot-dashboard.png" alt="HearthKeep dashboard preview" width="860"></p>
<p align="center"><sub>Dashboard preview render. The <a href="https://rafixbo.github.io/hearthkeep/">live demo</a> is the real, fully interactive app running in your browser.</sub></p>

---

## Why HearthKeep?

Households that self-host usually end up running **two** apps: one for belongings and warranties (Homebox-style) and another for groceries and expiry dates (Grocy-style), because their data models barely overlap. HearthKeep unifies both halves — plus maintenance, lending and shopping — in a single zero-dependency Node app you can run on a Raspberry Pi, a home server, or any $5 VPS.

| | Belongings & warranties | Pantry & expiry | Maintenance | Lending | Shopping auto-list | Setup |
|---|---|---|---|---|---|---|
| **HearthKeep** | ✅ | ✅ | ✅ | ✅ | ✅ | one container, 0 deps |
| Homebox | ✅ | ❌ | ✅ per item | ❌ | ❌ | Docker |
| Grocy | ❌ | ✅ | chores | ❌ | ✅ | PHP + Docker |
| Sortly | ✅ | partial | ❌ | ❌ | ❌ | paid SaaS past 100 items |

Full competitor research with sources: [docs/RESEARCH.md](docs/RESEARCH.md).

## Features

**Inventory core**
- 📦 One model for possessions, consumables, appliances, tools and documents
- 📍 Nested locations — home → room → shelf/box — with full path display
- 🔎 Ranked search across name, brand, barcode, serial, tags and notes; kind/category/location filters; sorting
- 🏷️ Printable SVG labels with the item code for boxes and shelves
- 🧬 Duplicate detection by barcode or name+location

**Pantry engine**
- ⏳ Expiry tracking with expired / critical / soon severity levels
- 📉 Low-stock thresholds and out-of-stock alerts per item
- 🥄 Consume / restock / waste actions with a full event history
- 🛒 Shopping list with one-tap low-stock suggestions and "bought → pantry" receiving
- 🍳 Recipe suggestions scored from what is actually in stock

**Ownership**
- 🛡️ Warranty end dates with expiring-soon alerts, serials, barcodes, insured flags
- 💰 Household valuation with straight-line depreciation and insured-value totals
- 🔧 Recurring maintenance schedules (filter changes, servicing…) with completion history
- 🤝 Lending tracker — who has what, due dates, overdue alerts

**Platform**
- 👨‍👩‍👧 Multi-user accounts: admin / member / viewer roles
- 🔐 scrypt password hashing, HttpOnly sessions, revocable API tokens, audit log
- 🔌 REST API for scripts, bots and home automation ([reference](docs/API.md))
- 📥 CSV/JSON import · 📤 JSON backup + CSV export (credentials never exported)
- 📱 Installable PWA, dark mode, works as an interactive demo on static hosting
- 🖥️ CLI: `serve`, `seed`, `backup`, `export-csv`, `doctor`, `alerts`
- 🐳 Docker + GHCR image, CI on Node 20/22/24, **zero runtime dependencies**

## Quick start

### Docker (recommended)

```bash
docker run -d --name hearthkeep -p 4173:4173 \
  -e ADMIN_PASSWORD='change-me-first' \
  -v hearthkeep-data:/data \
  ghcr.io/rafixbo/hearthkeep:latest
# open http://localhost:4173
```

Or with Compose: `docker compose up -d` (edit `ADMIN_PASSWORD` in `docker-compose.yml` first).

### Node (any OS)

Requires Node.js ≥ 20. There is nothing to install — no `npm install` step.

```bash
git clone https://github.com/rafixbo/hearthkeep.git
cd hearthkeep
ADMIN_PASSWORD='change-me-first' npm start
# open http://localhost:4173
```

First run seeds a small demo household so every screen has real data to explore. Default login is `admin` / `hearthkeep` **only if** you did not set `ADMIN_PASSWORD` — set it before first start.

### Try without installing

The [live demo](https://rafixbo.github.io/hearthkeep/) runs the full UI in your browser with sample data stored locally. Add items, use up milk, complete maintenance — then self-host when you want accounts, API tokens and shared household data.

## Configuration

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `4173` | HTTP port |
| `HOST` | `0.0.0.0` | Bind address |
| `DATA_FILE` | `./data/hearthkeep.json` | JSON data store (atomic writes) |
| `ADMIN_USER` | `admin` | First admin username (first run only) |
| `ADMIN_PASSWORD` | `hearthkeep` | First admin password (first run only — change it) |
| `SESSION_TTL_HOURS` | `168` | Session lifetime |

Reverse-proxy, backup and upgrade guidance: [docs/SELF_HOSTING.md](docs/SELF_HOSTING.md).

## Usage

1. **Map your home** — add rooms and shelves under *Locations*.
2. **Add what you own** — appliances and tools with warranty dates and serials; documents with expiry dates.
3. **Stock the pantry** — consumables with quantities, minimum levels and expiry dates.
4. **Let alerts work** — the dashboard surfaces expiring food, low stock, overdue maintenance and loans.
5. **Shop from suggestions** — one tap turns low stock into a shopping list; "Bought → pantry" restocks inventory.
6. **Lend without losing** — record borrower and due date; overdue loans alert automatically.

Detailed walkthroughs: [docs/USER_GUIDE.md](docs/USER_GUIDE.md).

## CLI

```bash
node src/cli.js serve        # start the server
node src/cli.js seed         # reset to the demo household
node src/cli.js backup       # write a JSON backup (no credentials)
node src/cli.js export-csv   # items as CSV
node src/cli.js doctor       # health + analytics summary as JSON
node src/cli.js alerts       # print current alerts (cron-friendly)
```

## API

```bash
TOKEN=hk_...   # create one in Settings
curl -H "Authorization: Bearer $TOKEN" http://localhost:4173/api/alerts
curl -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Coffee Beans","kind":"consumable","quantity":2,"unit":"bag","minQuantity":1}' \
  http://localhost:4173/api/items
```

Full endpoint reference: [docs/API.md](docs/API.md) · runnable examples: [examples/api.sh](examples/api.sh) · import sample: [examples/items.csv](examples/items.csv).

## Architecture

```
public/   PWA (vanilla JS, dual API/demo mode, service worker)
src/
  domain.js   pure logic: expiry, warranty, depreciation, alerts, analytics
  store.js    JSON store with atomic writes + demo seed
  auth.js     scrypt passwords, hashed sessions/tokens, roles
  server.js   node:http REST API + static hosting (no framework)
  cli.js      serve / seed / backup / export / doctor / alerts
tests/    node:test unit + API integration suites
```

Design decisions, data model and honest scaling limits: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Development

```bash
npm test        # unit + integration tests (node:test)
npm run lint    # syntax check + secret scan, zero dependencies
npm run build   # assemble dist/
npm run dev     # watch-mode server
```

## FAQ

**Is my household data sent anywhere?** No. HearthKeep is self-hosted; the demo keeps data in your browser's localStorage. There is no telemetry.

**Why JSON instead of SQLite/Postgres?** A household inventory is thousands of records, not millions. A single atomic JSON file makes backup, migration and inspection trivial, and keeps the dependency count at zero. The store interface is isolated in `src/store.js` if you outgrow it.

**Can family members have separate logins?** Yes — admin, member (read/write) and viewer (read-only) roles, plus per-user API tokens.

**Does it scan barcodes?** Items carry barcode/code fields and printable labels; search accepts a scanned code from any keyboard-wedge scanner. Camera scanning is on the roadmap.

**What if I already use Homebox or Grocy?** Import via CSV today (see `examples/items.csv`); dedicated importers are a welcome contribution.

## Roadmap

- [ ] Camera barcode scanning in the PWA
- [ ] Homebox / Grocy CSV importers
- [ ] Photo attachments per item
- [ ] Email/Telegram alert digests
- [ ] UI translations
- [ ] Optional SQLite store backend

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Security reports: [SECURITY.md](SECURITY.md). Changes: [CHANGELOG.md](CHANGELOG.md).

## License

[MIT](LICENSE) © 2026 Rafi (rafixbo)
