# HearthKeep — REST API Reference

Everything the HearthKeep PWA and CLI do goes through this API. If you can
do it in the UI, you can script it.

- **Base URL:** your server, e.g. `http://localhost:4173`
- **Format:** JSON request and response bodies (`Content-Type: application/json`)
- **Versioning:** the API is unversioned in v1; breaking changes will be
  called out in the CHANGELOG

---

## 1. Authentication

Two ways to authenticate; either works on every authenticated route.

### 1.1 Session cookie (browser / PWA)

```bash
curl -c cookies.txt -X POST http://localhost:4173/api/auth/login \
  -H 'Content-Type: application/json' \
  -d '{"username":"admin","password":"your-password"}'

curl -b cookies.txt http://localhost:4173/api/me
```

Login sets an `HttpOnly`, `SameSite=Lax` session cookie. Sessions are
stored server-side, expire after `SESSION_TTL_HOURS` (default 168), and
are destroyed on logout.

### 1.2 Bearer API token (CLI / automation)

Create a token in **Settings → API tokens** or via `POST /api/tokens`
(below). The plaintext token is shown **once**; only its SHA-256 hash is
stored. Send it as:

```bash
curl http://localhost:4173/api/items \
  -H 'Authorization: Bearer hk_live_…'
```

### 1.3 Roles

| Role | Read | Create/update/delete inventory | Manage users & tokens |
|---|:---:|:---:|:---:|
| `viewer` | ✅ | ❌ | ❌ |
| `member` | ✅ | ✅ | own tokens only |
| `admin` | ✅ | ✅ | ✅ |

Role checks run server-side on every route. A `viewer` calling a mutating
endpoint gets `403`, whatever the client UI shows.

### 1.4 Errors

All errors share one shape:

```json
{ "error": { "code": "validation_error", "message": "name is required" } }
```

| Status | Meaning |
|---|---|
| `400` | Validation error / malformed JSON |
| `401` | Not authenticated (no/expired session or token) |
| `403` | Authenticated but role is insufficient |
| `404` | Resource not found |
| `409` | Conflict (e.g. duplicate item `code`) |
| `413` | Request body too large |
| `500` | Unexpected server error |

---

## 2. Auth & session

### `POST /api/auth/login`

```json
{ "username": "admin", "password": "…" }
```

→ `200 { "user": { "id": "usr_…", "username": "admin", "role": "admin" } }`
plus `Set-Cookie`. Wrong credentials → `401`.

### `POST /api/auth/logout`

Destroys the current session and clears the cookie. → `200 { "ok": true }`

### `GET /api/me`

→ `200 { "user": { "id": "…", "username": "…", "role": "…" } }`, or `401`
when unauthenticated. The PWA calls this on boot to decide between the
login view and the app.

---

## 3. Health

### `GET /api/health` *(no auth)*

```json
{ "ok": true, "version": "1.0.0", "uptimeSeconds": 3600 }
```

For Docker healthchecks and uptime monitors. Reveals nothing else.

---

## 4. Items

Items are the core entity. `kind` is `"possession"` (durable goods) or
`"consumable"` (pantry/supplies). See ARCHITECTURE.md §4.3 for the full
field list.

### `GET /api/items`

Query parameters (all optional, combinable):

| Param | Example | Meaning |
|---|---|---|
| `kind` | `?kind=consumable` | Filter by kind |
| `locationId` | `?locationId=loc_…` | Items in a location (including nested containers) |
| `category` | `?category=Tools` | Exact category |
| `tag` | `?tag=garage` | Items carrying a tag |
| `q` | `?q=drill` | Substring search over name/notes/code/serial |
| `lowStock` | `?lowStock=1` | Consumables at/below threshold |
| `expiringWithinDays` | `?expiringWithinDays=14` | Consumables expiring soon |

→ `200 { "items": [ … ] }`

### `POST /api/items` *(member+)*

