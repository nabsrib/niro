import { useBoard } from '../store';
import { arrangeUnits, type AlignHow } from '../arrange';
import { Icons } from './Icons';

const ALIGN: { how: AlignHow; label: string; Icon: () => React.JSX.Element }[] = [
  { how: 'left', label: 'Align left', Icon: Icons.arrLeft },
  { how: 'center', label: 'Align centres (across)', Icon: Icons.arrCenter },
  { how: 'right', label: 'Align right', Icon: Icons.arrRight },
  { how: 'top', label: 'Align top', Icon: Icons.arrTop },
  { how: 'middle', label: 'Align middles (up and down)', Icon: Icons.arrMiddle },
  { how: 'bottom', label: 'Align bottom', Icon: Icons.arrBottom },
];

/**
 * Align and distribute buttons for a selection of two or more items (a group
 * counts as one block). Used in the selection toolbar's Align menu and in the
 * right-click menu. `done` runs after a button (e.g. to close a menu).
 */
export function ArrangeButtons({ ids, done }: { ids: string[]; done?: () => void }) {
  const items = useBoard((s) => s.items);
  const units = arrangeUnits(ids.filter((id) => items[id] && !items[id].locked), items).length;
  const s = useBoard.getState();
  const run = (how: AlignHow | 'spreadX' | 'spreadY') => {
    s.arrangeItems(ids, how);
    done?.();
  };
  return (
    <div className="arrange-buttons">
      {ALIGN.map(({ how, label, Icon }) => (
        <button key={how} className="icon-btn" title={label} aria-label={label} disabled={units < 2} onClick={() => run(how)}>
          <Icon />
        </button>
      ))}
      <button
        className="icon-btn"
        title="Spread out evenly, left to right (3 or more)"
        aria-label="Distribute horizontally"
        disabled={units < 3}
        onClick={() => run('spreadX')}
      >
        <Icons.spreadX />
      </button>
      <button
        className="icon-btn"
        title="Spread out evenly, top to bottom (3 or more)"
        aria-label="Distribute vertically"
        disabled={units < 3}
        onClick={() => run('spreadY')}
      >
        <Icons.spreadY />
      </button>
    </div>
  );
}
