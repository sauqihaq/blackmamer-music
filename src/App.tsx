import React, { Suspense, lazy } from 'react';
import { AnimatePresence, LazyMotion, MotionConfig, domAnimation, m } from 'framer-motion';
import { AmbientBackground } from './components/AmbientBackground';
import { MobileBottomNav, MobileHeader } from './components/MobileNav';
import { PlayerDock } from './components/PlayerDock';
import { RightDrawer } from './components/RightDrawer';
import { Sidebar } from './components/Sidebar';
import { Titlebar } from './components/Titlebar';
import { UpdateBanner } from './components/UpdateBanner';
import { YouTubeStage } from './components/YouTubeStage';
import { PlayerProvider, usePlayer } from './context/PlayerContext';
import { HomeView } from './views/HomeView';

// Lazy-loaded views & modals keep the initial JS payload super small and fast
const ExploreView = lazy(() => import('./views/ExploreView').then((x) => ({ default: x.ExploreView })));
const SearchView = lazy(() => import('./views/SearchView').then((x) => ({ default: x.SearchView })));
const LibraryView = lazy(() => import('./views/LibraryView').then((x) => ({ default: x.LibraryView })));
const PlaylistView = lazy(() => import('./views/PlaylistView').then((x) => ({ default: x.PlaylistView })));
const SettingsView = lazy(() => import('./views/SettingsView').then((x) => ({ default: x.SettingsView })));
const SupportView = lazy(() => import('./views/SupportView').then((x) => ({ default: x.SupportView })));
const ImmersivePlayer = lazy(() =>
  import('./components/ImmersivePlayer').then((x) => ({ default: x.ImmersivePlayer }))
);
const CommandPalette = lazy(() =>
  import('./components/CommandPalette').then((x) => ({ default: x.CommandPalette }))
);
const EqualizerPopover = lazy(() =>
  import('./components/EqualizerPopover').then((x) => ({ default: x.EqualizerPopover }))
);
const SoundCloudModal = lazy(() =>
  import('./components/SoundCloudModal').then((x) => ({ default: x.SoundCloudModal }))
);
const CreatePlaylistModal = lazy(() =>
  import('./components/CreatePlaylistModal').then((x) => ({ default: x.CreatePlaylistModal }))
);
const ShareModal = lazy(() =>
  import('./components/ShareModal').then((x) => ({ default: x.ShareModal }))
);

const AppShell: React.FC = () => {
  const { view, immersive, commandOpen, eqOpen, scModalOpen, createPlOpen, shareTrack, settings, toast } =
    usePlayer();

  const renderView = () => {
    switch (view) {
      case 'home':
        return <HomeView />;
      case 'explore':
        return <ExploreView />;
      case 'search':
        return <SearchView />;
      case 'library':
        return <LibraryView initialTab="all" />;
      case 'liked':
        return <LibraryView initialTab="liked" />;
      case 'playlist':
        return <PlaylistView />;
      case 'support':
        return <SupportView />;
      case 'settings':
        return <SettingsView />;
      default:
        return <HomeView />;
    }
  };

  return (
    <div
      className={`relative flex h-full w-full flex-col overflow-hidden ${
        settings.liteGlass ? 'lite-glass' : ''
      }`}
    >
      <AmbientBackground />

      {/* Main Desktop + Mobile Shell */}
      <div
        className={`relative z-10 flex min-h-0 flex-1 flex-col transition-opacity duration-200 ${
          immersive ? 'pointer-events-none opacity-0' : 'opacity-100'
        }`}
      >
        <Titlebar />
        <MobileHeader />

        <div className="flex min-h-0 min-w-0 flex-1 gap-4 px-3 pb-3 md:px-4">
          <Sidebar />

          <main className="glass-scroll min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-0.5 pt-0.5 pb-36 md:px-1 md:pb-2">
            <Suspense fallback={<div className="h-32" />}>
              <m.div
                key={view}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.2, ease: 'easeOut' }}
                className="w-full min-w-0"
              >
                {renderView()}
              </m.div>
            </Suspense>
          </main>

          <RightDrawer />
        </div>

        <PlayerDock />
        <MobileBottomNav />
      </div>

      {/* Lazy Overlays */}
      <Suspense fallback={null}>
        <AnimatePresence>{immersive && <ImmersivePlayer />}</AnimatePresence>
        <AnimatePresence>{commandOpen && <CommandPalette />}</AnimatePresence>
        <AnimatePresence>{eqOpen && <EqualizerPopover />}</AnimatePresence>
        <AnimatePresence>{scModalOpen && <SoundCloudModal />}</AnimatePresence>
        <AnimatePresence>{createPlOpen && <CreatePlaylistModal />}</AnimatePresence>
        <AnimatePresence>{shareTrack && <ShareModal />}</AnimatePresence>
      </Suspense>

      <YouTubeStage />

      <UpdateBanner />

      {/* Lightweight Toast */}
      <AnimatePresence>
        {toast && (
          <m.div
            key={toast.id}
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            className={`glass-panel-strong pointer-events-none fixed bottom-28 left-1/2 z-[90] max-w-[calc(100vw-2rem)] -translate-x-1/2 truncate rounded-full px-4 py-2 text-xs font-semibold md:bottom-24 ${
              toast.tone === 'error' ? 'border-red-400/50 text-red-200' : 'text-white'
            }`}
          >
            {toast.text}
          </m.div>
        )}
      </AnimatePresence>
    </div>
  );
};

export const App: React.FC = () => (
  <LazyMotion features={domAnimation}>
    <MotionConfig reducedMotion="user">
      <PlayerProvider>
        <AppShell />
      </PlayerProvider>
    </MotionConfig>
  </LazyMotion>
);

export default App;
