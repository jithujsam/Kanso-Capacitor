import { WebPlugin } from '@capacitor/core';
import type {
  Album,
  Artist,
  AudioOutputDevice,
  AudioOutputMode,
  DirectoryEntry,
  EqualizerState,
  KansoAudioPlugin,
  ListeningGearType,
  ListeningProfile,
  LyricsPayload,
  MusicFolder,
  PlaybackState,
  RepeatMode,
  Song,
} from './definitions';
import { formatQuality } from '../../utils/format';
import { findBestListeningProfile } from '../../utils/profileMatch';

const BAND_FREQUENCIES = [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000];

export const EQ_PRESETS: Record<string, { label: string; bands: number[] }> = {
  flat: { label: 'Flat', bands: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0] },
  warm: { label: 'Warm', bands: [2.5, 2.0, 1.2, 0.4, 0, -0.4, -0.6, 0.2, 0.8, 1.0] },
  reference: { label: 'Reference', bands: [0.5, 0.3, 0, -0.2, 0, 0.2, 0.5, 0.4, 0.2, 0] },
  vocal: { label: 'Vocal', bands: [-1.0, -0.6, -0.2, 0.8, 2.0, 2.6, 2.2, 1.0, 0.2, -0.4] },
  bass: { label: 'Bass Lift', bands: [4.0, 3.4, 2.2, 0.8, 0, 0, 0.2, 0.5, 0.8, 0.6] },
  night: { label: 'Late Night', bands: [1.5, 1.2, 0.6, 0.4, 0.6, 0.8, 0.4, -0.5, -1.2, -1.8] },
};

const NOW = Math.floor(Date.now() / 1000);

