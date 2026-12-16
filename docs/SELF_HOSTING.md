# HearthKeep — Self-Hosting Guide

HearthKeep is designed to be the easiest server in your house: one process,
zero runtime dependencies, one JSON data file. This guide covers Docker
(recommended), plain Node, configuration, backups, reverse proxies, and
upgrades.

---

## 1. Requirements

| Route | Requirement |
|---|---|
| Docker (recommended) | Docker Engine + Docker Compose v2, any OS/arch (amd64/arm64) |
| Plain Node | Node.js **20 or newer** — nothing else. No `npm install`, no database server |
| Hardware | Anything: a Raspberry Pi, an old laptop, a NAS, a small VPS. ~50 MB RAM idle |
| Storage | A few MB for the app; your data file grows with your inventory (kilobytes to a few MB) |

---

## 2. Option A — Docker Compose (recommended)

Create a folder for HearthKeep and save this as `docker-compose.yml`:

```yaml
services:
  hearthkeep:
    image: ghcr.io/rafixbo/hearthkeep:latest
    container_name: hearthkeep
    restart: unless-stopped
    ports:
      - "4173:4173"
    environment:
      PORT: "4173"
      HOST: "0.0.0.0"
      DATA_FILE: "/data/hearthkeep.json"
      ADMIN_USER: "admin"
      ADMIN_PASSWORD: "change-this-immediately"
      SESSION_TTL_HOURS: "168"
    volumes:
      - ./data:/data
```

Then:

```bash
docker compose up -d
docker compose logs -f   # watch for the "listening" line
```

Open <http://localhost:4173> (or `http://<your-server-ip>:4173` on your LAN)
and log in with `ADMIN_USER` / `ADMIN_PASSWORD`.

> **Change `ADMIN_PASSWORD` before first start.** It is only used to create
> the initial admin account on first run; afterwards, change the password
> in Settings and the env var is ignored. Never expose the default
> credentials to a network you don't trust.

The `./data` folder next to your compose file holds `hearthkeep.json` —
your entire household inventory. Back that folder up (see §6).

### Updating the image

```bash
docker compose pull
docker compose up -d
```

Your data volume is untouched by updates. Pin a version tag instead of
`latest` if you prefer controlled upgrades (e.g.
`ghcr.io/rafixbo/hearthkeep:1.0.0`).

---

## 3. Option B — Plain Node (no Docker)

```bash
git clone https://github.com/rafixbo/hearthkeep.git
cd hearthkeep
ADMIN_USER=admin ADMIN_PASSWORD='change-this-immediately' node src/server.js
```

That's it. There is no install or build step — HearthKeep has zero runtime
dependencies. Open <http://localhost:4173>.

For a permanent install, run it under your init system. Example systemd
unit (`/etc/systemd/system/hearthkeep.service`):

```ini
[Unit]
Description=HearthKeep home OS
After=network.target

[Service]
Type=simple
User=hearthkeep
WorkingDirectory=/opt/hearthkeep
Environment=PORT=4173
Environment=HOST=0.0.0.0
Environment=DATA_FILE=/var/lib/hearthkeep/hearthkeep.json
Environment=ADMIN_USER=admin
Environment=ADMIN_PASSWORD=change-this-immediately
ExecStart=/usr/bin/node src/server.js
Restart=on-failure

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable --now hearthkeep
```

---

## 4. Configuration (environment variables)

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `4173` | TCP port the HTTP server listens on |
| `HOST` | `0.0.0.0` | Bind address. Use `127.0.0.1` to only accept local/reverse-proxy connections |
| `DATA_FILE` | `./data/hearthkeep.json` | Path to the JSON data file. Parent directory is created if needed |
| `ADMIN_USER` | `admin` | Username for the initial admin, created on first run only |
| `ADMIN_PASSWORD` | *(insecure default + loud warning)* | Password for the initial admin, first run only. **Always set this** |
| `SESSION_TTL_HOURS` | `168` (7 days) | How long a login session stays valid |

Notes:

- `ADMIN_USER` / `ADMIN_PASSWORD` are read **only when the data file has no
  users yet**. Changing them later does nothing — manage users in Settings.
- There is deliberately no config file format to learn. Env vars + the data
  file are the whole configuration surface.
- The CLI uses `HEARTHKEEP_URL` and `HEARTHKEEP_TOKEN` (see API.md / the
  user guide); those are client-side, not server config.

