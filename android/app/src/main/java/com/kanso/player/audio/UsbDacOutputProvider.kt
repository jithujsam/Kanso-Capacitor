package com.kanso.player.audio

import android.content.Context
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.AudioMixerAttributes
import android.os.Build
import androidx.annotation.OptIn
import androidx.annotation.RequiresApi
import androidx.media3.common.C
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.Clock
import androidx.media3.common.util.UnstableApi
import androidx.media3.exoplayer.audio.AudioOutput
import androidx.media3.exoplayer.audio.AudioOutputProvider
import androidx.media3.exoplayer.audio.AudioOutputProvider.FormatConfig
import androidx.media3.exoplayer.audio.AudioOutputProvider.OutputConfig
import androidx.media3.exoplayer.audio.AudioTrackAudioOutputProvider
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import android.media.AudioAttributes as PlatformAudioAttributes

data class BitPerfectStatus(
    val deviceName: String,
    val sampleRateHz: Int,
    val channelCount: Int,
    val encoding: Int,
)

internal data class MixerCandidate(
    val encoding: Int,
    val sampleRate: Int,
    val channelCount: Int,
    val bitPerfect: Boolean,
)

internal fun chooseBitPerfectMixerIndex(
    offered: List<MixerCandidate>,
    sampleRate: Int,
    channelCount: Int,
    pipelineEncoding: Int,
): Int {
    val preference = when (pipelineEncoding) {
        C.ENCODING_PCM_16BIT -> listOf(C.ENCODING_PCM_16BIT, C.ENCODING_PCM_24BIT, C.ENCODING_PCM_32BIT)
        C.ENCODING_PCM_FLOAT -> listOf(C.ENCODING_PCM_FLOAT, C.ENCODING_PCM_24BIT, C.ENCODING_PCM_32BIT)
        else -> emptyList()
    }
    for (enc in preference) {
        val idx = offered.indexOfFirst {
            it.bitPerfect && it.encoding == enc &&
                it.sampleRate == sampleRate && it.channelCount == channelCount
        }
        if (idx >= 0) return idx
    }
    return -1
}

/**
 * Android 14+ (API 34+) bit-perfect USB DAC output provider using
 * [AudioMixerAttributes.MIXER_BEHAVIOR_BIT_PERFECT].
 * Falls back cleanly to the normal AudioTrack path if the DAC or phone refuses a bit-perfect mixer.
 */
