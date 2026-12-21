# HeWillCook · Writing Vault

This folder (`~/Developer/hewillcook/writing`) is your writing workspace for **hewillcook.com**. It uses the exact same **Precision Forge** palette and typography as the live site.

## Folder Structure

- **`ideas/`** — Scratchpads, essay seeds, reading notes, outlines. *Never published.*
- **`drafts/`** — Works in progress before they’re ready to go live. *Never published.*
- **`posts/`** — Published (and staged) blog posts. **Only this folder builds onto hewillcook.com.** Each post lives in its own subfolder (`posts/my-essay/index.md`) so screenshots and diagrams stay right beside the essay.
- **`_templates/`** — Obsidian note templates (`New Essay.md`). *Never published.*

## Daily Workflow

1. **Capture an idea** in `ideas/backlog.md` or start rough paragraphs in `drafts/`.
2. **Start a post** from your terminal or Raycast:
   ```sh
   cook new-post "My Essay Title"
   ```
   (Creates `posts/my-essay-title/index.md` with `draft: true` and opens it here.)
3. **Add images effortlessly:** paste or drag screenshots right into the note. Both `![Alt](./shot.png)` and Obsidian's `![[shot.png|Alt text]]` optimize into WebP automatically. Put `*Caption text*` on the next line for a centered caption.
4. **Publish live:** change `draft: false` in the top Properties panel, then run:
   ```sh
   cook publish
   ```
   (or **Cook: Publish** in Raycast).

> [!note] Previewing locally
> Run `cd ~/Developer/hewillcook && npm run dev` anytime to see the full rendered site at `http://localhost:4321`.