---

## 5. First-run checklist

1. Start the server with a strong `ADMIN_PASSWORD`.
2. Log in; open **Settings → Users** and confirm your admin account.
3. Add household members with appropriate roles (`member` for people who
   edit, `viewer` for read-only).
4. Create your locations (home → rooms → containers).
5. Add a few possessions and pantry items; set expiry dates and low-stock
   thresholds so alerts and shopping auto-build have something to work with.
6. Set up a backup (§6) **before** you invest hours cataloguing.
7. If anyone accesses HearthKeep from outside your LAN, put TLS in front
   of it (§7). Do not port-forward plain HTTP to the internet.

---

## 6. Backup and restore

Your entire household — items, locations, users, history — is one file:
`DATA_FILE` (default `./data/hearthkeep.json`).

**Backup** (any of these):

- Copy the file: `cp data/hearthkeep.json backups/hearthkeep-$(date +%F).json`
- In the app: **Settings → Export** downloads a full JSON backup.
- Via API/CLI: `GET /api/export` with an admin/member token.

Automate the copy with cron/systemd-timer/restic/Borg — because writes are
atomic (temp file + rename), copying the file at any moment yields a
consistent snapshot. Never edit the live file by hand while the server runs.

**Restore:**

1. Stop the server (`docker compose down` or `systemctl stop hearthkeep`).
2. Replace the data file with your backup copy.
3. Start the server. Log in with the credentials from the backup's era.

Alternatively, import an export into a fresh install via
**Settings → Import** (JSON) — useful when migrating between hosts.

**Rule of thumb:** if you would be upset to lose the catalogue, keep at
least one backup off the same disk (another machine, a NAS, encrypted cloud
storage). The file contains a list of your valuables — treat backups as
sensitive and encrypt them if they leave your house.

---

## 7. Reverse proxy and TLS

HearthKeep speaks plain HTTP and expects TLS termination in front of it for
anything beyond a trusted LAN. Bind it to localhost (`HOST=127.0.0.1`) and
proxy:

**Caddy** (automatic HTTPS):

```caddyfile
hearthkeep.example.com {
    reverse_proxy 127.0.0.1:4173
}
```

**nginx:**

```nginx
server {
    listen 443 ssl;
    server_name hearthkeep.example.com;
    # ssl_certificate / ssl_certificate_key …

    location / {
        proxy_pass http://127.0.0.1:4173;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
    }
}
```

**Traefik / other proxies:** standard HTTP proxying works; no websockets
are required.

Safer still for a household tool: keep HearthKeep off the public internet
entirely and reach it over your LAN or a VPN (WireGuard, Tailscale). If you
do expose it, TLS + strong passwords + current updates are mandatory — the
database is, by design, a list of everything valuable in your home.

---

## 8. Upgrading

1. **Back up the data file first.** Always.
2. Docker: `docker compose pull && docker compose up -d`.
   Plain Node: `git pull` (or unpack the new release) and restart.
3. Check `GET /api/health` or the login page footer for the new version.
4. Read the CHANGELOG for any migration notes. Data-file format changes,
   when they happen, are migrated automatically on boot and called out in
   the release notes; the pre-upgrade backup is your way back.

Downgrading across a format migration is not supported — restore the
pre-upgrade backup instead.

---

## 9. Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Port already in use | Another service on 4173 — set `PORT` (and the compose port mapping) to a free port |
| Can't log in with env credentials | `ADMIN_*` only apply on first run; the data file already has users. Use the existing account, or (last resort, data loss) stop the server, move the data file aside, restart to re-bootstrap |
| Data disappeared after Docker update | The volume mapping is missing/wrong; ensure `./data:/data` (or your chosen path) is mounted and `DATA_FILE` points inside it |
| Permission denied writing data | The container/user can't write the data directory; fix ownership (`chown`) on the host folder |
| PWA won't install | PWAs require HTTPS or localhost; use a reverse proxy with TLS (§7) or access via `localhost` |
| Sessions expire too fast/slow | Adjust `SESSION_TTL_HOURS` and restart |
| Health check failing | `curl http://localhost:4173/api/health` — if that fails, check `docker compose logs` / `journalctl -u hearthkeep` |

Still stuck? Open an issue with your install method, HearthKeep version
(`/api/health`), and logs with passwords/tokens removed.
