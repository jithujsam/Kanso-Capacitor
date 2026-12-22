package com.kanso.player

import com.kanso.player.update.AppUpdateManager
import com.kanso.player.update.AppVersionComparator
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AppUpdateTest {

    @Test
    fun versionComparatorHandlesSemverAndPrerelease() {
        assertTrue(AppVersionComparator.isNewer("0.1.0-concept", "0.1.0"))
        assertTrue(AppVersionComparator.isNewer("0.1.0-concept", "v0.2.0"))
        assertTrue(AppVersionComparator.isNewer("v0.2.0", "v1.0.0"))
        assertTrue(AppVersionComparator.isNewer("0.2.1", "0.2.10"))
        assertFalse(AppVersionComparator.isNewer("v0.2.0", "0.2.0"))
        assertFalse(AppVersionComparator.isNewer("1.0.0", "0.9.9"))
        assertFalse(AppVersionComparator.isNewer("0.1.0", "0.1.0-concept"))
        assertFalse(AppVersionComparator.isNewer("0.1.0", "not-a-version"))
    }

    @Test
    fun updateManagerRestrictsDownloadUrlsToGitHubHttps() {
        assertTrue(AppUpdateManager.isAllowedDownloadUrl("https://github.com/jithujsam/Kanso-Capacitor/releases/download/v0.2.0/Kanso-v0.2.0.apk"))
        assertTrue(AppUpdateManager.isAllowedDownloadUrl("https://objects.githubusercontent.com/some/path"))
        assertTrue(AppUpdateManager.isAllowedDownloadUrl("https://release-assets.githubusercontent.com/some/path"))
        assertFalse(AppUpdateManager.isAllowedDownloadUrl("http://github.com/jithujsam/Kanso-Capacitor/releases/download/v0.2.0/app.apk"))
        assertFalse(AppUpdateManager.isAllowedDownloadUrl("https://evil.example.com/app.apk"))
    }

    @Test
    fun parsesGitHubReleaseJsonAndDigest() {
        val sampleDigest = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
        val json = """
            {
              "tag_name": "v0.2.0",
              "body": "Faster FLAC scanning and Zen Deck polish",
              "published_at": "2026-12-22T05:00:00Z",
              "assets": [
                {
                  "name": "Kanso-v0.2.0.apk",
                  "size": 24117248,
                  "browser_download_url": "https://github.com/jithujsam/Kanso-Capacitor/releases/download/v0.2.0/Kanso-v0.2.0.apk",
                  "digest": "sha256:$sampleDigest"
                }
              ]
            }
        """.trimIndent()

        val info = AppUpdateManager.parseLatestReleaseJson("0.1.0-concept", json)
        assertTrue(info.available)
        assertEquals("v0.2.0", info.latestVersion)
        assertEquals("Kanso-v0.2.0.apk", info.assetName)
        assertEquals(24117248L, info.assetSizeBytes)
        assertEquals(sampleDigest, info.sha256)
        assertNotNull(info.downloadUrl)

        assertNull(AppUpdateManager.extractSha256Digest("invalid"))
    }
}
