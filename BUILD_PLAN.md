# Kanso (Capacitor) — From-Scratch Build Plan

A complete blueprint for building **Kanso** — a minimal, offline-first, local-FLAC Android music player for casual audiophiles — from scratch using **Capacitor** for the app shell/UI and a **custom native Kotlin audio plugin** for bit-accurate playback, DSP/EQ, folder filtering, and device-aware Listening Profiles.

> Reference implementation: [jithujsam/Kanso](https://github.com/jithujsam/Kanso) (native Jetpack Compose fork of PixelPlayer, `GPL-3.0-or-later`).

---

## 1. Product Vision & Scope

**Kanso** (*from the Japanese Zen principle **kansō** — simplicity and removing clutter*) focuses purely on local music listening with refined, Apple Music-inspired polish.

### In Scope (Must Have)
- **Local-only lossless playback:** `FLAC`, `ALAC`, `WAV`, `AIFF`, `MP3`, `AAC`, `OGG`, `OPUS`, `M4A` with gapless playback and ReplayGain.
- **Hi-Res readout & USB DAC:** Inline quality badge (e.g., `FLAC · 24-bit · 96 kHz`) and Android 14+ **bit-perfect USB DAC** output mode.
- **10-band EQ & DSP chain:** Built-in presets, 10 peaking bands, Bass Boost, Virtualizer, Loudness Enhancer, automatic headroom, and peak limiter.
- **Listening Profiles (auto-switching):** User-defined EQ/DSP profiles tied to gear type (`TWS`, `IEM`, `Headphones`, `USB DAC`, `Speaker`, `Custom`), matched automatically by exact device name or fallback output kind with a brief toast confirmation.
- **Selected Folders Only (Allowlist Mode):** Switch between **All Folders** and **Selected Only** so WhatsApp audio, voice notes, and call recordings are excluded everywhere (scanning, Library, Folders, Search).
- **Local-only lyrics + Hide toggle:** Reads embedded tags and local `.lrc` sidecars with zero network requests. Includes a **Show Lyrics** toggle in Settings that hides lyrics controls completely.
- **Minimal Apple Music-style UI:** 3 tabs (**Listen Now**, **Library**, **Search**), dynamic album-art ambient tinting, floating mini-player, full-screen Now Playing sheet with inline **Lyrics / Audio / Queue** panes, Dark / AMOLED / Light themes.
- **1 minimal home-screen widget:** One `4×1` playback bar widget.

### Out of Scope (Deliberately Excluded)
- Cloud streaming logins, online lyrics lookups (LRCLIB), or scrobbling (Last.fm / ListenBrainz).
- Social feeds, stats/recaps, DJ decks, waveform editors, or in-app self-updater services.
- Multiple redundant widgets or Quick Settings tiles.
- Heavy NLP romanization dependencies (`kuromoji`, `pinyin4j`), `media3-transformer`, `media3-exoplayer-midi`.

---

## 2. Architecture: Why Capacitor + Native Audio Plugin?

A pure WebView player (`<audio>` + Web Audio API) **cannot** meet audiophile Android requirements:
- WebView suspends/kills JS audio in the background and breaks lockscreen/headset controls.
- Web Audio API resamples audio through the Android mixer — **no bit-perfect USB DAC** and **no 64-bit DSP headroom**.
- Browsers cannot read Android `MediaStore`, scan arbitrary storage folders efficiently, or detect connected Bluetooth/USB device names.
- `<audio>` has limited codec support for hi-res FLAC/ALAC and inconsistent gapless transitions.

### The Right Hybrid Split

```mermaid
flowchart TB
    subgraph Web["Capacitor WebView (React 19 + TypeScript + Tailwind v4)"]
        UI["Apple Music-style UI\n(Listen Now · Library · Search · Now Playing)"]
        State["Zustand Store\n(Reactive UI state + persisted prefs)"]
        Bridge["KansoAudio TS Bridge\n(Typed commands + event listeners)"]
    end

    subgraph Native["Native Android Layer (Kotlin — Custom Capacitor Plugin)"]
        Plugin["KansoAudioPlugin\n(@CapacitorPlugin)"]
        Service["PlaybackService\n(Media3 MediaSessionService + Foreground)"]
        Engine["Audio Engine\n(ExoPlayer + FFmpeg + Bit-Perfect USB DAC)"]
        DSP["DSP Pipeline\n(10-Band EQ · Bass · Virtualizer · Loudness)"]
        Profiles["ListeningProfileManager\n(Bluetooth/USB route watcher)"]
        Scanner["LibraryScanner + DirectoryRuleResolver\n(MediaStore + Selected Folders Allowlist)"]
        DB["Room / SQLite (FTS4)\n& DataStore Preferences"]
        Lyrics["LocalLyricsReader\n(Embedded tags + .lrc sidecars)"]
        Widget["Glance 4×1 Bar Widget"]
    end

    UI <--> State
    State <--> Bridge
    Bridge <-->|"Capacitor IPC"| Plugin
    Plugin --> Service
    Service --> Engine
    Engine --> DSP
    Profiles --> DSP
    Plugin --> Scanner
    Scanner --> DB
    Plugin --> Lyrics
    Service --> Widget
```

**Rule of thumb:**
- **WebView owns:** layout, typography, animations, navigation, album-art tint styling, EQ slider visuals, search UI, dialogs.
- **Native Kotlin owns:** audio decoding/routing, DSP math, foreground `MediaSession`, lockscreen controls, `MediaStore` scanning, folder filtering, Bluetooth/USB device detection, `.lrc`/tag reading, and the `4×1` widget.

---

## 3. Recommended Tech Stack

| Layer | Choice | Why |
| --- | --- | --- |
| **Container** | Capacitor 7+ (`@capacitor/core`, `@capacitor/android`) | Lightweight native bridge with full Kotlin plugin access |
| **Frontend** | React 19 + TypeScript + Vite | Fast HMR, strong typing, small bundle |
| **Styling** | Tailwind CSS v4 + CSS custom properties | Effortless Dark / AMOLED / Light + dynamic album-art tint tokens |
| **Motion** | Framer Motion | Smooth bottom-sheet physics, artwork scale (play vs pause), tab transitions |
| **State** | Zustand | Minimal boilerplate, easy syncing with native plugin events |
| **Virtual Lists** | `@tanstack/react-virtual` | Smooth 60fps scrolling over 5,000+ local tracks |
| **Icons** | `lucide-react` | Crisp, consistent stroke icons matching Apple Music restraint |
| **Color Extraction** | `node-vibrant` or native Android `Palette` API | Native `Palette` avoids CORS/canvas issues with `content://` artwork URIs |
| **Native Audio** | AndroidX Media3 / ExoPlayer + Jellyfin FFmpeg decoder | Gapless playback, FLAC/ALAC/WAV/OPUS decoding, `MediaSession` |
| **Native Storage** | Room (with FTS4) + DataStore | Fast local queries, full-text search, reliable background persistence |
| **Home Widget** | Jetpack Glance (`4×1` bar) | Clean modern Android home-screen widget |
| **Min Android SDK** | API 30 (Android 11+) | Required for scoped storage stability; API 34+ for bit-perfect USB DAC |

> **Artwork Tip:** Serve album art from the native plugin via a local Capacitor-safe URI (e.g., `Capacitor.convertFileSrc()` or a lightweight `content://` proxy route / thumbnail cache in `cacheDir/artwork/`) so `<img>` renders reliably with zero CORS failures.

---

## 4. Target Repository Structure

```text
Kanso-Capacitor/
├── BUILD_PLAN.md
├── README.md
├── package.json
├── capacitor.config.ts
├── vite.config.ts
├── index.html
├── src/
│   ├── main.tsx
│   ├── App.tsx                       # Root shell, theme tokens, tabs, mini-player, sheets
│   ├── theme/
│   │   └── tokens.css                # Dark / AMOLED / Light + dynamic --kanso-accent
│   ├── plugins/
│   │   └── kanso-audio/
│   │       ├── definitions.ts        # Full TypeScript contract (methods, events, schemas)
│   │       ├── index.ts              # registerPlugin<KansoAudioPlugin>('KansoAudio')
│   │       └── web.ts                # Mock/preview implementation for browser dev
│   ├── store/
│   │   └── useKansoStore.ts          # Zustand store synced with native events
│   ├── components/
│   │   ├── Artwork.tsx
│   │   ├── PlayingBars.tsx
│   │   ├── SongRow.tsx
│   │   ├── QualityPill.tsx
│   │   ├── FloatingMiniPlayer.tsx
│   │   ├── BottomTabBar.tsx
│   │   └── SongContextSheet.tsx
│   ├── screens/
│   │   ├── WelcomeScreen.tsx         # Permission gate (READ_MEDIA_AUDIO / POST_NOTIFICATIONS)
│   │   ├── ListenScreen.tsx          # Hero card, Play/Shuffle, Recently Added, Favorites, Quick Picks
│   │   ├── LibraryScreen.tsx         # Category root + Songs / Albums / Artists / Folders / Favorites
│   │   ├── SearchScreen.tsx          # Instant local search across songs, albums, artists
│   │   ├── NowPlayingSheet.tsx       # Ambient sheet + inline Lyrics / Audio / Queue panes
│   │   ├── EqualizerScreen.tsx       # Listening Profiles + 10-band EQ + Bass/Virt/Loudness
│   │   ├── FoldersScreen.tsx         # All Folders vs Selected Only allowlist checklist
│   │   └── SettingsScreen.tsx        # Audio/USB DAC, ReplayGain, Sleep Timer, Theme, Show Lyrics
│   └── utils/
│       ├── format.ts                 # formatDuration(), formatQuality()
│       └── lrc.ts                    # Synced line lookup helper
├── android/
│   └── app/src/main/java/com/kanso/player/
│       ├── MainActivity.java
│       ├── plugins/
│       │   └── KansoAudioPlugin.kt   # Capacitor bridge translating IPC <-> native engine
│       ├── audio/
│       │   ├── PlaybackService.kt
│       │   ├── EqualizerDsp.kt
│       │   ├── EqualizerManager.kt
│       │   ├── ListeningProfile.kt
│       │   ├── ListeningProfileManager.kt
│       │   └── UsbDacOutputProvider.kt
│       ├── library/
│       │   ├── LibraryScanner.kt
│       │   ├── DirectoryRuleResolver.kt
│       │   ├── LocalLyricsReader.kt
│       │   └── KansoDatabase.kt
│       └── widget/
│           └── BarWidget4x1.kt
└── .github/workflows/
    └── build-apk.yml                 # Signed arm64-v8a & armeabi-v7a releases on v* tags
```

---

## 5. Design System & UI Spec (Apple Music-Inspired)

### Semantic Color Tokens
| Token | Dark | AMOLED | Light |
| --- | --- | --- | --- |
| `--kanso-bg` | `#0A0A0C` | `#000000` | `#FFFFFF` |
| `--kanso-surface` | `#121215` | `#08080A` | `#F7F7F9` |
| `--kanso-card` | `#18181C` | `#111114` | `#F2F2F5` |
| `--kanso-card-elevated` | `#212127` | `#19191E` | `#E9E9EE` |
| `--kanso-glass` | `rgba(22, 22, 26, 0.88)` | `rgba(16, 16, 19, 0.88)` | `rgba(250, 250, 252, 0.92)` |
| `--kanso-hairline` | `rgba(255, 255, 255, 0.08)` | `rgba(255, 255, 255, 0.08)` | `rgba(0, 0, 0, 0.07)` |
| `--kanso-text-primary` | `#F6F6F8` | `#F6F6F8` | `#111114` |
| `--kanso-text-secondary` | `#A0A0AA` | `#A0A0AA` | `#63636B` |
| `--kanso-text-tertiary` | `#6B6B74` | `#6B6B74` | `#91919A` |
| `--kanso-accent` (default) | `#FA3C5A` | `#FA3C5A` | `#E62B4A` |

- **Dynamic ambient tint:** When a song with artwork is active, extract a primary accent color natively (`Palette`) and blend `--kanso-art-tint`:
  - Dark/AMOLED: mix `24%` album accent onto `--kanso-bg`.
  - Light: mix `14%` album accent onto `--kanso-bg`.
- **Edge-to-edge safe areas:** Enable `@capacitor/status-bar` overlay + CSS `env(safe-area-inset-top)` / `env(safe-area-inset-bottom)`.

### Screen Map
1. **Welcome / Permissions:** Minimal Kanso mark, concise pitch, single **Grant Audio Access** CTA.
2. **Listen Now (Tab 1):** Large header with circular **EQ** and **Settings** buttons, hero Continue Listening card with quality pill, Play/Shuffle capsule pair, Recently Added horizontal shelf, Favorites strip, Quick Picks list. Empty state offers **Choose Folders** CTA.
3. **Library (Tab 2):** Apple Music-style category menu (`Songs`, `Albums`, `Artists`, `Folders`, `Favorites`) + 2-column Recently Added grid. Drills into Song list (sortable), Album grid/detail, Artist list/detail, Folder list/detail.
4. **Search (Tab 3):** Instant local search across songs, albums, and artists — automatically scoped to allowed folders.
5. **Floating Mini-Player:** Rounded `16px` translucent glass card above the tab bar with artwork, title/artist, play/pause, next, and a `2px` bottom progress line.
6. **Now Playing Sheet:** Full-screen ambient gradient sheet, drag grabber, scaling artwork (`1.0` playing / `0.86` paused), title/artist/favorite button, seek slider with tabular elapsed/remaining timestamps and quality pill, balanced `Shuffle / Prev / Play-Pause / Next / Repeat` transport, and bottom pane switcher:
   - **Lyrics** (completely hidden if `showLyrics === false`)
   - **Audio** (output device picker + Listening Profile switcher)
   - **Queue** (tap to jump, swipe/button to remove)
7. **Equalizer & Listening Profiles (Overlay):** Master EQ toggle, Listening Profiles chip bar + Auto-Switch toggle + Save Profile modal, built-in presets, 10-band sliders, Bass Boost / Virtualizer / Loudness cards.
8. **Music Folders (Overlay):** Segmented toggle (`All Folders` | `Selected Only`) + folder checklist with track counts and canonical paths.
9. **Settings (Overlay):** Audio & Quality (EQ link, Output Mode incl. `BIT_PERFECT_USB`, ReplayGain, Sleep Timer), Library (Music Folders link, Rescan), Appearance (Theme System/Dark/Light, AMOLED toggle, Show Lyrics toggle), About.

---

## 6. Native Capacitor Plugin Contract (`KansoAudio`)

Define this interface in `src/plugins/kanso-audio/definitions.ts`:

```ts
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
}

export interface Album {
  id: number;
  title: string;
  artist: string;
  year: number;
  dateAdded: number;
  artworkUrl: string | null;
  songCount: number;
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
  bandLevelsDb: number[]; // length 10, clamped to [-MAX_BAND_DB, MAX_BAND_DB]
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
  setSleepTimer(options: { minutes: number }): Promise<void>; // 0 = off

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

  // Events
  addListener(eventName: 'playbackState', cb: (state: PlaybackState) => void): Promise<{ remove(): Promise<void> }>;
  addListener(eventName: 'positionTick', cb: (data: { positionMs: number }) => void): Promise<{ remove(): Promise<void> }>;
  addListener(eventName: 'libraryUpdated', cb: () => void): Promise<{ remove(): Promise<void> }>;
  addListener(eventName: 'profileSwitched', cb: (data: { profile: ListeningProfile }) => void): Promise<{ remove(): Promise<void> }>;
  addListener(eventName: 'audioOutputsChanged', cb: (data: { devices: AudioOutputDevice[] }) => void): Promise<{ remove(): Promise<void> }>;
}
```

### Listening Profile Auto-Switch Precedence
Mirror Kanso's deterministic matching rule in `ListeningProfileManager.kt`:
1. Filter to profiles where `autoSwitch == true`.
2. **Exact match (case-insensitive):** `linkedDeviceName` equals the connected device's name.
3. **Fallback match:** `linkedDeviceName` is null/blank **and** `linkedOutputKind` equals the active output kind (`BLUETOOTH`, `USB`, `WIRED`, `PHONE_SPEAKER`).
4. Apply EQ/DSP settings atomically and emit `profileSwitched` so the UI displays a 1-line toast: `"Profile: <name> (<gear>)"`.

---

## 7. Phased Build Roadmap

### Phase 0 — Bootstrap & Project Setup
- Initialize Vite + React 19 + TypeScript + Tailwind v4 project.
- Add `@capacitor/core`, `@capacitor/cli`, `@capacitor/android`, `@capacitor/status-bar`, `@capacitor/splash-screen`.
- Set `appId: "com.kanso.player"` (or match existing ID if migrating in-place) and `appName: "Kanso"`.
- Configure Android `minSdkVersion = 30`, `targetSdkVersion = 36+`, Java 21.
- Create `src/plugins/kanso-audio/web.ts` mock so UI can be iterated quickly in a desktop browser.
- **Exit criteria:** `npm run build && npx cap sync android` succeeds cleanly.

### Phase 1 — Design System & UI Shell (Mock Data)
- Implement `tokens.css` (Dark, AMOLED, Light, dynamic `--kanso-accent` & `--kanso-art-tint`).
- Build core primitives (`Artwork`, `PlayingBars`, `SongRow`, `QualityPill`, `FloatingMiniPlayer`, `BottomTabBar`, `SongContextSheet`).
- Build all screens (`Welcome`, `ListenNow`, `Library` + drill-downs, `Search`, `NowPlayingSheet`, `Equalizer`, `Folders`, `Settings`) wired to `useKansoStore` + mock `web.ts`.
- **Exit criteria:** Complete visual & interactive flow verified in browser and Android WebView on mock tracks.

### Phase 2 — Native Library Scanner & Selected Folders Only
- Implement `DirectoryRuleResolver` with `selectedFoldersOnly: Boolean`.
- Build `LibraryScanner` using `MediaStore.Audio.Media`, extracting metadata (title, artist, album, duration, MIME type, sample rate, bitrate, bit depth when available) and caching album art thumbnails.
- Store tracks/albums/artists/folders in Room with FTS4 search table.
- Emit `libraryUpdated` to Capacitor whenever a scan or folder rule toggle finishes.
- **Exit criteria:** Checking only `Music/FLAC` hides all WhatsApp audio, voice notes, and call recordings across Library, Folders, and Search.

### Phase 3 — Native Playback Engine & Lockscreen Controls
- Implement `PlaybackService` extending `MediaSessionService` with ExoPlayer + Jellyfin FFmpeg decoder.
- Wire full queue management (`playQueue`, `addToQueue`, `playNext`, `removeFromQueue`, shuffle, repeat).
- Throttle `positionTick` events (~4–5 Hz while playing; paused when WebView is backgrounded to save battery).
- Connect hardware headset buttons, Bluetooth AVRCP metadata, audio focus, and noisy-audio disconnect pause.
- **Exit criteria:** Smooth gapless FLAC playback continues with screen off and responds to lockscreen/headset controls.

### Phase 4 — Hi-Res Quality Readout, 10-Band EQ/DSP & USB DAC
- Port double-precision PCM DSP processor (`EqualizerDsp`, `EqualizerManager`): 10-band peaking EQ, bass low-shelf, mid/side virtualizer, loudness gain, headroom + peak limiter.
- Implement `AudioOutputMode` switching including Android 14+ **Bit-Perfect USB DAC** output routing (automatically bypassing DSP when bit-perfect USB mode is active).
- Extract dynamic artwork accent via Android `Palette` and pass `accentHex` in `playbackState`.
- **Exit criteria:** Real-time EQ slider adjustments are audible with zero clipping; USB DAC mode reports actual hardware sample rate/bit depth.

### Phase 5 — Listening Profiles & Auto-Switching
- Persist `ListeningProfile[]`, `activeProfileId`, and `autoSwitchEnabled` in DataStore.
- Watch `AudioManager.registerAudioDeviceCallback()` inside `ListeningProfileManager` (started in `Application.onCreate()`).
- Implement exact-name then output-kind matching.
- Emit `profileSwitched` and trigger a brief non-intrusive toast in both foreground and background.
- **Exit criteria:** Plugging in a wired IEM or connecting TWS earbuds automatically switches to the bound profile and updates the UI chip state.

### Phase 6 — Local-Only Lyrics, ReplayGain, Sleep Timer & Widget
- Read embedded `LYRICS`/`UNSYNCEDLYRICS`/`SYLT` tags and sibling `.lrc` sidecar files — zero network calls.
- Respect `showLyrics` preference to completely hide the Lyrics pane button in `NowPlayingSheet`.
- Wire ReplayGain tag reading, sleep timer (`0` / `15` / `30` / `45` / `60` min), and `BarWidget4x1` Glance widget.
- **Exit criteria:** Tap-to-seek synced `.lrc` lyrics work offline; hiding lyrics removes all lyrics chrome; 4×1 widget controls playback from home screen.

### Phase 7 — Polish, Performance & Release CI
- Verify WebView list virtualization with 3,000+ tracks and fast app cold start.
- Configure ProGuard/R8 rules for Capacitor plugin, Media3, FFmpeg, and Room.
- Add GitHub Actions workflow `.github/workflows/build-apk.yml` (Ubuntu runner, Node 22 + JDK 21) building signed `arm64-v8a` & `armeabi-v7a` APKs on `v*` tag pushes using repository secrets (`CI_KEYSTORE_B64`, `CI_KEYSTORE_PASSWORD`).
- **Exit criteria:** Signed release APKs install cleanly, upgrade in-place, and pass smoke tests.

---

## 8. Key Risks & Mitigations

| Risk | Mitigation |
| --- | --- |
| **WebView IPC overhead during seek/EQ drag** | Throttle outgoing `setBandLevel` / `seekTo` calls (e.g., 25–40 ms) and update React slider state optimistically. |
| **Broken artwork loading from `content://`** | Cache scaled thumbnails in `cacheDir/artwork/{albumId}.jpg` natively and expose via `Capacitor.convertFileSrc()`. |
| **Battery drain from position ticks** | Stop `positionTick` emissions when Activity is in `onStop()`; re-sync immediately on `onStart()`. |
| **DSP clipping on high bass/band boosts** | Apply automatic preamp headroom and a soft peak limiter inside the native PCM processor. |
| **USB DAC conflict with software EQ** | Clearly display `"Bypassed in Bit-Perfect USB mode"` in the EQ screen when `BIT_PERFECT_USB` is active. |
| **Folder allowlist misses nested tracks** | Resolve canonical paths consistently and match subdirectories cleanly in `DirectoryRuleResolver`. |

---

## 9. Testing & Verification Checklist

- **Unit Tests (TS / Vitest):**
  - `formatDuration()`, `formatQuality()` (FLAC/ALAC/WAV/MP3/OPUS).
  - Synced `.lrc` active line binary search.
  - Listening Profile mock matching precedence.
- **Unit Tests (Kotlin / JUnit):**
  - `ListeningProfile.findBestMatch()` (exact device name, case-insensitive, fallback kind, `autoSwitch = false`).
  - `DirectoryRuleResolver` (`selectedFoldersOnly = true/false`, nested paths, empty allowlist).
  - `LocalLyricsReader` (embedded vs `.lrc`, malformed timestamps).
- **Device Smoke Tests:**
  - Fresh install → grant audio permission → allowlist only 1 music folder → verify WhatsApp/voice notes never appear.
  - Gapless FLAC album playback across screen-off and lockscreen skip/seek.
  - Connect Bluetooth TWS → verify bound profile auto-switches with toast.
  - Toggle `Show Lyrics` off → verify Lyrics button disappears from Now Playing sheet.
  - Verify Dark, AMOLED (`#000000`), and Light themes + dynamic album-art tint.

---

## 10. Licensing & Attribution

If this Capacitor project reuses or ports code from **Kanso** / **PixelPlayer** or bundles `org.jellyfin.media3:media3-ffmpeg-decoder`, keep it licensed under **`GPL-3.0-or-later`** with proper attribution and third-party notices.
