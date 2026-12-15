import { Fragment, useEffect, useMemo, useRef, useState } from 'react';
import { create } from 'zustand';
import { SHORTCUT_GROUPS, keyName, tooltip, type Combo } from '../shortcuts';
import { HELP_TOPICS, type HelpAction } from '../helpTopics';
import { isEditable, startMindMapHere } from '../hooks/useKeyboardShortcuts';
import { useBoard } from '../store';
import { pickImageFiles } from '../images';
import { askForLink } from '../links';
import { toggleEmojiPicker } from './EmojiPicker';
import { toggleTemplates } from './TemplatesDialog';
import { openSearch } from './SearchBar';
import { toggleWorkshop } from './Workshop';
import { openDashboard } from './BoardsDashboard';
import { exportPdf } from '../pdfExport';
import { openIconPanel } from '../iconActions';
import { openBlueprint } from '../blueprintActions';
import { openHistory } from '../versionActions';

type Tab = 'guide' | 'shortcuts';

/** The help panel: open or not, and which tab (so other parts of the app can open it). */
export const useHelp = create<{ open: boolean; tab: Tab }>(() => ({ open: false, tab: 'guide' }));
export const openHelp = (tab: Tab = 'guide') => useHelp.setState({ open: true, tab });
const setOpen = (open: boolean) => useHelp.setState({ open });

/** What each guide "Try it" button does (the panel closes first). */
function runAction(action: HelpAction) {
  const s = useBoard.getState();
  switch (action) {
    case 'sticky':
      return s.setTool('sticky');
    case 'shape':
      return s.setTool('rect');
    case 'connector':
      return s.setTool('connector');
    case 'pen':
      s.setTool('pen');
      return s.setPenMode('pen');
    case 'frame':
      return s.setTool('frame');
    case 'comment':
      return s.setTool('comment');
    case 'emoji':
      return toggleEmojiPicker();
    case 'image':
      return pickImageFiles();
    case 'link':
      return askForLink();
    case 'templates':
      return toggleTemplates();
    case 'mindmap':
      return startMindMapHere();
    case 'search':
      return openSearch();
    case 'present':
      return s.startPresenting();
    case 'export':
      return s.openExport();
    case 'workshop':
      return toggleWorkshop();
    case 'dashboard':
      return openDashboard();
    case 'pdf':
      return void exportPdf();
    case 'task':
      return s.setTool('task');
    case 'table':
      return s.setTool('table');
    case 'icons':
      return openIconPanel();
    case 'sequence':
      return s.setTool('lifeline');
    case 'blueprint':
      return openBlueprint();
    case 'history':
      return openHistory();
  }
}

/**
 * Round "?" button in the bottom-right corner (or the ? key) with the help
 * panel, like Miro's help: a Guide tab explaining every part of the board
 * (what it is for, how to use it, a "Try it" button) and a Shortcuts tab.
 */
export function ShortcutsHelp() {
  const open = useHelp((s) => s.open);
  const tab = useHelp((s) => s.tab);
  const readOnly = useBoard((s) => s.readOnly);
  const ref = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState('');
  const [expanded, setExpanded] = useState<string | null>(null);

  // "?" toggles the panel from anywhere except while typing.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '?' || e.ctrlKey || e.metaKey || e.altKey || isEditable(e.target)) return;
      e.preventDefault();
      setOpen(!useHelp.getState().open);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Close on outside click or Escape. Escape is swallowed so it does not also
  // clear the selection.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: PointerEvent) => {
      if (!ref.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopImmediatePropagation();
      setOpen(false);
    };
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('keydown', onKey, true);
    return () => {
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('keydown', onKey, true);
    };
  }, [open]);

  const topics = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return HELP_TOPICS;
    return HELP_TOPICS.filter((t) => [t.title, t.what, ...t.steps].some((x) => x.toLowerCase().includes(q)));
  }, [filter]);

  return (
    <div className="shortcuts" ref={ref} data-ui>
      {open && (
        <div className="shortcuts__panel help-panel" role="dialog" aria-label="Help">
          <div className="shortcuts__header">
            <div className="segmented" role="tablist">
              <button role="tab" className={tab === 'guide' ? 'is-active' : ''} aria-selected={tab === 'guide'} onClick={() => useHelp.setState({ tab: 'guide' })}>
                Guide
              </button>
              <button
                role="tab"
                className={tab === 'shortcuts' ? 'is-active' : ''}
                aria-selected={tab === 'shortcuts'}
                onClick={() => useHelp.setState({ tab: 'shortcuts' })}
              >
                Shortcuts
              </button>
            </div>
            <button className="shortcuts__close" aria-label="Close" onClick={() => setOpen(false)}>
              ×
            </button>
          </div>

          {tab === 'guide' ? (
            <div className="shortcuts__body help-guide">
              <input
                className="help-guide__filter"
                value={filter}
                placeholder="Find a topic (e.g. mind map, arrow, slides)"
                aria-label="Find a help topic"
                onChange={(e) => setFilter(e.target.value)}
              />
              {!topics.length && <p className="help-guide__empty">No topic matches “{filter}”.</p>}
              {topics.map((t) => {
                const isOpen = expanded === t.id || (!!filter.trim() && topics.length <= 3);
                return (
                  <section key={t.id} className={`help-topic${isOpen ? ' help-topic--open' : ''}`}>
                    <button className="help-topic__head" aria-expanded={isOpen} onClick={() => setExpanded(isOpen ? null : t.id)}>
                      <span className="help-topic__icon" aria-hidden="true">
                        {t.icon}
                      </span>
                      <span className="help-topic__title">
                        <strong>{t.title}</strong>
                        <span>{t.what}</span>
                      </span>
                      <span className="help-topic__chevron" aria-hidden="true">
                        ›
                      </span>
                    </button>
                    {isOpen && (
                      <div className="help-topic__body">
                        <ol>
                          {t.steps.map((step) => (
                            <li key={step}>{step}</li>
                          ))}
                        </ol>
                        {t.tryIt && !readOnly && (
                          <button
                            className="btn btn--primary help-topic__try"
                            onClick={() => {
                              setOpen(false);
                              runAction(t.tryIt!.action);
                            }}
                          >
                            Try it: {t.tryIt.label}
                          </button>
                        )}
                      </div>
                    )}
                  </section>
                );
              })}
            </div>
          ) : (
            <div className="shortcuts__body">
              {SHORTCUT_GROUPS.map((group) => (
                <section key={group.title} className="shortcuts__group">
                  <h3>{group.title}</h3>
                  {group.items.map((item) => (
                    <div key={item.label} className="shortcuts__row">
                      <span>{item.label}</span>
                      <span className="shortcuts__combos">
                        {item.combos.map((combo, i) => (
                          <Fragment key={i}>
                            {i > 0 && <span className="shortcuts__or">or</span>}
                            <Keys combo={combo} />
                          </Fragment>
                        ))}
                      </span>
                    </div>
                  ))}
                </section>
              ))}
            </div>
          )}
        </div>
      )}
      <button
        className={`shortcuts__button${open ? ' shortcuts__button--active' : ''}`}
        title={tooltip('Help and shortcuts', ['?'])}
        aria-label="Help and shortcuts"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        ?
      </button>
    </div>
  );
}

function Keys({ combo }: { combo: Combo }) {
  return (
    <span className="shortcuts__keys">
      {combo.map((k) => (
        <kbd key={k}>{keyName(k)}</kbd>
      ))}
    </span>
  );
}
