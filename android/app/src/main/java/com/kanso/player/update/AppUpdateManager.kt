package com.kanso.player.update

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import androidx.core.content.FileProvider
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.util.Locale

data class AppUpdateInfo(
    val available: Boolean,
    val currentVersion: String,
    val latestVersion: String,
    val releaseNotes: String,
    val assetName: String?,
    val assetSizeBytes: Long,
    val downloadUrl: String?,
    val sha256: String?,
    val publishedAt: String?,
)

enum class InstallResult {
    INSTALLING,
    PERMISSION_REQUIRED,
}

/**
 * Self-contained GitHub Releases updater using only platform HttpURLConnection,
 * SHA-256 verification, and Android FileProvider package installation.
 */
object AppUpdateManager {
    private const val RELEASES_LATEST_URL =
        "https://api.github.com/repos/jithujsam/Kanso-Capacitor/releases/latest"
    private const val CONNECT_TIMEOUT_MS = 10_000
    private const val READ_TIMEOUT_MS = 20_000
    private const val DOWNLOAD_READ_TIMEOUT_MS = 60_000
    private const val UPDATES_SUBDIR = "updates"

    private val ALLOWED_HOSTS = setOf(
        "github.com",
        "api.github.com",
        "objects.githubusercontent.com",
        "release-assets.githubusercontent.com",
        "github-releases.githubusercontent.com",
    )

    fun currentVersion(context: Context): Pair<String, Int> {
        val pkg = context.packageManager.getPackageInfo(context.packageName, 0)
        val name = pkg.versionName ?: "0.1.0"
        val code = pkg.longVersionCode.toInt()
        return name to code
    }

    internal fun isAllowedDownloadUrl(rawUrl: String): Boolean {
        return try {
            val url = URL(rawUrl)
            if (!url.protocol.equals("https", ignoreCase = true)) return false
            val host = url.host.lowercase(Locale.ROOT)
            host in ALLOWED_HOSTS
        } catch (_: Exception) {
            false
        }
    }

    internal fun parseLatestReleaseJson(currentVersion: String, rawJson: String): AppUpdateInfo {
        val json = JSONObject(rawJson)
        val tagName = json.optString("tag_name").trim()
        val releaseNotes = json.optString("body").trim()
        val publishedAt = json.optString("published_at").takeIf { it.isNotBlank() }

        val assets = json.optJSONArray("assets")
        var chosenApkName: String? = null
        var chosenApkUrl: String? = null
        var chosenApkSize = 0L
        var chosenSha256: String? = null
        var shaAssetUrl: String? = null

        if (assets != null) {
            for (i in 0 until assets.length()) {
                val asset = assets.optJSONObject(i) ?: continue
                val name = asset.optString("name").trim()
                val url = asset.optString("browser_download_url").trim()
                val lower = name.lowercase(Locale.ROOT)
                if (lower.endsWith(".sha256") && isAllowedDownloadUrl(url)) {
                    shaAssetUrl = url
                } else if (lower.endsWith(".apk") && isAllowedDownloadUrl(url)) {
                    // Prefer arm64/universal APK over smaller splits when multiple exist.
                    val isPreferred = chosenApkName == null ||
                        lower.contains("universal") ||
                        lower.contains("arm64") ||
                        lower.contains("debug")
                    if (isPreferred) {
                        chosenApkName = name
                        chosenApkUrl = url
                        chosenApkSize = asset.optLong("size", 0L)
                        chosenSha256 = extractSha256Digest(asset.optString("digest"))
                    }
                }
            }
        }

        if (chosenSha256 == null && shaAssetUrl != null) {
            chosenSha256 = runCatching { fetchText(shaAssetUrl) }
                .getOrNull()
                ?.let(::extractSha256Digest)
        }

        val isNewer = tagName.isNotEmpty() &&
            chosenApkUrl != null &&
            AppVersionComparator.isNewer(currentVersion, tagName)

        return AppUpdateInfo(
            available = isNewer,
            currentVersion = currentVersion,
            latestVersion = tagName.ifEmpty { currentVersion },
            releaseNotes = releaseNotes,
            assetName = chosenApkName,
            assetSizeBytes = chosenApkSize,
            downloadUrl = chosenApkUrl,
            sha256 = chosenSha256,
            publishedAt = publishedAt,
        )
    }

