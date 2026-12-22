package com.kanso.player

import androidx.media3.common.C
import androidx.media3.common.MimeTypes
import com.kanso.player.audio.AudioDecoderPolicy
import com.kanso.player.audio.AudioEffectsSettings
import com.kanso.player.audio.AudioOutputMode
import com.kanso.player.audio.EqualizerDsp
import com.kanso.player.audio.MixerCandidate
import com.kanso.player.audio.ReplayGainProcessor
import com.kanso.player.audio.chooseBitPerfectMixerIndex
import com.kanso.player.library.AudioTagReader
import com.kanso.player.library.LocalLyricsReader
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.nio.charset.StandardCharsets
import kotlin.math.abs

class KansoAudioCoreTest {

    @Test
    fun dspNeutralSettingsAreBypassed() {
        val dsp = EqualizerDsp()
        dsp.configure(48_000, 2)
        dsp.update(AudioEffectsSettings())
        assertTrue(dsp.isBypassed)
    }

    @Test
    fun dspAppliesAutomaticHeadroomAndPreventsClipping() {
        val dsp = EqualizerDsp()
        dsp.configure(48_000, 2)
        val boosted = AudioEffectsSettings(
            equalizerEnabled = true,
            bandLevelsDb = listOf(6f, 6f, 3f, 0f, 0f, 0f, 0f, 0f, 0f, 0f),
            loudnessEnabled = true,
            loudnessGainMb = 800,
        )
        dsp.update(boosted)
        assertFalse(dsp.isBypassed)
        assertTrue("Expected positive headroom reduction", dsp.currentHeadroomDb() > 4.0)
        dsp.reset()

        val frames = 512
        val buf = DoubleArray(frames * 2) { 0.95 }
        dsp.process(buf, frames)
        val maxAbs = buf.maxOf { abs(it) }
        assertTrue("Limiter should cap output at full scale, got $maxAbs", maxAbs <= 1.0001)
    }

    @Test
    fun replayGainProtectsPeakAndSuppressesEcho() {
        val rg = ReplayGainProcessor()
        rg.configure(enabled = true, useAlbumGain = false)
        // +6 dB gain would double amplitude (~1.995), capped by peak 0.8 -> <= 1.0
        val mult = rg.computeMultiplier(
            trackGainDb = 6f,
            trackPeak = 0.8f,
            albumGainDb = -3f,
            albumPeak = 0.9f,
        )
        assertTrue("Expected gain <= 1.0f, got $mult", mult <= 1.0f)

        val applied = rg.prepareProgrammaticVolume(0.45f)
        assertTrue("Own programmatic volume echo must be ignored", rg.onVolumeChanged(applied))
        assertFalse("Genuine user volume change must not be ignored", rg.onVolumeChanged(0.75f))

        val t1 = rg.nextRequestToken()
        val t2 = rg.nextRequestToken()
        assertFalse(rg.isCurrentToken(t1))
        assertTrue(rg.isCurrentToken(t2))
    }

    @Test
    fun audioDecoderPolicyMatchesHardwareWorkarounds() {
        assertTrue(AudioDecoderPolicy.shouldPreferExtensionRenderer(MimeTypes.AUDIO_ALAC, AudioOutputMode.SYSTEM_DEFAULT))
        assertTrue(AudioDecoderPolicy.shouldPreferExtensionRenderer(MimeTypes.AUDIO_FLAC, AudioOutputMode.PCM_FLOAT))
        assertTrue(AudioDecoderPolicy.shouldPreferExtensionRenderer(MimeTypes.AUDIO_FLAC, AudioOutputMode.BIT_PERFECT_USB))
        assertFalse(AudioDecoderPolicy.shouldPreferExtensionRenderer(MimeTypes.AUDIO_FLAC, AudioOutputMode.SYSTEM_DEFAULT))

        assertTrue(AudioDecoderPolicy.shouldEnableAudioOffload(AudioOutputMode.SYSTEM_DEFAULT, false, false))
        assertFalse(AudioDecoderPolicy.shouldEnableAudioOffload(AudioOutputMode.SYSTEM_DEFAULT, true, false))
        assertFalse(AudioDecoderPolicy.shouldEnableAudioOffload(AudioOutputMode.SYSTEM_DEFAULT, false, true))
        assertFalse(AudioDecoderPolicy.shouldEnableAudioOffload(AudioOutputMode.DIRECT, false, false))
    }

