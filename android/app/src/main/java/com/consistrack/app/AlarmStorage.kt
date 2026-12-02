package com.consistrack.app

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONArray
import org.json.JSONObject

data class StoredAlarm(
    val id: String,
    val timeInMillis: Long,
    val title: String,
    val message: String,
    val stage: String,
    val targetTime: String
)

object AlarmStorage {
    private const val PREF_NAME = "consistrack_alarms_pref"
    private const val KEY_ALARMS = "active_scheduled_alarms"
    private const val KEY_VIBRATE = "pref_vibrate_enabled"
    private const val KEY_SNOOZE_MINS = "pref_snooze_minutes"
    private const val KEY_SOUND_URI = "pref_sound_uri"

    private fun getPrefs(context: Context): SharedPreferences {
        return context.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)
    }

    fun savePreferences(context: Context, vibrateEnabled: Boolean, snoozeMinutes: Int, soundUri: String) {
        val safeSnooze = if (snoozeMinutes > 0) snoozeMinutes else 10
        getPrefs(context).edit()
            .putBoolean(KEY_VIBRATE, vibrateEnabled)
            .putInt(KEY_SNOOZE_MINS, safeSnooze)
            .putString(KEY_SOUND_URI, soundUri)
            .apply()
    }

    fun isVibrateEnabled(context: Context): Boolean {
        return getPrefs(context).getBoolean(KEY_VIBRATE, true)
    }

    fun getSnoozeMinutes(context: Context): Int {
        val valMins = getPrefs(context).getInt(KEY_SNOOZE_MINS, 10)
        return if (valMins > 0) valMins else 10
    }

    fun getSoundUri(context: Context): String {
        return getPrefs(context).getString(KEY_SOUND_URI, "") ?: ""
    }

    fun saveAlarm(context: Context, alarm: StoredAlarm) {
        val list = getAllAlarms(context).toMutableList()
        list.removeAll { it.id == alarm.id }
        list.add(alarm)
        saveList(context, list)
    }

    fun removeAlarm(context: Context, alarmId: String) {
        val list = getAllAlarms(context).toMutableList()
        list.removeAll { it.id == alarmId }
        saveList(context, list)
    }

    fun clearAll(context: Context) {
        getPrefs(context).edit().remove(KEY_ALARMS).apply()
    }

    fun getAllAlarms(context: Context): List<StoredAlarm> {
        val jsonString = getPrefs(context).getString(KEY_ALARMS, null) ?: return emptyList()
        val result = mutableListOf<StoredAlarm>()
        try {
            val array = JSONArray(jsonString)
            for (i in 0 until array.length()) {
                val obj = array.getJSONObject(i)
                result.add(
                    StoredAlarm(
                        id = obj.getString("id"),
                        timeInMillis = obj.getLong("timeInMillis"),
                        title = obj.getString("title"),
                        message = obj.getString("message"),
                        stage = obj.getString("stage"),
                        targetTime = obj.optString("targetTime", "")
                    )
                )
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
        return result
    }

    private fun saveList(context: Context, list: List<StoredAlarm>) {
        val array = JSONArray()
        for (item in list) {
            val obj = JSONObject().apply {
                put("id", item.id)
                put("timeInMillis", item.timeInMillis)
                put("title", item.title)
                put("message", item.message)
                put("stage", item.stage)
                put("targetTime", item.targetTime)
            }
            array.put(obj)
        }
        getPrefs(context).edit().putString(KEY_ALARMS, array.toString()).apply()
    }
}

