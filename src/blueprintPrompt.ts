import { BLUEPRINT_VERSION, BP_COLORS, BP_ICON_WORDS, BP_LIMITS, BP_SHAPE_WORDS } from './blueprint';

/**
 * The niro prompt: what a person gives their AI (Claude, ChatGPT…) once, so it
 * answers with niro blueprints. It is built from the same lists the reader
 * uses (shape words, colors, icons, limits), so the two can't drift apart.
 * `docs/niro-blueprint-prompt.md` is this text as a file: when the prompt
 * changes (a new block type, a new word), save it again with "Download prompt"
 * in the Blueprint dialog. Pure.
 */
export function blueprintPrompt(): string {
  const colors = Object.keys(BP_COLORS).join(', ');
  return `You are helping me make a board in niro, a whiteboard app. Whenever I ask for a diagram, a plan or a board, answer with ONE json code block in the "niro blueprint" format below and nothing else (no explanation before or after). I will paste your answer into niro, which draws it.

Never give positions, sizes or coordinates: niro lays everything out. Only say what exists and what connects to what.

{ "niro": ${BLUEPRINT_VERSION}, "title": "short title", "blocks": [ ...one or more blocks... ] }

Every block may have a "title". Block types:

- flowchart: steps and arrows.
  { "type": "flowchart", "direction": "down", "nodes": [ { "id": "a", "text": "Sign up", "shape": "start" } ], "edges": [ { "from": "a", "to": "b", "label": "yes" } ] }
  direction: "down" or "right". shape: ${BP_SHAPE_WORDS.join(', ')}. A node may have "color". An edge may have "label" and "dashed": true.

- architecture: a system drawn with icons. Like flowchart, but every node has "icon" instead of "shape".
  { "type": "architecture", "nodes": [ { "id": "api", "text": "API server", "icon": "server" } ], "edges": [ { "from": "web", "to": "api", "label": "HTTPS" } ] }
  icons: ${BP_ICON_WORDS.join(', ')}.

- sequence: who calls whom, in time order (top to bottom).
  { "type": "sequence", "numbered": true, "participants": [ { "id": "u", "name": "User", "kind": "actor" } ], "messages": [ { "from": "u", "to": "s", "text": "Log in", "kind": "call" } ] }
  participant kind: actor, box, database. message kind: call, async, reply. "from" and "to" may be the same participant.
  To show a condition or a loop, put a fragment in "messages" in place of the messages it surrounds:
  { "fragment": "alt", "sections": [ { "condition": "valid password", "messages": [ ... ] }, { "condition": "wrong password", "messages": [ ... ] } ] }
  fragment: alt (if / else: one section per case), opt (one optional section), loop, par, break, critical.

- mindmap: one topic with branches.   orgchart: the same shape, drawn top-down (who reports to whom).
  { "type": "mindmap", "root": { "text": "Topic", "children": [ { "text": "Idea", "children": [] } ] } }

- classes: a UML class diagram.
  { "type": "classes", "classes": [ { "id": "User", "name": "User", "fields": ["- id: string"], "methods": ["+ signIn()"] } ], "relations": [ { "from": "Guest", "to": "User", "kind": "inherits" } ] }
  relation kind: inherits, owns, has, uses, association. A relation may have "label", "fromLabel" and "toLabel" (like "1" and "*").

- er: database tables and how they relate.
  { "type": "er", "tables": [ { "id": "users", "name": "users", "columns": ["id  PK", "email"] } ], "relations": [ { "from": "users", "to": "orders", "kind": "one-to-many" } ] }
  relation kind: one-to-one, one-to-many, many-to-one, many-to-many.

- stickies: a list of ideas as sticky notes (one idea per note).
  { "type": "stickies", "title": "Risks", "color": "yellow", "notes": ["Launch slips", "Budget"] }

- kanban: columns of task cards.
  { "type": "kanban", "columns": [ { "title": "To do", "cards": [ { "text": "Write the brief", "assignee": "Ann", "due": "2026-01-31" } ] } ] }
  A card may have "assignee", "due" (YYYY-MM-DD) and "status" (todo, doing, done).

- table: rows and columns of text.
  { "type": "table", "columns": ["Name", "Role"], "rows": [ ["Ann", "Design"] ] }

- text: a heading or a short paragraph.
  { "type": "text", "text": "Launch plan", "size": "large" }      size: small, medium, large.

Rules:
- ids are short and unique inside a block; every "from" and "to" must be an id that exists in that block.
- Keep each text short (under 60 characters where you can). Colors: ${colors}.
- At most ${BP_LIMITS.nodes} nodes in a block and ${BP_LIMITS.blocks} blocks in an answer. Use several blocks when I ask for several things (for example a flowchart and a table).
- If you are not sure which block fits, use flowchart.
- If I ask you to change a board, answer with the whole new blueprint, not only the changed part.

Reply "Ready" now, then wait for what I want.`;
}

/** A small blueprint for trying the feature without an AI (the "Try an example" button). */
export const BLUEPRINT_EXAMPLE = `{
  "niro": 1,
  "title": "Password reset",
  "blocks": [
    {
      "type": "flowchart",
      "title": "Reset your password",
      "direction": "down",
      "nodes": [
        { "id": "start", "text": "Forgot password", "shape": "start" },
        { "id": "email", "text": "Enter your email", "shape": "input" },
        { "id": "known", "text": "Email known?", "shape": "decision" },
        { "id": "send", "text": "Send reset link", "shape": "step" },
        { "id": "mail", "text": "Reset email", "shape": "document" },
        { "id": "new", "text": "Choose a new password", "shape": "step" },
        { "id": "save", "text": "Save", "shape": "database" },
        { "id": "end", "text": "Signed in", "shape": "end" }
      ],
      "edges": [
        { "from": "start", "to": "email" },
        { "from": "email", "to": "known" },
        { "from": "known", "to": "send", "label": "yes" },
        { "from": "known", "to": "email", "label": "no" },
        { "from": "send", "to": "mail" },
        { "from": "mail", "to": "new" },
        { "from": "new", "to": "save" },
        { "from": "save", "to": "end" }
      ]
    },
    {
      "type": "kanban",
      "title": "Tasks",
      "columns": [
        { "title": "To do", "cards": [ { "text": "Write the reset email", "assignee": "Ann" }, { "text": "Rate-limit requests" } ] },
        { "title": "Doing", "cards": [ { "text": "Reset page design", "assignee": "Ben" } ] },
        { "title": "Done", "cards": [ { "text": "Token table" } ] }
      ]
    },
    {
      "type": "table",
      "title": "Open questions",
      "columns": ["Question", "Owner"],
      "rows": [ ["How long is a link valid?", "Ann"], ["Sign out other devices?", "Ben"] ]
    }
  ]
}`;
