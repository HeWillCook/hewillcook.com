# Deploying hewillcook.com & Setting Up Professional Email

This site compiles to plain static files in `dist/`. Publishing a new essay from your Mac is always:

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
- Ops alias: **`ops@hewillcook.com`** (server alerts, Proxmox notifications)

Add the MX, SPF (`v=spf1 ...`), DKIM (`CNAME` / `TXT`), and DMARC (`v=DMARC1; p=quarantine; rua=mailto:ops@hewillcook.com`) records your provider gives you in Cloudflare DNS.

Paste `cookos/brand/templates/email-signature.html` into your mail client signature once `https://hewillcook.com/email-mark-128.png` is live.

---

## 3. Cloudflare

The site is served as static files by a Cloudflare Worker, set up in `deploy/cloudflare/`. `cloudflare.config.ts` sets its name and the `hewillcook.com` and `www` custom domains, which Cloudflare creates DNS records for on deploy. The two videos go through `video.ts`, because Safari only plays a video it can ask for in parts and Cloudflare's file hosting always sends the whole file.

1. Sign in once on your Mac:
   ```sh
   npx cf auth login
   ```
2. Publish:
   ```sh
   cook publish
   ```

The site is plain files, so it can move to another host without a rewrite. Other small sites go up with `cook site` from CookOS.

---

## 4. The Building page

`/building/` needs no redeploy to stay current. `usage-dash` on the Mac pushes aggregate numbers to the `usage-data` branch of this repo about hourly when they change, and the page reads that file in the browser. Which projects may be named is set in two places that must agree: `publish.projects` in `~/.config/usage-dash/config.json` and `PROJECTS` in `src/data/usage.ts`.
