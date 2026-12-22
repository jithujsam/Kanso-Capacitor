package com.kanso.player.library

data class SongRecord(
    val id: String,
    val title: String,
    val artist: String,
    val artistId: Long,
    val album: String,
    val albumId: Long,
    val path: String,
    val contentUri: String,
    val artworkPath: String?,
    val durationMs: Long,
    val isFavorite: Boolean,
    val trackNumber: Int,
    val year: Int,
    val dateAdded: Long,
    val mimeType: String?,
    val bitrateBps: Int?,
    val sampleRateHz: Int?,
    val bitDepth: Int?,
    val accentHex: String?,
    val replayGainTrackDb: Float?,
    val replayGainTrackPeak: Float?,
    val replayGainAlbumDb: Float?,
    val replayGainAlbumPeak: Float?,
)

data class AlbumRecord(
    val id: Long,
    val title: String,
    val artist: String,
    val year: Int,
    val dateAdded: Long,
    val artworkPath: String?,
    val songCount: Int,
    val accentHex: String?,
)

data class ArtistRecord(
    val id: Long,
    val name: String,
    val songCount: Int,
)

data class FolderRecord(
    val path: String,
    val name: String,
    val songCount: Int,
)

data class DirectoryEntryRecord(
    val canonicalPath: String,
    val displayName: String,
    val directAudioCount: Int,
    val isAllowed: Boolean,
)

data class AudioTags(
    val sampleRateHz: Int? = null,
    val bitDepth: Int? = null,
    val channelCount: Int? = null,
    val bitrateBps: Int? = null,
    val replayGainTrackDb: Float? = null,
    val replayGainTrackPeak: Float? = null,
    val replayGainAlbumDb: Float? = null,
    val replayGainAlbumPeak: Float? = null,
    /** Raw embedded lyrics values keyed by uppercase canonical name (LYRICS, SYNCEDLYRICS, TTML, UNSYNCEDLYRICS). */
    val lyricsFields: Map<String, List<String>> = emptyMap(),
)
