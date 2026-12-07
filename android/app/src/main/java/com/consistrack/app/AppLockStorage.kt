package com.consistrack.app

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.provider.Settings
import org.json.JSONArray
import org.json.JSONObject

data class AppLockRule(
    val taskId: String,
    val taskTitle: String,
    val startTimeMillis: Long,
    val endTimeMillis: Long,
    val manualFocusActive: Boolean,
    val lockedPackages: Set<String>,
    val packageAppNames: Map<String, String>
)

/**
 * SharedPreferences-backed persistence for per-task app lock rules,
 * safe system exclusions, and temporary quick-unlock exemptions.
 */
object AppLockStorage {
    private const val PREFS_NAME = "consistrack_app_lock_prefs"
    private const val KEY_RULES_JSON = "active_lock_rules"
    private const val KEY_QUICK_UNLOCKS_JSON = "quick_unlock_until_map"
    private const val KEY_SHORTS_CONFIG_JSON = "short_video_blocker_config"
    private const val KEY_SHORTS_TOTAL = "shorts_blocked_total"
    private const val KEY_SHORTS_TODAY = "shorts_blocked_today"
    private const val KEY_SHORTS_DATE = "shorts_blocked_date"
    private const val KEY_STRICT_FOCUS_JSON = "strict_focus_session_json"
    const val STRICT_FOCUS_TASK_ID = "strict_focus_session"

    private val CORE_PROTECTED_PACKAGES = setOf(
        "android",
        "com.android.systemui",
        "com.android.settings",
        "com.android.phone",
        "com.android.server.telecom",
        "com.android.emergency",
        "com.android.incallui",
        "com.android.dialer",
        "com.google.android.dialer",
        "com.android.permissioncontroller",
        "com.google.android.permissioncontroller",
        "com.android.packageinstaller",
        "com.google.android.packageinstaller",
        "com.android.launcher",
        "com.android.launcher3",
        "com.google.android.apps.nexuslauncher",
        "com.sec.android.app.launcher",
        "com.miui.home",
        "com.oneplus.launcher"
    )

    private fun getPrefs(context: Context) =
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun saveRulesJson(context: Context, rulesJson: String) {
        val cleaned = try {
            val arr = JSONArray(rulesJson)
            arr.toString()
        } catch (_: Exception) {
            "[]"
        }
        getPrefs(context).edit().putString(KEY_RULES_JSON, cleaned).apply()
        pruneExpiredQuickUnlocks(context)
    }

    fun clearAllRules(context: Context) {
        getPrefs(context).edit()
            .putString(KEY_RULES_JSON, "[]")
            .remove(KEY_QUICK_UNLOCKS_JSON)
            .apply()
    }

    fun grantQuickUnlock(context: Context, taskId: String, endTimeMillis: Long) {
        if (taskId.isBlank() || taskId == STRICT_FOCUS_TASK_ID) return
        val now = System.currentTimeMillis()
        val until = if (endTimeMillis > now) endTimeMillis else now + 30L * 60L * 1000L
        val map = loadQuickUnlockMap(context).toMutableMap()
        map[taskId] = until
        saveQuickUnlockMap(context, map)
    }

    fun clearQuickUnlockForTask(context: Context, taskId: String) {
        if (taskId.isBlank()) return
        val map = loadQuickUnlockMap(context).toMutableMap()
        if (map.remove(taskId) != null) {
            saveQuickUnlockMap(context, map)
        }
    }

