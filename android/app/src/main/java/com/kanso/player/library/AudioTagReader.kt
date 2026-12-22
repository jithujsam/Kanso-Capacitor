package com.kanso.player.library

import java.io.File
import java.io.InputStream
import java.nio.charset.Charset
import java.nio.charset.StandardCharsets
import java.util.Locale

/**
 * Lightweight, zero-dependency pure-Kotlin audio tag reader.
 * Reads FLAC STREAMINFO + VORBIS_COMMENT blocks and ID3v2.3/v2.4 frames (TXXX ReplayGain,
 * USLT/SYLT lyrics) so Kanso extracts bit-depth, sample-rate, ReplayGain, and embedded lyrics
 * without heavy native C++ tagging libraries.
 */
object AudioTagReader {
    val EMBEDDED_LYRICS_KEYS = listOf("LYRICS", "SYNCEDLYRICS", "TTML", "UNSYNCEDLYRICS")
    private const val MAX_METADATA_BLOCK_BYTES = 2 * 1024 * 1024 // 2 MB cap per block

    fun readFile(path: String): AudioTags {
        val file = File(path)
        if (!file.exists() || !file.isFile) return AudioTags()
        return try {
            file.inputStream().buffered().use { input ->
                val lower = path.lowercase(Locale.ROOT)
                when {
                    lower.endsWith(".flac") -> readFlac(input)
                    lower.endsWith(".mp3") || lower.endsWith(".aiff") || lower.endsWith(".aif") -> readId3v2(input)
                    else -> AudioTags()
                }
            }
        } catch (_: Exception) {
            AudioTags()
        }
    }

    internal fun readFlac(input: InputStream): AudioTags {
        val header = readExact(input, 4) ?: return AudioTags()
        if (header[0] != 'f'.code.toByte() || header[1] != 'L'.code.toByte() ||
            header[2] != 'a'.code.toByte() || header[3] != 'C'.code.toByte()
        ) {
            return AudioTags()
        }

        var sampleRateHz: Int? = null
        var bitDepth: Int? = null
        var channelCount: Int? = null
        var rgTrackDb: Float? = null
        var rgTrackPeak: Float? = null
        var rgAlbumDb: Float? = null
        var rgAlbumPeak: Float? = null
        val lyrics = LinkedHashMap<String, MutableList<String>>()

        while (true) {
            val blockHeader = readExact(input, 4) ?: break
            val isLast = (blockHeader[0].toInt() and 0x80) != 0
            val blockType = blockHeader[0].toInt() and 0x7F
            val length = ((blockHeader[1].toInt() and 0xFF) shl 16) or
                ((blockHeader[2].toInt() and 0xFF) shl 8) or
                (blockHeader[3].toInt() and 0xFF)

            if (length < 0 || length > MAX_METADATA_BLOCK_BYTES) {
                skipFully(input, length.toLong())
                if (isLast) break
                continue
            }

            when (blockType) {
                0 -> { // STREAMINFO (34 bytes)
                    val data = readExact(input, length) ?: break
                    if (data.size >= 18) {
                        // Bytes 10..17 hold: sampleRate (20 bits), channels-1 (3 bits), bps-1 (5 bits), totalSamples (36 bits)
                        val sr = ((data[10].toInt() and 0xFF) shl 12) or
                            ((data[11].toInt() and 0xFF) shl 4) or
                            ((data[12].toInt() and 0xF0) ushr 4)
                        val ch = ((data[12].toInt() and 0x0E) ushr 1) + 1
                        val bps = (((data[12].toInt() and 0x01) shl 4) or
                            ((data[13].toInt() and 0xF0) ushr 4)) + 1
                        if (sr > 0) sampleRateHz = sr
                        if (ch > 0) channelCount = ch
                        if (bps in 4..64) bitDepth = bps
                    }
                }
                4 -> { // VORBIS_COMMENT
                    val data = readExact(input, length) ?: break
                    parseVorbisComments(data).forEach { (key, value) ->
                        when (key) {
                            "REPLAYGAIN_TRACK_GAIN" -> rgTrackDb = parseGainDb(value)
                            "REPLAYGAIN_TRACK_PEAK" -> rgTrackPeak = value.trim().toFloatOrNull()
                            "REPLAYGAIN_ALBUM_GAIN" -> rgAlbumDb = parseGainDb(value)
                            "REPLAYGAIN_ALBUM_PEAK" -> rgAlbumPeak = value.trim().toFloatOrNull()
                            in EMBEDDED_LYRICS_KEYS -> {
                                if (value.isNotBlank()) {
                                    lyrics.getOrPut(key) { mutableListOf() }.add(value)
                                }
                            }
                        }
                    }
                }
                else -> skipFully(input, length.toLong())
            }

            if (isLast) break
        }

        return AudioTags(
            sampleRateHz = sampleRateHz,
            bitDepth = bitDepth,
            channelCount = channelCount,
            replayGainTrackDb = rgTrackDb,
            replayGainTrackPeak = rgTrackPeak,
            replayGainAlbumDb = rgAlbumDb,
            replayGainAlbumPeak = rgAlbumPeak,
            lyricsFields = lyrics,
        )
    }

