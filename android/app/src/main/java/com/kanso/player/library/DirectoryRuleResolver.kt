package com.kanso.player.library

import java.io.File

/**
 * Resolves whether an audio file path is visible under Kanso's
 * Selected Folders Only (Allowlist Mode).
 */
class DirectoryRuleResolver(
    val selectedFoldersOnly: Boolean,
    allowedDirectories: Set<String> = emptySet(),
) {
    private val normalizedAllowed: Set<String> = allowedDirectories
        .map { normalizePath(it) }
        .filter { it.isNotEmpty() }
        .toSet()

    fun isPathAllowed(filePath: String): Boolean {
        if (!selectedFoldersOnly) return true
        if (normalizedAllowed.isEmpty()) return false

        val normalizedFile = normalizePath(filePath)
        val parentDir = normalizedFile.substringBeforeLast('/', missingDelimiterValue = "/")

        return normalizedAllowed.any { allowed ->
            parentDir == allowed || parentDir.startsWith("$allowed/")
        }
    }

    companion object {
        fun normalizePath(rawPath: String): String {
            val trimmed = rawPath.trim()
            if (trimmed.isEmpty()) return ""
            return try {
                File(trimmed).canonicalPath.trimEnd('/').ifEmpty { "/" }
            } catch (_: Exception) {
                trimmed.replace('\\', '/').trimEnd('/').ifEmpty { "/" }
            }
        }
    }
}
