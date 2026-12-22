package com.kanso.player.audio

import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.Format
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.audio.AudioSink
import androidx.media3.exoplayer.audio.ForwardingAudioSink
import kotlinx.coroutines.flow.StateFlow
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.roundToInt
import kotlin.math.roundToLong

/**
 * Wraps [DefaultAudioSink] so [EqualizerDsp] runs on decoded PCM BEFORE the sink's internal
 * AudioProcessor chain (which DefaultAudioSink skips for hi-res float output and converts to
 * 16-bit otherwise). When neutral, forwards the decoder's ByteBuffer untouched (bit-exact).
 */
@OptIn(UnstableApi::class)
class EqualizerAudioSink(
    sink: AudioSink,
    private val settings: StateFlow<AudioEffectsSettings>,
) : ForwardingAudioSink(sink) {

    private val dsp = EqualizerDsp()
    private var encoding = C.ENCODING_INVALID
    private var channelCount = 0
    private var samples = DoubleArray(0)
    private var processed: ByteBuffer = ByteBuffer.allocateDirect(0)
    private var pendingInput: ByteBuffer? = null
    private var pendingForwarded: ByteBuffer? = null

    override fun configure(inputFormat: Format, specifiedBufferSize: Int, outputChannels: IntArray?) {
        val isPcm = inputFormat.sampleMimeType == MimeTypes.AUDIO_RAW &&
            bytesPerSample(inputFormat.pcmEncoding) > 0 &&
            inputFormat.channelCount > 0
        encoding = if (isPcm) inputFormat.pcmEncoding else C.ENCODING_INVALID
        channelCount = inputFormat.channelCount
        if (isPcm) dsp.configure(inputFormat.sampleRate, channelCount)
        super.configure(inputFormat, specifiedBufferSize, outputChannels)
    }

    override fun handleBuffer(
        buffer: ByteBuffer,
        presentationTimeUs: Long,
        encodedAccessUnitCount: Int,
    ): Boolean {
        val forwarded = if (buffer === pendingInput) pendingForwarded!! else prepareBuffer(buffer)
        pendingInput = buffer
        pendingForwarded = forwarded
        if (!super.handleBuffer(forwarded, presentationTimeUs, encodedAccessUnitCount)) return false
        pendingInput = null
        pendingForwarded = null
        if (forwarded !== buffer) buffer.position(buffer.limit())
        return true
    }

    override fun flush() {
        super.flush()
        pendingInput = null
        pendingForwarded = null
        dsp.reset()
    }

    override fun reset() {
        super.reset()
        pendingInput = null
        pendingForwarded = null
        dsp.reset()
    }

    private fun prepareBuffer(input: ByteBuffer): ByteBuffer {
        if (encoding == C.ENCODING_INVALID) return input
        dsp.update(settings.value)
        if (dsp.isBypassed) return input

        val sampleBytes = bytesPerSample(encoding)
        val totalBytes = input.remaining()
        val frames = totalBytes / (sampleBytes * channelCount)
        val count = frames * channelCount
        if (samples.size < count) samples = DoubleArray(count)
        if (processed.capacity() < totalBytes) {
            processed = ByteBuffer.allocateDirect(totalBytes).order(ByteOrder.nativeOrder())
        }
        processed.clear()

        val order = if (isBigEndian(encoding)) ByteOrder.BIG_ENDIAN else ByteOrder.nativeOrder()
        val src = input.duplicate().order(order)
        val dst = processed.duplicate().order(order)
        val base = input.position()

        decodeToDouble(src, base, count)
        dsp.process(samples, frames)
        encodeFromDouble(dst, count)

        for (i in count * sampleBytes until totalBytes) {
            dst.put(i, src.get(base + i))
        }

        processed.position(0)
        processed.limit(totalBytes)
        return processed
    }

    private fun decodeToDouble(src: ByteBuffer, base: Int, count: Int) {
        val s = samples
        when (encoding) {
            C.ENCODING_PCM_8BIT ->
                for (i in 0 until count) s[i] = ((src.get(base + i).toInt() and 0xFF) - 128) / 128.0
            C.ENCODING_PCM_16BIT, C.ENCODING_PCM_16BIT_BIG_ENDIAN ->
                for (i in 0 until count) s[i] = src.getShort(base + 2 * i) / 32_768.0
            C.ENCODING_PCM_24BIT, C.ENCODING_PCM_24BIT_BIG_ENDIAN -> {
                val be = isBigEndian(encoding)
                for (i in 0 until count) {
                    val o = base + 3 * i
                    val lo = if (be) src.get(o + 2) else src.get(o)
                    val hi = if (be) src.get(o) else src.get(o + 2)
                    val v = (hi.toInt() shl 16) or ((src.get(o + 1).toInt() and 0xFF) shl 8) or (lo.toInt() and 0xFF)
                    s[i] = v / 8_388_608.0
                }
            }
            C.ENCODING_PCM_32BIT, C.ENCODING_PCM_32BIT_BIG_ENDIAN ->
                for (i in 0 until count) s[i] = src.getInt(base + 4 * i) / 2_147_483_648.0
            C.ENCODING_PCM_FLOAT ->
                for (i in 0 until count) s[i] = src.getFloat(base + 4 * i).toDouble()
        }
    }

    private fun encodeFromDouble(dst: ByteBuffer, count: Int) {
        val s = samples
        when (encoding) {
            C.ENCODING_PCM_8BIT ->
                for (i in 0 until count) {
                    val v = ((s[i].coerceIn(-1.0, 1.0) * 128.0).roundToInt() + 128).coerceIn(0, 255)
                    dst.put(i, v.toByte())
                }
            C.ENCODING_PCM_16BIT, C.ENCODING_PCM_16BIT_BIG_ENDIAN ->
                for (i in 0 until count) {
                    val v = (s[i] * 32_768.0).roundToInt().coerceIn(Short.MIN_VALUE.toInt(), Short.MAX_VALUE.toInt())
                    dst.putShort(2 * i, v.toShort())
                }
            C.ENCODING_PCM_24BIT, C.ENCODING_PCM_24BIT_BIG_ENDIAN -> {
                val be = isBigEndian(encoding)
                for (i in 0 until count) {
                    val v = (s[i] * 8_388_608.0).roundToInt().coerceIn(-8_388_608, 8_388_607)
                    val o = 3 * i
                    if (be) {
                        dst.put(o, (v shr 16).toByte())
                        dst.put(o + 1, (v shr 8).toByte())
                        dst.put(o + 2, v.toByte())
                    } else {
                        dst.put(o, v.toByte())
                        dst.put(o + 1, (v shr 8).toByte())
                        dst.put(o + 2, (v shr 16).toByte())
                    }
                }
            }
            C.ENCODING_PCM_32BIT, C.ENCODING_PCM_32BIT_BIG_ENDIAN ->
                for (i in 0 until count) {
                    val v = (s[i] * 2_147_483_648.0).roundToLong().coerceIn(Int.MIN_VALUE.toLong(), Int.MAX_VALUE.toLong())
                    dst.putInt(4 * i, v.toInt())
                }
            C.ENCODING_PCM_FLOAT ->
                for (i in 0 until count) dst.putFloat(4 * i, s[i].toFloat())
        }
    }

    private fun bytesPerSample(enc: Int): Int = when (enc) {
        C.ENCODING_PCM_8BIT -> 1
        C.ENCODING_PCM_16BIT, C.ENCODING_PCM_16BIT_BIG_ENDIAN -> 2
        C.ENCODING_PCM_24BIT, C.ENCODING_PCM_24BIT_BIG_ENDIAN -> 3
        C.ENCODING_PCM_32BIT, C.ENCODING_PCM_32BIT_BIG_ENDIAN, C.ENCODING_PCM_FLOAT -> 4
        else -> 0
    }

    private fun isBigEndian(enc: Int): Boolean =
        enc == C.ENCODING_PCM_16BIT_BIG_ENDIAN ||
            enc == C.ENCODING_PCM_24BIT_BIG_ENDIAN ||
            enc == C.ENCODING_PCM_32BIT_BIG_ENDIAN
}
