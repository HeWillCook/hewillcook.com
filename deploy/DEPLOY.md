# Deploying hewillcook.com & Setting Up Professional Email

This site compiles to plain static files in `dist/`. Once one deploy target below is wired up, publishing a new essay from your Mac is always:

```sh
cook publish
```

---

## 1. Domain & DNS (`hewillcook.com`)

1. Register **`hewillcook.com`** on **Cloudflare Registrar** (at-cost pricing, zero renewal markup) or Porkbun with Cloudflare DNS.
2. Keep Cloudflare DNS as the single place where web + email records live.

## 2. Professional Email (`will@hewillcook.com`)

Do **not** self-host outbound SMTP — residential IPs land in spam. Use **Fastmail** ($5/mo, cleanest iOS/Mac/webmail + unlimited aliases) or **Migadu** ($19/yr, micro plan):

- Primary inbox: **`will@hewillcook.com`** (reply-to, resume, GitHub commits, newsletters)
- Public alias: **`hello@hewillcook.com`** (website contact, speaking, inquiries)
- Ops alias: **`ops@hewillcook.com`** (server alerts, Proxmox/Oven notifications)

Add the MX, SPF (`v=spf1 ...`), DKIM (`CNAME` / `TXT`), and DMARC (`v=DMARC1; p=quarantine; rua=mailto:ops@hewillcook.com`) records your provider gives you in Cloudflare DNS.

Paste `cookos/brand/templates/email-signature.html` into your mail client signature once `https://hewillcook.com/email-mark-128.png` is live.

---

## 3. Deploy Option A — Self-Hosted on **Oven** (CookOS Home Server)

When your Proxmox **Oven** VM/LXC is ready:

1. Install Caddy and `cloudflared` on Oven:
   ```sh
   sudo apt update && sudo apt install -y caddy rsync
   sudo mkdir -p /var/www/hewillcook
   sudo chown "$USER:$USER" /var/www/hewillcook
   ```
2. Copy `deploy/Caddyfile` to `/etc/caddy/Caddyfile` and reload Caddy:
   ```sh
   sudo systemctl enable --now caddy && sudo systemctl reload caddy
   ```
3. Point a Cloudflare Tunnel (`cloudflared`) from `hewillcook.com` and `www.hewillcook.com` to `http://localhost:8080` (no open router ports, automatic TLS).
4. Add `Host oven` to `~/.ssh/config` on your Mac (over Tailscale):
   ```sshconfig
   Host oven
     HostName 100.x.y.z
     User willcook
   ```
5. From anywhere on your Mac, run:
   ```sh
   cook publish
   ```
   `cook publish` automatically detects `Host oven`, builds `dist/`, and `rsync`s only changed files to `oven:/var/www/hewillcook/` in ~2 seconds.

---

## 4. Deploy Option B: Cloudflare (in use until Oven is built)

The site is served as static files by a Cloudflare Worker, set up in `deploy/cloudflare/`. `cloudflare.config.ts` sets its name and the `hewillcook.com` and `www` custom domains, which Cloudflare creates DNS records for on deploy. The two videos go through `video.ts`, because Safari only plays a video it can ask for in parts and Cloudflare's file hosting always sends the whole file.

1. Sign in once on your Mac:
   ```sh
   npx cf auth login
   ```
2. Publish:
   ```sh
   cook publish
   ```

To move to Oven later, set up Option A and remove the custom domains from the Worker.

---

## 5. The Building page

`/building/` needs no redeploy to stay current. `usage-dash` on the Mac pushes aggregate numbers to the `usage-data` branch of this repo about hourly when they change, and the page reads that file in the browser. Which projects may be named is set in two places that must agree: `publish.projects` in `~/.config/usage-dash/config.json` and `PROJECTS` in `src/data/usage.ts`.
