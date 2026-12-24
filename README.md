# hewillcook.com

Personal site and blog for **Will Cook** (`@HeWillCook`), styled with the **Precision Forge** visual identity and built with [Astro](https://astro.build).

## Writing in Obsidian

Open **`~/Developer/hewillcook/writing`** as an Obsidian vault (already pre-configured with the 1:1 Precision Forge CSS theme and relative image attachments).

- `writing/ideas/` — Essay backlog & raw notes (never published)
- `writing/drafts/` — Works in progress (never published)
- `writing/posts/` — Published & staged essays (only this folder builds into the site)
- `writing/_templates/` — Obsidian templates

### Everyday Workflow

1. Start a new post:
   ```sh
   cook new-post "My Essay Title"
   ```
   Creates `writing/posts/my-essay-title/index.md` and opens it in Obsidian.
2. **Embed images** by pasting or dropping them right into the note. Both `![Alt](./shot.png)` and Obsidian's `![[shot.png|Alt text]]` optimize into WebP automatically.
3. **Preview locally:** `npm run dev`
4. **Publish live** after setting `draft: false`:
   ```sh
   cook publish
   ```
   (or **Cook: Publish** from Raycast).

## The two halves

Every page exists twice, from the same content: a plain flat page at its normal address, and a side of the 3D cube under `/cube/`. Search engines and shared links always get the flat one. Comments and the live commit count come from a separate Worker in [`api/`](./api/README.md). See [`GLOSSARY.md`](./GLOSSARY.md) for what things are called.

## Hosting & Deployment

See [`deploy/DEPLOY.md`](./deploy/DEPLOY.md) for domain, email (`will@hewillcook.com`), Oven Caddy + Cloudflare Tunnel, and optional Cloudflare Pages setup.
