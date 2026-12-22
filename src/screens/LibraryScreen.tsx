import { useState } from 'react';
import { ChevronLeft, Folder, Search, Shuffle, SlidersHorizontal } from 'lucide-react';
import { useKansoStore } from '../store/useKansoStore';
import type { Album, Artist, MusicFolder } from '../plugins/kanso-audio';
import { Artwork } from '../components/Artwork';
import { PlayingBars } from '../components/PlayingBars';
import { formatDuration } from '../utils/format';

type LibraryTab = 'songs' | 'albums' | 'artists' | 'folders' | 'favorites';

type DetailView =
  | null
  | { type: 'album'; album: Album }
  | { type: 'artist'; artist: Artist }
  | { type: 'folder'; folder: MusicFolder };

const TABS: Array<{ id: LibraryTab; label: string }> = [
  { id: 'songs', label: 'Songs' },
  { id: 'albums', label: 'Albums' },
  { id: 'artists', label: 'Artists' },
  { id: 'folders', label: 'Folders' },
  { id: 'favorites', label: 'Favorites' },
];

export function LibraryScreen() {
  const {
    songs,
    albums,
    artists,
    folders,
    playback,
    playQueue,
    setActiveTab,
    setOverlay,
  } = useKansoStore();

  const [tab, setTab] = useState<LibraryTab>('songs');
  const [detail, setDetail] = useState<DetailView>(null);

  const favorites = songs.filter((s) => s.isFavorite);

  const renderTrackList = (list: typeof songs) => (
    <div className="border-t" style={{ borderColor: 'var(--kanso-hairline)' }}>
      {list.map((song) => {
        const isCurrent = playback.currentSong?.id === song.id;
        return (
          <button
            key={song.id}
            type="button"
            onClick={() =>
              void playQueue(
                list.map((s) => s.id),
                song.id,
                false,
              )
            }
            className="w-full flex items-center gap-3 py-3 border-b text-left active:bg-white/5 transition-colors cursor-pointer"
            style={{ borderColor: 'var(--kanso-hairline)' }}
          >
            <Artwork src={song.artworkUrl} alt={song.album} className="w-11 h-11" rounded="rounded-lg" />
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-1.5">
                <span
                  className="text-[14.5px] font-semibold truncate"
                  style={{ color: isCurrent ? 'var(--kanso-text-primary)' : 'var(--kanso-text-primary)' }}
                >
                  {song.title}
                </span>
                {isCurrent && <PlayingBars isPlaying={playback.isPlaying} />}
              </div>
              <div className="text-[12.5px] truncate mt-0.5" style={{ color: 'var(--kanso-text-secondary)' }}>
                {song.artist} · {song.album}
              </div>
            </div>
            <span className="text-[12px] tabular-nums shrink-0 pl-2" style={{ color: 'var(--kanso-text-tertiary)' }}>
              {formatDuration(song.durationMs)}
            </span>
          </button>
        );
      })}
    </div>
  );

  if (detail) {
    const list =
      detail.type === 'album'
        ? songs.filter((s) => s.albumId === detail.album.id).sort((a, b) => a.trackNumber - b.trackNumber)
        : detail.type === 'artist'
          ? songs.filter((s) => s.artistId === detail.artist.id)
          : songs.filter((s) => s.path.startsWith(detail.folder.path));

    const title =
      detail.type === 'album'
        ? detail.album.title
        : detail.type === 'artist'
          ? detail.artist.name
          : detail.folder.name;

    return (
      <div className="pb-6 px-5" style={{ paddingTop: 'max(14px, env(safe-area-inset-top))' }}>
        <header className="flex items-center gap-1 -mx-2 pt-2 pb-4">
          <button
            type="button"
            onClick={() => setDetail(null)}
            className="p-2 rounded-full cursor-pointer"
            style={{ color: 'var(--kanso-text-primary)' }}
            aria-label="Back"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
          <h1 className="text-[20px] font-bold tracking-tight truncate">{title}</h1>
        </header>

        <div className="flex items-center justify-between mb-3">
          <span className="text-[12.5px] tabular-nums" style={{ color: 'var(--kanso-text-tertiary)' }}>
            {list.length} {list.length === 1 ? 'song' : 'songs'}
          </span>
          {list.length > 0 && (
            <button
              type="button"
              onClick={() =>
                void playQueue(
                  list.map((s) => s.id),
                  list[Math.floor(Math.random() * list.length)].id,
                  true,
                )
              }
              className="flex items-center gap-1.5 text-[13px] font-semibold cursor-pointer"
              style={{ color: 'var(--kanso-text-primary)' }}
            >
              <Shuffle className="w-3.5 h-3.5" />
              Shuffle
            </button>
          )}
        </div>

        {renderTrackList(list)}
      </div>
    );
  }

  return (
    <div className="pb-6" style={{ paddingTop: 'max(14px, env(safe-area-inset-top))' }}>
      {/* Header: Library | Search + Filter/Folders */}
      <header className="flex items-center justify-between px-5 pt-2 pb-2">
        <h1 className="text-[24px] font-bold tracking-tight leading-tight">Library</h1>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('search')}
            className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
            style={{ color: 'var(--kanso-text-secondary)' }}
            aria-label="Search"
          >
            <Search className="w-[19px] h-[19px]" strokeWidth={1.8} />
          </button>
          <button
            type="button"
            onClick={() => setOverlay('folders')}
            className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
            style={{ color: 'var(--kanso-text-secondary)' }}
            aria-label="Music folders"
          >
            <SlidersHorizontal className="w-[19px] h-[19px]" strokeWidth={1.8} />
          </button>
        </div>
      </header>

      {/* Underline text tabs */}
      <div
        className="flex items-center gap-5 px-5 overflow-x-auto no-scrollbar border-b"
        style={{ borderColor: 'var(--kanso-hairline)' }}
      >
        {TABS.map((t) => {
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className="py-2.5 text-[13.5px] whitespace-nowrap relative cursor-pointer transition-colors"
              style={{
                fontWeight: active ? 600 : 500,
                color: active ? 'var(--kanso-text-primary)' : 'var(--kanso-text-tertiary)',
              }}
            >
              {t.label}
              {active && (
                <span
                  className="absolute bottom-0 left-0 right-0 h-[2px] rounded-full"
                  style={{ backgroundColor: 'var(--kanso-text-primary)' }}
                />
              )}
            </button>
          );
        })}
      </div>

      <div className="px-5 pt-4">
        {tab === 'songs' && (
          <>
            <div className="flex items-center justify-between mb-2">
              <span className="text-[12.5px] tabular-nums" style={{ color: 'var(--kanso-text-tertiary)' }}>
                {songs.length} {songs.length === 1 ? 'song' : 'songs'}
              </span>
              {songs.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    void playQueue(
                      songs.map((s) => s.id),
                      songs[Math.floor(Math.random() * songs.length)].id,
                      true,
                    )
                  }
                  className="flex items-center gap-1.5 text-[13px] font-semibold cursor-pointer"
                  style={{ color: 'var(--kanso-text-primary)' }}
                >
                  <Shuffle className="w-3.5 h-3.5" />
                  Shuffle
                </button>
              )}
            </div>
            {renderTrackList(songs)}
          </>
        )}

        {tab === 'albums' && (
          <div className="grid grid-cols-2 gap-4">
            {albums.map((album) => (
              <button
                key={album.id}
                type="button"
                onClick={() => setDetail({ type: 'album', album })}
                className="text-left active:scale-[0.98] transition-transform cursor-pointer"
              >
                <Artwork src={album.artworkUrl} alt={album.title} className="w-full aspect-square" rounded="rounded-xl" />
                <div className="text-[14px] font-semibold truncate mt-2">{album.title}</div>
                <div className="text-[12.5px] truncate" style={{ color: 'var(--kanso-text-secondary)' }}>
                  {album.artist}
                </div>
              </button>
            ))}
          </div>
        )}

        {tab === 'artists' && (
          <div className="border-t" style={{ borderColor: 'var(--kanso-hairline)' }}>
            {artists.map((artist) => (
              <button
                key={artist.id}
                type="button"
                onClick={() => setDetail({ type: 'artist', artist })}
                className="w-full flex items-center justify-between py-3.5 border-b text-left active:bg-white/5 cursor-pointer"
                style={{ borderColor: 'var(--kanso-hairline)' }}
              >
                <span className="text-[15px] font-medium truncate">{artist.name}</span>
                <span className="text-[12px] tabular-nums" style={{ color: 'var(--kanso-text-tertiary)' }}>
                  {artist.songCount}
                </span>
              </button>
            ))}
          </div>
        )}

        {tab === 'folders' && (
          <div className="border-t" style={{ borderColor: 'var(--kanso-hairline)' }}>
            {folders.map((folder) => (
              <button
                key={folder.path}
                type="button"
                onClick={() => setDetail({ type: 'folder', folder })}
                className="w-full flex items-center gap-3 py-3.5 border-b text-left active:bg-white/5 cursor-pointer"
                style={{ borderColor: 'var(--kanso-hairline)' }}
              >
                <Folder className="w-4.5 h-4.5 shrink-0" style={{ color: 'var(--kanso-text-secondary)' }} />
                <span className="text-[15px] font-medium truncate flex-1">{folder.name}</span>
                <span className="text-[12px] tabular-nums" style={{ color: 'var(--kanso-text-tertiary)' }}>
                  {folder.songCount}
                </span>
              </button>
            ))}
          </div>
        )}

        {tab === 'favorites' &&
          (favorites.length > 0 ? (
            renderTrackList(favorites)
          ) : (
            <div className="py-16 text-center text-[14px]" style={{ color: 'var(--kanso-text-tertiary)' }}>
              No favorite tracks yet.
            </div>
          ))}
      </div>
    </div>
  );
}
