package com.consistrack.app

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.AccessibilityServiceInfo
import android.content.Context
import android.content.Intent
import android.provider.Settings
import android.view.accessibility.AccessibilityEvent
import android.view.accessibility.AccessibilityManager
import android.widget.Toast

/**
 * AccessibilityService that monitors window state changes to block apps
 * selected for an active ConsisTrack task without inspecting window content.
 */
class AppBlockerAccessibilityService : AccessibilityService() {

    companion object {
        private const val DEBOUNCE_MS = 750L
        private const val SHORTS_DEBOUNCE_MS = 1200L

        @Volatile
        private var lastBlockedPackage: String = ""

        @Volatile
        private var lastBlockedTimestamp: Long = 0L

        @Volatile
        private var lastShortBlockedTimestamp: Long = 0L

        fun isServiceEnabled(context: Context): Boolean {
            try {
                val am = context.getSystemService(Context.ACCESSIBILITY_SERVICE) as? AccessibilityManager
                val enabledList = am?.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
                val targetName = AppBlockerAccessibilityService::class.java.name
                if (enabledList != null) {
                    val found = enabledList.any { info ->
                        val si = info.resolveInfo?.serviceInfo
                        si != null &&
                            si.packageName == context.packageName &&
                            (si.name == targetName || si.name.endsWith(".AppBlockerAccessibilityService"))
                    }
                    if (found) return true
                }
            } catch (_: Exception) {
                // Fallback to Settings.Secure check below
            }

            return try {
                val enabledFlag = Settings.Secure.getInt(
                    context.contentResolver,
                    Settings.Secure.ACCESSIBILITY_ENABLED,
                    0
                )
                if (enabledFlag != 1) return false

                val enabledServices = Settings.Secure.getString(
                    context.contentResolver,
                    Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
                ) ?: return false

                val fullComponent = "${context.packageName}/${AppBlockerAccessibilityService::class.java.name}"
                val shortComponent = "${context.packageName}/.AppBlockerAccessibilityService"
                enabledServices.split(':').any { entry ->
                    entry.equals(fullComponent, ignoreCase = true) ||
                        entry.equals(shortComponent, ignoreCase = true)
                }
            } catch (_: Exception) {
                false
            }
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        val eventType = event.eventType
        if (eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED &&
            eventType != AccessibilityEvent.TYPE_WINDOW_CONTENT_CHANGED
        ) {
            return
        }

        val packageName = event.packageName?.toString()?.trim().orEmpty()
        if (packageName.isEmpty()) return

        if (AppLockStorage.isNeverBlockPackage(applicationContext, packageName)) {
            return
        }

        if (eventType == AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) {
            val matchingRule = AppLockStorage.getMatchingActiveRule(applicationContext, packageName)
            if (matchingRule != null) {
                val now = System.currentTimeMillis()
                if (packageName == lastBlockedPackage && (now - lastBlockedTimestamp) < DEBOUNCE_MS) {
                    return
                }
                lastBlockedPackage = packageName
                lastBlockedTimestamp = now

                val appName = matchingRule.packageAppNames[packageName]
                    ?: resolveAppLabel(packageName)

                val lockIntent = Intent(this, AppLockActivity::class.java).apply {
                    flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or
                        Intent.FLAG_ACTIVITY_SINGLE_TOP or
                        Intent.FLAG_ACTIVITY_NO_ANIMATION
                    putExtra(AppLockActivity.EXTRA_BLOCKED_PACKAGE, packageName)
                    putExtra(AppLockActivity.EXTRA_BLOCKED_APP_NAME, appName)
                    putExtra(AppLockActivity.EXTRA_TASK_ID, matchingRule.taskId)
                    putExtra(AppLockActivity.EXTRA_TASK_TITLE, matchingRule.taskTitle)
                    putExtra(AppLockActivity.EXTRA_END_TIME_MILLIS, matchingRule.endTimeMillis)
                    putExtra(AppLockActivity.EXTRA_MANUAL_FOCUS, matchingRule.manualFocusActive)
                }
                startActivity(lockIntent)
                return
            }
        }

        val shortsConfig = AppLockStorage.loadShortVideoConfig(applicationContext)
        if (ShortVideoBlocker.isTargetPackageEnabled(packageName, shortsConfig)) {
            val now = System.currentTimeMillis()
            if ((now - lastShortBlockedTimestamp) < SHORTS_DEBOUNCE_MS) {
                return
            }
            val blockedPlatform = ShortVideoBlocker.detectBlockedShortFeed(
                packageName,
                rootInActiveWindow,
                shortsConfig
            )
            if (blockedPlatform != null) {
                lastShortBlockedTimestamp = now
                AppLockStorage.recordShortVideoBlocked(applicationContext)
                performGlobalAction(GLOBAL_ACTION_BACK)
                try {
                    Toast.makeText(
                        applicationContext,
                        "$blockedPlatform blocked by ConsisTrack",
                        Toast.LENGTH_SHORT
                    ).show()
                } catch (_: Exception) {
                }
            }
        }
    }

    override fun onInterrupt() {
        // No transient state to clean up
    }

    private fun resolveAppLabel(packageName: String): String {
        return try {
            val appInfo = packageManager.getApplicationInfo(packageName, 0)
            packageManager.getApplicationLabel(appInfo).toString()
        } catch (_: Exception) {
            packageName
        }
    }
}

