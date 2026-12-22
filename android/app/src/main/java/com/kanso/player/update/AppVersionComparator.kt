package com.kanso.player.update

/**
 * Semantic version comparison for GitHub Release tags (e.g. `v0.1.0-concept` vs `0.2.0` vs `v1.0.0`).
 * Pre-release versions sort before their matching stable release (`0.1.0-concept < 0.1.0`).
 */
object AppVersionComparator {
    private data class ParsedVersion(
        val core: List<Int>,
        val preRelease: String?,
    )

    private fun parse(raw: String): ParsedVersion? {
        val cleaned = raw.trim().removePrefix("v").removePrefix("V")
        if (cleaned.isEmpty()) return null
        val withoutBuild = cleaned.substringBefore('+')
        val coreStr = withoutBuild.substringBefore('-')
        val pre = if ('-' in withoutBuild) withoutBuild.substringAfter('-').takeIf { it.isNotBlank() } else null
        val parts = coreStr.split('.').map { it.toIntOrNull() ?: return null }
        if (parts.isEmpty()) return null
        return ParsedVersion(parts, pre)
    }

    /**
     * Returns true strictly when [candidate] represents a newer release than [current].
     */
    fun isNewer(current: String, candidate: String): Boolean {
        val c = parse(current) ?: return false
        val n = parse(candidate) ?: return false
        val maxLen = maxOf(c.core.size, n.core.size)
        for (i in 0 until maxLen) {
            val cv = c.core.getOrElse(i) { 0 }
            val nv = n.core.getOrElse(i) { 0 }
            if (nv != cv) return nv > cv
        }
        // Core versions match: stable > pre-release; otherwise lexicographical pre-release order.
        if (c.preRelease == null && n.preRelease == null) return false
        if (c.preRelease != null && n.preRelease == null) return true
        if (c.preRelease == null && n.preRelease != null) return false
        return n.preRelease!! > c.preRelease!!
    }
}