    @Test
    fun bitPerfectMixerSelectionPrefersWideningWithoutResampling() {
        val offered = listOf(
            MixerCandidate(C.ENCODING_PCM_16BIT, 44_100, 2, bitPerfect = true),
            MixerCandidate(C.ENCODING_PCM_24BIT, 96_000, 2, bitPerfect = false),
            MixerCandidate(C.ENCODING_PCM_32BIT, 96_000, 2, bitPerfect = true),
        )
        val idx = chooseBitPerfectMixerIndex(offered, 96_000, 2, C.ENCODING_PCM_FLOAT)
        assertEquals(2, idx)
        assertEquals(-1, chooseBitPerfectMixerIndex(offered, 192_000, 2, C.ENCODING_PCM_FLOAT))
    }

    @Test
    fun flacTagReaderExtractsStreamInfoReplayGainAndLyrics() {
        val out = ByteArrayOutputStream()
        out.write("fLaC".toByteArray(StandardCharsets.ISO_8859_1))

        // STREAMINFO block (type 0, length 34): 96000 Hz, 2 ch, 24-bit
        val streamInfo = ByteArray(34)
        val sr = 96_000
        val chMinus1 = 1
        val bpsMinus1 = 23
        streamInfo[10] = ((sr ushr 12) and 0xFF).toByte()
        streamInfo[11] = ((sr ushr 4) and 0xFF).toByte()
        streamInfo[12] = (((sr and 0x0F) shl 4) or (chMinus1 shl 1) or (bpsMinus1 ushr 4)).toByte()
        streamInfo[13] = ((bpsMinus1 and 0x0F) shl 4).toByte()
        out.write(byteArrayOf(0x00, 0x00, 0x00, 34))
        out.write(streamInfo)

        // VORBIS_COMMENT block (type 4, isLast = true)
        val vorbis = ByteArrayOutputStream()
        fun writeLeInt(v: Int) {
            vorbis.write(ByteBuffer.allocate(4).order(ByteOrder.LITTLE_ENDIAN).putInt(v).array())
        }
        fun writeComment(entry: String) {
            val bytes = entry.toByteArray(StandardCharsets.UTF_8)
            writeLeInt(bytes.size)
            vorbis.write(bytes)
        }
        writeLeInt(0) // vendor length
        writeLeInt(3) // 3 comments
        writeComment("REPLAYGAIN_TRACK_GAIN=-5.25 dB")
        writeComment("REPLAYGAIN_TRACK_PEAK=0.92")
        writeComment("SYNCEDLYRICS=[00:05.00]Hello Kanso")
        val vBytes = vorbis.toByteArray()
        out.write(byteArrayOf(0x84.toByte(), ((vBytes.size ushr 16) and 0xFF).toByte(), ((vBytes.size ushr 8) and 0xFF).toByte(), (vBytes.size and 0xFF).toByte()))
        out.write(vBytes)

        val tags = AudioTagReader.readFlac(ByteArrayInputStream(out.toByteArray()))
        assertEquals(96_000, tags.sampleRateHz)
        assertEquals(24, tags.bitDepth)
        assertEquals(2, tags.channelCount)
        assertEquals(-5.25f, tags.replayGainTrackDb)
        assertEquals(0.92f, tags.replayGainTrackPeak)
        assertEquals("[00:05.00]Hello Kanso", tags.lyricsFields["SYNCEDLYRICS"]?.first())
    }

    @Test
    fun embeddedLyricsPrefersSyncedAndRejectsReplacementChar() {
        val damaged = mapOf("LYRICS" to listOf("[00:01.00]bad\uFFFDtext"))
        assertNull(LocalLyricsReader.selectBestEmbeddedLyrics(damaged))

        val mixed = mapOf(
            "LYRICS" to listOf("Plain verse one\nPlain verse two"),
            "SYNCEDLYRICS" to listOf("[00:02.50]Synced line"),
        )
        val picked = LocalLyricsReader.selectBestEmbeddedLyrics(mixed)
        assertNotNull(picked)
        assertEquals(2_500L, picked!!.synced!!.first().timeMs)
        assertEquals("Synced line", picked.synced!!.first().line)
    }
}
