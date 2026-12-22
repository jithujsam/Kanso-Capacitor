package com.kanso.player.audio

import android.content.Context
import android.media.AudioAttributes
import android.media.AudioDeviceCallback
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import com.kanso.player.library.KansoPreferences
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asSharedFlow
import kotlinx.coroutines.flow.asStateFlow
import java.util.UUID

data class AudioOutputDeviceInfo(
    val id: Int,
    val name: String,
    val kind: ListeningOutputKind,
    val isActive: Boolean,
)

/**
 * Watches local audio routes continuously (not just while an output sheet is open),
 * exposes [outputs] and [activeDevice], and auto-applies matching [ListeningProfile]s
 * live via [EqualizerManager] with zero playback interruption.
 */
class ListeningProfileManager(
    context: Context,
    private val preferences: KansoPreferences,
    private val equalizerManager: EqualizerManager,
    private val onPreferredDeviceChanged: (AudioDeviceInfo?) -> Unit = {},
) {
    private val appContext = context.applicationContext
    private val audioManager = appContext.getSystemService(Context.AUDIO_SERVICE) as AudioManager

    private val _outputs = MutableStateFlow<List<AudioOutputDeviceInfo>>(emptyList())
    val outputs: StateFlow<List<AudioOutputDeviceInfo>> = _outputs.asStateFlow()

    private val _activeDevice = MutableStateFlow<AudioOutputDeviceInfo?>(null)
    val activeDevice: StateFlow<AudioOutputDeviceInfo?> = _activeDevice.asStateFlow()

    private val _profiles = MutableStateFlow(preferences.loadProfiles())
    val profiles: StateFlow<List<ListeningProfile>> = _profiles.asStateFlow()

    private val _activeProfileId = MutableStateFlow(preferences.activeProfileId)
    val activeProfileId: StateFlow<String?> = _activeProfileId.asStateFlow()

    private val _profileSwitchedEvents = MutableSharedFlow<ListeningProfile>(extraBufferCapacity = 8)
    val profileSwitchedEvents: SharedFlow<ListeningProfile> = _profileSwitchedEvents.asSharedFlow()

    private var preferredDeviceId: Int? = null
    private var lastAutoSwitchedEndpoint: String? = null
    private var callbackRegistered = false

    private val deviceCallback = object : AudioDeviceCallback() {
        override fun onAudioDevicesAdded(addedDevices: Array<out AudioDeviceInfo>?) = refresh(autoApply = true)

        override fun onAudioDevicesRemoved(removedDevices: Array<out AudioDeviceInfo>?) {
            if (removedDevices?.any { it.id == preferredDeviceId } == true) {
                preferredDeviceId = null
                onPreferredDeviceChanged(null)
            }
            refresh(autoApply = true)
        }
    }

    var autoSwitchEnabled: Boolean
        get() = preferences.autoSwitchEnabled
        set(value) {
            preferences.autoSwitchEnabled = value
            if (value) refresh(autoApply = true)
        }

    fun startWatching() {
        if (!callbackRegistered) {
            audioManager.registerAudioDeviceCallback(deviceCallback, Handler(Looper.getMainLooper()))
            callbackRegistered = true
        }
        refresh(autoApply = true)
    }

    fun stopWatching() {
        if (callbackRegistered) {
            runCatching { audioManager.unregisterAudioDeviceCallback(deviceCallback) }
            callbackRegistered = false
        }
    }

    fun selectOutputDevice(deviceId: Int) {
        val devices = mediaOutputs()
        val chosen = devices.firstOrNull { it.id == deviceId } ?: return
        val systemRoute = systemMediaRoute(devices)
        if (systemRoute != null && endpointKey(systemRoute) == endpointKey(chosen)) {
            preferredDeviceId = null
            onPreferredDeviceChanged(null)
        } else {
            preferredDeviceId = chosen.id
            onPreferredDeviceChanged(chosen)
        }
        refresh(autoApply = true)
    }

    fun applyProfileManually(profileId: String): ListeningProfile? {
        val profile = _profiles.value.firstOrNull { it.id == profileId } ?: return null
        _activeProfileId.value = profile.id
        preferences.activeProfileId = profile.id
        equalizerManager.applyProfile(profile)
        _profileSwitchedEvents.tryEmit(profile)
        return profile
    }

    fun saveCurrentAsProfile(
        name: String,
        gearType: ListeningGearType,
        bindCurrentDevice: Boolean,
        bindKindOnly: Boolean,
        autoSwitch: Boolean,
    ): ListeningProfile {
        val active = _activeDevice.value
        val fx = equalizerManager.settings.value
        val profile = ListeningProfile(
            id = "prof_${UUID.randomUUID().toString().take(8)}",
            name = name.trim().ifEmpty { gearType.name.replace('_', ' ') },
            gearType = gearType,
            linkedDeviceName = if (bindCurrentDevice && !bindKindOnly) active?.name else null,
            linkedOutputKind = if (bindCurrentDevice) active?.kind else null,
            autoSwitch = autoSwitch,
            equalizerEnabled = fx.equalizerEnabled,
            bandLevelsDb = fx.bandLevelsDb.take(10),
            bassBoostEnabled = fx.bassBoostEnabled,
            bassBoostStrength = fx.bassBoostStrength,
            virtualizerEnabled = fx.virtualizerEnabled,
            virtualizerStrength = fx.virtualizerStrength,
            loudnessEnabled = fx.loudnessEnabled,
            loudnessGainMb = fx.loudnessGainMb,
        )
        val next = _profiles.value + profile
        _profiles.value = next
        preferences.saveProfiles(next)
        _activeProfileId.value = profile.id
        preferences.activeProfileId = profile.id
        return profile
    }

    fun deleteProfile(profileId: String) {
        val next = _profiles.value.filterNot { it.id == profileId }
        _profiles.value = next
        preferences.saveProfiles(next)
        if (_activeProfileId.value == profileId) {
            _activeProfileId.value = null
            preferences.activeProfileId = null
        }
    }

    fun refresh(autoApply: Boolean = false) {
        val devices = mediaOutputs()
        val preferred = devices.firstOrNull { it.id == preferredDeviceId }
        if (preferredDeviceId != null && preferred == null) {
            preferredDeviceId = null
            onPreferredDeviceChanged(null)
        }
        val activeRaw = preferred
            ?: systemMediaRoute(devices)
            ?: devices.maxByOrNull { routePriority(it.kind()) }

        val mapped = devices
            .distinctBy { endpointKey(it) }
            .sortedWith(compareByDescending<AudioDeviceInfo> { routePriority(it.kind()) }.thenBy { it.productName.toString() })
            .map { dev ->
                AudioOutputDeviceInfo(
                    id = dev.id,
                    name = displayName(dev),
                    kind = dev.kind(),
                    isActive = activeRaw != null && endpointKey(dev) == endpointKey(activeRaw),
                )
            }
        _outputs.value = mapped

        val activeInfo = mapped.firstOrNull { it.isActive }
        _activeDevice.value = activeInfo

        val endpoint = activeRaw?.let(::endpointKey)
        if (autoApply && autoSwitchEnabled && activeInfo != null && endpoint != lastAutoSwitchedEndpoint) {
            lastAutoSwitchedEndpoint = endpoint
            val matched = ListeningProfile.findBestMatch(
                profiles = _profiles.value,
                deviceName = activeInfo.name,
                outputKind = activeInfo.kind,
            )
            if (matched != null && matched.id != _activeProfileId.value) {
                _activeProfileId.value = matched.id
                preferences.activeProfileId = matched.id
                equalizerManager.applyProfile(matched)
                _profileSwitchedEvents.tryEmit(matched)
            }
        }
    }

    private fun mediaOutputs(): List<AudioDeviceInfo> =
        audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
            .filter { it.isSink && it.type in MEDIA_OUTPUT_TYPES }

    private fun systemMediaRoute(devices: List<AudioDeviceInfo>): AudioDeviceInfo? {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) return null
        val attrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_MEDIA)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build()
        val route = runCatching { audioManager.getAudioDevicesForAttributes(attrs) }
            .getOrNull()
            ?.firstOrNull()
            ?: return null
        return devices.firstOrNull { it.type == route.type && it.address == route.address }
    }

    private fun displayName(device: AudioDeviceInfo): String = when (device.kind()) {
        ListeningOutputKind.PHONE_SPEAKER -> "This Phone"
        ListeningOutputKind.WIRED -> "Wired Headphones"
        else -> device.productName?.toString()?.trim()?.takeIf { it.isNotEmpty() } ?: "Audio Output"
    }

    private fun endpointKey(device: AudioDeviceInfo): String =
        device.address?.takeIf { it.isNotBlank() }?.let { "${device.kind()}:$it" }
            ?: "${device.type}:${device.productName}"

    private fun AudioDeviceInfo.kind(): ListeningOutputKind = when (type) {
        AudioDeviceInfo.TYPE_BUILTIN_SPEAKER -> ListeningOutputKind.PHONE_SPEAKER
        AudioDeviceInfo.TYPE_WIRED_HEADSET,
        AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
        AudioDeviceInfo.TYPE_LINE_ANALOG,
        -> ListeningOutputKind.WIRED
        AudioDeviceInfo.TYPE_USB_HEADSET,
        AudioDeviceInfo.TYPE_USB_DEVICE,
        AudioDeviceInfo.TYPE_USB_ACCESSORY,
        AudioDeviceInfo.TYPE_LINE_DIGITAL,
        AudioDeviceInfo.TYPE_DOCK,
        -> ListeningOutputKind.USB
        AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
        AudioDeviceInfo.TYPE_BLE_HEADSET,
        AudioDeviceInfo.TYPE_BLE_SPEAKER,
        -> ListeningOutputKind.BLUETOOTH
        AudioDeviceInfo.TYPE_HEARING_AID -> ListeningOutputKind.HEARING_AID
        else -> ListeningOutputKind.OTHER
    }

    private fun routePriority(kind: ListeningOutputKind): Int = when (kind) {
        ListeningOutputKind.BLUETOOTH, ListeningOutputKind.HEARING_AID -> 4
        ListeningOutputKind.USB -> 3
        ListeningOutputKind.WIRED -> 2
        ListeningOutputKind.OTHER -> 1
        ListeningOutputKind.PHONE_SPEAKER -> 0
    }

    private companion object {
        val MEDIA_OUTPUT_TYPES = setOf(
            AudioDeviceInfo.TYPE_BUILTIN_SPEAKER,
            AudioDeviceInfo.TYPE_WIRED_HEADSET,
            AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
            AudioDeviceInfo.TYPE_LINE_ANALOG,
            AudioDeviceInfo.TYPE_LINE_DIGITAL,
            AudioDeviceInfo.TYPE_USB_HEADSET,
            AudioDeviceInfo.TYPE_USB_DEVICE,
            AudioDeviceInfo.TYPE_USB_ACCESSORY,
            AudioDeviceInfo.TYPE_DOCK,
            AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
            AudioDeviceInfo.TYPE_BLE_HEADSET,
            AudioDeviceInfo.TYPE_BLE_SPEAKER,
            AudioDeviceInfo.TYPE_HEARING_AID,
        )
    }
}
