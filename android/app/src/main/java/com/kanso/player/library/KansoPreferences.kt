package com.kanso.player.library

import android.content.Context
import android.content.SharedPreferences
import com.kanso.player.audio.AudioEffectsSettings
import com.kanso.player.audio.AudioOutputMode
import com.kanso.player.audio.ListeningGearType
import com.kanso.player.audio.ListeningOutputKind
import com.kanso.player.audio.ListeningProfile
import org.json.JSONArray
import org.json.JSONObject

/**
 * Persistent preferences repository for Kanso (folder allowlist, EQ/DSP effects,
 * Listening Profiles, output mode, ReplayGain).
 */
class KansoPreferences(context: Context) {
    private val prefs: SharedPreferences =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    // ---- Folder Allowlist ----
    var selectedFoldersOnly: Boolean
        get() = prefs.getBoolean(KEY_SELECTED_ONLY, false)
        set(value) = prefs.edit().putBoolean(KEY_SELECTED_ONLY, value).apply()

    var allowedDirectories: Set<String>
        get() = prefs.getStringSet(KEY_ALLOWED_DIRS, emptySet())
            ?.map { DirectoryRuleResolver.normalizePath(it) }
            ?.filter { it.isNotEmpty() }
            ?.toSet()
            ?: emptySet()
        set(value) = prefs.edit()
            .putStringSet(KEY_ALLOWED_DIRS, value.map { DirectoryRuleResolver.normalizePath(it) }.toSet())
            .apply()

    fun toggleFolderAllowed(path: String): Set<String> {
        val norm = DirectoryRuleResolver.normalizePath(path)
        val next = allowedDirectories.toMutableSet()
        if (!next.add(norm)) next.remove(norm)
        allowedDirectories = next
        return next
    }

    // ---- Audio Output & ReplayGain ----
    var audioOutputMode: AudioOutputMode
        get() = runCatching {
            AudioOutputMode.valueOf(prefs.getString(KEY_OUTPUT_MODE, AudioOutputMode.SYSTEM_DEFAULT.name)!!)
        }.getOrDefault(AudioOutputMode.SYSTEM_DEFAULT)
        set(value) = prefs.edit().putString(KEY_OUTPUT_MODE, value.name).apply()

    var replayGainEnabled: Boolean
        get() = prefs.getBoolean(KEY_REPLAY_GAIN, false)
        set(value) = prefs.edit().putBoolean(KEY_REPLAY_GAIN, value).apply()

    var replayGainAlbumMode: Boolean
        get() = prefs.getBoolean(KEY_REPLAY_GAIN_ALBUM, false)
        set(value) = prefs.edit().putBoolean(KEY_REPLAY_GAIN_ALBUM, value).apply()

    // ---- Equalizer & Effects ----
    var equalizerPresetId: String
        get() = prefs.getString(KEY_EQ_PRESET, "flat") ?: "flat"
        set(value) = prefs.edit().putString(KEY_EQ_PRESET, value).apply()

    fun loadEffects(): AudioEffectsSettings {
        val bandsJson = prefs.getString(KEY_EQ_BANDS, null)
        val bands = if (bandsJson != null) {
            runCatching {
                val arr = JSONArray(bandsJson)
                List(10) { idx -> arr.optDouble(idx, 0.0).toFloat() }
            }.getOrElse { List(10) { 0f } }
        } else {
            List(10) { 0f }
        }
        return AudioEffectsSettings(
            equalizerEnabled = prefs.getBoolean(KEY_EQ_ENABLED, false),
            bandLevelsDb = bands,
            bassBoostEnabled = prefs.getBoolean(KEY_BASS_ENABLED, false),
            bassBoostStrength = prefs.getInt(KEY_BASS_STRENGTH, 0),
            virtualizerEnabled = prefs.getBoolean(KEY_VIRT_ENABLED, false),
            virtualizerStrength = prefs.getInt(KEY_VIRT_STRENGTH, 0),
            loudnessEnabled = prefs.getBoolean(KEY_LOUD_ENABLED, false),
            loudnessGainMb = prefs.getInt(KEY_LOUD_GAIN, 0),
        )
    }

    fun saveEffects(settings: AudioEffectsSettings) {
        val bands = JSONArray().apply {
            settings.bandLevelsDb.take(10).forEach { put(it.toDouble()) }
        }
        prefs.edit()
            .putBoolean(KEY_EQ_ENABLED, settings.equalizerEnabled)
            .putString(KEY_EQ_BANDS, bands.toString())
            .putBoolean(KEY_BASS_ENABLED, settings.bassBoostEnabled)
            .putInt(KEY_BASS_STRENGTH, settings.bassBoostStrength)
            .putBoolean(KEY_VIRT_ENABLED, settings.virtualizerEnabled)
            .putInt(KEY_VIRT_STRENGTH, settings.virtualizerStrength)
            .putBoolean(KEY_LOUD_ENABLED, settings.loudnessEnabled)
            .putInt(KEY_LOUD_GAIN, settings.loudnessGainMb)
            .apply()
    }

