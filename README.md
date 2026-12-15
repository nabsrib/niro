<p align="center">
  <img src="public/logo-full.png" alt="Niro logo" width="150">
</p>

<h1 align="center">niro</h1>

<p align="center">
  <strong>An open, Miro-style infinite whiteboard: draw, plan and present together in real time.</strong>
</p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-61dafb?logo=react&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white">
  <img alt="Vite" src="https://img.shields.io/badge/Vite-6-646cff?logo=vite&logoColor=white">
  <img alt="Yjs" src="https://img.shields.io/badge/Yjs-CRDT-f5a623">
  <img alt="Node 24" src="https://img.shields.io/badge/Node-24-339933?logo=nodedotjs&logoColor=white">
  <img alt="PRs welcome" src="https://img.shields.io/badge/PRs-welcome-brightgreen">
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/badge/license-MIT-blue"></a>
</p>

<p align="center">
  <a href="#features">Features</a> ·
  <a href="#quick-start">Quick start</a> ·
  <a href="#collaboration-and-accounts">Collaboration</a> ·
  <a href="#keyboard-shortcuts">Shortcuts</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#roadmap">Roadmap</a>
</p>

<p align="center">
  <img src="docs/images/board-overview.png" alt="A niro board with a flowchart, a mind map and a sequence diagram" width="800">
</p>

---

## Table of contents