    internal fun extractSha256Digest(raw: String?): String? {
        if (raw.isNullOrBlank()) return null
        val cleaned = raw.trim().removePrefix("sha256:").removePrefix("SHA256:")
        val hex = Regex("""\b[0-9a-fA-F]{64}\b""").find(cleaned)?.value ?: return null
        return hex.lowercase(Locale.ROOT)
    }

    suspend fun checkForUpdates(context: Context): AppUpdateInfo = withContext(Dispatchers.IO) {
        val (currentName, _) = currentVersion(context)
        val raw = fetchText(RELEASES_LATEST_URL)
        parseLatestReleaseJson(currentName, raw)
    }

    suspend fun downloadAndInstall(
        context: Context,
        downloadUrl: String,
        assetName: String,
        expectedSha256: String?,
        onProgress: (progress: Int, downloadedBytes: Long, totalBytes: Long) -> Unit,
    ): InstallResult = withContext(Dispatchers.IO) {
        require(isAllowedDownloadUrl(downloadUrl)) { "Untrusted update download URL" }

        val updatesDir = File(context.cacheDir, UPDATES_SUBDIR).apply { mkdirs() }
        // Clean previous APKs before downloading.
        updatesDir.listFiles()?.forEach { runCatching { it.delete() } }

        val safeName = assetName.replace(Regex("""[^a-zA-Z0-9._-]"""), "_").ifBlank { "kanso-update.apk" }
        val targetFile = File(updatesDir, safeName)

        val conn = openFollowingRedirects(downloadUrl, DOWNLOAD_READ_TIMEOUT_MS)
        try {
            val code = conn.responseCode
            if (code !in 200..299) {
                throw IllegalStateException("Download failed with HTTP $code")
            }
            val total = conn.contentLengthLong.coerceAtLeast(0L)
            val digest = MessageDigest.getInstance("SHA-256")
            var downloaded = 0L
            var lastReportedPct = -1

            conn.inputStream.buffered().use { input ->
                FileOutputStream(targetFile).use { output ->
                    val buffer = ByteArray(16 * 1024)
                    while (true) {
                        val read = input.read(buffer)
                        if (read < 0) break
                        output.write(buffer, 0, read)
                        digest.update(buffer, 0, read)
                        downloaded += read
                        val pct = if (total > 0L) ((downloaded * 100L) / total).toInt().coerceIn(0, 100) else 0
                        if (pct != lastReportedPct) {
                            lastReportedPct = pct
                            onProgress(pct, downloaded, total)
                        }
                    }
                    output.flush()
                }
            }

            onProgress(100, downloaded, total.coerceAtLeast(downloaded))

            val normalizedExpected = extractSha256Digest(expectedSha256)
            if (normalizedExpected != null) {
                val actualHex = digest.digest().joinToString("") { "%02x".format(it) }
                if (!actualHex.equals(normalizedExpected, ignoreCase = true)) {
                    targetFile.delete()
                    throw SecurityException("APK checksum mismatch — download deleted")
                }
            }
        } finally {
            conn.disconnect()
        }

        withContext(Dispatchers.Main) {
            if (!context.packageManager.canRequestPackageInstalls()) {
                val permIntent = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:${context.packageName}"),
                ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(permIntent)
                return@withContext InstallResult.PERMISSION_REQUIRED
            }

            val apkUri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                targetFile,
            )
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(apkUri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(installIntent)
            InstallResult.INSTALLING
        }
    }

    private fun fetchText(urlString: String): String {
        val conn = openFollowingRedirects(urlString, READ_TIMEOUT_MS)
        try {
            val code = conn.responseCode
            if (code !in 200..299) {
                throw IllegalStateException("GitHub API returned HTTP $code")
            }
            return conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
        } finally {
            conn.disconnect()
        }
    }

    private fun openFollowingRedirects(initialUrl: String, readTimeoutMs: Int): HttpURLConnection {
        var currentUrl = initialUrl
        repeat(5) {
            require(isAllowedDownloadUrl(currentUrl)) { "Redirected to untrusted URL: $currentUrl" }
            val conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                instanceFollowRedirects = false
                connectTimeout = CONNECT_TIMEOUT_MS
                readTimeout = readTimeoutMs
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("User-Agent", "Kanso-Android-Updater")
            }
            val code = conn.responseCode
            if (code in setOf(301, 302, 303, 307, 308)) {
                val loc = conn.getHeaderField("Location")
                conn.disconnect()
                require(!loc.isNullOrBlank()) { "Redirect missing Location header" }
                currentUrl = loc
            } else {
                return conn
            }
        }
        throw IllegalStateException("Too many redirects while fetching update")
    }
}
