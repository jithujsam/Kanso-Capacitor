package com.kanso.player.audio

enum class AudioOutputMode {
    SYSTEM_DEFAULT,
    DIRECT,
    PCM_FLOAT,
    BIT_PERFECT_USB;

    val usesFloatOutput: Boolean
        get() = this == PCM_FLOAT || this == BIT_PERFECT_USB
}

data class AudioEffectsSettings(
    val equalizerEnabled: Boolean = false,
    val bandLevelsDb: List<Float> = List(EqualizerDsp.BAND_COUNT) { 0f },
    val bassBoostEnabled: Boolean = false,
    val bassBoostStrength: Int = 0,
    val virtualizerEnabled: Boolean = false,
    val virtualizerStrength: Int = 0,
    val loudnessEnabled: Boolean = false,
    val loudnessGainMb: Int = 0,
) {
    val anyEnabled: Boolean
        get() = equalizerEnabled || bassBoostEnabled || virtualizerEnabled || loudnessEnabled
}

data class EqualizerPreset(
    val id: String,
    val label: String,
    val bandLevelsDb: List<Float>,
) {
    companion object {
        val BUILT_IN: List<EqualizerPreset> = listOf(
            EqualizerPreset("flat", "Flat", listOf(0f, 0f, 0f, 0f, 0f, 0f, 0f, 0f, 0f, 0f)),
            EqualizerPreset("warm", "Warm", listOf(3f, 2.5f, 1.5f, 0.5f, 0f, -0.5f, -1f, -1f, -0.5f, 0f)),
            EqualizerPreset("bass", "Bass Boost", listOf(6f, 5f, 3.5f, 1.5f, 0f, 0f, 0f, 0f, 0f, 0f)),
            EqualizerPreset("vocal", "Vocal", listOf(-2f, -1.5f, -0.5f, 1f, 3f, 3.5f, 2.5f, 1f, 0f, -1f)),
            EqualizerPreset("treble", "Air & Detail", listOf(-1f, -0.5f, 0f, 0f, 0.5f, 1.5f, 2.5f, 3.5f, 4f, 4.5f)),
            EqualizerPreset("harman", "Harman-ish", listOf(4f, 3f, 1f, -0.5f, -0.5f, 0.5f, 2.5f, 3f, 1.5f, 0.5f)),
        )

        fun byId(id: String): EqualizerPreset =
            BUILT_IN.firstOrNull { it.id.equals(id, ignoreCase = true) } ?: BUILT_IN.first()
    }
}
