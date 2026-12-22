package com.kanso.player.audio

import android.media.AudioDeviceInfo
import android.os.Build
import androidx.annotation.OptIn
import androidx.media3.common.MimeTypes
import androidx.media3.common.util.UnstableApi

/**
 * Hardware/decoder policy distilled from real-world Android playback bugs:
 * - Prefer FFmpeg extension renderer for ALAC and for FLAC when float output is enabled
 *   (some platform decoders produce corrupt audio for FLAC -> PCM_FLOAT).
 * - Disable hardware audio offload when using non-default output modes, when any DSP effect
 *   is active, or while routing over Bluetooth A2DP / BLE Audio.
 */
@OptIn(UnstableApi::class)
object AudioDecoderPolicy {
    fun shouldPreferExtensionRenderer(mimeType: String, mode: AudioOutputMode): Boolean {
        if (MimeTypes.AUDIO_ALAC.equals(mimeType, ignoreCase = true)) return true
        return mode.usesFloatOutput && MimeTypes.AUDIO_FLAC.equals(mimeType, ignoreCase = true)
    }

    fun shouldEnableAudioOffload(
        mode: AudioOutputMode,
        effectsEnabled: Boolean,
        bluetoothActive: Boolean,
    ): Boolean {
        return mode == AudioOutputMode.SYSTEM_DEFAULT && !effectsEnabled && !bluetoothActive
    }

    fun isBluetoothOutputType(deviceType: Int): Boolean {
        if (deviceType == AudioDeviceInfo.TYPE_BLUETOOTH_A2DP ||
            deviceType == AudioDeviceInfo.TYPE_BLUETOOTH_SCO
        ) {
            return true
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && (
                deviceType == AudioDeviceInfo.TYPE_BLE_HEADSET ||
                    deviceType == AudioDeviceInfo.TYPE_BLE_SPEAKER
                )
        ) {
            return true
        }
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            deviceType == AudioDeviceInfo.TYPE_BLE_BROADCAST
    }
}
