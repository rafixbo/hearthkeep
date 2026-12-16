# Security policy

## Reporting

Please report vulnerabilities privately via GitHub Security Advisories on this repository instead of opening a public issue. Include reproduction steps and impact.

## Security model

- Passwords are hashed with scrypt (per-user salt); sessions and API tokens are stored only as SHA-256 hashes.
- Session cookies are HttpOnly + SameSite=Lax. Put HearthKeep behind HTTPS (reverse proxy) before exposing it beyond your LAN.
- Roles: `admin` (users + everything), `member` (read/write), `viewer` (read-only).
- Exports never include password hashes, sessions or tokens.
- The default seeded password (`hearthkeep`) exists only for first-run convenience — set `ADMIN_PASSWORD` before first start, or change it immediately.
- Data is a single JSON file written atomically; back it up like any other household record.

## Supported versions

Only the latest release receives security fixes.
