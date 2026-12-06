import { create } from 'zustand';
import { useBoard } from './store';

/**
 * Left toolbar state shared with the tool flyouts (shapes, pen, frame sizes):
 * whether the More tools panel is open, and whether the active tool's flyout
 * was closed by clicking that tool's button again (it comes back with the next
 * tool change). Flyouts stay hidden while More tools is open, so nothing overlaps.
 */
export const useToolUi = create<{ moreOpen: boolean; optionsHidden: boolean }>(() => ({ moreOpen: false, optionsHidden: false }));

export const setMoreOpen = (moreOpen: boolean) => useToolUi.setState({ moreOpen });
export const toggleToolOptions = () => useToolUi.setState((s) => ({ optionsHidden: !s.optionsHidden }));

/** Whether the active tool's flyout should be hidden right now. */
export const useOptionsHidden = () => useToolUi((s) => s.optionsHidden || s.moreOpen);

// A new tool shows its flyout again.
useBoard.subscribe((s, prev) => {
  if (s.tool !== prev.tool && useToolUi.getState().optionsHidden) useToolUi.setState({ optionsHidden: false });
});
