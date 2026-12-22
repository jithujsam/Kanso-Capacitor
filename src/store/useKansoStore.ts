import { create } from 'zustand';
import {
  KansoAudio,
  type Album,
  type AppUpdateInfo,
  type Artist,
  type AudioOutputDevice,
  type AudioOutputMode,
  type DirectoryEntry,
  type EqualizerState,
  type ListeningGearType,
  type ListeningProfile,
  type LyricsPayload,
  type MusicFolder,
  type PlaybackState,
  type Song,
} from '../plugins/kanso-audio';

export type MainTab = 'listen' | 'library' | 'search';
export type ThemeMode = 'system' | 'dark' | 'light';
export type OverlayScreen = 'none' | 'eq' | 'folders' | 'settings';
export type NowPlayingPane = 'none' | 'lyrics' | 'audio' | 'queue';

interface KansoStore {
  // Boot & Permissions
  ready: boolean;
  audioGranted: boolean;

  // Navigation
  activeTab: MainTab;
  nowPlayingOpen: boolean;
  nowPlayingPane: NowPlayingPane;
  overlay: OverlayScreen;
  contextSong: Song | null;

  // Preferences (persisted in localStorage)
  themeMode: ThemeMode;
  amoled: boolean;
  showLyrics: boolean;
  autoCheckUpdates: boolean;
  audioOutputMode: AudioOutputMode;
  replayGainEnabled: boolean;
  sleepTimerMinutes: number;

  // App Updates
  appVersion: string;
  updateInfo: AppUpdateInfo | null;
  checkingUpdate: boolean;
  downloadingUpdate: boolean;
  updateProgress: number;
  updateError: string | null;

  // Library
  songs: Song[];
  albums: Album[];
  artists: Artist[];
  folders: MusicFolder[];
  selectedFoldersOnly: boolean;
  directories: DirectoryEntry[];

  // Playback
  playback: PlaybackState;
  lyrics: LyricsPayload;

  // Audio Outputs & EQ / Profiles
  audioOutputs: AudioOutputDevice[];
  eq: EqualizerState;
  profiles: ListeningProfile[];
  activeProfileId: string | null;
  autoSwitchEnabled: boolean;

  // Transient toast
  toast: string | null;

  // Actions
  init: () => Promise<void>;
  grantPermissions: () => Promise<void>;
  setActiveTab: (tab: MainTab) => void;
  setNowPlayingOpen: (open: boolean) => void;
  setNowPlayingPane: (pane: NowPlayingPane) => void;
  setOverlay: (overlay: OverlayScreen) => void;
  setContextSong: (song: Song | null) => void;
  showToast: (message: string) => void;

  // Preferences Actions
  setThemeMode: (mode: ThemeMode) => void;
  setAmoled: (amoled: boolean) => void;
  setShowLyrics: (show: boolean) => void;
  setAutoCheckUpdates: (enabled: boolean) => void;
  setAudioOutputMode: (mode: AudioOutputMode) => Promise<void>;
  setReplayGainEnabled: (enabled: boolean) => Promise<void>;
  setSleepTimer: (minutes: number) => Promise<void>;

  // App Update Actions
  checkForUpdates: (manual?: boolean) => Promise<void>;
  downloadAndInstallUpdate: () => Promise<void>;

  // Library Actions
  refreshLibrary: () => Promise<void>;
  rescanLibrary: () => Promise<void>;
  toggleFavorite: (songId: string) => Promise<void>;
  setSelectedFoldersOnly: (enabled: boolean) => Promise<void>;
  toggleFolderAllowed: (path: string) => Promise<void>;

  // Playback Actions
  playQueue: (songIds: string[], startSongId: string, shuffle?: boolean) => Promise<void>;
  playPause: () => Promise<void>;
  next: () => Promise<void>;
  previous: () => Promise<void>;
  seekTo: (positionMs: number) => Promise<void>;
  toggleShuffle: () => Promise<void>;
  cycleRepeatMode: () => Promise<void>;
  addToQueue: (songId: string, playNext?: boolean) => Promise<void>;
  removeFromQueue: (songId: string) => Promise<void>;
  loadLyricsForSong: (songId: string) => Promise<void>;

