package com.consistrack.app

import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.net.Uri
import android.provider.Settings
import android.util.Base64
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableMap
import java.io.ByteArrayOutputStream

class AppLockModule(private val reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "NativeAppLockModule"

    @ReactMethod
    fun getInstalledApps(promise: Promise) {
        Thread {
            try {
                val pm = reactContext.packageManager
                val launcherIntent = Intent(Intent.ACTION_MAIN).apply {
                    addCategory(Intent.CATEGORY_LAUNCHER)
                }
                val resolveInfos = pm.queryIntentActivities(launcherIntent, 0)
                val protectedPackages = AppLockStorage.getProtectedPackages(reactContext)
                val seenPackages = linkedMapOf<String, WritableMap>()

                for (info in resolveInfos) {
                    val pkg = info.activityInfo?.packageName ?: continue
                    if (protectedPackages.contains(pkg) || seenPackages.containsKey(pkg)) {
                        continue
                    }

                    val label = try {
                        info.loadLabel(pm)?.toString()?.trim().orEmpty().ifEmpty { pkg }
                    } catch (_: Exception) {
                        pkg
                    }

                    val iconBase64 = try {
                        val drawable = info.loadIcon(pm)
                        drawableToBase64DataUri(drawable)
                    } catch (_: Exception) {
                        ""
                    }

                    val item = Arguments.createMap().apply {
                        putString("packageName", pkg)
                        putString("appName", label)
                        putString("iconBase64", iconBase64)
                    }
                    seenPackages[pkg] = item
                }

                val sorted = seenPackages.values.sortedBy {
                    it.getString("appName")?.lowercase() ?: ""
                }
                val resultArray = Arguments.createArray()
                sorted.forEach { resultArray.pushMap(it) }
                promise.resolve(resultArray)
            } catch (e: Exception) {
                promise.reject("INSTALLED_APPS_ERR", "Failed to load installed applications", e)
            }
        }.start()
    }

    @ReactMethod
    fun isAccessibilityEnabled(promise: Promise) {
        try {
            promise.resolve(AppBlockerAccessibilityService.isServiceEnabled(reactContext))
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun openAccessibilitySettings() {
        try {
            val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
        } catch (_: Exception) {
            try {
                val fallback = Intent(Settings.ACTION_SETTINGS).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                reactContext.startActivity(fallback)
            } catch (_: Exception) {
            }
        }
    }

    @ReactMethod
    fun openAppDetailsSettings() {
        try {
            val intent = Intent(
                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.fromParts("package", reactContext.packageName, null)
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            reactContext.startActivity(intent)
        } catch (_: Exception) {
        }
    }

    @ReactMethod
    fun syncActiveAppLocks(rulesJson: String, promise: Promise) {
        try {
            AppLockStorage.saveRulesJson(reactContext, rulesJson)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("SYNC_APP_LOCKS_ERR", "Failed to sync active app locks", e)
        }
    }

    @ReactMethod
    fun clearAppLocks(promise: Promise) {
        try {
            AppLockStorage.clearAllRules(reactContext)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("CLEAR_APP_LOCKS_ERR", "Failed to clear app locks", e)
        }
    }

    @ReactMethod
    fun clearQuickUnlockForTask(taskId: String, promise: Promise) {
        try {
            AppLockStorage.clearQuickUnlockForTask(reactContext, taskId)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("CLEAR_QUICK_UNLOCK_ERR", "Failed to clear quick unlock", e)
        }
    }

    @ReactMethod
    fun getActiveLockStatus(promise: Promise) {
        try {
            val allRules = AppLockStorage.loadRules(reactContext)
            val activeRules = AppLockStorage.getCurrentlyActiveRules(reactContext)
            val map = Arguments.createMap().apply {
                putBoolean("accessibilityEnabled", AppBlockerAccessibilityService.isServiceEnabled(reactContext))
                putInt("activeRulesCount", activeRules.size)
                putInt("configuredRulesCount", allRules.size)
            }
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("LOCK_STATUS_ERR", "Failed to inspect lock status", e)
        }
    }

    @ReactMethod
    fun setShortVideoBlockerConfig(configJson: String, promise: Promise) {
        try {
            AppLockStorage.saveShortVideoConfig(reactContext, configJson)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("SHORTS_CFG_ERR", "Failed to save short-video blocker config", e)
        }
    }

    @ReactMethod
    fun getShortVideoBlockerStats(promise: Promise) {
        try {
            val cfg = AppLockStorage.loadShortVideoConfig(reactContext)
            val (todayCount, totalCount) = AppLockStorage.getShortVideoStats(reactContext)
            val map = Arguments.createMap().apply {
                putBoolean("blockYouTubeShorts", cfg.blockYouTubeShorts)
                putBoolean("blockInstagramReels", cfg.blockInstagramReels)
                putBoolean("blockSnapchatSpotlight", cfg.blockSnapchatSpotlight)
                putBoolean("blockFacebookReels", cfg.blockFacebookReels)
                putInt("blockedToday", todayCount)
                putInt("blockedTotal", totalCount)
            }
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("SHORTS_STATS_ERR", "Failed to load short-video blocker stats", e)
        }
    }

    @ReactMethod
    fun startStrictFocusSession(title: String, packagesJson: String, durationMinutes: Int, promise: Promise) {
        try {
            val endMillis = AppLockStorage.startStrictFocusSession(
                reactContext,
                title,
                packagesJson,
                durationMinutes
            )
            promise.resolve(endMillis.toDouble())
        } catch (e: Exception) {
            promise.reject("STRICT_FOCUS_ERR", "Failed to start strict focus session", e)
        }
    }

    @ReactMethod
    fun getStrictFocusStatus(promise: Promise) {
        try {
            val activeRule = AppLockStorage.loadActiveStrictFocusRule(reactContext)
            val map = Arguments.createMap().apply {
                putBoolean("active", activeRule != null)
                putDouble("endTimeMillis", activeRule?.endTimeMillis?.toDouble() ?: 0.0)
                putString("title", activeRule?.taskTitle ?: "")
            }
            promise.resolve(map)
        } catch (e: Exception) {
            promise.reject("STRICT_STATUS_ERR", "Failed to inspect strict focus status", e)
        }
    }

    private fun drawableToBase64DataUri(drawable: Drawable): String {
        val size = 72
        val rawBitmap = if (drawable is BitmapDrawable && drawable.bitmap != null) {
            Bitmap.createScaledBitmap(drawable.bitmap, size, size, true)
        } else {
            val bitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bitmap)
            drawable.setBounds(0, 0, canvas.width, canvas.height)
            drawable.draw(canvas)
            bitmap
        }

        val stream = ByteArrayOutputStream()
        rawBitmap.compress(Bitmap.CompressFormat.PNG, 90, stream)
        val encoded = Base64.encodeToString(stream.toByteArray(), Base64.NO_WRAP)
        return "data:image/png;base64,$encoded"
    }
}

