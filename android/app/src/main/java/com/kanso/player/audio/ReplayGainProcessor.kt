package com.kanso.player.audio

import kotlin.math.abs
import kotlin.math.min
import kotlin.math.pow

/**
 * Pure ReplayGain multiplier calculator with peak protection + echo suppression state
 * so programmatic volume changes aren't confused with user volume gestures.
 */
class ReplayGainProcessor {
    private var enabled = false
    private var useAlbumGain = false
    private var userVolume = 1f
    private var expectedVolume: Float? = null
    private var lastAppliedVolume: Float? = null
    private var requestToken = 0L

    fun configure(enabled: Boolean, useAlbumGain: Boolean = false) {
        this.enabled = enabled
        this.useAlbumGain = useAlbumGain
    }

    fun captureUserVolume(volume: Float) {
        userVolume = volume.coerceIn(0f, 1f)
    }

    /** Returns true if this callback echoed our own programmatic write and should be ignored. */
    fun onVolumeChanged(volume: Float): Boolean {
        val expected = expectedVolume
        expectedVolume = null
        if (expected != null && abs(expected - volume) < 0.001f) {
            return true
        }
        userVolume = volume.coerceIn(0f, 1f)
        return false
    }

    fun nextRequestToken(): Long = ++requestToken

    fun isCurrentToken(token: Long): Boolean = token == requestToken

    fun computeMultiplier(
        trackGainDb: Float?,
        trackPeak: Float?,
        albumGainDb: Float?,
        albumPeak: Float?,
    ): Float {
        if (!enabled) return userVolume
        val gainDb = if (useAlbumGain) (albumGainDb ?: trackGainDb) else (trackGainDb ?: albumGainDb)
        val peak = if (useAlbumGain) (albumPeak ?: trackPeak) else (trackPeak ?: albumPeak)
        if (gainDb == null) return userVolume

        var linear = 10.0.pow(gainDb / 20.0).toFloat()
        if (peak != null && peak > 0f && linear * peak > 1.0f) {
            linear = min(linear, 1.0f / peak)
        }
        return linear.coerceIn(0.05f, 1.0f)
    }

    fun prepareProgrammaticVolume(volume: Float): Float {
        val clamped = volume.coerceIn(0f, 1f)
        expectedVolume = clamped
        lastAppliedVolume = clamped
        return clamped
    }

    fun fallbackVolume(): Float = if (enabled) (lastAppliedVolume ?: userVolume) else userVolume
}
