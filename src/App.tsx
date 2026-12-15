import { Canvas } from './components/Canvas';
import { BoardMenu } from './components/BoardMenu';
import { Notice } from './components/Notice';
import { PenOptions } from './components/PenOptions';
import { FrameOptions } from './components/FrameOptions';
import { ShapeOptions } from './components/ShapeOptions';
import { EmojiPicker } from './components/EmojiPicker';
import { IconPanel } from './components/IconPanel';
import { BlueprintDialog } from './components/BlueprintDialog';
import { Comments } from './components/Comments';
import { FramesPanel } from './components/FramesPanel';
import { HistoryPanel, VersionBanner, VersionChanges } from './components/HistoryPanel';
import { PresentButton, Presenter } from './components/Presenter';
import { Cursors, FollowBanner, PeerSelections, PeopleBar } from './components/Presence';
import { AccountButton, AccountDialog } from './components/Account';
import { ShareDialog } from './components/ShareDialog';
import { FocusMode } from './components/FocusMode';
import { DevStats } from './components/DevStats';
import { ExportDialog } from './components/ExportDialog';
import { TemplatesDialog } from './components/TemplatesDialog';
import { ContextMenu } from './components/ContextMenu';
import { SearchBar } from './components/SearchBar';
import { FloatingReactions, VoteSetupDialog, WorkshopPanel, WorkshopStatus } from './components/Workshop';
import { Minimap } from './components/Minimap';
import { BoardsDashboard } from './components/BoardsDashboard';
import { BulkStickiesDialog } from './components/BulkStickies';
import { useBoard } from './store';
import { ShortcutsHelp } from './components/ShortcutsHelp';
import { Toolbar } from './components/Toolbar';
import { ZoomControls } from './components/ZoomControls';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { NotificationBell, NotificationPopups } from './components/Notifications';
import { startNotifications } from './notifications';
import { startLiveNotices } from './liveNotices';
import { useEffect } from 'react';

export default function App() {
  useKeyboardShortcuts();
  // Notifications: the server's (polled) and live ones from the open board.
  useEffect(() => {
    const stopServer = startNotifications();
    const stopLive = startLiveNotices();
    return () => {
      stopServer();
      stopLive();
    };
  }, []);
  // Presenting hides all editing chrome; only the slides and their controls show.
  const presenting = useBoard((s) => s.presenting !== null);
  return (
    <div className="app">
      <Canvas />
      <Comments />
      {!presenting && <VersionChanges />}
      <PeerSelections />
      <Cursors />
      <FollowBanner />
      {presenting ? (
        <Presenter />
      ) : (
        <>
          <FocusMode />
          <BoardMenu />
          <Toolbar />
          <PenOptions />
          <FrameOptions />
          <ShapeOptions />
          <EmojiPicker />
          <IconPanel />
          <WorkshopPanel />
          <FramesPanel />
          <HistoryPanel />
          <VersionBanner />
          <div className="top-right">
            <PeopleBar />
            <PresentButton />
            <NotificationBell />
            <AccountButton />
          </div>
          <div className="corner-controls">
            <Minimap />
            <ZoomControls />
            <ShortcutsHelp />
          </div>
          {import.meta.env.DEV && <DevStats />}
          <div className="hint">
            Scroll or right-drag to pan · Ctrl + scroll to zoom · Double-click to edit text · Press ? for all shortcuts
          </div>
        </>
      )}
      <ExportDialog />
      {!presenting && <TemplatesDialog />}
      {!presenting && <ContextMenu />}
      {!presenting && <SearchBar />}
      {!presenting && <BoardsDashboard />}
      {!presenting && <BulkStickiesDialog />}
      {!presenting && <BlueprintDialog />}
      <WorkshopStatus />
      {!presenting && <VoteSetupDialog />}
      <FloatingReactions />
      <AccountDialog />
      <ShareDialog />
      {!presenting && <NotificationPopups />}
      <Notice />
    </div>
  );
}
