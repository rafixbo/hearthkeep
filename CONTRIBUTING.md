# Contributing to HearthKeep

Thanks for helping households remember where everything is.

## Quick start

```bash
git clone https://github.com/rafixbo/hearthkeep.git
cd hearthkeep
npm test          # 60 tests, no install step (zero dependencies)
npm run lint
npm start         # http://localhost:4173  (admin / hearthkeep on first run)
```

## Ground rules

- **Zero runtime dependencies** is a feature. Prefer Node built-ins; a new dependency needs a strong reason in the PR description.
- English only in code, comments and docs.
- Pure logic belongs in `src/domain.js` with unit tests; HTTP concerns stay in `src/server.js`; the PWA lives in `public/`.
- Every behaviour change needs a test. Run `npm test` and `npm run lint` before pushing.
- Never commit real household data, tokens or `.env` files. The seed data is fictional.

## Good first contributions

- New recipe templates for pantry suggestions.
- Importers (Homebox / Grocy CSV shapes).
- Translations of the UI strings.
- Accessibility improvements in `public/`.

## Pull requests

Keep PRs focused, describe the user-visible change, and include test output. By contributing you agree your work is licensed under the MIT license.