const ALL_MOCK_SONGS: Song[] = [
  {
    id: 's1',
    title: 'Harbor Dusk',
    artist: 'Ren Takahashi',
    artistId: 1,
    album: 'Still Waters',
    albumId: 101,
    path: '/storage/emulated/0/Music/FLAC/Still Waters/01 - Harbor Dusk.flac',
    artworkUrl: '/artwork/still_waters.jpg',
    durationMs: 268000,
    isFavorite: true,
    trackNumber: 1,
    year: 2025,
    dateAdded: NOW - 3600,
    mimeType: 'audio/flac',
    bitrateBps: 2840000,
    sampleRateHz: 96000,
    bitDepth: 24,
    accentHex: '#D8756C',
  },
  {
    id: 's2',
    title: 'Paper Lanterns',
    artist: 'Ren Takahashi',
    artistId: 1,
    album: 'Still Waters',
    albumId: 101,
    path: '/storage/emulated/0/Music/FLAC/Still Waters/02 - Paper Lanterns.flac',
    artworkUrl: '/artwork/still_waters.jpg',
    durationMs: 234000,
    isFavorite: false,
    trackNumber: 2,
    year: 2025,
    dateAdded: NOW - 4000,
    mimeType: 'audio/flac',
    bitrateBps: 2610000,
    sampleRateHz: 96000,
    bitDepth: 24,
    accentHex: '#D8756C',
  },
  {
    id: 's3',
    title: 'Nocturne in Brass',
    artist: 'Julian Mercer Quartet',
    artistId: 2,
    album: 'Midnight Bronze',
    albumId: 102,
    path: '/storage/emulated/0/Music/Jazz/Midnight Bronze/01 - Nocturne in Brass.m4a',
    artworkUrl: '/artwork/midnight_bronze.jpg',
    durationMs: 312000,
    isFavorite: true,
    trackNumber: 1,
    year: 2024,
    dateAdded: NOW - 12000,
    mimeType: 'audio/alac',
    bitrateBps: 2310000,
    sampleRateHz: 96000,
    bitDepth: 24,
    accentHex: '#B6895B',
  },
  {
    id: 's4',
    title: 'Velvet Room',
    artist: 'Julian Mercer Quartet',
    artistId: 2,
    album: 'Midnight Bronze',
    albumId: 102,
    path: '/storage/emulated/0/Music/Jazz/Midnight Bronze/02 - Velvet Room.wav',
    artworkUrl: '/artwork/midnight_bronze.jpg',
    durationMs: 289000,
    isFavorite: false,
    trackNumber: 2,
    year: 2024,
    dateAdded: NOW - 13000,
    mimeType: 'audio/wav',
    bitrateBps: 2304000,
    sampleRateHz: 48000,
    bitDepth: 24,
    accentHex: '#B6895B',
  },
  {
    id: 's5',
    title: 'Bamboo Courtyard',
    artist: 'Aoi Mizuno',
    artistId: 3,
    album: 'Kyoto Rain',
    albumId: 103,
    path: '/storage/emulated/0/Music/FLAC/Kyoto Rain/01 - Bamboo Courtyard.flac',
    artworkUrl: '/artwork/kyoto_rain.jpg',
    durationMs: 245000,
    isFavorite: true,
    trackNumber: 1,
    year: 2025,
    dateAdded: NOW - 24000,
    mimeType: 'audio/flac',
    bitrateBps: 1411000,
    sampleRateHz: 44100,
    bitDepth: 16,
    accentHex: '#4C8B84',
  },
  {
    id: 's6',
    title: 'Cedar & Mist',
    artist: 'Aoi Mizuno',
    artistId: 3,
    album: 'Kyoto Rain',
    albumId: 103,
    path: '/storage/emulated/0/Music/FLAC/Kyoto Rain/02 - Cedar & Mist.flac',
    artworkUrl: '/artwork/kyoto_rain.jpg',
    durationMs: 218000,
    isFavorite: false,
    trackNumber: 2,
    year: 2025,
    dateAdded: NOW - 25000,
    mimeType: 'audio/flac',
    bitrateBps: 1620000,
    sampleRateHz: 48000,
    bitDepth: 24,
    accentHex: '#4C8B84',
  },
  {
    id: 's7',
    title: 'First Snow Ridge',
    artist: 'Clara Lindqvist',
    artistId: 4,
    album: 'Alpine Echo',
    albumId: 104,
    path: '/storage/emulated/0/Music/FLAC/Alpine Echo/01 - First Snow Ridge.flac',
    artworkUrl: '/artwork/alpine_echo.jpg',
    durationMs: 304000,
    isFavorite: false,
    trackNumber: 1,
    year: 2026,
    dateAdded: NOW - 86400,
    mimeType: 'audio/flac',
    bitrateBps: 3120000,
    sampleRateHz: 192000,
    bitDepth: 24,
    accentHex: '#6F8BA8',
  },
  {
    id: 's8',
    title: 'Blue Hour Piano',
    artist: 'Clara Lindqvist',
    artistId: 4,
    album: 'Alpine Echo',
    albumId: 104,
    path: '/storage/emulated/0/Music/FLAC/Alpine Echo/02 - Blue Hour Piano.opus',
    artworkUrl: '/artwork/alpine_echo.jpg',
    durationMs: 197000,
    isFavorite: false,
    trackNumber: 2,
    year: 2026,
    dateAdded: NOW - 89000,
    mimeType: 'audio/opus',
    bitrateBps: 256000,
    sampleRateHz: 48000,
    bitDepth: null,
    accentHex: '#6F8BA8',
  },
  // Non-music folders to demonstrate Selected Folders Only allowlist filtering
  {
    id: 'wa1',
    title: 'AUD-20261220-WA0014',
    artist: 'Unknown Artist',
    artistId: 99,
    album: 'WhatsApp Audio',
    albumId: 999,
    path: '/storage/emulated/0/WhatsApp/Media/WhatsApp Audio/AUD-20261220-WA0014.opus',
    artworkUrl: null,
    durationMs: 38000,
    isFavorite: false,
    trackNumber: 0,
    year: 2026,
    dateAdded: NOW - 100000,
    mimeType: 'audio/opus',
    bitrateBps: 32000,
    sampleRateHz: 16000,
    bitDepth: null,
    accentHex: null,
  },
  {
    id: 'cr1',
    title: 'Call_20261219_1432',
    artist: 'Unknown Artist',
    artistId: 99,
    album: 'Call Recordings',
    albumId: 998,
    path: '/storage/emulated/0/Recordings/Call/Call_20261219_1432.m4a',
    artworkUrl: null,
    durationMs: 142000,
    isFavorite: false,
    trackNumber: 0,
    year: 2026,
    dateAdded: NOW - 120000,
    mimeType: 'audio/mp4',
    bitrateBps: 64000,
    sampleRateHz: 44100,
    bitDepth: null,
    accentHex: null,
  },
];

