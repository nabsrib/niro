import type { FragmentOp, LifelineHead, MessageKind, ShapeKind, TaskStatus } from './types';
import { ICONS, iconDef, searchIcons } from './iconLibrary';

/**
 * niro Blueprint: a description of a board written by an AI (or by hand) as
 * JSON, with no positions or sizes: only what exists and what connects to
 * what. `readBlueprint` checks such text and turns it into a `Blueprint`
 * (forgiving: unknown fields are ignored, missing ones get defaults, words like
 * "decision" or "blue" become niro's shapes and colors, and everything it could
 * not use is listed in `problems`). `blueprintBuild.ts` then builds real items
 * and lays them out. Pure.
 *
 * When niro gets a new item type or module, give it a block here (or add it to
 * an existing block), teach `blueprintBuild.ts` to build it and add it to the
 * prompt in `blueprintPrompt.ts`: see CONTRIBUTING.md.
 */

export const BLUEPRINT_VERSION = 1;

/** Limits, so a runaway answer can't flood the board. */
export const BP_LIMITS = { blocks: 12, nodes: 60, edges: 120, notes: 80, columns: 8, cards: 30, rows: 60, cols: 12, depth: 6, text: 300 };

/** Color words the AI may use, and niro's color for each. */
export const BP_COLORS: Record<string, string> = {
  yellow: '#FFF9B1',
  gold: '#FFD02F',
  orange: '#FF9D48',
  red: '#FFB3B3',
  pink: '#F5B6CF',
  purple: '#C6A2D2',
  blue: '#A6CCF5',
  green: '#93D275',
  lime: '#D5F692',
  grey: '#E9EAF0',
  white: '#FFFFFF',
  dark: '#1A1A1A',
};
const COLOR_ALIASES: Record<string, string> = { gray: 'grey', black: 'dark', violet: 'purple', teal: 'blue', cyan: 'blue' };

/** Flowchart shape words (the first seven are the ones the prompt teaches) and niro's shape for each. */
export const BP_SHAPES: Record<string, ShapeKind | 'ellipse'> = {
  start: 'pill',
  end: 'pill',
  step: 'rect',
  decision: 'diamond',
  input: 'parallelogram',
  document: 'document',
  database: 'cylinder',
  // Other words AIs tend to use.
  process: 'rect',
  action: 'rect',
  task: 'rect',
  box: 'rect',
  rect: 'rect',
  rectangle: 'rect',
  round: 'round',
  rounded: 'round',
  terminator: 'pill',
  pill: 'pill',
  condition: 'diamond',
  diamond: 'diamond',
  question: 'diamond',
  output: 'parallelogram',
  io: 'parallelogram',
  data: 'parallelogram',
  parallelogram: 'parallelogram',
  cylinder: 'cylinder',
  storage: 'cylinder',
  hexagon: 'hexagon',
  circle: 'ellipse',
  ellipse: 'ellipse',
  note: 'bubble',
};
/** The shape words the prompt lists. */
export const BP_SHAPE_WORDS = ['start', 'end', 'step', 'decision', 'input', 'document', 'database'];

export interface BpNode {
  id: string;
  text: string;
  shape: ShapeKind | 'ellipse';
  /** Whether the AI called it a start / end (they get their own colors). */
  role?: 'start' | 'end';
  fill?: string;
  /** Architecture blocks: an icon id from the icon library. */
  icon?: string;
}
export interface BpEdge {
  from: string;
  to: string;
  label?: string;
  dashed?: boolean;
}
export interface BpTree {
  text: string;
  children: BpTree[];
}
/**
 * A sequence fragment: the box around messages `start`..`end` (indexes into the
 * block's `messages`), with its sections (each a condition and its first message).
 */
export interface BpFragment {
  op: FragmentOp;
  start: number;
  end: number;
  sections: { guard: string; start: number }[];
}
/** Fragment words an AI (or Mermaid) may use. */
const FRAGMENT_WORDS: Record<string, FragmentOp> = { alt: 'alt', opt: 'opt', loop: 'loop', par: 'par', break: 'break', critical: 'critical', else: 'alt', optional: 'opt', parallel: 'par' };

