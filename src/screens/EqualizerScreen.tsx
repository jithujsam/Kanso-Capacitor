import { useState } from 'react';
import { ChevronLeft, Plus, Trash2, Usb } from 'lucide-react';
import { motion } from 'framer-motion';
import { useKansoStore } from '../store/useKansoStore';
import { EQ_PRESETS } from '../plugins/kanso-audio/web';
import type { ListeningGearType } from '../plugins/kanso-audio';
import { formatFreq } from '../utils/format';

const GEAR_TYPES: ListeningGearType[] = ['IEM', 'TWS', 'HEADPHONES', 'USB_DAC', 'SPEAKER', 'CUSTOM'];

export function EqualizerScreen() {
  const {
    eq,
    profiles,
    activeProfileId,
    autoSwitchEnabled,
    audioOutputMode,
    setOverlay,
    setEqualizerEnabled,
    selectPreset,
    setBandLevel,
    setBassBoost,
    setVirtualizer,
    setLoudness,
    applyListeningProfile,
    saveCurrentAsProfile,
    deleteListeningProfile,
    setAutoSwitchEnabled,
  } = useKansoStore();

  const [saveOpen, setSaveOpen] = useState(false);
  const [profileName, setProfileName] = useState('');
  const [gearType, setGearType] = useState<ListeningGearType>('IEM');
  const [bindDevice, setBindDevice] = useState(true);

  const isBitPerfect = audioOutputMode === 'BIT_PERFECT_USB';

  const handleSave = async () => {
    if (!profileName.trim()) return;
    await saveCurrentAsProfile({
      name: profileName.trim(),
      gearType,
      bindCurrentDevice: bindDevice,
      bindKindOnly: false,
      autoSwitch: true,
    });
    setProfileName('');
    setSaveOpen(false);
  };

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
      <header className="flex items-center justify-between px-3 pt-2 pb-3 sticky top-0 kanso-glass z-10 border-b" style={{ borderColor: 'var(--kanso-hairline)' }}>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setOverlay('none')}
            className="p-2 rounded-full cursor-pointer"
            style={{ color: 'var(--kanso-accent)' }}
            aria-label="Back"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="text-[20px] font-bold tracking-tight">Equalizer & DSP</h1>
        </div>

        <button
          type="button"
          onClick={() => void setEqualizerEnabled(!eq.enabled)}
          className="px-3.5 py-1.5 rounded-full text-[12px] font-semibold cursor-pointer"
          style={{
            backgroundColor: eq.enabled ? 'var(--kanso-accent)' : 'var(--kanso-card-elevated)',
            color: eq.enabled ? '#fff' : 'var(--kanso-text-secondary)',
          }}
        >
          {eq.enabled ? 'ON' : 'OFF'}
        </button>
      </header>

      <div className="px-5 pt-5 space-y-6">
        {isBitPerfect && (
          <div
            className="flex items-center gap-3 p-3.5 rounded-2xl border text-[13px]"
            style={{
              backgroundColor: 'var(--kanso-accent-soft)',
              borderColor: 'color-mix(in srgb, var(--kanso-accent) 30%, transparent)',
              color: 'var(--kanso-text-primary)',
            }}
          >
            <Usb className="w-4.5 h-4.5 shrink-0" style={{ color: 'var(--kanso-accent)' }} />
            <span>Bypassed in Bit-Perfect USB mode to preserve direct hardware output.</span>
          </div>
        )}

        {/* Listening Profiles */}
        <section>
          <div className="flex items-center justify-between mb-2.5">
            <h2 className="text-[13px] font-semibold uppercase tracking-wider" style={{ color: 'var(--kanso-text-tertiary)' }}>
              Listening Profiles
            </h2>
            <label className="flex items-center gap-2 text-[12px] cursor-pointer" style={{ color: 'var(--kanso-text-secondary)' }}>
              <span>Auto-Switch</span>
              <input
                type="checkbox"
                checked={autoSwitchEnabled}
                onChange={(e) => void setAutoSwitchEnabled(e.target.checked)}
                className="accent-[var(--kanso-accent)]"
              />
            </label>
          </div>

          <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
            {profiles.map((p) => {
              const active = p.id === activeProfileId;
              return (
                <div
                  key={p.id}
                  className="flex items-center gap-1 rounded-full border pl-3.5 pr-2 py-1.5 shrink-0"
                  style={{
                    backgroundColor: active ? 'var(--kanso-accent)' : 'var(--kanso-card)',
                    borderColor: active ? 'var(--kanso-accent)' : 'var(--kanso-hairline)',
                    color: active ? '#fff' : 'var(--kanso-text-primary)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => void applyListeningProfile(p.id)}
                    className="text-[13px] font-medium cursor-pointer"
                  >
                    {p.name}
                  </button>
                  {profiles.length > 1 && (
                    <button
                      type="button"
                      onClick={() => void deleteListeningProfile(p.id)}
                      className="p-0.5 opacity-70 hover:opacity-100 cursor-pointer"
                      aria-label={`Delete ${p.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              );
            })}
            <button
              type="button"
              onClick={() => setSaveOpen(!saveOpen)}
              className="flex items-center gap-1 px-3 py-1.5 rounded-full border text-[13px] font-medium shrink-0 cursor-pointer"
              style={{ borderColor: 'var(--kanso-hairline)', color: 'var(--kanso-accent)' }}
            >
              <Plus className="w-3.5 h-3.5" />
              Save
            </button>
          </div>

          {saveOpen && (
            <div className="mt-3 p-4 rounded-2xl border space-y-3" style={{ backgroundColor: 'var(--kanso-card)', borderColor: 'var(--kanso-hairline)' }}>
              <input
                type="text"
                value={profileName}
                onChange={(e) => setProfileName(e.target.value)}
                placeholder="Profile name (e.g. Arya Organic)"
                className="w-full px-3 py-2 rounded-xl border bg-transparent text-[14px] outline-none"
                style={{ borderColor: 'var(--kanso-hairline)' }}
              />
              <div className="flex flex-wrap gap-1.5">
                {GEAR_TYPES.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => setGearType(g)}
                    className="px-2.5 py-1 rounded-full text-[11.5px] font-medium border cursor-pointer"
                    style={{
                      backgroundColor: gearType === g ? 'var(--kanso-accent-soft)' : 'transparent',
                      borderColor: gearType === g ? 'var(--kanso-accent)' : 'var(--kanso-hairline)',
                      color: gearType === g ? 'var(--kanso-accent)' : 'var(--kanso-text-secondary)',
                    }}
                  >
                    {g.replace('_', ' ')}
                  </button>
                ))}
              </div>
              <label className="flex items-center gap-2 text-[12.5px]" style={{ color: 'var(--kanso-text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={bindDevice}
                  onChange={(e) => setBindDevice(e.target.checked)}
                  className="accent-[var(--kanso-accent)]"
                />
                Bind to active audio device
              </label>
              <button
                type="button"
                onClick={() => void handleSave()}
                className="w-full py-2.5 rounded-full text-[13.5px] font-semibold text-white cursor-pointer"
                style={{ backgroundColor: 'var(--kanso-accent)' }}
              >
                Save Current EQ as Profile
              </button>
            </div>
          )}
        </section>

        {/* Built-in Presets */}
        <section>
          <h2 className="text-[13px] font-semibold uppercase tracking-wider mb-2.5" style={{ color: 'var(--kanso-text-tertiary)' }}>
            Presets
          </h2>
          <div className="flex gap-2 overflow-x-auto no-scrollbar">
            {Object.entries(EQ_PRESETS).map(([id, preset]) => {
              const active = eq.presetName === preset.label;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => void selectPreset(id)}
                  className="px-3.5 py-1.5 rounded-full text-[13px] font-medium border shrink-0 cursor-pointer"
                  style={{
                    backgroundColor: active ? 'var(--kanso-accent-soft)' : 'var(--kanso-card)',
                    borderColor: active ? 'var(--kanso-accent)' : 'var(--kanso-hairline)',
                    color: active ? 'var(--kanso-accent)' : 'var(--kanso-text-secondary)',
                  }}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* 10-band EQ */}
        <section
          className="p-4 rounded-2xl border"
          style={{
            backgroundColor: 'var(--kanso-card)',
            borderColor: 'var(--kanso-hairline)',
            opacity: eq.enabled && !isBitPerfect ? 1 : 0.5,
          }}
        >
          <div className="flex items-center justify-between mb-3">
            <span className="text-[13px] font-semibold">10-Band Peaking EQ</span>
            <span className="text-[11px] tabular-nums" style={{ color: 'var(--kanso-text-tertiary)' }}>
              ±12 dB · Auto Headroom
            </span>
          </div>
          <div className="space-y-3">
            {eq.bandFrequenciesHz.map((freq, idx) => (
              <div key={freq} className="grid grid-cols-[40px_1fr_44px] items-center gap-3">
                <span className="text-[11.5px] font-medium tabular-nums" style={{ color: 'var(--kanso-text-secondary)' }}>
                  {formatFreq(freq)}
                </span>
                <input
                  type="range"
                  className="kanso-slider"
                  min={-12}
                  max={12}
                  step={0.1}
                  value={eq.bandLevelsDb[idx] ?? 0}
                  onChange={(e) => void setBandLevel(idx, Number(e.target.value))}
                  aria-label={`${formatFreq(freq)} Hz`}
                />
                <span className="text-[11.5px] text-right tabular-nums" style={{ color: 'var(--kanso-text-tertiary)' }}>
                  {(eq.bandLevelsDb[idx] ?? 0) > 0 ? '+' : ''}
                  {(eq.bandLevelsDb[idx] ?? 0).toFixed(1)}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* DSP Effects */}
        <section className="space-y-3">
          {[
            {
              title: 'Bass Boost',
              enabled: eq.bassBoostEnabled,
              value: eq.bassBoostStrength,
              max: 1000,
              label: `${Math.round((eq.bassBoostStrength / 1000) * 100)}%`,
              onToggle: (v: boolean) => void setBassBoost(v, eq.bassBoostStrength),
              onChange: (v: number) => void setBassBoost(eq.bassBoostEnabled, v),
            },
            {
              title: 'Virtualizer',
              enabled: eq.virtualizerEnabled,
              value: eq.virtualizerStrength,
              max: 1000,
              label: `${Math.round((eq.virtualizerStrength / 1000) * 100)}%`,
              onToggle: (v: boolean) => void setVirtualizer(v, eq.virtualizerStrength),
              onChange: (v: number) => void setVirtualizer(eq.virtualizerEnabled, v),
            },
            {
              title: 'Loudness Enhancer',
              enabled: eq.loudnessEnabled,
              value: eq.loudnessGainMb,
              max: 1000,
              label: `+${(eq.loudnessGainMb / 100).toFixed(1)} dB`,
              onToggle: (v: boolean) => void setLoudness(v, eq.loudnessGainMb),
              onChange: (v: number) => void setLoudness(eq.loudnessEnabled, v),
            },
          ].map((fx) => (
            <div
              key={fx.title}
              className="p-4 rounded-2xl border space-y-2.5"
              style={{ backgroundColor: 'var(--kanso-card)', borderColor: 'var(--kanso-hairline)' }}
            >
              <div className="flex items-center justify-between">
                <span className="text-[14.5px] font-semibold">{fx.title}</span>
                <div className="flex items-center gap-3">
                  <span className="text-[12px] tabular-nums" style={{ color: 'var(--kanso-text-tertiary)' }}>
                    {fx.label}
                  </span>
                  <input
                    type="checkbox"
                    checked={fx.enabled}
                    onChange={(e) => fx.onToggle(e.target.checked)}
                    className="accent-[var(--kanso-accent)]"
                  />
                </div>
              </div>
              <input
                type="range"
                className="kanso-slider"
                min={0}
                max={fx.max}
                value={fx.value}
                onChange={(e) => fx.onChange(Number(e.target.value))}
              />
            </div>
          ))}
        </section>
      </div>
    </motion.div>
  );
}
