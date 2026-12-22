import { Pause, Play, SkipForward } from 'lucide-react';
import { motion, type PanInfo } from 'framer-motion';
import { useKansoStore } from '../store/useKansoStore';
import { hapticTick } from '../utils/haptics';
import { Artwork } from './Artwork';

export function FloatingMiniPlayer() {
  const { playback, playPause, next, previous, setNowPlayingOpen } = useKansoStore();
  const { currentSong, isPlaying, positionMs, durationMs } = playback;

  if (!currentSong) return null;

  const progress = durationMs > 0 ? Math.min(100, (positionMs / durationMs) * 100) : 0;

  const handleDragEnd = (_: MouseEvent | TouchEvent | PointerEvent, info: PanInfo) => {
    const { offset, velocity } = info;
    if (offset.y < -45 || velocity.y < -380) {
      void hapticTick();
      setNowPlayingOpen(true);
      return;
    }
    if (offset.x < -55 || velocity.x < -420) {
      void hapticTick();
      void next();
    } else if (offset.x > 55 || velocity.x > 420) {
      void hapticTick();
      void previous();
    }
  };

  return (
    <div className="px-3 pb-2">
      <motion.div
        drag
        dragConstraints={{ left: 0, right: 0, top: 0, bottom: 0 }}
        dragElastic={{ left: 0.25, right: 0.25, top: 0.25, bottom: 0.05 }}
        onDragEnd={handleDragEnd}
        className="kanso-glass relative overflow-hidden rounded-2xl border flex items-center gap-3 px-2.5 py-2 cursor-pointer active:scale-[0.985] transition-transform touch-pan-y"
        style={{
          borderColor: 'var(--kanso-hairline)',
          boxShadow: 'var(--kanso-shadow)',
        }}
        onClick={() => setNowPlayingOpen(true)}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') setNowPlayingOpen(true);
        }}
      >
        <Artwork src={currentSong.artworkUrl} alt={currentSong.album} className="w-10 h-10" rounded="rounded-lg" />

        <div className="min-w-0 flex-1">
          <div className="text-[14px] font-semibold truncate leading-tight" style={{ color: 'var(--kanso-text-primary)' }}>
            {currentSong.title}
          </div>
          <div className="text-[12px] truncate leading-tight mt-0.5" style={{ color: 'var(--kanso-text-secondary)' }}>
            {currentSong.artist}
          </div>
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void hapticTick();
              void playPause();
            }}
            className="w-9 h-9 rounded-full flex items-center justify-center active:scale-90 transition-transform"
            style={{ color: 'var(--kanso-text-primary)' }}
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="w-5 h-5 fill-current" /> : <Play className="w-5 h-5 fill-current ml-0.5" />}
          </button>
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              void hapticTick();
              void next();
            }}
            className="w-9 h-9 rounded-full flex items-center justify-center active:scale-90 transition-transform"
            style={{ color: 'var(--kanso-text-primary)' }}
            aria-label="Next track"
          >
            <SkipForward className="w-5 h-5 fill-current" />
          </button>
        </div>

        {/* 2px bottom progress line (GPU-composited) */}
        <div
          className="absolute bottom-0 left-0 right-0 h-[2px] overflow-hidden"
          style={{ backgroundColor: 'var(--kanso-hairline)' }}
        >
          <div
            className="h-full w-full origin-left transition-transform duration-500 ease-linear will-change-transform"
            style={{
              transform: `scaleX(${progress / 100})`,
              backgroundColor: 'var(--kanso-accent)',
            }}
          />
        </div>
      </motion.div>
    </div>
  );
}
