# HearthKeep — Architecture

HearthKeep is a self-hosted home operating system: one Node.js process, zero
runtime dependencies, one JSON data file, and a PWA frontend. This document
describes how it is put together, why, and where its honest limits are.

---

## 1. Design principles

1. **Zero runtime dependencies.** The server uses only Node 20+ built-ins
   (`node:http`, `node:crypto`, `node:fs`, `node:path`, `node:url`). There is
   no `node_modules` to audit, break, or bloat the Docker image. `npm install`
   is not part of running HearthKeep.
2. **One file of state.** All household data lives in a single JSON file
   (default `./data/hearthkeep.json`, configurable via `DATA_FILE`). Backup
   is `cp`. Restore is `cp` back. Migration is reading the file.
3. **Atomic writes.** Every mutation writes to a temporary file and renames
   it over the data file, so a crash or power cut mid-write can never leave
   a half-written, unparseable inventory.
4. **Fail closed.** Auth checks, role checks, and input validation reject by
   default. There is no "lenient mode" that lets a failed check through.
5. **The API is the product.** The PWA, the CLI, and third-party automations
   all use the same REST API. Anything the UI can do, a script can do.
6. **Demo mode is real mode with seeded data.** The GitHub Pages demo runs
   the same frontend against an in-browser data layer seeded with a sample
   household — no server, no account, nothing to install.

---

## 2. System overview

```
                        ┌────────────────────────────────────────────┐
   Browser / PWA  ────▶ │  public/  (static PWA: index.html, app.js, │
   (phone, desktop)     │  styles, manifest, service worker)         │
                        └──────────────────┬─────────────────────────┘
                                           │  fetch()  /api/*
   CLI (bin)  ───────────────┐             ▼
   Scripts / automations ────┤   ┌────────────────────────────────────┐
   (Bearer API token)        └──▶│  src/server.js  (node:http)        │
                                 │  routing · auth · role checks ·    │
                                 │  JSON body parsing · static files  │
                                 └───────┬───────────────┬────────────┘
                                         │               │
                          ┌──────────────▼───┐   ┌───────▼────────────┐
                          │  src/domain.js   │   │  src/domain.js (analytics)  │
                          │  items, locations│   │  valuation, alerts,│
                          │  shopping, loans │   │  waste, recipes,   │
                          │  maintenance,    │   │  duplicate detect  │
                          │  import/export   │   └───────┬────────────┘
                          └──────────────┬───┘           │
                          ┌──────────────▼───────────────▼────────────┐
                          │  src/auth.js   scrypt passwords, sessions,│
                          │                API tokens, roles          │
                          └──────────────┬────────────────────────────┘
                          ┌──────────────▼────────────────────────────┐
                          │  src/store.js  in-memory state + atomic   │
                          │                JSON file persistence      │
                          └──────────────┬────────────────────────────┘
                                         ▼
                              data/hearthkeep.json
```

Demo mode replaces the whole right-hand side: `public/app.js` detects demo
mode, seeds an in-memory dataset in the browser, and answers its own API
calls locally. The UI code path is identical.

---

## 3. Modules

### 3.1 `src/store.js` — persistence

Responsibilities:

- Load the JSON data file at boot (create a fresh household skeleton if it
  does not exist).
- Hold the authoritative in-memory state object.
- Persist mutations with **atomic writes**: serialise → write
  `<data>.tmp` → `fsync` → `rename` over the data file. Rename is atomic on
  POSIX and on Windows via Node's `fs.rename` semantics for same-volume
  moves, so readers never see a torn file.
- Debounce/coalesce rapid writes so a bulk import does not rewrite the file
  hundreds of times.
- Provide ID generation (collision-resistant, URL-safe) and timestamp
  helpers shared by the domain layer.
- Validate the loaded shape defensively: a hand-edited or partially corrupt
  file produces a clear startup error naming the problem, never a silent
  reset that destroys data.

The store knows nothing about HTTP, users, or items; it is a durable
document store for one JSON document.

### 3.2 `src/auth.js` — identity and access

- **Passwords**: hashed with `crypto.scrypt` (per-user random salt, stored
  parameters), verified with `crypto.timingSafeEqual`. Plaintext passwords
  are never stored or logged.
