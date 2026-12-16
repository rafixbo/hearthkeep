# Changelog

## 1.0.0 — 2026-12-17

First public release.

- Unified home inventory: possessions, consumables, appliances, tools and documents in one data model, with nested locations (home → room → shelf/box).
- Pantry engine: expiry tracking with severity levels, low-stock thresholds, out-of-stock alerts, consume/restock/waste events.
- Shopping list with one-tap low-stock suggestions and "bought → pantry" receiving.
- Warranties, purchase dates, serials, barcodes, insured flags, straight-line depreciation and household valuation.
- Recurring maintenance schedules with completion history; lending tracker with overdue alerts.
- Analytics dashboard, alerts feed, recipe-from-pantry suggestions, duplicate detection, ranked search.
- Multi-user accounts (admin/member/viewer), scrypt password hashing, HttpOnly sessions, revocable API tokens, audit log.
- CSV/JSON import, JSON backup + CSV export, printable SVG labels, REST API, CLI (`serve`, `seed`, `backup`, `export-csv`, `doctor`, `alerts`).
- Installable PWA with dark mode and a fully interactive in-browser demo for static hosting.
- Docker image (GHCR), docker-compose, CI on Node 20/22/24, zero runtime dependencies.