const MOCK_LYRICS: Record<string, LyricsPayload> = {
  s1: {
    plain: null,
    synced: [
      { timeMs: 0, line: 'Quiet tide across the pier' },
      { timeMs: 12000, line: 'Amber clouds dissolve in grey' },
      { timeMs: 26000, line: 'Every echo slows to rest' },
      { timeMs: 42000, line: 'Lantern light begins to sway' },
      { timeMs: 60000, line: 'Keep only what resonates' },
      { timeMs: 82000, line: 'Let the static drift away' },
      { timeMs: 112000, line: 'Still waters hold the sky' },
      { timeMs: 148000, line: 'Evening fades into the blue' },
      { timeMs: 190000, line: 'Soft horizon, clear and true' },
    ],
  },
  s3: {
    plain: null,
    synced: [
      { timeMs: 0, line: '[Instrumental — Brushed Trumpet Intro]' },
      { timeMs: 28000, line: 'Warm brass curls through midnight air' },
      { timeMs: 56000, line: 'Low strings anchor every note' },
      { timeMs: 92000, line: 'Silence waits between the chords' },
      { timeMs: 138000, line: 'Tape hiss turns to golden smoke' },
    ],
  },
  s5: {
    plain: [
      'Rain on cedar eaves',
      'Stone lanterns glow softly',
      'Bamboo leaves bend with the wind',
      'Tea cools beside the open door',
    ],
    synced: null,
  },
};

function dirOf(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx > 0 ? path.slice(0, idx) : '/';
}

function baseName(path: string): string {
  const idx = path.lastIndexOf('/');
  return idx >= 0 ? path.slice(idx + 1) : path;
}

export class KansoAudioWeb extends WebPlugin implements KansoAudioPlugin {
  private audioGranted = false;
  private notificationsGranted = false;
  private selectedFoldersOnly = true;
  private allowedDirs = new Set<string>([
    '/storage/emulated/0/Music/FLAC',
    '/storage/emulated/0/Music/Jazz',
  ]);
  private songs: Song[] = ALL_MOCK_SONGS.map((s) => ({ ...s }));
  private currentSongId: string | null = 's1';
  private queueIds: string[] = ['s1', 's2', 's3', 's5', 's7'];
  private isPlaying = false;
  private positionMs = 46000;
  private isShuffleEnabled = false;
  private repeatMode: RepeatMode = 0;
  private tickTimer: number | null = null;
  private sleepTimerId: number | null = null;

  private audioOutputs: AudioOutputDevice[] = [
    { id: 1, name: 'Phone Speaker', kind: 'PHONE_SPEAKER', isActive: false },
    { id: 2, name: 'Moondrop Blessing 3', kind: 'WIRED', isActive: true },
    { id: 3, name: 'Sony WF-1000XM5', kind: 'BLUETOOTH', isActive: false },
    { id: 4, name: 'FiiO KA15 USB DAC', kind: 'USB', isActive: false },
  ];

  private audioOutputMode: AudioOutputMode = 'DIRECT';
  private eqState: EqualizerState = {
    enabled: true,
    presetName: 'Reference',
    bandFrequenciesHz: BAND_FREQUENCIES,
    bandLevelsDb: [...EQ_PRESETS.reference.bands],
    bassBoostEnabled: false,
    bassBoostStrength: 220,
    virtualizerEnabled: false,
    virtualizerStrength: 180,
    loudnessEnabled: false,
    loudnessGainMb: 120,
  };

