import { FolderCog, Pause, Play, Search, Settings } from 'lucide-react';
import { useKansoStore } from '../store/useKansoStore';
import { Artwork } from '../components/Artwork';

export function ListenScreen() {
  const {
    songs,
    playback,
    playQueue,
    playPause,
    setActiveTab,
    setOverlay,
    setNowPlayingOpen,
  } = useKansoStore();

  const heroSong = playback.currentSong ?? songs[0] ?? null;
  const isHeroPlaying = Boolean(heroSong && playback.currentSong?.id === heroSong.id && playback.isPlaying);
  const upNext = songs.filter((s) => s.id !== heroSong?.id);

  const handleHeroPlayPause = () => {
    if (!heroSong) return;
    if (playback.currentSong?.id === heroSong.id) {
      void playPause();
    } else {
      void playQueue(
        songs.map((s) => s.id),
        heroSong.id,
        false,
      );
    }
  };

  return (
    <div
      className="pb-6"
      style={{ paddingTop: 'max(14px, env(safe-area-inset-top))' }}
    >
      {/* Header: Listen | Search + Settings */}
      <header className="flex items-center justify-between px-5 pt-2 pb-4">
        <h1 className="text-[24px] font-bold tracking-tight leading-tight">Listen</h1>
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
            onClick={() => setOverlay('settings')}
            className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
            style={{ color: 'var(--kanso-text-secondary)' }}
            aria-label="Settings"
          >
            <Settings className="w-[19px] h-[19px]" strokeWidth={1.8} />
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
            className="mt-5 px-6 py-2.5 rounded-full text-[14px] font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--kanso-text-primary)',
              color: 'var(--kanso-bg)',
            }}
          >
            Choose Folders
          </button>
        </div>
      ) : (
        <div className="px-5 space-y-5">
          {/* Oversized Hero Album Art */}
          {heroSong && (
            <section className="space-y-4">
              <div
                onClick={() => {
                  if (playback.currentSong?.id === heroSong.id) {
                    setNowPlayingOpen(true);
                  } else {
                    void playQueue(
                      songs.map((s) => s.id),
                      heroSong.id,
                      false,
                    );
                    setNowPlayingOpen(true);
                  }
                }}
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') setNowPlayingOpen(true);
                }}
                className="w-full aspect-square rounded-2xl overflow-hidden cursor-pointer active:scale-[0.99] transition-transform"
                style={{ boxShadow: '0 18px 44px rgba(0,0,0,0.38)' }}
              >
                <Artwork src={heroSong.artworkUrl} alt={heroSong.album} className="w-full h-full" rounded="rounded-2xl" />
              </div>

              {/* Title / Artist + Solid Circular Play/Pause */}
              <div className="flex items-center justify-between gap-4 pt-1">
                <div
                  className="min-w-0 flex-1 cursor-pointer"
                  onClick={() => setNowPlayingOpen(true)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') setNowPlayingOpen(true);
                  }}
                >
                  <div className="text-[20px] font-bold tracking-tight truncate leading-tight">
                    {heroSong.title}
                  </div>
                  <div className="text-[14px] truncate mt-0.5" style={{ color: 'var(--kanso-text-secondary)' }}>
                    {heroSong.artist}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleHeroPlayPause}
                  className="w-12 h-12 rounded-full flex items-center justify-center shrink-0 active:scale-95 transition-transform cursor-pointer"
                  style={{
                    backgroundColor: 'var(--kanso-text-primary)',
                    color: 'var(--kanso-bg)',
                  }}
                  aria-label={isHeroPlaying ? 'Pause' : 'Play'}
                >
                  {isHeroPlaying ? (
                    <Pause className="w-5 h-5 fill-current" />
                  ) : (
                    <Play className="w-5 h-5 fill-current ml-0.5" />
                  )}
                </button>
              </div>
            </section>
          )}

          {/* Up next hairline list */}
          {upNext.length > 0 && (
            <section className="pt-2">
              <div className="flex items-baseline justify-between mb-2">
                <h2 className="text-[13.5px] font-medium" style={{ color: 'var(--kanso-text-secondary)' }}>
                  Up next
                </h2>
                <span className="text-[12px] tabular-nums" style={{ color: 'var(--kanso-text-tertiary)' }}>
                  {upNext.length} {upNext.length === 1 ? 'track' : 'tracks'}
                </span>
              </div>
              <div className="border-t" style={{ borderColor: 'var(--kanso-hairline)' }}>
                {upNext.map((song) => (
                  <button
                    key={song.id}
                    type="button"
                    onClick={() =>
                      void playQueue(
                        songs.map((s) => s.id),
                        song.id,
                        false,
                      )
                    }
                    className="w-full flex items-center gap-3 py-3 border-b text-left active:bg-white/5 transition-colors cursor-pointer"
                    style={{ borderColor: 'var(--kanso-hairline)' }}
                  >
                    <Artwork src={song.artworkUrl} alt={song.album} className="w-11 h-11" rounded="rounded-lg" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[14.5px] font-semibold truncate">{song.title}</div>
                      <div className="text-[12.5px] truncate" style={{ color: 'var(--kanso-text-secondary)' }}>
                        {song.artist}
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
