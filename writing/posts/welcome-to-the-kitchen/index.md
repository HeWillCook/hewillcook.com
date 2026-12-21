---
title: "Welcome to the Kitchen"
description: "What CookOS is, which half of it works today, and what I plan to write about here."
pubDate: 2026-12-25
tag: CookOS
draft: false
---

Left alone, everything ends up on one laptop. The disk fills up, the battery drains, and your public work gets scattered across half a dozen platforms you don't control.

**CookOS** is my answer to that. It splits my computing in two. *The Counter* is my MacBook Air, which I keep fast and uncluttered. *The Kitchen* will be a Proxmox server that stays on all the time and takes the heavy work: containers, builds, storage, and hosting for what I put online.

> Keep the counter clean. Let the kitchen handle the heat.

The Counter works today. The Kitchen is next.

## The Counter

My Mac has nine numbered workspaces, and each one has a job: development, web, terminal, notes, school, and so on. A small Swift app in the menu bar shows which one I'm in. Clicking it opens the Control Center, which draws every workspace as a floor plan, with each window where it sits on screen.

![[control-center.png|The CookOS Control Center, showing nine workspaces as small floor plans above a line of disk and memory health]]
*The Control Center. The red outline is the workspace I'm in.*

Caps Lock runs most of it. I hold it and press a number to change workspace, H, J, K or L to move between windows, or V to record a voice note. The window manager, tmux, Neovim and the file browser all have shortcuts of their own, which is a lot to remember. So Caps Lock and / opens a keyboard with the keys I can press lit up.

![[shortcut-keyboard.png|A drawing of a MacBook Air keyboard with the Caps Lock shortcuts lit up and labeled]]
*Holding Option or Control switches the picture to those shortcuts.*

Everything else goes through one command. `cook setup` links my configuration files on a new machine, `cook status` tells me if anything needs attention, and `cook publish` puts this site online.

I use coding agents for a lot of this work. The [Building page](/building/) shows what I've been working on and which models I used, and my laptop keeps it up to date.

## The Kitchen

The server will be divided into parts with names to match. The Stove is for development, the Oven hosts anything public, and the Pantry is for storage. The laptop can then stay light, and long jobs can keep running after I close the lid.

Until the Oven is ready, Cloudflare serves this site. The whole thing is static files, so it can move without a rewrite.

## How this site works

Every essay is a Markdown file in its own folder. I write in Obsidian, and a screenshot I paste in lands beside the text. The site is built with Astro, which understands Obsidian's image links and shrinks the pictures. The screenshots above are ordinary Obsidian embeds.

Publishing a new post looks like this:

```sh
cook new-post "Why I Own My Stack"
# write in Obsidian, set draft: false
cook publish
```

## What to expect here

I plan to write about systems, personal tooling, self-hosting, and ideas I'm working through at Georgia Tech. If you want to follow along without an algorithm in the middle, grab the [RSS feed](/rss.xml) or email me at [will@hewillcook.com](mailto:will@hewillcook.com).
