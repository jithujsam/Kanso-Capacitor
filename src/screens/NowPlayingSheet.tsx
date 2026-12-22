import { useRef, useState } from 'react';
import {
  AlignLeft,
  ChevronDown,
  Headphones,
  Heart,
  ListMusic,
  MoreVertical,
  Pause,
  Play,
  Repeat,
  Repeat1,
  SkipBack,
  SkipForward,
  Trash2,
  Usb,
  Volume2,
} from 'lucide-react';
import { AnimatePresence, motion, type PanInfo } from 'framer-motion';
import { ImpactStyle } from '@capacitor/haptics';
import { useKansoStore } from '../store/useKansoStore';
import { formatDuration } from '../utils/format';
import { findActiveLyricIndex } from '../utils/lrc';
import { hapticTick } from '../utils/haptics';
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
    cycleRepeatMode,
    toggleFavorite,
    removeFromQueue,
    playQueue,
    setOverlay,
  } = useKansoStore();

  const { currentSong, isPlaying, positionMs, durationMs, repeatMode, queue } = playback;
  const activeLyricIdx = lyrics.synced ? findActiveLyricIndex(lyrics.synced, positionMs) : -1;
  const hasSynced = Boolean(lyrics.synced && lyrics.synced.length > 0);
  const progressPct = durationMs > 0 ? Math.min(100, (positionMs / durationMs) * 100) : 0;

  const [heartFlash, setHeartFlash] = useState(false);
  const lastTapRef = useRef(0);

  const handleArtTap = () => {
    if (!currentSong) return;
    const now = Date.now();
    if (now - lastTapRef.current < 280) {
      lastTapRef.current = 0;
      void hapticTick(ImpactStyle.Medium);
      void toggleFavorite(currentSong.id);
      setHeartFlash(true);
      window.setTimeout(() => setHeartFlash(false), 550);
    } else {
      lastTapRef.current = now;
    }
  };

  const handleArtDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const { offset, velocity } = info;
    if (offset.y > 90 || velocity.y > 520) {
      void hapticTick();
      setNowPlayingOpen(false);
      return;
    }
    if (offset.x < -70 || velocity.x < -460) {
      void hapticTick();
      void next();
    } else if (offset.x > 70 || velocity.x > 460) {
      void hapticTick();
      void previous();
    }
  };

  return (
    <AnimatePresence>
      {nowPlayingOpen && currentSong && (
        <motion.div
          initial={{ y: '100%' }}
          animate={{ y: 0 }}
          exit={{ y: '100%' }}
          transition={{ type: 'spring', damping: 32, stiffness: 310 }}
          className="fixed inset-0 z-50 flex flex-col overflow-hidden"
          style={{
            backgroundColor: 'var(--kanso-bg)',
            paddingTop: 'max(14px, env(safe-area-inset-top))',
            paddingBottom: 'max(18px, env(safe-area-inset-bottom))',
          }}
        >
          {/* Dedicated Lyrics View matching screenshot */}
          {nowPlayingPane === 'lyrics' && showLyrics ? (
            <div className="flex-1 min-h-0 flex flex-col">
              <header className="flex items-center gap-3 px-4 py-2.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setNowPlayingPane('none')}
                  className="p-1.5 rounded-full cursor-pointer"
                  style={{ color: 'var(--kanso-text-secondary)' }}
                  aria-label="Back to Now Playing"
                >
                  <ChevronDown className="w-6 h-6" />
                </button>
                <div className="min-w-0 flex-1">
                  <div className="text-[14px] font-semibold truncate leading-tight">{currentSong.title}</div>
                  <div className="text-[12px] truncate" style={{ color: 'var(--kanso-text-secondary)' }}>
                    {currentSong.artist}
                  </div>
                </div>
                <span className="text-[12px] font-medium pr-2" style={{ color: 'var(--kanso-text-secondary)' }}>
                  {hasSynced ? 'Synced' : 'Plain'}
                </span>
              </header>

              <div className="flex-1 min-h-0 overflow-y-auto no-scrollbar px-6 py-8 space-y-6">
                {hasSynced ? (
                  lyrics.synced!.map((item, idx) => {
                    const isCurrent = idx === activeLyricIdx;
                    return (
                      <button
                        key={`${item.timeMs}-${idx}`}
                        type="button"
                        onClick={() => void seekTo(item.timeMs)}
                        className="block w-full text-left transition-all duration-200 cursor-pointer leading-snug"
                        style={{
                          fontSize: '21px',
                          fontWeight: isCurrent ? 700 : 500,
                          color: isCurrent ? 'var(--kanso-text-primary)' : 'var(--kanso-text-tertiary)',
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
                    <AlignLeft className="w-8 h-8 mb-3 opacity-50" />
                    <p className="text-[15px]">No local lyrics found</p>
                    <p className="text-[12px] mt-1">Embedded tags or sibling .lrc files only.</p>
                  </div>
                )}
              </div>

              {/* Whisper-thin bottom playback bar */}
              <div className="shrink-0 pt-2">
                <div className="flex items-center justify-between px-5 pb-3 text-[11.5px] tabular-nums" style={{ color: 'var(--kanso-text-tertiary)' }}>
                  <span>{formatDuration(positionMs)}</span>
                  <button
                    type="button"
                    onClick={() => void playPause()}
                    className="p-2 cursor-pointer"
                    style={{ color: 'var(--kanso-text-primary)' }}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current" />}
                  </button>
                  <span>{formatDuration(durationMs)}</span>
                </div>
                <div className="relative h-4 flex items-center">
                  <div className="w-full h-[2px]" style={{ backgroundColor: 'var(--kanso-hairline)' }}>
                    <div className="h-full" style={{ width: `${progressPct}%`, backgroundColor: 'var(--kanso-text-primary)' }} />
                  </div>
                  <input
                    type="range"
                    className="kanso-slider opacity-0 absolute inset-0 h-5"
                    min={0}
                    max={Math.max(1, durationMs)}
                    value={Math.min(positionMs, durationMs)}
                    onChange={(e) => void seekTo(Number(e.target.value))}
                    aria-label="Seek position"
                  />
                </div>
              </div>
            </div>
          ) : (
            <>
              {/* Now Playing Header */}
              <header className="flex items-center justify-between px-4 pt-1 pb-3 shrink-0">
                <button
                  type="button"
                  onClick={() => (nowPlayingPane === 'none' ? setNowPlayingOpen(false) : setNowPlayingPane('none'))}
                  className="p-1.5 rounded-full cursor-pointer"
                  style={{ color: 'var(--kanso-text-secondary)' }}
                  aria-label="Close"
                >
                  <ChevronDown className="w-6 h-6" />
                </button>
                <span className="text-[11px] font-medium uppercase tracking-[0.16em]" style={{ color: 'var(--kanso-text-secondary)' }}>
                  {nowPlayingPane === 'none' ? 'NOW PLAYING' : nowPlayingPane}
                </span>
                <button
                  type="button"
                  onClick={() => setNowPlayingPane(nowPlayingPane === 'audio' ? 'none' : 'audio')}
                  className="p-1.5 rounded-full cursor-pointer"
                  style={{ color: 'var(--kanso-text-secondary)' }}
                  aria-label="Audio output and equalizer"
                >
                  <MoreVertical className="w-5 h-5" />
                </button>
              </header>

              {/* Center: Artwork / Audio / Queue */}
              <div className="flex-1 min-h-0 flex flex-col justify-center px-6 overflow-hidden">
                {nowPlayingPane === 'none' && (
                  <div className="flex flex-col items-center justify-center">
                    <motion.div
                      drag
                      dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
                      dragElastic={{ left: 0.22, right: 0.22, top: 0.04, bottom: 0.3 }}
                      onDragEnd={handleArtDragEnd}
                      onClick={handleArtTap}
                      animate={{ scale: isPlaying ? 1 : 0.94 }}
                      transition={{ type: 'spring', damping: 26, stiffness: 260 }}
                      className="w-full max-w-[336px] aspect-square relative cursor-grab active:cursor-grabbing select-none"
                      style={{ boxShadow: '0 22px 54px rgba(0,0,0,0.45)' }}
                    >
                      <Artwork src={currentSong.artworkUrl} alt={currentSong.album} className="w-full h-full pointer-events-none" rounded="rounded-2xl" />
                      <AnimatePresence>
                        {heartFlash && (
                          <motion.div
                            initial={{ opacity: 0, scale: 0.55 }}
                            animate={{ opacity: 1, scale: 1.08 }}
                            exit={{ opacity: 0, scale: 1.25 }}
                            transition={{ duration: 0.24 }}
                            className="absolute inset-0 flex items-center justify-center pointer-events-none"
                          >
                            <Heart className="w-16 h-16 fill-current drop-shadow-lg" style={{ color: '#FA3C5A' }} />
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </motion.div>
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
                              className="w-full flex items-center gap-3 px-4 py-3 rounded-xl border text-left cursor-pointer"
                              style={{
                                borderColor: dev.isActive ? 'var(--kanso-text-primary)' : 'var(--kanso-hairline)',
                                backgroundColor: dev.isActive ? 'var(--kanso-card-elevated)' : 'transparent',
                              }}
                            >
                              <Icon className="w-4.5 h-4.5" style={{ color: 'var(--kanso-text-primary)' }} />
                              <span className="text-[14px] font-medium flex-1 truncate">{dev.name}</span>
                              {dev.isActive && (
                                <span className="text-[11px]" style={{ color: 'var(--kanso-text-secondary)' }}>
                                  Active
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-2.5">
                        <h3 className="text-[12px] font-semibold uppercase tracking-wider" style={{ color: 'var(--kanso-text-tertiary)' }}>
                          Listening Profiles
                        </h3>
                        <button
                          type="button"
                          onClick={() => {
                            setNowPlayingOpen(false);
                            setOverlay('eq');
                          }}
                          className="text-[12px] font-medium cursor-pointer"
                          style={{ color: 'var(--kanso-text-secondary)' }}
                        >
                          Open EQ
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {profiles.map((p) => {
                          const active = p.id === activeProfileId;
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => void applyListeningProfile(p.id)}
                              className="px-3 py-1.5 rounded-full text-[12.5px] font-medium border cursor-pointer"
                              style={{
                                borderColor: active ? 'var(--kanso-text-primary)' : 'var(--kanso-hairline)',
                                color: active ? 'var(--kanso-text-primary)' : 'var(--kanso-text-secondary)',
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
                  <div className="h-full overflow-y-auto no-scrollbar py-2 border-t" style={{ borderColor: 'var(--kanso-hairline)' }}>
                    {queue.map((song) => {
                      const active = song.id === currentSong.id;
                      return (
                        <div
                          key={song.id}
                          onClick={() =>
                            void playQueue(
                              queue.map((q) => q.id),
                              song.id,
                              false,
                            )
                          }
                          role="button"
                          tabIndex={0}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              void playQueue(
                                queue.map((q) => q.id),
                                song.id,
                                false,
                              );
                            }
                          }}
                          className="flex items-center gap-3 py-2.5 border-b cursor-pointer"
                          style={{ borderColor: 'var(--kanso-hairline)' }}
                        >
                          <Artwork src={song.artworkUrl} alt={song.album} className="w-10 h-10" rounded="rounded-lg" />
                          <div className="min-w-0 flex-1">
                            <div
                              className="text-[14px] font-medium truncate"
                              style={{ color: active ? 'var(--kanso-text-primary)' : 'var(--kanso-text-secondary)' }}
                            >
                              {song.title}
                            </div>
                            <div className="text-[12px] truncate" style={{ color: 'var(--kanso-text-tertiary)' }}>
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
                              className="p-1.5 rounded-full cursor-pointer"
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

              {/* Centered Title & Artist — Album */}
              <div className="px-6 pt-5 shrink-0 space-y-5">
                <div className="text-center">
                  <h2 className="text-[21px] font-bold tracking-tight truncate leading-tight">{currentSong.title}</h2>
                  <p className="text-[13.5px] truncate mt-1" style={{ color: 'var(--kanso-text-secondary)' }}>
                    {currentSong.artist} — {currentSong.album}
                  </p>
                </div>

                {/* Slim Hairline Progress Bar + Timestamps */}
                <div className="space-y-2">
                  <div className="relative h-4 flex items-center">
                    <div className="w-full h-[2px]" style={{ backgroundColor: 'var(--kanso-hairline)' }}>
                      <div
                        className="h-full"
                        style={{ width: `${progressPct}%`, backgroundColor: 'var(--kanso-text-primary)' }}
                      />
                    </div>
                    <input
                      type="range"
                      className="kanso-slider opacity-0 absolute inset-0 h-5"
                      min={0}
                      max={Math.max(1, durationMs)}
                      value={Math.min(positionMs, durationMs)}
                      onChange={(e) => void seekTo(Number(e.target.value))}
                      aria-label="Seek position"
                    />
                  </div>
                  <div className="flex items-center justify-between text-[11.5px] tabular-nums" style={{ color: 'var(--kanso-text-tertiary)' }}>
                    <span>{formatDuration(positionMs)}</span>
                    <span>{formatDuration(durationMs)}</span>
                  </div>
                </div>

                {/* Transport: Prev | Outlined Circle Play/Pause | Next */}
                <div className="flex items-center justify-center gap-9 py-1">
                  <button
                    type="button"
                    onClick={() => void previous()}
                    className="p-2 active:scale-90 transition-transform cursor-pointer"
                    style={{ color: 'var(--kanso-text-primary)' }}
                    aria-label="Previous"
                  >
                    <SkipBack className="w-6 h-6 fill-current" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void playPause()}
                    className="w-16 h-16 rounded-full flex items-center justify-center border active:scale-95 transition-transform cursor-pointer"
                    style={{
                      borderColor: 'var(--kanso-text-primary)',
                      color: 'var(--kanso-text-primary)',
                    }}
                    aria-label={isPlaying ? 'Pause' : 'Play'}
                  >
                    {isPlaying ? <Pause className="w-6 h-6 fill-current" /> : <Play className="w-6 h-6 fill-current ml-0.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => void next()}
                    className="p-2 active:scale-90 transition-transform cursor-pointer"
                    style={{ color: 'var(--kanso-text-primary)' }}
                    aria-label="Next"
                  >
                    <SkipForward className="w-6 h-6 fill-current" />
                  </button>
                </div>

                {/* Bottom 4-Icon Action Row: Heart | Lyrics | Queue | Repeat */}
                <div className="flex items-center justify-around pt-1 pb-1">
                  <button
                    type="button"
                    onClick={() => void toggleFavorite(currentSong.id)}
                    className="p-2 cursor-pointer"
                    style={{ color: currentSong.isFavorite ? 'var(--kanso-text-primary)' : 'var(--kanso-text-tertiary)' }}
                    aria-label="Favorite"
                  >
                    <Heart className={`w-5 h-5 ${currentSong.isFavorite ? 'fill-current' : ''}`} />
                  </button>
                  {showLyrics && (
                    <button
                      type="button"
                      onClick={() => setNowPlayingPane('lyrics')}
                      className="p-2 cursor-pointer"
                      style={{ color: 'var(--kanso-text-tertiary)' }}
                      aria-label="Lyrics"
                    >
                      <AlignLeft className="w-5 h-5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNowPlayingPane(nowPlayingPane === 'queue' ? 'none' : 'queue')}
                    className="p-2 cursor-pointer"
                    style={{ color: nowPlayingPane === 'queue' ? 'var(--kanso-text-primary)' : 'var(--kanso-text-tertiary)' }}
                    aria-label="Queue"
                  >
                    <ListMusic className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void cycleRepeatMode()}
                    className="p-2 cursor-pointer"
                    style={{ color: repeatMode > 0 ? 'var(--kanso-text-primary)' : 'var(--kanso-text-tertiary)' }}
                    aria-label="Repeat"
                  >
                    {repeatMode === 1 ? <Repeat1 className="w-5 h-5" /> : <Repeat className="w-5 h-5" />}
                  </button>
                </div>
              </div>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