    internal fun parseVorbisComments(data: ByteArray): List<Pair<String, String>> {
        var offset = 0
        if (offset + 4 > data.size) return emptyList()
        val vendorLen = readLeInt(data, offset)
        offset += 4
        if (vendorLen < 0 || offset + vendorLen > data.size) return emptyList()
        offset += vendorLen

        if (offset + 4 > data.size) return emptyList()
        val commentCount = readLeInt(data, offset)
        offset += 4
        if (commentCount < 0 || commentCount > 10_000) return emptyList()

        val result = ArrayList<Pair<String, String>>(commentCount.coerceAtMost(64))
        repeat(commentCount) {
            if (offset + 4 > data.size) return result
            val len = readLeInt(data, offset)
            offset += 4
            if (len < 0 || offset + len > data.size) return result
            val entry = String(data, offset, len, StandardCharsets.UTF_8)
            offset += len
            val eq = entry.indexOf('=')
            if (eq > 0) {
                val key = entry.substring(0, eq).trim().uppercase(Locale.ROOT)
                val value = entry.substring(eq + 1)
                result.add(key to value)
            }
        }
        return result
    }

    internal fun readId3v2(input: InputStream): AudioTags {
        val header = readExact(input, 10) ?: return AudioTags()
        if (header[0] != 'I'.code.toByte() || header[1] != 'D'.code.toByte() || header[2] != '3'.code.toByte()) {
            return AudioTags()
        }
        val majorVersion = header[3].toInt() and 0xFF
        if (majorVersion !in 3..4) return AudioTags()
        val tagSize = readSyncSafeInt(header, 6)
        if (tagSize <= 0 || tagSize > MAX_METADATA_BLOCK_BYTES) return AudioTags()
        val flags = header[5].toInt() and 0xFF
        val hasExtendedHeader = (flags and 0x40) != 0

        val body = readExact(input, tagSize) ?: return AudioTags()
        var offset = 0
        if (hasExtendedHeader && offset + 4 <= body.size) {
            val extSize = if (majorVersion == 4) readSyncSafeInt(body, offset) else readBeInt(body, offset)
            offset += if (majorVersion == 4) extSize else (4 + extSize)
        }

        var rgTrackDb: Float? = null
        var rgTrackPeak: Float? = null
        var rgAlbumDb: Float? = null
        var rgAlbumPeak: Float? = null
        val lyrics = LinkedHashMap<String, MutableList<String>>()

        while (offset + 10 <= body.size) {
            if (body[offset] == 0.toByte()) break
            val frameId = String(body, offset, 4, StandardCharsets.ISO_8859_1)
            val frameSize = if (majorVersion == 4) readSyncSafeInt(body, offset + 4) else readBeInt(body, offset + 4)
            offset += 10
            if (frameSize <= 0 || offset + frameSize > body.size) break
            val payload = body.copyOfRange(offset, offset + frameSize)
            offset += frameSize

            when (frameId) {
                "USLT" -> {
                    val text = decodeUsltFrame(payload)
                    if (!text.isNullOrBlank()) {
                        lyrics.getOrPut("UNSYNCEDLYRICS") { mutableListOf() }.add(text)
                    }
                }
                "TXXX" -> {
                    val pair = decodeTxxxFrame(payload)
                    if (pair != null) {
                        val key = pair.first.trim().uppercase(Locale.ROOT)
                        val value = pair.second
                        when (key) {
                            "REPLAYGAIN_TRACK_GAIN" -> rgTrackDb = parseGainDb(value)
                            "REPLAYGAIN_TRACK_PEAK" -> rgTrackPeak = value.trim().toFloatOrNull()
                            "REPLAYGAIN_ALBUM_GAIN" -> rgAlbumDb = parseGainDb(value)
                            "REPLAYGAIN_ALBUM_PEAK" -> rgAlbumPeak = value.trim().toFloatOrNull()
                            "LYRICS", "SYNCEDLYRICS", "UNSYNCEDLYRICS", "TTML" -> {
                                if (value.isNotBlank()) {
                                    lyrics.getOrPut(key) { mutableListOf() }.add(value)
                                }
                            }
                        }
                    }
                }
            }
        }

        return AudioTags(
            replayGainTrackDb = rgTrackDb,
            replayGainTrackPeak = rgTrackPeak,
            replayGainAlbumDb = rgAlbumDb,
            replayGainAlbumPeak = rgAlbumPeak,
            lyricsFields = lyrics,
        )
    }