export type ClassRelation = 'inherits' | 'owns' | 'has' | 'uses' | 'association';
export type ErRelation = 'one-to-one' | 'one-to-many' | 'many-to-one' | 'many-to-many';
export interface BpCard {
  text: string;
  assignee?: string;
  due?: string;
  status?: TaskStatus;
}

export type BpBlock = { title?: string } & (
  | { type: 'flowchart' | 'architecture'; direction: 'down' | 'right'; nodes: BpNode[]; edges: BpEdge[] }
  | {
      type: 'sequence';
      numbered: boolean;
      participants: { id: string; name: string; kind: LifelineHead }[];
      messages: { from: string; to: string; text: string; kind: MessageKind }[];
      /** Boxes around runs of messages (alt, loop…). */
      fragments: BpFragment[];
    }
  | { type: 'mindmap' | 'orgchart'; root: BpTree }
  | {
      type: 'classes';
      classes: { id: string; name: string; fields: string[]; methods: string[] }[];
      relations: { from: string; to: string; kind: ClassRelation; label?: string; fromLabel?: string; toLabel?: string }[];
    }
  | { type: 'er'; tables: { id: string; name: string; columns: string[] }[]; relations: { from: string; to: string; kind: ErRelation; label?: string }[] }
  | { type: 'stickies'; fill: string; notes: string[] }
  | { type: 'kanban'; columns: { title: string; cards: BpCard[] }[] }
  | { type: 'table'; columns: string[]; rows: string[][] }
  | { type: 'text'; text: string; size: 'small' | 'medium' | 'large' }
);

export interface Blueprint {
  title: string;
  blocks: BpBlock[];
}

/** Every block type, with the other names an AI might use for it. */
const BLOCK_TYPES: Record<string, BpBlock['type']> = {
  flowchart: 'flowchart',
  flow: 'flowchart',
  process: 'flowchart',
  diagram: 'flowchart',
  architecture: 'architecture',
  system: 'architecture',
  infrastructure: 'architecture',
  sequence: 'sequence',
  sequencediagram: 'sequence',
  mindmap: 'mindmap',
  orgchart: 'orgchart',
  tree: 'orgchart',
  classes: 'classes',
  class: 'classes',
  classdiagram: 'classes',
  uml: 'classes',
  er: 'er',
  erd: 'er',
  erdiagram: 'er',
  schema: 'er',
  database: 'er',
  stickies: 'stickies',
  sticky: 'stickies',
  notes: 'stickies',
  kanban: 'kanban',
  table: 'table',
  grid: 'table',
  text: 'text',
  heading: 'text',
};
export const BP_BLOCK_TYPES = ['flowchart', 'architecture', 'sequence', 'mindmap', 'orgchart', 'classes', 'er', 'stickies', 'kanban', 'table', 'text'] as const;

type Raw = Record<string, unknown>;
const isObj = (v: unknown): v is Raw => typeof v === 'object' && v !== null && !Array.isArray(v);
const list = (v: unknown, max: number): unknown[] => (Array.isArray(v) ? v.slice(0, max) : []);
/** A short text from anything text-like (numbers too), trimmed and cut to `max`. */
const text = (v: unknown, max = BP_LIMITS.text): string => (typeof v === 'string' || typeof v === 'number' ? String(v).trim().slice(0, max) : '');
const word = (v: unknown) => text(v, 40).toLowerCase().replace(/[\s_-]+/g, '');

