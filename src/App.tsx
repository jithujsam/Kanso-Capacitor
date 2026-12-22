import { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Capacitor } from '@capacitor/core';
import { StatusBar, Style } from '@capacitor/status-bar';
import { useKansoStore } from './store/useKansoStore';
import { WelcomeScreen } from './screens/WelcomeScreen';
import { ListenScreen } from './screens/ListenScreen';
import { LibraryScreen } from './screens/LibraryScreen';
import { SearchScreen } from './screens/SearchScreen';
import { NowPlayingSheet } from './screens/NowPlayingSheet';
import { EqualizerScreen } from './screens/EqualizerScreen';
import { FoldersScreen } from './screens/FoldersScreen';
import { SettingsScreen } from './screens/SettingsScreen';
import { FloatingMiniPlayer } from './components/FloatingMiniPlayer';
import { BottomTabBar } from './components/BottomTabBar';
import { SongContextSheet } from './components/SongContextSheet';

export function App() {
  const { ready, audioGranted, activeTab, overlay, themeMode, amoled, playback, toast, init } = useKansoStore();

  useEffect(() => {
    void init();
  }, [init]);

  // Apply theme token attribute and dynamic album-art ambient tint
  useEffect(() => {
    const prefersDark = window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true;
    const isLight = themeMode === 'light' || (themeMode === 'system' && !prefersDark);
    const dataTheme = isLight ? 'light' : amoled ? 'amoled' : 'dark';
    document.documentElement.setAttribute('data-theme', dataTheme);

    const tint = playback.accentHex || '#FA3C5A';
    document.documentElement.style.setProperty('--kanso-art-tint', tint);

    if (Capacitor.isNativePlatform()) {
      void StatusBar.setStyle({ style: isLight ? Style.Light : Style.Dark }).catch(() => {});
      void StatusBar.setOverlaysWebView({ overlay: true }).catch(() => {});
    }
  }, [themeMode, amoled, playback.accentHex]);

  if (!ready) {
    return (
      <div className="h-full w-full flex items-center justify-center kanso-ambient-bg">
        <div className="text-[13px] tracking-[0.2em] uppercase" style={{ color: 'var(--kanso-text-tertiary)' }}>
          Kanso
        </div>
      </div>
    );
  }

  if (!audioGranted) {
    return <WelcomeScreen />;
  }

  return (
    <div className="h-full w-full flex flex-col kanso-ambient-bg relative overflow-hidden max-w-md mx-auto">
      {/* Scrollable active tab with fluid transition */}
      <main className="flex-1 min-h-0 overflow-y-auto no-scrollbar pb-28">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={activeTab}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.16, ease: 'easeOut' }}
          >
            {activeTab === 'listen' && <ListenScreen />}
            {activeTab === 'library' && <LibraryScreen />}
            {activeTab === 'search' && <SearchScreen />}
          </motion.div>
        </AnimatePresence>
      </main>

      {/* Bottom Floating Mini-Player + Tab Bar */}
      <div className="fixed bottom-0 left-0 right-0 z-30 max-w-md mx-auto pointer-events-none">
        <div className="pointer-events-auto">
          <FloatingMiniPlayer />
          <BottomTabBar />
        </div>
      </div>

      {/* Overlays */}
      <AnimatePresence>
        {overlay === 'eq' && <EqualizerScreen key="eq" />}
        {overlay === 'folders' && <FoldersScreen key="folders" />}
        {overlay === 'settings' && <SettingsScreen key="settings" />}
      </AnimatePresence>

      {/* Full-Screen Now Playing Sheet */}
      <NowPlayingSheet />

      {/* Song Context Sheet */}
      <SongContextSheet />

      {/* Transient Toast */}
      <AnimatePresence>
        {toast && (
          <motion.div
            initial={{ opacity: 0, y: -20, scale: 0.95 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -16, scale: 0.95 }}
            className="fixed left-1/2 -translate-x-1/2 z-[60] px-4 py-2 rounded-full text-[13px] font-medium border kanso-glass whitespace-nowrap"
            style={{
              top: 'max(16px, env(safe-area-inset-top))',
              borderColor: 'var(--kanso-hairline)',
              boxShadow: 'var(--kanso-shadow)',
              color: 'var(--kanso-text-primary)',
            }}
            role="status"
          >
            {toast}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
export default App;