  // Audio Output & EQ / Profile Actions
  selectAudioOutput: (deviceId: number) => Promise<void>;
  setEqualizerEnabled: (enabled: boolean) => Promise<void>;
  selectPreset: (presetId: string) => Promise<void>;
  setBandLevel: (bandIndex: number, levelDb: number) => Promise<void>;
  setBassBoost: (enabled: boolean, strength: number) => Promise<void>;
  setVirtualizer: (enabled: boolean, strength: number) => Promise<void>;
  setLoudness: (enabled: boolean, gainMb: number) => Promise<void>;
  applyListeningProfile: (profileId: string) => Promise<void>;
  saveCurrentAsProfile: (options: {
    name: string;
    gearType: ListeningGearType;
    bindCurrentDevice: boolean;
    bindKindOnly: boolean;
    autoSwitch: boolean;
  }) => Promise<void>;
  deleteListeningProfile: (profileId: string) => Promise<void>;
  setAutoSwitchEnabled: (enabled: boolean) => Promise<void>;
}

const PREFS_KEY = 'kanso_prefs_v1';

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<{
      themeMode: ThemeMode;
      amoled: boolean;
      showLyrics: boolean;
      autoCheckUpdates: boolean;
      audioOutputMode: AudioOutputMode;
      replayGainEnabled: boolean;
    }>;
  } catch {
    return {};
  }
}

function savePrefs(partial: Record<string, unknown>) {
  try {
    const current = loadPrefs();
    localStorage.setItem(PREFS_KEY, JSON.stringify({ ...current, ...partial }));
  } catch {
    // ignore storage failures
  }
}

let toastTimer: number | null = null;
let listenersBound = false;

const initialPrefs = loadPrefs();