```json
{
  "kind": "possession",
  "name": "Cordless drill",
  "category": "Tools",
  "tags": ["garage"],
  "locationId": "loc_…",
  "quantity": 1,
  "unit": "pcs",
  "code": "HK-000123",
  "serialNumber": "SN-9981",
  "purchasePrice": 8500,
  "purchaseDate": "2025-03-14",
  "currency": "BDT",
  "expectedLifetimeYears": 8,
  "warrantyExpires": "2027-03-14",
  "notes": "18V, two batteries"
}
```

Consumables typically send `expiryDate` and `lowStockThreshold` instead of
serial/warranty fields. → `201 { "item": { … } }`. Duplicate `code` → `409`.

### `GET /api/items/:id`

→ `200 { "item": { … } }` or `404`.

### `PUT /api/items/:id` *(member+)*

Partial update: send only the fields to change. → `200 { "item": { … } }`

### `DELETE /api/items/:id` *(member+)*

Deletes the item and its maintenance schedules; loans/history are retained
in the audit log. → `200 { "ok": true }`

### `POST /api/items/:id/consume` *(member+)*

Record usage or waste of a consumable; decrements quantity and appends to
the consumption log (feeding waste analytics and shopping auto-build).

```json
{ "quantity": 0.5, "type": "consume" }
```

`type` is `"consume"` (used) or `"waste"` (thrown away — expired, spoiled).
Consuming more than the available quantity → `400`.
→ `200 { "item": { … } }` with the new quantity.

### `GET /api/items/:id/label.svg` *(member+)*

Returns a printable QR-style SVG label encoding the item `code`, with the
item name and location as text. `Content-Type: image/svg+xml`. Print a
sheet from the PWA's Labels view, or fetch labels individually here.

---

## 5. Locations

Hierarchy: home > room > container, via `parentId`.

### `GET /api/locations`