- [About](#about)
- [Features](#features)
- [Quick start](#quick-start)
- [Collaboration and accounts](#collaboration-and-accounts)
- [Using niro on your phone or another computer](#using-niro-on-your-phone-or-another-computer)
- [Configuration](#configuration)
- [Keyboard shortcuts](#keyboard-shortcuts)
- [How it works](#how-it-works)
- [Project structure](#project-structure)
- [Scripts](#scripts)
- [Where your data lives](#where-your-data-lives)
- [Roadmap](#roadmap)
- [Contributing](#contributing)
- [License](#license)
- [Acknowledgements](#acknowledgements)

## About

niro is an infinite canvas for sticky notes, shapes, images, connectors, freehand drawing, frames and slide decks,
with diagram kits (flowcharts, UML, database, mind maps, org charts, kanban), a templates gallery, task cards,
code blocks, tables, an icon library, embeds and workshop tools (timer, dot voting, private mode, reactions). It is built with React,
TypeScript and Yjs, works fully in the browser on its own (boards are saved locally, no account needed), and a
small optional server adds what makes a whiteboard a team tool:

- **Real-time collaboration**: everyone on a board edits at once, sees each other's cursors, selections and
  typing, and can follow someone's view or bring everyone along while presenting.
- **Accounts and sharing**: sign in, keep boards with your account on every device, share them with people
  as editors or viewers, or open them to anyone with the link, including guests without an account.
- **Offline first**: changes are saved in the browser right away and merge with everyone else's when the
  connection comes back. Edits never overwrite each other.

## Features

### Canvas and getting around

- **Infinite canvas**: wheel to pan, Ctrl/Cmd + wheel or pinch to zoom (5%–800%), right-drag (like Miro),
  Space + drag, middle mouse or the Hand tool to pan; a dotted grid that adapts to the zoom.
- **Toolbar** (left, like Miro's): the everyday tools on a short bar; **More tools** lists every tool with names
  and keys, what is inside each (shapes, pen modes, frame sizes, templates, icons, emoji) and a search box that
  finds any of them; a pin on each tool puts it on the bar (remembered in this browser; Image is pinned at first).
  Clicking the active tool again hides its options.
- **Touch screens**: pinch to zoom, one finger to pan, hold a finger still for the menu, bigger handles and
  buttons, and a bottom toolbar on phones (see "Using niro on your phone").
- **Zoom controls** and fit to content; a **minimap** (button next to them) shows the whole board in small:
  click or drag on it to jump there.
- **Help** (the **?** button in the bottom-right corner, the `?` key, or the right-click menu): a **Guide** with
  a topic for every part of the board (what it is for, how to use it step by step, and a "Try it" button), with a
  topic finder; and **Shortcuts**, every keyboard shortcut (shows Cmd / Option on a Mac).

| More tools: every tool, with search and pins | Help: a guide for every part of the board |
|---|---|
| <img src="docs/images/more-tools.png" alt="The More tools list with tool names, keys and pins" width="400"> | <img src="docs/images/help-guide.png" alt="The help panel's guide topics" width="400"> |

### Items and content

- **Sticky notes and text** (N, T): click to place, or drag to size. **Sticky notes from a list**: paste several
  lines onto the board, or right-click → "Add sticky notes from a list…": one sticky per line in a grid.
- **Images**: paste a picture (Ctrl+V), drop image files on the board, or use the Image button (I). PNG, JPEG,
  GIF and WebP up to 10 MB; resizing keeps the picture's shape. Images work like other items: inside frames they
  move, copy and present with the frame, and they are included in image and JSON exports.
- **Emoji** (J or the toolbar): pick from reactions, status signs, things and arrows; placed in the middle of
  the view, resized like any item (keeps its shape).
- **Link cards** (K, or paste a web address): a card with the page's title, picture and description (looked up
  by the niro server, public addresses only) and its site; ↗ opens it. Edit the title or address from its toolbar.
- **Embeds**: YouTube, Vimeo, Loom, Figma, Google Docs / Sheets / Slides, Spotify and CodePen links play inside
  the board ("Click to use" to interact; drag by the title bar); the toolbar switches between embed and card.
- **Task cards** (D): a title, status (To do / Doing / Done), due date (late ones turn red) and assignee, set from
  the card's toolbar.
- **Code blocks** (B): monospace code with colors for JavaScript, TypeScript, Python, JSON, HTML, CSS, SQL, shell and
  C-like languages; Tab indents.
- **Tables** (U, or paste cells copied from a spreadsheet): a grid you type in. Tab / Enter move between cells
  (Tab in the last cell adds a row); click a selected table's cells to pick them (drag or Shift for a block), then
  type, Delete, copy (Ctrl+C gives spreadsheet-ready text) or paste a block into them. Grips pick a whole row or
  column, + buttons add one, borders drag to resize, rows grow to fit their text. Bold, alignment and color per
  cell, a header row, text size, and insert / move / delete rows and columns from the toolbar or right-click.
  Two people can type in different cells at once. Exports to PNG / SVG / PDF.
- **Icon library** (W): over 200 line icons (general, arrows, people, communication, business, devices, files,
  status, and about 50 architecture icons: server, database, queue, API, load balancer, cache, CDN…). Search,
  categories, recently used; click to place or drag onto the board; recolor, resize, label, connect, swap.
- **Tags** on any item (toolbar tag button): colored chips; the search bar filters the board by tag (the rest fades).
  The tags menu also renames a tag or removes it from every item on the board (one undo step).
- **Comments** (C): click the board to start a thread; a pin marks it. Click a pin to read and reply
  (Ctrl+Enter), resolve / reopen or delete; drag a pin to move it. Pins keep their size at any zoom and move
  with their frame. Viewers can read comments. Type **@** to mention someone: they get a notice and a red dot on
  the pin until they open it.

<p align="center">
  <img src="docs/images/icon-library.png" alt="The icon library with its search box and categories" width="640"><br>
  <em>The icon library (W): search, categories and recently used icons.</em>
</p>

### Shapes, diagrams and templates

- **Shapes** (like Miro): the Rectangle tool (R) opens a shapes flyout: rectangle, rounded rectangle, pill,
  triangle, diamond, parallelogram, hexagon, star, arrow, cylinder, document and speech bubble, all with text
  inside (pill, diamond, parallelogram, document and cylinder are the flowchart shapes); O for an ellipse. Change
  a shape later from its toolbar. Connectors meet a shape's real outline (a diamond's corners, a triangle's sides).
- **Diagram shapes**: **UML class** (name, fields and methods in sections; press Enter twice or type `--` to
  start a new section; the box grows taller while you type rows), **database table** (first line is the
  table name in a coloured header, one column per line), **actor** (stick figure with its name underneath) and
  the UML **start / end states** (a filled dot, a dot in a ring).
- **Sequence diagrams**: **lifelines** (Q; a box, actor or database head with a dashed line down; the dot on its
  right adds the next participant). Drag from a lifeline's line to another for a **message** (it stays level and
  pinned to both lifelines; drag back onto the same line for a message to itself); drag a message up or down to
  move it; its toolbar sets **call / async / reply** and turns on **numbering** (1, 2, 3… top to bottom, kept up
  to date). **Activation bars** (lifeline toolbar; drag, resize by the ends, remove with ×) and **fragments**
  (alt, opt, loop, par, break, critical; sections with dashed lines and a condition per section). A Sequence
  diagram template shows it all.
- **End labels** of a line (UML multiplicity like `1`, `*`) can be dragged to where you want them (double-click
  puts one back).
- **Borders** on rectangles, shapes and ellipses: color, width (or none) and pattern (solid, dashed, dotted).
- **Mind maps and org charts** (M, the toolbar button, or "Start a mind map" on a selected shape): type in the
  central node, then **Tab** adds a child and **Enter** a sibling (Shift+Enter is a new line); an empty new node
  disappears when you press Esc. The map lays itself out: branches on both sides (or only the right, or top-down
  as an org chart, picked in the node's toolbar), each main branch in its own color with curved lines. Fold a
  branch with the – on a node's edge (+N shows how many are hidden); folded nodes stay hidden in exports too.
  Drag a node past its siblings to reorder it, or onto another node to move its branch there; moving the
  central node moves the whole map; deleting a node deletes its branch. **Detach** (node toolbar or right-click)
  makes a node and its branch a map of their own. With a node selected, the **arrow keys** move to the next node:
  outward to a child, back to the parent, up / down to siblings (in an org chart: down / up, left / right).
- **Kanban columns**: "Stack cards" on a frame's toolbar lines up what is inside it in one tidy column (the
  frame grows to fit); drag a card into another column: a line shows where it will land.
- **Templates** (toolbar, Shift+T or the niro menu): a gallery of ready-made layouts: flowchart, swimlane
  flowchart, org chart, mind map, UML class diagram, ER diagram, use case diagram, sequence diagram, state
  diagram, kanban, timeline, user story map, retrospective, daily stand-up, brainstorm, SWOT, priority matrix,
  customer journey map, Business Model Canvas, persona and a wireframe kit (phone screen, desktop page, parts to
  copy). Click one, then
  click the board where it should go: a faded preview follows the mouse at the board's zoom (scroll to move around,
  Esc or right-click cancels); it lands selected, as one undo step. **My templates**: select items and use "Save as
  template" in their toolbar; rename and delete in the gallery. Signed in, they are kept with your account (on
  every device; templates saved in the browser before signing in move there); signed out or as a guest, in this
  browser.

| Shapes (R) | Sequence diagram |
|---|---|
| <img src="docs/images/shapes.png" alt="The shapes flyout next to the toolbar" width="400"> | <img src="docs/images/sequence-diagram.png" alt="A sequence diagram with numbered messages and an alt fragment" width="400"> |
| **ER diagram (database tables)** | **Kanban board** |
| <img src="docs/images/er-diagram.png" alt="Four database tables joined by crow's-foot relations" width="400"> | <img src="docs/images/kanban-board.png" alt="To do, Doing and Done columns with cards" width="400"> |
| **Mind map** | **A mind map from the keyboard: M, then Tab and Enter** |
| <img src="docs/images/mind-map.png" alt="A mind map with colored branches on both sides" width="400"> | <img src="docs/images/mind-map-keys.gif" alt="Building a mind map with Tab and Enter" width="400"> |
| **Templates gallery (Shift+T)** | **Pick a template, then click where it should go** |
| <img src="docs/images/templates-gallery.png" alt="The templates gallery with its categories" width="400"> | <img src="docs/images/place-template.gif" alt="A template's preview follows the mouse and is placed with a click" width="400"> |

### Blueprint: boards from your AI

- **niro Blueprint** (More tools, Shift+B, or paste on the board): use the AI you already have (Claude,
  ChatGPT, Gemini…) to make boards. Copy the **niro prompt** into your AI chat once (also available as a
  file: [`docs/niro-blueprint-prompt.md`](docs/niro-blueprint-prompt.md)), ask for what you need in your own
  words, and paste its answer onto the board. niro builds real, editable items and lays them out itself:
  flowcharts, architecture diagrams with icons, sequence diagrams, mind maps, org charts, UML class and
  database diagrams, sticky notes, kanban columns with task cards, tables and headings; several in one answer.
- The AI only describes what exists and what connects (no positions); niro decides shapes, sizes and places.
  If the AI's answer has mistakes, niro builds what it can, lists what it fixed or skipped, and gives you a
  message to paste back to the AI. No API key and no server needed.
- **Mermaid** text is read the same way (flowchart / graph, sequenceDiagram, mindmap, classDiagram, erDiagram),
  so an AI answer in Mermaid can be pasted even without the niro prompt. Sequence diagrams keep their `alt` /
  `opt` / `loop` / `par` boxes with their conditions.
- **Copy as blueprint** (right-click a selection, or the button in the Blueprint box) writes what is on the board
  as a blueprint, so you can paste it into your AI chat, ask for a change and paste the new version back.

| The Blueprint box: paste the AI's answer, see the preview | Paste, preview, click to place |
|---|---|
| <img src="docs/images/blueprint-dialog.png" alt="The Blueprint box with a blueprint's text and its preview" width="400"> | <img src="docs/images/blueprint-paste-place.gif" alt="A blueprint is pasted, previewed and placed on the board" width="400"> |

<p align="center">
  <img src="docs/images/blueprint-tasks-table.png" alt="Kanban columns with task cards and a table, built from a blueprint" width="640"><br>
  <em>Built from one blueprint: real, editable task cards in kanban columns and a table.</em>
</p>

### Selecting and arranging

- **Select and arrange**: click, Shift-click and marquee selection, move, 8-handle resize (sticky notes and
  images keep their shape; Shift locks it for others; dragging a shape's corner scales its text too), duplicate,
  copy / cut / paste (copied items' text also goes to the system clipboard), delete, arrow-key nudge, bring to
  front / send to back, color palette.
- **Snapping**: edges and centers line up with nearby items (pink guides), and moving snaps to equal spacing
  with gap markers. Hold Alt to move freely.
- **Groups** (Ctrl+G, Ctrl+Shift+G to ungroup, or the selection toolbar): clicking one member selects the whole
  group; click it again to pick just that item. Groups move, copy and align as one block.
- **Align and distribute** (selection toolbar's align menu or the right-click menu): line items up on their
  left, centre, right, top, middle or bottom, or spread three or more out evenly. Frames bring their contents;
  one group selected on its own lines up its members.
- **Right-click menu**: right-click without dragging (dragging still pans) for copy, cut, paste, duplicate,
  delete, order, group, lock, align, save as template and export; on the board: paste here, a sticky note here,
  sticky notes from a list, templates, select all, zoom to fit, search and help.
- **Search** (Ctrl+F): finds text in stickies, shapes, text, frame titles, link cards, comments, line labels,
  tags and assignees anywhere on the board; every hit is outlined, Enter / Shift+Enter (or ↓ / ↑) glide to the
  next / previous one; filter the board by tag under the search box.
- **Lock** (toolbar or Ctrl+Shift+L): locked items can be selected, copied and connected to, but not moved,
  resized, edited or deleted. A locked frame stays put while what is inside stays editable.
- **Undo / redo**: 200 steps; undo only reverts your own changes, never someone else's.

### Workshop tools

Open them with the stopwatch button on the toolbar; they are shared with everyone on the board. Whoever starts a
timer, a vote or private mode runs it (they or the board owner change or end it; everyone else takes part).

- **Timer**: 1–15 minutes or your own; pause, +1 min, stop; a chime at zero that each person can mute.
- **Dot voting** (like Miro's): a question; vote on sticky notes, everything, or only the selected items / frames;
  votes per person; one or several per item; a time limit that ends it by itself; results for everyone or the
  facilitator first; anonymous, or showing who voted for what (people are told before they vote). Everyone gets a notice, votable items are outlined, votes stay hidden until the end, then
  badges and a ranked list show the results. A **voting box** lists every idea as a card (+ / − votes, click to
  go there, drag onto the board for a copy, add a new idea in the blank field). **Viewers can vote too** (their
  votes go through the server).
- **Private mode**: what anyone adds stays covered for the others until "Reveal everything".
- **Reactions**: emoji that float up on everyone's screen with your name.

### Text

- Double-click (or Enter) a sticky, shape or text to type in it. If the text would look tiny on screen, the view
  zooms in first. Typing more than fits makes a shape grow taller (Miro hides the extra text instead).
- **Text options** in the toolbar: size, bold, italic, underline, horizontal and vertical alignment, text color.
- **Rich text**: select some words while typing and style just those (size, bold, italic, underline, color);
  Ctrl+B / Ctrl+I / Ctrl+U work too.

### Connectors

- Drag from the blue dots around a selected item, or use the Connector tool (L). Hovering a dot previews a
  connected copy of the shape; clicking it creates that copy and starts editing its text.
- Ends snap to side midpoints or float on the outline; **straight, elbow** (routes around items) **or curved**.
  Drag an end to re-attach it.
- **Bending lines** (like Miro): on a selected straight or curved line, drag one of the small dots between
  points to add a bend there; drag a bend point to move it, double-click it to remove it. Straight lines keep
  sharp corners, curved lines pass smoothly through every bend. On an elbow line, drag the bar on its middle
  segment sideways (double-click puts it back). "Reset line" removes all bends.
- **Line style**: start and end shapes (none, arrow, open arrow, dot, diamond, bar; UML hollow triangle for
  "inherits" and hollow diamond for "has"; database crow's feet: exactly one, zero or one, many, one or many,
  zero or many) and pattern (solid, dashed, dotted) from the line's toolbar, plus color and width.
- **End labels**: small text at each end (like `1`, `*` or `0..1`), typed in the two boxes of a line's toolbar.
- **Bend snapping**: dragged bend points snap to their neighbours (straight across or up and down) and to nearby
  shapes, with pink guides; hold Alt to move freely.
- **Labels**: double-click a connector to type a label that follows the line; drag it along the line, set its
  size and color.

### Drawing

- **Pen** (P): smoothed freehand strokes in 6 colors and 3 widths, selectable and editable like other items.
- **Highlighter** (Shift+P): wide, see-through strokes; pen and highlighter remember their own settings.
- **Eraser** (E): rubs out only the part of a stroke it passes over (4–80 px); never erases other items.

### Frames, slide decks and presenting

- **Frames** (F): titled areas behind everything; moving or copying a frame takes its contents along, and
  frames nest. Formats like Miro: Custom, 16:9, 4:3, 1:1, A4, Phone and Slides. Pick a palette color to set a
  frame's background; "Fit frame to its contents" in its toolbar wraps it around what is inside. Also in a
  frame's toolbar: **clip contents** (cut off what sticks out), **hide from others** (only you see it; others
  see a cover until you reveal it) and **copy link to frame** (opens the board zoomed to that frame).
- **Frames panel** (the grid button in the top-left bar): every frame with a live thumbnail; click to go
  there, double-click a name to rename, drag to reorder the presentation, eye to hide a frame from it.
- **Slide decks**: slides laid out in one row; drag a frame onto a deck to insert it, drag slides to reorder,
  drag one out to remove it.
- **Focus mode**: dims everything outside one frame while you keep editing.
- **Present** (Alt+P): every frame becomes a full-screen slide with smooth camera moves; a slides grid to
  jump, reorder or hide slides.

### Boards, saving and files

- **All boards**: a dashboard with a picture of every board (niro menu → All boards): find, sort, open,
  rename, duplicate or delete. **Star** boards (they come first; "Starred" shows only them) and sort them into
  **folders**; stars and folders are your own, kept with your account for its boards. Pictures are saved as
  boards are edited in this browser.
- **Board look** (niro menu): the board's color and grid (dots, grid lines or none), for everyone on it.
- **Export PDF** (niro menu): one page per frame in presentation order, or the whole board on one page.
- **Multiple boards** from the top-left menu: new, rename, duplicate, delete; the URL (`#board=…`) keeps the
  same board open.
- **Auto-save** to IndexedDB (localStorage when blocked), with a notice if storage is full.
- **Tabs stay in sync**: the same board in two tabs updates live, without a server.
- **Export image**: PNG (1×–3×) or SVG of the whole board, the view, the selection, a frame or a custom area;
  SVG opens cleanly in Figma, Illustrator and Inkscape.
- **JSON** export / import (Ctrl+S / Ctrl+O), add a file to a board, drop a `.json` on the canvas, or open it
  as a new board.
- **Version history** (clock button by the board name, Alt+H; Ctrl+Shift+S saves): like git commits. Save the
  board as a version with a message. The panel is a timeline grouped by day: the live board (NOW) on top, then
  each version with its author (initials in their color), time and what changed since (added / changed /
  removed); automatic "Before restoring" copies are marked AUTO, each restore shows as a ↺ line linked to the
  version it brought back, the version matching the board is CURRENT; filter by person, hide auto, and point at
  a version to see its picture. An opened version marks what differs from the board: removed since (red dashed),
  changed (amber), new since (a faded green ghost), with counts, arrows to step through them and "Only changes". Open a version view only, restore it (after an automatic "Before restoring" version; Ctrl+Z
  undoes it) or make a copy as a new board. Nothing is saved on a timer. Account boards keep versions on the
  server (shared by everyone on the board), browser boards in the browser.

### Collaboration (with the niro server)

- **Notifications**: popups (bottom right) and a bell with the recent ones: a board shared with you (Open /
  Decline), your role changed, removed from a board, a board deleted, someone opening your board via its link,
  versions saved or restored by others, @mentions (Go there), and people joining or leaving the board.

- **Live editing**: changes appear for everyone at once and merge (built on Yjs CRDTs); offline edits are
  shared on reconnect. Clashing edits are tidied up automatically.
- **Presence**: named cursors in each person's color, avatars with the connection status (Live / Connecting /
  Offline), outlines on what others have selected, and "Name is typing…" badges.
- **Follow** someone's view by clicking their avatar, or **Bring everyone** to yours (also from the
  presentation controls).

### Accounts, sharing and guests (with the niro server)

- **Accounts**: email + password (stored only as a secure hash), account settings for your name, color and
  password; all tabs of a browser share one sign-in.
- **Boards with your account**: listed on every device. When you sign in, boards made in this browser are
  offered to move into the account, and empty ones (like the starter "My board") are dropped. Signed in, a board
  still only in this browser moves into your account by itself as soon as you work on it.
- **Sharing**: invite people by email as editor or viewer, change roles, remove people, and set the link to
  only invited people, anyone with the link can view, or anyone with the link can edit.
- **Guests**: owners can let people without an account use the link; guests join with just a name.
- **View only**: viewers can look around, follow, present, export and vote, but nothing else changes (the
  server enforces it too).

### Performance

- **Viewport culling**: only what is near the screen is rendered, so large boards stay smooth. Dev builds show
  a "rendering X / Y" counter, and `niroStress(5000)` in the browser console fills a board with test items.

## Quick start

**Requirements:** [Node.js](https://nodejs.org/) 24 (pinned in `.node-version`). The app alone runs on
Node 18+; the server needs 22.5+ for its built-in SQLite.

```bash
git clone https://github.com/nabsrib/niro.git
cd niro
npm install
npm run dev
```

Open **http://localhost:5173**. That's all you need for a local, single-person whiteboard.

## Collaboration and accounts

Start the niro server in a second terminal:

```bash
npm run server
```

It listens on port 1234 and keeps its data in `server/data/` (git-ignored). The app reaches it through the
Vite dev server, so you still only open **http://localhost:5173**. Then:

1. The sign-in dialog opens when you start niro signed out (or click **Sign in**, top-right); create an account.
   Close it to keep working with boards in this browser only.
2. Create a board, click **Share**, and invite someone by the email of their niro account, or set the link
   to "Anyone with the link can view / edit".
3. Send them the link. They see your cursor, and you see theirs.

Without the server, niro keeps working on its own (the top bar shows "Offline" for shared boards).

> **Note:** the server uses plain HTTP and is meant for your own computer or home network. Putting niro on
> the internet needs HTTPS first (on the roadmap).

## Using niro on your phone or another computer

<p align="center">
  <img src="docs/images/phone-layout.jpg" alt="niro on a phone: the toolbar along the bottom" width="260"><br>
  <em>On a phone the toolbar sits along the bottom.</em>
</p>

Devices on the same Wi-Fi can use niro running on your computer:

```bash
npm run dev -- --host
```

Vite prints a **Network** address such as `http://192.168.1.3:5173`. Open that address on the other device,
and copy share links from that address too (links copied on `localhost` only work on your computer). If
Windows asks, allow Node.js on **private networks**.

```
phone ──Wi-Fi──► your computer :5173 (Vite: the app)
                       │  forwards /api and /collab
                       ▼
                 niro server :1234 (accounts, boards, live editing)
```

**On a touch screen** (phone or tablet):

| Gesture | What it does |
| --- | --- |
| Drag with one finger on the empty board | Pan |
| Pinch with two fingers | Zoom (and pan, following the fingers) |
| Tap / double-tap an item | Select / edit its text |
| Drag an item, a handle or a connect dot | Move, resize, connect (handles are bigger on touch screens) |
| Hold a finger still for half a second | The menu (what right-click opens on a computer) |
| Swipe left / right while presenting | Next / previous slide |

On a phone-sized screen the toolbar runs along the bottom (swipe it sideways for more tools), panels open as
sheets above it, and the selection's toolbar sits under the top bar.

## Configuration

| Variable | Where | What it does |
| --- | --- | --- |
| `VITE_COLLAB_URL` | `.env.local` | Live connection address. `off` disables it; default is `/collab` on the page's own address |
| `PORT` | when starting the server | Server port (default `1234`; update `vite.config.ts` if you change it) |
| `NIRO_HOSTS` | when starting the server | Extra host names allowed to sign in, comma separated (e.g. `my-pc.local:*`). `localhost` and private network addresses are always allowed |
| `BETTER_AUTH_SECRET` | when starting the server | Signing secret for sessions. If unset, one is created in `server/data/auth-secret.txt` on first start |

## Keyboard shortcuts

| Key | Action |
| --- | --- |
| V / H / N / T / R / O / L / P / F | Select / Hand / Sticky / Text / Rectangle / Ellipse / Connector / Pen / Frame |
| Shift+P / E | Highlighter / Eraser |
| I | Add an image (pick a file); Ctrl+V pastes a copied picture |
| J / K / C | Emoji / link card (Ctrl+V pastes a web address as one) / comment |
| D / B / U | Task card / code block / table |
| Q | Lifeline (sequence diagram); drag from its dashed line to another lifeline for a message |
| W | Icon library |
| Shift+T | Templates gallery |
| Shift+B | Blueprint: build a board from AI text (or just paste the text on the board) |
| M | Mind map (from the selected shape, or a new one) |
| Tab / Enter / Shift+Enter (in a mind map node) | Add a child / a sibling / a new line |
| Tab, Enter, Shift+Enter (typing in a table cell) | Next cell (adds a row at the end) / cell below / new line |
| Arrows, Shift+Arrows, Del, Ctrl+C / B / A (picked table cells) | Move / pick more / empty / copy, bold, pick all |
| Ctrl+Shift+L | Lock / unlock the selection |
| Ctrl+G, Ctrl+Shift+G | Group, ungroup |
| Ctrl+F | Search the board (Enter / Shift+Enter: next / previous) |
| Right-click (no drag) | Menu for the item, the selection or the board |
| Right-drag, middle-drag, Space + drag | Pan |
| Double-click a sticky, shape or text | Edit its text |
| Alt (while dragging) | Disable snapping |
| Ctrl+Z, Ctrl+Shift+Z / Ctrl+Y | Undo, redo |
| Ctrl+D, Ctrl+C / X / V | Duplicate, copy / cut / paste (pastes at the mouse pointer) |
| Ctrl+S, Ctrl+O | Export JSON, open JSON (replace board) |
| Ctrl+Shift+S, Alt+H | Save version, version history |
| Ctrl+A, Esc | Select all, deselect |
| Del / Backspace | Delete |
| Enter, Esc | Edit selected item or connector label, finish editing |
| Arrows (Shift = 10px) | Nudge |
| ] / [ | Bring to front / send to back |
| Ctrl+= / Ctrl+- / Ctrl+0 / Shift+1 | Zoom in / out / 100% / fit |
| ? | Help: guide and keyboard shortcuts |
| Alt+P | Present frames as slides |
| → / Space, ←, Home / End, Esc | Presenting: next, previous, first / last, close slides grid or exit |

On a Mac, use Cmd instead of Ctrl and Option instead of Alt.

## How it works

```
 React UI ──► Zustand store ──(bridge)──► Yjs document ──► IndexedDB (this browser)
                   ▲                          │
                   └──────── changes ◄────────┤── other tabs (BroadcastChannel)
                                              └── niro server (Hocuspocus over WebSocket)
                                                    ├── board files  server/data/<id>.ydoc
                                                    ├── SQLite        accounts, boards, sharing
                                                    └── web API       /api: accounts, boards, pictures,
                                                                      link previews, votes
```

- **Rendering**: items are DOM elements in one "world" layer moved by a single CSS `translate() scale()`;
  connectors are SVG. Handles, toolbars and guides are drawn in screen space so they keep their size at any
  zoom. Only items near the screen are rendered.
- **State**: one Zustand store. A bridge (`src/collab/bridge.ts`) compares store changes by reference and
  writes only what changed into a **Yjs** document; changes from other tabs or people come back the same way.
  Each item is its own shared map, so a move and a recolor made at the same moment both survive.
- **Undo**: a Yjs `UndoManager` that records only your own changes.
- **Board-wide settings and sessions** (board color and grid, timer, votes, private mode) live in a separate
  shared map of the same Yjs document, so they sync and save with the board but are never undo steps.
  Presence (cursors, selections, reactions) is Yjs awareness and never saved.
- **Server**: one Node process. [Hocuspocus](https://tiptap.dev/docs/hocuspocus) syncs the Yjs documents and
  presence; [Better Auth](https://better-auth.com) handles accounts; board ownership, members and link
  access live in SQLite (`node:sqlite`). Every live connection is checked against your role, and viewers get
  a read-only connection.

## Project structure

```
niro/
├── public/                 logo, favicon, touch icon
├── server/                 the optional niro server (npm run server)
│   ├── index.mjs           live boards (Hocuspocus) + web API, one port
│   ├── auth.mjs            accounts and guests (Better Auth)
│   ├── boards.mjs          boards, members, link / guest access, /api/boards
│   ├── me.mjs              your settings (color), /api/me
│   ├── assets.mjs          picture files of image items, /api/assets
│   └── links.mjs           link card previews (title, picture, description), /api/link-preview
├── src/
│   ├── collab/             Yjs document, store bridge, undo, tab sync, server connection, presence,
│   │                       shared board settings and sessions
│   ├── components/         canvas, items, toolbars, dialogs, presenter, presence, workshop, help
│   ├── store.ts            board state and actions
│   ├── boards.ts           boards list, saving, accounts' boards, links
│   ├── account.ts          sign up / in / out, guests, settings
│   └── *.ts                pure logic: geometry, connectors, shapes, trees, snapping, frames, culling,
│                           templates, search, export…
├── index.html              loading screen
└── vite.config.ts          dev server; forwards /api and /collab to the niro server
```

<details>
<summary><strong>Full code map</strong></summary>

- `src/store.ts`: board state, actions, history, persistence subscription
- `src/geometry.ts`: camera math (screen and world coordinates), hit-testing, resize
- `src/connectors.ts`: connector endpoints, attaching, path geometry (straight/elbow/curved, bend points, elbow channel), end shapes, dash patterns, label positions
- `src/culling.ts`: viewport culling (area to render, visible items and connectors)
- `src/devStress.ts`, `src/components/DevStats.tsx`: dev-only stress test and rendered/total counter
- `src/snapping.ts`: edge/center snapping, equal-spacing snapping, alignment guides and gap markers
- `src/frames.ts`: frame membership (nested), render order, slide decks (`deckSlides`, `layoutDeck`), presentation order (`slideList`, `presentationSlides`), frame presets
- `src/pen.ts`: pen and highlighter colors and widths, stroke smoothing, simplification, normalized storage, partial erasing
- `src/shortcuts.ts`: shortcut list for the shortcuts panel, toolbar tooltips and tool keys
- `src/boardFile.ts`: JSON file format, validation, and remapping for import
- `public/`: `logo.png` (original), `logo-mark.png` (the mark, square, transparent), `logo-full.png` (mark + wordmark, trimmed), `favicon.png` (64 px), `apple-touch-icon.png` (180 px)
- `src/boards.ts`: boards list, startup loading and migration, autosave, switch / new / rename / duplicate / delete, account boards, links
- `src/kv.ts`: key-value storage on IndexedDB with a localStorage fallback
- `src/persistence.ts`: board data shape, sanitizing loaded data, reading the pre-boards save
- `src/zorder.ts`: z-order as numbers on items (`sortByZ`, `assignZ` renumbers only the items that moved)
- `src/collab/boardDoc.ts`: a board as a Yjs document (layout, filling it from an older save, reading it, storing it)
- `src/collab/bridge.ts`: keeps the store and the open board's Yjs document in step, both ways; undo (`bindHistory`); automatic fixes
- `src/collab/tabSync.ts`: keeps the open board in step with other tabs of the browser (BroadcastChannel)
- `src/collab/connection.ts`: connection to the server (Hocuspocus provider), presence (`usePresence`), follow, Bring everyone
- `src/collab/user.ts`: your name and color on shared boards
- `src/account.ts`: your account on the page (`useAccount`, sign up / in / out, guests, settings, tabs in step)
- `src/api.ts`: calls to the server API (`boardsApi`, `meApi`)
- `src/shapes.ts`: shape outlines (paths, polygons, text room, where a line meets the outline), border defaults
- `src/components/ShapeOptions.tsx`: shapes flyout of the Rectangle tool; `ShapeStyle.tsx`: shape and border controls
- `src/components/FramesPanel.tsx`: frames panel with thumbnails
- `src/trees.ts`: mind maps and trees (children, roots, folded branches, the layout, copying, pure)
- `src/arrange.ts`: groups, align and distribute (pure); `src/components/ArrangeMenu.tsx`: the align buttons
- `src/components/ContextMenu.tsx`: right-click menu
- `src/search.ts`: finding text on the board (pure); `src/components/SearchBar.tsx`: the search bar and outlines
- `src/collab/sharedState.ts`: board-wide shared settings and sessions in the Yjs document (color, grid, timer, voting, private mode)
- `src/workshop.ts`, `src/components/Workshop.tsx`: timer, dot voting, private mode, reactions (panel, status pills, vote badges, results)
- `src/components/Minimap.tsx`: minimap; `src/components/BoardsDashboard.tsx`: all boards with pictures
- `src/pdfExport.ts`: PDF export (a page per frame, written without a library)
- `src/components/ContentItems.tsx`: link cards / embeds, task cards, code blocks, tag chips on the board;
  `src/components/ItemExtras.tsx`: their toolbar parts (task fields, language, embed switch, tags menu, icon tools)
- `src/tables.ts`: tables (layout, cells by row / column id, insert / move / delete, resizing, spreadsheet paste, files; pure);
  `src/tableActions.ts`: picked cells, edits, keys, paste / copy; `src/components/TableView.tsx`: the table on the board,
  cell editor, row / column handles, table toolbar
- `src/sequence.ts`: sequence diagrams (lifeline heads, pinned message ends, activation bars, message numbers,
  fragment sections; pure); `src/components/SequenceItems.tsx`: lifelines and fragments on the board and their
  toolbar parts (message kind / numbering, lifeline head / activation bar, fragment operator / sections)
- `src/blueprint.ts`: niro Blueprint (the format an AI writes, the forgiving reader; pure);
  `src/blueprintLayout.ts`: layered layout for boxes and arrows (pure); `src/blueprintBuild.ts`: blueprint →
  items (pure); `src/blueprintPrompt.ts`: the niro prompt, generated from the reader's lists;
  `src/mermaid.ts`: Mermaid text → blueprint (pure); `src/blueprintExport.ts`: board items → blueprint (pure);
  `src/blueprintActions.ts`, `src/components/BlueprintDialog.tsx`: paste, preview, place, copy as blueprint;
  `docs/niro-blueprint-prompt.md`: the prompt as a file
- `src/versions.ts`: board history (version info, what changed since, restore content; pure);
  `src/collab/versionDoc.ts`: versions as Yjs bytes; `src/versionState.ts`: panel state, browser keys;
  `src/versionActions.ts`: save / open / restore / copy / rename / delete (server or browser);
  `src/components/HistoryPanel.tsx`: the history panel and the bar shown while a version is open
- `src/notifications.ts`: notifications (server ones polled, local ones, popups, bell); `src/liveNotices.ts`: people
  joining / leaving; `src/components/Notifications.tsx`: the bell and the popups
- `src/iconLibrary.ts`: the icons (line drawings, categories, search; pure); `src/iconActions.ts`: placing / swapping icons;
  `src/components/IconPanel.tsx`: the icon library panel
- `src/codeHighlight.ts`: code colors (pure); `src/tags.ts`: tags, colors, tag filter; `src/mentions.ts`: @mentions (pure + seen list)
- `src/bulkAdd.ts`, `src/components/BulkStickies.tsx`: sticky notes from a list
- `src/templates.ts`: built-in templates (a small builder plus each layout, pure)
- `src/templateActions.ts`: adding a template to the board, My templates (save the selection, rename, delete)
- `src/components/TemplatesDialog.tsx`: templates gallery with thumbnails
- `src/emoji.ts`, `src/components/EmojiPicker.tsx`: emoji list, placing, picker
- `src/links.ts`: link cards and embeds (addresses, adding, previews, `embedUrl`); `server/links.mjs`: `/api/link-preview` (title, picture, description; public addresses only)
- `src/helpTopics.ts`: the help guide's topics
- `server/index.mjs` also answers `/api/votes/<board>` (votes from viewers)
- `src/components/Comments.tsx`: comment pins and threads
- `src/identity.ts`: who "I" am (account id or this browser's id) for hidden frames and comments
- `src/assets.ts`: picture files of image items (random ids, kept in the browser and on the server)
- `src/images.ts`: adding images (paste, drop, Image button), sized to the view
- `src/hooks/useAssetUrl.ts`: URL to show a picture, retrying while it is still uploading
- `src/exportImage.ts`: board content to SVG (both text modes), what an export area contains
- `src/exportActions.ts`: text measuring, SVG → PNG, downloads
- `src/textStyle.ts`: text options (fields, defaults, sizes, colors) shared by the board and export
- `src/richText.ts`: rich text runs (pure helpers); `src/richEditor.ts`: rich text editing in the DOM
- `src/cameraGlide.ts`: animated camera moves (`glideTo`, `glideToBox`)
- `src/components/Canvas.tsx`: viewport, pointer gestures (pan, move, resize, marquee, create), wheel
- `src/components/ItemView.tsx`: item rendering and inline text editor
- `src/components/SelectionOverlay.tsx`, `ContextToolbar.tsx`, `Toolbar.tsx`, `ZoomControls.tsx`, `ShortcutsHelp.tsx` (help panel: guide + shortcuts; topics in `src/helpTopics.ts`): UI chrome
- `src/components/TextOptions.tsx`: text options in the context toolbar
- `src/components/ExportDialog.tsx`: export image dialog; `RegionPicker.tsx`: adjustable custom export area
- `src/components/Presenter.tsx`: Present button, presentation mode and slides grid
- `src/components/FrameOptions.tsx`: Frame tool formats flyout; `DeckControls.tsx`: slide deck bar
- `src/components/FocusMode.tsx`: focus mode (dim mask, banner with previous / next)
- `src/components/Presence.tsx`: live cursors, others' selections and typing, follow frame and pill, people bar
- `src/components/Account.tsx`: Sign in button, account menu, sign-in / create-account / guest dialog, account settings
- `src/components/ShareDialog.tsx`: Share dialog (link access, guests, invite, members)
- `server/index.mjs`: niro server: live boards (Hocuspocus, `server/data/<id>.ydoc`), web API (`/api`), SQLite `server/data/niro.sqlite`
- `server/auth.mjs`: accounts and guests (Better Auth: email + password, anonymous plugin, sessions, allowed hosts, secret)
- `server/boards.mjs`: boards, members, link and guest access, roles, the `/api/boards` API
- `server/me.mjs`: your settings kept with the account (color), `/api/me`
- `server/versions.mjs`: board history, `/api/boards/<id>/versions` (`board_version` table, `server/data/versions/`)
- `server/notifications.mjs`: notifications for each account, `/api/notifications` (`notification` table)
- `server/assets.mjs`: picture files of image items, `/api/assets/<id>` (`server/data/assets/`)

</details>

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the app at http://localhost:5173 (add `-- --host` for other devices) |
| `npm run server` | Start the niro server (collaboration, accounts, sharing) on port 1234 |
| `npm run typecheck` | Type-check the app (the only automated check) |
| `npm run build` | Type-check and build the app into `dist/` |
| `npm run preview` | Serve the built app (also forwards to the niro server) |

## Where your data lives

| Data | Location |
| --- | --- |
| Boards you use in a browser | That browser's IndexedDB (each browser and device has its own copy) |
| Boards kept with an account | `server/data/<board id>.ydoc` on the computer running the server |
| Accounts, sessions, boards, members, settings | `server/data/niro.sqlite` (passwords only as secure hashes) |
| Pictures of image items | The browser's IndexedDB, and `server/data/assets/` for boards kept with an account |
| Session signing secret | `server/data/auth-secret.txt` (or `BETTER_AUTH_SECRET`); keep it private |
| Board color / grid, timer, votes, private mode | Inside the board itself (its Yjs document), so wherever the board is |
| Board pictures for All boards; My templates when signed out | That browser's IndexedDB (`thumb:<id>`, `templates`) |
| My templates when signed in; your stars and folders for account boards | `server/data/niro.sqlite` (`user_template`, `board_pref`) |
| Saved versions (board history) | Account boards: `server/data/versions/<board id>/` and `board_version` in `niro.sqlite`; browser boards: that browser's IndexedDB (`versions:<id>`, `version:<id>:<version id>`) |
| Notifications about your account (shared with you, role, link opens) | `server/data/niro.sqlite` (`notification`, the latest 100 each) |
| Small preferences (minimap open, timer sound, seen @mentions) | That browser's localStorage |

`server/data/` is git-ignored. Back it up to keep shared boards and accounts.

## Roadmap

- [x] Infinite canvas, items, connectors, drawing, frames, slide decks and presenting
- [x] Rich text, image and JSON export / import, multiple boards
- [x] Real-time collaboration: Yjs, server, presence, follow, conflict fixes
- [x] Accounts, boards with your account, sharing, view only, guests, account settings
- [x] Images (paste, drop, button), bending lines, line patterns and end shapes
- [x] More shapes, borders, frame background and fit to contents, frames panel
- [x] Emoji, link cards, comments, lock, clip / hide frames, frame links, bend snapping
- [x] Templates gallery (diagrams, planning, meetings, strategy), My templates, flowchart shapes
- [x] UML and database diagrams: class box, table, actor, UML and crow's-foot line ends, end labels, 4 templates
- [x] Mind maps and org charts (Tab / Enter, automatic layout, folding), kanban columns
- [x] Groups, align and distribute, right-click menu, search (Ctrl+F)
- [x] Workshop tools (timer, voting, private mode, reactions), boards dashboard, board look, PDF export, minimap
- [x] Content items: embeds, task cards, code blocks, link previews; tags and tag filter, stickies from a list, @mentions, kanban insertion line
- [x] Tables (type in cells, rows / columns, spreadsheet paste) and an icon library (general and architecture icons)
- [x] Sequence diagrams (lifelines, messages, activation bars, fragments, numbering), UML start / end states,
  draggable end labels, class boxes that grow while typing
- [x] Mind map extras (detach a branch, arrow keys between nodes) and 4 templates (user story map, Business
  Model Canvas, persona, wireframe kit)
- [x] Account and organising extras: My templates with the account, board stars and folders, assignees from
  board members, rename / delete tags board-wide, votes that show who voted
- [x] Phone / tablet touch: pinch zoom, one-finger pan, long-press menu, bigger handles, phone layout
- [x] niro Blueprint, round 1: boards from your own AI's text (prompt, reader, layout, builder, paste and preview)
- [x] niro Blueprint, round 2: Mermaid text, and "Copy as blueprint" to let an AI change an existing diagram
- [ ] niro Blueprint, later: a prompt box inside niro (needs an API key), and MCP once niro is online
- [x] Board history as commits: save a version with a message, look back, what changed since, restore or copy
- [ ] Board history, later: highlight what changed on the board, restore only a selection, links to a version
- [ ] HTTPS and a production setup, before putting niro on the internet
- [ ] Level of detail when zoomed far out, and a spatial index for 50k+ items
- [ ] Typing together in one item (letter-by-letter merging)

## Contributing

Issues and pull requests are welcome. See **[CONTRIBUTING.md](CONTRIBUTING.md)** for setup, the project's
rules and how to send a change; issues and pull requests come with templates.

1. Fork the repository and create a branch for your change.
2. Run `npm install`, then `npm run dev` (and `npm run server` for collaboration features).
3. Keep TypeScript strict and run `npm run typecheck` before opening a pull request.
4. Describe what you changed and how to try it.

Before changing something, read [How it works](#how-it-works): world vs screen coordinates, the
store-to-Yjs bridge (keep store updates immutable, never call Yjs from actions) and undo steps
(`checkpoint()` before an undoable change) matter in most of the code.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md). Security problems: report them privately as described
in [SECURITY.md](SECURITY.md). What changed between versions: [CHANGELOG.md](CHANGELOG.md).

## License

niro is released under the [MIT License](LICENSE): you may use, copy, change and share it, including
in commercial projects, as long as the copyright notice and license text stay with it.

## Acknowledgements

Built with [React](https://react.dev), [TypeScript](https://www.typescriptlang.org), [Vite](https://vite.dev),
[Zustand](https://zustand.docs.pmnd.rs), [Yjs](https://yjs.dev), [Hocuspocus](https://tiptap.dev/docs/hocuspocus)
and [Better Auth](https://better-auth.com). Inspired by [Miro](https://miro.com); niro is an independent
project and not affiliated with Miro.
