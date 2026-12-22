package com.kanso.player.audio

import kotlin.math.PI
import kotlin.math.abs
import kotlin.math.cos
import kotlin.math.exp
import kotlin.math.log10
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin
import kotlin.math.sqrt

/**
 * Pure-Kotlin 64-bit double-precision software DSP chain:
 * 10 peaking EQ bands → 100 Hz bass low-shelf → mid/side stereo widener →
 * automatic headroom pre-gain + loudness gain → peak limiter.
 *
 * All parameters glide smoothly over 25 ms in 32-frame blocks to prevent zipper noise.
 * When every parameter is neutral and limiter gain is 1.0, [isBypassed] is true so the
 * caller can pass decoded PCM buffers through untouched (bit-exact).
 */
class EqualizerDsp {
    companion object {
        const val BAND_COUNT = 10
        const val MAX_BAND_DB = 12.0
        const val MAX_BASS_DB = 12.0
        val BAND_FREQUENCIES_HZ = intArrayOf(31, 62, 125, 250, 500, 1000, 2000, 4000, 8000, 16000)

        private const val BAND_Q = 1.41
        private const val BASS_SHELF_HZ = 100.0
        private const val MAX_EXTRA_SIDE_GAIN = 1.0
        private const val LIMITER_CEILING = 1.0
        private const val LIMITER_RELEASE_SEC = 0.08
        private const val GLIDE_SEC = 0.025
        private const val BLOCK_FRAMES = 32
        private const val RESPONSE_SAMPLES = 96
        private const val SNAP_EPS = 1e-3

        private const val SHELF_IDX = BAND_COUNT
        private const val FILTER_COUNT = BAND_COUNT + 1
        private const val GAIN_IDX = FILTER_COUNT
        private const val SIDE_IDX = FILTER_COUNT + 1
        private const val PARAM_COUNT = FILTER_COUNT + 2
    }

    private var sampleRate = 0
    private var channelCount = 0
    private val target = DoubleArray(PARAM_COUNT)
    private val current = DoubleArray(PARAM_COUNT)
    private val coeffs = DoubleArray(FILTER_COUNT * 5)
    private val probeCoeffs = DoubleArray(FILTER_COUNT * 5)
    private var state = DoubleArray(0) // [filter][channel][s1, s2]
    private var glideAlpha = 0.0
    private var releaseAlpha = 0.0
    private var linearGain = 1.0
    private var limiterGain = 1.0
    private var lastSettings: AudioEffectsSettings? = null

    val isBypassed: Boolean
        get() {
            if (limiterGain != 1.0) return false
            for (i in 0 until PARAM_COUNT) {
                if (current[i] != 0.0 || target[i] != 0.0) return false
            }
            return true
        }

    fun configure(sampleRate: Int, channelCount: Int) {
        if (sampleRate == this.sampleRate && channelCount == this.channelCount) return
        this.sampleRate = sampleRate
        this.channelCount = channelCount
        state = DoubleArray(FILTER_COUNT * channelCount * 2)
        glideAlpha = 1.0 - exp(-BLOCK_FRAMES / (GLIDE_SEC * sampleRate))
        releaseAlpha = 1.0 - exp(-1.0 / (LIMITER_RELEASE_SEC * sampleRate))
        lastSettings?.let(::computeTargets)
        reset()
    }

    fun update(settings: AudioEffectsSettings) {
        if (settings === lastSettings) return
        lastSettings = settings
        if (sampleRate > 0) computeTargets(settings)
    }

    fun reset() {
        state.fill(0.0)
        limiterGain = 1.0
        target.copyInto(current)
        for (f in 0 until FILTER_COUNT) {
            designFilter(f, current[f], coeffs, f * 5)
        }
        linearGain = dbToLinear(current[GAIN_IDX])
    }

    /** Processes [frameCount] interleaved frames in place (±1.0 full scale). */
    fun process(samples: DoubleArray, frameCount: Int) {
        var start = 0
        while (start < frameCount) {
            val frames = min(BLOCK_FRAMES, frameCount - start)
            glideStep()
            applyFilters(samples, start, frames)
            applyOutputStage(samples, start, frames)
            start += frames
        }
    }