    internal fun parseGainDb(raw: String?): Float? {
        if (raw.isNullOrBlank()) return null
        val cleaned = raw.trim()
            .lowercase(Locale.ROOT)
            .removeSuffix("db")
            .trim()
            .replace(',', '.')
        return cleaned.toFloatOrNull()
    }

    private fun decodeUsltFrame(payload: ByteArray): String? {
        if (payload.size < 4) return null
        val encoding = payload[0].toInt() and 0xFF
        val charset = id3Charset(encoding)
        val termLen = if (encoding == 1 || encoding == 2) 2 else 1
        val descStart = 4 // skip encoding (1) + language (3)
        val descEnd = findNullTerminator(payload, descStart, termLen) ?: return null
        val textStart = descEnd + termLen
        if (textStart >= payload.size) return null
        return String(payload, textStart, payload.size - textStart, charset).trimEnd('\u0000')
    }

    private fun decodeTxxxFrame(payload: ByteArray): Pair<String, String>? {
        if (payload.size < 2) return null
        val encoding = payload[0].toInt() and 0xFF
        val charset = id3Charset(encoding)
        val termLen = if (encoding == 1 || encoding == 2) 2 else 1
        val descEnd = findNullTerminator(payload, 1, termLen) ?: return null
        val key = String(payload, 1, descEnd - 1, charset)
        val valStart = descEnd + termLen
        if (valStart >= payload.size) return key to ""
        val value = String(payload, valStart, payload.size - valStart, charset).trimEnd('\u0000')
        return key to value
    }

    private fun id3Charset(encoding: Int): Charset = when (encoding) {
        1 -> StandardCharsets.UTF_16
        2 -> StandardCharsets.UTF_16BE
        3 -> StandardCharsets.UTF_8
        else -> StandardCharsets.ISO_8859_1
    }

    private fun findNullTerminator(bytes: ByteArray, start: Int, width: Int): Int? {
        var i = start
        if (width == 2) {
            while (i + 1 < bytes.size) {
                if (bytes[i] == 0.toByte() && bytes[i + 1] == 0.toByte()) return i
                i += 2
            }
        } else {
            while (i < bytes.size) {
                if (bytes[i] == 0.toByte()) return i
                i++
            }
        }
        return null
    }

    private fun readLeInt(bytes: ByteArray, offset: Int): Int =
        (bytes[offset].toInt() and 0xFF) or
            ((bytes[offset + 1].toInt() and 0xFF) shl 8) or
            ((bytes[offset + 2].toInt() and 0xFF) shl 16) or
            ((bytes[offset + 3].toInt() and 0xFF) shl 24)

    private fun readBeInt(bytes: ByteArray, offset: Int): Int =
        ((bytes[offset].toInt() and 0xFF) shl 24) or
            ((bytes[offset + 1].toInt() and 0xFF) shl 16) or
            ((bytes[offset + 2].toInt() and 0xFF) shl 8) or
            (bytes[offset + 3].toInt() and 0xFF)

    private fun readSyncSafeInt(bytes: ByteArray, offset: Int): Int =
        ((bytes[offset].toInt() and 0x7F) shl 21) or
            ((bytes[offset + 1].toInt() and 0x7F) shl 14) or
            ((bytes[offset + 2].toInt() and 0x7F) shl 7) or
            (bytes[offset + 3].toInt() and 0x7F)

    private fun readExact(input: InputStream, count: Int): ByteArray? {
        val buf = ByteArray(count)
        var read = 0
        while (read < count) {
            val n = input.read(buf, read, count - read)
            if (n < 0) return null
            read += n
        }
        return buf
    }

    private fun skipFully(input: InputStream, count: Long) {
        var remaining = count
        while (remaining > 0) {
            val skipped = input.skip(remaining)
            if (skipped <= 0) {
                if (input.read() < 0) break
                remaining--
            } else {
                remaining -= skipped
            }
        }
    }
}
