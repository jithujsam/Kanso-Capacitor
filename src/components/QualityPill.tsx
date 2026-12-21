interface QualityPillProps {
  label: string | null;
  hiRes?: boolean;
  className?: string;
}

export function QualityPill({ label, hiRes = false, className = '' }: QualityPillProps) {
  if (!label) return null;
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-medium tracking-wide tabular-nums border ${className}`}
      style={{
        backgroundColor: hiRes ? 'var(--kanso-accent-soft)' : 'var(--kanso-card-elevated)',
        borderColor: hiRes ? 'color-mix(in srgb, var(--kanso-accent) 32%, transparent)' : 'var(--kanso-hairline)',
        color: hiRes ? 'var(--kanso-accent)' : 'var(--kanso-text-secondary)',
      }}
    >
      {label}
    </span>
  );
}