    /** Exposed for unit tests to verify auto-headroom pre-gain calculation. */
    internal fun currentHeadroomDb(): Double =
        if (sampleRate > 0) computePeakResponseDb() else 0.0

    private fun computeTargets(settings: AudioEffectsSettings) {
        for (b in 0 until BAND_COUNT) {
            val safe = settings.equalizerEnabled && BAND_FREQUENCIES_HZ[b] < 0.45 * sampleRate
            target[b] = if (safe) {
                settings.bandLevelsDb.getOrElse(b) { 0f }.toDouble().coerceIn(-MAX_BAND_DB, MAX_BAND_DB)
            } else {
                0.0
            }
        }
        target[SHELF_IDX] = if (settings.bassBoostEnabled) {
            settings.bassBoostStrength.coerceIn(0, 1000) / 1000.0 * MAX_BASS_DB
        } else {
            0.0
        }
        val loudnessDb = if (settings.loudnessEnabled) {
            settings.loudnessGainMb.coerceIn(0, 1000) / 100.0
        } else {
            0.0
        }
        target[GAIN_IDX] = loudnessDb - computePeakResponseDb()
        target[SIDE_IDX] = if (settings.virtualizerEnabled && channelCount == 2) {
            settings.virtualizerStrength.coerceIn(0, 1000) / 1000.0 * MAX_EXTRA_SIDE_GAIN
        } else {
            0.0
        }
    }

    private fun computePeakResponseDb(): Double {
        if ((0 until FILTER_COUNT).none { target[it] > 0.0 }) return 0.0
        for (f in 0 until FILTER_COUNT) designFilter(f, target[f], probeCoeffs, f * 5)

        val maxHz = min(20_000.0, 0.45 * sampleRate)
        var peakDb = 0.0
        for (i in 0 until RESPONSE_SAMPLES) {
            val hz = 20.0 * (maxHz / 20.0).pow(i / (RESPONSE_SAMPLES - 1.0))
            val w = 2.0 * PI * hz / sampleRate
            val c1 = cos(w)
            val s1 = sin(w)
            val c2 = cos(2.0 * w)
            val s2 = sin(2.0 * w)
            var db = 0.0
            for (f in 0 until FILTER_COUNT) {
                if (target[f] == 0.0) continue
                val o = f * 5
                val b0 = probeCoeffs[o]
                val b1 = probeCoeffs[o + 1]
                val b2 = probeCoeffs[o + 2]
                val a1 = probeCoeffs[o + 3]
                val a2 = probeCoeffs[o + 4]
                val numRe = b0 + b1 * c1 + b2 * c2
                val numIm = b1 * s1 + b2 * s2
                val denRe = 1.0 + a1 * c1 + a2 * c2
                val denIm = a1 * s1 + a2 * s2
                val magSq = (numRe * numRe + numIm * numIm) / (denRe * denRe + denIm * denIm)
                if (magSq > 0.0) db += 10.0 * log10(magSq)
            }
            peakDb = max(peakDb, db)
        }
        return peakDb
    }

    private fun glideStep() {
        for (p in 0 until PARAM_COUNT) {
            val t = target[p]
            val c = current[p]
            if (c == t) continue
            val next = if (abs(t - c) < SNAP_EPS) t else c + (t - c) * glideAlpha
            current[p] = next
            when {
                p < FILTER_COUNT -> {
                    designFilter(p, next, coeffs, p * 5)
                    if (next == 0.0) {
                        state.fill(0.0, p * channelCount * 2, (p + 1) * channelCount * 2)
                    }
                }
                p == GAIN_IDX -> linearGain = dbToLinear(next)
            }
        }
    }

    private fun applyFilters(samples: DoubleArray, startFrame: Int, frames: Int) {
        val chCount = channelCount
        for (f in 0 until FILTER_COUNT) {
            if (current[f] == 0.0) continue
            val o = f * 5
            val b0 = coeffs[o]
            val b1 = coeffs[o + 1]
            val b2 = coeffs[o + 2]
            val a1 = coeffs[o + 3]
            val a2 = coeffs[o + 4]
            for (ch in 0 until chCount) {
                val si = (f * chCount + ch) * 2
                var s1 = state[si]
                var s2 = state[si + 1]
                var idx = startFrame * chCount + ch
                val endIdx = (startFrame + frames) * chCount + ch
                while (idx < endIdx) {
                    val x = samples[idx]
                    val y = b0 * x + s1
                    s1 = b1 * x - a1 * y + s2
                    s2 = b2 * x - a2 * y
                    samples[idx] = y
                    idx += chCount
                }
                state[si] = s1
                state[si + 1] = s2
            }
        }
    }