- **Sessions**: opaque random session IDs, stored server-side with an
  expiry (`SESSION_TTL_HOURS`, default 168 = 7 days), delivered as an
  `HttpOnly`, `SameSite=Lax` cookie. Logout destroys the server-side
  session, so a stolen cookie dies immediately.
- **API tokens**: long random tokens for CLI/automation use, shown once at
  creation and stored only as a SHA-256 hash. Sent as
  `Authorization: Bearer <token>`. Revocable at any time.
- **Roles**: `admin` (everything, including user/token management),
  `member` (full inventory read/write), `viewer` (read-only). Role checks
  run in the server layer on every route; the frontend merely hides
  controls a role cannot use.
- **Bootstrap admin**: on first run, `ADMIN_USER` / `ADMIN_PASSWORD`
  environment variables create the initial admin account. If unset, safe
  defaults are used and a loud warning is printed — change them immediately
  (see SELF_HOSTING.md).

### 3.3 `src/domain.js` — household logic

The heart of the product. Pure-ish functions over the state object, each
returning updated state plus audit entries:

- **Items**: create/update/delete for both kinds (`possession`,
  `consumable`); quantity adjustments; consume/waste operations that append
  to the consumption log.
- **Locations**: hierarchy management (home > room > container), cycle
  prevention (a container cannot become its own ancestor), move semantics.
- **Shopping**: manual list entries plus auto-build from consumables at or
  below their low-stock threshold; check-off can restock the linked item.
- **Maintenance**: recurring schedules per item (interval days, last done,
  next due), completion advances the schedule.
- **Loans**: lend/return register with borrower, dates, and overdue
  detection.
- **Import/export**: CSV and JSON import with validation and duplicate
  detection (same name + location + code); full JSON export for backup.
- **Labels**: generates printable QR-style SVG labels encoding the item
  code, with name/location text — no external library, pure string-built
  SVG.
- **Audit**: every mutation appends an audit event (who, what, when,
  before/after summary). The audit log is append-only through the API.

Domain functions never touch HTTP or the filesystem directly, which keeps
them unit-testable without a server.

### 3.4 `src/domain.js (analytics)` — derived insight

Read-only computations over state:

- **Valuation & depreciation**: purchase price depreciated linearly over an
  expected lifetime (per-item or category default) to a floor value;
  totals by room, category, and kind.
- **Alerts**: expiring consumables, expiring warranties, maintenance due,
  overdue loans, low stock — unified into one alerts feed and a
  notifications digest.
- **Consumption & waste**: totals and trends from the consumption log
  (used vs wasted, by item/category/period).
- **Recipe-from-pantry**: matches a built-in recipe set against current
  consumable stock, ranked by coverage ("you have 6 of 7 ingredients"),
  and can push missing ingredients to the shopping list.
- **Duplicate detection**: flags likely duplicates (normalised name +
  location/code similarity) for review; never auto-deletes.
- **Dashboard aggregates**: counts, value, alerts summary, recent activity
  for the home screen.

### 3.5 `src/server.js` — HTTP layer

- `node:http` server; no framework. A small explicit router maps
  method + path patterns to handlers.
- Serves the PWA from `public/` with correct MIME types and cache headers
  (immutable for versioned assets, no-cache for `index.html` and the
  service worker).
- Parses JSON bodies with a size cap; rejects malformed JSON with `400`.
- Authenticates every `/api/*` route (session cookie **or** Bearer token),
  enforces roles, and returns consistent JSON errors:
  `{ "error": { "code": "...", "message": "..." } }`.
- `GET /api/health` is the only unauthenticated API route (for Docker
  healthchecks and uptime monitors); it reveals nothing but liveness and
  version.
- Graceful shutdown on `SIGTERM`/`SIGINT`: stop accepting connections,
  flush pending writes, exit.

### 3.6 `src/cli.js` — command-line interface

The `hearthkeep` bin talks to a running server over the REST API using a
Bearer token (from `--token`, `HEARTHKEEP_TOKEN`, or a config file), or
operates on a local data file for backup/restore. Commands cover: login
check (`whoami`), item list/search/add/consume, shopping list, alerts,
export, import, and health. The CLI is a thin client — all rules live
server-side, so CLI and PWA can never disagree.

