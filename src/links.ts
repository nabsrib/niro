import { useBoard } from './store';
import { ITEM_DEFAULTS } from './defaults';
import { screenToWorld, uid } from './geometry';
import type { Item, Vec } from './types';

/**
 * Link cards: a web address shown as a card with the page's title and its site.
 * Add one by pasting an address (Ctrl+V) or with the Link button (K). The title
 * comes from the niro server (`/api/link-preview`, server/links.mjs), which reads
 * the page for us (browsers can't read other sites); without the server the card
 * shows the site name, and the title can be typed in from the card's toolbar.
 */

/** A pasted or typed address as a clean http(s) URL, or null. "example.com" becomes https://example.com. */
export function normalizeUrl(raw: string): string | null {
  let text = raw.trim();
  if (!text || /\s/.test(text) || text.length > 2048) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(text)) {
    if (!/^[^/]+\.[a-z]{2,}(\/|$)/i.test(text)) return null;
    text = `https://${text}`;
  }
  try {
    const url = new URL(text);
    return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
  } catch {
    return null;
  }
}

/** The site of an address, without "www.". */
export function domainOf(url: string | undefined): string {
  if (!url) return '';
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return url;
  }
}

/**
 * The address to show a page inside the board (an embed), for sites that allow
 * it: YouTube, Vimeo, Loom, Figma, Google Docs / Sheets / Slides, Spotify,
 * CodePen. Null for anything else (it stays a link card).
 */
export function embedUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    return null;
  }
  const host = u.hostname.replace(/^www\.|^m\./, '');
  const path = u.pathname;
  let m: RegExpExecArray | null;
  if (host === 'youtu.be' && (m = /^\/([\w-]{6,})/.exec(path))) return `https://www.youtube-nocookie.com/embed/${m[1]}`;
  if (host === 'youtube.com') {
    const v = u.searchParams.get('v');
    if (v && /^[\w-]{6,}$/.test(v)) return `https://www.youtube-nocookie.com/embed/${v}`;
    if ((m = /^\/(?:shorts|embed|live)\/([\w-]{6,})/.exec(path))) return `https://www.youtube-nocookie.com/embed/${m[1]}`;
  }
  if (host === 'vimeo.com' && (m = /^\/(\d+)/.exec(path))) return `https://player.vimeo.com/video/${m[1]}`;
  if (host === 'loom.com' && (m = /^\/(?:share|embed)\/([\w-]+)/.exec(path))) return `https://www.loom.com/embed/${m[1]}`;
  if (host === 'figma.com' && /^\/(file|design|proto|board|slides)\//.test(path)) {
    return `https://www.figma.com/embed?embed_host=niro&url=${encodeURIComponent(u.href)}`;
  }
  if (host === 'docs.google.com' && (m = /^\/(document|spreadsheets|presentation)\/d\/([\w-]+)/.exec(path))) {
    return m[1] === 'presentation'
      ? `https://docs.google.com/presentation/d/${m[2]}/embed`
      : `https://docs.google.com/${m[1]}/d/${m[2]}/preview`;
  }
  if (host === 'open.spotify.com' && (m = /^\/(track|album|playlist|episode|show)\/(\w+)/.exec(path))) {
    return `https://open.spotify.com/embed/${m[1]}/${m[2]}`;
  }
  if (host === 'codepen.io' && (m = /^\/([\w-]+)\/(?:pen|full)\/(\w+)/.exec(path))) {
    return `https://codepen.io/${m[1]}/embed/${m[2]}?default-tab=result`;
  }
  return null;
}

export interface LinkPreview {
  title: string | null;
  description: string | null;
  image: string | null;
}

