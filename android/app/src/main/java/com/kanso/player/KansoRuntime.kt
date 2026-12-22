package com.kanso.player

import android.content.Context
import com.kanso.player.audio.EqualizerManager
import com.kanso.player.audio.ListeningProfileManager
import com.kanso.player.library.KansoDatabase
import com.kanso.player.library.KansoPreferences
import com.kanso.player.library.LibraryScanner

/**
 * Process-wide lazy singleton container shared between PlaybackService, KansoAudioPlugin,
 * and KansoBarWidget4x1 without requiring Hilt/Dagger code generation.
 */
object KansoRuntime {
    @Volatile
    private var initialized = false

    lateinit var preferences: KansoPreferences
        private set
    lateinit var database: KansoDatabase
        private set
    lateinit var scanner: LibraryScanner
        private set
    lateinit var equalizerManager: EqualizerManager
        private set
    lateinit var profileManager: ListeningProfileManager
        private set

    fun ensureInitialized(context: Context) {
        if (initialized) return
        synchronized(this) {
            if (initialized) return
            val app = context.applicationContext
            preferences = KansoPreferences(app)
            database = KansoDatabase(app)
            scanner = LibraryScanner(app, database, preferences)
            equalizerManager = EqualizerManager(preferences)
            profileManager = ListeningProfileManager(
                context = app,
                preferences = preferences,
                equalizerManager = equalizerManager,
                onPreferredDeviceChanged = { device ->
                    com.kanso.player.audio.PlaybackService.instance?.setPreferredAudioDevice(device)
                },
            )
            initialized = true
        }
    }
}
