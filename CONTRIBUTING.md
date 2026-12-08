# Contributing to niro

Thanks for helping make niro better! Bug reports, ideas, docs and code are all welcome. This guide explains
how to set up the project, the few rules that matter most in the code, and how to send a change.

By taking part you agree to follow the [Code of Conduct](CODE_OF_CONDUCT.md). Found a security problem?
Please don't open an issue; see [SECURITY.md](SECURITY.md).

## Ways to help

- **Report a bug**: open an issue with the bug report form (steps to reproduce, what you expected, what
  happened, browser and OS).
- **Suggest a feature**: open an issue with the feature request form. Saying how Miro (or another tool) does it
  helps.
- **Improve the docs**: the README, the in-app help guide (`src/helpTopics.ts`) and code comments.
- **Write code**: pick an issue (look for `good first issue`), or open one first for bigger changes so we can
  agree on the approach before you spend time on it.

## Setting up

Requirements: [Node.js](https://nodejs.org/) 24 (see `.node-version`). The app alone runs on Node 18+; the
server needs 22.5+ (built-in SQLite).

```bash
git clone https://github.com/nabsrib/niro.git
cd niro
npm install
npm run dev          # the app at http://localhost:5173
npm run server       # optional, in a second terminal: collaboration, accounts, sharing (port 1234)
```

Useful in development:
- `window.board` in the browser console is the board store; `window.boardDoc()` returns the open board's Yjs
  document.
- `niroStress(5000)` fills a board with test items (dev builds), and a counter shows how many are rendered.

## Before you change code

Read [How it works](README.md#how-it-works) in the README. These rules matter in most of the code:

1. **World vs screen coordinates.** Items live in world space; the camera maps it to the screen
   (`screen = world * z + (x, y)`). Convert with `screenToWorld` / `worldToScreen` (`src/geometry.ts`) and never
   mix the two. Screen-pixel tolerances must be divided by the zoom before comparing with world values.
2. **The store and Yjs.** Actions only `set()` the Zustand store, immutably (a changed item is a new object,
   unchanged ones keep their reference). A bridge (`src/collab/bridge.ts`) writes the differences into the Yjs
   document. Never call Yjs from store actions. Camera, selection and editing stay out of the document.
3. **Undo.** Call `checkpoint()` once before a change that should be one undo step. `updateItems` and
   `updateConnector` don't record history on their own.
4. **Off-screen items have no DOM.** Viewport culling only renders what is near the screen, so find and
   measure items from store data, never from the DOM.
5. **Pure logic stays pure.** Geometry, connectors, shapes, trees, snapping, frames, templates and other math
   live in plain modules without React or the store. Put new math there.
6. **Saved data keeps loading.** If you change the saved shape of a board, old boards and old JSON files must
   still open (`src/boardFile.ts`, `src/persistence.ts`).
7. **UI chrome** (toolbars, overlays) is marked with `data-ui`, text editors with `data-editor`, so the canvas
   ignores pointer events on them.
8. **Keep niro Blueprint in step.** Blueprint lets an AI describe a board that niro then builds
   (`src/blueprint.ts`). When you add a new item type or module, also:
   - give it a block in `src/blueprint.ts` (or add it to an existing block) so the reader accepts it,
   - teach `src/blueprintBuild.ts` to build it (the AI never gives positions: niro lays it out),
   - describe it in the niro prompt (`src/blueprintPrompt.ts`),
   - write it back in `src/blueprintExport.ts` ("Copy as blueprint"), and
   - save `docs/niro-blueprint-prompt.md` again (Blueprint dialog → "Download as a file").

   If a new thing really makes no sense for an AI to create, say so in the pull request.

## Making a change

1. Fork the repository and create a branch from `main`: `feat/short-name` or `fix/short-name`.
2. Keep the change focused: one feature or fix per pull request.
3. Keep TypeScript strict. Unused variables and imports fail the build.
4. Update what users read: the README (features, shortcuts, code map) and the help guide topic in
   `src/helpTopics.ts` when you add or change a feature. New item types and modules also go into niro
   Blueprint and its prompt (rule 8 above).
5. Check before you push:
   ```bash
   npm run typecheck
   npm run build
   ```
6. Try it in the app (and with two browsers if it touches collaboration).

### Commit messages

Short and in the present tense, with a type in front:

```
feat: add sticky notes from a list
fix: keep end labels next to the line when zoomed out
docs: explain board history in the help guide
```

Common types: `feat`, `fix`, `docs`, `refactor`, `perf`, `style`, `chore`.

### Pull requests

Fill in the pull request template: what changed, why, how to try it, and screenshots or a short clip for
visible changes. Small, well-described pull requests get reviewed fastest.

## Code style

- TypeScript (strict), React function components, Zustand for state.
- 2-space indentation, single quotes, semicolons (see `.editorconfig`).
- Comments explain *why*, in plain words; exported functions get a short doc comment.
- Prefer small, pure helpers over large components.

## Questions

Open an issue with your question, or start a discussion. Thanks for contributing!
