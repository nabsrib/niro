/**
 * Mermaid text → niro blueprint (blueprint.ts). Mermaid is the diagram text
 * every AI already writes ("flowchart TD", "sequenceDiagram"…), so pasting it
 * works even when the niro prompt wasn't used. This reads the common part of
 * five diagram kinds (flowchart / graph, sequenceDiagram, mindmap,
 * classDiagram, erDiagram) into a blueprint as plain data; `readBlueprint` then
 * checks it like any other. Styling lines, notes, subgraph boxes and rarer
 * syntax are left out and reported. Pure.
 */

export interface MermaidResult {
  /** The blueprint as plain data (not yet checked), or null when the text isn't a diagram this reads. */
  data: { niro: number; title: string; blocks: Record<string, unknown>[] } | null;
  problems: string[];
}

const KINDS = /^\s*(flowchart|graph|sequenceDiagram|mindmap|classDiagram(?:-v2)?|erDiagram)\b/m;

/** The Mermaid text inside pasted text: a ```mermaid block, or the text itself. */
function body(source: string): string {
  const fence = /```(?:mermaid)?\s*([\s\S]*?)```/i.exec(source);
  return (fence ? fence[1] : source).replace(/\r\n?/g, '\n');
}

/** Whether pasted text looks like a Mermaid diagram this can read. */
export function looksLikeMermaid(source: string): boolean {
  if (source.length > 200_000) return false;
  const first = body(source)
    .split('\n')
    .map((l) => l.trim())
    .find((l) => l && !l.startsWith('%%') && l !== '---' && !/^title\s*:/i.test(l) && !/^config\s*:/i.test(l));
  return !!first && KINDS.test(first) && first.search(KINDS) === 0;
}

