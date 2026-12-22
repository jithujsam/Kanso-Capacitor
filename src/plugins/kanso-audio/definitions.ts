export type AudioOutputMode = 'SYSTEM_DEFAULT' | 'DIRECT' | 'PCM_FLOAT' | 'BIT_PERFECT_USB';
export type ListeningGearType = 'TWS' | 'IEM' | 'HEADPHONES' | 'USB_DAC' | 'SPEAKER' | 'CUSTOM';
export type ListeningOutputKind = 'PHONE_SPEAKER' | 'WIRED' | 'USB' | 'BLUETOOTH' | 'HEARING_AID' | 'OTHER';
export type RepeatMode = 0 | 1 | 2; // OFF | ONE | ALL

export interface Song {
  id: string;
  title: string;
  artist: string;
  artistId: number;
  album: string;
  albumId: number;
  path: string;
  artworkUrl: string | null;
  durationMs: number;
  isFavorite: boolean;
  trackNumber: number;
  year: number;
  dateAdded: number;
  mimeType: string | null;
  bitrateBps: number | null;
  sampleRateHz: number | null;
  bitDepth: number | null;
  accentHex?: string | null;
}

export interface Album {
  id: number;
  title: string;
  artist: string;
  year: number;
  dateAdded: number;
  artworkUrl: string | null;
  songCount: number;
  accentHex?: string | null;
}

export interface Artist {
  id: number;
  name: string;
  songCount: number;
}

export interface MusicFolder {
  path: string;
  name: string;
  songCount: number;
}

export interface DirectoryEntry {
  canonicalPath: string;
  displayName: string;
  directAudioCount: number;
  isAllowed: boolean;
}

export interface AudioOutputDevice {
  id: number;
  name: string;
  kind: ListeningOutputKind;
  isActive: boolean;
}

export interface ListeningProfile {
  id: string;
  name: string;
  gearType: ListeningGearType;
  linkedDeviceName: string | null;
  linkedOutputKind: ListeningOutputKind | null;
  autoSwitch: boolean;
  equalizerEnabled: boolean;
  bandLevelsDb: number[]; // length 10, clamped to [-12, 12]
  bassBoostEnabled: boolean;
  bassBoostStrength: number; // 0..1000
  virtualizerEnabled: boolean;
  virtualizerStrength: number; // 0..1000
  loudnessEnabled: boolean;
  loudnessGainMb: number; // 0..1000
}

export interface LyricsPayload {
  plain: string[] | null;
  synced: Array<{ timeMs: number; line: string }> | null;
}

export interface PlaybackState {
  currentSong: Song | null;
  isPlaying: boolean;
  positionMs: number;
  durationMs: number;
  isShuffleEnabled: boolean;
  repeatMode: RepeatMode;
  queue: Song[];
  accentHex: string | null;
  qualityLabel: string | null;
}

export interface EqualizerState {
  enabled: boolean;
  presetName: string | null;
  bandFrequenciesHz: number[]; // 10 bands
  bandLevelsDb: number[];
  bassBoostEnabled: boolean;
  bassBoostStrength: number;
  virtualizerEnabled: boolean;
  virtualizerStrength: number;
  loudnessEnabled: boolean;
  loudnessGainMb: number;
}

export interface KansoAudioPlugin {
  // Permissions & Library
  checkPermissions(): Promise<{ audioGranted: boolean; notificationsGranted: boolean }>;
  requestPermissions(): Promise<{ audioGranted: boolean; notificationsGranted: boolean }>;
  rescanLibrary(): Promise<void>;
  getLibrarySnapshot(): Promise<{ songs: Song[]; albums: Album[]; artists: Artist[]; folders: MusicFolder[] }>;
  getSongsForAlbum(options: { albumId: number }): Promise<{ songs: Song[] }>;
  getSongsForArtist(options: { artistId: number }): Promise<{ songs: Song[] }>;
  getSongsForFolder(options: { path: string }): Promise<{ songs: Song[] }>;
  toggleFavorite(options: { songId: string }): Promise<{ isFavorite: boolean }>;

