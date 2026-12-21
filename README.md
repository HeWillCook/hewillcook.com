# hewillcook.com

Personal site and blog for **Will Cook** (`@HeWillCook`), styled with the **Precision Forge** visual identity and built with [Astro](https://astro.build).

## Writing in Obsidian

Open `src/content/writing` as an Obsidian vault (it is already pre-configured with the 1:1 Precision Forge CSS theme and image settings).

1. Start a new post:
   ```sh
   cook new-post "My Essay Title"
   ```
   This creates `src/content/writing/my-essay-title/index.md` and opens it in Obsidian.
2. **Embed images** by pasting or dropping them right into the post in Obsidian. Both standard Markdown (`![Alt](./shot.png)`) and Obsidian wikilinks (`![[shot.png]]` or `![[shot.png|Alt text]]`) are automatically optimized into responsive WebP/PNG assets on build. Add `*Caption text*` on the line right after an image for a centered mono caption.
3. **Preview locally** anytime:
   ```sh
   npm run dev
   ```
4. **Publish live** when you flip `draft: false`:
   ```sh
   cook publish
   ```
   (or run **Cook: Publish** from Raycast).

## Hosting & Deployment

See [`deploy/DEPLOY.md`](./deploy/DEPLOY.md) for the domain, email (`will@hewillcook.com`), Oven Caddy + Cloudflare Tunnel, and optional Cloudflare Pages setup.