/** Ask the niro server for the page's title, description and picture (all null if it can't tell). */
async function fetchPreview(url: string): Promise<LinkPreview> {
  const none: LinkPreview = { title: null, description: null, image: null };
  try {
    const res = await fetch(`/api/link-preview?url=${encodeURIComponent(url)}`, { credentials: 'same-origin' });
    if (!res.ok) return none;
    const data = (await res.json()) as Partial<Record<keyof LinkPreview, unknown>>;
    const str = (v: unknown, max: number) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);
    const image = str(data.image, 1024);
    return { title: str(data.title, 200), description: str(data.description, 300), image: image?.startsWith('https://') ? image : null };
  } catch {
    return none;
  }
}

/** Add a link card centered on `at` (default: the middle of the view), one undo step; its title fills in when known. */
export async function addLinkCard(url: string, at?: Vec): Promise<void> {
  const s = useBoard.getState();
  if (s.readOnly) return s.showNotice('This board is view only.');
  const { camera, viewport } = s;
  const c = at ?? screenToWorld({ x: viewport.w / 2, y: viewport.h / 2 }, camera);
  const d = ITEM_DEFAULTS.link;
  // Videos, designs and documents from sites that allow it play inside the board (16:9 plus a title bar).
  const embed = !!embedUrl(url);
  const size = embed ? EMBED_SIZE : { w: d.w, h: d.h };
  // The same size on screen at any zoom.
  const k = 1 / camera.z;
  const item = {
    ...d,
    id: uid(),
    x: c.x - (size.w * k) / 2,
    y: c.y - (size.h * k) / 2,
    w: size.w * k,
    h: size.h * k,
    fontSize: d.fontSize * k,
    url,
    text: '',
    ...(embed ? { embed: true } : {}),
  };
  s.checkpoint();
  useBoard.setState((cur) => ({
    items: { ...cur.items, [item.id]: item },
    order: [...cur.order, item.id],
    selected: [item.id],
    tool: 'select',
    editingId: null,
  }));
  const p = await fetchPreview(url);
  // Part of the same undo step: removing the card removes its title and picture too.
  const cur = useBoard.getState().items[item.id];
  if (!cur) return;
  const patch: Partial<Item> = {};
  if (p.title && !cur.text) patch.text = p.title;
  if (p.image || p.description) patch.preview = { ...(p.image ? { image: p.image } : {}), ...(p.description ? { description: p.description } : {}) };
  // A card with a picture gets room for it (unless it is an embed or was resized meanwhile).
  if (p.image && !cur.embed && Math.abs(cur.h - item.h) < 0.5) patch.h = cur.w * 0.78;
  if (Object.keys(patch).length) useBoard.getState().updateItems({ [item.id]: patch });
}

/** Size of a new embed on screen: 16:9 plus its title bar. */
export const EMBED_SIZE = { w: 480, h: 306 };

/** Show a link card as the page itself (embed) or back as a card, resizing it to suit. One undo step. */
export function toggleEmbed(id: string) {
  const s = useBoard.getState();
  const it = s.items[id];
  if (!it || it.type !== 'link' || s.readOnly) return;
  if (!it.embed && !embedUrl(it.url)) return s.showNotice('This site can’t be shown inside the board; it stays a link card.');
  const w = it.w;
  const h = it.embed ? (it.preview?.image ? w * 0.78 : (w * ITEM_DEFAULTS.link.h) / ITEM_DEFAULTS.link.w) : (w * EMBED_SIZE.h) / EMBED_SIZE.w;
  s.restyleItems([id], () => ({ embed: it.embed ? undefined : true, h }));
}

/** Link button / K: ask for an address and add its card. */
export function askForLink() {
  const raw = window.prompt('Web address for the link card:');
  if (raw === null) return;
  const url = normalizeUrl(raw);
  if (!url) return useBoard.getState().showNotice('That doesn’t look like a web address (http or https).', 'error');
  void addLinkCard(url);
}

/** Open a link card's address in a new tab. */
export function openLink(url: string | undefined) {
  if (url && normalizeUrl(url)) window.open(url, '_blank', 'noopener,noreferrer');
}