/** Text as shown: quotes and Markdown marks off, <br> as a space. */
const clean = (t: string) =>
  t
    .trim()
    .replace(/^["'`]+|["'`]+$/g, '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/\*\*|__/g, '')
    .replace(/&quot;|#quot;/g, '"')
    .replace(/&amp;/g, '&')
    .trim();

export function readMermaid(source: string): MermaidResult {
  const problems: string[] = [];
  // Drop comments, the optional front matter (--- title: … ---) and blank lines.
  let title = 'Diagram';
  let inFront = false;
  const lines: string[] = [];
  for (const raw of body(source).split('\n')) {
    const l = raw.replace(/%%.*$/, '');
    const t = l.trim();
    if (!lines.length && t === '---') {
      inFront = !inFront;
      continue;
    }
    if (inFront) {
      const m = /^title\s*:\s*(.+)$/i.exec(t);
      if (m) title = clean(m[1]);
      continue;
    }
    if (t) lines.push(l);
  }
  const head = lines[0]?.trim() ?? '';
  const kind = KINDS.exec(head)?.[1] ?? '';
  const rest = lines.slice(1);
  let block: Record<string, unknown> | null = null;
  if (kind === 'flowchart' || kind === 'graph') block = flowchart(head, rest, problems);
  else if (kind === 'sequenceDiagram') block = sequence(rest, problems);
  else if (kind === 'mindmap') block = mindmap(rest);
  else if (kind.startsWith('classDiagram')) block = classes(rest, problems);
  else if (kind === 'erDiagram') block = er(rest, problems);
  if (!block) return { data: null, problems: problems.length ? problems : ['This Mermaid diagram type isn’t supported (flowchart, sequenceDiagram, mindmap, classDiagram and erDiagram are).'] };
  return { data: { niro: 1, title, blocks: [block] }, problems };
}

// ---------- flowchart ----------

/** Node shapes: opening and closing marks, and the blueprint shape word. Longer marks first. */
const SHAPES: [open: string, close: string, shape: string][] = [
  ['([', '])', 'pill'],
  ['[[', ']]', 'rect'],
  ['[(', ')]', 'cylinder'],
  ['((', '))', 'ellipse'],
  ['{{', '}}', 'hexagon'],
  ['[/', '/]', 'parallelogram'],
  ['[\\', '\\]', 'parallelogram'],
  ['[/', '\\]', 'parallelogram'],
  ['[\\', '/]', 'parallelogram'],
  ['[', ']', 'rect'],
  ['(', ')', 'round'],
  ['{', '}', 'diamond'],
  ['>', ']', 'rect'],
];

const ID = /^[A-Za-z0-9_À-￿]+/;
/** A link with its text in the middle: `-- text -->`, `-. text .->`, `== text ==>`. */
const LINK_TEXT = /^\s*(--|==|-\.)\s*([^-=.|>][^|>]*?)\s*(-{2,}|={2,}|\.-+)([>xo])?/;
/** A plain link, with an optional `|text|` after it. */
const LINK = /^\s*[<xo]?(-{2,}|={2,}|-\.+-|~{3,})([>xo])?(?:\s*\|([^|]*)\|)?/;

function flowchart(head: string, lines: string[], problems: string[]): Record<string, unknown> | null {
  const dir = /\b(TB|TD|BT|LR|RL)\b/.exec(head)?.[1] ?? 'TD';
  const nodes = new Map<string, { id: string; text: string; shape?: string }>();
  const edges: { from: string; to: string; label?: string; dashed?: boolean }[] = [];
  let skippedStyle = false;
  let subgraphs = false;

  const note = (id: string, text?: string, shape?: string) => {
    const cur = nodes.get(id);
    if (!cur) nodes.set(id, { id, text: text ?? id, shape });
    else if (text !== undefined) nodes.set(id, { id, text, shape: shape ?? cur.shape });
  };

  /** One or more nodes joined by "&" at the start of `s`; returns their ids and what is left. */
  const readNodes = (s: string): { ids: string[]; rest: string } | null => {
    const ids: string[] = [];
    let rest = s;
    for (;;) {
      rest = rest.replace(/^\s+/, '');
      const m = ID.exec(rest);
      if (!m) return ids.length ? { ids, rest } : null;
      const id = m[0];
      rest = rest.slice(id.length);
      let found = false;
      for (const [open, close, shape] of SHAPES) {
        if (!rest.startsWith(open)) continue;
        const end = rest.indexOf(close, open.length);
        if (end < 0) continue;
        note(id, clean(rest.slice(open.length, end)), shape);
        rest = rest.slice(end + close.length);
        found = true;
        break;
      }
      if (!found) note(id);
      // A class mark (":::name") is styling.
      rest = rest.replace(/^:::[\w-]+/, '');
      ids.push(id);
      const and = /^\s*&/.exec(rest);
      if (!and) return { ids, rest };
      rest = rest.slice(and[0].length);
    }
  };

  for (const line of lines.flatMap((l) => l.split(';'))) {
    const t = line.trim();
    if (!t) continue;
    if (/^(style|classDef|class|linkStyle|click|direction)\b/.test(t)) {
      skippedStyle ||= !/^direction\b/.test(t);
      continue;
    }
    if (/^subgraph\b/.test(t) || t === 'end') {
      subgraphs ||= t !== 'end';
      continue;
    }
    let cur = readNodes(t);
    if (!cur) {
      problems.push(`Flowchart line not understood: "${t.slice(0, 60)}".`);
      continue;
    }
    // Chains: A --> B --> C.
    while (cur.rest.trim()) {
      let label: string | undefined;
      let dashed = false;
      let after: string;
      const withText = LINK_TEXT.exec(cur.rest);
      const plain = withText ? null : LINK.exec(cur.rest);
      if (withText) {
        label = clean(withText[2]);
        dashed = withText[1] === '-.';
        after = cur.rest.slice(withText[0].length);
      } else if (plain) {
        label = plain[3] !== undefined ? clean(plain[3]) : undefined;
        dashed = plain[1].includes('.');
        after = cur.rest.slice(plain[0].length);
      } else {
        problems.push(`Flowchart line not understood: "${t.slice(0, 60)}".`);
        break;
      }
      const next = readNodes(after);
      if (!next) {
        problems.push(`Flowchart line not understood: "${t.slice(0, 60)}".`);
        break;
      }
      for (const from of cur.ids) for (const to of next.ids) edges.push({ from, to, ...(label ? { label } : {}), ...(dashed ? { dashed } : {}) });
      cur = next;
    }
  }
  if (!nodes.size) return null;
  if (subgraphs) problems.push('Subgraph boxes are left out (their nodes and arrows are drawn).');
  if (skippedStyle) problems.push('Mermaid styling (style, classDef, click) is left out.');
  // Rounded boxes named Start / End are flowchart terminators.
  const list = [...nodes.values()].map((n) => {
    const terminal = n.shape === 'pill' || n.shape === 'round' || n.shape === 'ellipse';
    const role = terminal && /^(start|begin)\b/i.test(n.text) ? 'start' : terminal && /^(end|stop|done|finish)\b/i.test(n.text) ? 'end' : undefined;
    return { id: n.id, text: n.text, shape: role ?? n.shape ?? 'step' };
  });
  return { type: 'flowchart', direction: dir === 'LR' || dir === 'RL' ? 'right' : 'down', nodes: list, edges };
}

// ---------- sequence ----------

const MESSAGE = /^(.+?)\s*(--?>>|--?\)|--?x|--?>)\s*[+-]?\s*(.+?)\s*:\s*(.*)$/;

function sequence(lines: string[], problems: string[]): Record<string, unknown> | null {
  const people = new Map<string, { id: string; name: string; kind: string }>();
  // Messages, with fragments (alt, loop…) as entries holding their own sections of messages.
  const messages: unknown[] = [];
  /** Open blocks, innermost last: a fragment, or (op null) a `rect` / `box` whose messages just pass through. */
  const open: { op: string | null; into: unknown[]; sections: { condition: string; messages: unknown[] }[] }[] = [];
  const target = () => {
    const top = open[open.length - 1];
    return top ? (top.op ? top.sections[top.sections.length - 1].messages : top.into) : messages;
  };
  let numbered = false;
  let left = false;
  const person = (id: string, name?: string, kind?: string) => {
    const cur = people.get(id);
    if (!cur) people.set(id, { id, name: name ?? id, kind: kind ?? 'box' });
    else if (name || kind) people.set(id, { id, name: name ?? cur.name, kind: kind ?? cur.kind });
  };
  for (const line of lines) {
    const t = line.trim();
    const decl = /^(participant|actor)\s+(.+?)(?:\s+as\s+(.+))?$/i.exec(t);
    if (decl) {
      const id = clean(decl[2]);
      const name = decl[3] ? clean(decl[3]) : id;
      person(id, name, decl[1].toLowerCase() === 'actor' ? 'actor' : /\b(db|database)\b/i.test(name) ? 'database' : 'box');
      continue;
    }
    if (/^autonumber\b/i.test(t)) {
      numbered = true;
      continue;
    }
    // Fragments: "alt condition" … "else condition" … "end" (also opt, loop, par / and, critical / option, break).
    const frag = /^(alt|opt|loop|par|critical|break)\b\s*(.*)$/i.exec(t);
    if (frag) {
      open.push({ op: frag[1].toLowerCase(), into: target(), sections: [{ condition: clean(frag[2]), messages: [] }] });
      continue;
    }
    const next = /^(else|and|option)\b\s*(.*)$/i.exec(t);
    if (next) {
      const top = open[open.length - 1];
      if (top?.op) top.sections.push({ condition: clean(next[2]), messages: [] });
      continue;
    }
    // A colored background or a participant box: no fragment, but its "end" must be matched.
    if (/^(rect|box)\b/i.test(t)) {
      open.push({ op: null, into: target(), sections: [] });
      continue;
    }
    if (/^end\b/i.test(t)) {
      const done = open.pop();
      if (done?.op) done.into.push({ fragment: done.op, sections: done.sections });
      continue;
    }
    if (/^(note|activate|deactivate|create|destroy|title|link|links)\b/i.test(t)) {
      left ||= !/^title\b/i.test(t);
      continue;
    }
    const m = MESSAGE.exec(t);
    if (!m) {
      problems.push(`Sequence line not understood: "${t.slice(0, 60)}".`);
      continue;
    }
    const from = clean(m[1]);
    const to = clean(m[3]);
    person(from);
    person(to);
    const arrow = m[2];
    target().push({ from, to, text: clean(m[4]), kind: arrow.startsWith('--') ? 'reply' : arrow.endsWith(')') ? 'async' : 'call' });
  }
  // A fragment the text never closed still counts.
  while (open.length) {
    const done = open.pop()!;
    if (done.op) done.into.push({ fragment: done.op, sections: done.sections });
  }
  if (!people.size) return null;
  if (left) problems.push('Notes and activation marks are left out (add activation bars from the lifeline’s toolbar).');
  return { type: 'sequence', numbered, participants: [...people.values()], messages };
}

// ---------- mind map ----------

type Tree = { text: string; children: Tree[] };

function mindmap(lines: string[]): Record<string, unknown> | null {
  const stack: { indent: number; node: Tree }[] = [];
  let root: Tree | null = null;
  for (const line of lines) {
    const t = line.trim();
    // Icons and classes are styling.
    if (/^::icon\(/.test(t) || /^:::/.test(t)) continue;
    const indent = line.length - line.trimStart().length;
    // "id[Text]", "id((Text))", "(Text)"… or just the text.
    // (The mark must touch the id: "Idea (v2)" is plain text.)
    const shaped = /^[\w-]*(?:\(\(|\[\[|\{\{|\)\)|\(|\[|\{)(.+?)(?:\)\)|\]\]|\}\}|\(\(|\)|\]|\})\s*$/.exec(t);
    const node: Tree = { text: clean(shaped ? shaped[1] : t), children: [] };
    if (!node.text) continue;
    // The first line is the centre; everything else hangs under it by its indent.
    if (!root) {
      root = node;
      stack.push({ indent: -1, node });
      continue;
    }
    while (stack.length > 1 && stack[stack.length - 1].indent >= indent) stack.pop();
    stack[stack.length - 1].node.children.push(node);
    stack.push({ indent, node });
  }
  return root ? { type: 'mindmap', root } : null;
}

// ---------- class diagram ----------

const RELATION = /^([\w.]+)\s*(?:"([^"]*)")?\s*(<\|--|--\|>|<\|\.\.|\.\.\|>|\*--|--\*|o--|--o|<--|-->|<\.\.|\.\.>|--|\.\.)\s*(?:"([^"]*)")?\s*([\w.]+)\s*(?::\s*(.*))?$/;
/** What each class relation mark means, and whether it reads right-to-left. */
const RELATION_KIND: Record<string, [kind: string, flip: boolean]> = {
  '<|--': ['inherits', true],
  '--|>': ['inherits', false],
  '<|..': ['inherits', true],
  '..|>': ['inherits', false],
  '*--': ['owns', false],
  '--*': ['owns', true],
  'o--': ['has', false],
  '--o': ['has', true],
  '-->': ['association', false],
  '<--': ['association', true],
  '..>': ['uses', false],
  '<..': ['uses', true],
  '--': ['association', false],
  '..': ['association', false],
};

function classes(lines: string[], problems: string[]): Record<string, unknown> | null {
  const list = new Map<string, { id: string; name: string; fields: string[]; methods: string[] }>();
  const relations: Record<string, unknown>[] = [];
  const cls = (name: string) => {
    if (!list.has(name)) list.set(name, { id: name, name, fields: [], methods: [] });
    return list.get(name)!;
  };
  const member = (c: ReturnType<typeof cls>, m: string) => {
    const text = clean(m);
    if (text) (text.includes('(') ? c.methods : c.fields).push(text);
  };
  let open: ReturnType<typeof cls> | null = null;
  for (const line of lines) {
    const t = line.trim();
    if (open) {
      if (t.startsWith('}')) open = null;
      else member(open, t);
      continue;
    }
    if (/^(direction|note|click|link|callback|style|classDef|cssClass|namespace|\}|<<)/.test(t)) continue;
    const decl = /^class\s+([\w.]+)(?:\s*\["[^"]*"\])?(?:\s*~[^~]*~)?(?:\s*:::[\w-]+)?\s*(\{)?\s*(\})?\s*$/.exec(t);
    if (decl) {
      const c = cls(decl[1]);
      if (decl[2] && !decl[3]) open = c;
      continue;
    }
    const rel = RELATION.exec(t);
    if (rel) {
      const [kind, flip] = RELATION_KIND[rel[3]];
      const a = cls(rel[1]).id;
      const b = cls(rel[5]).id;
      relations.push({
        from: flip ? b : a,
        to: flip ? a : b,
        kind,
        ...(rel[6] ? { label: clean(rel[6]) } : {}),
        ...((flip ? rel[4] : rel[2]) ? { fromLabel: flip ? rel[4] : rel[2] } : {}),
        ...((flip ? rel[2] : rel[4]) ? { toLabel: flip ? rel[2] : rel[4] } : {}),
      });
      continue;
    }
    // "ClassName : member".
    const m = /^([\w.]+)\s*:\s*(.+)$/.exec(t);
    if (m) member(cls(m[1]), m[2]);
    else problems.push(`Class diagram line not understood: "${t.slice(0, 60)}".`);
  }
  return list.size ? { type: 'classes', classes: [...list.values()], relations } : null;
}

// ---------- ER diagram ----------

const ER_RELATION = /^([\w-]+)\s+([|}o]{1,2})(--|\.\.)([|{o]{1,2})\s+([\w-]+)\s*(?::\s*(.*))?$/;

function er(lines: string[], problems: string[]): Record<string, unknown> | null {
  const tables = new Map<string, { id: string; name: string; columns: string[] }>();
  const relations: Record<string, unknown>[] = [];
  const table = (name: string) => {
    if (!tables.has(name)) tables.set(name, { id: name, name, columns: [] });
    return tables.get(name)!;
  };
  let open: ReturnType<typeof table> | null = null;
  for (const line of lines) {
    const t = line.trim();
    if (open) {
      if (t.startsWith('}')) {
        open = null;
        continue;
      }
      // "type name PK "comment"": shown as "name  PK".
      const parts = t.replace(/"[^"]*"/g, '').trim().split(/\s+/);
      const name = parts[1] ?? parts[0];
      const key = parts.slice(2).join(' ').replace(/,/g, ' ').trim();
      if (name) open.columns.push(key ? `${name}  ${key}` : name);
      continue;
    }
    const decl = /^([\w-]+)\s*(?:\["[^"]*"\])?\s*\{\s*$/.exec(t);
    if (decl) {
      open = table(decl[1]);
      continue;
    }
    const rel = ER_RELATION.exec(t);
    if (rel) {
      const leftMany = rel[2].includes('}');
      const rightMany = rel[4].includes('{');
      relations.push({
        from: table(rel[1]).id,
        to: table(rel[5]).id,
        kind: leftMany && rightMany ? 'many-to-many' : leftMany ? 'many-to-one' : rightMany ? 'one-to-many' : 'one-to-one',
        ...(rel[6] ? { label: clean(rel[6]) } : {}),
      });
      continue;
    }
    if (/^[\w-]+$/.test(t)) table(t);
    else if (!/^(direction|style|classDef)\b/.test(t)) problems.push(`ER diagram line not understood: "${t.slice(0, 60)}".`);
  }
  return tables.size ? { type: 'er', tables: [...tables.values()], relations } : null;
}