    // ---- Listening Profiles ----
    var autoSwitchEnabled: Boolean
        get() = prefs.getBoolean(KEY_AUTO_SWITCH, true)
        set(value) = prefs.edit().putBoolean(KEY_AUTO_SWITCH, value).apply()

    var activeProfileId: String?
        get() = prefs.getString(KEY_ACTIVE_PROFILE, null)
        set(value) = prefs.edit().putString(KEY_ACTIVE_PROFILE, value).apply()

    fun loadProfiles(): List<ListeningProfile> {
        val raw = prefs.getString(KEY_PROFILES_JSON, null) ?: return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val o = arr.getJSONObject(i)
                    val bandArr = o.optJSONArray("bandLevelsDb")
                    val bands = List(10) { idx -> bandArr?.optDouble(idx, 0.0)?.toFloat() ?: 0f }
                    val gear = runCatching { ListeningGearType.valueOf(o.getString("gearType")) }
                        .getOrDefault(ListeningGearType.CUSTOM)
                    val kind = o.optString("linkedOutputKind").takeIf { it.isNotBlank() && it != "null" }
                        ?.let { name -> runCatching { ListeningOutputKind.valueOf(name) }.getOrNull() }
                    add(
                        ListeningProfile(
                            id = o.getString("id"),
                            name = o.getString("name"),
                            gearType = gear,
                            linkedDeviceName = o.optString("linkedDeviceName")
                                .takeIf { it.isNotBlank() && it != "null" },
                            linkedOutputKind = kind,
                            autoSwitch = o.optBoolean("autoSwitch", true),
                            equalizerEnabled = o.optBoolean("equalizerEnabled", true),
                            bandLevelsDb = bands,
                            bassBoostEnabled = o.optBoolean("bassBoostEnabled", false),
                            bassBoostStrength = o.optInt("bassBoostStrength", 0),
                            virtualizerEnabled = o.optBoolean("virtualizerEnabled", false),
                            virtualizerStrength = o.optInt("virtualizerStrength", 0),
                            loudnessEnabled = o.optBoolean("loudnessEnabled", false),
                            loudnessGainMb = o.optInt("loudnessGainMb", 0),
                        )
                    )
                }
            }
        }.getOrDefault(emptyList())
    }

    fun saveProfiles(profiles: List<ListeningProfile>) {
        val arr = JSONArray()
        for (p in profiles) {
            val bands = JSONArray().apply { p.bandLevelsDb.take(10).forEach { put(it.toDouble()) } }
            val obj = JSONObject().apply {
                put("id", p.id)
                put("name", p.name)
                put("gearType", p.gearType.name)
                put("linkedDeviceName", p.linkedDeviceName ?: JSONObject.NULL)
                put("linkedOutputKind", p.linkedOutputKind?.name ?: JSONObject.NULL)
                put("autoSwitch", p.autoSwitch)
                put("equalizerEnabled", p.equalizerEnabled)
                put("bandLevelsDb", bands)
                put("bassBoostEnabled", p.bassBoostEnabled)
                put("bassBoostStrength", p.bassBoostStrength)
                put("virtualizerEnabled", p.virtualizerEnabled)
                put("virtualizerStrength", p.virtualizerStrength)
                put("loudnessEnabled", p.loudnessEnabled)
                put("loudnessGainMb", p.loudnessGainMb)
            }
            arr.put(obj)
        }
        prefs.edit().putString(KEY_PROFILES_JSON, arr.toString()).apply()
    }

    companion object {
        private const val PREFS_NAME = "kanso_prefs"
        private const val KEY_SELECTED_ONLY = "selected_folders_only"
        private const val KEY_ALLOWED_DIRS = "allowed_directories"
        private const val KEY_OUTPUT_MODE = "audio_output_mode"
        private const val KEY_REPLAY_GAIN = "replay_gain_enabled"
        private const val KEY_REPLAY_GAIN_ALBUM = "replay_gain_album_mode"
        private const val KEY_EQ_ENABLED = "eq_enabled"
        private const val KEY_EQ_PRESET = "eq_preset"
        private const val KEY_EQ_BANDS = "eq_bands"
        private const val KEY_BASS_ENABLED = "bass_enabled"
        private const val KEY_BASS_STRENGTH = "bass_strength"
        private const val KEY_VIRT_ENABLED = "virt_enabled"
        private const val KEY_VIRT_STRENGTH = "virt_strength"
        private const val KEY_LOUD_ENABLED = "loud_enabled"
        private const val KEY_LOUD_GAIN = "loud_gain"
        private const val KEY_AUTO_SWITCH = "profiles_auto_switch"
        private const val KEY_ACTIVE_PROFILE = "active_profile_id"
        private const val KEY_PROFILES_JSON = "listening_profiles_json"
    }
}