/** A color word or hex code as a hex color, or undefined. */
export function bpColor(v: unknown): string | undefined {
  const raw = text(v, 20).toLowerCase();
  if (/^#[0-9a-f]{6}$/.test(raw)) return raw.toUpperCase();
  return BP_COLORS[COLOR_ALIASES[raw] ?? raw];
}

/** The JSON inside pasted text: a ```json code block, or from the first "{" to the last "}". */
function extractJson(source: string): string | null {
  const fence = /```(?:json|jsonc|niro)?\s*([\s\S]*?)```/i.exec(source);
  const body = fence ? fence[1] : source;
  const a = body.indexOf('{');
  const b = body.lastIndexOf('}');
  return a >= 0 && b > a ? body.slice(a, b + 1) : null;
}

/** Whether pasted text looks like a blueprint (cheap check, before parsing). */
export function looksLikeBlueprint(source: string): boolean {
  if (source.length > 400_000 || !source.includes('"blocks"')) return false;
  const t = source.trimStart();
  // Also with words around the code block (an AI's whole answer, or niro's own "Copy as blueprint").
  return (t.startsWith('{') || t.startsWith('```') || /"niro"\s*:/.test(source)) && /"type"\s*:/.test(source);
}

export interface ReadResult {
  /** The blueprint, or null when the text could not be used at all. */
  blueprint: Blueprint | null;
  /** What was fixed, skipped or wrong, in plain words (for the user and to send back to the AI). */
  problems: string[];
}

/** Read blueprint text (see the file comment). */
export function readBlueprint(source: string): ReadResult {
  const problems: string[] = [];
  const json = extractJson(source);
  if (!json) return { blueprint: null, problems: ['No blueprint found: the text has no { … } block.'] };
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch (err) {
    return { blueprint: null, problems: [`The blueprint is not valid JSON (${err instanceof Error ? err.message : 'syntax error'}).`] };
  }
  // A lone block (no "blocks" list) is accepted too.
  const rawBlocks = isObj(data) && Array.isArray(data.blocks) ? data.blocks : isObj(data) && data.type ? [data] : Array.isArray(data) ? data : null;
  if (!rawBlocks) return { blueprint: null, problems: ['The blueprint needs a "blocks" list.'] };
  if (rawBlocks.length > BP_LIMITS.blocks) problems.push(`Only the first ${BP_LIMITS.blocks} blocks were used.`);
  const blocks: BpBlock[] = [];
  rawBlocks.slice(0, BP_LIMITS.blocks).forEach((raw, i) => {
    const where = `Block ${i + 1}`;
    if (!isObj(raw)) return void problems.push(`${where} is not an object: skipped.`);
    const type = BLOCK_TYPES[word(raw.type)];
    if (!type) return void problems.push(`${where}: unknown type "${text(raw.type, 30)}" (use one of: ${BP_BLOCK_TYPES.join(', ')}): skipped.`);
    const block = readBlock(type, raw, `${where} (${type})`, problems);
    if (block) blocks.push({ ...block, ...(text(raw.title, 120) ? { title: text(raw.title, 120) } : {}) });
  });
  if (!blocks.length) return { blueprint: null, problems: problems.length ? problems : ['The blueprint has no blocks.'] };
  return { blueprint: { title: (isObj(data) && text(data.title, 80)) || 'Blueprint', blocks }, problems };
}

/** Ids as the AI wrote them (text or number), made unique; items without one get `n1`, `n2`… */
function makeIds(raws: Raw[], where: string, problems: string[]): string[] {
  const seen = new Set<string>();
  return raws.map((r, i) => {
    let id = text(r.id, 60) || `n${i + 1}`;
    if (seen.has(id)) {
      problems.push(`${where}: id "${id}" is used twice; the second one was renamed.`);
      id = `${id}_${i + 1}`;
    }
    seen.add(id);
    return id;
  });
}

/** Find the id an edge end means: the id itself, or (forgiving) an item whose text is exactly that. */
function resolve(ref: unknown, ids: string[], labels: string[]): string | null {
  const r = text(ref, 120);
  if (ids.includes(r)) return r;
  const byLabel = labels.findIndex((l) => l && l.toLowerCase() === r.toLowerCase());
  return byLabel >= 0 ? ids[byLabel] : null;
}

function readBlock(type: BpBlock['type'], raw: Raw, where: string, problems: string[]): BpBlock | null {
  const cut = (items: unknown[], max: number, what: string) => {
    if (Array.isArray(items) && items.length > max) problems.push(`${where}: only the first ${max} ${what} were used.`);
    return list(items, max).filter(isObj);
  };
  switch (type) {
    case 'flowchart':
    case 'architecture': {
      const rawNodes = cut(raw.nodes as unknown[], BP_LIMITS.nodes, 'nodes');
      if (!rawNodes.length) return void problems.push(`${where} has no nodes: skipped.`), null;
      const ids = makeIds(rawNodes, where, problems);
      const nodes: BpNode[] = rawNodes.map((n, i) => {
        const label = text(n.text ?? n.label ?? n.name);
        const shapeWord = word(n.shape ?? n.kind);
        const shape = BP_SHAPES[shapeWord];
        if (type === 'flowchart' && shapeWord && !shape) problems.push(`${where}: unknown shape "${text(n.shape ?? n.kind, 30)}" on "${label || ids[i]}": drawn as a step.`);
        const node: BpNode = { id: ids[i], text: label, shape: shape ?? 'rect', fill: bpColor(n.color ?? n.fill) };
        if (shapeWord === 'start' || shapeWord === 'end') node.role = shapeWord;
        if (type === 'architecture') {
          const wanted = text(n.icon, 40).toLowerCase();
          const icon = iconDef(wanted)?.id ?? searchIcons(wanted || label)[0]?.id;
          if (wanted && !iconDef(wanted)) problems.push(`${where}: no icon called "${wanted}"${icon ? `; used "${icon}"` : '; used a box'}.`);
          node.icon = icon ?? 'package';
        }
        return node;
      });
      const labels = nodes.map((n) => n.text);
      const edges: BpEdge[] = [];
      for (const e of cut((raw.edges ?? raw.arrows ?? raw.links) as unknown[], BP_LIMITS.edges, 'arrows')) {
        const from = resolve(e.from ?? e.source, ids, labels);
        const to = resolve(e.to ?? e.target, ids, labels);
        if (!from || !to) {
          problems.push(`${where}: arrow ${text(e.from ?? e.source, 30)} → ${text(e.to ?? e.target, 30)} points to a node that doesn't exist: skipped.`);
          continue;
        }
        edges.push({ from, to, ...(text(e.label ?? e.text, 80) ? { label: text(e.label ?? e.text, 80) } : {}), ...(e.dashed === true ? { dashed: true } : {}) });
      }
      const dir = word(raw.direction);
      const direction = dir === 'right' || dir === 'lr' || dir === 'horizontal' ? 'right' : dir === 'down' || dir === 'td' || dir === 'tb' ? 'down' : type === 'architecture' ? 'right' : 'down';
      return { type, direction, nodes, edges };
    }
    case 'sequence': {
      const rawPeople = cut(raw.participants as unknown[], 12, 'participants');
      if (!rawPeople.length) return void problems.push(`${where} has no participants: skipped.`), null;
      const ids = makeIds(rawPeople, where, problems);
      const participants = rawPeople.map((p, i) => {
        const kind = word(p.kind ?? p.type);
        return {
          id: ids[i],
          name: text(p.name ?? p.text, 60) || ids[i],
          kind: (kind === 'actor' || kind === 'user' || kind === 'person' ? 'actor' : kind === 'database' || kind === 'db' ? 'database' : 'box') as LifelineHead,
        };
      });
      const names = participants.map((p) => p.name);
      const messages: { from: string; to: string; text: string; kind: MessageKind }[] = [];
      const fragments: BpFragment[] = [];
      // Messages may be grouped in fragments (alt, loop…), each with sections of messages; they are
      // read into one flat list, with each fragment remembering which messages it surrounds.
      const walk = (items: unknown[], depth: number) => {
        for (const m of items) {
          if (!isObj(m) || messages.length >= BP_LIMITS.edges) continue;
          const op = FRAGMENT_WORDS[word(m.fragment ?? m.operator ?? (Array.isArray(m.sections) ? m.type : ''))];
          if (Array.isArray(m.sections)) {
            const start = messages.length;
            const sections: BpFragment['sections'] = [];
            for (const s of list(m.sections, 8).filter(isObj)) {
              const at = messages.length;
              if (depth < 4) walk(list(s.messages, BP_LIMITS.edges), depth + 1);
              if (messages.length > at) sections.push({ guard: text(s.condition ?? s.guard ?? s.text ?? s.title, 80), start: at });
            }
            if (messages.length > start) fragments.push({ op: op ?? 'alt', start, end: messages.length - 1, sections });
            continue;
          }
          const from = resolve(m.from, ids, names);
          const to = resolve(m.to, ids, names);
          if (!from || !to) {
            problems.push(`${where}: message ${text(m.from, 30)} → ${text(m.to, 30)} names a participant that doesn't exist: skipped.`);
            continue;
          }
          const kind = word(m.kind ?? m.type);
          messages.push({ from, to, text: text(m.text ?? m.label, 120), kind: kind === 'reply' || kind === 'return' || kind === 'response' ? 'reply' : kind === 'async' ? 'async' : 'call' });
        }
      };
      walk(list(raw.messages, BP_LIMITS.edges * 2), 0);
      return { type, participants, messages, fragments, numbered: raw.numbered === true };
    }
    case 'mindmap':
    case 'orgchart': {
      let count = 0;
      const tree = (n: unknown, depth: number): BpTree | null => {
        if (count >= BP_LIMITS.nodes) return null;
        // A child may be just a text.
        const node = isObj(n) ? n : { text: n };
        const label = text(node.text ?? node.name ?? node.title, 160);
        if (!label) return null;
        count++;
        const kids = depth >= BP_LIMITS.depth ? [] : list(node.children, 30);
        return { text: label, children: kids.map((k) => tree(k, depth + 1)).filter((k): k is BpTree => !!k) };
      };
      const root = tree(raw.root ?? raw, 0);
      if (!root) return void problems.push(`${where} needs a "root" with a text: skipped.`), null;
      if (count >= BP_LIMITS.nodes) problems.push(`${where}: only the first ${BP_LIMITS.nodes} nodes were used.`);
      return { type, root };
    }
    case 'classes': {
      const rawClasses = cut(raw.classes as unknown[], 30, 'classes');
      if (!rawClasses.length) return void problems.push(`${where} has no classes: skipped.`), null;
      const ids = makeIds(rawClasses, where, problems);
      const lines = (v: unknown) => list(v, 25).map((x) => text(x, 80)).filter(Boolean);
      const classes = rawClasses.map((c, i) => ({ id: ids[i], name: text(c.name ?? c.text, 60) || ids[i], fields: lines(c.fields ?? c.attributes), methods: lines(c.methods) }));
      const names = classes.map((c) => c.name);
      const KINDS: Record<string, ClassRelation> = { inherits: 'inherits', extends: 'inherits', implements: 'inherits', owns: 'owns', composition: 'owns', has: 'has', aggregation: 'has', uses: 'uses', dependency: 'uses' };
      const relations = [];
      for (const r of cut(raw.relations as unknown[], 60, 'relations')) {
        const from = resolve(r.from, ids, names);
        const to = resolve(r.to, ids, names);
        if (!from || !to) {
          problems.push(`${where}: relation ${text(r.from, 30)} → ${text(r.to, 30)} names a class that doesn't exist: skipped.`);
          continue;
        }
        relations.push({
          from,
          to,
          kind: KINDS[word(r.kind ?? r.type)] ?? ('association' as ClassRelation),
          ...(text(r.label, 60) ? { label: text(r.label, 60) } : {}),
          ...(text(r.fromLabel, 20) ? { fromLabel: text(r.fromLabel, 20) } : {}),
          ...(text(r.toLabel, 20) ? { toLabel: text(r.toLabel, 20) } : {}),
        });
      }
      return { type, classes, relations };
    }
    case 'er': {
      const rawTables = cut((raw.tables ?? raw.entities) as unknown[], 30, 'tables');
      if (!rawTables.length) return void problems.push(`${where} has no tables: skipped.`), null;
      const ids = makeIds(rawTables, where, problems);
      const tables = rawTables.map((t, i) => ({
        id: ids[i],
        name: text(t.name ?? t.text, 60) || ids[i],
        columns: list(t.columns ?? t.fields, 30).map((c) => (isObj(c) ? [text(c.name, 50), text(c.key ?? c.type, 20)].filter(Boolean).join('  ') : text(c, 80))).filter(Boolean),
      }));
      const names = tables.map((t) => t.name);
      const KINDS: Record<string, ErRelation> = { onetoone: 'one-to-one', onetomany: 'one-to-many', manytoone: 'many-to-one', manytomany: 'many-to-many' };
      const relations = [];
      for (const r of cut(raw.relations as unknown[], 60, 'relations')) {
        const from = resolve(r.from, ids, names);
        const to = resolve(r.to, ids, names);
        if (!from || !to) {
          problems.push(`${where}: relation ${text(r.from, 30)} → ${text(r.to, 30)} names a table that doesn't exist: skipped.`);
          continue;
        }
        relations.push({ from, to, kind: KINDS[word(r.kind ?? r.type)] ?? ('one-to-many' as ErRelation), ...(text(r.label, 60) ? { label: text(r.label, 60) } : {}) });
      }
      return { type, tables, relations };
    }
    case 'stickies': {
      const all = Array.isArray(raw.notes) ? raw.notes : Array.isArray(raw.items) ? raw.items : [];
      if (all.length > BP_LIMITS.notes) problems.push(`${where}: only the first ${BP_LIMITS.notes} notes were used.`);
      const notes = list(all, BP_LIMITS.notes).map((n) => text(isObj(n) ? n.text : n, 400)).filter(Boolean);
      if (!notes.length) return void problems.push(`${where} has no notes: skipped.`), null;
      return { type, notes, fill: bpColor(raw.color ?? raw.fill) ?? BP_COLORS.yellow };
    }
    case 'kanban': {
      const cols = cut(raw.columns as unknown[], BP_LIMITS.columns, 'columns');
      if (!cols.length) return void problems.push(`${where} has no columns: skipped.`), null;
      const columns = cols.map((c) => ({
        title: text(c.title ?? c.name, 60) || 'Column',
        cards: list(c.cards ?? c.tasks ?? c.items, BP_LIMITS.cards)
          .map((card): BpCard | null => {
            const o = isObj(card) ? card : { text: card };
            const label = text(o.text ?? o.title ?? o.name, 200);
            if (!label) return null;
            const status = word(o.status);
            const due = text(o.due, 10);
            return {
              text: label,
              ...(text(o.assignee ?? o.owner, 60) ? { assignee: text(o.assignee ?? o.owner, 60) } : {}),
              ...(/^\d{4}-\d{2}-\d{2}$/.test(due) ? { due } : {}),
              ...(status === 'todo' || status === 'doing' || status === 'done' ? { status } : {}),
            };
          })
          .filter((card): card is BpCard => !!card),
      }));
      return { type, columns };
    }
    case 'table': {
      const columns = list(raw.columns ?? raw.headers, BP_LIMITS.cols).map((c) => text(isObj(c) ? (c.name ?? c.title) : c, 80));
      const rows = list(raw.rows, BP_LIMITS.rows)
        .filter((r): r is unknown[] => Array.isArray(r))
        .map((r) => r.slice(0, BP_LIMITS.cols).map((c) => text(c, 400)));
      const width = Math.max(columns.length, ...rows.map((r) => r.length));
      if (!width) return void problems.push(`${where} has no columns or rows: skipped.`), null;
      const pad = (r: string[]) => Array.from({ length: width }, (_, i) => r[i] ?? '');
      return { type, columns: pad(columns), rows: rows.map(pad) };
    }
    case 'text': {
      const body = text(raw.text ?? raw.title, 2000);
      if (!body) return void problems.push(`${where} has no text: skipped.`), null;
      const size = word(raw.size);
      return { type, text: body, size: size === 'large' || size === 'small' ? size : 'medium' };
    }
  }
}

/** Icon ids the prompt offers for architecture blocks: every architecture icon plus a few general ones. */
export const BP_ICON_WORDS = [...ICONS.filter((i) => i.cat === 'architecture').map((i) => i.id), 'user', 'users', 'smartphone', 'laptop', 'mail', 'globe', 'lock', 'bell', 'settings', 'credit-card'];
