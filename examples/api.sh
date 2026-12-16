#!/usr/bin/env bash
# HearthKeep API examples. Create a token in Settings first.
BASE="${HEARTHKEEP_URL:-http://localhost:4173}"
TOKEN="${HEARTHKEEP_TOKEN:?set HEARTHKEEP_TOKEN}"
curl -s "$BASE/api/health"
curl -s -H "Authorization: Bearer $TOKEN" "$BASE/api/alerts"
curl -s -H "Authorization: Bearer $TOKEN" "$BASE/api/analytics"
curl -s -X POST -H "Authorization: Bearer $TOKEN" -H 'Content-Type: application/json' \
  -d '{"name":"Coffee Beans","kind":"consumable","quantity":2,"unit":"bag","minQuantity":1}' \
  "$BASE/api/items"
