import {
  ChevronDown,
  Headphones,
  Heart,
  ListMusic,
  MessageSquareText,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Trash2,
  Usb,
  Volume2,
} from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useKansoStore } from '../store/useKansoStore';
import { formatDuration, formatRemaining, isHiRes } from '../utils/format';
import { findActiveLyricIndex } from '../utils/lrc';
import { Artwork } from '../components/Artwork';

export function NowPlayingSheet() {
  const {
    playback,
    nowPlayingOpen,
    setNowPlayingOpen,
    nowPlayingPane,
    setNowPlayingPane,
    showLyrics,
    lyrics,
    audioOutputs,
    selectAudioOutput,
    profiles,
    activeProfileId,
    applyListeningProfile,
    playPause,
    next,
    previous,
    seekTo,
    toggleShuffle,
    cycleRepeatMode,
    toggleFavorite,
    removeFromQueue,
    playQueue,
  } = useKansoStore();

  const { currentSong, isPlaying, positionMs, durationMs, isShuffleEnabled, repeatMode, queue, qualityLabel } = playback;
  const activeLyricIdx = lyrics.synced ? findActiveLyricIndex(lyrics.synced, positionMs) : -1;

  return (
    <AnimatePresence>
      {nowPlayingOpen && currentSong && (
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 32, stiffness: 310 }}
          className="fixed inset-0 z-50 flex flex-col kanso-sheet-ambient overflow-hidden"
          style={{
            paddingTop: 'max(14px, env(safe-area-inset-top))',
            paddingBottom: 'max(18px, env(safe-area-inset-bottom))',
          }}
        >
          {/* Grabber & Dismiss */}
          <div className="flex flex-col items-center pt-1 pb-2 shrink-0">
            <button
              type="button"
              onClick={() => setNowPlayingOpen(false)}
              className="w-12 h-1.5 rounded-full mb-2 cursor-pointer"
              style={{ backgroundColor: 'var(--kanso-hairline)' }}
              aria-label="Collapse Now Playing"
            />
            <div className="w-full flex items-center justify-between px-5">
              <button
                type="button"
                onClick={() => setNowPlayingOpen(false)}
                className="p-1.5 rounded-full cursor-pointer"
                style={{ color: 'var(--kanso-text-secondary)' }}
                aria-label="Close"
              >
                <ChevronDown className="w-6 h-6" />
              </button>
              <span className="text-[11px] font-semibold uppercase tracking-[0.14em]" style={{ color: 'var(--kanso-text-tertiary)' }}>
                {nowPlayingPane === 'none' ? 'Now Playing' : nowPlayingPane}
              </span>
              <div className="w-9" />
            </div>
          </div>

          {/* Center area: Artwork or Inline Pane */}
          <div className="flex-1 min-h-0 flex flex-col justify-center px-7 overflow-hidden">
            {nowPlayingPane === 'none' && (
              <div className="flex flex-col items-center justify-center">
                <motion.div
                  animate={{ scale: isPlaying ? 1 : 0.9 }}
                  transition={{ type: 'spring', damping: 26, stiffness: 260 }}
                  className="w-full max-w-[348px] aspect-square"
                  style={{ boxShadow: '0 22px 56px rgba(0,0,0,0.42)' }}
                >
                  <Artwork src={currentSong.artworkUrl} alt={currentSong.album} className="w-full h-full" rounded="rounded-2xl" />
                </motion.div>
              </div>
            )}

            {nowPlayingPane === 'lyrics' && showLyrics && (
              <div className="h-full overflow-y-auto no-scrollbar py-6 space-y-5">
                {lyrics.synced && lyrics.synced.length > 0 ? (
                  lyrics.synced.map((item, idx) => {
                    const isCurrent = idx === activeLyricIdx;
                    return (
                      <button
                        key={`${item.timeMs}-${idx}`}
                        type="button"
                        onClick={() => void seekTo(item.timeMs)}
                        className="block w-full text-left transition-all duration-300 cursor-pointer"
                        style={{
                          fontSize: isCurrent ? '24px' : '20px',
                          fontWeight: isCurrent ? 700 : 500,
                          color: isCurrent ? 'var(--kanso-text-primary)' : 'var(--kanso-text-tertiary)',
                          transform: isCurrent ? 'scale(1.01)' : 'scale(1)',
                          transformOrigin: 'left center',
                        }}
                      >
                        {item.line}
                      </button>
                    );
                  })
                ) : lyrics.plain && lyrics.plain.length > 0 ? (
                  lyrics.plain.map((line, idx) => (
                    <p key={idx} className="text-[20px] font-medium leading-snug" style={{ color: 'var(--kanso-text-primary)' }}>
                      {line}
                    </p>
                  ))
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-center" style={{ color: 'var(--kanso-text-tertiary)' }}>
                    <MessageSquareText className="w-8 h-8 mb-3 opacity-50" />
                    <p className="text-[15px]">No local lyrics embedded or found (.lrc)</p>
                    <p className="text-[12px] mt-1">Kanso never fetches lyrics over the network.</p>
                  </div>
                )}
              </div>
            )}

            {nowPlayingPane === 'audio' && (
              <div className="h-full overflow-y-auto no-scrollbar py-4 space-y-5">
                <div>
                  <h3 className="text-[12px] font-semibold uppercase tracking-wider mb-2.5" style={{ color: 'var(--kanso-text-tertiary)' }}>
                    Output Device
                  </h3>
                  <div className="space-y-2">
                    {audioOutputs.map((dev) => {
                      const Icon = dev.kind === 'USB' ? Usb : dev.kind === 'PHONE_SPEAKER' ? Volume2 : Headphones;
                      return (
                        <button
                          key={dev.id}
                          type="button"
                          onClick={() => void selectAudioOutput(dev.id)}
                          className="w-full flex items-center gap-3 px-4 py-3 rounded-2xl border transition-colors cursor-pointer"
                          style={{
                            backgroundColor: dev.isActive ? 'var(--kanso-accent-soft)' : 'var(--kanso-card)',
                            borderColor: dev.isActive ? 'var(--kanso-accent)' : 'var(--kanso-hairline)',
                          }}
                        >
                          <Icon className="w-4.5 h-4.5" style={{ color: dev.isActive ? 'var(--kanso-accent)' : 'var(--kanso-text-secondary)' }} />
                          <div className="flex-1 text-left">
                            <div className="text-[14.5px] font-medium">{dev.name}</div>
                            <div className="text-[11.5px]" style={{ color: 'var(--kanso-text-tertiary)' }}>
                              {dev.kind.replace('_', ' ')}
                            </div>
                          </div>
                          {dev.isActive && (
                            <span className="text-[11px] font-semibold" style={{ color: 'var(--kanso-accent)' }}>
                              Active
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <h3 className="text-[12px] font-semibold uppercase tracking-wider mb-2.5" style={{ color: 'var(--kanso-text-tertiary)' }}>
                    Listening Profile
                  </h3>
                  <div className="flex flex-wrap gap-2">
                    {profiles.map((p) => {
                      const active = p.id === activeProfileId;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => void applyListeningProfile(p.id)}
                          className="px-3.5 py-2 rounded-full text-[13px] font-medium border cursor-pointer"
                          style={{
                            backgroundColor: active ? 'var(--kanso-accent)' : 'var(--kanso-card)',
                            borderColor: active ? 'var(--kanso-accent)' : 'var(--kanso-hairline)',
                            color: active ? '#FFFFFF' : 'var(--kanso-text-primary)',
                          }}
                        >
                          {p.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}

            {nowPlayingPane === 'queue' && (
              <div className="h-full overflow-y-auto no-scrollbar py-3 space-y-1.5">
                <h3 className="text-[12px] font-semibold uppercase tracking-wider mb-2" style={{ color: 'var(--kanso-text-tertiary)' }}>
                  Playing Queue · {queue.length}
                </h3>
                {queue.map((song) => {
                  const active = song.id === currentSong.id;
                  return (
                    <div
                      key={song.id}
                      onClick={() =>
                        void playQueue(
                          queue.map((q) => q.id),
                          song.id,
                        )
                      }
                      className="flex items-center gap-3 p-2 rounded-xl cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--kanso-accent-soft)' : 'transparent',
                      }}
                    >
                      <Artwork src={song.artworkUrl} alt={song.album} className="w-10 h-10" rounded="rounded-lg" />
                      <div className="min-w-0 flex-1">
                        <div className="text-[14px] font-medium truncate" style={{ color: active ? 'var(--kanso-accent)' : 'var(--kanso-text-primary)' }}>
                          {song.title}
                        </div>
                        <div className="text-[12px] truncate" style={{ color: 'var(--kanso-text-secondary)' }}>
                          {song.artist}
                        </div>
                      </div>
                      {!active && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void removeFromQueue(song.id);
                          }}
                          className="p-1.5 rounded-full"
                          style={{ color: 'var(--kanso-text-tertiary)' }}
                          aria-label={`Remove ${song.title}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Bottom Controls */}
          <div className="px-7 pt-4 shrink-0 space-y-5">
            {/* Title, Artist, Favorite */}
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[22px] font-bold tracking-tight truncate leading-tight">{currentSong.title}</h2>
                <p className="text-[16px] truncate mt-0.5" style={{ color: 'var(--kanso-text-secondary)' }}>
                  {currentSong.artist}
                </p>
              </div>
              <button
                type="button"
                onClick={() => void toggleFavorite(currentSong.id)}
                className="w-10 h-10 rounded-full flex items-center justify-center shrink-0 cursor-pointer"
                style={{ backgroundColor: 'var(--kanso-card)' }}
                aria-label="Favorite"
              >
                <Heart
                  className={`w-5 h-5 ${currentSong.isFavorite ? 'fill-current' : ''}`}
                  style={{ color: currentSong.isFavorite ? 'var(--kanso-accent)' : 'var(--kanso-text-secondary)' }}
                />
              </button>
            </div>

            {/* Edge-to-edge Hairline Seek Bar + Inline Quality Text */}
            <div className="space-y-2.5">
              <div className="-mx-7 relative">
                <div
                  className="w-full h-[2px] relative"
                  style={{ backgroundColor: 'var(--kanso-hairline)' }}
                >
                  <div
                    className="h-full"
                    style={{
                      width: `${durationMs > 0 ? Math.min(100, (positionMs / durationMs) * 100) : 0}%`,
                      backgroundColor: 'var(--kanso-text-primary)',
                    }}
                  />
                </div>
                <input
                  type="range"
                  className="kanso-slider opacity-0 absolute inset-0 -top-2 h-5"
                  min={0}
                  max={Math.max(1, durationMs)}
                  value={Math.min(positionMs, durationMs)}
                  onChange={(e) => void seekTo(Number(e.target.value))}
                  aria-label="Seek position"
                />
              </div>
              <div className="flex items-center justify-between text-[11px] tabular-nums" style={{ color: 'var(--kanso-text-tertiary)' }}>
                <span>{formatDuration(positionMs)}</span>
                {qualityLabel && (
                  <span
                    className="tracking-[0.06em] uppercase"
                    style={{ color: isHiRes(currentSong) ? 'var(--kanso-text-secondary)' : 'var(--kanso-text-tertiary)' }}
                  >
                    {qualityLabel}
                  </span>
                )}
                <span>{formatRemaining(positionMs, durationMs)}</span>
              </div>
            </div>

            {/* Bare Balanced Transport */}
            <div className="flex items-center justify-between py-1">
              <button
                type="button"
                onClick={() => void toggleShuffle()}
                className="p-2 cursor-pointer"
                style={{ color: isShuffleEnabled ? 'var(--kanso-accent)' : 'var(--kanso-text-tertiary)' }}
                aria-label="Shuffle"
              >
                <Shuffle className="w-[18px] h-[18px]" />
              </button>
              <button
                type="button"
                onClick={() => void previous()}
                className="p-2 active:scale-90 transition-transform cursor-pointer"
                style={{ color: 'var(--kanso-text-primary)' }}
                aria-label="Previous"
              >
                <SkipBack className="w-7 h-7 fill-current" />
              </button>
              <button
                type="button"
                onClick={() => void playPause()}
                className="w-16 h-16 rounded-full flex items-center justify-center active:scale-92 transition-transform cursor-pointer"
                style={{ color: 'var(--kanso-text-primary)' }}
                aria-label={isPlaying ? 'Pause' : 'Play'}
              >
                {isPlaying ? <Pause className="w-10 h-10 fill-current" /> : <Play className="w-10 h-10 fill-current ml-1" />}
              </button>
              <button
                type="button"
                onClick={() => void next()}
                className="p-2 active:scale-90 transition-transform cursor-pointer"
                style={{ color: 'var(--kanso-text-primary)' }}
                aria-label="Next"
              >
                <SkipForward className="w-7 h-7 fill-current" />
              </button>
              <button
                type="button"
                onClick={() => void cycleRepeatMode()}
                className="p-2 cursor-pointer"
                style={{ color: repeatMode > 0 ? 'var(--kanso-accent)' : 'var(--kanso-text-tertiary)' }}
                aria-label="Repeat"
              >
                {repeatMode === 1 ? <Repeat1 className="w-[18px] h-[18px]" /> : <Repeat className="w-[18px] h-[18px]" />}
              </button>
            </div>

            {/* Bottom Pane Switcher */}
            <div
              className="flex items-center justify-around pt-3 border-t"
              style={{ borderColor: 'var(--kanso-hairline)' }}
            >
              {showLyrics && (
                <button
                  type="button"
                  onClick={() => setNowPlayingPane('lyrics')}
                  className="flex flex-col items-center gap-1 px-4 py-1 rounded-xl cursor-pointer"
                  style={{
                    color: nowPlayingPane === 'lyrics' ? 'var(--kanso-text-primary)' : 'var(--kanso-text-tertiary)',
                  }}
                >
                  <MessageSquareText className="w-[18px] h-[18px]" />
                  <span className="text-[10px] font-medium tracking-wide">Lyrics</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => setNowPlayingPane('audio')}
                className="flex flex-col items-center gap-1 px-4 py-1 rounded-xl cursor-pointer"
                style={{
                  color: nowPlayingPane === 'audio' ? 'var(--kanso-text-primary)' : 'var(--kanso-text-tertiary)',
                }}
              >
                <Headphones className="w-[18px] h-[18px]" />
                <span className="text-[10px] font-medium tracking-wide">Audio</span>
              </button>
              <button
                type="button"
                onClick={() => setNowPlayingPane('queue')}
                className="flex flex-col items-center gap-1 px-4 py-1 rounded-xl cursor-pointer"
                style={{
                  color: nowPlayingPane === 'queue' ? 'var(--kanso-text-primary)' : 'var(--kanso-text-tertiary)',
                }}
              >
                <ListMusic className="w-[18px] h-[18px]" />
                <span className="text-[10px] font-medium tracking-wide">Queue</span>
              </button>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