### 3.7 `public/app.js` — PWA frontend

- Vanilla JS, no build step, no framework. Views: Dashboard, Inventory,
  Pantry, Locations, Shopping, Maintenance, Loans, Analytics, Alerts,
  Settings (users, tokens, import/export, labels).
- Installable PWA: web app manifest + service worker caching the app shell
  for offline launch on the home LAN.
- **Demo mode**: when served from static hosting such as GitHub Pages (detected automatically when no API answers), the app
  seeds a sample household in-browser and routes API calls to the local
  seed instead of the network. A banner makes demo mode unmistakable, and
  "Reset demo" restores the seed.
- Accessible by default: semantic landmarks, focus states, labelled
  controls, sufficient contrast, keyboard-operable lists.

---

## 4. Data model

One JSON document. Top-level collections:

```jsonc
{
  "version": 1,
  "users":       [ /* accounts */ ],
  "sessions":    [ /* server-side sessions */ ],
  "tokens":      [ /* hashed API tokens */ ],
  "locations":   [ /* hierarchy nodes */ ],
  "items":       [ /* possessions + consumables */ ],
  "shopping":    [ /* shopping list entries */ ],
  "maintenance": [ /* recurring schedules */ ],
  "loans":       [ /* lending register */ ],
  "events":      [ /* consumption/waste log + audit log */ ]
}
```

### 4.1 Users

```jsonc
{
  "id": "usr_…",
  "username": "rafi",
  "passwordHash": "scrypt$…$…$…",   // salt + params + hash, never plaintext
  "role": "admin",                  // admin | member | viewer
  "createdAt": "2026-12-17T00:00:00.000Z"
}
```

### 4.2 Locations

```jsonc
{
  "id": "loc_…",
  "name": "Kitchen",
  "parentId": "loc_home",           // null for the root home
  "kind": "room",                   // home | room | container
  "notes": ""
}
```

The hierarchy is a tree via `parentId`. Items reference a `locationId`;
breadcrumbs are derived by walking parents. Deleting a location with items
or children is refused (move them first) — no orphaned inventory.

### 4.3 Items

One entity, two kinds. Fields irrelevant to a kind are simply absent/null.

```jsonc
{
  "id": "itm_…",
  "kind": "possession",             // possession | consumable
  "name": "Cordless drill",
  "category": "Tools",
  "tags": ["garage", "borrowed-often"],
  "locationId": "loc_garage_shelf",
  "quantity": 1,
  "unit": "pcs",                    // consumables: g, kg, ml, l, pcs…
  "code": "HK-000123",              // barcode / label code, unique if set
  "serialNumber": "…",              // possessions
  "purchasePrice": 8500,
  "purchaseDate": "2025-03-14",
  "currency": "BDT",
  "expectedLifetimeYears": 8,       // drives depreciation
  "warrantyExpires": "2027-03-14",  // possessions
  "expiryDate": null,               // consumables
  "lowStockThreshold": null,        // consumables: auto-shopping trigger
  "notes": "",
  "createdAt": "…", "updatedAt": "…"
}
```

### 4.4 Shopping entries

```jsonc
{
  "id": "shp_…",
  "name": "Rice",
  "quantity": 5, "unit": "kg",
  "itemId": "itm_…",                // linked consumable, or null (manual)
  "source": "auto",                 // auto (low stock) | manual | recipe
  "done": false,
  "createdAt": "…"
}
```

### 4.5 Maintenance schedules

```jsonc
{
  "id": "mnt_…",
  "itemId": "itm_…",
  "title": "Replace water filter",
  "intervalDays": 90,
  "lastDoneAt": "2026-10-01",
  "nextDueAt": "2026-12-30",
  "notes": ""
}
```

### 4.6 Loans

```jsonc
{
  "id": "lon_…",
  "itemId": "itm_…",
  "borrower": "Neighbour — Karim",
  "lentAt": "2026-12-10",
  "dueAt": "2026-12-20",
  "returnedAt": null,
  "notes": ""
}
```

### 4.7 Events (consumption/waste + audit)

```jsonc
{
  "id": "evt_…",
  "type": "consume",                // consume | waste | audit
  "itemId": "itm_…",
  "quantity": 0.5, "unit": "kg",
  "userId": "usr_…",
  "action": "item.updated",         // audit events
  "summary": "Moved Cordless drill to Garage shelf",
  "at": "2026-12-17T09:30:00.000Z"
}
```

