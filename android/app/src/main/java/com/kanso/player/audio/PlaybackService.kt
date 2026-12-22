package com.kanso.player.audio

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.media.AudioDeviceInfo
import android.net.Uri
import android.os.Build
import android.os.Bundle
import androidx.annotation.OptIn
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.MediaMetadata
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.DefaultRenderersFactory
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.DefaultAudioSink
import androidx.media3.exoplayer.mediacodec.MediaCodecSelector
import androidx.media3.session.DefaultMediaNotificationProvider
import androidx.media3.session.MediaSession
import androidx.media3.session.MediaSessionService
import com.kanso.player.KansoRuntime
import com.kanso.player.MainActivity
import com.kanso.player.R
import com.kanso.player.library.SongRecord
import com.kanso.player.widget.KansoBarWidget4x1
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

/**
 * Foreground Media3 [MediaSessionService] owning Kanso's ExoPlayer instance,
 * system media notification / lock screen controls, 64-bit [EqualizerAudioSink],
 * API 34+ [UsbDacOutputProvider], [AudioDecoderPolicy], [ReplayGainProcessor],
 * sleep timer, continuous [ListeningProfileManager] route watching, and `4x1` widget sync.
 */
@OptIn(UnstableApi::class)
class PlaybackService : MediaSessionService() {

    companion object {
        @Volatile
        var instance: PlaybackService? = null
            private set

        private val pendingActions = mutableListOf<(PlaybackService) -> Unit>()

        private val _playbackChanged = MutableStateFlow(0L)
        val playbackChanged: StateFlow<Long> = _playbackChanged.asStateFlow()

        const val ACTION_PLAY_PAUSE = "com.kanso.player.action.PLAY_PAUSE"
        const val ACTION_NEXT = "com.kanso.player.action.NEXT"
        const val ACTION_PREVIOUS = "com.kanso.player.action.PREVIOUS"

        const val NOTIFICATION_CHANNEL_ID = "kanso_playback"
        const val NOTIFICATION_ID = 1001

        /**
         * Ensures PlaybackService is running in the foreground when needed and executes
         * [action] immediately if ready, or queues it to run as soon as [onCreate] finishes.
         */
        fun runOrQueue(context: Context, action: (PlaybackService) -> Unit) {
            val current = instance
            if (current != null) {
                action(current)
                return
            }
            synchronized(pendingActions) {
                pendingActions.add(action)
            }
            val app = context.applicationContext
            val intent = Intent(app, PlaybackService::class.java)
            runCatching { ContextCompat.startForegroundService(app, intent) }
                .onFailure { runCatching { app.startService(intent) } }
        }
    }

    private lateinit var player: ExoPlayer
    private var mediaSession: MediaSession? = null
    private val serviceScope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val replayGain = ReplayGainProcessor()
    private var sleepTimerJob: Job? = null
    private var activeQueue: List<SongRecord> = emptyList()
    private var currentOutputMode: AudioOutputMode = AudioOutputMode.SYSTEM_DEFAULT

    private val playerListener = object : Player.Listener {
        override fun onMediaItemTransition(mediaItem: MediaItem?, reason: Int) {
            applyReplayGainForCurrent()
            notifyStateChanged()
        }

        override fun onIsPlayingChanged(isPlaying: Boolean) {
            notifyStateChanged()
        }

        override fun onPlaybackStateChanged(playbackState: Int) {
            notifyStateChanged()
        }

        override fun onShuffleModeEnabledChanged(shuffleModeEnabled: Boolean) {
            notifyStateChanged()
        }

        override fun onRepeatModeChanged(repeatMode: Int) {
            notifyStateChanged()
        }

        override fun onVolumeChanged(volume: Float) {
            replayGain.onVolumeChanged(volume)
        }

        override fun onPlayerError(error: PlaybackException) {
            notifyStateChanged()
        }
    }

    override fun onCreate() {
        super.onCreate()
        KansoRuntime.ensureInitialized(this)
        ensureNotificationChannel()

        // Configure Media3's native lock screen / notification controls with Kanso's channel.
        val notificationProvider = DefaultMediaNotificationProvider.Builder(this)
            .setChannelId(NOTIFICATION_CHANNEL_ID)
            .setNotificationId(NOTIFICATION_ID)
            .build()
        setMediaNotificationProvider(notificationProvider)

        currentOutputMode = KansoRuntime.preferences.audioOutputMode
        replayGain.configure(
            enabled = KansoRuntime.preferences.replayGainEnabled,
            useAlbumGain = KansoRuntime.preferences.replayGainAlbumMode,
        )

        player = buildPlayer(currentOutputMode)
        replayGain.captureUserVolume(player.volume)
        player.addListener(playerListener)

        val sessionActivityIntent = PendingIntent.getActivity(
            this,
            0,
            Intent(this, MainActivity::class.java),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
        )
        val session = MediaSession.Builder(this, player)
            .setSessionActivity(sessionActivityIntent)
            .build()
        mediaSession = session
        addSession(session)

        // Promote immediately to avoid Android 8+ startForegroundService timeout crash.
        runCatching {
            startForeground(NOTIFICATION_ID, buildInitialNotification(sessionActivityIntent))
        }

        KansoRuntime.profileManager.startWatching()
        instance = this

        val queued = synchronized(pendingActions) {
            val copy = pendingActions.toList()
            pendingActions.clear()
            copy
        }
        queued.forEach { it(this) }
    }

