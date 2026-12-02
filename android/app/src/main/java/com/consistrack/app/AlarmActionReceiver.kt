package com.consistrack.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.widget.Toast

class AlarmActionReceiver : BroadcastReceiver() {

    companion object {
        const val ACTION_DISMISS = "com.consistrack.app.ACTION_ALARM_DISMISS"
        const val ACTION_SNOOZE = "com.consistrack.app.ACTION_ALARM_SNOOZE"
    }

    override fun onReceive(context: Context, intent: Intent) {
        val action = intent.action ?: return

        when (action) {
            ACTION_DISMISS -> {
                // Stop alarm service
                AlarmService.stopAlarmService(context)
                Toast.makeText(context, "Alarm dismissed", Toast.LENGTH_SHORT).show()
            }
            ACTION_SNOOZE -> {
                val alarmId = intent.getStringExtra(AlarmReceiver.EXTRA_ALARM_ID) ?: "snooze"
                val title = intent.getStringExtra(AlarmReceiver.EXTRA_TITLE) ?: "Task Reminder"
                val stage = intent.getStringExtra(AlarmReceiver.EXTRA_STAGE) ?: "start"
                val snoozeMins = AlarmStorage.getSnoozeMinutes(context)

                AlarmScheduler.snoozeAlarm(context, alarmId, snoozeMins, title, stage)
                AlarmService.stopAlarmService(context)
                Toast.makeText(context, "Alarm snoozed for $snoozeMins minutes", Toast.LENGTH_SHORT).show()
            }
        }
    }
}

