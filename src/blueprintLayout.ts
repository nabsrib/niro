/**
 * Layout for blueprint flowcharts (and other boxes-and-arrows blocks): nodes
 * in layers following the arrows, like a hand-drawn flowchart. Pure.
 *
 * 1. Arrows that close a loop ("back" arrows) are found first and left out of
 *    the layering, so a loop can't pull a node backwards.
 * 2. Each node's layer is the longest way to it from a start node.
 * 3. Inside a layer, nodes are ordered to sit near the nodes they connect to
 *    (a few passes, fewer crossing lines).
 * 4. Each node is placed near the middle of the nodes it comes from, without
 *    overlapping its neighbours.
 */

export interface LayoutNode {
  id: string;
  w: number;
  h: number;
}

export interface LayeredLayout {
  /** Top-left corner of every node. */
  pos: Map<string, { x: number; y: number }>;
  /** Each node's layer (0 = first). */
  layer: Map<string, number>;
  /** Arrows (by index in `edges`) that go back to an earlier node, closing a loop. */
  back: Set<number>;
}

export function layeredLayout(
  nodes: LayoutNode[],
  edges: { from: string; to: string }[],
  direction: 'down' | 'right',
  gap: { along: number; across: number } = { along: 70, across: 50 },
): LayeredLayout {
  const ids = nodes.map((n) => n.id);
  const size = new Map(nodes.map((n) => [n.id, n]));
  const out = new Map<string, number[]>(ids.map((id) => [id, []]));
  edges.forEach((e, i) => {
    if (e.from !== e.to && size.has(e.from) && size.has(e.to)) out.get(e.from)!.push(i);
  });

  // 1. Back arrows: found by walking from the start nodes (those nothing points at), then the rest.
  const back = new Set<number>();
  const state = new Map<string, 0 | 1 | 2>(); // unseen / on the path / done
  const pointedAt = new Set(edges.filter((e) => e.from !== e.to).map((e) => e.to));
  const walk = (start: string) => {
    const stack: { id: string; i: number }[] = [{ id: start, i: 0 }];
    state.set(start, 1);
    while (stack.length) {
      const top = stack[stack.length - 1];
      const list = out.get(top.id)!;
      if (top.i >= list.length) {
        state.set(top.id, 2);
        stack.pop();
        continue;
      }
      const ei = list[top.i++];
      const to = edges[ei].to;
      const st = state.get(to) ?? 0;
      if (st === 1) back.add(ei);
      else if (st === 0) {
        state.set(to, 1);
        stack.push({ id: to, i: 0 });
      }
    }
  };
  for (const id of ids) if (!pointedAt.has(id) && !state.get(id)) walk(id);
  for (const id of ids) if (!state.get(id)) walk(id);

  // 2. Layers: the longest way from a start, over the arrows that aren't back arrows.
  const forward = edges.map((e, i) => ({ ...e, i })).filter((e) => e.from !== e.to && size.has(e.from) && size.has(e.to) && !back.has(e.i));
  const layer = new Map<string, number>(ids.map((id) => [id, 0]));
  const waiting = new Map<string, number>(ids.map((id) => [id, 0]));
  for (const e of forward) waiting.set(e.to, waiting.get(e.to)! + 1);
  const queue = ids.filter((id) => !waiting.get(id));
  for (let q = 0; q < queue.length; q++) {
    const id = queue[q];
    for (const e of forward) {
      if (e.from !== id) continue;
      layer.set(e.to, Math.max(layer.get(e.to)!, layer.get(id)! + 1));
      waiting.set(e.to, waiting.get(e.to)! - 1);
      if (!waiting.get(e.to)) queue.push(e.to);
    }
  }
  const depth = Math.max(0, ...layer.values()) + 1;
  const layers: string[][] = Array.from({ length: depth }, () => []);
  for (const id of ids) layers[layer.get(id)!].push(id);

  // 3. Order inside layers: by the average place of the neighbours in the layer before (then after).
  const before = new Map<string, string[]>(ids.map((id) => [id, []]));
  const after = new Map<string, string[]>(ids.map((id) => [id, []]));
  for (const e of forward) {
    before.get(e.to)!.push(e.from);
    after.get(e.from)!.push(e.to);
  }
  const place = new Map<string, number>();
  const index = () => layers.forEach((l) => l.forEach((id, i) => place.set(id, i)));
  index();
  const sortBy = (l: string[], near: Map<string, string[]>) => {
    const key = (id: string) => {
      const ns = near.get(id)!;
      return ns.length ? ns.reduce((s, n) => s + place.get(n)!, 0) / ns.length : place.get(id)!;
    };
    const keys = new Map(l.map((id) => [id, key(id)]));
    l.sort((a, b) => keys.get(a)! - keys.get(b)!);
  };
  for (let pass = 0; pass < 4; pass++) {
    for (let i = 1; i < depth; i++) {
      sortBy(layers[i], before);
      index();
    }
    for (let i = depth - 2; i >= 0; i--) {
      sortBy(layers[i], after);
      index();
    }
  }

  // 4. Coordinates. "along" runs with the arrows (down or right), "across" inside a layer.
  const along = (id: string) => (direction === 'down' ? size.get(id)!.h : size.get(id)!.w);
  const across = (id: string) => (direction === 'down' ? size.get(id)!.w : size.get(id)!.h);
  const centre = new Map<string, number>(); // across-centre of each node
  const start = new Map<string, number>(); // along-start of each layer's nodes
  let offset = 0;
  layers.forEach((l, li) => {
    const thick = Math.max(0, ...l.map(along));
    for (const id of l) start.set(id, offset + (thick - along(id)) / 2);
    offset += thick + gap.along;
    // Where each node would like to be: under the middle of what points at it.
    let cursor = 0;
    const want = l.map((id) => {
      const ns = li > 0 ? before.get(id)!.filter((n) => centre.has(n)) : [];
      const w = ns.length ? ns.reduce((s, n) => s + centre.get(n)!, 0) / ns.length : cursor + across(id) / 2;
      cursor += across(id) + gap.across;
      return w;
    });
    // Keep the order and the gaps: push right where needed, then shift the row back to where it wanted to be.
    const got: number[] = [];
    l.forEach((id, i) => {
      const min = i === 0 ? -Infinity : got[i - 1] + across(l[i - 1]) / 2 + gap.across + across(id) / 2;
      got.push(Math.max(want[i], min));
    });
    const shift = l.length ? want.reduce((s, w, i) => s + (w - got[i]), 0) / l.length : 0;
    l.forEach((id, i) => centre.set(id, got[i] + shift));
  });

  const pos = new Map<string, { x: number; y: number }>();
  for (const id of ids) {
    const a = start.get(id)!;
    const c = centre.get(id)! - across(id) / 2;
    pos.set(id, direction === 'down' ? { x: c, y: a } : { x: a, y: c });
  }
  return { pos, layer, back };
}