### 4.8 Tokens

```jsonc
{
  "id": "tok_…",
  "userId": "usr_…",
  "name": "Home automation",
  "tokenHash": "sha256:…",          // plaintext shown once, never stored
  "createdAt": "…", "lastUsedAt": null
}
```

---

## 5. Request flow

1. Browser loads `public/index.html`; the service worker caches the shell.
2. `app.js` calls `GET /api/me`. With a valid session cookie it receives the
   user + role and renders the app; without one it renders the login view.
3. Login (`POST /api/auth/login`) verifies the scrypt hash, creates a
   server-side session, and sets the `HttpOnly` cookie.
4. Every data view calls the REST API (see API.md). The server authenticates
   (cookie or Bearer), checks the role for that route, validates input,
   applies the domain function, appends audit events, schedules an atomic
   persist, and returns JSON.
5. Alerts/analytics are computed on read from current state — always fresh,
   never a stale stored summary.

Error shape is uniform; status codes are conventional (`400` validation,
`401` unauthenticated, `403` insufficient role, `404` not found, `409`
conflict such as a duplicate code, `413` body too large, `500` unexpected).

---

## 6. Security model

| Concern | Mechanism |
|---|---|
| Password storage | scrypt with per-user salt; constant-time comparison |
| Session theft | `HttpOnly` + `SameSite=Lax` cookie; server-side sessions, revocable on logout; TTL via `SESSION_TTL_HOURS` |
| API tokens | Random, shown once, stored as SHA-256 hash, revocable, `lastUsedAt` tracked |
| Authorisation | Role check on every route (`admin`/`member`/`viewer`); viewers cannot mutate even via direct API calls |
| Input handling | JSON body size cap, type/range validation in the domain layer, no `eval`, no template injection (frontend escapes all user text) |
| Transport | HearthKeep speaks plain HTTP and expects TLS at a reverse proxy (Caddy/nginx/Traefik) or a trusted LAN/VPN — see SELF_HOSTING.md |
| Secrets in repo/image | None. Admin credentials come from env vars at first run; the data file is a volume, never baked into the image |
| Auditability | Append-only audit log of mutations with actor and summary |
| Supply chain | Zero runtime dependencies; the entire server is auditable in an afternoon |

**Threat model honesty:** HearthKeep is designed for a household server on a
trusted network or behind an authenticated reverse proxy/VPN. It is not
hardened as a public multi-tenant SaaS. Do not expose it directly to the
internet without TLS and, ideally, an additional access layer.

---

## 7. Demo mode

- Triggered automatically when the API health check fails (static hosting).
- `app.js` seeds a realistic sample household (rooms, possessions with
  warranties, pantry with expiry dates, loans, maintenance) into in-memory
  state and intercepts API calls locally.
- All features work; changes last for the session only. A persistent banner
  says so, with a reset button.
- Purpose: zero-install evaluation. The demo is the same UI and domain
  rules as the real server, so what you try is what you get.

---

## 8. Scaling limits (honest)

- **Household scale is the target**: thousands of items, a handful of
  users, one process. In-memory state + whole-file atomic writes are fast
  and simple at this scale.
- Writes serialise through one process; this is a feature (no write
  conflicts) until it isn't. Very large inventories (tens of thousands of
  items) or heavy concurrent automation would justify a future SQLite
  store — the export format is the migration path, and the store module is
  the only component that would change.
- No horizontal scaling, no clustering, no multi-household tenancy. Run one
  container per household.
- Analytics are computed on read (O(items)); trivial at household scale,
  and it guarantees freshness.

---

## 9. Testing strategy

- Unit tests (`node:test`) for domain and analytics logic: consumption,
  low-stock shopping auto-build, depreciation maths, alert windows,
  duplicate detection, import validation, location cycle prevention.
- API integration tests booting the real server on an ephemeral port with a
  temp data file: auth flows, role enforcement, CRUD, consume, import/
  export round-trip, token auth.
- Smoke test: production entry point boots, `/api/health` answers, demo
  seed loads.
- CI matrix across supported Node versions; secret scan before release.
