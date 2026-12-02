package com.consistrack.app

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build

object AlarmScheduler {

    fun scheduleAlarm(
        context: Context,
        alarmId: String,
        timeInMillis: Long,
        title: String,
        message: String,
        stage: String,
        targetTime: String
    ) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return

        // Save alarm to persistent storage for boot recovery
        val storedAlarm = StoredAlarm(
            id = alarmId,
            timeInMillis = timeInMillis,
            title = title,
            message = message,
            stage = stage,
            targetTime = targetTime
        )
        AlarmStorage.saveAlarm(context, storedAlarm)

        val intent = Intent(context, AlarmReceiver::class.java).apply {
            action = AlarmReceiver.ACTION_ALARM_TRIGGER
            putExtra(AlarmReceiver.EXTRA_ALARM_ID, alarmId)
            putExtra(AlarmReceiver.EXTRA_TITLE, title)
            putExtra(AlarmReceiver.EXTRA_MESSAGE, message)
            putExtra(AlarmReceiver.EXTRA_STAGE, stage)
            putExtra(AlarmReceiver.EXTRA_TARGET_TIME, targetTime)
        }

        val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }

        val pendingIntent = PendingIntent.getBroadcast(
            context,
            alarmId.hashCode(),
            intent,
            flags
        )

        // Create showPendingIntent for AlarmClockInfo (shows on lockscreen and status bar)
        val showIntent = Intent(context, AlarmActivity::class.java).apply {
            putExtra(AlarmReceiver.EXTRA_ALARM_ID, alarmId)
            putExtra(AlarmReceiver.EXTRA_TITLE, title)
            putExtra(AlarmReceiver.EXTRA_MESSAGE, message)
            putExtra(AlarmReceiver.EXTRA_STAGE, stage)
            putExtra(AlarmReceiver.EXTRA_TARGET_TIME, targetTime)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }

        val showPendingIntent = PendingIntent.getActivity(
            context,
            alarmId.hashCode() + 1000,
            showIntent,
            flags
        )

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                val alarmClockInfo = AlarmManager.AlarmClockInfo(timeInMillis, showPendingIntent)
                alarmManager.setAlarmClock(alarmClockInfo, pendingIntent)
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, timeInMillis, pendingIntent)
            } else {
                alarmManager.setExact(AlarmManager.RTC_WAKEUP, timeInMillis, pendingIntent)
            }
        } catch (e: SecurityException) {
            // In Android 12+, exact alarm permission might be revoked; fallback to setAndAllowWhileIdle
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, timeInMillis, pendingIntent)
            } else {
                alarmManager.set(AlarmManager.RTC_WAKEUP, timeInMillis, pendingIntent)
            }
        }
    }

    fun cancelAlarm(context: Context, alarmId: String) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val intent = Intent(context, AlarmReceiver::class.java).apply {
            action = AlarmReceiver.ACTION_ALARM_TRIGGER
        }
        val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }
        val pendingIntent = PendingIntent.getBroadcast(
            context,
            alarmId.hashCode(),
            intent,
            flags
        )
        alarmManager.cancel(pendingIntent)
        AlarmStorage.removeAlarm(context, alarmId)
    }

    fun cancelAllAlarms(context: Context) {
        val all = AlarmStorage.getAllAlarms(context)
        for (item in all) {
            cancelAlarm(context, item.id)
        }
        AlarmStorage.clearAll(context)
    }

    fun snoozeAlarm(
        context: Context,
        alarmId: String,
        snoozeMinutes: Int,
        title: String,
        stage: String
    ) {
        val snoozeTime = System.currentTimeMillis() + (snoozeMinutes * 60 * 1000L)
        val snoozedId = "${alarmId}_snooze_${System.currentTimeMillis()}"
        scheduleAlarm(
            context = context,
            alarmId = snoozedId,
            timeInMillis = snoozeTime,
            title = title,
            message = "Snoozed alarm ($snoozeMinutes min)",
            stage = stage,
            targetTime = ""
        )
    }

    fun rescheduleAll(context: Context) {
        val all = AlarmStorage.getAllAlarms(context)
        val now = System.currentTimeMillis()
        for (item in all) {
            if (item.timeInMillis > now) {
                scheduleAlarm(
                    context,
                    item.id,
                    item.timeInMillis,
                    item.title,
                    item.message,
                    item.stage,
                    item.targetTime
                )
            } else {
                AlarmStorage.removeAlarm(context, item.id)
            }
        }
    }
}

