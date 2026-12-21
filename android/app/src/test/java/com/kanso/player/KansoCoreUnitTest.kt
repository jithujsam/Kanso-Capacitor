package com.kanso.player

import com.kanso.player.audio.ListeningGearType
import com.kanso.player.audio.ListeningOutputKind
import com.kanso.player.audio.ListeningProfile
import com.kanso.player.library.DirectoryRuleResolver
import com.kanso.player.library.LocalLyricsReader
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class KansoCoreUnitTest {

    @Test
    fun directoryResolver_allFoldersMode_allowsEverything() {
        val resolver = DirectoryRuleResolver(selectedFoldersOnly = false)
        assertTrue(resolver.isPathAllowed("/storage/emulated/0/WhatsApp/Media/WhatsApp Audio/a.opus"))
        assertTrue(resolver.isPathAllowed("/storage/emulated/0/Music/FLAC/track.flac"))
    }

    @Test
    fun directoryResolver_selectedOnly_allowsNestedAndBlocksOthers() {
        val resolver = DirectoryRuleResolver(
            selectedFoldersOnly = true,
            allowedDirectories = setOf("/storage/emulated/0/Music/FLAC"),
        )
        assertTrue(resolver.isPathAllowed("/storage/emulated/0/Music/FLAC/01.flac"))
        assertTrue(resolver.isPathAllowed("/storage/emulated/0/Music/FLAC/Album/02.flac"))
        assertFalse(resolver.isPathAllowed("/storage/emulated/0/WhatsApp/Media/WhatsApp Audio/voice.opus"))
        assertFalse(resolver.isPathAllowed("/storage/emulated/0/Recordings/Call/call.m4a"))
    }

    @Test
    fun directoryResolver_emptyAllowlist_blocksAll() {
        val resolver = DirectoryRuleResolver(selectedFoldersOnly = true, allowedDirectories = emptySet())
        assertFalse(resolver.isPathAllowed("/storage/emulated/0/Music/FLAC/01.flac"))
    }

    @Test
    fun listeningProfile_findBestMatch_respectsPrecedenceAndAutoSwitch() {
        val profiles = listOf(
            ListeningProfile("p-bt", "Generic BT", ListeningGearType.TWS, null, ListeningOutputKind.BLUETOOTH, true),
            ListeningProfile("p-xm5", "XM5", ListeningGearType.TWS, "Sony WF-1000XM5", ListeningOutputKind.BLUETOOTH, true),
            ListeningProfile("p-dac", "Off DAC", ListeningGearType.USB_DAC, "FiiO KA15", ListeningOutputKind.USB, false),
        )

        assertEquals("p-xm5", ListeningProfile.findBestMatch(profiles, "sony wf-1000xm5", ListeningOutputKind.BLUETOOTH)?.id)
        assertEquals("p-bt", ListeningProfile.findBestMatch(profiles, "Other Earbuds", ListeningOutputKind.BLUETOOTH)?.id)
        assertNull(ListeningProfile.findBestMatch(profiles, "FiiO KA15", ListeningOutputKind.USB))
    }

    @Test
    fun localLyricsReader_parsesSyncedAndSkipsMalformedTimestamps() {
        val raw = """
            [ar:Ren Takahashi]
            [00:12.50]Amber clouds dissolve
            [00:05.00]Quiet tide
            [01:99.00]Malformed seconds ignored
            [01:02.125]Still waters
        """.trimIndent()

        val payload = LocalLyricsReader.parseLrc(raw)
        val synced = payload.synced
        assertNotNull(synced)
        assertEquals(3, synced!!.size)
        assertEquals(5_000L, synced[0].timeMs)
        assertEquals("Quiet tide", synced[0].line)
        assertEquals(12_500L, synced[1].timeMs)
        assertEquals(62_125L, synced[2].timeMs)
    }
}
