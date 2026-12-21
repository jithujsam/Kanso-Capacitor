import { Disc3, ShieldCheck } from 'lucide-react';
import { motion } from 'framer-motion';
import { useKansoStore } from '../store/useKansoStore';

export function WelcomeScreen() {
  const { grantPermissions } = useKansoStore();

  return (
    <div
      className="min-h-full flex flex-col items-center justify-between px-8 py-16 kanso-ambient-bg"
      style={{
        paddingTop: 'max(64px, env(safe-area-inset-top))',
        paddingBottom: 'max(48px, env(safe-area-inset-bottom))',
      }}
    >
      <div />

      <motion.div
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="flex flex-col items-center text-center max-w-xs"
      >
        <div
          className="w-20 h-20 rounded-[24px] flex items-center justify-center border mb-8"
          style={{
            background: 'linear-gradient(145deg, color-mix(in srgb, var(--kanso-accent) 22%, var(--kanso-card)), var(--kanso-card))',
            borderColor: 'var(--kanso-hairline)',
            boxShadow: 'var(--kanso-shadow)',
          }}
        >
          <Disc3 className="w-10 h-10" style={{ color: 'var(--kanso-accent)' }} strokeWidth={1.6} />
        </div>

        <h1 className="text-[36px] font-bold tracking-tight leading-none">Kanso</h1>
        <p className="text-[13px] font-medium tracking-[0.16em] uppercase mt-2" style={{ color: 'var(--kanso-text-tertiary)' }}>
          簡素 · Local Hi-Res
        </p>

        <p className="text-[15px] leading-relaxed mt-6" style={{ color: 'var(--kanso-text-secondary)' }}>
          Pure offline music playback for FLAC, ALAC, and WAV libraries. Zero cloud tracking, zero clutter.
        </p>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.12 }}
        className="w-full max-w-xs space-y-4"
      >
        <button
          type="button"
          onClick={() => void grantPermissions()}
          className="w-full py-3.5 rounded-full text-[15px] font-semibold text-white active:scale-[0.98] transition-transform cursor-pointer"
          style={{
            backgroundColor: 'var(--kanso-accent)',
            boxShadow: '0 8px 24px color-mix(in srgb, var(--kanso-accent) 35%, transparent)',
          }}
        >
          Grant Audio Access
        </button>

        <div className="flex items-center justify-center gap-2 text-[12px]" style={{ color: 'var(--kanso-text-tertiary)' }}>
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>100% offline · Local storage only</span>
        </div>
      </motion.div>
    </div>
  );
}
