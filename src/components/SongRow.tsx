import { MoreHorizontal } from 'lucide-react';
import type { Song } from '../plugins/kanso-audio';
import { formatDuration, formatCodec } from '../utils/format';
import { Artwork } from './Artwork';
import { PlayingBars } from './PlayingBars';

interface SongRowProps {
  song: Song;
  isActive: boolean;
  isPlaying: boolean;
  showTrackNumber?: boolean;
  onPress: () => void;
  onMore: () => void;
}

export function SongRow({ song, isActive, isPlaying, showTrackNumber = false, onPress, onMore }: SongRowProps) {
  const codec = formatCodec(song.mimeType, song.path);

  return (
    <div
      className="group flex items-center gap-3 px-4 py-2.5 active:scale-[0.99] transition-transform cursor-pointer rounded-xl"
      onClick={onPress}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onPress();
        }
      }}
    >
      {showTrackNumber ? (
        <div className="w-7 text-center shrink-0">
          {isActive ? (
            <div className="flex justify-center">
              <PlayingBars isPlaying={isPlaying} />
            </div>
          ) : (
            <span className="text-sm tabular-nums" style={{ color: 'var(--kanso-text-tertiary)' }}>
              {song.trackNumber || '–'}
            </span>
          )}
        </div>
      ) : (
        <div className="relative shrink-0">
          <Artwork src={song.artworkUrl} alt={song.album} className="w-12 h-12" rounded="rounded-xl" />
          {isActive && (
            <div className="absolute inset-0 rounded-xl bg-black/45 flex items-center justify-center">
              <PlayingBars isPlaying={isPlaying} />
            </div>
          )}
        </div>
      )}

      <div className="min-w-0 flex-1">
        <div
          className="text-[15px] font-medium truncate leading-snug"
          style={{ color: isActive ? 'var(--kanso-accent)' : 'var(--kanso-text-primary)' }}
        >
          {song.title}
        </div>
        <div className="flex items-center gap-1.5 text-[13px] truncate" style={{ color: 'var(--kanso-text-secondary)' }}>
          <span className="truncate">{song.artist}</span>
          <span style={{ color: 'var(--kanso-text-tertiary)' }}>·</span>
          <span className="text-[11px] font-medium shrink-0" style={{ color: 'var(--kanso-text-tertiary)' }}>
            {codec}
          </span>
        </div>
      </div>

      <span className="text-[12px] tabular-nums shrink-0" style={{ color: 'var(--kanso-text-tertiary)' }}>
        {formatDuration(song.durationMs)}
      </span>

      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onMore();
        }}
        className="p-1.5 rounded-full hover:bg-white/10 transition-colors shrink-0"
        style={{ color: 'var(--kanso-text-tertiary)' }}
        aria-label={`More options for ${song.title}`}
      >
        <MoreHorizontal className="w-4.5 h-4.5" />
      </button>
    </div>
  );
}
