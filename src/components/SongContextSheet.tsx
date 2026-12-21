import { Heart, ListEnd, ListPlus, X } from 'lucide-react';
import { AnimatePresence, motion } from 'framer-motion';
import { useKansoStore } from '../store/useKansoStore';
import { formatQuality } from '../utils/format';
import { Artwork } from './Artwork';

export function SongContextSheet() {
  const { contextSong, setContextSong, toggleFavorite, addToQueue } = useKansoStore();

  return (
    <AnimatePresence>
      {contextSong && (
        <div className="fixed inset-0 z-50 flex items-end justify-center">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setContextSong(null)}
            className="absolute inset-0 bg-black/55 backdrop-blur-sm"
          />
          <motion.div
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 30, stiffness: 320 }}
            className="relative w-full max-w-md rounded-t-3xl border-t px-5 pt-4 pb-8"
            style={{
              backgroundColor: 'var(--kanso-surface)',
              borderColor: 'var(--kanso-hairline)',
              paddingBottom: 'max(28px, env(safe-area-inset-bottom))',
            }}
          >
            <div className="w-10 h-1 rounded-full mx-auto mb-4" style={{ backgroundColor: 'var(--kanso-hairline)' }} />

            <div className="flex items-center gap-3 pb-4 border-b" style={{ borderColor: 'var(--kanso-hairline)' }}>
              <Artwork src={contextSong.artworkUrl} alt={contextSong.album} className="w-12 h-12" rounded="rounded-xl" />
              <div className="min-w-0 flex-1">
                <div className="font-semibold text-[15px] truncate">{contextSong.title}</div>
                <div className="text-[13px] truncate" style={{ color: 'var(--kanso-text-secondary)' }}>
                  {contextSong.artist} · {contextSong.album}
                </div>
                <div className="text-[11px] tabular-nums mt-0.5" style={{ color: 'var(--kanso-text-tertiary)' }}>
                  {formatQuality(contextSong)}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setContextSong(null)}
                className="p-2 rounded-full"
                style={{ backgroundColor: 'var(--kanso-card)', color: 'var(--kanso-text-secondary)' }}
                aria-label="Close menu"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="mt-3 space-y-1">
              <button
                type="button"
                onClick={() => {
                  void addToQueue(contextSong.id, true);
                  setContextSong(null);
                }}
                className="w-full flex items-center gap-3.5 px-3 py-3 rounded-xl text-[15px] font-medium hover:bg-white/5 transition-colors"
              >
                <ListPlus className="w-5 h-5" style={{ color: 'var(--kanso-accent)' }} />
                <span>Play Next</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void addToQueue(contextSong.id, false);
                  setContextSong(null);
                }}
                className="w-full flex items-center gap-3.5 px-3 py-3 rounded-xl text-[15px] font-medium hover:bg-white/5 transition-colors"
              >
                <ListEnd className="w-5 h-5" style={{ color: 'var(--kanso-text-secondary)' }} />
                <span>Add to Queue</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  void toggleFavorite(contextSong.id);
                  setContextSong(null);
                }}
                className="w-full flex items-center gap-3.5 px-3 py-3 rounded-xl text-[15px] font-medium hover:bg-white/5 transition-colors"
              >
                <Heart
                  className={`w-5 h-5 ${contextSong.isFavorite ? 'fill-current' : ''}`}
                  style={{ color: contextSong.isFavorite ? 'var(--kanso-accent)' : 'var(--kanso-text-secondary)' }}
                />
                <span>{contextSong.isFavorite ? 'Remove from Favorites' : 'Add to Favorites'}</span>
              </button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
