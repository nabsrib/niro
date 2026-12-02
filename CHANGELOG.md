# Changelog

All notable changes to niro are listed here, newest first. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and versions follow
[Semantic Versioning](https://semver.org/) once releases are published.

## [Unreleased]

Everything since 0.1.0, ready to become the next release.

### Content items (2026-12-02)
- Link cards show the page's picture and description; YouTube, Vimeo, Loom, Figma, Google Docs / Sheets /
  Slides, Spotify and CodePen links play inside the board (embeds).
- Task cards (D): status, due date, assignee. Code blocks (B) with syntax colors.
- Tags on any item, and a tag filter in the search bar.
- Sticky notes from a list (paste lines, or a dialog).
- @mentions in comments, with notices and a red dot on the pin.
- Kanban: a line shows where a dragged card will land.
- Copying items also puts their text on the system clipboard.

### Workshop tools and board level (2026-12-01)
- Shared timer, dot voting (setup, voting box, results, viewers can vote), private mode and reactions; the
  person who starts a session runs it.
- Boards dashboard with pictures, board color and grid, PDF export (a page per frame), minimap.

### Editing basics (2026-12-01)
- Groups (Ctrl+G), align and distribute, a right-click menu, search (Ctrl+F).
- In-app help guide (the ? button) with a topic for every feature.

### Mind maps, org charts and kanban (2026-11-25)
- Mind maps with Tab / Enter, automatic layout, folding and drag-to-move branches; org chart layout.
- Kanban columns that stack their cards.

### Diagrams and templates (2026-11-23 to 2026-11-24)
- Templates gallery (diagrams, planning, meetings, strategy) and My templates.
- Flowchart shapes; UML class box, database table and actor shapes; UML and crow's-foot line ends; end labels.
- Shapes scale their text when resized by a corner and grow while you type.

### More items and frame options (2026-11-23)
- Images (paste, drop, button), bending lines, line patterns and end shapes.
- More shapes and borders, fit frame to contents, frames panel.
- Emoji, link cards, comments, lock, clip / hide frames, frame links, bend snapping.

### Accounts and sharing (2026-11-15)
- Accounts (email and password), boards kept with your account, sharing by email or link, view-only access,
  guests, account settings.

### Real-time collaboration (2026-11-12 to 2026-11-15)
- Boards as Yjs documents, undo that only reverts your own changes, tabs kept in step.
- The niro server: live editing, presence (cursors, selections, typing), follow and "bring everyone",
  automatic fixes for clashing edits.

## [0.1.0] - 2026-11

The first version: a single-person whiteboard in the browser.

- Infinite canvas, sticky notes, text, rectangles, ellipses, connectors with labels, pen, highlighter and eraser.
- Snapping and equal-spacing guides, nested frames, frame formats, slide decks, presenting, focus mode.
- Rich text and text options, PNG / SVG export, JSON import / export, multiple boards saved in IndexedDB.
- Viewport culling for large boards, logo and loading screen.

[Unreleased]: https://github.com/nabsrib/niro/compare/v0.1.0...HEAD
[0.1.0]: https://github.com/nabsrib/niro/releases/tag/v0.1.0
