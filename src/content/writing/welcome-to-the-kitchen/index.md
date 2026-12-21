---
title: "Welcome to the Kitchen"
description: "Why I'm building a lightweight Mac workflow, an always-on home server, and a quiet place to write in public."
pubDate: 2026-12-21
tag: CookOS
draft: false
---

Most modern computing setups drift toward the same failure mode: everything lives on one laptop until the fan runs constantly, the disk fills up, and your public work is scattered across half a dozen platforms you don't control.

**CookOS** is my answer to that — a clear split between *The Counter* (my MacBook Air, kept fast and uncluttered) and *The Kitchen* (an always-on Proxmox server that owns heavy compute, storage, and public web hosting).

> Keep the counter clean. Let the kitchen handle the heat.

## How this site works

Every essay here lives as a plain Markdown folder right inside `src/content/writing/`. When I paste a screenshot or diagram into Obsidian, it lands beside the post and renders identically in Obsidian and on the live site:

![[terrace-card.png|Precision Forge visual identity — Stepped Steel Terraces and the D3.0 mark]]
*Embedded directly via Obsidian image syntax (`![[terrace-card.png]]`) and optimized automatically at build time.*

Publishing a new post takes a single command from anywhere on the Mac:

```sh
cook new-post "Why I Own My Stack"
# write in Obsidian, set draft: false
cook publish
```

## What to expect here

I plan to write regularly about systems architecture, personal tooling, self-hosting, and ideas I'm working through at Georgia Tech. If you want to follow along without an algorithm in the middle, grab the [RSS feed](/rss.xml) or email me at [will@hewillcook.com](mailto:will@hewillcook.com).
