import type { ReactNode } from 'react';

const Svg = ({ children }: { children: ReactNode }) => (
  <svg
    width="20"
    height="20"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    {children}
  </svg>
);

export const Icons = {
  select: () => (
    <Svg>
      <path d="M5 3l14 8-6 1.5L10 19z" />
    </Svg>
  ),
  hand: () => (
    <Svg>
      <path d="M8 13V5.5a1.5 1.5 0 013 0V12M11 11.5v-7a1.5 1.5 0 013 0V12M14 11.5V6.5a1.5 1.5 0 013 0V15a6 6 0 01-6 6h-1a6 6 0 01-4.6-2.2L3.7 15a1.6 1.6 0 012.4-2L8 15" />
    </Svg>
  ),
  sticky: () => (
    <Svg>
      <path d="M4 4h16v10l-6 6H4z" />
      <path d="M14 20v-6h6" />
    </Svg>
  ),
  text: () => (
    <Svg>
      <path d="M5 6V4h14v2M12 4v16M9 20h6" />
    </Svg>
  ),
  rect: () => (
    <Svg>
      <rect x="4" y="5" width="16" height="14" rx="1.5" />
    </Svg>
  ),
  ellipse: () => (
    <Svg>
      <circle cx="12" cy="12" r="8" />
    </Svg>
  ),
  pen: () => (
    <Svg>
      <path d="M15.5 4.5l4 4L8 20H4v-4z" />
      <path d="M13 7l4 4" />
    </Svg>
  ),
  highlighter: () => (
    <Svg>
      <path d="M15 4l5 5-8.5 8.5-5-5z" />
      <path d="M6.5 12.5L4 15v3h3l2.5-2.5" />
      <path d="M13 21h8" />
    </Svg>
  ),
  eraser: () => (
    <Svg>
      <path d="M4.5 15.5l9.6-9.6a2 2 0 012.8 0l2.2 2.2a2 2 0 010 2.8L11 19H8z" />
      <path d="M9.5 10.5l4.5 4.5" />
      <path d="M11 19h9" />
    </Svg>
  ),
  frame: () => (
    <Svg>
      <path d="M7 3v18M17 3v18M3 7h18M3 17h18" />
    </Svg>
  ),
  connector: () => (
    <Svg>
      <path d="M4 19C10 19 8 6 18 6" />
      <path d="M15 3l4 3-3 4" />
    </Svg>
  ),
  lineStraight: () => (
    <Svg>
      <path d="M5 19L19 5" />
    </Svg>
  ),
  lineElbow: () => (
    <Svg>
      <path d="M4 19h8V5h8" />
    </Svg>
  ),
  lineCurved: () => (
    <Svg>
      <path d="M4 19C12 19 12 5 20 5" />
    </Svg>
  ),
  chevronLeft: () => (
    <Svg>
      <path d="M15 6l-6 6 6 6" />
    </Svg>
  ),
  chevronRight: () => (
    <Svg>
      <path d="M9 6l6 6-6 6" />
    </Svg>
  ),
  alignLeft: () => (
    <Svg>
      <path d="M4 6h16M4 10h10M4 14h16M4 18h10" />
    </Svg>
  ),
  alignCenter: () => (
    <Svg>
      <path d="M4 6h16M7 10h10M4 14h16M7 18h10" />
    </Svg>
  ),
  alignRight: () => (
    <Svg>
      <path d="M4 6h16M10 10h10M4 14h16M10 18h10" />
    </Svg>
  ),
  alignTop: () => (
    <Svg>
      <path d="M4 4h16" />
      <rect x="8" y="7" width="8" height="8" rx="1" />
    </Svg>
  ),
  alignMiddle: () => (
    <Svg>
      <path d="M4 12h3M17 12h3" />
      <rect x="8" y="8" width="8" height="8" rx="1" />
    </Svg>
  ),
  alignBottom: () => (
    <Svg>
      <path d="M4 20h16" />
      <rect x="8" y="9" width="8" height="8" rx="1" />
    </Svg>
  ),
  pencil: () => (
    <Svg>
      <path d="M4 20h4L19 9l-4-4L4 16z" />
      <path d="M13.5 6.5l4 4" />
    </Svg>
  ),
  check: () => (
    <Svg>
      <path d="M5 12.5l4.5 4.5L19 7.5" />
    </Svg>
  ),
  image: () => (
    <Svg>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <circle cx="9" cy="10" r="1.8" />
      <path d="M21 16l-5-5-9 9" />
    </Svg>
  ),
  // Aligning items (a guide line and two blocks).
  arrLeft: () => (
    <Svg>
      <path d="M4 3v18" />
      <rect x="7" y="6" width="12" height="4" rx="1" />
      <rect x="7" y="14" width="7" height="4" rx="1" />
    </Svg>
  ),
  arrCenter: () => (
    <Svg>
      <path d="M12 3v18" />
      <rect x="5" y="6" width="14" height="4" rx="1" />
      <rect x="8" y="14" width="8" height="4" rx="1" />
    </Svg>
  ),
  arrRight: () => (
    <Svg>
      <path d="M20 3v18" />
      <rect x="5" y="6" width="12" height="4" rx="1" />
      <rect x="10" y="14" width="7" height="4" rx="1" />
    </Svg>
  ),
  arrTop: () => (
    <Svg>
      <path d="M3 4h18" />
      <rect x="6" y="7" width="4" height="12" rx="1" />
      <rect x="14" y="7" width="4" height="7" rx="1" />
    </Svg>
  ),
  arrMiddle: () => (
    <Svg>
      <path d="M3 12h18" />
      <rect x="6" y="5" width="4" height="14" rx="1" />
      <rect x="14" y="8" width="4" height="8" rx="1" />
    </Svg>
  ),
  arrBottom: () => (
    <Svg>
      <path d="M3 20h18" />
      <rect x="6" y="5" width="4" height="12" rx="1" />
      <rect x="14" y="10" width="4" height="7" rx="1" />
    </Svg>
  ),
  spreadX: () => (
    <Svg>
      <path d="M3 4v16M21 4v16" />
      <rect x="9.5" y="7" width="5" height="10" rx="1" />
    </Svg>
  ),
  spreadY: () => (
    <Svg>
      <path d="M4 3h16M4 21h16" />
      <rect x="7" y="9.5" width="10" height="5" rx="1" />
    </Svg>
  ),
  group: () => (
    <Svg>
      <rect x="3" y="3" width="18" height="18" rx="2" strokeDasharray="3 2.5" />
      <rect x="7" y="7" width="5" height="5" rx="1" />
      <rect x="12" y="12" width="5" height="5" rx="1" />
    </Svg>
  ),
  ungroup: () => (
    <Svg>
      <rect x="3" y="3" width="8" height="8" rx="1.5" />
      <rect x="13" y="13" width="8" height="8" rx="1.5" />
    </Svg>
  ),
  search: () => (
    <Svg>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16 16l5 5" />
    </Svg>
  ),
  task: () => (
    <Svg>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M7 12l2.5 2.5L15 9M3 8h18" />
    </Svg>
  ),
  code: () => (
    <Svg>
      <path d="M8 7l-5 5 5 5M16 7l5 5-5 5M13.5 5l-3 14" />
    </Svg>
  ),
  table: () => (
    <Svg>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 9.5h18M3 14.75h18M9 4v16M15 4v16" />
    </Svg>
  ),
  tableHeader: () => (
    <Svg>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 9.5h18M9 9.5V20M15 9.5V20" />
      <path d="M5 6.75h14" strokeWidth="3" />
    </Svg>
  ),
  blueprint: () => (
    <Svg>
      <path d="M12 3l1.6 4.4L18 9l-4.4 1.6L12 15l-1.6-4.4L6 9l4.4-1.6z" />
      <path d="M18.5 14.5l.8 2.2 2.2.8-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8zM4 17h7M4 20.5h10" />
    </Svg>
  ),
  folder: () => (
    <Svg>
      <path d="M3 6a2 2 0 012-2h4l2 2h8a2 2 0 012 2v10a2 2 0 01-2 2H5a2 2 0 01-2-2z" />
    </Svg>
  ),
  detach: () => (
    <Svg>
      <rect x="3" y="9" width="7" height="6" rx="1.5" />
      <rect x="14" y="4" width="7" height="6" rx="1.5" />
      <path d="M10 12h2M14 13v.01M16 15l2 2M14 19h7" />
    </Svg>
  ),
  lifeline: () => (
    <Svg>
      <rect x="6" y="3" width="12" height="6" rx="1.5" />
      <path d="M12 9v12" strokeDasharray="2 2.2" />
    </Svg>
  ),
  activation: () => (
    <Svg>
      <path d="M12 3v4M12 17v4" strokeDasharray="2 2.2" />
      <rect x="9.5" y="7" width="5" height="10" rx="1" />
    </Svg>
  ),
  fragment: () => (
    <Svg>
      <rect x="3" y="4" width="18" height="16" rx="1.5" />
      <path d="M3 9h6l2-2V4M3 14h18" />
    </Svg>
  ),
  moreTools: () => (
    <Svg>
      <rect x="4" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="13.5" y="4" width="6.5" height="6.5" rx="1.5" />
      <rect x="4" y="13.5" width="6.5" height="6.5" rx="1.5" />
      <path d="M16.75 13.5v6.5M13.5 16.75H20" />
    </Svg>
  ),
  pin: () => (
    <Svg>
      <path d="M9 4h6l-1 5 3 3v2H7v-2l3-3zM12 14v6" />
    </Svg>
  ),
  move: () => (
    <Svg>
      <path d="M12 3v18M3 12h18M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3" />
    </Svg>
  ),
  icons: () => (
    <Svg>
      <circle cx="7" cy="7" r="3.5" />
      <path d="M17 3.5l3.5 6h-7z" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="1.5" />
      <path d="M17 13.5l1.2 2.4 2.6.4-1.9 1.8.5 2.6-2.4-1.2-2.4 1.2.5-2.6-1.9-1.8 2.6-.4z" />
    </Svg>
  ),
  tag: () => (
    <Svg>
      <path d="M3 12V4h8l10 10-8 8L3 12z" />
      <circle cx="7.5" cy="8.5" r="1.5" />
    </Svg>
  ),
  workshop: () => (
    <Svg>
      <circle cx="12" cy="13" r="7.5" />
      <path d="M12 9v4l2.5 2M9.5 2.5h5M12 2.5v3" />
    </Svg>
  ),
  minimap: () => (
    <Svg>
      <rect x="3" y="5" width="18" height="14" rx="2" />
      <rect x="11" y="9" width="6" height="5" rx="1" />
    </Svg>
  ),
  mindmap: () => (
    <Svg>
      <rect x="8.5" y="9.5" width="7" height="5" rx="2" />
      <rect x="1.5" y="3" width="4.5" height="3.5" rx="1.2" />
      <rect x="1.5" y="17.5" width="4.5" height="3.5" rx="1.2" />
      <rect x="18" y="10.25" width="4.5" height="3.5" rx="1.2" />
      <path d="M8.5 11c-1.5 0-1.5-6-2.5-6M8.5 13c-1.5 0-1.5 6-2.5 6M15.5 12H18" />
    </Svg>
  ),
  addChild: () => (
    <Svg>
      <rect x="2" y="8" width="8" height="8" rx="2" />
      <path d="M10 12h4M18 9v6M15 12h6" />
    </Svg>
  ),
  addSibling: () => (
    <Svg>
      <rect x="6" y="2" width="12" height="7" rx="2" />
      <path d="M12 9v4M12 15v6M9 18h6" />
    </Svg>
  ),
  stack: () => (
    <Svg>
      <rect x="4" y="3" width="16" height="18" rx="2" />
      <rect x="7" y="6" width="10" height="3.5" rx="1" />
      <rect x="7" y="11.5" width="10" height="3.5" rx="1" />
    </Svg>
  ),
  template: () => (
    <Svg>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M3 9h18M9 9v12" />
    </Svg>
  ),
  saveTemplate: () => (
    <Svg>
      <rect x="3" y="3" width="13" height="13" rx="2" />
      <path d="M3 8h13M8 8v8" />
      <path d="M19 14v7M15.5 17.5h7" />
    </Svg>
  ),
  grid: () => (
    <Svg>
      <rect x="4" y="4" width="7" height="7" rx="1" />
      <rect x="13" y="4" width="7" height="7" rx="1" />
      <rect x="4" y="13" width="7" height="7" rx="1" />
      <rect x="13" y="13" width="7" height="7" rx="1" />
    </Svg>
  ),
  focus: () => (
    <Svg>
      <path d="M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3" />
      <circle cx="12" cy="12" r="2.5" />
    </Svg>
  ),
  eye: () => (
    <Svg>
      <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z" />
      <circle cx="12" cy="12" r="3" />
    </Svg>
  ),
  eyeOff: () => (
    <Svg>
      <path d="M10.6 5.1A10 10 0 0112 5c6.5 0 10 7 10 7a17 17 0 01-2.7 3.6M6.6 6.6A17 17 0 002 12s3.5 7 10 7a9.7 9.7 0 005.4-1.6" />
      <path d="M9.9 9.9a3 3 0 004.2 4.2" />
      <path d="M3 3l18 18" />
    </Svg>
  ),
  play: () => (
    <Svg>
      <path d="M7 5l12 7-12 7z" />
    </Svg>
  ),
  chevronDown: () => (
    <Svg>
      <path d="M7 10l5 5 5-5" />
    </Svg>
  ),
  download: () => (
    <Svg>
      <path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
    </Svg>
  ),
  upload: () => (
    <Svg>
      <path d="M12 20V9M7 13l5-5 5 5M5 4h14" />
    </Svg>
  ),
  resetCurve: () => (
    <Svg>
      <path d="M4 19C12 19 12 5 20 5" strokeDasharray="2 3" />
      <path d="M3 12a9 9 0 0115-6.7L20 7" />
      <path d="M20 3v4h-4" />
    </Svg>
  ),
  arrowStart: () => (
    <Svg>
      <path d="M20 12H5" />
      <path d="M9 7l-5 5 5 5" fill="currentColor" />
    </Svg>
  ),
  arrowEnd: () => (
    <Svg>
      <path d="M4 12h15" />
      <path d="M15 7l5 5-5 5" fill="currentColor" />
    </Svg>
  ),
  bell: () => (
    <Svg>
      <path d="M6 16V11a6 6 0 0112 0v5l1.5 2h-15z" />
      <path d="M10 20a2 2 0 004 0" />
    </Svg>
  ),
  history: () => (
    <Svg>
      <path d="M3 12a9 9 0 103-6.7L3 8" />
      <path d="M3 3v5h5M12 7v5l3 2" />
    </Svg>
  ),
  restore: () => (
    <Svg>
      <path d="M4 12a8 8 0 108-8 8 8 0 00-6 2.7" />
      <path d="M5 3v4h4" />
    </Svg>
  ),
  undo: () => (
    <Svg>
      <path d="M9 14L4 9l5-5" />
      <path d="M4 9h10a6 6 0 010 12h-3" />
    </Svg>
  ),
  redo: () => (
    <Svg>
      <path d="M15 14l5-5-5-5" />
      <path d="M20 9H10a6 6 0 000 12h3" />
    </Svg>
  ),
  plus: () => (
    <Svg>
      <path d="M12 5v14M5 12h14" />
    </Svg>
  ),
  minus: () => (
    <Svg>
      <path d="M5 12h14" />
    </Svg>
  ),
  fit: () => (
    <Svg>
      <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />
    </Svg>
  ),
  trash: () => (
    <Svg>
      <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
    </Svg>
  ),
  copy: () => (
    <Svg>
      <rect x="8" y="8" width="12" height="12" rx="2" />
      <path d="M16 8V5a1 1 0 00-1-1H5a1 1 0 00-1 1v10a1 1 0 001 1h3" />
    </Svg>
  ),
  front: () => (
    <Svg>
      <rect x="9" y="9" width="11" height="11" rx="1.5" fill="currentColor" />
      <path d="M15 5V4H4v11h1" />
    </Svg>
  ),
  back: () => (
    <Svg>
      <rect x="4" y="4" width="11" height="11" rx="1.5" fill="currentColor" />
      <path d="M19 9h1v11H9v-1" />
    </Svg>
  ),
  comment: () => (
    <Svg>
      <path d="M4 5h16v11H9l-5 4z" />
    </Svg>
  ),
  emoji: () => (
    <Svg>
      <circle cx="12" cy="12" r="9" />
      <path d="M8.5 14.5a4.5 4.5 0 007 0" />
      <path d="M9 9.5h.01M15 9.5h.01" strokeWidth="2.6" />
    </Svg>
  ),
  link: () => (
    <Svg>
      <path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1.3 1.3" />
      <path d="M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1.3-1.3" />
    </Svg>
  ),
  lock: () => (
    <Svg>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 018 0v3" />
    </Svg>
  ),
  unlock: () => (
    <Svg>
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 017.5-2" />
    </Svg>
  ),
  crop: () => (
    <Svg>
      <path d="M6 2v14a2 2 0 002 2h14M2 6h14a2 2 0 012 2v14" />
    </Svg>
  ),
  hide: () => (
    <Svg>
      <path d="M3 12s3.5-6 9-6 9 6 9 6-3.5 6-9 6-9-6-9-6z" />
      <path d="M4 4l16 16" />
    </Svg>
  ),
  external: () => (
    <Svg>
      <path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5" />
    </Svg>
  ),
};
