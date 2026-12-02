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
        if (taskId.isBlank()) return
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
        return loadRules(context).filter { rule ->
            val quickUntil = quickUnlocks[rule.taskId] ?: 0L
            if (quickUntil > nowMs) {
                return@filter false
            }
            val inScheduledWindow = rule.startTimeMillis > 0L &&
                rule.endTimeMillis > rule.startTimeMillis &&
                nowMs >= rule.startTimeMillis &&
                nowMs < rule.endTimeMillis
            rule.manualFocusActive || inScheduledWindow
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

