import { FolderCog, Heart, Play, Settings2, Shuffle, SlidersHorizontal } from 'lucide-react';
import { useKansoStore } from '../store/useKansoStore';
import { formatQuality, isHiRes } from '../utils/format';
import { Artwork } from '../components/Artwork';
import { QualityPill } from '../components/QualityPill';
import { SongRow } from '../components/SongRow';

export function ListenScreen() {
  const {
    songs,
    albums,
    playback,
    playQueue,
    setOverlay,
    setContextSong,
    setNowPlayingOpen,
    profiles,
    activeProfileId,
  } = useKansoStore();

  const heroSong = playback.currentSong ?? songs[0] ?? null;
  const favorites = songs.filter((s) => s.isFavorite);
  const quickPicks = songs.slice(0, 5);
  const activeProfile = profiles.find((p) => p.id === activeProfileId) ?? null;

  const handlePlayAll = (shuffle = false) => {
    if (!songs.length) return;
    const startId = shuffle ? songs[Math.floor(Math.random() * songs.length)].id : songs[0].id;
    void playQueue(
      songs.map((s) => s.id),
      startId,
      shuffle,
    );
  };

  return (
    <div
      className="pb-6"
      style={{ paddingTop: 'max(16px, env(safe-area-inset-top))' }}
    >
      {/* Large header */}
      <header className="flex items-center justify-between px-5 pt-2 pb-4">
        <div>
          <h1 className="text-[30px] font-bold tracking-tight leading-tight">Listen Now</h1>
          {activeProfile && (
            <button
              type="button"
              onClick={() => setOverlay('eq')}
              className="text-[12px] font-medium mt-0.5 flex items-center gap-1.5 cursor-pointer"
              style={{ color: 'var(--kanso-text-secondary)' }}
            >
              <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: 'var(--kanso-accent)' }} />
              {activeProfile.name} · {activeProfile.gearType.replace('_', ' ')}
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOverlay('eq')}
            className="w-9 h-9 rounded-full flex items-center justify-center border active:scale-95 transition-transform cursor-pointer"
            style={{
              backgroundColor: 'var(--kanso-card)',
              borderColor: 'var(--kanso-hairline)',
              color: 'var(--kanso-text-primary)',
            }}
            aria-label="Equalizer and Listening Profiles"
          >
            <SlidersHorizontal className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setOverlay('settings')}
            className="w-9 h-9 rounded-full flex items-center justify-center border active:scale-95 transition-transform cursor-pointer"
            style={{
              backgroundColor: 'var(--kanso-card)',
              borderColor: 'var(--kanso-hairline)',
              color: 'var(--kanso-text-primary)',
            }}
            aria-label="Settings"
          >
            <Settings2 className="w-4 h-4" />
          </button>
        </div>
      </header>

      {songs.length === 0 ? (
        <div className="px-5 py-16 text-center">
          <div
            className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center border mb-4"
            style={{ backgroundColor: 'var(--kanso-card)', borderColor: 'var(--kanso-hairline)' }}
          >
            <FolderCog className="w-7 h-7" style={{ color: 'var(--kanso-text-tertiary)' }} />
          </div>
          <h2 className="text-[18px] font-semibold">No tracks in allowed folders</h2>
          <p className="text-[14px] mt-1.5 max-w-xs mx-auto" style={{ color: 'var(--kanso-text-secondary)' }}>
            Enable one or more folders to build your offline listening library.
          </p>
          <button
            type="button"
            onClick={() => setOverlay('folders')}
            className="mt-5 px-6 py-2.5 rounded-full text-[14px] font-semibold text-white cursor-pointer"
            style={{ backgroundColor: 'var(--kanso-accent)' }}
          >
            Choose Folders
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Hero Continue Listening Card */}
          {heroSong && (
            <section className="px-5">
              <div
                onClick={() => {
                  if (playback.currentSong?.id === heroSong.id) {
                    setNowPlayingOpen(true);
                  } else {
                    void playQueue(
                      songs.map((s) => s.id),
                      heroSong.id,
                    );
                  }
                }}
                className="relative overflow-hidden rounded-[26px] border p-4 cursor-pointer active:scale-[0.985] transition-transform"
                style={{
                  background: `linear-gradient(135deg, color-mix(in srgb, ${heroSong.accentHex ?? '#FA3C5A'} 24%, var(--kanso-card)) 0%, var(--kanso-card) 75%)`,
                  borderColor: 'var(--kanso-hairline)',
                  boxShadow: 'var(--kanso-shadow)',
                }}
              >
                <div className="flex items-center gap-4">
                  <Artwork src={heroSong.artworkUrl} alt={heroSong.album} className="w-24 h-24" rounded="rounded-2xl" />
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--kanso-text-tertiary)' }}>
                      {playback.isPlaying && playback.currentSong?.id === heroSong.id ? 'Now Playing' : 'Continue Listening'}
                    </div>
                    <h2 className="text-[19px] font-bold tracking-tight truncate mt-1">{heroSong.title}</h2>
                    <p className="text-[14px] truncate" style={{ color: 'var(--kanso-text-secondary)' }}>
                      {heroSong.artist}
                    </p>
                    <div className="mt-2.5">
                      <QualityPill label={formatQuality(heroSong)} hiRes={isHiRes(heroSong)} />
                    </div>
                  </div>
                </div>
              </div>

              {/* Play / Shuffle capsule pair */}
              <div className="grid grid-cols-2 gap-3 mt-3.5">
                <button
                  type="button"
                  onClick={() => handlePlayAll(false)}
                  className="flex items-center justify-center gap-2 py-3 rounded-full text-[14px] font-semibold text-white active:scale-[0.97] transition-transform cursor-pointer"
                  style={{ backgroundColor: 'var(--kanso-accent)' }}
                >
                  <Play className="w-4 h-4 fill-current" />
                  Play
                </button>
                <button
                  type="button"
                  onClick={() => handlePlayAll(true)}
                  className="flex items-center justify-center gap-2 py-3 rounded-full text-[14px] font-semibold border active:scale-[0.97] transition-transform cursor-pointer"
                  style={{
                    backgroundColor: 'var(--kanso-card)',
                    borderColor: 'var(--kanso-hairline)',
                    color: 'var(--kanso-text-primary)',
                  }}
                >
                  <Shuffle className="w-4 h-4" />
                  Shuffle
                </button>
              </div>
            </section>
          )}

          {/* Recently Added horizontal shelf */}
          <section>
            <h2 className="text-[19px] font-bold tracking-tight px-5 mb-3">Recently Added</h2>
            <div className="flex gap-3.5 overflow-x-auto no-scrollbar px-5">
              {albums.map((album) => (
                <button
                  key={album.id}
                  type="button"
                  onClick={() => {
                    const albumSongs = songs.filter((s) => s.albumId === album.id).sort((a, b) => a.trackNumber - b.trackNumber);
                    if (albumSongs.length) {
                      void playQueue(
                        albumSongs.map((s) => s.id),
                        albumSongs[0].id,
                      );
                    }
                  }}
                  className="w-36 shrink-0 text-left group cursor-pointer active:scale-[0.97] transition-transform"
                >
                  <Artwork src={album.artworkUrl} alt={album.title} className="w-36 h-36" rounded="rounded-2xl" />
                  <div className="text-[13.5px] font-semibold truncate mt-2">{album.title}</div>
                  <div className="text-[12px] truncate" style={{ color: 'var(--kanso-text-secondary)' }}>
                    {album.artist}
                  </div>
                </button>
              ))}
            </div>
          </section>

          {/* Favorites strip */}
          {favorites.length > 0 && (
            <section className="px-5">
              <div className="flex items-center gap-2 mb-3">
                <Heart className="w-4 h-4 fill-current" style={{ color: 'var(--kanso-accent)' }} />
                <h2 className="text-[19px] font-bold tracking-tight">Favorites</h2>
              </div>
              <div className="flex gap-2.5 overflow-x-auto no-scrollbar -mx-5 px-5">
                {favorites.map((song) => (
                  <button
                    key={song.id}
                    type="button"
                    onClick={() =>
                      void playQueue(
                        favorites.map((f) => f.id),
                        song.id,
                      )
                    }
                    className="flex items-center gap-2.5 pl-1.5 pr-4 py-1.5 rounded-full border shrink-0 active:scale-[0.97] transition-transform cursor-pointer"
                    style={{
                      backgroundColor: 'var(--kanso-card)',
                      borderColor: 'var(--kanso-hairline)',
                    }}
                  >
                    <Artwork src={song.artworkUrl} alt={song.album} className="w-8 h-8" rounded="rounded-full" />
                    <div className="text-left">
                      <div className="text-[13px] font-medium whitespace-nowrap">{song.title}</div>
                      <div className="text-[11px] whitespace-nowrap" style={{ color: 'var(--kanso-text-tertiary)' }}>
                        {song.artist}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* Quick Picks */}
          <section>
            <h2 className="text-[19px] font-bold tracking-tight px-5 mb-1">Quick Picks</h2>
            <div>
              {quickPicks.map((song) => (
                <SongRow
                  key={song.id}
                  song={song}
                  isActive={playback.currentSong?.id === song.id}
                  isPlaying={playback.isPlaying && playback.currentSong?.id === song.id}
                  onPress={() =>
                    void playQueue(
                      songs.map((s) => s.id),
                      song.id,
                    )
                  }
                  onMore={() => setContextSong(song)}
                />
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
