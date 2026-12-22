package com.kanso.player.widget

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.widget.RemoteViews
import com.kanso.player.MainActivity
import com.kanso.player.R
import com.kanso.player.audio.PlaybackService
import com.kanso.player.library.SongRecord
import java.io.File

/**
 * Minimal 4x1 home-screen playback bar widget built with lightweight native RemoteViews
 * (no Compose/Glance runtime overhead inside the Capacitor APK).
 */
class KansoBarWidget4x1 : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray,
    ) {
        val svc = PlaybackService.instance
        val song = svc?.currentSong()
        val isPlaying = svc?.isPlaying() ?: false
        appWidgetIds.forEach { widgetId ->
            appWidgetManager.updateAppWidget(widgetId, buildRemoteViews(context, song, isPlaying))
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        val serviceAction = when (intent.action) {
            ACTION_PLAY_PAUSE -> PlaybackService.ACTION_PLAY_PAUSE
            ACTION_NEXT -> PlaybackService.ACTION_NEXT
            ACTION_PREVIOUS -> PlaybackService.ACTION_PREVIOUS
            else -> return
        }
        val serviceIntent = Intent(context, PlaybackService::class.java).setAction(serviceAction)
        runCatching { context.startService(serviceIntent) }
    }

    companion object {
        const val ACTION_PLAY_PAUSE = "com.kanso.player.widget.PLAY_PAUSE"
        const val ACTION_NEXT = "com.kanso.player.widget.NEXT"
        const val ACTION_PREVIOUS = "com.kanso.player.widget.PREVIOUS"

        fun updateAll(context: Context, song: SongRecord?, isPlaying: Boolean) {
            val mgr = AppWidgetManager.getInstance(context)
            val ids = mgr.getAppWidgetIds(ComponentName(context, KansoBarWidget4x1::class.java))
            if (ids.isEmpty()) return
            val views = buildRemoteViews(context, song, isPlaying)
            ids.forEach { mgr.updateAppWidget(it, views) }
        }

        private fun buildRemoteViews(
            context: Context,
            song: SongRecord?,
            isPlaying: Boolean,
        ): RemoteViews {
            val views = RemoteViews(context.packageName, R.layout.widget_bar_4x1)
            views.setTextViewText(R.id.widget_title, song?.title ?: "Kanso")
            views.setTextViewText(R.id.widget_artist, song?.artist ?: "Tap to listen")

            val artFile = song?.artworkPath?.let(::File)?.takeIf { it.exists() && it.length() > 0L }
            if (artFile != null) {
                val opts = BitmapFactory.Options().apply { inSampleSize = 2 }
                val bmp = runCatching { BitmapFactory.decodeFile(artFile.absolutePath, opts) }.getOrNull()
                if (bmp != null) {
                    views.setImageViewBitmap(R.id.widget_art, bmp)
                } else {
                    views.setImageViewResource(R.id.widget_art, android.R.drawable.ic_media_play)
                }
            } else {
                views.setImageViewResource(R.id.widget_art, android.R.drawable.ic_media_play)
            }

            views.setImageViewResource(
                R.id.widget_btn_play_pause,
                if (isPlaying) android.R.drawable.ic_media_pause else android.R.drawable.ic_media_play,
            )

            val openIntent = PendingIntent.getActivity(
                context,
                0,
                Intent(context, MainActivity::class.java),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
            views.setOnClickPendingIntent(R.id.widget_root, openIntent)
            views.setOnClickPendingIntent(R.id.widget_btn_prev, broadcastIntent(context, ACTION_PREVIOUS, 1))
            views.setOnClickPendingIntent(R.id.widget_btn_play_pause, broadcastIntent(context, ACTION_PLAY_PAUSE, 2))
            views.setOnClickPendingIntent(R.id.widget_btn_next, broadcastIntent(context, ACTION_NEXT, 3))
            return views
        }

        private fun broadcastIntent(context: Context, action: String, reqCode: Int): PendingIntent {
            val intent = Intent(context, KansoBarWidget4x1::class.java).setAction(action)
            return PendingIntent.getBroadcast(
                context,
                reqCode,
                intent,
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT,
            )
        }
    }
}
