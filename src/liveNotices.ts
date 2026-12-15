import { usePresence, type ConnectionStatus } from './collab/connection';
import { useBoard } from './store';
import { pushNote } from './notifications';

/**
 * Live notifications from the board you have open that the page sees by itself:
 * people joining and leaving (a popup only, never in the bell's list). Versions
 * saved / restored by others come from versionActions.ts, @mentions from
 * components/Comments.tsx.
 *
 * Joining a board shows who is already there in the people bar, not as popups:
 * only arrivals after the first moments count. Several tabs of one person count
 * once (by name).
 */

/** After connecting, wait this long before announcing anyone (the people already there arrive first). */
const SETTLE_MS = 2500;

export function startLiveNotices(): () => void {
  let onlineSince = 0;
  let status: ConnectionStatus = usePresence.getState().status;
  let board = useBoard.getState().boardId;
  let names = new Set(usePresence.getState().peers.map((p) => p.user.name));

  const unsubscribe = usePresence.subscribe((p, prev) => {
    const boardNow = useBoard.getState().boardId;
    if (p.status !== status || boardNow !== board) {
      if (p.status === 'online' && (status !== 'online' || boardNow !== board)) onlineSince = Date.now();
      status = p.status;
      board = boardNow;
    }
    if (p.peers === prev.peers) return;
    const now = new Set(p.peers.map((x) => x.user.name));
    const settled = p.status === 'online' && Date.now() - onlineSince > SETTLE_MS;
    if (settled) {
      for (const peer of p.peers) {
        const name = peer.user.name;
        if (!names.has(name)) {
          names.add(name);
          pushNote({ kind: 'joined', text: `${name} joined the board.`, color: peer.user.color }, false);
        }
      }
      for (const name of names) {
        if (!now.has(name)) pushNote({ kind: 'left', text: `${name} left the board.` }, false);
      }
    }
    names = now;
  });
  return unsubscribe;
}
