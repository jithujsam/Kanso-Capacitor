package com.kanso.player.library

import java.io.File

data class SyncedLyricLine(val timeMs: Long, val line: String)

data class LyricsPayload(
    val plain: List<String>? = null,
    val synced: List<SyncedLyricLine>? = null,
)

/**
 * Local-only lyrics reader parsing sibling .lrc sidecar files with zero network access.
 */
object LocalLyricsReader {
    private val TIMESTAMP_REGEX = Regex("""\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?]""")

    fun readSidecarForAudio(audioPath: String): LyricsPayload? {
        val audioFile = File(audioPath)
        val lrcFile = File(audioFile.parentFile, "${audioFile.nameWithoutExtension}.lrc")
        if (!lrcFile.exists() || !lrcFile.isFile) return null
        return parseLrc(lrcFile.readText(Charsets.UTF_8))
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
