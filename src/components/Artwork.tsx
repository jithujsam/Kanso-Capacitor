import { Disc3 } from 'lucide-react';

interface ArtworkProps {
  src: string | null | undefined;
  alt: string;
  className?: string;
  rounded?: string;
}

export function Artwork({ src, alt, className = 'w-12 h-12', rounded = 'rounded-xl' }: ArtworkProps) {
  if (!src) {
    return (
      <div
        className={`${className} ${rounded} shrink-0 flex items-center justify-center border`}
        style={{
          backgroundColor: 'var(--kanso-card-elevated)',
          borderColor: 'var(--kanso-hairline)',
          color: 'var(--kanso-text-tertiary)',
        }}
        aria-label={alt}
      >
        <Disc3 className="w-1/2 h-1/2 opacity-60" strokeWidth={1.5} />
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      className={`${className} ${rounded} shrink-0 object-cover border`}
      style={{ borderColor: 'var(--kanso-hairline)' }}
    />
  );
}
