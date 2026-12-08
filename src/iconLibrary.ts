/**
 * The icon library (icon items, `type: 'icon'`): simple line icons drawn on a
 * 24 × 24 grid, stroked in the item's color (width 1.8, round ends), so they
 * stay sharp at any size and export as plain SVG. Pure data plus search.
 * All drawn for niro: no brand logos.
 */

export type IconCategory = 'general' | 'arrows' | 'people' | 'communication' | 'business' | 'devices' | 'files' | 'status' | 'architecture';

export const ICON_CATEGORIES: { id: IconCategory; label: string }[] = [
  { id: 'general', label: 'General' },
  { id: 'arrows', label: 'Arrows' },
  { id: 'people', label: 'People' },
  { id: 'communication', label: 'Communication' },
  { id: 'business', label: 'Business' },
  { id: 'devices', label: 'Devices' },
  { id: 'files', label: 'Files' },
  { id: 'status', label: 'Status' },
  { id: 'architecture', label: 'Architecture' },
];

export interface IconDef {
  id: string;
  label: string;
  cat: IconCategory;
  /** Extra words search finds it by. */
  tags: string;
  /** SVG path data on the 24 × 24 grid. */
  d: string;
}

// ---------- drawing helpers (path data) ----------

const circle = (cx: number, cy: number, r: number) => `M${cx - r} ${cy}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0`;
const ellipse = (cx: number, cy: number, rx: number, ry: number) =>
  `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0`;
const rect = (x: number, y: number, w: number, h: number, r = 0) =>
  r
    ? `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${-(w - 2 * r)}a${r} ${r} 0 0 1 ${-r} ${-r}v${-(h - 2 * r)}a${r} ${r} 0 0 1 ${r} ${-r}z`
    : `M${x} ${y}h${w}v${h}h${-w}z`;
const j = (...parts: string[]) => parts.join('');

// Shapes used by several icons.
const FILE = 'M14 3H6a2 2 0 00-2 2v14a2 2 0 002 2h12a2 2 0 002-2V9zM14 3v6h6';
const SHIELD = 'M12 3l8 3v6c0 4.5-3.4 8-8 9-4.6-1-8-4.5-8-9V6z';
const CLOUD = 'M7 18a4.5 4.5 0 01-.6-9 6 6 0 0111.4-1.4A4.2 4.2 0 0117.5 18z';
const RING = circle(12, 12, 9);
const FACE = 'M9 9.5h.01M15 9.5h.01';
const HEX = 'M12 2l8.7 5v10L12 22l-8.7-5V7z';
const DB = j(ellipse(12, 5, 8, 3), 'M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5');
const MONITOR = j(rect(2, 4, 20, 13, 2), 'M8 21h8M12 17v4');

type Row = [id: string, label: string, tags: string, d: string];

