package com.kanso.player.audio

import com.kanso.player.library.KansoPreferences
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update

/**
 * Holds live DSP state read directly by [EqualizerAudioSink] on the playback thread.
 * Changes apply immediately with zero audio session disruption.
 */
class EqualizerManager(private val preferences: KansoPreferences) {
    private val _settings = MutableStateFlow(preferences.loadEffects())
    val settings: StateFlow<AudioEffectsSettings> = _settings.asStateFlow()

    var presetId: String
        get() = preferences.equalizerPresetId
        private set(value) {
            preferences.equalizerPresetId = value
        }

    fun setEnabled(enabled: Boolean) {
        updateAndPersist { it.copy(equalizerEnabled = enabled) }
    }

    fun setBandLevel(bandIndex: Int, levelDb: Float) {
        if (bandIndex !in 0 until EqualizerDsp.BAND_COUNT) return
        val clamped = levelDb.coerceIn(-EqualizerDsp.MAX_BAND_DB.toFloat(), EqualizerDsp.MAX_BAND_DB.toFloat())
        presetId = "custom"
        updateAndPersist { current ->
            val next = current.bandLevelsDb.toMutableList()
            while (next.size < EqualizerDsp.BAND_COUNT) next.add(0f)
            next[bandIndex] = clamped
            current.copy(bandLevelsDb = next)
        }
    }

    fun applyPreset(id: String): EqualizerPreset {
        val preset = EqualizerPreset.byId(id)
        presetId = preset.id
        updateAndPersist { it.copy(bandLevelsDb = preset.bandLevelsDb) }
        return preset
    }

    fun setBassBoost(enabled: Boolean, strength: Int) {
        updateAndPersist {
            it.copy(bassBoostEnabled = enabled, bassBoostStrength = strength.coerceIn(0, 1000))
        }
    }

    fun setVirtualizer(enabled: Boolean, strength: Int) {
        updateAndPersist {
            it.copy(virtualizerEnabled = enabled, virtualizerStrength = strength.coerceIn(0, 1000))
        }
    }

    fun setLoudness(enabled: Boolean, gainMb: Int) {
        updateAndPersist {
            it.copy(loudnessEnabled = enabled, loudnessGainMb = gainMb.coerceIn(0, 1000))
        }
    }

    fun applyProfile(profile: ListeningProfile) {
        presetId = "profile:${profile.id}"
        val normalized = List(EqualizerDsp.BAND_COUNT) { idx ->
            profile.bandLevelsDb.getOrElse(idx) { 0f }
                .coerceIn(-EqualizerDsp.MAX_BAND_DB.toFloat(), EqualizerDsp.MAX_BAND_DB.toFloat())
        }
        updateAndPersist {
            AudioEffectsSettings(
                equalizerEnabled = profile.equalizerEnabled,
                bandLevelsDb = normalized,
                bassBoostEnabled = profile.bassBoostEnabled,
                bassBoostStrength = profile.bassBoostStrength.coerceIn(0, 1000),
                virtualizerEnabled = profile.virtualizerEnabled,
                virtualizerStrength = profile.virtualizerStrength.coerceIn(0, 1000),
                loudnessEnabled = profile.loudnessEnabled,
                loudnessGainMb = profile.loudnessGainMb.coerceIn(0, 1000),
            )
        }
    }

    private fun updateAndPersist(transform: (AudioEffectsSettings) -> AudioEffectsSettings) {
        _settings.update(transform)
        preferences.saveEffects(_settings.value)
    }
}