    private fun ensureNotificationChannel() {
        val mgr = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        if (mgr.getNotificationChannel(NOTIFICATION_CHANNEL_ID) == null) {
            val channel = NotificationChannel(
                NOTIFICATION_CHANNEL_ID,
                "Playback Controls",
                NotificationManager.IMPORTANCE_LOW,
            ).apply {
                description = "Lock screen and notification playback controls"
                setShowBadge(false)
                lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            }
            mgr.createNotificationChannel(channel)
        }
    }

    private fun buildInitialNotification(contentIntent: PendingIntent): Notification {
        return NotificationCompat.Builder(this, NOTIFICATION_CHANNEL_ID)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle("Kanso")
            .setContentText("Ready to play")
            .setContentIntent(contentIntent)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setSilent(true)
            .build()
    }

    override fun onGetSession(controllerInfo: MediaSession.ControllerInfo): MediaSession? = mediaSession

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_PLAY_PAUSE -> playPause()
            ACTION_NEXT -> next()
            ACTION_PREVIOUS -> previous()
        }
        return super.onStartCommand(intent, flags, startId)
    }

    override fun onDestroy() {
        sleepTimerJob?.cancel()
        serviceScope.cancel()
        KansoRuntime.profileManager.stopWatching()
        mediaSession?.run {
            player.release()
            release()
        }
        mediaSession = null
        instance = null
        super.onDestroy()
    }

    private fun buildPlayer(mode: AudioOutputMode): ExoPlayer {
        val renderersFactory = object : DefaultRenderersFactory(this) {
            init {
                setExtensionRendererMode(EXTENSION_RENDERER_MODE_ON)
                setMediaCodecSelector(
                    MediaCodecSelector { mimeType, requiresSecureDecoder, requiresTunnelingDecoder ->
                        val all = MediaCodecSelector.DEFAULT.getDecoderInfos(
                            mimeType,
                            requiresSecureDecoder,
                            requiresTunnelingDecoder,
                        )
                        if (AudioDecoderPolicy.shouldPreferExtensionRenderer(mimeType, mode)) {
                            emptyList()
                        } else {
                            all
                        }
                    }
                )
            }

            override fun buildAudioSink(
                context: Context,
                enableFloatOutput: Boolean,
                enableAudioTrackPlaybackParams: Boolean,
            ): AudioSink {
                val builder = DefaultAudioSink.Builder(context)
                    .setEnableFloatOutput(mode.usesFloatOutput)

                if (mode == AudioOutputMode.BIT_PERFECT_USB && Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                    builder.setAudioOutputProvider(UsbDacOutputProvider(context))
                }

                val innerSink = builder.build()
                return EqualizerAudioSink(innerSink, KansoRuntime.equalizerManager.settings)
            }
        }

        val audioAttrs = AudioAttributes.Builder()
            .setUsage(C.USAGE_MEDIA)
            .setContentType(C.AUDIO_CONTENT_TYPE_MUSIC)
            .build()

        return ExoPlayer.Builder(this, renderersFactory)
            .setAudioAttributes(audioAttrs, true)
            .setHandleAudioBecomingNoisy(true)
            .build()
    }

    fun playQueue(songs: List<SongRecord>, startSongId: String, shuffle: Boolean) {
        if (songs.isEmpty()) return
        activeQueue = songs
        val startIdx = songs.indexOfFirst { it.id == startSongId }.coerceAtLeast(0)
        val items = songs.map(::toMediaItem)
        player.shuffleModeEnabled = shuffle
        player.setMediaItems(items, startIdx, 0L)
        player.prepare()
        player.play()
        applyReplayGainForCurrent()
        notifyStateChanged()
    }

    fun playPause() {
        if (player.isPlaying) {
            player.pause()
        } else {
            player.play()
        }
        notifyStateChanged()
    }

    fun next() {
        if (player.hasNextMediaItem()) {
            player.seekToNextMediaItem()
        } else if (player.mediaItemCount > 0) {
            player.seekTo(0, 0L)
        }
        notifyStateChanged()
    }

    fun previous() {
        if (player.currentPosition > 3_000L) {
            player.seekTo(0L)
        } else if (player.hasPreviousMediaItem()) {
            player.seekToPreviousMediaItem()
        } else {
            player.seekTo(0L)
        }
        notifyStateChanged()
    }

    fun seekTo(positionMs: Long) {
        player.seekTo(positionMs.coerceAtLeast(0L))
        notifyStateChanged()
    }

    fun toggleShuffle() {
        player.shuffleModeEnabled = !player.shuffleModeEnabled
        notifyStateChanged()
    }

    fun cycleRepeatMode() {
        player.repeatMode = when (player.repeatMode) {
            Player.REPEAT_MODE_OFF -> Player.REPEAT_MODE_ALL
            Player.REPEAT_MODE_ALL -> Player.REPEAT_MODE_ONE
            else -> Player.REPEAT_MODE_OFF
        }
        notifyStateChanged()
    }

    fun addToQueue(song: SongRecord, playNext: Boolean) {
        val item = toMediaItem(song)
        val insertIdx = if (playNext && player.mediaItemCount > 0) {
            (player.currentMediaItemIndex + 1).coerceAtMost(player.mediaItemCount)
        } else {
            player.mediaItemCount
        }
        player.addMediaItem(insertIdx, item)
        val mutable = activeQueue.toMutableList()
        mutable.add(insertIdx.coerceIn(0, mutable.size), song)
        activeQueue = mutable
        notifyStateChanged()
    }

    fun removeFromQueue(songId: String) {
        val idx = activeQueue.indexOfFirst { it.id == songId }
        if (idx in 0 until player.mediaItemCount) {
            player.removeMediaItem(idx)
            activeQueue = activeQueue.filterNot { it.id == songId }
            notifyStateChanged()
        }
    }

    fun setOutputMode(mode: AudioOutputMode) {
        if (mode == currentOutputMode) return
        currentOutputMode = mode
        KansoRuntime.preferences.audioOutputMode = mode
        val savedItems = (0 until player.mediaItemCount).map { player.getMediaItemAt(it) }
        val savedIdx = player.currentMediaItemIndex.coerceAtLeast(0)
        val savedPos = player.currentPosition.coerceAtLeast(0L)
        val wasPlaying = player.isPlaying
        val savedShuffle = player.shuffleModeEnabled
        val savedRepeat = player.repeatMode

        player.removeListener(playerListener)
        player.release()
        player = buildPlayer(mode)
        player.addListener(playerListener)
        mediaSession?.player = player
        player.shuffleModeEnabled = savedShuffle
        player.repeatMode = savedRepeat
        if (savedItems.isNotEmpty()) {
            player.setMediaItems(savedItems, savedIdx, savedPos)
            player.prepare()
            if (wasPlaying) player.play()
        }
        notifyStateChanged()
    }

    fun setPreferredAudioDevice(device: AudioDeviceInfo?) {
        player.setPreferredAudioDevice(device)
    }

    fun setReplayGainEnabled(enabled: Boolean) {
        KansoRuntime.preferences.replayGainEnabled = enabled
        replayGain.configure(enabled = enabled, useAlbumGain = KansoRuntime.preferences.replayGainAlbumMode)
        applyReplayGainForCurrent()
    }

    fun setSleepTimer(minutes: Int) {
        sleepTimerJob?.cancel()
        if (minutes <= 0) return
        sleepTimerJob = serviceScope.launch {
            delay(minutes * 60_000L)
            player.pause()
            notifyStateChanged()
        }
    }

    fun currentSong(): SongRecord? {
        val mediaId = player.currentMediaItem?.mediaId ?: return null
        return activeQueue.firstOrNull { it.id == mediaId }
            ?: KansoRuntime.database.getSongById(mediaId)
    }

    fun currentQueue(): List<SongRecord> = activeQueue
    fun isPlaying(): Boolean = player.isPlaying
    fun positionMs(): Long = player.currentPosition.coerceAtLeast(0L)
    fun durationMs(): Long = player.duration.takeIf { it > 0 && it != C.TIME_UNSET } ?: currentSong()?.durationMs ?: 0L
    fun isShuffle(): Boolean = player.shuffleModeEnabled
    fun repeatModeInt(): Int = when (player.repeatMode) {
        Player.REPEAT_MODE_ONE -> 1
        Player.REPEAT_MODE_ALL -> 2
        else -> 0
    }

    private fun applyReplayGainForCurrent() {
        val song = currentSong() ?: return
        val token = replayGain.nextRequestToken()
        player.volume = replayGain.prepareProgrammaticVolume(replayGain.fallbackVolume())
        serviceScope.launch {
            if (!replayGain.isCurrentToken(token)) return@launch
            val mult = replayGain.computeMultiplier(
                trackGainDb = song.replayGainTrackDb,
                trackPeak = song.replayGainTrackPeak,
                albumGainDb = song.replayGainAlbumDb,
                albumPeak = song.replayGainAlbumPeak,
            )
            player.volume = replayGain.prepareProgrammaticVolume(mult)
        }
    }

    private fun notifyStateChanged() {
        _playbackChanged.value = System.currentTimeMillis()
        KansoBarWidget4x1.updateAll(
            context = this,
            song = currentSong(),
            isPlaying = isPlaying(),
        )
    }

    private fun toMediaItem(song: SongRecord): MediaItem {
        val extras = Bundle().apply {
            putString("path", song.path)
        }
        val metadata = MediaMetadata.Builder()
            .setTitle(song.title)
            .setArtist(song.artist)
            .setAlbumTitle(song.album)
            .setArtworkUri(song.artworkPath?.let { Uri.fromFile(java.io.File(it)) })
            .setExtras(extras)
            .build()
        return MediaItem.Builder()
            .setMediaId(song.id)
            .setUri(Uri.parse(song.contentUri))
            .setMediaMetadata(metadata)
            .build()
    }
}
