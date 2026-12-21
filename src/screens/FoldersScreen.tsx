import { Check, ChevronLeft, Folder } from 'lucide-react';
import { motion } from 'framer-motion';
import { useKansoStore } from '../store/useKansoStore';

export function FoldersScreen() {
  const { selectedFoldersOnly, directories, setOverlay, setSelectedFoldersOnly, toggleFolderAllowed } = useKansoStore();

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
        <h1 className="text-[20px] font-bold tracking-tight">Music Folders</h1>
      </header>

      <div className="px-5 pt-5 space-y-5">
        {/* Segmented Control */}
        <div
          className="grid grid-cols-2 p-1 rounded-2xl border"
          style={{ backgroundColor: 'var(--kanso-card)', borderColor: 'var(--kanso-hairline)' }}
        >
          {[
            { label: 'All Folders', value: false },
            { label: 'Selected Only', value: true },
          ].map((opt) => {
            const active = selectedFoldersOnly === opt.value;
            return (
              <button
                key={opt.label}
                type="button"
                onClick={() => void setSelectedFoldersOnly(opt.value)}
                className="py-2 rounded-xl text-[13.5px] font-semibold transition-colors cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--kanso-card-elevated)' : 'transparent',
                  color: active ? 'var(--kanso-text-primary)' : 'var(--kanso-text-tertiary)',
                }}
              >
                {opt.label}
              </button>
            );
          })}
        </div>

        <p className="text-[13px] leading-relaxed" style={{ color: 'var(--kanso-text-secondary)' }}>
          {selectedFoldersOnly
            ? 'Only checked folders appear in Listen Now, Library, and Search. WhatsApp audio, voice notes, and call recordings stay hidden.'
            : 'Showing audio files from every folder on your device.'}
        </p>

        <div className="space-y-2">
          {directories.map((dir) => (
            <button
              key={dir.canonicalPath}
              type="button"
              onClick={() => void toggleFolderAllowed(dir.canonicalPath)}
              className="w-full flex items-center gap-3.5 px-4 py-3.5 rounded-2xl border text-left transition-colors cursor-pointer"
              style={{
                backgroundColor: dir.isAllowed && selectedFoldersOnly ? 'var(--kanso-accent-soft)' : 'var(--kanso-card)',
                borderColor: dir.isAllowed && selectedFoldersOnly ? 'color-mix(in srgb, var(--kanso-accent) 40%, transparent)' : 'var(--kanso-hairline)',
              }}
            >
              <Folder className="w-5 h-5 shrink-0" style={{ color: dir.isAllowed ? 'var(--kanso-accent)' : 'var(--kanso-text-tertiary)' }} />
              <div className="min-w-0 flex-1">
                <div className="text-[15px] font-semibold truncate">{dir.displayName}</div>
                <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--kanso-text-tertiary)' }}>
                  {dir.canonicalPath}
                </div>
              </div>
              <span className="text-[12px] tabular-nums mr-1" style={{ color: 'var(--kanso-text-secondary)' }}>
                {dir.directAudioCount}
              </span>
              <div
                className="w-5.5 h-5.5 rounded-full flex items-center justify-center border shrink-0"
                style={{
                  backgroundColor: dir.isAllowed ? 'var(--kanso-accent)' : 'transparent',
                  borderColor: dir.isAllowed ? 'var(--kanso-accent)' : 'var(--kanso-text-tertiary)',
                }}
              >
                {dir.isAllowed && <Check className="w-3.5 h-3.5 text-white" strokeWidth={2.8} />}
              </div>
            </button>
          ))}
        </div>
      </div>
    </motion.div>
  );
}
