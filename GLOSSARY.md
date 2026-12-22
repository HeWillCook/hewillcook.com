# hewillcook.com

Personal site and portfolio for Will Cook, modeled on the CookOS tiled workspace workflow.

## Navigation & Layout

**Workspace**:
One of the five top-level views in the top floor-plan bar (`Home`, `Projects`, `Blog`, `Building`, `About`).
_Avoid_: Space, room, tab

**Pane**:
A tiled region inside a workspace that can be focused with `H J K L` and opened or zoomed.
_Avoid_: Card (when referring to layout regions), window (reserve "window" for macOS apps on The Counter)

**Open**:
The `↵` action that enters a project detail page or opens a post from the archive.
_Avoid_: Expand (for `↵` actions)

**Zoom**:
The `F` action that toggles a pane to fill the active workspace, mirroring tmux pane zoom.
_Avoid_: Focus reader, expand, maximize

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

**Bug Hunt**:
The `:hunt` Vim-motion mini-game that guides visitors across workspaces, project pages, and posts to squash highlighted words.
_Avoid_: Terminal game, easter egg mode

## CookOS Infrastructure

**The Counter**:
Will’s daily MacBook Air running AeroSpace, Raycast (Caps Lock Hyper key), Ghostty, tmux, Neovim, and the native SwiftUI Workspace Bar / Control Center.
_Avoid_: Laptop host, local box

**The Kitchen**:
The planned always-on Proxmox home server divided into `Stove` (development), `Oven` (public hosting), and `Pantry` (storage).
_Avoid_: Homelab, remote server
