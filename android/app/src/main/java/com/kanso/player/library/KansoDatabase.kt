package com.kanso.player.library

import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

/**
 * Local SQLite database with FTS4 full-text search and favorite synchronization triggers,
 * avoiding heavy Room/KSP annotation-processing overhead in the Capacitor shell.
 */
class KansoDatabase(context: Context) : SQLiteOpenHelper(context, DB_NAME, null, DB_VERSION) {

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE songs (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                artist TEXT NOT NULL,
                artist_id INTEGER NOT NULL,
                album TEXT NOT NULL,
                album_id INTEGER NOT NULL,
                path TEXT NOT NULL,
                content_uri TEXT NOT NULL,
                artwork_path TEXT,
                duration_ms INTEGER NOT NULL,
                is_favorite INTEGER NOT NULL DEFAULT 0,
                track_number INTEGER NOT NULL DEFAULT 0,
                year INTEGER NOT NULL DEFAULT 0,
                date_added INTEGER NOT NULL DEFAULT 0,
                mime_type TEXT,
                bitrate_bps INTEGER,
                sample_rate_hz INTEGER,
                bit_depth INTEGER,
                accent_hex TEXT,
                rg_track_db REAL,
                rg_track_peak REAL,
                rg_album_db REAL,
                rg_album_peak REAL
            )
            """.trimIndent()
        )
        db.execSQL("CREATE INDEX idx_songs_album_id ON songs(album_id)")
        db.execSQL("CREATE INDEX idx_songs_artist_id ON songs(artist_id)")
        db.execSQL("CREATE INDEX idx_songs_path ON songs(path)")

        db.execSQL(
            """
            CREATE TABLE favorites (
                song_id TEXT PRIMARY KEY,
                is_favorite INTEGER NOT NULL DEFAULT 1
            )
            """.trimIndent()
        )

        db.execSQL(
            """
            CREATE VIRTUAL TABLE songs_fts
            USING fts4(
                song_id,
                title,
                artist,
                album,
                tokenize=unicode61
            )
            """.trimIndent()
        )

        installTriggers(db)
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        installTriggers(db)
    }

    private fun installTriggers(db: SQLiteDatabase) {
        db.execSQL("DROP TRIGGER IF EXISTS trg_favorites_insert_sync")
        db.execSQL("DROP TRIGGER IF EXISTS trg_favorites_update_sync")
        db.execSQL("DROP TRIGGER IF EXISTS trg_favorites_delete_sync")
        db.execSQL("DROP TRIGGER IF EXISTS trg_songs_fts_insert")
        db.execSQL("DROP TRIGGER IF EXISTS trg_songs_fts_update")
        db.execSQL("DROP TRIGGER IF EXISTS trg_songs_fts_delete")

        db.execSQL(
            """
            CREATE TRIGGER trg_favorites_insert_sync
            AFTER INSERT ON favorites
            BEGIN
                UPDATE songs SET is_favorite = NEW.is_favorite WHERE id = NEW.song_id;
            END
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TRIGGER trg_favorites_update_sync
            AFTER UPDATE ON favorites
            BEGIN
                UPDATE songs SET is_favorite = NEW.is_favorite WHERE id = NEW.song_id;
            END
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TRIGGER trg_favorites_delete_sync
            AFTER DELETE ON favorites
            BEGIN
                UPDATE songs SET is_favorite = 0 WHERE id = OLD.song_id;
            END
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TRIGGER trg_songs_fts_insert
            AFTER INSERT ON songs
            BEGIN
                INSERT INTO songs_fts(song_id, title, artist, album)
                VALUES (NEW.id, NEW.title, NEW.artist, NEW.album);
            END
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TRIGGER trg_songs_fts_update
            AFTER UPDATE ON songs
            BEGIN
                DELETE FROM songs_fts WHERE song_id = OLD.id;
                INSERT INTO songs_fts(song_id, title, artist, album)
                VALUES (NEW.id, NEW.title, NEW.artist, NEW.album);
            END
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TRIGGER trg_songs_fts_delete
            AFTER DELETE ON songs
            BEGIN
                DELETE FROM songs_fts WHERE song_id = OLD.id;
            END
            """.trimIndent()
        )
    }

    fun replaceAllSongs(songs: List<SongRecord>) {
        val db = writableDatabase
        db.beginTransaction()
        try {
            val favoriteIds = HashSet<String>()
            db.rawQuery("SELECT song_id FROM favorites WHERE is_favorite = 1", null).use { c ->
                while (c.moveToNext()) favoriteIds.add(c.getString(0))
            }
            db.delete("songs", null, null)
            for (song in songs) {
                val values = ContentValues().apply {
                    put("id", song.id)
                    put("title", song.title)
                    put("artist", song.artist)
                    put("artist_id", song.artistId)
                    put("album", song.album)
                    put("album_id", song.albumId)
                    put("path", song.path)
                    put("content_uri", song.contentUri)
                    put("artwork_path", song.artworkPath)
                    put("duration_ms", song.durationMs)
                    put("is_favorite", if (song.id in favoriteIds) 1 else 0)
                    put("track_number", song.trackNumber)
                    put("year", song.year)
                    put("date_added", song.dateAdded)
                    put("mime_type", song.mimeType)
                    put("bitrate_bps", song.bitrateBps)
                    put("sample_rate_hz", song.sampleRateHz)
                    put("bit_depth", song.bitDepth)
                    put("accent_hex", song.accentHex)
                    put("rg_track_db", song.replayGainTrackDb)
                    put("rg_track_peak", song.replayGainTrackPeak)
                    put("rg_album_db", song.replayGainAlbumDb)
                    put("rg_album_peak", song.replayGainAlbumPeak)
                }
                db.insertWithOnConflict("songs", null, values, SQLiteDatabase.CONFLICT_REPLACE)
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    fun getAllSongs(): List<SongRecord> {
        val db = readableDatabase
        return db.rawQuery("SELECT * FROM songs ORDER BY LOWER(title) ASC", null).use { cursor ->
            buildList {
                while (cursor.moveToNext()) add(cursor.toSongRecord())
            }
        }
    }

    fun getSongById(songId: String): SongRecord? {
        return readableDatabase.rawQuery("SELECT * FROM songs WHERE id = ? LIMIT 1", arrayOf(songId)).use { c ->
            if (c.moveToFirst()) c.toSongRecord() else null
        }
    }

    fun getSongsForAlbum(albumId: Long): List<SongRecord> {
        return readableDatabase.rawQuery(
            "SELECT * FROM songs WHERE album_id = ? ORDER BY track_number ASC, LOWER(title) ASC",
            arrayOf(albumId.toString()),
        ).use { c -> buildList { while (c.moveToNext()) add(c.toSongRecord()) } }
    }

    fun getSongsForArtist(artistId: Long): List<SongRecord> {
        return readableDatabase.rawQuery(
            "SELECT * FROM songs WHERE artist_id = ? ORDER BY LOWER(album) ASC, track_number ASC, LOWER(title) ASC",
            arrayOf(artistId.toString()),
        ).use { c -> buildList { while (c.moveToNext()) add(c.toSongRecord()) } }
    }

    fun getSongsForFolder(folderPath: String): List<SongRecord> {
        val normalized = DirectoryRuleResolver.normalizePath(folderPath)
        return getAllSongs().filter { song ->
            val parent = DirectoryRuleResolver.normalizePath(song.path)
                .substringBeforeLast('/', missingDelimiterValue = "/")
            parent == normalized
        }
    }

    fun searchSongs(query: String): List<SongRecord> {
        val tokens = query.trim().split(Regex("""\s+"""))
            .map { it.replace("\"", "").replace("*", "").trim() }
            .filter { it.isNotEmpty() }
        if (tokens.isEmpty()) return emptyList()
        val ftsQuery = tokens.joinToString(" ") { "$it*" }
        return try {
            readableDatabase.rawQuery(
                """
                SELECT s.* FROM songs s
                INNER JOIN songs_fts f ON f.song_id = s.id
                WHERE songs_fts MATCH ?
                ORDER BY LOWER(s.title) ASC
                LIMIT 100
                """.trimIndent(),
                arrayOf(ftsQuery),
            ).use { c -> buildList { while (c.moveToNext()) add(c.toSongRecord()) } }
        } catch (_: Exception) {
            val like = "%${query.trim()}%"
            readableDatabase.rawQuery(
                "SELECT * FROM songs WHERE title LIKE ? OR artist LIKE ? OR album LIKE ? ORDER BY LOWER(title) ASC LIMIT 100",
                arrayOf(like, like, like),
            ).use { c -> buildList { while (c.moveToNext()) add(c.toSongRecord()) } }
        }
    }

    fun toggleFavorite(songId: String): Boolean {
        val db = writableDatabase
        val currentlyFav = db.rawQuery(
            "SELECT is_favorite FROM favorites WHERE song_id = ? LIMIT 1",
            arrayOf(songId),
        ).use { c -> c.moveToFirst() && c.getInt(0) == 1 }
        val next = !currentlyFav
        if (next) {
            val values = ContentValues().apply {
                put("song_id", songId)
                put("is_favorite", 1)
            }
            db.insertWithOnConflict("favorites", null, values, SQLiteDatabase.CONFLICT_REPLACE)
        } else {
            db.delete("favorites", "song_id = ?", arrayOf(songId))
        }
        return next
    }

    fun getAlbums(songs: List<SongRecord> = getAllSongs()): List<AlbumRecord> {
        return songs.groupBy { it.albumId }
            .map { (albumId, group) ->
                val lead = group.first()
                AlbumRecord(
                    id = albumId,
                    title = lead.album,
                    artist = lead.artist,
                    year = group.maxOfOrNull { it.year } ?: 0,
                    dateAdded = group.maxOfOrNull { it.dateAdded } ?: 0L,
                    artworkPath = group.firstNotNullOfOrNull { it.artworkPath },
                    songCount = group.size,
                    accentHex = group.firstNotNullOfOrNull { it.accentHex },
                )
            }
            .sortedBy { it.title.lowercase() }
    }

    fun getArtists(songs: List<SongRecord> = getAllSongs()): List<ArtistRecord> {
        return songs.groupBy { it.artistId }
            .map { (artistId, group) ->
                ArtistRecord(
                    id = artistId,
                    name = group.first().artist,
                    songCount = group.size,
                )
            }
            .sortedBy { it.name.lowercase() }
    }

    fun getFolders(songs: List<SongRecord> = getAllSongs()): List<FolderRecord> {
        return songs.groupBy {
            DirectoryRuleResolver.normalizePath(it.path)
                .substringBeforeLast('/', missingDelimiterValue = "/")
        }.map { (path, group) ->
            val name = path.substringAfterLast('/').ifEmpty { path }
            FolderRecord(path = path, name = name, songCount = group.size)
        }.sortedBy { it.name.lowercase() }
    }

    private fun Cursor.toSongRecord(): SongRecord = SongRecord(
        id = getString(getColumnIndexOrThrow("id")),
        title = getString(getColumnIndexOrThrow("title")),
        artist = getString(getColumnIndexOrThrow("artist")),
        artistId = getLong(getColumnIndexOrThrow("artist_id")),
        album = getString(getColumnIndexOrThrow("album")),
        albumId = getLong(getColumnIndexOrThrow("album_id")),
        path = getString(getColumnIndexOrThrow("path")),
        contentUri = getString(getColumnIndexOrThrow("content_uri")),
        artworkPath = getStringOrNull("artwork_path"),
        durationMs = getLong(getColumnIndexOrThrow("duration_ms")),
        isFavorite = getInt(getColumnIndexOrThrow("is_favorite")) == 1,
        trackNumber = getInt(getColumnIndexOrThrow("track_number")),
        year = getInt(getColumnIndexOrThrow("year")),
        dateAdded = getLong(getColumnIndexOrThrow("date_added")),
        mimeType = getStringOrNull("mime_type"),
        bitrateBps = getIntOrNull("bitrate_bps"),
        sampleRateHz = getIntOrNull("sample_rate_hz"),
        bitDepth = getIntOrNull("bit_depth"),
        accentHex = getStringOrNull("accent_hex"),
        replayGainTrackDb = getFloatOrNull("rg_track_db"),
        replayGainTrackPeak = getFloatOrNull("rg_track_peak"),
        replayGainAlbumDb = getFloatOrNull("rg_album_db"),
        replayGainAlbumPeak = getFloatOrNull("rg_album_peak"),
    )

    private fun Cursor.getStringOrNull(col: String): String? {
        val idx = getColumnIndexOrThrow(col)
        return if (isNull(idx)) null else getString(idx)
    }

    private fun Cursor.getIntOrNull(col: String): Int? {
        val idx = getColumnIndexOrThrow(col)
        return if (isNull(idx)) null else getInt(idx)
    }

    private fun Cursor.getFloatOrNull(col: String): Float? {
        val idx = getColumnIndexOrThrow(col)
        return if (isNull(idx)) null else getFloat(idx)
    }

    companion object {
        private const val DB_NAME = "kanso_library.db"
        private const val DB_VERSION = 1
    }
}