    private fun applyOutputStage(samples: DoubleArray, startFrame: Int, frames: Int) {
        val chCount = channelCount
        val extraSide = current[SIDE_IDX]
        val gain = linearGain
        var lim = limiterGain

        for (i in startFrame until startFrame + frames) {
            val base = i * chCount
            if (chCount == 2 && extraSide != 0.0) {
                val l = samples[base]
                val r = samples[base + 1]
                val mid = 0.5 * (l + r)
                val side = 0.5 * (l - r) * (1.0 + extraSide)
                samples[base] = (mid + side) * gain
                samples[base + 1] = (mid - side) * gain
            } else {
                for (ch in 0 until chCount) samples[base + ch] *= gain
            }

            var framePeak = 0.0
            for (ch in 0 until chCount) {
                framePeak = max(framePeak, abs(samples[base + ch]))
            }
            val needed = if (framePeak > LIMITER_CEILING) LIMITER_CEILING / framePeak else 1.0
            lim = if (needed < lim) needed else min(needed, lim + (1.0 - lim) * releaseAlpha)
            if (lim != 1.0) {
                for (ch in 0 until chCount) samples[base + ch] *= lim
            }
        }
        limiterGain = if (abs(1.0 - lim) < SNAP_EPS) 1.0 else lim
    }

    /** RBJ Audio EQ Cookbook peaking & low-shelf biquad design (Direct Form II transposed). */
    private fun designFilter(index: Int, gainDb: Double, out: DoubleArray, offset: Int) {
        if (gainDb == 0.0 || sampleRate <= 0) {
            out[offset] = 1.0
            out[offset + 1] = 0.0
            out[offset + 2] = 0.0
            out[offset + 3] = 0.0
            out[offset + 4] = 0.0
            return
        }
        val a = 10.0.pow(gainDb / 40.0)
        val freq = if (index == SHELF_IDX) BASS_SHELF_HZ else BAND_FREQUENCIES_HZ[index].toDouble()
        val w0 = 2.0 * PI * freq / sampleRate
        val cosW = cos(w0)
        val sinW = sin(w0)

        val b0: Double
        val b1: Double
        val b2: Double
        val a0: Double
        val a1: Double
        val a2: Double

        if (index == SHELF_IDX) {
            val slope = 1.0
            val alpha = sinW * 0.5 * sqrt((a + 1.0 / a) * (1.0 / slope - 1.0) + 2.0)
            val twoSqrtAAlpha = 2.0 * sqrt(a) * alpha
            b0 = a * ((a + 1.0) - (a - 1.0) * cosW + twoSqrtAAlpha)
            b1 = 2.0 * a * ((a - 1.0) - (a + 1.0) * cosW)
            b2 = a * ((a + 1.0) - (a - 1.0) * cosW - twoSqrtAAlpha)
            a0 = (a + 1.0) + (a - 1.0) * cosW + twoSqrtAAlpha
            a1 = -2.0 * ((a - 1.0) + (a + 1.0) * cosW)
            a2 = (a + 1.0) + (a - 1.0) * cosW - twoSqrtAAlpha
        } else {
            val alpha = sinW / (2.0 * BAND_Q)
            b0 = 1.0 + alpha * a
            b1 = -2.0 * cosW
            b2 = 1.0 - alpha * a
            a0 = 1.0 + alpha / a
            a1 = -2.0 * cosW
            a2 = 1.0 - alpha / a
        }

        val invA0 = 1.0 / a0
        out[offset] = b0 * invA0
        out[offset + 1] = b1 * invA0
        out[offset + 2] = b2 * invA0
        out[offset + 3] = a1 * invA0
        out[offset + 4] = a2 * invA0
    }

    private fun dbToLinear(db: Double): Double = 10.0.pow(db / 20.0)
}
