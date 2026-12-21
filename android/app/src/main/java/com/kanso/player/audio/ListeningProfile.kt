package com.kanso.player.audio

enum class ListeningGearType {
    TWS, IEM, HEADPHONES, USB_DAC, SPEAKER, CUSTOM
}

enum class ListeningOutputKind {
    PHONE_SPEAKER, WIRED, USB, BLUETOOTH, HEARING_AID, OTHER
}

data class ListeningProfile(
    val id: String,
    val name: String,
    val gearType: ListeningGearType,
    val linkedDeviceName: String? = null,
    val linkedOutputKind: ListeningOutputKind? = null,
    val autoSwitch: Boolean = true,
    val equalizerEnabled: Boolean = true,
    val bandLevelsDb: List<Float> = List(10) { 0f },
    val bassBoostEnabled: Boolean = false,
    val bassBoostStrength: Int = 0,
    val virtualizerEnabled: Boolean = false,
    val virtualizerStrength: Int = 0,
    val loudnessEnabled: Boolean = false,
    val loudnessGainMb: Int = 0,
) {
    companion object {
        /**
         * Deterministic auto-switch precedence from BUILD_PLAN.md:
         * 1. Filter to profiles where autoSwitch == true.
         * 2. Exact match (case-insensitive): linkedDeviceName equals connected device name.
         * 3. Fallback match: linkedDeviceName is null/blank and linkedOutputKind equals active output kind.
         */
        fun findBestMatch(
            profiles: List<ListeningProfile>,
            deviceName: String?,
            outputKind: ListeningOutputKind,
        ): ListeningProfile? {
            val candidates = profiles.filter { it.autoSwitch }
            val normalizedName = deviceName?.trim()?.lowercase().orEmpty()

            if (normalizedName.isNotEmpty()) {
                val exact = candidates.firstOrNull {
                    it.linkedDeviceName?.trim()?.lowercase() == normalizedName
                }
                if (exact != null) return exact
            }

            return candidates.firstOrNull {
                it.linkedDeviceName.isNullOrBlank() && it.linkedOutputKind == outputKind
            }
        }
    }
}