const GROUPS: Record<IconCategory, Row[]> = {
  general: [
    ['home', 'Home', 'house start main', 'M3 10.5L12 3l9 7.5M5 9v12h14V9M10 21v-6h4v6'],
    ['star', 'Star', 'favorite rating important', 'M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3l-5.6 2.9 1.1-6.2L3 9.6l6.2-.9z'],
    ['heart', 'Heart', 'love like favorite', 'M12 20s-7.5-4.6-9-9.3C2 7.4 4.2 4.5 7.3 4.5c2 0 3.6 1.1 4.7 2.8 1.1-1.7 2.7-2.8 4.7-2.8 3.1 0 5.3 2.9 4.3 6.2-1.5 4.7-9 9.3-9 9.3z'],
    ['check', 'Check', 'done tick yes ok', 'M4 12.5l5 5L20 6.5'],
    ['close', 'Close', 'x cross no cancel', 'M6 6l12 12M18 6L6 18'],
    ['plus', 'Plus', 'add new', 'M12 5v14M5 12h14'],
    ['minus', 'Minus', 'remove less', 'M5 12h14'],
    ['search', 'Search', 'find magnifier look', j(circle(11, 11, 7), 'M16 16l5 5')],
    ['settings', 'Settings', 'gear cog options worker job', j(circle(12, 12, 3), circle(12, 12, 6.5), 'M12 2.5V5.5M12 18.5v3M2.5 12h3M18.5 12h3M5.3 5.3l2.1 2.1M16.6 16.6l2.1 2.1M5.3 18.7l2.1-2.1M16.6 7.4l2.1-2.1')],
    ['bell', 'Bell', 'notification alert reminder', 'M6 16v-5a6 6 0 0112 0v5l2 2H4zM10 20.5a2 2 0 004 0'],
    ['bookmark', 'Bookmark', 'save mark', 'M6 3h12v18l-6-4-6 4z'],
    ['flag', 'Flag', 'goal milestone mark', 'M5 21V4M5 4h11l-2 4 2 4H5'],
    ['tag', 'Tag', 'label price', j('M3 12V3h9l9 9-9 9z', circle(7.5, 7.5, 1.2))],
    ['map-pin', 'Map pin', 'location place marker', j('M12 21s-7-6.2-7-11.5a7 7 0 0114 0C19 14.8 12 21 12 21z', circle(12, 9.5, 2.5))],
    ['map', 'Map', 'route journey', 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15M15 6v15'],
    ['globe', 'Globe', 'world internet web earth', j(RING, 'M3 12h18M12 3c2.5 2.5 3.8 5.5 3.8 9s-1.3 6.5-3.8 9c-2.5-2.5-3.8-5.5-3.8-9S9.5 5.5 12 3z')],
    ['calendar', 'Calendar', 'date schedule event', j(rect(3, 5, 18, 16, 2), 'M3 10h18M8 3v4M16 3v4')],
    ['clock', 'Clock', 'time hour', j(RING, 'M12 7v5l3 2')],
    ['lightbulb', 'Idea', 'lightbulb insight think', 'M9 18h6M10 21h4M12 3a6 6 0 00-3.5 10.9c.8.6 1.5 1.5 1.5 2.6V17h4v-.5c0-1.1.7-2 1.5-2.6A6 6 0 0012 3z'],
    ['zap', 'Lightning', 'zap fast power energy', 'M13 2L4 14h7l-1 8 9-12h-7z'],
    ['fire', 'Fire', 'hot trending urgent', 'M12 21c-3.9 0-7-2.8-7-6.5 0-3 2-5 3.5-6.5.3 1.6 1.2 2.7 2.5 3.2C10.5 7.6 12 4.6 14 3c.4 3 2.3 4.6 3.7 6.5A7.2 7.2 0 0119 14.5c0 3.7-3.1 6.5-7 6.5z'],
    ['trophy', 'Trophy', 'win prize award cup', 'M8 3h8v6a4 4 0 01-8 0zM8 5H4v1a4 4 0 004 4M16 5h4v1a4 4 0 01-4 4M12 13v4M8 21h8M9 21v-4h6v4'],
    ['gift', 'Gift', 'present reward', j(rect(3, 8, 18, 4), 'M5 12v9h14v-9M12 8v13M12 8S10.5 3 8 4s-.5 4 4 4zM12 8s1.5-5 4-4 .5 4-4 4z')],
    ['crown', 'Crown', 'king premium best', 'M3 7l4.5 5L12 5l4.5 7L21 7l-2 12H5z'],
    ['key', 'Key', 'password access secret', j(circle(7.5, 15.5, 4.5), 'M10.7 12.3L20 3M16 7l3 3M18 5l2 2')],
    ['lock', 'Lock', 'secure private closed', j(rect(5, 11, 14, 10, 2), 'M8 11V7a4 4 0 018 0v4')],
    ['unlock', 'Unlock', 'open public', j(rect(5, 11, 14, 10, 2), 'M8 11V7a4 4 0 017.7-1.5')],
    ['shield', 'Shield', 'protect safety guard', SHIELD],
    ['eye', 'Eye', 'view see visible watch', j('M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z', circle(12, 12, 3))],
    ['link', 'Link', 'chain url connect', 'M10 14a4.5 4.5 0 006.4 0l3.2-3.2a4.5 4.5 0 00-6.4-6.4L11.6 6M14 10a4.5 4.5 0 00-6.4 0l-3.2 3.2a4.5 4.5 0 006.4 6.4l1.6-1.6'],
    ['paperclip', 'Attachment', 'paperclip attach', 'M20 11.5l-8.2 8.2a5 5 0 01-7.1-7.1l8.5-8.5a3.3 3.3 0 014.7 4.7l-8.5 8.5a1.7 1.7 0 01-2.4-2.4L14.8 7'],
    ['trash', 'Trash', 'delete bin remove', 'M4 6h16M9 6V4h6v2M6 6l1 15h10l1-15M10 10.5v6.5M14 10.5v6.5'],
    ['pencil', 'Pencil', 'edit write draw', 'M4 20l1-4L16 5l3 3L8 19zM14 7l3 3'],
    ['filter', 'Filter', 'funnel sort narrow', 'M3 4h18l-7 8.5V19l-4 2v-8.5z'],
    ['sliders', 'Sliders', 'adjust controls tune', j('M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12', circle(16, 6, 2), circle(10, 12, 2), circle(18, 18, 2))],
    ['grid', 'Grid', 'layout tiles apps', j(rect(3, 3, 7, 7, 1), rect(14, 3, 7, 7, 1), rect(3, 14, 7, 7, 1), rect(14, 14, 7, 7, 1))],
    ['list', 'List', 'items bullets todo', 'M9 6h12M9 12h12M9 18h12M4 6h.01M4 12h.01M4 18h.01'],
    ['menu', 'Menu', 'hamburger lines', 'M4 6h16M4 12h16M4 18h16'],
    ['more', 'More', 'dots ellipsis options', j(circle(5, 12, 1), circle(12, 12, 1), circle(19, 12, 1))],
    ['refresh', 'Refresh', 'reload sync update', 'M20 11a8 8 0 00-14.3-4.9L4 8M4 4v4h4M4 13a8 8 0 0014.3 4.9L20 16M20 20v-4h-4'],
    ['sun', 'Sun', 'day light weather', j(circle(12, 12, 4), 'M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4')],
    ['moon', 'Moon', 'night dark sleep', 'M20 14.5A8 8 0 019.5 4 8 8 0 1020 14.5z'],
    ['umbrella', 'Umbrella', 'rain cover insurance', 'M12 3a9 9 0 019 9H3a9 9 0 019-9zM12 12v7a2 2 0 004 0'],
    ['leaf', 'Leaf', 'nature eco green plant', 'M5 19C5 10 10 5 20 4c-1 10-6 15-15 15zM5 19l8-8'],
    ['coffee', 'Coffee', 'break cup drink', 'M4 9h13v5a6 6 0 01-6 6h-1a6 6 0 01-6-6zM17 10h1.5a2.5 2.5 0 010 5H17M8 2v3M12 2v3'],
    ['rocket', 'Rocket', 'launch start fast ship', j('M12 15l-3-3c1-4 4-8 10-9-1 6-5 9-9 10zM9 12l-4 .5L3 15l4 1M12 15l-.5 4L9 21l-1-4', circle(15, 8.5, 1.5))],
    ['target', 'Target', 'goal aim objective focus', j(RING, circle(12, 12, 5), circle(12, 12, 1))],
    ['puzzle', 'Puzzle', 'piece fit integration', 'M5 8h3a2 2 0 114 0h3v3a2 2 0 110 4v3h-3a2 2 0 10-4 0H5v-3a2 2 0 100-4z'],
    ['compass', 'Compass', 'direction explore navigate', j(RING, 'M15.5 8.5l-2 5-5 2 2-5z')],
    ['anchor', 'Anchor', 'stable port', j(circle(12, 5, 2), 'M12 7v14M5 13a7 7 0 0014 0M8 10h8')],
    ['package', 'Package', 'box parcel delivery', 'M12 3l8 4.5v9L12 21l-8-4.5v-9zM4 7.5l8 4.5 8-4.5M12 12v9'],
    ['cart', 'Cart', 'shopping buy basket', j('M3 4h2l2.5 11h10L20 7H6.2', circle(9, 19, 1.5), circle(17, 19, 1.5))],
    ['bag', 'Bag', 'shopping purchase', 'M5 8h14l-1 13H6zM9 8V6a3 3 0 016 0v2'],
    ['infinity', 'Infinity', 'loop forever continuous', 'M7 9a3 3 0 100 6c3 0 7-6 10-6a3 3 0 110 6c-3 0-7-6-10-6z'],
    ['plant', 'Plant', 'growth sprout grow', 'M12 21v-9M12 12C12 8 9 5 4 5c0 4 3 7 8 7zM12 15c0-3 2.5-6 7-6 0 3.5-2.5 6-7 6z'],
  ],
  arrows: [
    ['arrow-up', 'Arrow up', 'north increase', 'M12 20V4M5 11l7-7 7 7'],
    ['arrow-down', 'Arrow down', 'south decrease', 'M12 4v16M5 13l7 7 7-7'],
    ['arrow-left', 'Arrow left', 'back west previous', 'M20 12H4M11 5l-7 7 7 7'],
    ['arrow-right', 'Arrow right', 'next forward east', 'M4 12h16M13 5l7 7-7 7'],
    ['arrow-up-right', 'Arrow up right', 'diagonal growth', 'M7 17L17 7M8 7h9v9'],
    ['arrow-down-right', 'Arrow down right', 'diagonal', 'M7 7l10 10M17 8v9H8'],
    ['chevron-up', 'Chevron up', 'caret collapse', 'M6 15l6-6 6 6'],
    ['chevron-down', 'Chevron down', 'caret expand', 'M6 9l6 6 6-6'],
    ['chevron-left', 'Chevron left', 'caret back', 'M15 6l-6 6 6 6'],
    ['chevron-right', 'Chevron right', 'caret next', 'M9 6l6 6-6 6'],
    ['rotate-cw', 'Rotate right', 'clockwise redo turn', 'M20 4v5h-5M19.4 9A8 8 0 1018 16.5'],
    ['rotate-ccw', 'Rotate left', 'counterclockwise undo turn', 'M4 4v5h5M4.6 9A8 8 0 116 16.5'],
    ['undo-arrow', 'Return', 'undo back reply', 'M9 14L4 9l5-5M4 9h11a5 5 0 010 10h-3'],
    ['swap', 'Swap', 'exchange switch both ways', 'M7 4L3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7'],
    ['cycle', 'Cycle', 'loop circular process iterate', 'M4 12a8 8 0 0113.7-5.7L20 8.5M20 4v4.5h-4.5M20 12a8 8 0 01-13.7 5.7L4 15.5M4 20v-4.5h4.5'],
    ['maximize', 'Expand', 'maximize fullscreen grow', 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5'],
    ['minimize', 'Shrink', 'minimize collapse', 'M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5'],
    ['move', 'Move', 'drag all directions', 'M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3'],
    ['corner-down-right', 'Turn', 'corner bend then', 'M4 4v7a4 4 0 004 4h12M16 11l4 4-4 4'],
    ['trending-up', 'Trending up', 'growth increase rise', 'M3 17l6-6 4 4 8-8M15 7h6v6'],
    ['trending-down', 'Trending down', 'decline decrease fall', 'M3 7l6 6 4-4 8 8M15 17h6v-6'],
    ['git-branch', 'Branch', 'git fork split version', j(circle(6, 5, 2), circle(6, 19, 2), circle(18, 7, 2), 'M6 7v10M18 9a6 6 0 01-6 6H8')],
    ['merge', 'Merge', 'git join combine', j(circle(6, 5, 2), circle(6, 19, 2), circle(18, 15, 2), 'M6 7v10M6 7c0 5 5 8 10 8')],
    ['shuffle', 'Shuffle', 'random mix', 'M3 6h4l10 12h4M17 6h4M3 18h4l3-3.6M14 9.6L17 6M19 4l2 2-2 2M19 16l2 2-2 2'],
    ['repeat', 'Repeat', 'loop again recurring', 'M17 2l3 3-3 3M4 11V9a4 4 0 014-4h12M7 22l-3-3 3-3M20 13v2a4 4 0 01-4 4H4'],
    ['download', 'Download', 'save get import', 'M12 3v12M7 10l5 5 5-5M4 19h16'],
    ['upload', 'Upload', 'send export share', 'M12 15V3M7 8l5-5 5 5M4 19h16'],
    ['external', 'Open outside', 'external link new window', 'M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5'],
    ['log-in', 'Sign in', 'login enter', 'M14 4h5a1 1 0 011 1v14a1 1 0 01-1 1h-5M3 12h11M10 8l4 4-4 4'],
    ['log-out', 'Sign out', 'logout exit leave', 'M10 4H5a1 1 0 00-1 1v14a1 1 0 001 1h5M21 12H10M17 8l4 4-4 4'],
  ],
  people: [
    ['user', 'Person', 'user account profile customer actor', j(circle(12, 8, 4), 'M4 21a8 8 0 0116 0')],
    ['users', 'People', 'users group team customers', j(circle(9, 8, 3.5), 'M2 20a7 7 0 0114 0M16 4.5a3.5 3.5 0 010 7M18 13.5a7 7 0 014 6.5')],
    ['team', 'Team', 'group crowd staff', j(circle(12, 7, 3), circle(5, 10, 2.5), circle(19, 10, 2.5), 'M7 20a5 5 0 0110 0M1.5 19a3.7 3.7 0 015.5-3.2M22.5 19a3.7 3.7 0 00-5.5-3.2')],
    ['user-plus', 'Add person', 'invite user new member', j(circle(10, 8, 4), 'M3 21a7 7 0 0114 0M19 8v6M16 11h6')],
    ['user-minus', 'Remove person', 'user leave', j(circle(10, 8, 4), 'M3 21a7 7 0 0114 0M16 11h6')],
    ['user-check', 'Approved person', 'user verified', j(circle(10, 8, 4), 'M3 21a7 7 0 0114 0M16 11l2 2 4-4')],
    ['id-card', 'ID card', 'badge identity contact', j(rect(3, 5, 18, 14, 2), circle(9, 11, 2), 'M6 16a3 3 0 016 0M14 10h4M14 14h4')],
    ['person', 'Figure', 'person body accessibility human', j(circle(12, 4.5, 1.5), 'M5 8l7 1.5L19 8M12 9.5V14M9 21l3-7 3 7')],
    ['smile', 'Happy', 'smile face good positive', j(RING, 'M8 14a5 5 0 008 0', FACE)],
    ['meh', 'Neutral', 'face okay', j(RING, 'M8.5 15h7', FACE)],
    ['frown', 'Sad', 'frown face bad negative', j(RING, 'M8 16.5a5 5 0 018 0', FACE)],
    ['thumbs-up', 'Thumbs up', 'like approve good yes', 'M7 10v11H3V10zM7 10l4-7a2 2 0 012 2v4h6a2 2 0 012 2.3l-1.3 7.5A2 2 0 0117.7 21H7'],
    ['thumbs-down', 'Thumbs down', 'dislike reject no', 'M7 14V3H3v11zM7 14l4 7a2 2 0 002-2v-4h6a2 2 0 002-2.3L19.7 5.2A2 2 0 0017.7 3H7'],
    ['graduation', 'Learning', 'graduation education school course', 'M2 9l10-5 10 5-10 5zM6 11v5c0 1.7 2.7 3 6 3s6-1.3 6-3v-5M22 9v6'],
  ],
  communication: [
    ['mail', 'Email', 'mail letter message envelope', j(rect(3, 5, 18, 14, 2), 'M3 7l9 6 9-6')],
    ['send', 'Send', 'paper plane submit', 'M21 3L3 10.5l7 3 3 7.5zM10 13.5L21 3'],
    ['message', 'Message', 'chat bubble comment', 'M4 5h16v11H9l-5 4z'],
    ['message-dots', 'Typing', 'chat message dots', 'M4 5h16v11H9l-5 4zM8.5 10.5h.01M12 10.5h.01M15.5 10.5h.01'],
    ['messages', 'Conversation', 'chat discussion messages', 'M3 4h13v9H8l-5 4zM8 16v1h9l4 3V8h-3'],
    ['phone', 'Phone', 'call telephone', 'M5 3h4l2 5-2.5 1.5a11 11 0 005 5L15 12l5 2v4a2 2 0 01-2 2A16 16 0 013 5a2 2 0 012-2z'],
    ['video', 'Video call', 'camera meeting', j(rect(2, 6, 13, 12, 2), 'M15 10l7-4v12l-7-4')],
    ['mic', 'Microphone', 'voice audio record speak', j(rect(9, 2, 6, 12, 3), 'M5 11a7 7 0 0014 0M12 18v4M8 22h8')],
    ['mic-off', 'Muted', 'microphone silent', j(rect(9, 2, 6, 12, 3), 'M5 11a7 7 0 0014 0M12 18v4M8 22h8M3 3l18 18')],
    ['megaphone', 'Announcement', 'megaphone marketing broadcast', 'M3 10v4h3l9 5V5L6 10zM18 9a4 4 0 010 6M6 14l1.5 6h3L9 15'],
    ['at', 'Mention', 'at sign email address', j(circle(12, 12, 4), 'M16 8v5a3 3 0 006 0v-1a10 10 0 10-4 8')],
    ['inbox', 'Inbox', 'tray received', 'M3 13l3-8h12l3 8v6H3zM3 13h5l1 3h6l1-3h5'],
    ['rss', 'Feed', 'rss subscribe news', j('M4 11a9 9 0 019 9M4 4a16 16 0 0116 16', circle(5, 19, 1))],
    ['share', 'Share', 'social spread nodes', j(circle(18, 5, 2.5), circle(6, 12, 2.5), circle(18, 19, 2.5), 'M8.2 10.8l7.6-4.4M8.2 13.2l7.6 4.4')],
  ],
  business: [
    ['bar-chart', 'Bar chart', 'graph statistics report', 'M3 20h18M6 16v-5M10.5 16V6M15 16V8M19.5 16v-3'],
    ['line-chart', 'Line chart', 'graph trend report', 'M3 3v18h18M7 15l4-4 3 3 6-7'],
    ['pie-chart', 'Pie chart', 'share proportion report', 'M12 3a9 9 0 109 9h-9zM15 2.5a7 7 0 016.5 6.5H15z'],
    ['dollar', 'Money', 'dollar price cost revenue', 'M12 2v20M17 6.5C16 5 14.3 4.5 12 4.5c-2.8 0-5 1.3-5 3.5s2 3 5 3.7 5 1.7 5 4-2.2 3.8-5 3.8c-2.5 0-4.3-.8-5.3-2.5'],
    ['coins', 'Coins', 'money cash budget', j(ellipse(9, 7, 6, 3), 'M3 7v4c0 1.7 2.7 3 6 3s6-1.3 6-3V7M9 14v3c0 1.7 2.7 3 6 3s6-1.3 6-3v-4c0-1.7-2.7-3-6-3')],
    ['banknote', 'Banknote', 'cash bill money', j(rect(2, 6, 20, 12, 2), circle(12, 12, 3), 'M6 12h.01M18 12h.01')],
    ['wallet', 'Wallet', 'money payment funds', j('M19 7V5a1 1 0 00-1-1H5a2 2 0 000 4h15a1 1 0 011 1v10a1 1 0 01-1 1H5a2 2 0 01-2-2V6', circle(16.5, 13.5, 1))],
    ['credit-card', 'Card payment', 'credit card pay', j(rect(2, 5, 20, 14, 2), 'M2 10h20M6 15h4')],
    ['bank', 'Bank', 'finance institution', 'M3 9l9-5 9 5M4 9h16M5 9v9M9.5 9v9M14.5 9v9M19 9v9M3 21h18M3 18h18'],
    ['receipt', 'Receipt', 'invoice bill order', 'M5 3h14v18l-2.5-1.5L14 21l-2-1.5L10 21l-2.5-1.5L5 21zM9 8h6M9 12h6M9 16h3'],
    ['briefcase', 'Briefcase', 'work job business', j(rect(3, 7, 18, 13, 2), 'M8 7V5a1 1 0 011-1h6a1 1 0 011 1v2M3 13h18')],
    ['building', 'Office', 'building company headquarters', j(rect(4, 3, 16, 18, 1), 'M9 21v-4h6v4M8 7h.01M12 7h.01M16 7h.01M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01')],
    ['store', 'Shop', 'store retail market', 'M3 9l1.5-5h15L21 9M3 9v1.5a3 3 0 006 0V9M9 9v1.5a3 3 0 006 0V9M15 9v1.5a3 3 0 006 0V9M5 13v8h14v-8M10 21v-5h4v5'],
    ['calculator', 'Calculator', 'math accounting numbers', j(rect(5, 2, 14, 20, 2), 'M8 6h8v3H8zM8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01M16 17h.01')],
    ['percent', 'Percent', 'discount rate ratio', j('M19 5L5 19', circle(6.5, 6.5, 2.5), circle(17.5, 17.5, 2.5))],
    ['presentation', 'Presentation', 'slides pitch board', 'M3 4h18M4 4v11h16V4M12 15v3M8 21l4-3 4 3'],
    ['clipboard', 'Clipboard', 'tasks checklist plan', j(rect(5, 4, 14, 18, 2), rect(9, 2, 6, 4, 1), 'M9 11h6M9 15h4')],
    ['scale', 'Balance', 'scale legal fair compare', 'M12 3v18M7 21h10M5 7h14M5 7l-3 7a3 3 0 006 0zM19 7l-3 7a3 3 0 006 0z'],
    ['award', 'Award', 'medal badge prize quality', j(circle(12, 9, 6), 'M8.5 14L7 22l5-3 5 3-1.5-8')],
    ['contract', 'Contract', 'agreement sign document', j(FILE, 'M8 17c1.5-2 3-2 3.5 0s2 1 3.5-.5')],
  ],
  devices: [
    ['laptop', 'Laptop', 'computer notebook', j(rect(4, 5, 16, 11, 1), 'M2 19h20')],
    ['monitor', 'Desktop', 'monitor screen computer display', MONITOR],
    ['smartphone', 'Phone', 'mobile smartphone cell', j(rect(6, 2, 12, 20, 2), 'M11 18h2')],
    ['tablet', 'Tablet', 'ipad device', j(rect(4, 2, 16, 20, 2), 'M11 18h2')],
    ['watch', 'Watch', 'smartwatch wearable time', j(rect(6, 7, 12, 10, 3), 'M9 7l1-4h4l1 4M9 17l1 4h4l1-4M12 10v2l1.5 1')],
    ['printer', 'Printer', 'print paper', 'M6 9V3h12v6M6 17H4a2 2 0 01-2-2v-4a2 2 0 012-2h16a2 2 0 012 2v4a2 2 0 01-2 2h-2M6 14h12v7H6z'],
    ['camera', 'Camera', 'photo picture', j('M3 8h4l2-3h6l2 3h4v12H3z', circle(12, 13.5, 3.5))],
    ['keyboard', 'Keyboard', 'type input', j(rect(2, 6, 20, 12, 2), 'M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10')],
    ['mouse', 'Mouse', 'click pointer', j(rect(6, 3, 12, 18, 6), 'M12 7v4')],
    ['headphones', 'Headphones', 'audio support listen', 'M4 15v-3a8 8 0 0116 0v3M4 15h3v6H5a1 1 0 01-1-1zM20 15h-3v6h2a1 1 0 001-1z'],
    ['tv', 'TV', 'television screen display', j(rect(2, 6, 20, 13, 2), 'M8 2l4 4 4-4')],
    ['speaker', 'Speaker', 'audio sound', j(rect(5, 2, 14, 20, 2), circle(12, 14, 3.5), 'M12 6h.01')],
    ['battery', 'Battery', 'power charge energy', j(rect(2, 7, 17, 10, 2), 'M22 11v2M6 10v4M10 10v4')],
    ['plug', 'Plug', 'power electric connect', 'M9 2v5M15 2v5M6 7h12v4a6 6 0 01-12 0zM12 17v5'],
    ['wifi', 'Wi-Fi', 'wireless internet signal', 'M2 8.5a15 15 0 0120 0M5 12a10 10 0 0114 0M8.5 15.5a5 5 0 017 0M12 19h.01'],
    ['bluetooth', 'Bluetooth', 'wireless pair', 'M7 7l10 10-5 4V3l5 4L7 17'],
    ['gamepad', 'Game controller', 'gamepad play gaming', 'M6 8h12a4 4 0 014 4v2a3 3 0 01-5.3 2L15 14H9l-1.7 2A3 3 0 012 14v-2a4 4 0 014-4zM7 10.5v3M5.5 12h3M15.5 11h.01M18 13h.01'],
    ['qr-code', 'QR code', 'scan barcode', j(rect(3, 3, 7, 7), rect(14, 3, 7, 7), rect(3, 14, 7, 7), 'M14 14h3v3h-3zM20 14v.01M14 20h.01M17 17h4v4h-4z')],
  ],
  files: [
    ['file', 'File', 'document page', FILE],
    ['file-text', 'Document', 'file text page doc', j(FILE, 'M8 13h8M8 17h6')],
    ['files', 'Files', 'documents copies', 'M15 2H8a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7zM15 2v5h5M4 7v13a2 2 0 002 2h10'],
    ['file-code', 'Code file', 'source script', j(FILE, 'M10 12l-2 2 2 2M14 12l2 2-2 2')],
    ['folder', 'Folder', 'directory group', 'M3 6a2 2 0 012-2h4l2 2h8a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2z'],
    ['folder-open', 'Open folder', 'directory browse', 'M3 18V6a2 2 0 012-2h4l2 2h7a2 2 0 012 2v2M3 18l3-8h16l-3 8z'],
    ['image', 'Picture', 'image photo gallery', j(rect(3, 4, 18, 16, 2), circle(8.5, 9.5, 1.5), 'M21 16l-5-5L5 20')],
    ['film', 'Film', 'movie video reel', j(rect(3, 3, 18, 18, 2), 'M7 3v18M17 3v18M3 8h4M3 12h4M3 16h4M17 8h4M17 12h4M17 16h4')],
    ['music', 'Music', 'song audio note', j('M9 18V5l12-2v13', circle(6, 18, 3), circle(18, 16, 3))],
    ['archive', 'Archive', 'box storage zip', j(rect(2, 4, 20, 5, 1), 'M4 9v10a2 2 0 002 2h12a2 2 0 002-2V9M10 13h4')],
    ['book', 'Book', 'read guide manual docs', 'M4 19.5A2.5 2.5 0 016.5 17H20V3H6.5A2.5 2.5 0 004 5.5zM4 19.5A2.5 2.5 0 006.5 22H20v-5'],
    ['notebook', 'Notebook', 'notes journal', j(rect(5, 3, 15, 18, 2), 'M9 3v18M3 7h4M3 12h4M3 17h4')],
    ['note', 'Note', 'sticky memo', 'M4 4h16v10l-6 6H4zM14 20v-6h6'],
    ['spreadsheet', 'Spreadsheet', 'table sheet grid data', j(rect(3, 3, 18, 18, 2), 'M3 9h18M3 15h18M9 3v18')],
    ['save', 'Save', 'floppy disk store', 'M5 3h11l5 5v11a2 2 0 01-2 2H5a2 2 0 01-2-2V5a2 2 0 012-2zM7 3v6h8V3M7 21v-7h10v7'],
  ],
  status: [
    ['info', 'Info', 'information about', j(RING, 'M12 11v5M12 7.5h.01')],
    ['warning', 'Warning', 'alert caution danger triangle', 'M12 3l10 18H2zM12 10v4M12 17.5h.01'],
    ['alert', 'Alert', 'error attention important', j(RING, 'M12 7v6M12 16.5h.01')],
    ['help', 'Question', 'help unknown faq', j(RING, 'M9.5 9a2.5 2.5 0 015 .5c0 1.5-2.5 2-2.5 3.5M12 17h.01')],
    ['check-circle', 'Done', 'complete success approved', j(RING, 'M8 12.5l3 3 5-6')],
    ['x-circle', 'Failed', 'error rejected cancel', j(RING, 'M9 9l6 6M15 9l-6 6')],
    ['plus-circle', 'Add', 'new create', j(RING, 'M12 8v8M8 12h8')],
    ['minus-circle', 'Remove', 'less subtract', j(RING, 'M8 12h8')],
    ['ban', 'Blocked', 'forbidden stop not allowed', j(RING, 'M5.6 5.6l12.8 12.8')],
    ['in-progress', 'In progress', 'half partly doing', j(RING, 'M12 3a9 9 0 010 18z')],
    ['radio', 'Selected', 'radio dot option', j(RING, circle(12, 12, 3))],
    ['loader', 'Loading', 'waiting spinner pending', 'M12 2v4M12 18v4M4.9 4.9l2.8 2.8M16.3 16.3l2.8 2.8M2 12h4M18 12h4M4.9 19.1l2.8-2.8M16.3 7.7l2.8-2.8'],
    ['hourglass', 'Waiting', 'hourglass time pending', 'M6 3h12M6 21h12M7 3c0 4 5 6 5 9s-5 5-5 9M17 3c0 4-5 6-5 9s5 5 5 9'],
    ['power', 'Power', 'on off shutdown', 'M12 2v10M6.3 6.3a8 8 0 1011.4 0'],
    ['bug', 'Bug', 'issue defect error', j(rect(8, 7, 8, 13, 4), 'M9 7a3 3 0 016 0M12 11v9M3 13h5M16 13h5M4 8l4 2M20 8l-4 2M4 19l4-2M20 19l-4-2')],
  ],
  architecture: [
    ['server', 'Server', 'backend host machine', j(rect(3, 3, 18, 8, 2), rect(3, 13, 18, 8, 2), 'M7 7h.01M7 17h.01M11 7h6M11 17h6')],
    ['rack', 'Server rack', 'servers data center', j(rect(4, 2, 16, 20, 2), 'M4 8.5h16M4 15h16M7.5 5.3h.01M7.5 11.8h.01M7.5 18.3h.01')],
    ['database', 'Database', 'db sql storage data', j(DB, 'M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3')],
    ['databases', 'Database cluster', 'replicas shards db', j(ellipse(8, 5, 5, 2), 'M3 5v9c0 1.1 2.2 2 5 2s5-.9 5-2V5', ellipse(16, 10, 5, 2), 'M11 10v9c0 1.1 2.2 2 5 2s5-.9 5-2v-9')],
    ['warehouse', 'Data warehouse', 'data lake analytics storage', j(ellipse(12, 5, 8, 2.5), 'M4 5v4c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5V5M4 9v5c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5V9M4 14v5c0 1.4 3.6 2.5 8 2.5s8-1.1 8-2.5v-5')],
    ['cache', 'Cache', 'fast memory redis store', j(DB, 'M13 9l-3 5h4l-3 5')],
    ['cloud', 'Cloud', 'hosting internet saas', CLOUD],
    ['cloud-upload', 'Cloud upload', 'deploy push', 'M8 17H6.5a4.5 4.5 0 01-.6-9 6 6 0 0111.4-1.4 4.2 4.2 0 01-.8 8.4H16M12 21v-8M9 16l3-3 3 3'],
    ['cloud-download', 'Cloud download', 'pull fetch', 'M8 15H6.5a4.5 4.5 0 01-.6-9 6 6 0 0111.4-1.4 4.2 4.2 0 01-.8 8.4H16M12 11v10M9 18l3 3 3-3'],
    ['serverless', 'Serverless', 'function cloud lambda faas', j(CLOUD, 'M13.5 10.5a1.5 1.5 0 00-2.5 1V16M9.5 13h3')],
    ['function', 'Function', 'lambda code handler', 'M15 4a3 3 0 00-3 3v10a3 3 0 01-3 3M8 10h7'],
    ['api', 'API', 'interface endpoint json braces', 'M8 4H7a2 2 0 00-2 2v4a2 2 0 01-2 2 2 2 0 012 2v4a2 2 0 002 2h1M16 4h1a2 2 0 012 2v4a2 2 0 002 2 2 2 0 00-2 2v4a2 2 0 01-2 2h-1'],
    ['code', 'Code', 'source html develop', 'M8 7l-5 5 5 5M16 7l5 5-5 5M14 4l-4 16'],
    ['terminal', 'Terminal', 'console shell command cli', j(rect(2, 4, 20, 16, 2), 'M6 9l3 3-3 3M12 15h5')],
    ['queue', 'Message queue', 'queue buffer jobs messages', j(rect(2, 7, 4, 10, 1), rect(8, 7, 4, 10, 1), rect(14, 7, 4, 10, 1), 'M19.5 12H22M20.5 10.5L22 12l-1.5 1.5')],
    ['pubsub', 'Events', 'publish subscribe pub sub broker topic', j(circle(12, 12, 2.5), circle(4, 6, 2), circle(20, 6, 2), circle(4, 18, 2), circle(20, 18, 2), 'M10 10.5L5.7 7.2M14 10.5l4.3-3.3M10 13.5l-4.3 3.3M14 13.5l4.3 3.3')],
    ['stream', 'Data stream', 'streaming flow realtime', 'M2 8c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 13c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2M2 18c2.5 0 2.5-2 5-2s2.5 2 5 2 2.5-2 5-2 2.5 2 5 2'],
    ['pipeline', 'Pipeline', 'etl steps process flow', j(rect(2, 9, 5, 6, 1), rect(9.5, 9, 5, 6, 1), rect(17, 9, 5, 6, 1), 'M7 12h2.5M14.5 12H17')],
    ['container', 'Container', 'docker image package', j(rect(2, 6, 20, 12, 1), 'M6 9v6M10 9v6M14 9v6M18 9v6')],
    ['cluster', 'Cluster', 'orchestration nodes pods', j(HEX, circle(12, 12, 3), 'M12 9V5M12 15v4M9.4 10.5L6 8.5M14.6 13.5L18 15.5M9.4 13.5L6 15.5M14.6 10.5L18 8.5')],
    ['microservice', 'Service', 'microservice component module', j(HEX, 'M12 7l4.3 2.5v5L12 17l-4.3-2.5v-5z')],
    ['vm', 'Virtual machine', 'vm instance compute', j(MONITOR, rect(6, 7, 12, 7, 1))],
    ['load-balancer', 'Load balancer', 'traffic distribute spread', j(circle(12, 5, 2.5), circle(4, 19, 2), circle(12, 19, 2), circle(20, 19, 2), 'M12 7.5V17M10.5 7L5 17M13.5 7L19 17')],
    ['gateway', 'Gateway', 'entry point api gateway ingress', 'M3 21V10l9-6 9 6v11M8 21v-7h8v7M3 21h18'],
    ['proxy', 'Proxy', 'middleware relay', j(circle(4, 12, 2), circle(20, 12, 2), rect(9, 8, 6, 8, 1), 'M6 12h3M15 12h3')],
    ['firewall', 'Firewall', 'wall security block', j(rect(3, 4, 18, 16, 1), 'M3 9.3h18M3 14.7h18M9 4v5.3M15 4v5.3M6 9.3v5.4M12 9.3v5.4M18 9.3v5.4M9 14.7V20M15 14.7V20')],
    ['security', 'Security', 'shield check protected secure', j(SHIELD, 'M8.5 12l2.5 2.5 4.5-5')],
    ['identity', 'Identity', 'auth login sso badge user', j(rect(4, 3, 16, 18, 2), circle(12, 10, 3), 'M7.5 17.5a5 5 0 019 0M10 3v2h4V3')],
    ['vault', 'Secrets', 'vault keys passwords', j(rect(3, 6, 18, 15, 2), circle(10, 13.5, 2.5), 'M12.5 13.5H17M15.5 13.5v2M8 6V4.5a4 4 0 018 0V6')],
    ['browser', 'Web app', 'browser website frontend client', j(rect(2, 4, 20, 16, 2), 'M2 9h20M5.5 6.5h.01M8.5 6.5h.01M11.5 6.5h.01')],
    ['mobile-app', 'Mobile app', 'ios android client', j(rect(6, 2, 12, 20, 2), rect(9, 6, 6, 6, 1), 'M11 18h2')],
    ['bucket', 'Object storage', 'bucket blob files s3', j(ellipse(12, 6, 8, 2.5), 'M4 6l2 15h12l2-15')],
    ['hard-drive', 'Disk', 'hard drive volume storage', j(rect(2, 13, 20, 8, 2), 'M2 13l3.5-8h13L22 13M6 17h.01M10 17h.01')],
    ['backup', 'Backup', 'restore copy snapshot', j(ellipse(12, 5, 6, 2), 'M6 5v6c0 1.1 2.7 2 6 2s6-.9 6-2V5M4 15a8 4 0 0016 1M20 13v3.5h-3.5')],
    ['cdn', 'CDN', 'edge content delivery cache global', j(circle(12, 12, 6), 'M6 12h12M12 6c1.6 1.7 2.4 3.7 2.4 6s-.8 4.3-2.4 6c-1.6-1.7-2.4-3.7-2.4-6s.8-4.3 2.4-6z', circle(3.5, 4, 1.5), circle(20.5, 4, 1.5), circle(3.5, 20, 1.5), circle(20.5, 20, 1.5), 'M4.6 5.1l3 3M19.4 5.1l-3 3M4.6 18.9l3-3M19.4 18.9l-3-3')],
    ['dns', 'DNS', 'domain name lookup', j(circle(12, 9, 6), 'M6 9h12M12 3c1.6 1.7 2.4 3.7 2.4 6s-.8 4.3-2.4 6c-1.6-1.7-2.4-3.7-2.4-6S10.4 4.7 12 3zM12 15v3M4 21h16')],
    ['network', 'Network', 'nodes topology connected', j(circle(12, 5, 2.5), circle(5, 19, 2.5), circle(19, 19, 2.5), 'M10.8 7.2L6.2 16.8M13.2 7.2l4.6 9.6M7.5 19h9')],
    ['router', 'Router', 'network wifi modem', j(rect(2, 13, 20, 8, 2), 'M6 17h.01M10 17h.01M15 13V9M12.5 7a3.5 3.5 0 015 0M10 4.5a7 7 0 0110 0')],
    ['switch', 'Network switch', 'ports lan hub', j(rect(2, 8, 20, 8, 2), 'M6 12h.01M9 12h.01M12 12h.01M15 12h.01M18 12h.01M6 4h12M15 2l3 2-3 2M18 20H6M9 18l-3 2 3 2')],
    ['cpu', 'Processor', 'cpu chip compute', j(rect(6, 6, 12, 12, 1), rect(9, 9, 6, 6), 'M9 2v4M15 2v4M9 18v4M15 18v4M2 9h4M2 15h4M18 9h4M18 15h4')],
    ['memory', 'Memory', 'ram chip', j(rect(2, 7, 20, 10, 1), 'M6 17v3M10 17v3M14 17v3M18 17v3M6 10h3v4H6zM11 10h2v4h-2zM15 10h3v4h-3z')],
    ['iot', 'IoT device', 'sensor internet of things', j(rect(7, 10, 10, 10, 1), 'M10 13h4v4h-4zM12 10V7M8.5 5.5a5 5 0 017 0M6 3a8.5 8.5 0 0112 0')],
    ['monitoring', 'Monitoring', 'activity health pulse metrics', 'M3 12h4l3-8 4 16 3-8h4'],
    ['logs', 'Logs', 'log records audit', j(rect(4, 3, 16, 18, 2), 'M8 8h8M8 12h8M8 16h5')],
    ['analytics', 'Analytics', 'dashboard metrics reporting', j(rect(3, 3, 18, 18, 2), 'M7 16v-3M12 16V8M17 16v-6')],
    ['scheduler', 'Scheduler', 'cron timer job stopwatch', j(circle(12, 13, 8), 'M12 9v4l2.5 2.5M9 2h6M12 2v3')],
    ['ml', 'AI model', 'machine learning neural network ml', j(circle(5, 6, 2), circle(5, 18, 2), circle(12, 12, 2), circle(19, 6, 2), circle(19, 18, 2), 'M7 6.8l3.2 4M7 17.2l3.2-4M13.8 11l3.4-3.8M13.8 13l3.4 3.8')],
    ['repository', 'Repository', 'repo git source code', 'M4 19.5A2.5 2.5 0 016.5 17H20V3H6.5A2.5 2.5 0 004 5.5zM9 7v6M9 10h3a2 2 0 002-2'],
    ['cicd', 'CI / CD', 'build deploy release continuous', 'M7 9a3 3 0 100 6c3 0 7-6 10-6a3 3 0 110 6c-3 0-7-6-10-6zM19 5.5l1.5 1.5-1.5 1.5'],
    ['region', 'Region', 'location zone datacenter', j('M12 21s-6-5.4-6-10a6 6 0 0112 0c0 4.6-6 10-6 10z', circle(12, 11, 2), 'M3 21h18')],
  ],
};

/** Every icon, category by category. */
export const ICONS: IconDef[] = ICON_CATEGORIES.flatMap(({ id: cat }) =>
  GROUPS[cat].map(([id, label, tags, d]) => ({ id, label, cat, tags, d })),
);

const BY_ID = new Map(ICONS.map((i) => [i.id, i]));

/** An icon by id (an unknown id, from a newer niro, draws as a question mark in a box). */
export function iconDef(id: string | undefined): IconDef | undefined {
  return id ? BY_ID.get(id) : undefined;
}

const UNKNOWN = j(rect(3, 3, 18, 18, 3), 'M9.5 9a2.5 2.5 0 015 .5c0 1.5-2.5 2-2.5 3.5M12 17h.01');

/** Path data for an icon id. */
export const iconPath = (id: string | undefined) => iconDef(id)?.d ?? UNKNOWN;

/**
 * Icons whose name, id or search words contain every word of `query`, from
 * every category; with no words, the icons of `cat` (all of them without one).
 */
export function searchIcons(query: string, cat?: IconCategory | null): IconDef[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return ICONS.filter((i) => {
    if (cat && !words.length && i.cat !== cat) return false;
    if (!words.length) return true;
    const hay = `${i.label} ${i.id} ${i.tags} ${i.cat}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
}

/** Room for an icon's label under it (world units, for its font size). */
export const iconLabelH = (fontSize: number) => fontSize * 1.6;