→ `200 { "locations": [ … ] }` (flat list; build the tree client-side via
`parentId`, or read each node's `path` breadcrumb if present).

### `POST /api/locations` *(member+)*

```json
{ "name": "Kitchen", "parentId": "loc_home", "kind": "room", "notes": "" }
```

`kind`: `"home" | "room" | "container"`. → `201 { "location": { … } }`

### `GET /api/locations/:id` · `PUT /api/locations/:id` *(member+)*

Fetch / partial-update. Reparenting that would create a cycle → `400`.

### `DELETE /api/locations/:id` *(member+)*

Refused with `409` while the location still contains items or child
locations — move them first. → `200 { "ok": true }`

---

## 6. Shopping

### `GET /api/shopping`

→ `200 { "shopping": [ … ] }`. Entries carry `source`:
`"manual"`, `"auto"` (low-stock), or `"recipe"` (missing ingredient).

### `POST /api/shopping` *(member+)*

```json
{ "name": "Rice", "quantity": 5, "unit": "kg", "itemId": "itm_…" }
```

`itemId` is optional; link it to restock that consumable on check-off.
→ `201 { "entry": { … } }`

### `POST /api/shopping/suggest` *(member+)*

Scans consumables at/below `lowStockThreshold` and adds shopping entries
for those not already on the list. Idempotent — running it twice does not
duplicate entries. → `200 { "added": 3, "shopping": [ … ] }`

### `PUT /api/shopping/:id` *(member+)*

Update fields, including `{ "done": true }` to check an entry off. When a
linked entry is checked off, the linked consumable is restocked by the
entry quantity. → `200 { "entry": { … } }`

### `DELETE /api/shopping/:id` *(member+)*

→ `200 { "ok": true }`

---

## 7. Maintenance

### `GET /api/maintenance`

Query: `?dueWithinDays=30` for upcoming only, `?itemId=itm_…` per item.
→ `200 { "maintenance": [ … ] }`

### `POST /api/maintenance` *(member+)*

```json
{
  "itemId": "itm_…",
  "title": "Replace water filter",
  "intervalDays": 90,
  "lastDoneAt": "2026-10-01",
  "notes": "Filter model X200"
}
```

`nextDueAt` is derived (`lastDoneAt + intervalDays`).
→ `201 { "schedule": { … } }`

### `PUT /api/maintenance/:id` *(member+)* · `DELETE /api/maintenance/:id` *(member+)*

Partial update / delete. → `200`

### `POST /api/maintenance/:id/complete` *(member+)*

Marks the task done today (or at `{ "doneAt": "2026-12-17" }`), sets
`lastDoneAt`, and advances `nextDueAt` by `intervalDays`.
→ `200 { "schedule": { … } }`

---

## 8. Loans

### `GET /api/loans`

Query: `?active=1` for currently-lent only, `?overdue=1` for past-due.
→ `200 { "loans": [ … ] }`

### `POST /api/loans` *(member+)*

```json
{
  "itemId": "itm_…",
  "borrower": "Neighbour — Karim",
  "lentAt": "2026-12-10",
  "dueAt": "2026-12-20",
  "notes": "For the bookshelf build"
}
```

→ `201 { "loan": { … } }`

### `PUT /api/loans/:id` *(member+)* · `DELETE /api/loans/:id` *(member+)*

Partial update / delete. → `200`

### `POST /api/loans/:id/return` *(member+)*

Sets `returnedAt` (today, or `{ "returnedAt": "…" }`).
→ `200 { "loan": { … } }`

---

## 9. Search, alerts, analytics

### `GET /api/search?q=drill`

Global search across items (name, notes, code, serial, tags, category) and
locations. → `200 { "items": [ … ], "locations": [ … ] }`

### `GET /api/alerts`

Unified alert feed, computed fresh on every call:

```json
{
  "alerts": [
    { "type": "expiry",       "itemId": "itm_…", "message": "Milk expires in 2 days", "dueAt": "2026-12-19" },
    { "type": "warranty",     "itemId": "itm_…", "message": "Fridge warranty expires in 21 days", "dueAt": "2027-01-07" },
    { "type": "maintenance",  "itemId": "itm_…", "message": "Replace water filter is due", "dueAt": "2026-12-30" },
    { "type": "loan_overdue", "itemId": "itm_…", "message": "Cordless drill is 3 days overdue from Karim", "dueAt": "2026-12-14" },
    { "type": "low_stock",    "itemId": "itm_…", "message": "Rice is low (1 kg left)", "dueAt": null }
  ]
}
```

### `GET /api/analytics`

Dashboard aggregates, computed on read:

```json
{
  "counts": { "items": 342, "possessions": 210, "consumables": 132, "locations": 28 },
  "valuation": {
    "purchaseTotal": 412000,
    "currentValue": 298500,
    "currency": "BDT",
    "byLocation": [ { "locationId": "loc_…", "name": "Living room", "value": 120000 } ],
    "byCategory": [ { "category": "Electronics", "value": 145000 } ]
  },
  "consumption": { "consumed": 48.5, "wasted": 3.2, "wasteRate": 0.062 },
  "alertsSummary": { "expiry": 4, "warranty": 1, "maintenance": 2, "loan_overdue": 1, "low_stock": 6 }
}
```

### `GET /api/suggestions` (recipes + shopping + duplicates)

Recipe-from-pantry: built-in recipes ranked by how many ingredients your
current consumable stock covers.

```json
{
  "suggestions": [
    {
      "name": "Vegetable khichuri",
      "coverage": 0.86,
      "have": ["rice", "lentils", "onion", "oil", "turmeric", "salt"],
      "missing": ["ginger"]
    }
  ]
}
```

### Duplicates (inside `GET /api/suggestions`)

Likely-duplicate item groups (normalised name + location/code similarity)
for human review. Nothing is auto-merged or deleted.
→ `200 { "groups": [ { "reason": "same name and location", "items": [ … ] } ] }`

---

## 10. Import / export

### `GET /api/export` *(member+)*

Full household backup as one JSON document (the same shape as the data
file, minus password hashes and token hashes — exports never contain
credentials). Use it for backups and host migration.

### `POST /api/import` *(member+)*

Import items from JSON or CSV. JSON body:

```json
{
  "format": "json",
  "items": [
    { "kind": "consumable", "name": "Rice", "quantity": 10, "unit": "kg",
      "location": "Kitchen / Pantry", "expiryDate": "2027-06-01",
      "lowStockThreshold": 2 }
  ]
}
```

CSV body: `{ "format": "csv", "csv": "name,kind,quantity,unit,location\nRice,consumable,10,kg,Kitchen" }`
with a header row; recognised columns mirror the item fields (`name`,
`kind`, `quantity`, `unit`, `category`, `tags` (`;`-separated), `location`
(` / `-separated path, created if missing), `code`, `purchasePrice`,
`purchaseDate`, `expiryDate`, `warrantyExpires`, `lowStockThreshold`,
`notes`).

Duplicates (same normalised name + location, or same `code`) are detected
and skipped, never silently merged:

```json
{ "imported": 42, "skippedDuplicates": 3, "errors": [ { "row": 7, "message": "quantity is not a number" } ] }
```

**Tip:** `GET /api/export` before a big import. Restoring is then trivial.

---

## 11. API tokens

### `GET /api/tokens`

Lists your tokens (admins see all). Hashes are never returned.
→ `200 { "tokens": [ { "id": "tok_…", "name": "Home automation", "createdAt": "…", "lastUsedAt": null } ] }`

### `POST /api/tokens`

```json
{ "name": "Home automation" }
```

→ `201 { "token": "hk_live_…", "id": "tok_…", "name": "Home automation" }`

The plaintext `token` appears **only in this response**. Store it in your
secret manager; if lost, revoke and create a new one.

### `DELETE /api/tokens/:id`

Revokes the token immediately. → `200 { "ok": true }`

---

## 12. Users *(admin)*

### `GET /api/users` *(admin)*

→ `200 { "users": [ { "id": "…", "username": "…", "role": "member", "createdAt": "…" } ] }`
(password hashes are never returned).

### `POST /api/users` *(admin)*

```json
{ "username": "partner", "password": "…", "role": "member" }
```

→ `201 { "user": { … } }`

### `PUT /api/users/:id` *(admin)* · `DELETE /api/users/:id` *(admin)*

Change role / reset password; delete a user (their sessions and tokens die
with them; audit history keeps the username). The last admin cannot be
deleted or demoted (`409`). → `200`

---

## 13. Audit log

### `GET /api/audit`

Query: `?limit=100` (default 100, max 1000), `?type=audit|consume|waste`,
`?itemId=itm_…`. Newest first.

```json
{
  "events": [
    { "id": "evt_…", "type": "audit", "action": "item.updated",
      "summary": "Moved Cordless drill to Garage shelf",
      "userId": "usr_…", "itemId": "itm_…", "at": "2026-12-17T09:30:00.000Z" }
  ]
}
```

The audit log is append-only through the API — there is no update or
delete endpoint, by design.

---

## 14. CLI

The bundled CLI is a thin client over this API:

```bash
export HEARTHKEEP_URL=http://localhost:4173
export HEARTHKEEP_TOKEN=hk_live_…

hearthkeep whoami
hearthkeep items --kind consumable --low-stock
hearthkeep search drill
hearthkeep add --kind possession --name "Cordless drill" --location "Garage"
hearthkeep consume <item-id> 0.5
hearthkeep shopping
hearthkeep alerts
hearthkeep export > backup.json
hearthkeep import items.csv
hearthkeep health
```

Run `hearthkeep --help` for the full command list. Anything the CLI prints
as JSON can be piped to `jq` for automation.