  private profiles: ListeningProfile[] = [
    {
      id: 'p-iem',
      name: 'Blessing 3',
      gearType: 'IEM',
      linkedDeviceName: 'Moondrop Blessing 3',
      linkedOutputKind: 'WIRED',
      autoSwitch: true,
      equalizerEnabled: true,
      bandLevelsDb: [0.5, 0.3, 0, -0.2, 0, 0.2, 0.5, 0.4, 0.2, 0],
      bassBoostEnabled: false,
      bassBoostStrength: 200,
      virtualizerEnabled: false,
      virtualizerStrength: 120,
      loudnessEnabled: false,
      loudnessGainMb: 0,
    },
    {
      id: 'p-tws',
      name: 'XM5 Commute',
      gearType: 'TWS',
      linkedDeviceName: 'Sony WF-1000XM5',
      linkedOutputKind: 'BLUETOOTH',
      autoSwitch: true,
      equalizerEnabled: true,
      bandLevelsDb: [-1.5, -1.0, -0.4, 0.5, 1.2, 1.6, 1.8, 1.0, 0.6, 0.4],
      bassBoostEnabled: true,
      bassBoostStrength: 260,
      virtualizerEnabled: false,
      virtualizerStrength: 180,
      loudnessEnabled: false,
      loudnessGainMb: 100,
    },
    {
      id: 'p-dac',
      name: 'Pure DAC',
      gearType: 'USB_DAC',
      linkedDeviceName: null,
      linkedOutputKind: 'USB',
      autoSwitch: true,
      equalizerEnabled: false,
      bandLevelsDb: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
      bassBoostEnabled: false,
      bassBoostStrength: 0,
      virtualizerEnabled: false,
      virtualizerStrength: 0,
      loudnessEnabled: false,
      loudnessGainMb: 0,
    },
  ];
  private activeProfileId: string | null = 'p-iem';
  private autoSwitchEnabled = true;

  private isSongAllowed(song: Song): boolean {
    if (!this.selectedFoldersOnly) return true;
    if (this.allowedDirs.size === 0) return false;
    const songDir = dirOf(song.path);
    for (const allowed of this.allowedDirs) {
      if (songDir === allowed || songDir.startsWith(`${allowed}/`)) {
        return true;
      }
    }
    return false;
  }

  private visibleSongs(): Song[] {
    return this.songs.filter((s) => this.isSongAllowed(s));
  }

  private startTicker() {
    if (this.tickTimer !== null) return;
    this.tickTimer = window.setInterval(() => {
      if (!this.isPlaying) return;
      const current = this.songs.find((s) => s.id === this.currentSongId);
      if (!current) return;
      this.positionMs += 250;
      if (this.positionMs >= current.durationMs) {
        if (this.repeatMode === 1) {
          this.positionMs = 0;
        } else {
          void this.next();
          return;
        }
      }
      this.notifyListeners('positionTick', { positionMs: this.positionMs });
    }, 250);
  }

  private stopTicker() {
    if (this.tickTimer !== null) {
      window.clearInterval(this.tickTimer);
      this.tickTimer = null;
    }
  }

  private buildPlaybackState(): PlaybackState {
    const currentSong = this.songs.find((s) => s.id === this.currentSongId) ?? null;
    const queue = this.queueIds
      .map((id) => this.songs.find((s) => s.id === id))
      .filter((s): s is Song => Boolean(s));
    return {
      currentSong,
      isPlaying: this.isPlaying,
      positionMs: this.positionMs,
      durationMs: currentSong?.durationMs ?? 0,
      isShuffleEnabled: this.isShuffleEnabled,
      repeatMode: this.repeatMode,
      queue,
      accentHex: currentSong?.accentHex ?? '#FA3C5A',
      qualityLabel: formatQuality(currentSong),
    };
  }

  private emitPlayback() {
    this.notifyListeners('playbackState', this.buildPlaybackState());
  }

  async checkPermissions() {
    return {
      audioGranted: this.audioGranted,
      notificationsGranted: this.notificationsGranted,
    };
  }

  async requestPermissions() {
    this.audioGranted = true;
    this.notificationsGranted = true;
    return { audioGranted: true, notificationsGranted: true };
  }

  async rescanLibrary() {
    this.notifyListeners('libraryUpdated', undefined);
  }

