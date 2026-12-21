interface PlayingBarsProps {
  isPlaying: boolean;
  className?: string;
}

export function PlayingBars({ isPlaying, className = '' }: PlayingBarsProps) {
  const delays = ['0ms', '160ms', '320ms'];
  return (
    <div className={`flex items-end gap-[2px] h-3.5 w-3.5 ${className}`} aria-hidden="true">
      {delays.map((delay, idx) => (
        <span
          key={idx}
          className={`w-[3px] h-full rounded-full ${isPlaying ? 'kanso-eq-bar' : ''}`}
          style={{
            backgroundColor: 'var(--kanso-accent)',
            animationDelay: delay,
            transform: isPlaying ? undefined : 'scaleY(0.35)',
          }}
        />
      ))}
    </div>
  );
}
