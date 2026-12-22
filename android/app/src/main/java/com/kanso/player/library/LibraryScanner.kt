package com.kanso.player.library

import android.content.ContentUris
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.MediaMetadataRetriever
import android.net.Uri
import android.provider.MediaStore
import android.util.Size
import androidx.palette.graphics.Palette
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import java.io.FileOutputStream

/**
 * Scans MediaStore audio entries, applies Kanso's Selected Folders Only allowlist as the
 * sole folder filter (no hidden duration cutoff), enriches lossless tracks with pure-Kotlin
 * FLAC/ID3 tags, caches album artwork thumbnails for reliable WebView loading, and extracts
 * ambient accent colors via AndroidX Palette.
 */
class LibraryScanner(
    private val context: Context,
    private val database: KansoDatabase,
    private val preferences: KansoPreferences,
) {
    private val artworkDir = File(context.cacheDir, "artwork").apply { mkdirs() }
    private val accentCache = HashMap<Long, String?>()

    /**
     * Scans all audio folders present on the device (ignoring allowlist) so the user can pick
     * folders in the Selected Folders Only checklist.
     */
    suspend fun discoverDirectories(): List<DirectoryEntryRecord> = withContext(Dispatchers.IO) {
        val allowed = preferences.allowedDirectories
        val counts = LinkedHashMap<String, Int>()
        val projection = arrayOf(MediaStore.Audio.Media.DATA)

        runCatching {
            context.contentResolver.query(
                MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                projection,
                null,
                null,
                null,
            )?.use { cursor ->
                val dataCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DATA)
                while (cursor.moveToNext()) {
                    val rawPath = cursor.getString(dataCol) ?: continue
                    val normalized = DirectoryRuleResolver.normalizePath(rawPath)
                    val parent = normalized.substringBeforeLast('/', missingDelimiterValue = "/")
                    counts[parent] = (counts[parent] ?: 0) + 1
                }
            }
        }

        counts.entries
            .map { (path, count) ->
                DirectoryEntryRecord(
                    canonicalPath = path,
                    displayName = formatDisplayName(path),
                    directAudioCount = count,
                    isAllowed = path in allowed,
                )
            }
            .sortedWith(compareByDescending<DirectoryEntryRecord> { it.directAudioCount }.thenBy { it.displayName.lowercase() })
    }

    /**
     * Performs a full local scan applying [DirectoryRuleResolver] strictly.
     * In Selected Folders Only mode, zero selected folders yields an empty library.
     */
    suspend fun rescan(): List<SongRecord> = withContext(Dispatchers.IO) {
        val resolver = DirectoryRuleResolver(
            selectedFoldersOnly = preferences.selectedFoldersOnly,
            allowedDirectories = preferences.allowedDirectories,
        )

        if (resolver.selectedFoldersOnly && preferences.allowedDirectories.isEmpty()) {
            database.replaceAllSongs(emptyList())
            return@withContext emptyList()
        }

        val projection = arrayOf(
            MediaStore.Audio.Media._ID,
            MediaStore.Audio.Media.TITLE,
            MediaStore.Audio.Media.ARTIST,
            MediaStore.Audio.Media.ARTIST_ID,
            MediaStore.Audio.Media.ALBUM,
            MediaStore.Audio.Media.ALBUM_ID,
            MediaStore.Audio.Media.DATA,
            MediaStore.Audio.Media.DURATION,
            MediaStore.Audio.Media.TRACK,
            MediaStore.Audio.Media.YEAR,
            MediaStore.Audio.Media.DATE_ADDED,
            MediaStore.Audio.Media.MIME_TYPE,
            MediaStore.Audio.Media.BITRATE,
        )

        val songs = mutableListOf<SongRecord>()
        runCatching {
            context.contentResolver.query(
                MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                projection,
                null,
                null,
                "${MediaStore.Audio.Media.TITLE} ASC",
            )?.use { cursor ->
                val idCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
                val titleCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE)
                val artistCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST)
                val artistIdCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST_ID)
                val albumCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM)
                val albumIdCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM_ID)
                val dataCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DATA)
                val durationCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)
                val trackCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.TRACK)
                val yearCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.YEAR)
                val dateAddedCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DATE_ADDED)
                val mimeCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.MIME_TYPE)
                val bitrateCol = cursor.getColumnIndex(MediaStore.Audio.Media.BITRATE)

                while (cursor.moveToNext()) {
                    val path = cursor.getString(dataCol) ?: continue
                    if (!resolver.isPathAllowed(path)) continue

                    val id = cursor.getLong(idCol)
                    val albumId = cursor.getLong(albumIdCol)
                    val contentUri = ContentUris.withAppendedId(
                        MediaStore.Audio.Media.EXTERNAL_CONTENT_URI,
                        id,
                    ).toString()

                    val durationMs = cursor.getLong(durationCol).coerceAtLeast(0L)
                    val bitrateBps = if (bitrateCol >= 0 && !cursor.isNull(bitrateCol)) {
                        cursor.getInt(bitrateCol).takeIf { it > 0 }
                    } else {
                        null
                    }

                    val tags = AudioTagReader.readFile(path)
                    val artFile = ensureAlbumArtworkCached(albumId, contentUri)
                    val accentHex = if (artFile != null) resolveAccentHex(albumId, artFile) else null

                    val rawTitle = cursor.getString(titleCol).orEmpty().trim()
                    val fallbackTitle = File(path).nameWithoutExtension.ifEmpty { "Unknown Track" }
                    val rawArtist = cursor.getString(artistCol).orEmpty().trim()
                    val rawAlbum = cursor.getString(albumCol).orEmpty().trim()

                    songs.add(
                        SongRecord(
                            id = id.toString(),
                            title = rawTitle.ifEmpty { fallbackTitle },
                            artist = rawArtist.takeIf { it.isNotEmpty() && !it.equals("<unknown>", true) } ?: "Unknown Artist",
                            artistId = cursor.getLong(artistIdCol),
                            album = rawAlbum.takeIf { it.isNotEmpty() && !it.equals("<unknown>", true) } ?: "Unknown Album",
                            albumId = albumId,
                            path = path,
                            contentUri = contentUri,
                            artworkPath = artFile?.absolutePath,
                            durationMs = durationMs,
                            isFavorite = false, // preserved from favorites table inside replaceAllSongs
                            trackNumber = cursor.getInt(trackCol) % 1000,
                            year = cursor.getInt(yearCol),
                            dateAdded = cursor.getLong(dateAddedCol),
                            mimeType = cursor.getString(mimeCol),
                            bitrateBps = bitrateBps ?: tags.bitrateBps,
                            sampleRateHz = tags.sampleRateHz,
                            bitDepth = tags.bitDepth,
                            accentHex = accentHex,
                            replayGainTrackDb = tags.replayGainTrackDb,
                            replayGainTrackPeak = tags.replayGainTrackPeak,
                            replayGainAlbumDb = tags.replayGainAlbumDb,
                            replayGainAlbumPeak = tags.replayGainAlbumPeak,
                        )
                    )
                }
            }
        }

        database.replaceAllSongs(songs)
        database.getAllSongs()
    }

    private fun ensureAlbumArtworkCached(albumId: Long, songUri: String): File? {
        val target = File(artworkDir, "album_$albumId.jpg")
        if (target.exists() && target.length() > 0L) return target
        val bitmap = loadAlbumBitmap(albumId, songUri) ?: return null
        return try {
            FileOutputStream(target).use { out ->
                bitmap.compress(Bitmap.CompressFormat.JPEG, 88, out)
            }
            bitmap.recycle()
            target
        } catch (_: Exception) {
            bitmap.recycle()
            null
        }
    }

    private fun loadAlbumBitmap(albumId: Long, songUri: String): Bitmap? {
        val albumArtUri = ContentUris.withAppendedId(
            Uri.parse("content://media/external/audio/albumart"),
            albumId,
        )
        runCatching {
            return context.contentResolver.loadThumbnail(albumArtUri, Size(512, 512), null)
        }
        runCatching {
            val retriever = MediaMetadataRetriever()
            try {
                retriever.setDataSource(context, Uri.parse(songUri))
                val art = retriever.embeddedPicture ?: return null
                return BitmapFactory.decodeByteArray(art, 0, art.size)
            } finally {
                runCatching { retriever.release() }
            }
        }
        return null
    }

    private fun resolveAccentHex(albumId: Long, file: File): String? {
        accentCache[albumId]?.let { return it }
        val hex = runCatching {
            val opts = BitmapFactory.Options().apply { inSampleSize = 4 }
            val bmp = BitmapFactory.decodeFile(file.absolutePath, opts) ?: return null
            try {
                val palette = Palette.from(bmp).generate()
                val swatch = palette.vibrantSwatch
                    ?: palette.lightVibrantSwatch
                    ?: palette.mutedSwatch
                    ?: palette.dominantSwatch
                swatch?.rgb?.let { String.format("#%06X", 0xFFFFFF and it) }
            } finally {
                bmp.recycle()
            }
        }.getOrNull()
        accentCache[albumId] = hex
        return hex
    }

    private fun formatDisplayName(canonicalPath: String): String {
        val stripped = canonicalPath
            .removePrefix("/storage/emulated/0/")
            .removePrefix("/sdcard/")
        return if (stripped.isEmpty()) "Internal Storage" else stripped
    }
}
