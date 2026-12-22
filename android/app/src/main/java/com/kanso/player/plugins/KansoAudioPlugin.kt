package com.kanso.player.plugins

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.content.ContextCompat
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import com.kanso.player.KansoRuntime
import com.kanso.player.audio.AudioOutputDeviceInfo
import com.kanso.player.audio.AudioOutputMode
import com.kanso.player.audio.EqualizerDsp
import com.kanso.player.audio.EqualizerPreset
import com.kanso.player.audio.ListeningGearType
import com.kanso.player.audio.ListeningProfile
import com.kanso.player.audio.PlaybackService
import com.kanso.player.library.AlbumRecord
import com.kanso.player.library.ArtistRecord
import com.kanso.player.library.DirectoryEntryRecord
import com.kanso.player.library.FolderRecord
import com.kanso.player.library.LocalLyricsReader
import com.kanso.player.library.SongRecord
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.util.Locale

@CapacitorPlugin(
    name = "KansoAudio",
    permissions = [
        Permission(strings = [Manifest.permission.READ_MEDIA_AUDIO], alias = "audio"),
        Permission(strings = [Manifest.permission.READ_EXTERNAL_STORAGE], alias = "storage"),
        Permission(strings = [Manifest.permission.POST_NOTIFICATIONS], alias = "notifications"),
        Permission(strings = [Manifest.permission.BLUETOOTH_CONNECT], alias = "bluetooth"),
    ],
)
class KansoAudioPlugin : Plugin() {

    private val pluginScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var tickJob: Job? = null

    override fun load() {
        super.load()
        KansoRuntime.ensureInitialized(context)
        startPlaybackService()

        pluginScope.launch {
            PlaybackService.playbackChanged.collectLatest {
                notifyListeners("playbackState", buildPlaybackStateJson())
            }
        }
        pluginScope.launch {
            KansoRuntime.profileManager.profileSwitchedEvents.collect { profile ->
                notifyListeners("profileSwitched", JSObject().put("profile", profile.toJson()))
            }
        }
        pluginScope.launch {
            KansoRuntime.profileManager.outputs.collectLatest { devices ->
                val arr = JSArray().apply { devices.forEach { put(it.toJson()) } }
                notifyListeners("audioOutputsChanged", JSObject().put("devices", arr))
            }
        }
        tickJob = pluginScope.launch {
            while (isActive) {
                val svc = PlaybackService.instance
                if (svc != null && svc.isPlaying()) {
                    notifyListeners("positionTick", JSObject().put("positionMs", svc.positionMs()))
                }
                delay(250L)
            }
        }
    }

    override fun handleOnDestroy() {
        tickJob?.cancel()
        pluginScope.cancel()
        super.handleOnDestroy()
    }

    private fun startPlaybackService() {
        val intent = Intent(context, PlaybackService::class.java)
        runCatching { context.startService(intent) }
    }

    // ---- Permissions & Library ----

    @PluginMethod
    override fun checkPermissions(call: PluginCall) {
        val audioGranted = hasAudioPermission()
        val notificationsGranted = hasNotificationPermission()
        call.resolve(
            JSObject()
                .put("audioGranted", audioGranted)
                .put("notificationsGranted", notificationsGranted)
        )
    }

