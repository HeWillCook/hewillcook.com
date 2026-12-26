# hewillcook.com

Personal site and portfolio for Will Cook, modeled on the CookOS tiled workspace workflow.

## Two Ways In

**Flat site**:
The site as plain pages at their normal addresses (`/`, `/projects/`, `/blog/…`). It is what everyone sees first and what every link should point to.
_Avoid_: Lite version, simple mode, reader

**Floor**:
What the flat pages stand on: a field of keys, drawn live. It starts dark and grey and gets its color from the lights. A computer that can't draw it smoothly gets a softer one, and then a plain page.
_Avoid_: Background, grid

**Lights**:
The five glowing dots, one color per side of the cube. They bring the floor to life, one rests on the timeline, and they end up in the net. They carry on from one page to the next.
_Avoid_: Orbs, dots, particles

**Glass**:
The frosted plates that hold everything there is to read on the floor.
_Avoid_: Card, panel

**Daylight**:
How far down Home has been lit so far. It follows you down the page and stays, also after going Back.

**Timeline**:
Will's story on Home, as marks on a line across the page. Pointing at a mark, or tapping it, shows what happened. The text is in `src/data/life.ts`.
_Avoid_: Story section, about

**Net**:
The cube unfolded into six squares, at the end of Home and nowhere else.
_Avoid_: Cross, footer nav

**Fold up / Lay flat**:
Going from the flat site to the cube, and back. The cube lives under `/cube/` at the same path, so `/projects/xv6/` folds up to `/cube/projects/xv6/`. The first fold plays the opening, and ends on the page you came from.
_Avoid_: Enter, exit, launch 3D

**Opening**:
The film that plays on the first fold: the net folds on the kitchen counter, grows out of hand, and blows the kitchen apart to leave the cube in orbit. Phones and visitors who save data get the short fold in space instead.
_Avoid_: Intro, splash

## Navigation & Layout

**Workspace**:
One of the five top-level views in the top floor-plan bar (`Home`, `Projects`, `Blog`, `Building`, `About`).
_Avoid_: Space, room, tab

**Pane**:
A tiled region inside a workspace that can be focused with `H J K L` and opened or filled.
_Avoid_: Card (when referring to layout regions), window (reserve "window" for macOS apps on The Counter)

**Open**:
The `↵` action that enters a project detail page or opens a post from the archive.
_Avoid_: Expand (for `↵` actions)

**Fill**:
The `F` action that toggles a pane to fill the active workspace.
_Avoid_: Zoom (that now means the cube), focus reader, expand, maximize

**Cube**:
The whole site as one object in orbit. Each workspace is a side, and changing workspace turns it.
_Avoid_: Box, scene

**Side**:
One face of the cube: Home front, Projects right, Blog back, Building left, About top. The sixth is the **underside**, which is hidden and holds the machine.
_Avoid_: Face, wall

**Zoom out / Zoom in**:
The `Z` action, the header button, or a scroll or pinch. Out shows the whole cube; in fills the window with one side.
_Avoid_: Overview, exit, enter

## Sections & Content

**Blog**:
Workspace 3 (`/blog/`), holding all published written pieces alongside the post list and companion visual.
_Avoid_: Writing (as a section label), journal

**Post**:
An individual published piece on the Blog, whether a short build note or a longer technical writeup.
_Avoid_: Essay, article

**Building**:
Workspace 4 (`/building/`), showing live AI tool usage, token breakdowns by model, and currently active projects.
_Avoid_: Activity, now, telemetry tab

**Comments**:
One section for the whole site, on the flat Home page. I read each comment before it shows.
_Avoid_: Guestbook, replies

**Bug Hunt**:
The `:hunt` Vim-motion mini-game. It breaks the site's own text (an extra word, an unfilled value, a stray tag that ruins what follows) and guides visitors across workspaces, project pages and posts to delete each bug, which repairs the page. It has its own generated score, which gains a layer with every bug deleted.
_Avoid_: Terminal game, easter egg mode

**Pepper**:
Will's dog, a real-time 3D model who paddles around the cube in a space helmet. Clicking her starts a Bug Hunt.
_Avoid_: Cat, mascot

## CookOS Infrastructure

**The Counter**:
Will’s daily MacBook Air running AeroSpace, Raycast (Caps Lock Hyper key), Ghostty, tmux, Neovim, and the native SwiftUI Workspace Bar / Control Center.
_Avoid_: Laptop host, local box

**The Kitchen**:
The always-on Proxmox home server, live since December 25, 2026. It is divided into `Oven` (coding agents), `Stove` (classes and Docker) and `Pantry` (files and backups), with the `Freezer`, a second drive, for copies. Public sites run on Cloudflare.
_Avoid_: Homelab, remote server