@RequiresApi(Build.VERSION_CODES.UPSIDE_DOWN_CAKE)
@OptIn(UnstableApi::class)
class UsbDacOutputProvider(
    context: Context,
    private val delegate: AudioOutputProvider = AudioTrackAudioOutputProvider.Builder(context).build(),
) : AudioOutputProvider {

    companion object {
        private const val MAX_PLANS = 8
        private val USB_TYPES = setOf(
            AudioDeviceInfo.TYPE_USB_DEVICE,
            AudioDeviceInfo.TYPE_USB_HEADSET,
            AudioDeviceInfo.TYPE_USB_ACCESSORY,
        )
        private val mixerLock = Any()
        private var currentOwner: UsbDacOutputProvider? = null
        private val _activeStatus = MutableStateFlow<BitPerfectStatus?>(null)
        val activeStatus: StateFlow<BitPerfectStatus?> = _activeStatus.asStateFlow()
    }

    private class Plan(
        val device: AudioDeviceInfo,
        val attributes: PlatformAudioAttributes,
        val mixer: AudioMixerAttributes,
        val outputConfig: OutputConfig,
    )

    private class AppliedMixer(val device: AudioDeviceInfo, val attributes: PlatformAudioAttributes)

    private val audioManager = context.getSystemService(AudioManager::class.java)
    private val plans = HashMap<OutputConfig, Plan>()
    private var appliedMixer: AppliedMixer? = null

    override fun getFormatSupport(formatConfig: FormatConfig) = delegate.getFormatSupport(formatConfig)

    override fun getOutputConfig(formatConfig: FormatConfig): OutputConfig {
        val fallback = delegate.getOutputConfig(formatConfig)
        return try {
            planBitPerfect(formatConfig, fallback)
        } catch (_: Exception) {
            fallback
        }
    }

    private fun planBitPerfect(formatConfig: FormatConfig, fallback: OutputConfig): OutputConfig {
        val format = formatConfig.format
        if (fallback.isOffload || fallback.isTunneling || format.sampleMimeType != MimeTypes.AUDIO_RAW) {
            return fallback
        }
        val attrs = formatConfig.audioAttributes.platformAudioAttributes
        val preferred = formatConfig.preferredDevice
        val usbDevice = if (preferred != null) {
            preferred.takeIf { it.type in USB_TYPES }
        } else {
            audioManager.getAudioDevicesForAttributes(attrs).firstOrNull { it.type in USB_TYPES }
        } ?: return fallback

        val offered = audioManager.getSupportedMixerAttributes(usbDevice)
        val matchIdx = chooseBitPerfectMixerIndex(
            offered = offered.map {
                MixerCandidate(
                    encoding = it.format.encoding,
                    sampleRate = it.format.sampleRate,
                    channelCount = it.format.channelCount,
                    bitPerfect = it.mixerBehavior == AudioMixerAttributes.MIXER_BEHAVIOR_BIT_PERFECT,
                )
            },
            sampleRate = format.sampleRate,
            channelCount = format.channelCount,
            pipelineEncoding = format.pcmEncoding,
        )
        if (matchIdx < 0) return fallback

        val chosen = offered[matchIdx]
        val mixerEnc = chosen.format.encoding
        if (plans.size >= MAX_PLANS) plans.clear()

        if (mixerEnc == format.pcmEncoding) {
            plans[fallback] = Plan(usbDevice, attrs, chosen, fallback)
            return fallback
        }

        val widenedConfig = delegate.getOutputConfig(
            FormatConfig.Builder(format.buildUpon().setPcmEncoding(mixerEnc).build())
                .setAudioAttributes(formatConfig.audioAttributes)
                .setPreferredDevice(formatConfig.preferredDevice)
                .setEnableHighResolutionPcmOutput(formatConfig.enableHighResolutionPcmOutput)
                .setEnablePlaybackParameters(formatConfig.enablePlaybackParameters)
                .setEnableOffload(false)
                .setAudioSessionId(formatConfig.audioSessionId)
                .setVirtualDeviceId(formatConfig.virtualDeviceId)
                .setEnableTunneling(false)
                .setPreferredBufferSize(formatConfig.preferredBufferSize)
                .build()
        )
        val channels = format.channelCount.coerceAtLeast(1)
        val widenedFrame = channels * PcmWideningAudioOutput.bytesPerSample(mixerEnc)
        val sinkFrame = channels * PcmWideningAudioOutput.bytesPerSample(format.pcmEncoding)
        val sinkBufferSize = (widenedConfig.bufferSize / widenedFrame) * sinkFrame
        val exposed = widenedConfig.buildUpon()
            .setEncoding(format.pcmEncoding)
            .setBufferSize(sinkBufferSize)
            .build()
        plans[exposed] = Plan(usbDevice, attrs, chosen, widenedConfig)
        return exposed
    }

    override fun getAudioOutput(config: OutputConfig): AudioOutput {
        val plan = plans[config] ?: run {
            clearMixer()
            return delegate.getAudioOutput(config)
        }
        if (!applyMixer(plan)) {
            clearMixer()
            return delegate.getAudioOutput(config)
        }
        val raw = delegate.getAudioOutput(plan.outputConfig)
        return if (plan.outputConfig.encoding == config.encoding) {
            raw
        } else {
            PcmWideningAudioOutput(raw, config.encoding, plan.outputConfig.encoding)
        }
    }

    override fun addListener(listener: AudioOutputProvider.Listener) = delegate.addListener(listener)
    override fun removeListener(listener: AudioOutputProvider.Listener) = delegate.removeListener(listener)
    override fun setClock(clock: Clock) = delegate.setClock(clock)

    override fun release() {
        clearMixer()
        plans.clear()
        delegate.release()
    }

    private fun applyMixer(plan: Plan): Boolean {
        synchronized(mixerLock) {
            return try {
                val prev = appliedMixer
                if (prev != null && prev.device.id != plan.device.id && currentOwner === this) {
                    runCatching { audioManager.clearPreferredMixerAttributes(prev.attributes, prev.device) }
                    appliedMixer = null
                }
                val current = audioManager.getPreferredMixerAttributes(plan.attributes, plan.device)
                if (current != plan.mixer) {
                    val ok = audioManager.setPreferredMixerAttributes(plan.attributes, plan.device, plan.mixer)
                    if (!ok) return false
                }
                appliedMixer = AppliedMixer(plan.device, plan.attributes)
                currentOwner = this
                _activeStatus.value = BitPerfectStatus(
                    deviceName = plan.device.productName?.toString().orEmpty(),
                    sampleRateHz = plan.mixer.format.sampleRate,
                    channelCount = plan.mixer.format.channelCount,
                    encoding = plan.mixer.format.encoding,
                )
                true
            } catch (_: Exception) {
                false
            }
        }
    }

    private fun clearMixer() {
        synchronized(mixerLock) {
            val prev = appliedMixer ?: return
            appliedMixer = null
            if (currentOwner === this) {
                runCatching { audioManager.clearPreferredMixerAttributes(prev.attributes, prev.device) }
                currentOwner = null
                _activeStatus.value = null
            }
        }
    }
}
