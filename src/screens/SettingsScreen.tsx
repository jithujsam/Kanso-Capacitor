import { ChevronLeft, ChevronRight, Download, FolderCog, RefreshCw, SlidersHorizontal } from 'lucide-react';
import { motion } from 'framer-motion';
import { useKansoStore, type ThemeMode } from '../store/useKansoStore';
import type { AudioOutputMode } from '../plugins/kanso-audio';

const OUTPUT_MODES: Array<{ value: AudioOutputMode; label: string }> = [
  { value: 'SYSTEM_DEFAULT', label: 'System Default' },
  { value: 'DIRECT', label: 'Direct PCM' },
  { value: 'PCM_FLOAT', label: 'PCM Float (32-bit)' },
  { value: 'BIT_PERFECT_USB', label: 'Bit-Perfect USB DAC' },
];

const SLEEP_OPTIONS = [0, 15, 30, 45, 60];

export function SettingsScreen() {
  const {
    themeMode,
    amoled,
    showLyrics,
    autoCheckUpdates,
    appVersion,
    updateInfo,
    checkingUpdate,
    downloadingUpdate,
    updateProgress,
    updateError,
    audioOutputMode,
    replayGainEnabled,
    sleepTimerMinutes,
    selectedFoldersOnly,
    setOverlay,
    setThemeMode,
    setAmoled,
    setShowLyrics,
    setAutoCheckUpdates,
    checkForUpdates,
    downloadAndInstallUpdate,
    setAudioOutputMode,
    setReplayGainEnabled,
    setSleepTimer,
    rescanLibrary,
  } = useKansoStore();

  return (
    <motion.div
      initial={{ x: '100%' }}
      animate={{ x: 0 }}
      exit={{ x: '100%' }}
      transition={{ type: 'spring', damping: 32, stiffness: 320 }}
      className="fixed inset-0 z-40 overflow-y-auto kanso-ambient-bg"
      style={{
        paddingTop: 'max(14px, env(safe-area-inset-top))',
        paddingBottom: 'max(36px, env(safe-area-inset-bottom))',
      }}
    >
      <header className="flex items-center gap-1 px-3 pt-2 pb-3 sticky top-0 kanso-glass z-10 border-b" style={{ borderColor: 'var(--kanso-hairline)' }}>
        <button
          type="button"
          onClick={() => setOverlay('none')}
          className="p-2 rounded-full cursor-pointer"
          style={{ color: 'var(--kanso-accent)' }}
          aria-label="Back"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        <h1 className="text-[20px] font-bold tracking-tight">Settings</h1>
      </header>

      <div className="px-5 pt-5 space-y-6">
        {/* Audio & Quality */}
        <section>
          <h2 className="text-[12.5px] font-semibold uppercase tracking-wider mb-2.5 px-1" style={{ color: 'var(--kanso-text-tertiary)' }}>
            Audio & Quality
          </h2>
          <div className="rounded-2xl border overflow-hidden" style={{ backgroundColor: 'var(--kanso-card)', borderColor: 'var(--kanso-hairline)' }}>
            <button
              type="button"
              onClick={() => setOverlay('eq')}
              className="w-full flex items-center gap-3 px-4 py-3.5 cursor-pointer"
            >
              <SlidersHorizontal className="w-4.5 h-4.5" style={{ color: 'var(--kanso-accent)' }} />
              <span className="flex-1 text-left text-[15px] font-medium">Equalizer & Listening Profiles</span>
              <ChevronRight className="w-4 h-4" style={{ color: 'var(--kanso-text-tertiary)' }} />
            </button>

            <div className="px-4 py-3.5 border-t space-y-2" style={{ borderColor: 'var(--kanso-hairline)' }}>
              <div className="text-[15px] font-medium">Output Mode</div>
              <div className="grid grid-cols-2 gap-2">
                {OUTPUT_MODES.map((m) => {
                  const active = audioOutputMode === m.value;
                  return (
                    <button
                      key={m.value}
                      type="button"
                      onClick={() => void setAudioOutputMode(m.value)}
                      className="px-2.5 py-2 rounded-xl text-[12px] font-medium border cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--kanso-accent-soft)' : 'transparent',
                        borderColor: active ? 'var(--kanso-accent)' : 'var(--kanso-hairline)',
                        color: active ? 'var(--kanso-accent)' : 'var(--kanso-text-secondary)',
                      }}
                    >
                      {m.label}
                    </button>
                  );
                })}
              </div>
            </div>

            <label
              className="flex items-center justify-between px-4 py-3.5 border-t cursor-pointer"
              style={{ borderColor: 'var(--kanso-hairline)' }}
            >
              <div>
                <div className="text-[15px] font-medium">ReplayGain</div>
                <div className="text-[12px]" style={{ color: 'var(--kanso-text-tertiary)' }}>
                  Normalize loudness across albums
                </div>
              </div>
              <input
                type="checkbox"
                checked={replayGainEnabled}
                onChange={(e) => void setReplayGainEnabled(e.target.checked)}
                className="accent-[var(--kanso-accent)]"
              />
            </label>

            <div className="px-4 py-3.5 border-t space-y-2" style={{ borderColor: 'var(--kanso-hairline)' }}>
              <div className="text-[15px] font-medium">Sleep Timer</div>
              <div className="flex gap-2">
                {SLEEP_OPTIONS.map((min) => (
                  <button
                    key={min}
                    type="button"
                    onClick={() => void setSleepTimer(min)}
                    className="flex-1 py-1.5 rounded-full text-[12px] font-medium border cursor-pointer"
                    style={{
                      backgroundColor: sleepTimerMinutes === min ? 'var(--kanso-accent)' : 'transparent',
                      borderColor: sleepTimerMinutes === min ? 'var(--kanso-accent)' : 'var(--kanso-hairline)',
                      color: sleepTimerMinutes === min ? '#fff' : 'var(--kanso-text-secondary)',
                    }}
                  >
                    {min === 0 ? 'Off' : `${min}m`}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Library */}
        <section>
          <h2 className="text-[12.5px] font-semibold uppercase tracking-wider mb-2.5 px-1" style={{ color: 'var(--kanso-text-tertiary)' }}>
            Library
          </h2>
          <div className="rounded-2xl border overflow-hidden" style={{ backgroundColor: 'var(--kanso-card)', borderColor: 'var(--kanso-hairline)' }}>
            <button
              type="button"
              onClick={() => setOverlay('folders')}
              className="w-full flex items-center gap-3 px-4 py-3.5 cursor-pointer"
            >
              <FolderCog className="w-4.5 h-4.5" style={{ color: 'var(--kanso-accent)' }} />
              <div className="flex-1 text-left">
                <div className="text-[15px] font-medium">Music Folders</div>
                <div className="text-[12px]" style={{ color: 'var(--kanso-text-tertiary)' }}>
                  {selectedFoldersOnly ? 'Selected Folders Only' : 'All Folders'}
                </div>
              </div>
              <ChevronRight className="w-4 h-4" style={{ color: 'var(--kanso-text-tertiary)' }} />
            </button>
            <button
              type="button"
              onClick={() => void rescanLibrary()}
              className="w-full flex items-center gap-3 px-4 py-3.5 border-t cursor-pointer"
              style={{ borderColor: 'var(--kanso-hairline)' }}
            >
              <RefreshCw className="w-4.5 h-4.5" style={{ color: 'var(--kanso-text-secondary)' }} />
              <span className="flex-1 text-left text-[15px] font-medium">Rescan Library</span>
            </button>
          </div>
        </section>

        {/* Appearance */}
        <section>
          <h2 className="text-[12.5px] font-semibold uppercase tracking-wider mb-2.5 px-1" style={{ color: 'var(--kanso-text-tertiary)' }}>
            Appearance
          </h2>
          <div className="rounded-2xl border overflow-hidden" style={{ backgroundColor: 'var(--kanso-card)', borderColor: 'var(--kanso-hairline)' }}>
            <div className="px-4 py-3.5 space-y-2">
              <div className="text-[15px] font-medium">Theme</div>
              <div className="grid grid-cols-3 gap-2">
                {(['system', 'dark', 'light'] as ThemeMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setThemeMode(mode)}
                    className="py-2 rounded-xl text-[12.5px] font-medium capitalize border cursor-pointer"
                    style={{
                      backgroundColor: themeMode === mode ? 'var(--kanso-accent-soft)' : 'transparent',
                      borderColor: themeMode === mode ? 'var(--kanso-accent)' : 'var(--kanso-hairline)',
                      color: themeMode === mode ? 'var(--kanso-accent)' : 'var(--kanso-text-secondary)',
                    }}
                  >
                    {mode}
                  </button>
                ))}
              </div>
            </div>

            <label
              className="flex items-center justify-between px-4 py-3.5 border-t cursor-pointer"
              style={{ borderColor: 'var(--kanso-hairline)' }}
            >
              <div>
                <div className="text-[15px] font-medium">AMOLED Black</div>
                <div className="text-[12px]" style={{ color: 'var(--kanso-text-tertiary)' }}>
                  Pure #000000 background in dark mode
                </div>
              </div>
              <input
                type="checkbox"
                checked={amoled}
                onChange={(e) => setAmoled(e.target.checked)}
                className="accent-[var(--kanso-accent)]"
              />
            </label>

            <label
              className="flex items-center justify-between px-4 py-3.5 border-t cursor-pointer"
              style={{ borderColor: 'var(--kanso-hairline)' }}
            >
              <div>
                <div className="text-[15px] font-medium">Show Lyrics</div>
                <div className="text-[12px]" style={{ color: 'var(--kanso-text-tertiary)' }}>
                  Hide to remove lyrics controls completely
                </div>
              </div>
              <input
                type="checkbox"
                checked={showLyrics}
                onChange={(e) => setShowLyrics(e.target.checked)}
                className="accent-[var(--kanso-accent)]"
              />
            </label>
          </div>
        </section>

        {/* Updates */}
        <section>
          <h2 className="text-[12.5px] font-semibold uppercase tracking-wider mb-2.5 px-1" style={{ color: 'var(--kanso-text-tertiary)' }}>
            Updates
          </h2>
          <div className="rounded-2xl border overflow-hidden" style={{ backgroundColor: 'var(--kanso-card)', borderColor: 'var(--kanso-hairline)' }}>
            <label className="flex items-center justify-between px-4 py-3.5 cursor-pointer">
              <div>
                <div className="text-[15px] font-medium">Auto-check on launch</div>
                <div className="text-[12px]" style={{ color: 'var(--kanso-text-tertiary)' }}>
                  Checks GitHub Releases only — never affects playback
                </div>
              </div>
              <input
                type="checkbox"
                checked={autoCheckUpdates}
                onChange={(e) => setAutoCheckUpdates(e.target.checked)}
                className="accent-[var(--kanso-accent)]"
              />
            </label>

            <button
              type="button"
              disabled={checkingUpdate || downloadingUpdate}
              onClick={() => void checkForUpdates(true)}
              className="w-full flex items-center gap-3 px-4 py-3.5 border-t cursor-pointer disabled:opacity-50"
              style={{ borderColor: 'var(--kanso-hairline)' }}
            >
              <RefreshCw className={`w-4.5 h-4.5 ${checkingUpdate ? 'animate-spin' : ''}`} style={{ color: 'var(--kanso-text-secondary)' }} />
              <span className="flex-1 text-left text-[15px] font-medium">
                {checkingUpdate ? 'Checking for updates…' : 'Check for Updates'}
              </span>
              <span className="text-[12px] tabular-nums" style={{ color: 'var(--kanso-text-tertiary)' }}>
                v{appVersion.replace(/^v/i, '')}
              </span>
            </button>

            {updateError && (
              <div className="px-4 py-2.5 border-t text-[12px]" style={{ borderColor: 'var(--kanso-hairline)', color: 'var(--kanso-accent)' }}>
                {updateError}
              </div>
            )}

            {updateInfo?.available && (
              <div className="px-4 py-3.5 border-t space-y-3" style={{ borderColor: 'var(--kanso-hairline)' }}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="text-[14px] font-semibold">
                    Update ready · {updateInfo.latestVersion}
                  </span>
                  {updateInfo.assetSizeBytes > 0 && (
                    <span className="text-[11.5px] tabular-nums" style={{ color: 'var(--kanso-text-tertiary)' }}>
                      {(updateInfo.assetSizeBytes / (1024 * 1024)).toFixed(1)} MB
                    </span>
                  )}
                </div>

                {updateInfo.releaseNotes && (
                  <p className="text-[12px] whitespace-pre-line line-clamp-4 leading-relaxed" style={{ color: 'var(--kanso-text-secondary)' }}>
                    {updateInfo.releaseNotes}
                  </p>
                )}

                {downloadingUpdate && (
                  <div className="space-y-1">
                    <div className="w-full h-[2px]" style={{ backgroundColor: 'var(--kanso-hairline)' }}>
                      <div
                        className="h-full transition-[width] duration-150"
                        style={{ width: `${updateProgress}%`, backgroundColor: 'var(--kanso-text-primary)' }}
                      />
                    </div>
                    <div className="text-[11px] tabular-nums text-right" style={{ color: 'var(--kanso-text-tertiary)' }}>
                      Downloading {updateProgress}%
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  disabled={downloadingUpdate || !updateInfo.downloadUrl}
                  onClick={() => void downloadAndInstallUpdate()}
                  className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl text-[13.5px] font-semibold cursor-pointer disabled:opacity-50"
                  style={{
                    backgroundColor: 'var(--kanso-text-primary)',
                    color: 'var(--kanso-bg)',
                  }}
                >
                  <Download className="w-4 h-4" />
                  <span>{downloadingUpdate ? 'Downloading…' : 'Download & Install'}</span>
                </button>
              </div>
            )}
          </div>
        </section>

        {/* About */}
        <section className="text-center pt-2 pb-4" style={{ color: 'var(--kanso-text-tertiary)' }}>
          <div className="text-[13px] font-semibold" style={{ color: 'var(--kanso-text-secondary)' }}>
            Kanso
          </div>
          <div className="text-[11.5px] mt-0.5 tabular-nums">
            v{appVersion.replace(/^v/i, '')} · Offline-First · GPL-3.0-or-later
          </div>
        </section>
      </div>
    </motion.div>
  );
}