    fun loadRules(context: Context): List<AppLockRule> {
        val raw = getPrefs(context).getString(KEY_RULES_JSON, "[]") ?: "[]"
        val result = mutableListOf<AppLockRule>()
        try {
            val arr = JSONArray(raw)
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val taskId = obj.optString("taskId", "")
                val taskTitle = obj.optString("taskTitle", "Active Task")
                val startMs = obj.optLong("startTimeMillis", 0L)
                val endMs = obj.optLong("endTimeMillis", 0L)
                val manualFocus = obj.optBoolean("manualFocusActive", false)

                val packages = mutableSetOf<String>()
                val pkgArr = obj.optJSONArray("lockedPackages")
                if (pkgArr != null) {
                    for (j in 0 until pkgArr.length()) {
                        val pkg = pkgArr.optString(j, "").trim()
                        if (pkg.isNotEmpty()) {
                            packages.add(pkg)
                        }
                    }
                }

                val names = mutableMapOf<String, String>()
                val namesObj = obj.optJSONObject("packageAppNames")
                if (namesObj != null) {
                    val keys = namesObj.keys()
                    while (keys.hasNext()) {
                        val key = keys.next()
                        names[key] = namesObj.optString(key, key)
                    }
                }

                if (taskId.isNotEmpty() && packages.isNotEmpty()) {
                    result.add(
                        AppLockRule(
                            taskId = taskId,
                            taskTitle = taskTitle,
                            startTimeMillis = startMs,
                            endTimeMillis = endMs,
                            manualFocusActive = manualFocus,
                            lockedPackages = packages,
                            packageAppNames = names
                        )
                    )
                }
            }
        } catch (_: Exception) {
            return emptyList()
        }
        return result
    }

    fun getCurrentlyActiveRules(context: Context, nowMs: Long = System.currentTimeMillis()): List<AppLockRule> {
        pruneExpiredQuickUnlocks(context, nowMs)
        val quickUnlocks = loadQuickUnlockMap(context)
        val rules = loadRules(context).filter { rule ->
            val quickUntil = quickUnlocks[rule.taskId] ?: 0L
            if (quickUntil > nowMs) {
                return@filter false
            }
            val inScheduledWindow = rule.startTimeMillis > 0L &&
                rule.endTimeMillis > rule.startTimeMillis &&
                nowMs >= rule.startTimeMillis &&
                nowMs < rule.endTimeMillis
            rule.manualFocusActive || inScheduledWindow
        }.toMutableList()

        loadActiveStrictFocusRule(context, nowMs)?.let { rules.add(0, it) }
        return rules
    }

    fun saveShortVideoConfig(context: Context, configJson: String) {
        getPrefs(context).edit().putString(KEY_SHORTS_CONFIG_JSON, configJson).apply()
    }

    fun loadShortVideoConfig(context: Context): ShortVideoBlockerConfig {
        val raw = getPrefs(context).getString(KEY_SHORTS_CONFIG_JSON, null) ?: return ShortVideoBlockerConfig()
        return try {
            val obj = JSONObject(raw)
            ShortVideoBlockerConfig(
                blockYouTubeShorts = obj.optBoolean("blockYouTubeShorts", false),
                blockInstagramReels = obj.optBoolean("blockInstagramReels", false),
                blockSnapchatSpotlight = obj.optBoolean("blockSnapchatSpotlight", false),
                blockFacebookReels = obj.optBoolean("blockFacebookReels", false)
            )
        } catch (_: Exception) {
            ShortVideoBlockerConfig()
        }
    }

    fun recordShortVideoBlocked(context: Context) {
        val prefs = getPrefs(context)
        val today = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
        val savedDate = prefs.getString(KEY_SHORTS_DATE, "") ?: ""
        val currentToday = if (savedDate == today) prefs.getInt(KEY_SHORTS_TODAY, 0) else 0
        val currentTotal = prefs.getInt(KEY_SHORTS_TOTAL, 0)
        prefs.edit()
            .putString(KEY_SHORTS_DATE, today)
            .putInt(KEY_SHORTS_TODAY, currentToday + 1)
            .putInt(KEY_SHORTS_TOTAL, currentTotal + 1)
            .apply()
    }

    fun getShortVideoStats(context: Context): Pair<Int, Int> {
        val prefs = getPrefs(context)
        val today = java.text.SimpleDateFormat("yyyy-MM-dd", java.util.Locale.US).format(java.util.Date())
        val savedDate = prefs.getString(KEY_SHORTS_DATE, "") ?: ""
        val todayCount = if (savedDate == today) prefs.getInt(KEY_SHORTS_TODAY, 0) else 0
        val totalCount = prefs.getInt(KEY_SHORTS_TOTAL, 0)
        return Pair(todayCount, totalCount)
    }

    fun startStrictFocusSession(
        context: Context,
        title: String,
        packagesJson: String,
        durationMinutes: Int
    ): Long {
        val now = System.currentTimeMillis()
        val existingEnd = loadActiveStrictFocusRule(context, now)?.endTimeMillis ?: 0L
        val requestedEnd = now + durationMinutes.coerceAtLeast(1) * 60_000L
        // Timer-locked Strict Mode cannot be shortened once active
        val finalEnd = maxOf(existingEnd, requestedEnd)

        val obj = JSONObject().apply {
            put("title", title.ifBlank { "Strict Focus Session" })
            put("startTimeMillis", now)
            put("endTimeMillis", finalEnd)
            put("packages", JSONArray(packagesJson))
        }
        getPrefs(context).edit().putString(KEY_STRICT_FOCUS_JSON, obj.toString()).apply()
        return finalEnd
    }

    fun loadActiveStrictFocusRule(context: Context, nowMs: Long = System.currentTimeMillis()): AppLockRule? {
        val raw = getPrefs(context).getString(KEY_STRICT_FOCUS_JSON, null) ?: return null
        return try {
            val obj = JSONObject(raw)
            val endMs = obj.optLong("endTimeMillis", 0L)
            if (endMs <= nowMs) {
                getPrefs(context).edit().remove(KEY_STRICT_FOCUS_JSON).apply()
                return null
            }
            val startMs = obj.optLong("startTimeMillis", nowMs)
            val title = obj.optString("title", "Strict Focus Session")
            val arr = obj.optJSONArray("packages") ?: JSONArray()
            val pkgs = mutableSetOf<String>()
            val names = mutableMapOf<String, String>()
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                val pkg = item.optString("packageName", "").trim()
                val appName = item.optString("appName", pkg).trim()
                if (pkg.isNotEmpty() && !isNeverBlockPackage(context, pkg)) {
                    pkgs.add(pkg)
                    names[pkg] = appName.ifEmpty { pkg }
                }
            }
            if (pkgs.isEmpty()) return null
            AppLockRule(
                taskId = STRICT_FOCUS_TASK_ID,
                taskTitle = "$title (Strict Mode)",
                startTimeMillis = startMs,
                endTimeMillis = endMs,
                manualFocusActive = true,
                lockedPackages = pkgs,
                packageAppNames = names
            )
        } catch (_: Exception) {
            null
        }
    }

    fun getMatchingActiveRule(context: Context, packageName: String, nowMs: Long = System.currentTimeMillis()): AppLockRule? {
        if (packageName.isBlank() || isNeverBlockPackage(context, packageName)) {
            return null
        }
        return getCurrentlyActiveRules(context, nowMs).firstOrNull { rule ->
            rule.lockedPackages.contains(packageName)
        }
    }

    fun getProtectedPackages(context: Context): Set<String> {
        val protectedSet = CORE_PROTECTED_PACKAGES.toMutableSet()
        protectedSet.add(context.packageName)

        try {
            val pm = context.packageManager
            val homeIntent = Intent(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_HOME)
            }
            pm.queryIntentActivities(homeIntent, PackageManager.MATCH_DEFAULT_ONLY).forEach { resolveInfo ->
                resolveInfo.activityInfo?.packageName?.let { protectedSet.add(it) }
            }

            val dialIntent = Intent(Intent.ACTION_DIAL)
            pm.queryIntentActivities(dialIntent, PackageManager.MATCH_DEFAULT_ONLY).forEach { resolveInfo ->
                resolveInfo.activityInfo?.packageName?.let { protectedSet.add(it) }
            }
        } catch (_: Exception) {
            // Best-effort dynamic system package resolution
        }

        try {
            val defaultIme = Settings.Secure.getString(
                context.contentResolver,
                Settings.Secure.DEFAULT_INPUT_METHOD
            )
            if (!defaultIme.isNullOrBlank()) {
                ComponentName.unflattenFromString(defaultIme)?.packageName?.let {
                    protectedSet.add(it)
                }
            }
        } catch (_: Exception) {
            // Ignore Settings access issues
        }

        return protectedSet
    }

    fun isNeverBlockPackage(context: Context, packageName: String): Boolean {
        if (packageName.isBlank()) return true
        return getProtectedPackages(context).contains(packageName)
    }

    private fun loadQuickUnlockMap(context: Context): Map<String, Long> {
        val raw = getPrefs(context).getString(KEY_QUICK_UNLOCKS_JSON, "{}") ?: "{}"
        val map = mutableMapOf<String, Long>()
        try {
            val obj = JSONObject(raw)
            val keys = obj.keys()
            while (keys.hasNext()) {
                val key = keys.next()
                val until = obj.optLong(key, 0L)
                if (until > 0L) {
                    map[key] = until
                }
            }
        } catch (_: Exception) {
            return emptyMap()
        }
        return map
    }

    private fun saveQuickUnlockMap(context: Context, map: Map<String, Long>) {
        val obj = JSONObject()
        map.forEach { (k, v) -> obj.put(k, v) }
        getPrefs(context).edit().putString(KEY_QUICK_UNLOCKS_JSON, obj.toString()).apply()
    }

    private fun pruneExpiredQuickUnlocks(context: Context, nowMs: Long = System.currentTimeMillis()) {
        val existing = loadQuickUnlockMap(context)
        if (existing.isEmpty()) return
        val filtered = existing.filterValues { it > nowMs }
        if (filtered.size != existing.size) {
            saveQuickUnlockMap(context, filtered)
        }
    }
}

