/**
 * The help guide's topics (the "?" panel, Guide tab): what each part of niro is
 * for and how to use it, in a few steps. Plain data; the panel turns `tryIt`
 * actions into real ones. Keep in step with the README's feature list.
 */

/** Something the guide's "Try it" button can do. */
export type HelpAction =
  | 'sticky'
  | 'shape'
  | 'connector'
  | 'pen'
  | 'frame'
  | 'comment'
  | 'emoji'
  | 'image'
  | 'link'
  | 'templates'
  | 'mindmap'
  | 'search'
  | 'present'
  | 'export'
  | 'workshop'
  | 'dashboard'
  | 'pdf'
  | 'task'
  | 'table'
  | 'icons'
  | 'sequence'
  | 'blueprint'
  | 'history';

export interface HelpTopic {
  id: string;
  /** An emoji shown before the title. */
  icon: string;
  title: string;
  /** One line: what it is for. */
  what: string;
  /** How to use it, step by step. */
  steps: string[];
  tryIt?: { label: string; action: HelpAction };
}

export const HELP_TOPICS: HelpTopic[] = [
  {
    id: 'toolbar',
    icon: '🧰',
    title: 'The toolbar',
    what: 'Every tool on the left: the everyday ones on the bar, the rest one click away.',
    steps: [
      'The bar holds Select, Hand, Templates, Sticky note, Text, Shapes, Connector, Pen, Frame and Comment, then undo and redo.',
      'More tools (the squares-and-plus button) lists every tool with its name and key: the basics, then ellipse, table, task card, code block, lifeline and fragment (sequence diagrams), mind map, image, icon library, emoji, link card and workshop tools.',
      'The arrow next to a tool shows what is inside it: every shape, pen / highlighter / eraser, frame sizes, every template, all icons and emoji. Click one to use it (icons and emoji keep the panel open so you can add several).',
      'Type in its search box to find anything: a tool, a shape, an icon ("database"), a template ("retro").',
      'Click the pin next to a tool to keep it on the bar (Image is pinned at first); click it again to take it off. This browser remembers your bar.',
      'Click the tool you are using again to hide its options (shapes, pen, frame sizes); they come back with the next tool. Every key works whether its tool is on the bar or not.',
    ],
  },
  {
    id: 'move',
    icon: '🧭',
    title: 'Moving around',
    what: 'The board is endless: pan and zoom to get anywhere.',
    steps: [
      'Scroll, right-drag, Space + drag or the Hand tool (H) to pan.',
      'Ctrl + scroll or pinch to zoom; Shift+1 fits everything on screen.',
      'On a phone or tablet: drag the empty board with one finger to pan, pinch with two to zoom, tap to select, double-tap to type, and hold a finger still for half a second to open the menu. On a phone the toolbar runs along the bottom: swipe it sideways for more tools.',
      'The zoom controls sit in the bottom-right corner; the map button next to them shows a minimap: the whole board in small, click or drag on it to jump there.',
    ],
  },
  {
    id: 'sticky',
    icon: '🟨',
    title: 'Sticky notes and text',
    what: 'Quick notes and free text for ideas, labels and titles.',
    steps: [
      'N places a sticky note, T a text box: click the board (or drag to size).',
      'Double-click (or Enter) to type; Esc or a click outside finishes.',
      'The toolbar above changes size, bold, alignment and colors; select a few words to style just those.',
      'Many at once: paste a list (one idea per line) onto the board, or right-click the board → "Add sticky notes from a list…": one sticky per line, in a grid.',
      'Tags: the tag button in the toolbar adds tags like "urgent" or "idea" (colored chips on the item). In that menu the pencil renames a tag everywhere on the board and × removes it from every item.',
    ],
    tryIt: { label: 'Place a sticky note', action: 'sticky' },
  },
  {
    id: 'shapes',
    icon: '🔷',
    title: 'Shapes and borders',
    what: 'Boxes, circles, diamonds, arrows and more, with text inside.',
    steps: [
      'R opens the shapes flyout: pick a shape, then click or drag on the board (O for an ellipse).',
      'Change the shape, border color, width and pattern from its toolbar.',
      'Drag a corner to scale the shape and its text; typing more than fits makes it grow.',
    ],
    tryIt: { label: 'Pick a shape', action: 'shape' },
  },
  {
    id: 'lines',
    icon: '↗️',
    title: 'Connectors (lines and arrows)',
    what: 'Link shapes so the line follows them when they move.',
    steps: [
      'Select a shape and drag from one of its blue dots to another shape (or use L).',
      'Hovering a dot previews a connected copy; click it to add the next step quickly.',
      'From the line\'s toolbar: straight, elbow or curved, start and end shapes, dashes, a label and end labels (like 1 or *).',
      'Drag the small dots on a selected line to bend it; double-click a bend to remove it.',
    ],
    tryIt: { label: 'Draw a connector', action: 'connector' },
  },
  {
    id: 'draw',
    icon: '✏️',
    title: 'Drawing',
    what: 'Freehand pen, highlighter and an eraser for sketching and marking up.',
    steps: ['P for the pen, Shift+P for the highlighter, E for the eraser.', 'Pick colors and widths next to the toolbar.', 'The eraser only rubs out pen strokes, never other items.'],
    tryIt: { label: 'Pick the pen', action: 'pen' },
  },
  {
    id: 'media',
    icon: '🖼️',
    title: 'Images, emoji, link cards and embeds',
    what: 'Bring pictures, reactions, web links, videos and documents onto the board.',
    steps: [
      'Paste a picture (Ctrl+V), drop image files on the board, or press I.',
      'J opens the emoji picker: great for votes and status marks.',
      'Paste a web address (or press K) to get a link card with the page\'s title, picture and description (with the niro server).',
      'YouTube, Vimeo, Loom, Figma, Google Docs / Sheets / Slides, Spotify and CodePen links play inside the board (an embed). Click "Click to use" to watch or scroll it; drag it by its title bar. The toolbar switches between embed and card.',
    ],
    tryIt: { label: 'Open the emoji picker', action: 'emoji' },
  },
  {
    id: 'frames',
    icon: '🖼',
    title: 'Frames',
    what: 'Titled areas that hold related things together; they also become slides.',
    steps: [
      'F, then click or drag; formats like 16:9, A4 and Phone are next to the toolbar.',
      'Moving or copying a frame takes everything inside it along.',
      'Its toolbar can fit it to its contents, clip what sticks out, hide it from others, stack cards (kanban), copy a link to it or export it as an image.',
      'Focus mode (frame toolbar): dims everything outside the frame while you keep working in it; Esc with nothing selected leaves it.',
      'The frames panel (grid button in the top-left bar) lists every frame with a live picture: click to go there, drag to reorder the slides, double-click a name to rename it.',
    ],
    tryIt: { label: 'Draw a frame', action: 'frame' },
  },
  {
    id: 'present',
    icon: '▶️',
    title: 'Slides and presenting',
    what: 'Present frames as full-screen slides, right from the board.',
    steps: [
      'Alt+P (or Present, top right) shows every frame as a slide; arrows or Space move on, Esc ends.',
      'The slides grid lets you reorder or skip slides.',
      'Slide decks: the Slides format (frame tool) makes a deck, slides in one row. Its bar adds a blank slide; drag a frame onto the deck to insert it, drag slides to reorder, drag one out to remove it.',
      'Bring everyone (presentation controls) makes the people on the board follow you.',
    ],
    tryIt: { label: 'Start presenting', action: 'present' },
  },
  {
    id: 'templates',
    icon: '📋',
    title: 'Templates',
    what: 'Ready-made layouts: flowcharts, mind maps, UML, sequence diagrams, kanban, story maps, retros, SWOT, Business Model Canvas, personas, wireframes and more.',
    steps: [
      'Shift+T (or the toolbar button) opens the gallery; click a template, then click the board where it should go (a faded preview follows the mouse; scroll to move around, Esc or right-click cancels).',
      'Templates are ordinary items: change anything; Ctrl+Z removes the whole template.',
      'Select your own layout and use "Save as template" in its toolbar; it shows under My templates. Signed in, your templates are kept with your account, so they are on every device.',
    ],
    tryIt: { label: 'Open the templates', action: 'templates' },
  },
  {
    id: 'mindmap',
    icon: '🧠',
    title: 'Mind maps and org charts',
    what: 'Grow ideas from a central topic; the map arranges itself.',
    steps: [
      'Press M (or select a shape and click the mind map button) and type the main topic.',
      'While typing: Tab adds a child, Enter adds a sibling, Shift+Enter a new line, Esc stops (an empty new node disappears).',
      'Fold a branch with the – on a node\'s edge (+N brings it back).',
      'Drag a node past its siblings to reorder it, or onto another node to move its branch there.',
      'The node\'s toolbar switches between both sides, right side only and org chart (top-down).',
      'With a node selected, the arrow keys move to the next node: outward to a child, back to its parent, up / down to its siblings (org chart: down / up, left / right).',
      'Detach (node toolbar or right-click) makes a node and its branch a map of their own, placed a little apart.',
    ],
    tryIt: { label: 'Start a mind map', action: 'mindmap' },
  },
  {
    id: 'kanban',
    icon: '🗂️',
    title: 'Kanban columns',
    what: 'Columns of cards that stay neatly stacked, for tracking work.',
    steps: [
      'Use the Kanban board template, or turn on "Stack cards" in any frame\'s toolbar.',
      'Drag a card into a column: a line shows where it will land; let go and it slots in and the column closes up.',
      'Task cards (D) make good kanban cards: status, due date and who does it.',
    ],
    tryIt: { label: 'Open the templates', action: 'templates' },
  },
  {
    id: 'diagrams',
    icon: '📐',
    title: 'Flowcharts, UML and databases',
    what: 'Proper diagrams: flowchart shapes, class boxes, tables and relation ends.',
    steps: [
      'Flowchart shapes are in the R flyout: pill (start / end), rectangle, diamond (decision), parallelogram, document, cylinder.',
      'UML class box: name, fields and methods; press Enter twice (or type --) to start a new section. It grows taller as you type rows.',
      'Database table: the first line is the table name, then one column per line (e.g. id  PK).',
      'State diagrams: the R flyout has the UML start state (filled dot) and end state (dot in a ring).',
      'Line ends include ▷ inherits, ◇ has, ◆ owns and crow\'s feet (one, many…); end labels show 1 or *. Select the line and drag an end label to place it; double-click it to put it back.',
    ],
    tryIt: { label: 'Open the templates', action: 'templates' },
  },
  {
    id: 'sequence',
    icon: '↔️',
    title: 'Sequence diagrams',
    what: 'Who talks to whom, in time order: lifelines, messages, activation bars and fragments.',
    steps: [
      'Q places a lifeline (a participant): type its name. In More tools the Lifeline arrow offers a box, an actor or a database head; its toolbar switches them too.',
      'Select a lifeline and click the dot on its right to add the next participant beside it.',
      'Drag from a lifeline’s dashed line to another lifeline: a message, level between them. Drag back onto the same line (lower down) for a message to itself.',
      'Drag a message up or down to move it. Its toolbar sets the kind: Call (filled arrow), Async (open arrow) or Reply (dashed); 1.2.3 numbers the diagram’s messages top to bottom.',
      'A lifeline’s toolbar adds an activation bar; select the lifeline to drag a bar, resize it by its ends, or remove it with ×.',
      'Fragment (More tools): a box with alt / opt / loop / par… in its corner. Add sections with +, and double-click its tag to type one condition per line ([valid], [else]).',
      'The Sequence diagram template shows all of it.',
    ],
    tryIt: { label: 'Place a lifeline', action: 'sequence' },
  },
  {
    id: 'arrange',
    icon: '🧩',
    title: 'Selecting, groups, align and order',
    what: 'Pick things, keep them together and line them up neatly.',
    steps: [
      'Click to select, Shift+click to add or remove, drag on empty board for a box selection; Ctrl+A selects all.',
      'While moving, edges and centres snap to nearby items (pink guides) and to equal gaps; hold Alt to move freely.',
      'Ctrl+G groups the selection, Ctrl+Shift+G ungroups. Click a member to select the group; click again to pick one item.',
      'With two or more selected, the toolbar\'s align button lines them up or spreads them out evenly (one group on its own: its members).',
      '] brings to front, [ sends to back; arrows nudge (Shift = 10 px). Drag a corner to resize (text scales with shapes); Shift keeps the proportions.',
    ],
  },
  {
    id: 'menu',
    icon: '🖱️',
    title: 'Right-click menu',
    what: 'Every action for what is under the pointer.',
    steps: [
      'Right-click without dragging (dragging still pans).',
      'On items: copy, paste, duplicate, delete, order, group, lock, align, save as template, export.',
      'On the empty board: paste here, a sticky note here, templates, select all, zoom to fit, search.',
    ],
  },
  {
    id: 'search',
    icon: '🔎',
    title: 'Search',
    what: 'Find any text on the board, even far off screen.',
    steps: [
      'Ctrl+F and type: every match gets an outline and the view glides to the first.',
      'Enter or ↓ for the next, Shift+Enter or ↑ for the previous, Esc to close.',
      'It looks in notes, shapes, frame titles, link cards, comments, line labels, tags and assignees.',
      'Filter by tag: the tags on the board show under the search box; pick one or more and everything without them fades back. Closing search shows everything again.',
    ],
    tryIt: { label: 'Search the board', action: 'search' },
  },
  {
    id: 'workshop',
    icon: '⏱️',
    title: 'Workshops: timer, voting, private mode, reactions',
    what: 'Run meetings, retros and brainstorms with everyone on the board.',
    steps: [
      'The workshop button on the toolbar (the stopwatch) opens the tools. Whoever starts a timer, a vote or private mode runs it: only they (or the board owner) can change or end it; everyone else sees it and takes part.',
      'Timer: pick 1–15 minutes or type your own; everyone sees the countdown at the top. The person running it can pause, add a minute or stop; anyone can mute the end chime for themselves (bell).',
      'Voting: "Set up a vote…" asks for the question, what to vote on (sticky notes, everything, or only the items / frames you selected), votes per person, whether one item may get several of your votes, a time limit, who sees the results first, and whether the results stay anonymous or show who voted for what (everyone is told before voting).',
      'Taking part: a notice says a vote started; the items you can vote on get a dashed outline. Click to vote, Shift+click to take a vote back. You only see your own votes until it ends. Viewers (view-only members) can vote too.',
      'Voting box (right side): every idea in the vote as a card. + and − add or take back your votes, clicking a card shows it on the board, dragging a card onto the board drops a copy, and the blank field at the bottom adds a new idea as a sticky note.',
      'Results: when time runs out (or the facilitator ends it), badges show the totals and a ranked list appears; click a row to go there. With "Me first", the facilitator shares the results when ready.',
      'Private mode: while it is on, what anyone adds is covered for the others; "Reveal everything" shows it all at once.',
      'Reactions: click an emoji and it floats up on everyone\'s screen with your name.',
    ],
    tryIt: { label: 'Open the workshop tools', action: 'workshop' },
  },
  {
    id: 'comments',
    icon: '💬',
    title: 'Comments',
    what: 'Discuss a spot on the board without changing it.',
    steps: [
      'C, then click where the comment belongs; write and Post.',
      'Click a pin to read and reply, resolve or delete it.',
      'Type @ to mention someone (people on the board, members, past commenters): ↑ ↓ to pick, Enter to take the name. They get a notice and a red dot on the pin until they open it.',
    ],
    tryIt: { label: 'Add a comment', action: 'comment' },
  },
  {
    id: 'tasks',
    icon: '✅',
    title: 'Task cards and code blocks',
    what: 'Track work on the board, and share code that stays readable.',
    steps: [
      'D places a task card: type its name; its toolbar sets the status (To do / Doing / Done), a due date (late ones turn red) and who does it (board members and people on the board are suggested).',
      'B places a code block: double-click and type or paste code (Tab indents); pick the language in its toolbar for colors.',
      'Both grow taller while you type and can carry tags.',
    ],
    tryIt: { label: 'Place a task card', action: 'task' },
  },
  {
    id: 'tables',
    icon: '▦',
    title: 'Tables',
    what: 'A grid you type in: plans, comparisons, data, schedules.',
    steps: [
      'U places a 3 × 3 table (or drag to size it) and starts typing in the first cell. Pasting cells copied from Excel or Google Sheets makes a table too.',
      'Double-click a cell to type. Tab goes to the next cell (Tab in the last cell adds a row), Enter to the cell below, Shift+Enter makes a new line, Esc finishes.',
      'Click a selected table’s cell to pick it; drag or Shift+click for a block; arrow keys move, typing replaces the text, Delete empties the cells, Ctrl+C copies them for a spreadsheet, and pasting fills cells from there.',
      'The grips above columns and beside rows pick a whole column or row; the + buttons add one; drag a border between them to resize. Rows grow taller to fit their text.',
      'The toolbar sets bold, alignment and cell color (for the picked cells, or every cell), the header row, the text size, and (with cells picked) inserts, moves or deletes rows and columns. Right-click a cell for the same.',
      'Drag the table by its move grip (top-left corner) once it is selected, or drag it straight away before selecting it. Two people can type in different cells at the same time.',
    ],
    tryIt: { label: 'Place a table', action: 'table' },
  },
  {
    id: 'icons',
    icon: '⭐',
    title: 'Icons',
    what: 'Line icons for diagrams, architecture sketches and quick visuals.',
    steps: [
      'Press W (or the icon button in the toolbar) to open the icon library: search by name (server, chart, user…) or pick a category.',
      'Click an icon to place it in the middle of the view, or drag it onto the board. The panel stays open for the next one.',
      'Recolor it with the toolbar colors; resize it like any item (it keeps its shape); connect it with lines like a shape.',
      'Its toolbar adds a label under the icon, or replaces the icon: with icons selected, a click in the library swaps theirs.',
    ],
    tryIt: { label: 'Open the icon library', action: 'icons' },
  },
  {
    id: 'blueprint',
    icon: '✨',
    title: 'Blueprint: boards from your AI',
    what: 'Ask your own AI (Claude, ChatGPT…) for a diagram or a board, paste its answer, and niro draws it.',
    steps: [
      'Open Blueprint (More tools, or Shift+B) and click "Copy the niro prompt". Paste it into your AI chat once; it teaches the AI how to describe a board for niro. "Download as a file" gives the same prompt to keep.',
      'Ask the AI in your own words: "a flowchart of our sign-up", "a kanban of the launch tasks and a table of the team", "a sequence diagram of the login".',
      'Copy its answer and press Ctrl+V on the board (or paste it in the Blueprint box to see a preview first). A faded preview follows the mouse: click where it should go.',
      'niro builds ordinary items: flowcharts, architecture diagrams with icons, sequence diagrams, mind maps, org charts, class and database diagrams, sticky notes, kanban columns with task cards, tables and headings. Move and edit them like anything else.',
      'If the AI made a mistake, niro still builds what it can and lists what it fixed or skipped. "Copy problems for your AI" gives you a message to paste back so it sends a corrected version.',
      'Change a diagram that is already on the board: select it, right-click → "Copy as blueprint (for your AI)" (also a button in the Blueprint box), paste that into your AI chat and say what to change. Paste its answer back and place the new version.',
      'Mermaid works too: if your AI answers with Mermaid text (flowchart, sequenceDiagram, mindmap, classDiagram, erDiagram), paste it the same way, with or without the niro prompt. Sequence diagrams keep their alt / opt / loop boxes and conditions.',
      'In the Blueprint box, pasting replaces what was there; "Update preview" redraws it and "Clear" empties the box.',
      'No AI at hand? "Try an example" in the Blueprint box shows what one looks like.',
    ],
    tryIt: { label: 'Open Blueprint', action: 'blueprint' },
  },
  {
    id: 'lock',
    icon: '🔒',
    title: 'Lock',
    what: 'Stop things from moving by accident (backgrounds, layouts).',
    steps: ['Select and press Ctrl+Shift+L (or the lock button).', 'Locked items can still be selected and copied; unlock from their toolbar.'],
  },
  {
    id: 'edit',
    icon: '↩️',
    title: 'Undo, copy and paste',
    what: 'The everyday editing keys.',
    steps: [
      'Ctrl+Z undoes, Ctrl+Shift+Z or Ctrl+Y redoes (only your own changes).',
      'Ctrl+C / X / V copy, cut and paste: with the mouse over the board, pasted copies land where the pointer is. Ctrl+D duplicates (next to the original); Del deletes; Ctrl+A selects all.',
    ],
  },
  {
    id: 'files',
    icon: '💾',
    title: 'Boards, saving and files',
    what: 'Many boards, saved as you go, and files to share.',
    steps: [
      'The niro menu (top left) makes, renames, duplicates and deletes boards. Everything saves by itself.',
      'Export image saves a PNG or SVG of the board, the view, the selection, a frame or an area you pick.',
      'Ctrl+S saves the board as a JSON file; Ctrl+O opens one (pictures included).',
      'Export PDF (niro menu) makes one page per frame, in presentation order (or one page of the whole board).',
      'All boards (niro menu) shows every board as a picture card: find, open, rename, duplicate or delete them.',
      'Star the boards you use most (☆ on a card): they come first, and "Starred" shows only them. The folder button puts a board in a folder (or a new one); click a folder at the top to see just its boards. Stars and folders are only yours.',
      'Board look (niro menu) changes the board color and the grid (dots, grid lines or none) for everyone on it.',
    ],
    tryIt: { label: 'See all boards', action: 'dashboard' },
  },
  {
    id: 'history',
    icon: '🕘',
    title: 'Version history',
    what: 'Save the board as a named version (like a git commit) and go back to it any time.',
    steps: [
      'Your work always saves by itself; a version is a copy you choose to keep. Press Ctrl+Shift+S (or the clock button by the board name, or Save version… in the niro menu), type what changed, e.g. "Before workshop", and Save.',
      'Version history (Alt+H) is a timeline, newest first, grouped by day: NOW (the live board, with what changed since the last version) on top, then every version with who saved it (initials in their color), the time (point at it for the full date), how many items and what changed since. Saving when nothing changed since the last version saves nothing.',
      'Reading it: a solid blue dot = saved by hand; a hollow amber dot with AUTO = the copy niro saves before a restore; a purple ↺ line = a restore, with a link to the version that was brought back (which shows "↺ restored N×"); CURRENT (green) = the version that matches the board now; VIEWING = the one on show. All / Mine / a person, and Hide auto, filter the list.',
      'Point at a version to see a small picture of it and its buttons.',
      'Click a version (or the eye) to open it view only, with a bar under the top bar: look around, search, present, export, or copy items and paste them on the live board after "Back to board".',
      'An open version shows what differs from the board (as it was when you opened the version): red dashed = in this version but gone now, amber = changed since, a faded green dashed box = new since (on the board now, not in this version). The bar counts them; the arrows step from change to change, "Only changes" fades everything else, and "Show changes" turns the marks off.',
      'Restore makes the board that version, for everyone on it. niro always first saves the board as it is as "Before restoring …" (marked auto), and Ctrl+Z right after undoes the restore. Board color and grid come back too; timers and votes don\'t change.',
      'Make a copy opens a version as a new board of yours. Double-click a version (or the pencil) to change its message; the bin deletes it.',
      'Boards in your account keep versions on the server, the same for everyone on the board; boards only in this browser keep them here and take them along when they move into your account. Owners and editors save and restore; viewers and guests look and copy; a version can be renamed or deleted by whoever saved it or the board\'s owner. Up to 200 versions per board.',
    ],
    tryIt: { label: 'Open version history', action: 'history' },
  },
  {
    id: 'notifications',
    icon: '🔔',
    title: 'Notifications',
    what: 'Popups and the bell tell you what others did: boards shared with you, versions, @mentions, people coming and going.',
    steps: [
      'New notifications pop up at the bottom right for a few seconds (point at one to keep it; × closes it). The bell (top right) counts the new ones and lists the recent ones; opening it marks them read.',
      'Signed in, you are told when someone shares a board with you (Open, or Decline to take it out of your list), changes what you can do on a board, removes you, or deletes a board you were on; owners also hear when someone opens their board through its link for the first time.',
      'On the board you have open: someone else saving or restoring a version (Show history), an @mention of you in a comment (Go there), and people joining or leaving (a popup only).',
    ],
  },
  {
    id: 'together',
    icon: '👥',
    title: 'Working together',
    what: 'Edit a board with others live (with the niro server).',
    steps: [
      'Sign in, then Share (top right) to invite people as editors or viewers, or turn on link access.',
      'Everyone sees each other\'s cursors and selections, and "Name is typing…" badges; click an avatar to follow that person\'s view.',
      'The status by the avatars says Live, Connecting or Offline. Changes made offline are kept and shared when the connection is back; two people changing the same thing at once are merged.',
      'Owners can let guests (no account) join with just a name; viewers can look, follow, present, export and vote.',
      'The same board open in two tabs of one browser stays in step, even without the server.',
    ],
  },
  {
    id: 'account',
    icon: '🔑',
    title: 'Your account and settings',
    what: 'Sign in to keep boards on every device and share them.',
    steps: [
      'The account button (top right) signs you in or makes an account (email and password); without the server, boards stay in this browser.',
      'Account settings: your name and cursor color on shared boards, and your password (changing it signs out your other devices).',
      'Boards kept with your account show up on every device. When you sign in, boards made in this browser can move into your account, and a browser board you edit while signed in moves in by itself.',
      'Signing out removes account boards from this browser (they stay on the server); boards only in this browser stay.',
    ],
  },
];
