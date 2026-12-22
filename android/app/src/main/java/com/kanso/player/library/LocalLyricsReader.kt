package com.kanso.player.library

import android.util.LruCache
import java.io.File

data class SyncedLyricLine(val timeMs: Long, val line: String)

data class LyricsPayload(
    val plain: List<String>? = null,
    val synced: List<SyncedLyricLine>? = null,
) {
    fun hasContent(): Boolean = !synced.isNullOrEmpty() || !plain.isNullOrEmpty()

    fun containsReplacementChar(): Boolean =
        plain.orEmpty().any { REPLACEMENT_CHAR in it } ||
            synced.orEmpty().any { REPLACEMENT_CHAR in it.line }

    private companion object {
        const val REPLACEMENT_CHAR = '\uFFFD'
    }
}

/**
 * Local-only lyrics reader with zero network access:
 * 1. Checks embedded tags (LYRICS, SYNCEDLYRICS, TTML, UNSYNCEDLYRICS) via [AudioTagReader].
 * 2. Prefers synced lyrics over plain lyrics and rejects damaged UTF (U+FFFD) text.
 * 3. Falls back to sibling `.lrc` sidecar files.
 * 4. Caches results in an in-memory LRU cache (150 entries).
 */
object LocalLyricsReader {
    private val TIMESTAMP_REGEX = Regex("""\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?]""")
    private val cache = LruCache<String, LyricsPayload>(150)

    fun readForAudio(audioPath: String): LyricsPayload {
        cache.get(audioPath)?.let { return it }

        val embedded = readEmbeddedForAudio(audioPath)
        val result = when {
            embedded != null && !embedded.synced.isNullOrEmpty() -> embedded
            else -> readSidecarForAudio(audioPath) ?: embedded ?: LyricsPayload()
        }

        if (result.hasContent()) {
            cache.put(audioPath, result)
        }
        return result
    }

    fun clearCache() {
        cache.evictAll()
    }

    fun readEmbeddedForAudio(audioPath: String): LyricsPayload? {
        val tags = AudioTagReader.readFile(audioPath)
        return selectBestEmbeddedLyrics(tags.lyricsFields)
    }

    internal fun selectBestEmbeddedLyrics(fields: Map<String, List<String>>): LyricsPayload? {
        var firstPlain: LyricsPayload? = null
        for (key in AudioTagReader.EMBEDDED_LYRICS_KEYS) {
            for (raw in fields[key].orEmpty()) {
                if (raw.isBlank()) continue
                val parsed = parseLrc(raw)
                if (!parsed.hasContent() || parsed.containsReplacementChar()) continue
                if (!parsed.synced.isNullOrEmpty()) return parsed
                if (firstPlain == null) firstPlain = parsed
            }
        }
        return firstPlain
    }

    fun readSidecarForAudio(audioPath: String): LyricsPayload? {
        val audioFile = File(audioPath)
        val lrcFile = File(audioFile.parentFile, "${audioFile.nameWithoutExtension}.lrc")
        if (!lrcFile.exists() || !lrcFile.isFile) return null
        val parsed = parseLrc(lrcFile.readText(Charsets.UTF_8))
        return if (parsed.hasContent() && !parsed.containsReplacementChar()) parsed else null
    }

    fun parseLrc(raw: String): LyricsPayload {
        val synced = mutableListOf<SyncedLyricLine>()
        val plain = mutableListOf<String>()

        raw.lineSequence().forEach { line ->
            val trimmed = line.trim()
            if (trimmed.isEmpty()) return@forEach

            val matches = TIMESTAMP_REGEX.findAll(trimmed).toList()
            if (matches.isEmpty()) {
                // Skip metadata tags like [ar:...], [ti:...], [al:...]
                if (!trimmed.startsWith("[") || !trimmed.endsWith("]")) {
                    plain.add(trimmed)
                }
                return@forEach
            }

            val text = trimmed.replace(TIMESTAMP_REGEX, "").trim()
            matches.forEach { m ->
                val minutes = m.groupValues[1].toLongOrNull() ?: return@forEach
                val seconds = m.groupValues[2].toLongOrNull() ?: return@forEach
                if (seconds >= 60) return@forEach
                val fracRaw = m.groupValues[3]
                val millis = when (fracRaw.length) {
                    0 -> 0L
                    1 -> (fracRaw.toLongOrNull() ?: 0L) * 100L
                    2 -> (fracRaw.toLongOrNull() ?: 0L) * 10L
                    else -> fracRaw.take(3).toLongOrNull() ?: 0L
                }
                val totalMs = minutes * 60_000L + seconds * 1_000L + millis
                synced.add(SyncedLyricLine(totalMs, text))
            }
        }

        return if (synced.isNotEmpty()) {
            LyricsPayload(plain = null, synced = synced.sortedBy { it.timeMs })
        } else {
            LyricsPayload(plain = plain.takeIf { it.isNotEmpty() }, synced = null)
        }
    }
}
