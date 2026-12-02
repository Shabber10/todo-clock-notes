package com.consistrack.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.PowerManager
import androidx.core.content.ContextCompat

class AlarmReceiver : BroadcastReceiver() {

    companion object {
        const val ACTION_ALARM_TRIGGER = "com.consistrack.app.ALARM_TRIGGER"
        const val EXTRA_ALARM_ID = "ALARM_ID"
        const val EXTRA_TITLE = "TITLE"
        const val EXTRA_MESSAGE = "MESSAGE"
        const val EXTRA_STAGE = "STAGE"
        const val EXTRA_TARGET_TIME = "TARGET_TIME"
    }

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return

        if (action == Intent.ACTION_BOOT_COMPLETED || action == Intent.ACTION_MY_PACKAGE_REPLACED) {
            AlarmScheduler.rescheduleAll(context)
            return
        }

        if (action == ACTION_ALARM_TRIGGER) {
            val alarmId = intent.getStringExtra(EXTRA_ALARM_ID) ?: "alarm_${System.currentTimeMillis()}"
            val title = intent.getStringExtra(EXTRA_TITLE) ?: "Task Reminder"
            val message = intent.getStringExtra(EXTRA_MESSAGE) ?: "Your scheduled task is starting now."
            val stage = intent.getStringExtra(EXTRA_STAGE) ?: "start"
            val targetTime = intent.getStringExtra(EXTRA_TARGET_TIME) ?: ""

            // Acquire CPU wake lock for 10 seconds to ensure the service and activity start reliably
            val powerManager = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
            val wakeLock = powerManager?.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "ConsisTrack:AlarmReceiverWakeLock"
            )
            wakeLock?.acquire(10_000L)

            // Start AlarmService as Foreground Service
            val serviceIntent = Intent(context, AlarmService::class.java).apply {
                putExtra(EXTRA_ALARM_ID, alarmId)
                putExtra(EXTRA_TITLE, title)
                putExtra(EXTRA_MESSAGE, message)
                putExtra(EXTRA_STAGE, stage)
                putExtra(EXTRA_TARGET_TIME, targetTime)
            }

            try {
                ContextCompat.startForegroundService(context, serviceIntent)
            } catch (e: Exception) {
                e.printStackTrace()
            }
        }
    }
}

