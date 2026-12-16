# HearthKeep — User Guide

Welcome to HearthKeep, your home's operating system. One place for the
things you own, the food and supplies you consume, the warranties and
maintenance that protect them, the things you've lent out, and the shopping
list that keeps it all stocked.

This guide walks through every feature. If you just want to look around,
open the **demo** (the GitHub Pages site): a sample household is loaded in your browser, everything works, and
nothing you do is saved to a server.

---

## 1. Getting started

### 1.1 Log in and install the app

1. Open your HearthKeep server in a browser (e.g. `http://localhost:4173`
   or your home server's address).
2. Log in with the username and password your household admin gave you.
3. Install it like an app: in Chrome/Edge use **Install app** in the
   address bar; on iPhone Safari use **Share → Add to Home Screen**.
   HearthKeep then launches full-screen from your home screen and keeps
   working on your home network.

### 1.2 The dashboard

The home screen answers "what needs attention?" at a glance:

- **Alerts** — expiring food, expiring warranties, maintenance due,
  overdue loans, low stock. Tap any alert to jump to the item.
- **Counts** — possessions, pantry items, locations.
- **Home value** — what your possessions cost vs. their estimated current
  value (see §9).
- **Recent activity** — the latest changes by anyone in the household.

### 1.3 Roles: who can do what

| Role | Can view | Can add/edit/delete | Can manage users & tokens |
|---|:---:|:---:|:---:|
| Viewer | ✅ | — | — |
| Member | ✅ | ✅ | own API tokens |
| Admin | ✅ | ✅ | ✅ |

Viewers are perfect for a wall tablet or a family member who only needs to
check "do we have…?". If a button is missing, your role probably doesn't
allow that action — ask an admin.

---

## 2. Locations: home > room > container

Everything in HearthKeep lives somewhere. Locations nest three levels deep
in spirit — **home > room > container** — and as deep as you need in
practice ("Kitchen > Pantry shelf > Spice box").

1. Go to **Locations → Add location**.
2. Name it ("Kitchen"), pick its parent ("Home") and kind (room/container).
3. Repeat for containers: "Garage > Tool shelf > Red toolbox".

Tips:

- Mirror your real house. The value of the system is answering "where is
  it?" in five seconds.
- You can't delete a location that still holds items or sub-locations;
  move things out first. HearthKeep will tell you what's in the way.
- Moving house? Rename the root home, or export and import into a fresh
  install at the new place.

---

## 3. Possessions: the things you own

### 3.1 Add a possession

**Inventory → Add item → Possession**, then fill what you know:

- **Name, category, tags** — "Cordless drill", Tools, `garage`.
- **Location** — where it lives.
- **Quantity / unit** — usually 1 pcs.
- **Code** — a barcode or your own label code (e.g. `HK-000123`). Codes
  must be unique; they're what printed labels encode (§11).
- **Serial number** — for electronics, bikes, anything insured.
- **Purchase price / date / currency** — feeds valuation (§9).
- **Expected lifetime (years)** — feeds depreciation. A drill: 8. A sofa: 12.
- **Warranty expires** — HearthKeep alerts you before it lapses (§7).
- **Notes** — battery type, where the manual is, "borrowed often".

Only the name is required. Add detail over time; a rough record today
beats a perfect record never.

### 3.2 Find things

- **Search** (top bar) matches names, notes, codes, serial numbers, tags,
  and categories across possessions *and* pantry — one search for the
  whole house.
- **Filters** narrow by kind, location (including nested containers),
  category, or tag.
- Tap an item for its full record: location breadcrumb, warranty status,
  maintenance schedules, loan status, and history.

---

## 4. Pantry & consumables: the things you use up

### 4.1 Add a consumable

**Pantry → Add item → Consumable**:

- **Name, category, tags** — "Rice", Grains, `staple`.
- **Location** — "Kitchen / Pantry shelf".
- **Quantity / unit** — 10 kg, 2 l, 6 pcs. Pick the unit you'll actually
  measure in.
- **Expiry date** — drives expiry alerts (§7). Use the earliest date if
  you have several packs; note the rest in Notes.
- **Low-stock threshold** — "warn me / auto-shop below 2 kg". This is the
  magic field: it powers low-stock alerts and the auto shopping list (§6).

### 4.2 Consume and waste

When you use something, record it — it takes two taps and keeps stock
honest:

1. Open the item → **Consume**.
2. Enter the amount and choose **Used** or **Wasted** (expired/spoiled).

Quantity drops immediately; the event lands in the consumption/waste log,
which powers the waste analytics (§9) — including the quietly motivating
"you threw away 3.2 kg this month" number. If stock crosses the low-stock
threshold, the item appears in alerts and is picked up by the next
shopping auto-build.

---

## 5. Warranties

Set **Warranty expires** on any possession. HearthKeep:

- Shows warranty status on the item ("Under warranty until 14 Mar 2027").
- Raises an alert as expiry approaches, so a fault discovered in the last
  month becomes a free repair instead of a paid one.
- Includes warranty expiries in the notifications digest (§7).

Keep the receipt details in Notes ("Receipt in email, order #…") — future
you, mid-claim, will be grateful.

---

## 6. Shopping lists that build themselves

### 6.1 Auto-build from low stock

**Shopping → Auto-build**: HearthKeep scans every consumable at or below
its low-stock threshold and adds what's missing to the list. Running it
again doesn't create duplicates. Each auto entry is linked to its pantry
item, so checking it off **restocks** that item by the purchased quantity.

### 6.2 Manual entries

**Shopping → Add** for anything else ("Birthday candles", 1 pack). Link it
to a pantry item if it's a restock, or leave it standalone.

### 6.3 Recipe missing ingredients

From a recipe suggestion (§10), **Add missing to shopping** pushes the
ingredients you lack onto the list, tagged as recipe-sourced.

### 6.4 At the shop

Open HearthKeep on your phone (installed PWA, §1.1), work down the list,
tap to check off. Anyone at home sees the same list update — no more
"did you buy rice?" phone calls. Checked linked entries restock the pantry
automatically, so the next auto-build starts from truth.

---

## 7. Alerts and the notifications digest

One feed, five alert types:

| Alert | Trigger |
|---|---|
| **Expiry** | Consumable expires within the warning window |
| **Warranty** | Possession warranty expires soon |
| **Maintenance** | A schedule is due or overdue (§8) |
| **Loan overdue** | A lent item is past its due-back date (§8) |
| **Low stock** | Consumable at/below its threshold |

Find them on the dashboard and under **Alerts**. The **notifications
digest** summarises everything needing attention into one readable list —
check it with morning coffee, or pull it via the API (`GET /api/alerts`)
into your home automation.

Alerts are computed live from your data, so fixing the underlying thing
(using the milk, returning the drill) clears the alert instantly.

---

## 8. Maintenance and lending

### 8.1 Maintenance schedules

Appliances live longer when serviced on time. On any possession:
**Maintenance → Add schedule** — title ("Replace water filter"), interval
in days (90), last done date. HearthKeep derives the next due date, alerts
you as it approaches, and **Mark done** advances the schedule by one
interval. The **Maintenance** view lists everything due across the house,
soonest first — one glance before a weekend of chores.

Ideas: fridge filter (180d), AC service (365d), smoke-alarm batteries
(365d), bike chain oil (60d), descaling the kettle (90d).

### 8.2 Lending register

Lent the drill to a neighbour? **Loans → Lend item**: pick the item, who
borrowed it, date lent, date due back. The item shows "Lent to Karim,
due 20 Dec" wherever it appears; overdue loans raise alerts; **Return**
closes the loan. No more mystery disappearances — and no awkward "did I
ever get that back?".

---

## 9. Analytics: value, waste, and trends

The **Analytics** view turns records into insight:

- **Valuation** — total purchase cost vs. estimated current value.
  Depreciation is linear over each item's expected lifetime, down to a
  small floor value: a 8,500 drill with an 8-year life loses ~1,060/year.
  It's an estimate for insurance conversations and decluttering decisions,
  not accounting.
- **Value by room / category** — where the money sits ("Living room holds
  40% of home value"). Handy before a move or an insurance renewal.
- **Consumption & waste** — how much was used vs. thrown away, and the
  waste rate. Watch it fall as expiry alerts do their work.
- **Counts & alerts summary** — the dashboard numbers, in detail.

**Duplicate detection** lives here too: HearthKeep flags likely duplicates
(same name in the same place, or matching codes) for you to review. It
never merges or deletes anything by itself — you decide, then edit or
delete the spare record.

---

## 10. Recipe-from-pantry suggestions

**Pantry → What can I cook?** HearthKeep matches its built-in recipe set
against your current consumable stock and ranks by coverage:

> **Vegetable khichuri** — you have 6 of 7 ingredients. Missing: ginger.
> [Add missing to shopping]

It's deliberately simple: no accounts, no tracking, no external recipe
service — just your stock, matched locally. Use it to cook down expiring
ingredients before they become waste statistics.

---

## 11. Labels: printable codes for shelves and boxes

Every item can carry a **code** (your barcode, or an `HK-…` label code).
**Settings → Labels** (or an item's **Print label**) generates a printable
sheet of QR-style SVG labels encoding each code, with the item name and
location in text.

1. Pick items (or a whole location — "label everything in the Garage").
2. Print the sheet; stick labels on boxes, shelves, and gear.
3. Later, search HearthKeep by the code to pull up the record instantly.

Labels are plain SVG — they print crisply at any size and need no special
printer or label stock, though sticker paper makes life easier.

---

## 12. Import, export, and backup

### 12.1 Import from CSV or JSON

Moving from a spreadsheet, HomeBox, Grocy, or another HearthKeep?
**Settings → Import**:

- **CSV** with a header row. Recognised columns: `name, kind, quantity,
  unit, category, tags` (`;`-separated), `location` (`Kitchen / Pantry`
  paths are created if missing), `code, purchasePrice, purchaseDate,
  expiryDate, warrantyExpires, lowStockThreshold, notes`.
- **JSON** in the documented item shape (see API.md §10).

Import validates every row and reports what happened:
"Imported 42, skipped 3 duplicates, 1 error (row 7: quantity is not a
number)". Duplicates — same name in the same location, or the same code —
are skipped, never silently merged. **Export first** before a big import,
so you can always roll back.

### 12.2 Export and backup

**Settings → Export** downloads your whole household as one JSON file
(credentials are never included). That file is your backup and your
migration path: import it into any HearthKeep install to recreate the
household. Server operators should also back up the data file itself —
see SELF_HOSTING.md §6.

---

## 13. Household admin

Admins manage the household under **Settings**:

- **Users** — add members/viewers, change roles, reset passwords, remove
  people who've moved out. (The last admin can't be deleted or demoted —
  HearthKeep refuses to lock the household out.)
- **API tokens** — create tokens for the CLI and automations. A token is
  shown once at creation; store it safely, revoke it if it leaks. Tokens
  act with your role.
- **Audit log** — every meaningful change, who did it, and when:
  "Ayesha moved Cordless drill to Garage shelf". Append-only; nobody can
  rewrite history through the app.

---

## 14. CLI and automation

Prefer a terminal, or want Home Assistant / scripts to talk to your
pantry? Create an API token (§13), then:

```bash
export HEARTHKEEP_URL=http://localhost:4173
export HEARTHKEEP_TOKEN=hk_live_…

hearthkeep alerts            # what needs attention
hearthkeep shopping          # the current list
hearthkeep search drill      # where is it?
hearthkeep consume <id> 0.5  # used 0.5 of it
hearthkeep export > backup.json
```

Full command list: `hearthkeep --help`. Full API: API.md.

---

## 15. Habits that make HearthKeep work

1. **Catalogue in passes, not marathons.** One room per weekend. Start
   with high-value possessions and the pantry staples you rebuy.
2. **Set the two magic fields** on consumables: expiry date and low-stock
   threshold. Alerts and auto-shopping are only as good as these.
3. **Consume as you go.** Two taps when you finish the milk keeps stock,
   shopping, and waste stats truthful.
4. **Check the digest weekly.** Expiries, warranties, maintenance, loans —
   five minutes prevents most household "surprises".
5. **Lend through the register.** Future you says thanks.
6. **Back up.** One file, copied somewhere safe, on a schedule.

---

## 16. FAQ

**Is my data sent anywhere?**
No. HearthKeep has no telemetry, no accounts with us, no cloud. Your data
lives in one JSON file on your server. The demo runs entirely in your
browser.

**Can I use it on my phone?**
Yes — install the PWA (§1.1). It works on your home network and, if your
server is reachable via VPN/reverse proxy, from anywhere.

**HomeBox for stuff, Grocy for food — why switch?**
One login, one search, one backup, and features that cross the boundary:
shopping from pantry stock, value across everything you own, alerts for
expiry *and* warranties in one feed. Import your existing data via CSV/JSON.

**What if the server dies?**
Restore the data file (or an export) onto any new install — see
SELF_HOSTING.md §6. Keep an off-device backup.

**Can two households share one server?**
One server is one household (with many users). Run a second container for
a second home; it's tiny.

**I made a mess importing. Help?**
Restore your pre-import export, fix the CSV, import again. Duplicate
detection means re-importing the same file is safe — already-present items
are skipped.