export const useKansoStore = create<KansoStore>((set, get) => ({
  ready: false,
  audioGranted: false,
  activeTab: 'listen',
  nowPlayingOpen: false,
  nowPlayingPane: 'none',
  overlay: 'none',
  contextSong: null,

  themeMode: initialPrefs.themeMode ?? 'dark',
  amoled: initialPrefs.amoled ?? false,
  showLyrics: initialPrefs.showLyrics ?? true,
  autoCheckUpdates: initialPrefs.autoCheckUpdates ?? true,
  audioOutputMode: initialPrefs.audioOutputMode ?? 'DIRECT',
  replayGainEnabled: initialPrefs.replayGainEnabled ?? true,
  sleepTimerMinutes: 0,

  appVersion: '0.1.0-concept',
  updateInfo: null,
  checkingUpdate: false,
  downloadingUpdate: false,
  updateProgress: 0,
  updateError: null,

  songs: [],
  albums: [],
  artists: [],
  folders: [],
  selectedFoldersOnly: true,
  directories: [],

  playback: {
    currentSong: null,
    isPlaying: false,
    positionMs: 0,
    durationMs: 0,
    isShuffleEnabled: false,
    repeatMode: 0,
    queue: [],
    accentHex: '#FA3C5A',
    qualityLabel: null,
  },
  lyrics: { plain: null, synced: null },

  audioOutputs: [],
  eq: {
    enabled: true,
    presetName: 'Reference',
    bandFrequenciesHz: [31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000],
    bandLevelsDb: [0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    bassBoostEnabled: false,
    bassBoostStrength: 200,
    virtualizerEnabled: false,
    virtualizerStrength: 180,
    loudnessEnabled: false,
    loudnessGainMb: 120,
  },
  profiles: [],
  activeProfileId: null,
  autoSwitchEnabled: true,
  toast: null,

  init: async () => {
    const perms = await KansoAudio.checkPermissions();
    const [snapshot, folderSettings, playback, outputs, eq, profileData, verInfo] = await Promise.all([
      KansoAudio.getLibrarySnapshot(),
      KansoAudio.getFolderSettings(),
      KansoAudio.getPlaybackState(),
      KansoAudio.getAudioOutputs(),
      KansoAudio.getEqualizerState(),
      KansoAudio.getListeningProfiles(),
      KansoAudio.getAppVersion().catch(() => ({ versionName: '0.1.0-concept', versionCode: 1 })),
    ]);

    set({
      ready: true,
      audioGranted: perms.audioGranted,
      appVersion: verInfo.versionName,
      songs: snapshot.songs,
      albums: snapshot.albums,
      artists: snapshot.artists,
      folders: snapshot.folders,
      selectedFoldersOnly: folderSettings.selectedFoldersOnly,
      directories: folderSettings.directories,
      playback,
      audioOutputs: outputs.devices,
      eq,
      profiles: profileData.profiles,
      activeProfileId: profileData.activeProfileId,
      autoSwitchEnabled: profileData.autoSwitchEnabled,
    });

    if (playback.currentSong) {
      await get().loadLyricsForSong(playback.currentSong.id);
    }

    if (!listenersBound) {
      listenersBound = true;
      await KansoAudio.addListener('playbackState', (state) => {
        const prevId = get().playback.currentSong?.id;
        set({ playback: state });
        if (state.currentSong && state.currentSong.id !== prevId) {
          void get().loadLyricsForSong(state.currentSong.id);
        }
      });
      await KansoAudio.addListener('positionTick', ({ positionMs }) => {
        set((s) => ({ playback: { ...s.playback, positionMs } }));
      });
      await KansoAudio.addListener('libraryUpdated', () => {
        void get().refreshLibrary();
      });
      await KansoAudio.addListener('audioOutputsChanged', ({ devices }) => {
        set({ audioOutputs: devices });
      });
      await KansoAudio.addListener('profileSwitched', ({ profile }) => {
        set({ activeProfileId: profile.id });
        void KansoAudio.getEqualizerState().then((eqState) => set({ eq: eqState }));
        const gearLabel = profile.gearType.replace('_', ' ');
        get().showToast(`Profile: ${gearLabel} · ${profile.name}`);
      });
      await KansoAudio.addListener('updateDownloadProgress', ({ progress }) => {
        set({ updateProgress: progress });
      });
    }

    if (get().autoCheckUpdates) {
      void get().checkForUpdates(false);
    }
  },

  grantPermissions: async () => {
    const res = await KansoAudio.requestPermissions();
    set({ audioGranted: res.audioGranted });
    if (res.audioGranted) {
      await get().refreshLibrary();
    }
  },

  setActiveTab: (activeTab) => set({ activeTab }),
  setNowPlayingOpen: (nowPlayingOpen) => set({ nowPlayingOpen }),
  setNowPlayingPane: (nowPlayingPane) =>
    set((s) => ({ nowPlayingPane: s.nowPlayingPane === nowPlayingPane ? 'none' : nowPlayingPane })),
  setOverlay: (overlay) => set({ overlay }),
  setContextSong: (contextSong) => set({ contextSong }),

  showToast: (message) => {
    if (toastTimer !== null) window.clearTimeout(toastTimer);
    set({ toast: message });
    toastTimer = window.setTimeout(() => set({ toast: null }), 2600);
  },

  setThemeMode: (themeMode) => {
    savePrefs({ themeMode });
    set({ themeMode });
  },
  setAmoled: (amoled) => {
    savePrefs({ amoled });
    set({ amoled });
  },
  setShowLyrics: (showLyrics) => {
    savePrefs({ showLyrics });
    set((s) => ({
      showLyrics,
      nowPlayingPane: !showLyrics && s.nowPlayingPane === 'lyrics' ? 'none' : s.nowPlayingPane,
    }));
  },

  setAudioOutputMode: async (mode) => {
    savePrefs({ audioOutputMode: mode });
    await KansoAudio.setAudioOutputMode({ mode });
    set({ audioOutputMode: mode });
    get().showToast(mode === 'BIT_PERFECT_USB' ? 'Bit-Perfect USB enabled (DSP bypassed)' : `Output: ${mode.replace('_', ' ')}`);
  },

  setReplayGainEnabled: async (enabled) => {
    savePrefs({ replayGainEnabled: enabled });
    await KansoAudio.setReplayGainEnabled({ enabled });
    set({ replayGainEnabled: enabled });
  },

  setSleepTimer: async (minutes) => {
    await KansoAudio.setSleepTimer({ minutes });
    set({ sleepTimerMinutes: minutes });
    get().showToast(minutes === 0 ? 'Sleep timer off' : `Sleep timer: ${minutes} min`);
  },

  refreshLibrary: async () => {
    const [snapshot, folderSettings] = await Promise.all([
      KansoAudio.getLibrarySnapshot(),
      KansoAudio.getFolderSettings(),
    ]);
    set({
      songs: snapshot.songs,
      albums: snapshot.albums,
      artists: snapshot.artists,
      folders: snapshot.folders,
      selectedFoldersOnly: folderSettings.selectedFoldersOnly,
      directories: folderSettings.directories,
    });
  },

  rescanLibrary: async () => {
    await KansoAudio.rescanLibrary();
    await get().refreshLibrary();
    get().showToast('Library rescanned');
  },

  toggleFavorite: async (songId) => {
    const { isFavorite } = await KansoAudio.toggleFavorite({ songId });
    set((s) => ({
      songs: s.songs.map((song) => (song.id === songId ? { ...song, isFavorite } : song)),
      playback:
        s.playback.currentSong?.id === songId
          ? { ...s.playback, currentSong: { ...s.playback.currentSong, isFavorite } }
          : s.playback,
    }));
  },

  setSelectedFoldersOnly: async (enabled) => {
    await KansoAudio.setSelectedFoldersOnly({ enabled });
    await get().refreshLibrary();
  },

  toggleFolderAllowed: async (path) => {
    await KansoAudio.toggleFolderAllowed({ path });
    await get().refreshLibrary();
  },

  playQueue: async (songIds, startSongId, shuffle = false) => {
    await KansoAudio.playQueue({ songIds, startSongId, shuffle });
  },
  playPause: async () => {
    await KansoAudio.playPause();
  },
  next: async () => {
    await KansoAudio.next();
  },
  previous: async () => {
    await KansoAudio.previous();
  },
  seekTo: async (positionMs) => {
    set((s) => ({ playback: { ...s.playback, positionMs } }));
    await KansoAudio.seekTo({ positionMs });
  },
  toggleShuffle: async () => {
    await KansoAudio.toggleShuffle();
  },
  cycleRepeatMode: async () => {
    await KansoAudio.cycleRepeatMode();
  },
  addToQueue: async (songId, playNext = false) => {
    await KansoAudio.addToQueue({ songId, playNext });
    get().showToast(playNext ? 'Playing next' : 'Added to queue');
  },
  removeFromQueue: async (songId) => {
    await KansoAudio.removeFromQueue({ songId });
  },

  loadLyricsForSong: async (songId) => {
    const lyrics = await KansoAudio.getLyrics({ songId });
    set({ lyrics });
  },

  selectAudioOutput: async (deviceId) => {
    await KansoAudio.selectAudioOutput({ deviceId });
  },

  setEqualizerEnabled: async (enabled) => {
    set((s) => ({ eq: { ...s.eq, enabled } }));
    await KansoAudio.setEqualizerEnabled({ enabled });
  },

  selectPreset: async (presetId) => {
    const eq = await KansoAudio.selectPreset({ presetId });
    set({ eq });
  },

  setBandLevel: async (bandIndex, levelDb) => {
    set((s) => {
      const nextBands = [...s.eq.bandLevelsDb];
      nextBands[bandIndex] = levelDb;
      return { eq: { ...s.eq, bandLevelsDb: nextBands, presetName: 'Custom' } };
    });
    await KansoAudio.setBandLevel({ bandIndex, levelDb });
  },

  setBassBoost: async (enabled, strength) => {
    set((s) => ({ eq: { ...s.eq, bassBoostEnabled: enabled, bassBoostStrength: strength } }));
    await KansoAudio.setBassBoost({ enabled, strength });
  },

  setVirtualizer: async (enabled, strength) => {
    set((s) => ({ eq: { ...s.eq, virtualizerEnabled: enabled, virtualizerStrength: strength } }));
    await KansoAudio.setVirtualizer({ enabled, strength });
  },

  setLoudness: async (enabled, gainMb) => {
    set((s) => ({ eq: { ...s.eq, loudnessEnabled: enabled, loudnessGainMb: gainMb } }));
    await KansoAudio.setLoudness({ enabled, gainMb });
  },

  applyListeningProfile: async (profileId) => {
    await KansoAudio.applyListeningProfile({ profileId });
    const [eq, profs] = await Promise.all([
      KansoAudio.getEqualizerState(),
      KansoAudio.getListeningProfiles(),
    ]);
    set({ eq, profiles: profs.profiles, activeProfileId: profs.activeProfileId });
    const matched = profs.profiles.find((p) => p.id === profileId);
    if (matched) {
      get().showToast(`Profile: ${matched.name} (${matched.gearType.replace('_', ' ')})`);
    }
  },

  saveCurrentAsProfile: async (options) => {
    await KansoAudio.saveCurrentAsProfile(options);
    const profs = await KansoAudio.getListeningProfiles();
    set({ profiles: profs.profiles, activeProfileId: profs.activeProfileId });
    get().showToast(`Saved profile: ${options.name}`);
  },

  deleteListeningProfile: async (profileId) => {
    await KansoAudio.deleteListeningProfile({ profileId });
    const profs = await KansoAudio.getListeningProfiles();
    set({ profiles: profs.profiles, activeProfileId: profs.activeProfileId });
  },

  setAutoSwitchEnabled: async (enabled) => {
    await KansoAudio.setAutoSwitchEnabled({ enabled });
    set({ autoSwitchEnabled: enabled });
  },

  setAutoCheckUpdates: (enabled) => {
    savePrefs({ autoCheckUpdates: enabled });
    set({ autoCheckUpdates: enabled });
  },

  checkForUpdates: async (manual = false) => {
    if (get().checkingUpdate || get().downloadingUpdate) return;
    set({ checkingUpdate: true, updateError: null });
    try {
      const info = await KansoAudio.checkForUpdates();
      set({
        checkingUpdate: false,
        updateInfo: info,
        appVersion: info.currentVersion || get().appVersion,
      });
      if (info.available) {
        get().showToast(`Update available: ${info.latestVersion}`);
      } else if (manual) {
        get().showToast('You are on the latest version');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unable to check for updates';
      set({ checkingUpdate: false, updateError: manual ? message : null });
      if (manual) get().showToast('Update check failed');
    }
  },

  downloadAndInstallUpdate: async () => {
    const info = get().updateInfo;
    if (!info?.available || !info.downloadUrl || get().downloadingUpdate) return;
    set({ downloadingUpdate: true, updateProgress: 0, updateError: null });
    try {
      const res = await KansoAudio.downloadAndInstallUpdate({
        downloadUrl: info.downloadUrl,
        assetName: info.assetName ?? `Kanso-${info.latestVersion}.apk`,
        sha256: info.sha256,
      });
      set({ downloadingUpdate: false });
      if (res.status === 'permission_required') {
        get().showToast('Allow "Install unknown apps", then tap Install again');
      }
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Download failed';
      set({ downloadingUpdate: false, updateProgress: 0, updateError: message });
      get().showToast('Update download failed');
    }
  },
}));
