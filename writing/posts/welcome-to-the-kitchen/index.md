---
title: "Welcome to the Kitchen"
description: "What CookOS is, what runs where, and what I plan to write about here."
pubDate: 2026-12-25
tag: CookOS
draft: false
---

Everything I do tends to end up on one laptop. The disk fills up, the battery drains, and the things I make get scattered across sites I don't control.

**CookOS** is my answer to that. It splits my computing in two. *The Counter* is my MacBook Air, which I keep fast and uncluttered. *The Kitchen* is a small Proxmox server that stays on all the time and takes the heavy work: coding agents, containers, and storage.

The Counter came first. The Kitchen went live on Christmas Day.

## The Counter

My Mac has nine numbered workspaces, and each one has a job: development, web, terminal, notes, school, and so on. A small Swift app in the menu bar shows which one I'm in. Clicking it opens the Control Center, which draws every workspace as a floor plan, with each window where it sits on screen.

![[control-center.png|The CookOS Control Center, showing nine workspaces as small floor plans above a line of disk and memory health]]
*The Control Center. The red outline is the workspace I'm in.*

Caps Lock runs most of it. I hold it and press a number to change workspace, H, J, K or L to move between windows, or V to record a voice note. The window manager, tmux, Neovim and the file browser all have shortcuts of their own, which is a lot to remember. So Caps Lock + / opens a keyboard with the keys I can press lit up.

![[shortcut-keyboard.png|A drawing of a MacBook Air keyboard with the Caps Lock shortcuts lit up and labeled]]
*Holding Option or Control switches the picture to those shortcuts.*

Everything else goes through one command. `cook setup` links my configuration files on a new machine, `cook status` tells me if anything needs attention, and `cook publish` puts this site online.

I use coding agents for a lot of this work. The [Building page](/building/) shows what I've been working on and which models I used, and my laptop keeps it up to date.

## The Kitchen

The server is divided into parts with names to match. The Oven runs coding agents. The Stove is my own Linux machine, for classes and Docker. The Pantry holds files and backups, and the Freezer is a second drive with a copy of what matters. The laptop stays light, and long jobs keep running after I close the lid.

Agents have the Oven to themselves and can't reach the rest of the house. When one of them needs a graphics card, it sends the job to the Grill, my gaming PC.

The [CookOS page](/projects/cookos/) has more, and five orders for you to send to the right station.

Cloudflare serves this site. The whole thing is static files, so a power cut at home takes nothing down.

## How this site works

Every post is a Markdown file in its own folder. I write in Obsidian, and a screenshot I paste in lands beside the text. The site is built with Astro, which understands Obsidian's image links and shrinks the pictures. The screenshots above are ordinary Obsidian embeds.

Publishing a new post looks like this:

```sh
cook new-post "Why I Own My Stack"
# write in Obsidian, set draft: false
cook publish
```

## What to expect here

I plan to write about systems, personal tooling, self-hosting, and ideas I'm working through at Georgia Tech. To follow along, there's an [RSS feed](/rss.xml), or you can email me at [will@hewillcook.com](mailto:will@hewillcook.com).
