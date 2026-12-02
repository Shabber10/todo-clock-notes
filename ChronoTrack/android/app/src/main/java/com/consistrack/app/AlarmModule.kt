package com.consistrack.app

import android.app.AlarmManager
import android.content.Context
import android.content.Intent
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.provider.Settings
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod

class AlarmModule(reactContext: ReactApplicationContext) : ReactContextBaseJavaModule(reactContext) {

    override fun getName(): String = "NativeAlarmModule"

    @ReactMethod
    fun scheduleAlarm(
        id: String,
        timeInMillis: Double,
        title: String,
        message: String,
        stage: String,
        targetTime: String,
        promise: Promise
    ) {
        try {
            val context = reactApplicationContext
            val triggerMillis = timeInMillis.toLong()
            AlarmScheduler.scheduleAlarm(
                context = context,
                alarmId = id,
                timeInMillis = triggerMillis,
                title = title,
                message = message,
                stage = stage,
                targetTime = targetTime
            )
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("ALARM_SCHEDULE_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun cancelAlarm(id: String, promise: Promise) {
        try {
            AlarmScheduler.cancelAlarm(reactApplicationContext, id)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("ALARM_CANCEL_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun cancelOccurrenceAlarms(promise: Promise) {
        try {
            val context = reactApplicationContext
            val all = AlarmStorage.getAllAlarms(context)
            for (item in all) {
                if (!item.id.startsWith("test_alarm_")) {
                    AlarmScheduler.cancelAlarm(context, item.id)
                }
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("ALARM_CANCEL_OCCURRENCES_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun setAlarmPreferences(
        vibrateEnabled: Boolean,
        snoozeMinutes: Int,
        soundUri: String,
        promise: Promise
    ) {
        try {
            AlarmStorage.savePreferences(reactApplicationContext, vibrateEnabled, snoozeMinutes, soundUri)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("ALARM_PREFS_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun checkCanDrawOverlays(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                promise.resolve(Settings.canDrawOverlays(reactApplicationContext))
            } else {
                promise.resolve(true)
            }
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun cancelAllAlarms(promise: Promise) {
        try {
            AlarmScheduler.cancelAllAlarms(reactApplicationContext)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("ALARM_CANCEL_ALL_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun playCompletionChime(promise: Promise) {
        try {
            val uri = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)
            if (uri != null) {
                val ringtone = RingtoneManager.getRingtone(reactApplicationContext, uri)
                ringtone?.play()
            }
            promise.resolve(true)
        } catch (e: Exception) {
            promise.resolve(false)
        }
    }

    @ReactMethod
    fun stopActiveAlarm(promise: Promise) {
        try {
            AlarmService.stopAlarmService(reactApplicationContext)
            promise.resolve(true)
        } catch (e: Exception) {
            promise.reject("ALARM_STOP_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun testAlarm(title: String, message: String, delaySeconds: Int, promise: Promise) {
        try {
            val context = reactApplicationContext
            val delay = if (delaySeconds <= 0) 5 else delaySeconds
            val triggerAt = System.currentTimeMillis() + (delay * 1000L)
            val testId = "test_alarm_${System.currentTimeMillis()}"

            AlarmScheduler.scheduleAlarm(
                context = context,
                alarmId = testId,
                timeInMillis = triggerAt,
                title = title,
                message = message,
                stage = "start",
                targetTime = "Now"
            )
            promise.resolve(testId)
        } catch (e: Exception) {
            promise.reject("ALARM_TEST_ERROR", e.message, e)
        }
    }

    @ReactMethod
    fun checkCanScheduleExactAlarms(promise: Promise) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val alarmManager = reactApplicationContext.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
                promise.resolve(alarmManager?.canScheduleExactAlarms() == true)
            } else {
                promise.resolve(true)
            }
        } catch (e: Exception) {
            promise.resolve(true)
        }
    }

    @ReactMethod
    fun openExactAlarmSettings() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            try {
                val intent = Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM).apply {
                    data = Uri.parse("package:${reactApplicationContext.packageName}")
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                reactApplicationContext.startActivity(intent)
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }

    @ReactMethod
    fun openOverlaySettings() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                val intent = Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:${reactApplicationContext.packageName}")
                ).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                reactApplicationContext.startActivity(intent)
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }
}

