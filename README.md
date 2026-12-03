# zenithlane-web

The website of [Zenithlane](https://zenithlane.at), a top-down space game in development.
A static one-pager (no build step, no frameworks, no tracking) served by nginx in its own container.

```
site/                 the website (index.html in English, de.html in German at /de, imprint/privacy/credits.html, styles.css, main.js, 404.html, assets/)
tools/videos.py       copies the YouTube playlist into the site at build time
docker/               nginx config and security headers baked into the image
Dockerfile            nginx-unprivileged + site, port 8080, /healthz
deploy/               what runs on aqua: compose file, deploy script, Caddy snippet
.github/workflows/    build, smoke test and deploy on every push to main
```

## Privacy and legal pages

`/imprint`, `/privacy` and `/credits` (German first, English translation below; served from `site/<name>.html`).
The privacy policy describes what really happens, so keep these in sync with it:

- no cookies, no browser storage, no external requests (fonts, video, scripts all self-hosted);
- no access logs: nginx has `access_log off`, Caddy has no `log` directive for the site;
- Caddy's error log can hold client IPs and rotates at 3 × 10 MB (`logging` on the caddy service in
  `/home/streamator/docker-compose.yml`, Caddy pinned to `caddy:2.10.2-alpine`);
- hosting Hetzner (Helsinki), email via Microsoft 365;
- YouTube only as plain links; the devlog list's thumbnails are copies served from this site.

## Devlog videos

The Devlog section lists the YouTube playlist `PLdDxsyLXzZHs`. `tools/videos.py` (yt-dlp + Pillow) writes
`site/videos.json` and `site/assets/videos/<id>.webp` at build time (both git-ignored); `main.js` renders them, newest
first. CI runs it on every build and once a day (05:17 UTC), deploying the daily run only if the list changed, so a new
video shows up within a day; run the workflow by hand for sooner. If YouTube can't be reached, a push build keeps the live
site's list (`--from-live`). Titles shaped `NNN: Zenithlane - Title` become "Devlog NNN" and "Title".
Locally: `python3 tools/videos.py` before `docker build`.

Adding analytics, embeds, forms, a newsletter or anything that stores data means updating `/privacy` first (and maybe a
consent mechanism).

## Languages

`index.html` (English, `/`) and `de.html` (German, `/de`) share the same markup: change both together. They point to
each other (`hreflang`, the EN/DE switch in the nav), and `main.js` picks its few strings by `<html lang>`. The legal
pages hold both languages on one page, German first as the binding version.

## Local preview

```bash
docker build -t zenithlane-web:local .
docker run --rm -p 8080:8080 zenithlane-web:local     # http://localhost:8080
```

Or without Docker: `python3 -m http.server -d site 8080`.

Assets come from the game repository (`docs/marketing/`, `docs/ui-screenshots/`), converted to WebP; the teaser videos are
re-encoded (H.264 CRF 26, faststart). HTML, CSS and JS are revalidated on every visit; `/assets/` is cached for a week, so
give a changed asset a new file name.

## Deployment

Push to `main` → GitHub Actions builds the image, smoke-tests it (every asset the page references must load), and streams
it over SSH to aqua (`docker save | gzip`), no registry involved. Pull requests only build and test.

On aqua:

| What | Where |
|---|---|
| Compose project `zenithlane-web`, container `zenithlane-web` on the `streamator_edge` network | `/opt/zenithlane-web/docker-compose.yml` |
| Deploy script (loads the image, switches `TAG` in `.env`, waits for healthy, rolls back otherwise, keeps 3 images) | `/opt/zenithlane-web/deploy.sh` |
| History of deployed commits | `/opt/zenithlane-web/deployments.log` |
| Deploy user, in the `docker` group; its only key runs `deploy.sh` (forced command, `restrict`) | `deploy-zenithlane` |
| Caddy site block (Caddy runs in the streamator stack) | `/home/streamator/caddy/Caddyfile`, see `deploy/Caddyfile.snippet` |

GitHub settings (environment `production`):

| Name | Kind | Value |
|---|---|---|
| `DEPLOY_SSH_KEY` | secret | private ed25519 key of `deploy-zenithlane` |
| `DEPLOY_KNOWN_HOSTS` | secret | aqua's host keys (`ssh-keyscan 157.180.43.174`) |
| `DEPLOY_TARGET` | variable | `deploy-zenithlane@157.180.43.174` |

Manual deploy from a workstation (with the deploy key):

```bash
sha=$(git rev-parse HEAD)
docker build -t zenithlane-web:$sha . && docker save zenithlane-web:$sha | gzip -1 \
  | ssh -i <deploy-key> deploy-zenithlane@157.180.43.174 deploy $sha
```

Roll back by hand (as root on aqua): `cd /opt/zenithlane-web && cat deployments.log`, set `TAG=<sha>` in `.env` to an
image that is still there (`docker image ls zenithlane-web`), then `docker compose up -d`. Or re-run an older workflow run.

Changes to `deploy/docker-compose.yml` or `deploy/deploy.sh` are not deployed by CI (the deploy key can't write them):
copy them to `/opt/zenithlane-web/` as root.

## DNS

Zone at helloly (ns1–4.helloly.com, edited in the helloly client area, "DNS-Verwaltung" → Zone Editor):

| Record | Value | Why |
|---|---|---|
| `@`, `www` A | `157.180.43.174` | aqua |
| `@` TXT | `v=spf1 -all` | the domain sends no mail |
| `_dmarc` TXT | `v=DMARC1; p=reject; adkim=s; aspf=s` | reject spoofed mail |
| `*._domainkey` TXT | `v=DKIM1; p=` | no valid DKIM keys |
| `@` CAA | `0 issue "letsencrypt.org"`, `0 issue "sectigo.com"`, `0 issuewild ";"`, `0 iodef "mailto:itedvo@itedvo.eu"` | only Caddy's CAs (Let's Encrypt, ZeroSSL) |

Not set: AAAA (aqua's firewalld blocks http/https over IPv6; add `@`/`www` AAAA `2a01:4f9:c010:d54e::1` once it
allows them), DNSSEC (helloly offers no option), MX. If the domain ever sends mail, replace SPF/DMARC/DKIM first.

The container joins `streamator_edge`, the Caddy stack's network. If that stack is taken down with `docker compose down`,
Docker can't remove the network while this container is attached; stop this one first (`docker compose -f
/opt/zenithlane-web/docker-compose.yml down`), then bring it back up after the streamator stack.