    @PluginMethod
    override fun requestPermissions(call: PluginCall) {
        val aliases = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            aliases.add("audio")
            aliases.add("notifications")
        } else {
            aliases.add("storage")
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            aliases.add("bluetooth")
        }
        requestPermissionForAliases(aliases.toTypedArray(), call, "permissionsCallback")
    }

    @PermissionCallback
    private fun permissionsCallback(call: PluginCall) {
        val audioGranted = hasAudioPermission() ||
            getPermissionState("audio") == PermissionState.GRANTED ||
            getPermissionState("storage") == PermissionState.GRANTED
        val notifGranted = hasNotificationPermission()
        if (audioGranted) {
            pluginScope.launch {
                KansoRuntime.scanner.rescan()
                notifyListeners("libraryUpdated", JSObject())
            }
        }
        call.resolve(
            JSObject()
                .put("audioGranted", audioGranted)
                .put("notificationsGranted", notifGranted)
        )
    }

    @PluginMethod
    fun rescanLibrary(call: PluginCall) {
        pluginScope.launch {
            KansoRuntime.scanner.rescan()
            notifyListeners("libraryUpdated", JSObject())
            call.resolve()
        }
    }

    @PluginMethod
    fun getLibrarySnapshot(call: PluginCall) {
        pluginScope.launch(Dispatchers.IO) {
            val songs = KansoRuntime.database.getAllSongs()
            val albums = KansoRuntime.database.getAlbums(songs)
            val artists = KansoRuntime.database.getArtists(songs)
            val folders = KansoRuntime.database.getFolders(songs)
            call.resolve(
                JSObject()
                    .put("songs", JSArray().apply { songs.forEach { put(it.toJson()) } })
                    .put("albums", JSArray().apply { albums.forEach { put(it.toJson()) } })
                    .put("artists", JSArray().apply { artists.forEach { put(it.toJson()) } })
                    .put("folders", JSArray().apply { folders.forEach { put(it.toJson()) } })
            )
        }
    }

    @PluginMethod
    fun getSongsForAlbum(call: PluginCall) {
        val albumId = call.getLong("albumId") ?: call.getInt("albumId")?.toLong() ?: return call.reject("Missing albumId")
        pluginScope.launch(Dispatchers.IO) {
            val songs = KansoRuntime.database.getSongsForAlbum(albumId)
            call.resolve(JSObject().put("songs", JSArray().apply { songs.forEach { put(it.toJson()) } }))
        }
    }

    @PluginMethod
    fun getSongsForArtist(call: PluginCall) {
        val artistId = call.getLong("artistId") ?: call.getInt("artistId")?.toLong() ?: return call.reject("Missing artistId")
        pluginScope.launch(Dispatchers.IO) {
            val songs = KansoRuntime.database.getSongsForArtist(artistId)
            call.resolve(JSObject().put("songs", JSArray().apply { songs.forEach { put(it.toJson()) } }))
        }
    }

    @PluginMethod
    fun getSongsForFolder(call: PluginCall) {
        val path = call.getString("path") ?: return call.reject("Missing path")
        pluginScope.launch(Dispatchers.IO) {
            val songs = KansoRuntime.database.getSongsForFolder(path)
            call.resolve(JSObject().put("songs", JSArray().apply { songs.forEach { put(it.toJson()) } }))
        }
    }

    @PluginMethod
    fun toggleFavorite(call: PluginCall) {
        val songId = call.getString("songId") ?: return call.reject("Missing songId")
        val next = KansoRuntime.database.toggleFavorite(songId)
        notifyListeners("libraryUpdated", JSObject())
        call.resolve(JSObject().put("isFavorite", next))
    }

    // ---- Folder Allowlist ----

    @PluginMethod
    fun getFolderSettings(call: PluginCall) {
        pluginScope.launch {
            val dirs = KansoRuntime.scanner.discoverDirectories()
            call.resolve(
                JSObject()
                    .put("selectedFoldersOnly", KansoRuntime.preferences.selectedFoldersOnly)
                    .put("directories", JSArray().apply { dirs.forEach { put(it.toJson()) } })
            )
        }
    }

    @PluginMethod
    fun setSelectedFoldersOnly(call: PluginCall) {
        val enabled = call.getBoolean("enabled") ?: false
        KansoRuntime.preferences.selectedFoldersOnly = enabled
        pluginScope.launch {
            KansoRuntime.scanner.rescan()
            notifyListeners("libraryUpdated", JSObject())
            call.resolve()
        }
    }

    @PluginMethod
    fun toggleFolderAllowed(call: PluginCall) {
        val path = call.getString("path") ?: return call.reject("Missing path")
        KansoRuntime.preferences.toggleFolderAllowed(path)
        pluginScope.launch {
            KansoRuntime.scanner.rescan()
            notifyListeners("libraryUpdated", JSObject())
            call.resolve()
        }
    }

    // ---- Playback ----

    @PluginMethod
    fun playQueue(call: PluginCall) {
        val rawIds = call.getArray("songIds") ?: return call.reject("Missing songIds")
        val startSongId = call.getString("startSongId") ?: ""
        val shuffle = call.getBoolean("shuffle") ?: false
        val ids = (0 until rawIds.length()).mapNotNull { rawIds.optString(it).takeIf { s -> s.isNotEmpty() } }

        pluginScope.launch(Dispatchers.IO) {
            val allById = KansoRuntime.database.getAllSongs().associateBy { it.id }
            val ordered = ids.mapNotNull { allById[it] }
            launch(Dispatchers.Main.immediate) {
                PlaybackService.runOrQueue(context) { svc ->
                    svc.playQueue(ordered, startSongId, shuffle)
                }
                call.resolve()
            }
        }
    }

    @PluginMethod
    fun playPause(call: PluginCall) {
        PlaybackService.runOrQueue(context) { it.playPause() }
        call.resolve()
    }

    @PluginMethod
    fun next(call: PluginCall) {
        PlaybackService.runOrQueue(context) { it.next() }
        call.resolve()
    }

    @PluginMethod
    fun previous(call: PluginCall) {
        PlaybackService.runOrQueue(context) { it.previous() }
        call.resolve()
    }

    @PluginMethod
    fun seekTo(call: PluginCall) {
        val pos = call.getLong("positionMs") ?: call.getDouble("positionMs")?.toLong() ?: 0L
        PlaybackService.runOrQueue(context) { it.seekTo(pos) }
        call.resolve()
    }

    @PluginMethod
    fun toggleShuffle(call: PluginCall) {
        PlaybackService.runOrQueue(context) { it.toggleShuffle() }
        call.resolve()
    }

    @PluginMethod
    fun cycleRepeatMode(call: PluginCall) {
        PlaybackService.runOrQueue(context) { it.cycleRepeatMode() }
        call.resolve()
    }

    @PluginMethod
    fun addToQueue(call: PluginCall) {
        val songId = call.getString("songId") ?: return call.reject("Missing songId")
        val playNext = call.getBoolean("playNext") ?: false
        val song = KansoRuntime.database.getSongById(songId)
        if (song != null) PlaybackService.runOrQueue(context) { it.addToQueue(song, playNext) }
        call.resolve()
    }

    @PluginMethod
    fun removeFromQueue(call: PluginCall) {
        val songId = call.getString("songId") ?: return call.reject("Missing songId")
        PlaybackService.runOrQueue(context) { it.removeFromQueue(songId) }
        call.resolve()
    }

    @PluginMethod
    fun getPlaybackState(call: PluginCall) {
        call.resolve(buildPlaybackStateJson())
    }

    // ---- Lyrics (Local-Only) ----

    @PluginMethod
    fun getLyrics(call: PluginCall) {
        val songId = call.getString("songId") ?: return call.reject("Missing songId")
        pluginScope.launch(Dispatchers.IO) {
            val song = KansoRuntime.database.getSongById(songId)
            val payload = if (song != null) LocalLyricsReader.readForAudio(song.path) else null
            val out = JSObject()
            if (payload?.plain != null) {
                out.put("plain", JSArray().apply { payload.plain.forEach { put(it) } })
            } else {
                out.put("plain", JSObject.NULL)
            }
            if (payload?.synced != null) {
                out.put(
                    "synced",
                    JSArray().apply {
                        payload.synced.forEach { line ->
                            put(JSObject().put("timeMs", line.timeMs).put("line", line.line))
                        }
                    },
                )
            } else {
                out.put("synced", JSObject.NULL)
            }
            call.resolve(out)
        }
    }

    // ---- Audio Output & Mode ----

    @PluginMethod
    fun getAudioOutputs(call: PluginCall) {
        KansoRuntime.profileManager.refresh(autoApply = false)
        val devices = KansoRuntime.profileManager.outputs.value
        call.resolve(JSObject().put("devices", JSArray().apply { devices.forEach { put(it.toJson()) } }))
    }

    @PluginMethod
    fun selectAudioOutput(call: PluginCall) {
        val deviceId = call.getInt("deviceId") ?: return call.reject("Missing deviceId")
        KansoRuntime.profileManager.selectOutputDevice(deviceId)
        call.resolve()
    }

    @PluginMethod
    fun setAudioOutputMode(call: PluginCall) {
        val modeName = call.getString("mode") ?: AudioOutputMode.SYSTEM_DEFAULT.name
        val mode = runCatching { AudioOutputMode.valueOf(modeName) }.getOrDefault(AudioOutputMode.SYSTEM_DEFAULT)
        PlaybackService.instance?.setOutputMode(mode)
        call.resolve()
    }

    @PluginMethod
    fun setReplayGainEnabled(call: PluginCall) {
        val enabled = call.getBoolean("enabled") ?: false
        PlaybackService.instance?.setReplayGainEnabled(enabled)
        call.resolve()
    }

    @PluginMethod
    fun setSleepTimer(call: PluginCall) {
        val minutes = call.getInt("minutes") ?: 0
        PlaybackService.instance?.setSleepTimer(minutes)
        call.resolve()
    }

    // ---- EQ & Listening Profiles ----

    @PluginMethod
    fun getEqualizerState(call: PluginCall) {
        call.resolve(buildEqualizerJson())
    }

    @PluginMethod
    fun setEqualizerEnabled(call: PluginCall) {
        KansoRuntime.equalizerManager.setEnabled(call.getBoolean("enabled") ?: false)
        call.resolve()
    }

    @PluginMethod
    fun selectPreset(call: PluginCall) {
        val id = call.getString("presetId") ?: EqualizerPreset.BUILT_IN.first().id
        KansoRuntime.equalizerManager.applyPreset(id)
        call.resolve(buildEqualizerJson())
    }

    @PluginMethod
    fun setBandLevel(call: PluginCall) {
        val idx = call.getInt("bandIndex") ?: return call.reject("Missing bandIndex")
        val level = call.getDouble("levelDb")?.toFloat() ?: 0f
        KansoRuntime.equalizerManager.setBandLevel(idx, level)
        call.resolve()
    }

    @PluginMethod
    fun setBassBoost(call: PluginCall) {
        KansoRuntime.equalizerManager.setBassBoost(
            enabled = call.getBoolean("enabled") ?: false,
            strength = call.getInt("strength") ?: 0,
        )
        call.resolve()
    }

    @PluginMethod
    fun setVirtualizer(call: PluginCall) {
        KansoRuntime.equalizerManager.setVirtualizer(
            enabled = call.getBoolean("enabled") ?: false,
            strength = call.getInt("strength") ?: 0,
        )
        call.resolve()
    }

    @PluginMethod
    fun setLoudness(call: PluginCall) {
        KansoRuntime.equalizerManager.setLoudness(
            enabled = call.getBoolean("enabled") ?: false,
            gainMb = call.getInt("gainMb") ?: 0,
        )
        call.resolve()
    }

    @PluginMethod
    fun getListeningProfiles(call: PluginCall) {
        val mgr = KansoRuntime.profileManager
        call.resolve(
            JSObject()
                .put("profiles", JSArray().apply { mgr.profiles.value.forEach { put(it.toJson()) } })
                .put("activeProfileId", mgr.activeProfileId.value ?: JSObject.NULL)
                .put("autoSwitchEnabled", mgr.autoSwitchEnabled)
        )
    }

    @PluginMethod
    fun applyListeningProfile(call: PluginCall) {
        val id = call.getString("profileId") ?: return call.reject("Missing profileId")
        KansoRuntime.profileManager.applyProfileManually(id)
        call.resolve()
    }

    @PluginMethod
    fun saveCurrentAsProfile(call: PluginCall) {
        val name = call.getString("name") ?: "Profile"
        val gearName = call.getString("gearType") ?: ListeningGearType.CUSTOM.name
        val gear = runCatching { ListeningGearType.valueOf(gearName) }.getOrDefault(ListeningGearType.CUSTOM)
        val profile = KansoRuntime.profileManager.saveCurrentAsProfile(
            name = name,
            gearType = gear,
            bindCurrentDevice = call.getBoolean("bindCurrentDevice") ?: false,
            bindKindOnly = call.getBoolean("bindKindOnly") ?: false,
            autoSwitch = call.getBoolean("autoSwitch") ?: true,
        )
        call.resolve(JSObject().put("profile", profile.toJson()))
    }

    @PluginMethod
    fun deleteListeningProfile(call: PluginCall) {
        val id = call.getString("profileId") ?: return call.reject("Missing profileId")
        KansoRuntime.profileManager.deleteProfile(id)
        call.resolve()
    }

    @PluginMethod
    fun setAutoSwitchEnabled(call: PluginCall) {
        KansoRuntime.profileManager.autoSwitchEnabled = call.getBoolean("enabled") ?: true
        call.resolve()
    }

    // ---- App Updates (GitHub Releases) ----

    @PluginMethod
    fun getAppVersion(call: PluginCall) {
        val (name, code) = com.kanso.player.update.AppUpdateManager.currentVersion(context)
        call.resolve(JSObject().put("versionName", name).put("versionCode", code))
    }

    @PluginMethod
    fun checkForUpdates(call: PluginCall) {
        pluginScope.launch {
            runCatching { com.kanso.player.update.AppUpdateManager.checkForUpdates(context) }
                .onSuccess { info ->
                    call.resolve(
                        JSObject()
                            .put("available", info.available)
                            .put("currentVersion", info.currentVersion)
                            .put("latestVersion", info.latestVersion)
                            .put("releaseNotes", info.releaseNotes)
                            .put("assetName", info.assetName ?: JSObject.NULL)
                            .put("assetSizeBytes", info.assetSizeBytes)
                            .put("downloadUrl", info.downloadUrl ?: JSObject.NULL)
                            .put("sha256", info.sha256 ?: JSObject.NULL)
                            .put("publishedAt", info.publishedAt ?: JSObject.NULL)
                    )
                }
                .onFailure { err ->
                    call.reject(err.message ?: "Failed to check for updates")
                }
        }
    }

    @PluginMethod
    fun downloadAndInstallUpdate(call: PluginCall) {
        val url = call.getString("downloadUrl") ?: return call.reject("Missing downloadUrl")
        val assetName = call.getString("assetName") ?: "kanso-update.apk"
        val sha256 = call.getString("sha256")
        pluginScope.launch {
            runCatching {
                com.kanso.player.update.AppUpdateManager.downloadAndInstall(
                    context = context,
                    downloadUrl = url,
                    assetName = assetName,
                    expectedSha256 = sha256,
                ) { pct, downloaded, total ->
                    notifyListeners(
                        "updateDownloadProgress",
                        JSObject()
                            .put("progress", pct)
                            .put("downloadedBytes", downloaded)
                            .put("totalBytes", total),
                    )
                }
            }
                .onSuccess { result ->
                    val status = when (result) {
                        com.kanso.player.update.InstallResult.INSTALLING -> "installing"
                        com.kanso.player.update.InstallResult.PERMISSION_REQUIRED -> "permission_required"
                    }
                    call.resolve(JSObject().put("status", status))
                }
                .onFailure { err ->
                    call.reject(err.message ?: "Update download failed")
                }
        }
    }

    // ---- Serialization helpers ----

    private fun hasAudioPermission(): Boolean {
        val perm = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            Manifest.permission.READ_MEDIA_AUDIO
        } else {
            Manifest.permission.READ_EXTERNAL_STORAGE
        }
        return ContextCompat.checkSelfPermission(context, perm) == PackageManager.PERMISSION_GRANTED
    }

    private fun hasNotificationPermission(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) ==
                PackageManager.PERMISSION_GRANTED
        } else {
            true
        }
    }

    private fun toArtworkUrl(absPath: String?): Any {
        if (absPath.isNullOrBlank()) return JSObject.NULL
        val localBase = bridge?.localUrl ?: "https://localhost"
        return "$localBase/_capacitor_file_$absPath"
    }

    private fun buildPlaybackStateJson(): JSObject {
        val svc = PlaybackService.instance
        val current = svc?.currentSong()
        return JSObject()
            .put("currentSong", current?.toJson() ?: JSObject.NULL)
            .put("isPlaying", svc?.isPlaying() ?: false)
            .put("positionMs", svc?.positionMs() ?: 0L)
            .put("durationMs", svc?.durationMs() ?: 0L)
            .put("isShuffleEnabled", svc?.isShuffle() ?: false)
            .put("repeatMode", svc?.repeatModeInt() ?: 0)
            .put("queue", JSArray().apply { svc?.currentQueue()?.forEach { put(it.toJson()) } })
            .put("accentHex", current?.accentHex ?: JSObject.NULL)
            .put("qualityLabel", current?.let(::formatQualityLabel) ?: JSObject.NULL)
    }

    private fun buildEqualizerJson(): JSObject {
        val mgr = KansoRuntime.equalizerManager
        val fx = mgr.settings.value
        return JSObject()
            .put("enabled", fx.equalizerEnabled)
            .put("presetName", mgr.presetId)
            .put("bandFrequenciesHz", JSArray().apply { EqualizerDsp.BAND_FREQUENCIES_HZ.forEach { put(it) } })
            .put("bandLevelsDb", JSArray().apply { fx.bandLevelsDb.forEach { put(it.toDouble()) } })
            .put("bassBoostEnabled", fx.bassBoostEnabled)
            .put("bassBoostStrength", fx.bassBoostStrength)
            .put("virtualizerEnabled", fx.virtualizerEnabled)
            .put("virtualizerStrength", fx.virtualizerStrength)
            .put("loudnessEnabled", fx.loudnessEnabled)
            .put("loudnessGainMb", fx.loudnessGainMb)
    }

    private fun formatQualityLabel(song: SongRecord): String {
        val ext = song.path.substringAfterLast('.', "").uppercase(Locale.ROOT)
        val parts = mutableListOf<String>()
        if (ext.isNotEmpty()) parts.add(ext)
        song.bitDepth?.let { parts.add("${it}-bit") }
        song.sampleRateHz?.let { sr ->
            val khz = sr / 1000.0
            parts.add(if (sr % 1000 == 0) "${sr / 1000} kHz" else String.format(Locale.US, "%.1f kHz", khz))
        }
        if (parts.size == 1 && song.bitrateBps != null && song.bitrateBps > 0) {
            parts.add("${song.bitrateBps / 1000} kbps")
        }
        return parts.joinToString(" · ")
    }

    private fun SongRecord.toJson(): JSObject = JSObject()
        .put("id", id)
        .put("title", title)
        .put("artist", artist)
        .put("artistId", artistId)
        .put("album", album)
        .put("albumId", albumId)
        .put("path", path)
        .put("artworkUrl", toArtworkUrl(artworkPath))
        .put("durationMs", durationMs)
        .put("isFavorite", isFavorite)
        .put("trackNumber", trackNumber)
        .put("year", year)
        .put("dateAdded", dateAdded)
        .put("mimeType", mimeType ?: JSObject.NULL)
        .put("bitrateBps", bitrateBps ?: JSObject.NULL)
        .put("sampleRateHz", sampleRateHz ?: JSObject.NULL)
        .put("bitDepth", bitDepth ?: JSObject.NULL)
        .put("accentHex", accentHex ?: JSObject.NULL)

    private fun AlbumRecord.toJson(): JSObject = JSObject()
        .put("id", id)
        .put("title", title)
        .put("artist", artist)
        .put("year", year)
        .put("dateAdded", dateAdded)
        .put("artworkUrl", toArtworkUrl(artworkPath))
        .put("songCount", songCount)
        .put("accentHex", accentHex ?: JSObject.NULL)

    private fun ArtistRecord.toJson(): JSObject = JSObject()
        .put("id", id)
        .put("name", name)
        .put("songCount", songCount)

    private fun FolderRecord.toJson(): JSObject = JSObject()
        .put("path", path)
        .put("name", name)
        .put("songCount", songCount)

    private fun DirectoryEntryRecord.toJson(): JSObject = JSObject()
        .put("canonicalPath", canonicalPath)
        .put("displayName", displayName)
        .put("directAudioCount", directAudioCount)
        .put("isAllowed", isAllowed)

    private fun AudioOutputDeviceInfo.toJson(): JSObject = JSObject()
        .put("id", id)
        .put("name", name)
        .put("kind", kind.name)
        .put("isActive", isActive)

    private fun ListeningProfile.toJson(): JSObject = JSObject()
        .put("id", id)
        .put("name", name)
        .put("gearType", gearType.name)
        .put("linkedDeviceName", linkedDeviceName ?: JSObject.NULL)
        .put("linkedOutputKind", linkedOutputKind?.name ?: JSObject.NULL)
        .put("autoSwitch", autoSwitch)
        .put("equalizerEnabled", equalizerEnabled)
        .put("bandLevelsDb", JSArray().apply { bandLevelsDb.forEach { put(it.toDouble()) } })
        .put("bassBoostEnabled", bassBoostEnabled)
        .put("bassBoostStrength", bassBoostStrength)
        .put("virtualizerEnabled", virtualizerEnabled)
        .put("virtualizerStrength", virtualizerStrength)
        .put("loudnessEnabled", loudnessEnabled)
        .put("loudnessGainMb", loudnessGainMb)
}