  async getLibrarySnapshot() {
    const visible = this.visibleSongs();
    const albumMap = new Map<number, Album>();
    const artistMap = new Map<number, Artist>();
    const folderMap = new Map<string, MusicFolder>();

    for (const s of visible) {
      const existingAlbum = albumMap.get(s.albumId);
      if (existingAlbum) {
        existingAlbum.songCount += 1;
        existingAlbum.dateAdded = Math.max(existingAlbum.dateAdded, s.dateAdded);
      } else {
        albumMap.set(s.albumId, {
          id: s.albumId,
          title: s.album,
          artist: s.artist,
          year: s.year,
          dateAdded: s.dateAdded,
          artworkUrl: s.artworkUrl,
          songCount: 1,
          accentHex: s.accentHex ?? null,
        });
      }

      const existingArtist = artistMap.get(s.artistId);
      if (existingArtist) {
        existingArtist.songCount += 1;
      } else {
        artistMap.set(s.artistId, {
          id: s.artistId,
          name: s.artist,
          songCount: 1,
        });
      }

      const fPath = dirOf(s.path);
      const existingFolder = folderMap.get(fPath);
      if (existingFolder) {
        existingFolder.songCount += 1;
      } else {
        folderMap.set(fPath, {
          path: fPath,
          name: baseName(fPath),
          songCount: 1,
        });
      }
    }

    return {
      songs: visible,
      albums: Array.from(albumMap.values()).sort((a, b) => b.dateAdded - a.dateAdded),
      artists: Array.from(artistMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
      folders: Array.from(folderMap.values()).sort((a, b) => a.name.localeCompare(b.name)),
    };
  }

  async getSongsForAlbum(options: { albumId: number }) {
    return {
      songs: this.visibleSongs()
        .filter((s) => s.albumId === options.albumId)
        .sort((a, b) => a.trackNumber - b.trackNumber),
    };
  }

  async getSongsForArtist(options: { artistId: number }) {
    return {
      songs: this.visibleSongs().filter((s) => s.artistId === options.artistId),
    };
  }

  async getSongsForFolder(options: { path: string }) {
    return {
      songs: this.visibleSongs().filter((s) => dirOf(s.path) === options.path),
    };
  }

  async toggleFavorite(options: { songId: string }) {
    const song = this.songs.find((s) => s.id === options.songId);
    if (!song) return { isFavorite: false };
    song.isFavorite = !song.isFavorite;
    this.emitPlayback();
    this.notifyListeners('libraryUpdated', undefined);
    return { isFavorite: song.isFavorite };
  }

  async getFolderSettings() {
    const dirCounts = new Map<string, number>();
    // Provide clean top-level folder entries matching Android Storage roots
    const canonicalRoots = [
      '/storage/emulated/0/Music/FLAC',
      '/storage/emulated/0/Music/Jazz',
      '/storage/emulated/0/WhatsApp/Media/WhatsApp Audio',
      '/storage/emulated/0/Recordings/Call',
    ];
    for (const root of canonicalRoots) {
      const count = this.songs.filter((s) => {
        const d = dirOf(s.path);
        return d === root || d.startsWith(`${root}/`);
      }).length;
      dirCounts.set(root, count);
    }

    const directories: DirectoryEntry[] = Array.from(dirCounts.entries()).map(([path, count]) => ({
      canonicalPath: path,
      displayName: baseName(path),
      directAudioCount: count,
      isAllowed: this.allowedDirs.has(path),
    }));

    return {
      selectedFoldersOnly: this.selectedFoldersOnly,
      directories,
    };
  }

  async setSelectedFoldersOnly(options: { enabled: boolean }) {
    this.selectedFoldersOnly = options.enabled;
    this.notifyListeners('libraryUpdated', undefined);
  }

  async toggleFolderAllowed(options: { path: string }) {
    if (this.allowedDirs.has(options.path)) {
      this.allowedDirs.delete(options.path);
    } else {
      this.allowedDirs.add(options.path);
    }
    this.notifyListeners('libraryUpdated', undefined);
  }

  async playQueue(options: { songIds: string[]; startSongId: string; shuffle?: boolean }) {
    const ids = [...options.songIds];
    if (options.shuffle) {
      this.isShuffleEnabled = true;
      const rest = ids.filter((id) => id !== options.startSongId);
      for (let i = rest.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [rest[i], rest[j]] = [rest[j], rest[i]];
      }
      this.queueIds = [options.startSongId, ...rest];
    } else {
      this.isShuffleEnabled = false;
      this.queueIds = ids.length ? ids : [options.startSongId];
    }
    this.currentSongId = options.startSongId;
    this.positionMs = 0;
    this.isPlaying = true;
    this.startTicker();
    this.emitPlayback();
  }

  async playPause() {
    this.isPlaying = !this.isPlaying;
    if (this.isPlaying) {
      this.startTicker();
    } else {
      this.stopTicker();
    }
    this.emitPlayback();
  }

  async next() {
    if (!this.queueIds.length) return;
    const idx = this.queueIds.indexOf(this.currentSongId ?? '');
    const nextIdx = (idx + 1) % this.queueIds.length;
    this.currentSongId = this.queueIds[nextIdx];
    this.positionMs = 0;
    this.emitPlayback();
  }

  async previous() {
    if (this.positionMs > 3000) {
      this.positionMs = 0;
      this.emitPlayback();
      return;
    }
    if (!this.queueIds.length) return;
    const idx = this.queueIds.indexOf(this.currentSongId ?? '');
    const prevIdx = idx <= 0 ? this.queueIds.length - 1 : idx - 1;
    this.currentSongId = this.queueIds[prevIdx];
    this.positionMs = 0;
    this.emitPlayback();
  }

  async seekTo(options: { positionMs: number }) {
    const current = this.songs.find((s) => s.id === this.currentSongId);
    const max = current?.durationMs ?? 0;
    this.positionMs = Math.max(0, Math.min(options.positionMs, max));
    this.notifyListeners('positionTick', { positionMs: this.positionMs });
  }

  async toggleShuffle() {
    this.isShuffleEnabled = !this.isShuffleEnabled;
    this.emitPlayback();
  }

  async cycleRepeatMode() {
    this.repeatMode = (((this.repeatMode + 1) % 3) as RepeatMode);
    this.emitPlayback();
  }

  async addToQueue(options: { songId: string; playNext?: boolean }) {
    this.queueIds = this.queueIds.filter((id) => id !== options.songId);
    if (options.playNext && this.currentSongId) {
      const idx = this.queueIds.indexOf(this.currentSongId);
      this.queueIds.splice(idx + 1, 0, options.songId);
    } else {
      this.queueIds.push(options.songId);
    }
    this.emitPlayback();
  }

  async removeFromQueue(options: { songId: string }) {
    this.queueIds = this.queueIds.filter((id) => id !== options.songId);
    this.emitPlayback();
  }

  async getPlaybackState() {
    return this.buildPlaybackState();
  }

  async getLyrics(options: { songId: string }) {
    return MOCK_LYRICS[options.songId] ?? { plain: null, synced: null };
  }

  async getAudioOutputs() {
    return { devices: this.audioOutputs.map((d) => ({ ...d })) };
  }

  async selectAudioOutput(options: { deviceId: number }) {
    let selected: AudioOutputDevice | undefined;
    this.audioOutputs = this.audioOutputs.map((d) => {
      const isActive = d.id === options.deviceId;
      if (isActive) selected = { ...d, isActive: true };
      return { ...d, isActive };
    });
    this.notifyListeners('audioOutputsChanged', { devices: this.audioOutputs.map((d) => ({ ...d })) });
    if (selected && this.autoSwitchEnabled) {
      const match = findBestListeningProfile(this.profiles, selected.name, selected.kind);
      if (match) {
        await this.applyListeningProfile({ profileId: match.id });
        this.notifyListeners('profileSwitched', { profile: match });
      }
    }
  }

  async setAudioOutputMode(options: { mode: AudioOutputMode }) {
    this.audioOutputMode = options.mode;
  }

  async setReplayGainEnabled(_options: { enabled: boolean }) {
    // Stored on client store in mock mode
  }

  async setSleepTimer(options: { minutes: number }) {
    if (this.sleepTimerId !== null) {
      window.clearTimeout(this.sleepTimerId);
      this.sleepTimerId = null;
    }
    if (options.minutes > 0) {
      this.sleepTimerId = window.setTimeout(() => {
        this.isPlaying = false;
        this.stopTicker();
        this.emitPlayback();
      }, options.minutes * 60 * 1000);
    }
  }

  async getEqualizerState() {
    return {
      ...this.eqState,
      bandFrequenciesHz: [...this.eqState.bandFrequenciesHz],
      bandLevelsDb: [...this.eqState.bandLevelsDb],
    };
  }

  async setEqualizerEnabled(options: { enabled: boolean }) {
    this.eqState.enabled = options.enabled;
  }

  async selectPreset(options: { presetId: string }) {
    const preset = EQ_PRESETS[options.presetId] ?? EQ_PRESETS.flat;
    this.eqState.presetName = preset.label;
    this.eqState.bandLevelsDb = [...preset.bands];
    return this.getEqualizerState();
  }

  async setBandLevel(options: { bandIndex: number; levelDb: number }) {
    const clamped = Math.max(-12, Math.min(12, Math.round(options.levelDb * 10) / 10));
    this.eqState.bandLevelsDb[options.bandIndex] = clamped;
    this.eqState.presetName = 'Custom';
  }

  async setBassBoost(options: { enabled: boolean; strength: number }) {
    this.eqState.bassBoostEnabled = options.enabled;
    this.eqState.bassBoostStrength = Math.max(0, Math.min(1000, options.strength));
  }

  async setVirtualizer(options: { enabled: boolean; strength: number }) {
    this.eqState.virtualizerEnabled = options.enabled;
    this.eqState.virtualizerStrength = Math.max(0, Math.min(1000, options.strength));
  }

  async setLoudness(options: { enabled: boolean; gainMb: number }) {
    this.eqState.loudnessEnabled = options.enabled;
    this.eqState.loudnessGainMb = Math.max(0, Math.min(1000, options.gainMb));
  }

  async getListeningProfiles() {
    return {
      profiles: this.profiles.map((p) => ({ ...p, bandLevelsDb: [...p.bandLevelsDb] })),
      activeProfileId: this.activeProfileId,
      autoSwitchEnabled: this.autoSwitchEnabled,
    };
  }

  async applyListeningProfile(options: { profileId: string }) {
    const profile = this.profiles.find((p) => p.id === options.profileId);
    if (!profile) return;
    this.activeProfileId = profile.id;
    this.eqState.enabled = profile.equalizerEnabled;
    this.eqState.bandLevelsDb = [...profile.bandLevelsDb];
    this.eqState.bassBoostEnabled = profile.bassBoostEnabled;
    this.eqState.bassBoostStrength = profile.bassBoostStrength;
    this.eqState.virtualizerEnabled = profile.virtualizerEnabled;
    this.eqState.virtualizerStrength = profile.virtualizerStrength;
    this.eqState.loudnessEnabled = profile.loudnessEnabled;
    this.eqState.loudnessGainMb = profile.loudnessGainMb;
    this.eqState.presetName = profile.name;
  }

  async saveCurrentAsProfile(options: {
    name: string;
    gearType: ListeningGearType;
    bindCurrentDevice: boolean;
    bindKindOnly: boolean;
    autoSwitch: boolean;
  }) {
    const activeDev = this.audioOutputs.find((d) => d.isActive) ?? null;
    const profile: ListeningProfile = {
      id: `p-${Date.now()}`,
      name: options.name.trim() || 'Custom Profile',
      gearType: options.gearType,
      linkedDeviceName: options.bindCurrentDevice && !options.bindKindOnly ? (activeDev?.name ?? null) : null,
      linkedOutputKind: options.bindCurrentDevice || options.bindKindOnly ? (activeDev?.kind ?? null) : null,
      autoSwitch: options.autoSwitch,
      equalizerEnabled: this.eqState.enabled,
      bandLevelsDb: [...this.eqState.bandLevelsDb],
      bassBoostEnabled: this.eqState.bassBoostEnabled,
      bassBoostStrength: this.eqState.bassBoostStrength,
      virtualizerEnabled: this.eqState.virtualizerEnabled,
      virtualizerStrength: this.eqState.virtualizerStrength,
      loudnessEnabled: this.eqState.loudnessEnabled,
      loudnessGainMb: this.eqState.loudnessGainMb,
    };
    this.profiles.push(profile);
    this.activeProfileId = profile.id;
    return { profile };
  }

  async deleteListeningProfile(options: { profileId: string }) {
    this.profiles = this.profiles.filter((p) => p.id !== options.profileId);
    if (this.activeProfileId === options.profileId) {
      this.activeProfileId = this.profiles[0]?.id ?? null;
    }
  }

  async setAutoSwitchEnabled(options: { enabled: boolean }) {
    this.autoSwitchEnabled = options.enabled;
  }

  async getAppVersion() {
    return { versionName: '0.1.0-concept', versionCode: 1 };
  }

  async checkForUpdates() {
    return {
      available: false,
      currentVersion: '0.1.0-concept',
      latestVersion: '0.1.0-concept',
      releaseNotes: '',
      assetName: null,
      assetSizeBytes: 0,
      downloadUrl: null,
      sha256: null,
      publishedAt: null,
    };
  }

  async downloadAndInstallUpdate() {
    return { status: 'installing' as const };
  }

  override async removeAllListeners() {
    this.stopTicker();
    await super.removeAllListeners();
  }
}
