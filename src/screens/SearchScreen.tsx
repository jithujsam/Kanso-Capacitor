import { useMemo, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useKansoStore } from '../store/useKansoStore';
import { Artwork } from '../components/Artwork';
import { SongRow } from '../components/SongRow';

export function SearchScreen() {
  const { songs, albums, artists, playback, playQueue, setContextSong } = useKansoStore();
  const [query, setQuery] = useState('');

  const q = query.trim().toLowerCase();

  const results = useMemo(() => {
    if (!q) return { songs: [], albums: [], artists: [] };
    return {
      songs: songs.filter(
        (s) =>
          s.title.toLowerCase().includes(q) ||
          s.artist.toLowerCase().includes(q) ||
          s.album.toLowerCase().includes(q),
      ),
      albums: albums.filter((a) => a.title.toLowerCase().includes(q) || a.artist.toLowerCase().includes(q)),
      artists: artists.filter((a) => a.name.toLowerCase().includes(q)),
    };
  }, [q, songs, albums, artists]);

  const hasResults = results.songs.length + results.albums.length + results.artists.length > 0;

  return (
    <div className="pb-6" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
      <header className="px-5 pt-2 pb-3">
        <h1 className="text-[30px] font-bold tracking-tight leading-tight">Search</h1>

        <div
          className="mt-3.5 flex items-center gap-2.5 px-3.5 py-2.5 rounded-2xl border"
          style={{
            backgroundColor: 'var(--kanso-card)',
            borderColor: 'var(--kanso-hairline)',
          }}
        >
          <Search className="w-4.5 h-4.5 shrink-0" style={{ color: 'var(--kanso-text-tertiary)' }} />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Songs, albums, artists"
            className="w-full bg-transparent outline-none text-[15px]"
            style={{ color: 'var(--kanso-text-primary)' }}
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="p-0.5 rounded-full"
              style={{ color: 'var(--kanso-text-tertiary)' }}
              aria-label="Clear search"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {!q ? (
        <div className="px-5 py-12 text-center">
          <p className="text-[14px]" style={{ color: 'var(--kanso-text-secondary)' }}>
            Search instantly across your offline library.
          </p>
          <p className="text-[12px] mt-1.5" style={{ color: 'var(--kanso-text-tertiary)' }}>
            Results are scoped to your allowed folders.
          </p>
        </div>
      ) : !hasResults ? (
        <div className="px-5 py-16 text-center text-[14px]" style={{ color: 'var(--kanso-text-secondary)' }}>
          No local matches for “{query}”
        </div>
      ) : (
        <div className="space-y-6 pt-2">
          {results.albums.length > 0 && (
            <section className="px-5">
              <h2 className="text-[15px] font-semibold mb-2.5" style={{ color: 'var(--kanso-text-secondary)' }}>
                Albums
              </h2>
              <div className="grid grid-cols-2 gap-3">
                {results.albums.map((album) => (
                  <button
                    key={album.id}
                    type="button"
                    onClick={() => {
                      const albumSongs = songs.filter((s) => s.albumId === album.id);
                      if (albumSongs.length) {
                        void playQueue(
                          albumSongs.map((s) => s.id),
                          albumSongs[0].id,
                        );
                      }
                    }}
                    className="flex items-center gap-2.5 p-2 rounded-xl border text-left cursor-pointer"
                    style={{ backgroundColor: 'var(--kanso-card)', borderColor: 'var(--kanso-hairline)' }}
                  >
                    <Artwork src={album.artworkUrl} alt={album.title} className="w-11 h-11" rounded="rounded-lg" />
                    <div className="min-w-0">
                      <div className="text-[13.5px] font-semibold truncate">{album.title}</div>
                      <div className="text-[12px] truncate" style={{ color: 'var(--kanso-text-secondary)' }}>
                        {album.artist}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {results.songs.length > 0 && (
            <section>
              <h2 className="text-[15px] font-semibold px-5 mb-1" style={{ color: 'var(--kanso-text-secondary)' }}>
                Songs
              </h2>
              {results.songs.map((song) => (
                <SongRow
                  key={song.id}
                  song={song}
                  isActive={playback.currentSong?.id === song.id}
                  isPlaying={playback.isPlaying && playback.currentSong?.id === song.id}
                  onPress={() =>
                    void playQueue(
                      results.songs.map((s) => s.id),
                      song.id,
                    )
                  }
                  onMore={() => setContextSong(song)}
                />
              ))}
            </section>
          )}
        </div>
      )}
    </div>
  );
}
