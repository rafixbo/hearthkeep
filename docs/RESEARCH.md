# HearthKeep — Research

> Why build another home inventory app? Because households today are forced to
> run **two** of them — one for the things they own, one for the things they
> consume — and neither talks to the other. HearthKeep is the single,
> self-hosted home operating system that unifies possessions, pantry,
> warranties, maintenance, lending, and shopping into one household record.

This document records the trend signals, competitor analysis, identified gap,
and product decisions behind HearthKeep v1.0.0. Star/fork/issue counts were
verified via the GitHub API on **2026-12-17**.

---

## 1. Trend signals

### 1.1 Self-hosting is mainstream, not a hobby corner

The clearest signal is the scale self-hosted, single-purpose household tools
now reach on GitHub:

| Project | What it does | Stars (2026-12-17) |
|---|---|---:|
| [karakeep-app/karakeep](https://github.com/karakeep-app/karakeep) | Self-hosted bookmarks / read-later | 31,282 |
| [linkwarden/linkwarden](https://github.com/linkwarden/linkwarden) | Self-hosted bookmark manager | 20,709 |
| [mealie-recipes/mealie](https://github.com/mealie-recipes/mealie) | Self-hosted recipe manager | 14,181 |
| [grocy/grocy](https://github.com/grocy/grocy) | Pantry / household ERP | 9,769 |
| [sysadminsmedia/homebox](https://github.com/sysadminsmedia/homebox) | Home possessions inventory | 8,133 |
| [inventree/InvenTree](https://github.com/inventree/InvenTree) | Parts / BOM inventory | 8,206 |

A bookmark manager reaching 31k stars and a recipe manager 14k stars is not
"homelab trivia" — it is evidence that ordinary households will run a small
server (a mini-PC, a NAS, an old laptop, a $5 VPS) if the software respects
their data and does one job beautifully. The home-inventory niche sits in the
same demand band (8–10k stars for each of the two leaders) but, uniquely, is
split in half.

Community discussion reflects the same demand:

- r/selfhosted regularly surfaces "what do you use for home inventory?"
  threads, and the recurring answer is a *pair* of apps (see §3).
- r/homelab and r/DataHoarder treat a household inventory as part of a
  serious home-server setup, alongside photos (Immich), documents
  (Paperless-ngx), and recipes (Mealie).
- Roundups such as
  [selfhosting.sh — Best home inventory](https://selfhosting.sh/best/home-inventory/)
  and
  [SSD Nodes — HomeBox vs Grocy vs InvenTree](https://www.ssdnodes.com/learn/homebox-vs-grocy-vs-inventree)
  exist precisely because users cannot find one answer and must compare
  three partial ones.
- [trendswheel.com — Best self-hosted home inventory & warranty apps](https://trendswheel.com/apps/best-self-hosted-home-inventory-warranty-apps-homebox-grocy)
  frames the category around *both* inventory and warranties — a pairing no
  single open-source tool fully serves today.

### 1.2 Local-first and data ownership

Household inventory data is unusually sensitive: it is, quite literally, a
list of everything valuable in your home and where it sits. That makes it a
poor fit for a proprietary SaaS database and a strong fit for:

- **Self-hosting** — the data never leaves hardware the household controls.
- **Plain, portable storage** — a single JSON file that can be copied,
  backed up, diffed, and restored without a database server.
- **Zero-dependency runtime** — no supply chain to audit, no `node_modules`
  tree to rot; the server runs on Node 20+ alone.
- **Offline-capable PWA** — the app installs to a phone home screen and
  keeps working on the home LAN even if the internet drops.

HearthKeep is designed around all four. The demo mode (seeded in-browser
data on GitHub Pages) extends the same principle to evaluation: you can try
the whole product without installing anything or handing over an email.

### 1.3 The cost-of-living / waste-reduction motive

Pantry tracking is not only about tidiness. Households tracking expiry dates
and consumption waste less food, and households tracking warranties and
maintenance schedules extend the life of expensive appliances. The features
users ask for in Grocy/Homebox issue trackers — expiry alerts, low-stock
shopping lists, warranty reminders, maintenance due dates — are all
*money-saving* features. HearthKeep treats them as first-class: alerts,
shopping auto-build, waste/consumption log, and valuation/depreciation are
core, not plugins.

### 1.4 One household, many members, many devices

A home inventory is shared state: partners, flatmates, parents, and older
children all add and consume things. That implies multi-user accounts with
roles (admin / member / viewer), an audit log ("who moved the drill?"), API
tokens for automations, and a responsive PWA rather than a desktop-only UI.
Single-user, single-device tools fail this test even when their data model
is good.

---

## 2. Competitor analysis

Verified via the GitHub API on 2026-12-17.

| Project | Stars | Forks | Open issues | Stack | Focus | Key strength | Key gap for households |
|---|---:|---:|---:|---|---|---|---|
| [sysadminsmedia/homebox](https://github.com/sysadminsmedia/homebox) | 8,133 | 658 | 118 | Go | Possessions inventory | Locations hierarchy, labels, clean UI, warranties | No pantry/consumables model: no expiry-driven consumption, no shopping list from low stock, no recipes |
| [grocy/grocy](https://github.com/grocy/grocy) | 9,769 | 851 | 134 | PHP / JS | Pantry & household ERP | Expiry, consumption, shopping lists, chores, recipes | Possessions are an afterthought: weak valuation/depreciation, warranty and lending flows; dense ERP-style UI |
| [inventree/InvenTree](https://github.com/inventree/InvenTree) | 8,206 | 1,702 | 133 | Python | Parts / BOM / manufacturing | Deep stock, BOMs, suppliers, reporting | Business terminology and workflows; overkill and confusing for a household |
| [karakeep-app/karakeep](https://github.com/karakeep-app/karakeep) | 31,282 | — | — | TypeScript | Bookmarks | Proof of self-hosted demand at scale | Not inventory (trend evidence only) |
| [linkwarden/linkwarden](https://github.com/linkwarden/linkwarden) | 20,709 | — | — | TypeScript | Bookmarks | Proof of self-hosted demand at scale | Not inventory (trend evidence only) |
| [mealie-recipes/mealie](https://github.com/mealie-recipes/mealie) | 14,181 | — | — | Python / Vue | Recipes | Beloved household UX, shopping lists | Recipes only; no inventory of record to cook *from* |
| Sortly (proprietary SaaS) | — | — | — | SaaS | Business/home inventory | Polished mobile scanning | Proprietary, cloud-only, expensive past ~100 items; your valuables list lives on someone else's server |
| Snipe-IT (open source) | — | — | — | PHP | IT asset management | Mature asset/checkout model | Enterprise IT terminology friction ("assets", "seats", "licenses") for a family |

### 2.1 What the comparison articles say

- **SSD Nodes, "HomeBox vs Grocy vs InvenTree"**
  (https://www.ssdnodes.com/learn/homebox-vs-grocy-vs-inventree) walks
  through all three and lands on a per-use-case recommendation rather than a
  single winner — because there isn't one. HomeBox wins possessions, Grocy
  wins consumables, InvenTree wins parts/BOM.
- **selfhosting.sh, "Best home inventory"**
  (https://selfhosting.sh/best/home-inventory/) lists the same fragmented
  field, again split by category.
- **trendswheel.com, "Best self-hosted home inventory & warranty apps"**
  (https://trendswheel.com/apps/best-self-hosted-home-inventory-warranty-apps-homebox-grocy)
  pairs inventory with warranty tracking, highlighting that warranty
  coverage is a headline buying criterion — and one the pantry tools ignore.

### 2.2 The recurring user pattern

Across these sources the pattern is consistent: **households run HomeBox for
belongings and Grocy for the pantry, because the data barely overlaps.**
That means two servers (or two containers), two logins, two backup regimes,
two mobile experiences, and two places to search when you just want to know
"do we have one, and where is it?". A drill and a bag of rice are both
"things in the house, in a place, in some quantity, that cost money" — the
split is an artefact of the tools, not of the household.

---

## 3. The gap HearthKeep fills

HearthKeep models **one inventory of record** with two item kinds:

- **Possessions** (`kind: "possession"`) — durable goods: tools, electronics,
  furniture, documents. Tracked with serial numbers, purchase price/date,
  warranty expiry, depreciation, lending, and maintenance schedules.
- **Consumables** (`kind: "consumable"`) — pantry and household supplies:
  food, cleaning products, toiletries. Tracked with quantity/unit, expiry
  date, low-stock threshold, consumption/waste logging, and shopping-list
  auto-build.

Both kinds share the same locations hierarchy (home → room → container),
tags, categories, barcode/code, printable labels, search, audit log, and
analytics. Features that only make sense for one kind (recipes-from-pantry
for consumables; depreciation for possessions) layer on top of the shared
core instead of living in a second app.

Concretely, HearthKeep ships in v1.0.0:

1. Possessions + pantry in one inventory, one search, one backup.
2. Locations hierarchy (home > room > container) with nested browsing.
3. Tags and categories across both kinds.
4. Warranties with expiry alerts.
5. Maintenance schedules (recurring tasks per item, due alerts).
6. Lending register (who has it, since when, due back).
7. Shopping lists auto-built from low stock, plus manual items.
8. Expiry alerts and a notifications digest.
9. Consumption and waste log (what was used, what was thrown away).
10. Valuation and depreciation (current estimated value of possessions).
11. Barcode/code field and printable QR-style SVG labels.
12. CSV/JSON import with duplicate detection.
13. Backup/restore via full JSON export/import.
14. Multi-user roles: admin, member, viewer.
15. Audit log of every meaningful change.
16. Analytics dashboard (value by room/category, waste, consumption trends).
17. Recipe-from-pantry suggestions (what can I cook with what I have?).
18. REST API + API tokens + CLI for automation.
19. PWA frontend; GitHub Pages demo mode with seeded in-browser data.
20. Docker/GHCR image and zero-dependency Node runtime.

### Why the incumbents can't just add this

- HomeBox (Go) would need a consumption/expiry/shopping/recipe subsystem —
  a second product inside the first, against its deliberately simple model.
- Grocy (PHP) would need a possessions model with valuation, depreciation,
  warranty, and lending — and a UI simplification pass its ERP heritage
  resists.
- InvenTree's strength (BOM/manufacturing depth) is exactly what makes it
  wrong for a household; simplifying it would fork its identity.
- Sortly could, but it is proprietary SaaS: the data-ownership and price
  objections remain regardless of features.

A clean-sheet, household-first design is therefore justified — provided it
is genuinely simpler to run than the pair it replaces. Hence: one process,
zero runtime dependencies, one JSON data file, one Docker container.

---

## 4. Why now

1. **Demand is proven at scale** (31k/21k/14k stars for adjacent self-hosted
   household tools; 8–10k each for the two inventory leaders).
2. **The split is documented and stable** — comparison articles from
   multiple independent sources describe the same HomeBox+Grocy pairing, so
   the gap is structural, not a momentary missing feature.
3. **The runtime is finally boring enough**: Node 20+ ships everything
   HearthKeep needs (`node:http`, `node:crypto` scrypt, `node:test`,
   fetch). A zero-dependency server is now practical, which collapses
   install, audit, and upgrade friction — the historical reasons households
   bounced off self-hosting.
4. **PWAs are good enough** to replace native apps for this category:
   installable, offline-capable, one codebase for phone and desktop.
5. **Household economics favour it**: expiry/waste reduction, warranty
   claims caught in time, and maintenance done on schedule are direct
   savings in a high-cost-of-living environment.

---

## 5. Target users

| Persona | Situation | What they get from HearthKeep |
|---|---|---|
| Homeowner / renter with a homelab | Already runs Immich/Paperless/Mealie; wants inventory next | One more container instead of two; API + CLI for automations |
| Family household manager | Runs the shopping, cooking, and appliance upkeep | Pantry expiry alerts, auto shopping list, recipe-from-pantry, warranty reminders |
| Flatshare / shared house | Several adults, shared tools and supplies | Multi-user roles, lending register, audit log, shared shopping list |
| Mover / insurer / declutterer | Needs a valuables record for insurance or a move | Valuation/depreciation, locations, labels, exportable backup |
| Privacy-conscious beginner | Wants Sortly-like polish without SaaS lock-in | Demo mode to try first; single-file data they own; Docker or plain Node |

Explicitly **not** the target: warehouses, manufacturers (InvenTree's
world), IT departments (Snipe-IT's world), and retail stock control. See
non-goals.

---

## 6. Non-goals

- **No manufacturing/BOM, suppliers, or purchase orders.** That is
  InvenTree's job; adding it would bloat the household model.
- **No IT asset management** (licenses, seats, depreciation schedules for
  tax). Household depreciation is a simple estimate, not accounting.
- **No cloud sync service.** Self-hosted means self-hosted; sync is "your
  server, your backups". Export/import is the portability story.
- **No native mobile apps in v1.** The PWA is the mobile experience.
- **No barcode *database* lookups against third-party services** in v1
  (codes are stored and printed; external product lookup would leak
  household data and add a dependency). The API leaves room for a
  user-configured lookup later.
- **No payments, ads, or telemetry.** Ever. There is nothing to phone home.
- **No multi-household tenancy.** One server = one household (multiple
  users, one shared inventory). Run a second container for a second home.

---

## 7. Risks and mitigations

| Risk | Impact | Mitigation |
|---|---|---|
| JSON file store doesn't scale to huge inventories | Slow writes at tens of thousands of items | Atomic writes + in-memory state; documented scaling limits (see ARCHITECTURE.md); export format is the migration path if a future version adds SQLite |
| Single-process server = single point of failure | Household locked out if the box dies | Trivial backup (copy one file); Docker restart policies; export/restore documented; demo mode proves data portability |
| Security of a valuables list | A breach reveals what to steal and where | scrypt password hashing, HttpOnly session cookies, hashed API tokens, role checks on every route, audit log, reverse-proxy/TLS guidance, no telemetry |
| Feature creep toward Grocy/HomeBox parity | Bloated, confusing product | Household-first scope (§6 non-goals); both item kinds share one model so features compound instead of duplicating |
| "Yet another inventory app" scepticism | Low adoption | Demo mode with seeded data (try before install), zero-dependency install story, import from CSV/JSON so switching is cheap |
| Data loss from a bad import | Corrupted inventory | Import validates and reports duplicates before applying; export-before-import guidance; atomic writes never leave a half-written file |
| Label/QR expectations | Users expect scannable codes | Printable SVG labels encode the item code; honest docs about what v1 labels do and don't do |

---

## 8. Sources

- GitHub API star/fork/issue counts, verified 2026-12-17:
  sysadminsmedia/homebox (8,133 / 658 / 118, Go),
  grocy/grocy (9,769 / 851 / 134, PHP/JS),
  inventree/InvenTree (8,206 / 1,702 / 133, Python),
  karakeep-app/karakeep (31,282), linkwarden/linkwarden (20,709),
  mealie-recipes/mealie (14,181).
- SSD Nodes — HomeBox vs Grocy vs InvenTree:
  https://www.ssdnodes.com/learn/homebox-vs-grocy-vs-inventree
- selfhosting.sh — Best home inventory:
  https://selfhosting.sh/best/home-inventory/
- trendswheel.com — Best self-hosted home inventory & warranty apps:
  https://trendswheel.com/apps/best-self-hosted-home-inventory-warranty-apps-homebox-grocy

*HearthKeep is an original project. It is not affiliated with HomeBox, Grocy,
InvenTree, Sortly, or Snipe-IT, and contains no code or assets from them.*
