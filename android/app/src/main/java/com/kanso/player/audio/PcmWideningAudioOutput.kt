package com.kanso.player.audio

import android.media.AudioDeviceInfo
import androidx.annotation.OptIn
import androidx.media3.common.C
import androidx.media3.common.PlaybackParameters
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.analytics.PlayerId
import androidx.media3.exoplayer.audio.AudioOutput
import androidx.media3.exoplayer.audio.AudioOutputProvider
import java.nio.ByteBuffer
import java.nio.ByteOrder
import kotlin.math.roundToLong

/**
 * Losslessly widens 16-bit or float PCM from ExoPlayer's sink into the 24- or 32-bit
 * integer container expected by USB DAC bit-perfect mixers on Android 14+.
 */
@OptIn(UnstableApi::class)
internal class PcmWideningAudioOutput(
    private val delegate: AudioOutput,
    private val inputEncoding: Int,
    private val outputEncoding: Int,
) : AudioOutput {

    companion object {
        fun bytesPerSample(encoding: Int): Int = when (encoding) {
            C.ENCODING_PCM_16BIT -> 2
            C.ENCODING_PCM_24BIT -> 3
            C.ENCODING_PCM_32BIT, C.ENCODING_PCM_FLOAT -> 4
            else -> throw IllegalArgumentException("Unsupported PCM encoding: $encoding")
        }
    }

    private val inBytes = bytesPerSample(inputEncoding)
    private val outBytes = bytesPerSample(outputEncoding)
    private var widened: ByteBuffer = ByteBuffer.allocateDirect(0).order(ByteOrder.nativeOrder())
    private var pendingInput: ByteBuffer? = null
    private var pendingStart = 0

    init {
        require(inputEncoding == C.ENCODING_PCM_16BIT || inputEncoding == C.ENCODING_PCM_FLOAT)
        require(outputEncoding == C.ENCODING_PCM_24BIT || outputEncoding == C.ENCODING_PCM_32BIT)
    }

    override fun write(buffer: ByteBuffer, encodedAccessUnitCount: Int, presentationTimeUs: Long): Boolean {
        if (buffer !== pendingInput) {
            widenBuffer(buffer)
            pendingInput = buffer
            pendingStart = buffer.position()
        }
        val complete = delegate.write(widened, encodedAccessUnitCount, presentationTimeUs)
        buffer.position(pendingStart + (widened.position() / outBytes) * inBytes)
        if (complete) pendingInput = null
        return complete
    }

    private fun widenBuffer(srcBuffer: ByteBuffer) {
        val sampleCount = srcBuffer.remaining() / inBytes
        val targetBytes = sampleCount * outBytes
        if (widened.capacity() < targetBytes) {
            widened = ByteBuffer.allocateDirect(targetBytes).order(ByteOrder.nativeOrder())
        }
        widened.clear()
        val src = srcBuffer.duplicate().order(ByteOrder.nativeOrder())
        val base = srcBuffer.position()
        for (i in 0 until sampleCount) {
            val scaled: Long = if (inputEncoding == C.ENCODING_PCM_FLOAT) {
                val factor = if (outputEncoding == C.ENCODING_PCM_24BIT) 8_388_608.0 else 2_147_483_648.0
                (src.getFloat(base + 4 * i) * factor).roundToLong()
            } else {
                val shift = if (outputEncoding == C.ENCODING_PCM_24BIT) 8 else 16
                src.getShort(base + 2 * i).toLong() shl shift
            }
            if (outputEncoding == C.ENCODING_PCM_24BIT) {
                val v = scaled.coerceIn(-8_388_608L, 8_388_607L).toInt()
                widened.put(v.toByte())
                widened.put((v shr 8).toByte())
                widened.put((v shr 16).toByte())
            } else {
                widened.putInt(scaled.coerceIn(Int.MIN_VALUE.toLong(), Int.MAX_VALUE.toLong()).toInt())
            }
        }
        widened.flip()
    }

    override fun flush() {
        pendingInput = null
        delegate.flush()
    }

    override fun release() {
        pendingInput = null
        delegate.release()
    }

    override fun play() = delegate.play()
    override fun pause() = delegate.pause()
    override fun stop() = delegate.stop()
    override fun setVolume(volume: Float) = delegate.setVolume(volume)
    override fun isOffloadedPlayback(): Boolean = delegate.isOffloadedPlayback
    override fun getAudioSessionId(): Int = delegate.audioSessionId
    override fun getSampleRate(): Int = delegate.sampleRate
    override fun getBufferSizeInFrames(): Long = delegate.bufferSizeInFrames
    override fun getPositionUs(): Long = delegate.positionUs
    override fun getPlaybackParameters(): PlaybackParameters = delegate.playbackParameters
    override fun isStalled(): Boolean = delegate.isStalled
    override fun addListener(listener: AudioOutput.Listener) = delegate.addListener(listener)
    override fun removeListener(listener: AudioOutput.Listener) = delegate.removeListener(listener)
    override fun setPlaybackParameters(params: PlaybackParameters) = delegate.setPlaybackParameters(params)
    override fun setOffloadDelayPadding(delayInFrames: Int, paddingInFrames: Int) =
        delegate.setOffloadDelayPadding(delayInFrames, paddingInFrames)
    override fun setOffloadEndOfStream() = delegate.setOffloadEndOfStream()
    override fun setPlayerId(playerId: PlayerId) = delegate.setPlayerId(playerId)
    override fun setPreferredDevice(audioDeviceInfo: AudioDeviceInfo?) =
        delegate.setPreferredDevice(audioDeviceInfo)
    override fun attachAuxEffect(effectId: Int) = delegate.attachAuxEffect(effectId)
    override fun setAuxEffectSendLevel(level: Float) = delegate.setAuxEffectSendLevel(level)
    override fun canReuseAudioOutput(
        oldConfig: AudioOutputProvider.OutputConfig,
        newFormatConfig: AudioOutputProvider.FormatConfig,
        newConfig: AudioOutputProvider.OutputConfig,
    ): Boolean = false
}
