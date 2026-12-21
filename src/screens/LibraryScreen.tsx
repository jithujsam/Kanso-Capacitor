import { useState } from 'react';
import { ChevronLeft, ChevronRight, Disc3, Folder, Heart, Music, Play, Users } from 'lucide-react';
import { useKansoStore } from '../store/useKansoStore';
import type { Album, Artist, MusicFolder } from '../plugins/kanso-audio';
import { Artwork } from '../components/Artwork';
import { SongRow } from '../components/SongRow';

type LibraryView =
  | { type: 'root' }
  | { type: 'songs' }
  | { type: 'albums' }
  | { type: 'album'; album: Album }
  | { type: 'artists' }
  | { type: 'artist'; artist: Artist }
  | { type: 'folders' }
  | { type: 'folder'; folder: MusicFolder }
  | { type: 'favorites' };

export function LibraryScreen() {
  const { songs, albums, artists, folders, playback, playQueue, setContextSong, setOverlay, selectedFoldersOnly } =
    useKansoStore();
  const [view, setView] = useState<LibraryView>({ type: 'root' });
  const [sortBy, setSortBy] = useState<'title' | 'recent'>('recent');

  const favorites = songs.filter((s) => s.isFavorite);

  const goBack = () => {
    if (view.type === 'album') setView({ type: 'albums' });
    else if (view.type === 'artist') setView({ type: 'artists' });
    else if (view.type === 'folder') setView({ type: 'folders' });
    else setView({ type: 'root' });
  };

  if (view.type === 'root') {
    const menuItems = [
      { label: 'Songs', count: songs.length, icon: Music, onClick: () => setView({ type: 'songs' }) },
      { label: 'Albums', count: albums.length, icon: Disc3, onClick: () => setView({ type: 'albums' }) },
      { label: 'Artists', count: artists.length, icon: Users, onClick: () => setView({ type: 'artists' }) },
      { label: 'Folders', count: folders.length, icon: Folder, onClick: () => setView({ type: 'folders' }) },
      { label: 'Favorites', count: favorites.length, icon: Heart, onClick: () => setView({ type: 'favorites' }) },
    ];

    return (
      <div className="pb-6" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
        <header className="flex items-end justify-between px-5 pt-2 pb-4">
          <h1 className="text-[30px] font-bold tracking-tight leading-tight">Library</h1>
          <button
            type="button"
            onClick={() => setOverlay('folders')}
            className="text-[12px] font-medium px-3 py-1.5 rounded-full border cursor-pointer"
            style={{
              backgroundColor: 'var(--kanso-card)',
              borderColor: 'var(--kanso-hairline)',
              color: selectedFoldersOnly ? 'var(--kanso-accent)' : 'var(--kanso-text-secondary)',
            }}
          >
            {selectedFoldersOnly ? 'Allowlist Active' : 'All Folders'}
          </button>
        </header>

        <div className="px-5">
          <div className="rounded-2xl overflow-hidden border" style={{ backgroundColor: 'var(--kanso-card)', borderColor: 'var(--kanso-hairline)' }}>
            {menuItems.map(({ label, count, icon: Icon, onClick }, idx) => (
              <button
                key={label}
                type="button"
                onClick={onClick}
                className="w-full flex items-center gap-3.5 px-4 py-3.5 active:bg-white/5 transition-colors cursor-pointer"
                style={{
                  borderTop: idx > 0 ? '1px solid var(--kanso-hairline)' : 'none',
                }}
              >
                <Icon className="w-5 h-5" style={{ color: 'var(--kanso-accent)' }} strokeWidth={1.9} />
                <span className="text-[16px] font-medium flex-1 text-left">{label}</span>
                <span className="text-[13px] tabular-nums mr-1" style={{ color: 'var(--kanso-text-tertiary)' }}>
                  {count}
                </span>
                <ChevronRight className="w-4 h-4" style={{ color: 'var(--kanso-text-tertiary)' }} />
              </button>
            ))}
          </div>
        </div>

        <section className="mt-7 px-5">
          <h2 className="text-[19px] font-bold tracking-tight mb-3">Recently Added</h2>
          <div className="grid grid-cols-2 gap-3.5">
            {albums.map((album) => (
              <button
                key={album.id}
                type="button"
                onClick={() => setView({ type: 'album', album })}
                className="text-left active:scale-[0.98] transition-transform cursor-pointer"
              >
                <Artwork src={album.artworkUrl} alt={album.title} className="w-full aspect-square" rounded="rounded-2xl" />
                <div className="text-[14px] font-semibold truncate mt-2">{album.title}</div>
                <div className="text-[12.5px] truncate" style={{ color: 'var(--kanso-text-secondary)' }}>
                  {album.artist}
                </div>
              </button>
            ))}
          </div>
        </section>
      </div>
    );
  }

  const titleMap: Record<Exclude<LibraryView['type'], 'root'>, string> = {
    songs: 'Songs',
    albums: 'Albums',
    album: view.type === 'album' ? view.album.title : '',
    artists: 'Artists',
    artist: view.type === 'artist' ? view.artist.name : '',
    folders: 'Folders',
    folder: view.type === 'folder' ? view.folder.name : '',
    favorites: 'Favorites',
  };

  const renderBody = () => {
    if (view.type === 'songs') {
      const sorted = [...songs].sort((a, b) =>
        sortBy === 'title' ? a.title.localeCompare(b.title) : b.dateAdded - a.dateAdded,
      );
      return (
        <div>
          <div className="flex items-center justify-end gap-2 px-5 pb-2">
            {(['recent', 'title'] as const).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setSortBy(key)}
                className="text-[12px] font-medium px-3 py-1 rounded-full border cursor-pointer"
                style={{
                  backgroundColor: sortBy === key ? 'var(--kanso-accent-soft)' : 'transparent',
                  borderColor: sortBy === key ? 'transparent' : 'var(--kanso-hairline)',
                  color: sortBy === key ? 'var(--kanso-accent)' : 'var(--kanso-text-secondary)',
                }}
              >
                {key === 'recent' ? 'Recent' : 'A–Z'}
              </button>
            ))}
          </div>
          {sorted.map((song) => (
            <SongRow
              key={song.id}
              song={song}
              isActive={playback.currentSong?.id === song.id}
              isPlaying={playback.isPlaying && playback.currentSong?.id === song.id}
              onPress={() =>
                void playQueue(
                  sorted.map((s) => s.id),
                  song.id,
                )
              }
              onMore={() => setContextSong(song)}
            />
          ))}
        </div>
      );
    }

    if (view.type === 'albums') {
      return (
        <div className="grid grid-cols-2 gap-3.5 px-5 pt-2">
          {albums.map((album) => (
            <button
              key={album.id}
              type="button"
              onClick={() => setView({ type: 'album', album })}
              className="text-left active:scale-[0.98] transition-transform cursor-pointer"
            >
              <Artwork src={album.artworkUrl} alt={album.title} className="w-full aspect-square" rounded="rounded-2xl" />
              <div className="text-[14px] font-semibold truncate mt-2">{album.title}</div>
              <div className="text-[12.5px] truncate" style={{ color: 'var(--kanso-text-secondary)' }}>
                {album.artist} · {album.year}
              </div>
            </button>
          ))}
        </div>
      );
    }

    if (view.type === 'album') {
      const albumSongs = songs
        .filter((s) => s.albumId === view.album.id)
        .sort((a, b) => a.trackNumber - b.trackNumber);
      return (
        <div>
          <div className="px-5 pt-2 pb-5 flex flex-col items-center text-center">
            <Artwork src={view.album.artworkUrl} alt={view.album.title} className="w-48 h-48" rounded="rounded-3xl" />
            <h2 className="text-[22px] font-bold tracking-tight mt-4">{view.album.title}</h2>
            <p className="text-[14px] mt-0.5" style={{ color: 'var(--kanso-text-secondary)' }}>
              {view.album.artist} · {view.album.year}
            </p>
            <button
              type="button"
              onClick={() =>
                albumSongs.length &&
                void playQueue(
                  albumSongs.map((s) => s.id),
                  albumSongs[0].id,
                )
              }
              className="mt-4 px-7 py-2.5 rounded-full text-[14px] font-semibold text-white flex items-center gap-2 cursor-pointer"
              style={{ backgroundColor: 'var(--kanso-accent)' }}
            >
              <Play className="w-4 h-4 fill-current" />
              Play Album
            </button>
          </div>
          {albumSongs.map((song) => (
            <SongRow
              key={song.id}
              song={song}
              showTrackNumber
              isActive={playback.currentSong?.id === song.id}
              isPlaying={playback.isPlaying && playback.currentSong?.id === song.id}
              onPress={() =>
                void playQueue(
                  albumSongs.map((s) => s.id),
                  song.id,
                )
              }
              onMore={() => setContextSong(song)}
            />
          ))}
        </div>
      );
    }

    if (view.type === 'artists') {
      return (
        <div className="px-5 space-y-2 pt-2">
          {artists.map((artist) => (
            <button
              key={artist.id}
              type="button"
              onClick={() => setView({ type: 'artist', artist })}
              className="w-full flex items-center justify-between px-4 py-3.5 rounded-2xl border cursor-pointer"
              style={{ backgroundColor: 'var(--kanso-card)', borderColor: 'var(--kanso-hairline)' }}
            >
              <div className="text-left">
                <div className="text-[15px] font-semibold">{artist.name}</div>
                <div className="text-[12.5px]" style={{ color: 'var(--kanso-text-secondary)' }}>
                  {artist.songCount} track{artist.songCount === 1 ? '' : 's'}
                </div>
              </div>
              <ChevronRight className="w-4 h-4" style={{ color: 'var(--kanso-text-tertiary)' }} />
            </button>
          ))}
        </div>
      );
    }

    if (view.type === 'artist') {
      const artistSongs = songs.filter((s) => s.artistId === view.artist.id);
      return artistSongs.map((song) => (
        <SongRow
          key={song.id}
          song={song}
          isActive={playback.currentSong?.id === song.id}
          isPlaying={playback.isPlaying && playback.currentSong?.id === song.id}
          onPress={() =>
            void playQueue(
              artistSongs.map((s) => s.id),
              song.id,
            )
          }
          onMore={() => setContextSong(song)}
        />
      ));
    }

    if (view.type === 'folders') {
      return (
        <div className="px-5 space-y-2 pt-2">
          {folders.map((folder) => (
            <button
              key={folder.path}
              type="button"
              onClick={() => setView({ type: 'folder', folder })}
              className="w-full flex items-center gap-3.5 px-4 py-3.5 rounded-2xl border cursor-pointer"
              style={{ backgroundColor: 'var(--kanso-card)', borderColor: 'var(--kanso-hairline)' }}
            >
              <Folder className="w-5 h-5 shrink-0" style={{ color: 'var(--kanso-accent)' }} />
              <div className="min-w-0 flex-1 text-left">
                <div className="text-[15px] font-semibold truncate">{folder.name}</div>
                <div className="text-[11.5px] truncate" style={{ color: 'var(--kanso-text-tertiary)' }}>
                  {folder.path}
                </div>
              </div>
              <span className="text-[12.5px] tabular-nums" style={{ color: 'var(--kanso-text-secondary)' }}>
                {folder.songCount}
              </span>
            </button>
          ))}
        </div>
      );
    }

    if (view.type === 'folder') {
      const folderSongs = songs.filter((s) => s.path.startsWith(`${view.folder.path}/`));
      return folderSongs.map((song) => (
        <SongRow
          key={song.id}
          song={song}
          isActive={playback.currentSong?.id === song.id}
          isPlaying={playback.isPlaying && playback.currentSong?.id === song.id}
          onPress={() =>
            void playQueue(
              folderSongs.map((s) => s.id),
              song.id,
            )
          }
          onMore={() => setContextSong(song)}
        />
      ));
    }

    return favorites.length ? (
      favorites.map((song) => (
        <SongRow
          key={song.id}
          song={song}
          isActive={playback.currentSong?.id === song.id}
          isPlaying={playback.isPlaying && playback.currentSong?.id === song.id}
          onPress={() =>
            void playQueue(
              favorites.map((s) => s.id),
              song.id,
            )
          }
          onMore={() => setContextSong(song)}
        />
      ))
    ) : (
      <div className="text-center py-16 text-[14px]" style={{ color: 'var(--kanso-text-secondary)' }}>
        No favorite tracks yet.
      </div>
    );
  };

  return (
    <div className="pb-6" style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}>
      <header className="flex items-center gap-2 px-3 pt-2 pb-3">
        <button
          type="button"
          onClick={goBack}
          className="p-2 rounded-full flex items-center justify-center cursor-pointer"
          style={{ color: 'var(--kanso-accent)' }}
          aria-label="Back"
        >
          <ChevronLeft className="w-6 h-6" />
        </button>
        <h1 className="text-[22px] font-bold tracking-tight truncate">{titleMap[view.type]}</h1>
      </header>
      {renderBody()}
    </div>
  );
}
