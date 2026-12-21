# Kanso (Capacitor)

A minimal, offline-first, local-FLAC Android music player concept built from **[BUILD_PLAN.md](./BUILD_PLAN.md)** using **Capacitor 7**, **React 19**, **TypeScript**, **Tailwind CSS v4**, and core **Kotlin** native modules.

> Reference implementation: [jithujsam/Kanso](https://github.com/jithujsam/Kanso) (`GPL-3.0-or-later`).

## What's Included in the Concept Build (`v0.1.0-concept`)

- **Apple Music-inspired UI Shell:** 3 tabs (**Listen Now**, **Library**, **Search**), dynamic album-art ambient tinting, Dark / AMOLED (`#000000`) / Light themes, Floating Mini-Player with `2px` progress line, and full-screen Now Playing sheet.
- **Inline Now Playing Panes:** **Lyrics** (local-only synced `.lrc` tap-to-seek, completely hidden when `Show Lyrics` is toggled off), **Audio** (output device & Listening Profile switcher), and **Queue**.
- **Equalizer & Listening Profiles:** 10-band EQ (`31 Hz`–`16 kHz`), built-in presets, Bass Boost / Virtualizer / Loudness cards, Listening Profile CRUD + auto-switch toggle, and Bit-Perfect USB DAC bypass indicator.
- **Selected Folders Only (Allowlist Mode):** Segmented toggle (`All Folders` | `Selected Only`) demonstrating live exclusion of `WhatsApp Audio` and `Call Recordings` across Library, Folders, and Search.
- **Native Kotlin Core Modules & JUnit Tests:**
  - `DirectoryRuleResolver.kt` — canonical allowlist filtering for nested paths
  - `ListeningProfile.kt` — deterministic auto-switch `findBestMatch()`
  - `LocalLyricsReader.kt` — offline `.lrc` sidecar parser
- **CI/CD Workflow:** `.github/workflows/build-apk.yml` builds and tests APKs on `v*` tag pushes.

## Local Commands

```bash
# Install dependencies
npm install

# Run TypeScript unit tests (Vitest)
npm test

# Build web bundle & sync to Android
npm run build && npx cap sync android

# Run Kotlin unit tests & assemble debug APK
cd android && ./gradlew testDebugUnitTest assembleDebug --no-daemon
```

## Read the Plan

- **[BUILD_PLAN.md](./BUILD_PLAN.md)** — Full architecture, hybrid WebView/Native split, design tokens, TypeScript plugin contract, and phased roadmap (Phases 0–7).