  // Folder Allowlist
  getFolderSettings(): Promise<{ selectedFoldersOnly: boolean; directories: DirectoryEntry[] }>;
  setSelectedFoldersOnly(options: { enabled: boolean }): Promise<void>;
  toggleFolderAllowed(options: { path: string }): Promise<void>;

  // Playback
  playQueue(options: { songIds: string[]; startSongId: string; shuffle?: boolean }): Promise<void>;
  playPause(): Promise<void>;
  next(): Promise<void>;
  previous(): Promise<void>;
  seekTo(options: { positionMs: number }): Promise<void>;
  toggleShuffle(): Promise<void>;
  cycleRepeatMode(): Promise<void>;
  addToQueue(options: { songId: string; playNext?: boolean }): Promise<void>;
  removeFromQueue(options: { songId: string }): Promise<void>;
  getPlaybackState(): Promise<PlaybackState>;

  // Lyrics (Local-Only)
  getLyrics(options: { songId: string }): Promise<LyricsPayload>;

  // Audio Output & Mode
  getAudioOutputs(): Promise<{ devices: AudioOutputDevice[] }>;
  selectAudioOutput(options: { deviceId: number }): Promise<void>;
  setAudioOutputMode(options: { mode: AudioOutputMode }): Promise<void>;
  setReplayGainEnabled(options: { enabled: boolean }): Promise<void>;
  setSleepTimer(options: { minutes: number }): Promise<void>;

  // EQ & Listening Profiles
  getEqualizerState(): Promise<EqualizerState>;
  setEqualizerEnabled(options: { enabled: boolean }): Promise<void>;
  selectPreset(options: { presetId: string }): Promise<EqualizerState>;
  setBandLevel(options: { bandIndex: number; levelDb: number }): Promise<void>;
  setBassBoost(options: { enabled: boolean; strength: number }): Promise<void>;
  setVirtualizer(options: { enabled: boolean; strength: number }): Promise<void>;
  setLoudness(options: { enabled: boolean; gainMb: number }): Promise<void>;

  getListeningProfiles(): Promise<{
    profiles: ListeningProfile[];
    activeProfileId: string | null;
    autoSwitchEnabled: boolean;
  }>;
  applyListeningProfile(options: { profileId: string }): Promise<void>;
  saveCurrentAsProfile(options: {
    name: string;
    gearType: ListeningGearType;
    bindCurrentDevice: boolean;
    bindKindOnly: boolean;
    autoSwitch: boolean;
  }): Promise<{ profile: ListeningProfile }>;
  deleteListeningProfile(options: { profileId: string }): Promise<void>;
  setAutoSwitchEnabled(options: { enabled: boolean }): Promise<void>;

  // App Updates (GitHub Releases)
  getAppVersion(): Promise<{ versionName: string; versionCode: number }>;
  checkForUpdates(): Promise<AppUpdateInfo>;
  downloadAndInstallUpdate(options: {
    downloadUrl: string;
    assetName: string;
    sha256?: string | null;
  }): Promise<{ status: 'installing' | 'permission_required' }>;

  // Events
  addListener(eventName: 'playbackState', cb: (state: PlaybackState) => void): Promise<{ remove(): Promise<void> }>;
  addListener(eventName: 'positionTick', cb: (data: { positionMs: number }) => void): Promise<{ remove(): Promise<void> }>;
  addListener(eventName: 'libraryUpdated', cb: () => void): Promise<{ remove(): Promise<void> }>;
  addListener(eventName: 'profileSwitched', cb: (data: { profile: ListeningProfile }) => void): Promise<{ remove(): Promise<void> }>;
  addListener(eventName: 'audioOutputsChanged', cb: (data: { devices: AudioOutputDevice[] }) => void): Promise<{ remove(): Promise<void> }>;
  addListener(
    eventName: 'updateDownloadProgress',
    cb: (data: { progress: number; downloadedBytes: number; totalBytes: number }) => void,
  ): Promise<{ remove(): Promise<void> }>;
}

export interface AppUpdateInfo {
  available: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseNotes: string;
  assetName: string | null;
  assetSizeBytes: number;
  downloadUrl: string | null;
  sha256: string | null;
  publishedAt: string | null;
}
