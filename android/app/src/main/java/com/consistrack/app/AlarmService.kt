package com.consistrack.app

import android.app.KeyguardManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import androidx.core.app.NotificationCompat

class AlarmService : Service() {

    companion object {
        const val CHANNEL_ID = "consistrack_alarms_channel"
        const val NOTIFICATION_ID = 202611

        private var activeServiceInstance: AlarmService? = null

        fun stopAlarmService(context: Context) {
            val intent = Intent(context, AlarmService::class.java)
            context.stopService(intent)
        }
    }

    private var mediaPlayer: MediaPlayer? = null
    private var vibrator: Vibrator? = null
    private var wakeLock: PowerManager.WakeLock? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        activeServiceInstance = this
        createNotificationChannel()

        val powerManager = getSystemService(Context.POWER_SERVICE) as? PowerManager
        @Suppress("DEPRECATION")
        wakeLock = try {
            powerManager?.newWakeLock(
                PowerManager.SCREEN_BRIGHT_WAKE_LOCK or PowerManager.ACQUIRE_CAUSES_WAKEUP or PowerManager.ON_AFTER_RELEASE,
                "ConsisTrack:AlarmServiceWakeLock"
            )
        } catch (e: Exception) {
            powerManager?.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "ConsisTrack:AlarmServiceWakeLock"
            )
        }
        wakeLock?.acquire(60_000L) // 60s max
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val alarmId = intent?.getStringExtra(AlarmReceiver.EXTRA_ALARM_ID) ?: "alarm"
        val title = intent?.getStringExtra(AlarmReceiver.EXTRA_TITLE) ?: "Task Reminder"
        val message = intent?.getStringExtra(AlarmReceiver.EXTRA_MESSAGE) ?: "Your task is starting now."
        val stage = intent?.getStringExtra(AlarmReceiver.EXTRA_STAGE) ?: "start"
        val targetTime = intent?.getStringExtra(AlarmReceiver.EXTRA_TARGET_TIME) ?: ""

        // Start Foreground Service with notification
        val notification = buildAlarmNotification(alarmId, title, message, stage, targetTime)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(
                NOTIFICATION_ID,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
            )
        } else {
            startForeground(NOTIFICATION_ID, notification)
        }

        // Play alarm sound and vibration
        startAlarmSoundAndVibration()

        // Launch full-screen AlarmActivity
        launchAlarmActivity(alarmId, title, message, stage, targetTime)

        return START_NOT_STICKY
    }

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val audioAttributes = AudioAttributes.Builder()
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                .setUsage(AudioAttributes.USAGE_ALARM)
                .build()

            val alarmSound: Uri = Uri.parse("android.resource://" + packageName + "/" + R.raw.alarm_gentle)

            val channel = NotificationChannel(
                CHANNEL_ID,
                "Task Alarms & Reminders",
                NotificationManager.IMPORTANCE_HIGH
            ).apply {
                description = "Critical alerts when tasks start, wrap up, or require focus."
                setSound(alarmSound, audioAttributes)
                enableVibration(true)
                vibrationPattern = longArrayOf(0, 120, 180, 220, 1500)
                lockscreenVisibility = NotificationCompat.VISIBILITY_PUBLIC
                setBypassDnd(true)
            }

            val manager = getSystemService(NotificationManager::class.java)
            manager?.createNotificationChannel(channel)
        }
    }

    private fun buildAlarmNotification(
        alarmId: String,
        title: String,
        message: String,
        stage: String,
        targetTime: String
    ): android.app.Notification {
        val flags = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        } else {
            PendingIntent.FLAG_UPDATE_CURRENT
        }

        // Full Screen Intent to AlarmActivity
        val fullScreenIntent = Intent(this, AlarmActivity::class.java).apply {
            putExtra(AlarmReceiver.EXTRA_ALARM_ID, alarmId)
            putExtra(AlarmReceiver.EXTRA_TITLE, title)
            putExtra(AlarmReceiver.EXTRA_MESSAGE, message)
            putExtra(AlarmReceiver.EXTRA_STAGE, stage)
            putExtra(AlarmReceiver.EXTRA_TARGET_TIME, targetTime)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val fullScreenPendingIntent = PendingIntent.getActivity(
            this,
            alarmId.hashCode() + 2000,
            fullScreenIntent,
            flags
        )

        // Dismiss Action PendingIntent
        val dismissIntent = Intent(this, AlarmActionReceiver::class.java).apply {
            action = AlarmActionReceiver.ACTION_DISMISS
            putExtra(AlarmReceiver.EXTRA_ALARM_ID, alarmId)
        }
        val dismissPendingIntent = PendingIntent.getBroadcast(
            this,
            alarmId.hashCode() + 3000,
            dismissIntent,
            flags
        )

        // Snooze Action PendingIntent
        val snoozeIntent = Intent(this, AlarmActionReceiver::class.java).apply {
            action = AlarmActionReceiver.ACTION_SNOOZE
            putExtra(AlarmReceiver.EXTRA_ALARM_ID, alarmId)
            putExtra(AlarmReceiver.EXTRA_TITLE, title)
            putExtra(AlarmReceiver.EXTRA_STAGE, stage)
        }
        val snoozePendingIntent = PendingIntent.getBroadcast(
            this,
            alarmId.hashCode() + 4000,
            snoozeIntent,
            flags
        )

        val snoozeMinutes = AlarmStorage.getSnoozeMinutes(this)

        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle(title)
            .setContentText(message)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(false)
            .setOngoing(true)
            .setFullScreenIntent(fullScreenPendingIntent, true)
            .setContentIntent(fullScreenPendingIntent)
            .addAction(0, "Dismiss", dismissPendingIntent)
            .addAction(0, "Snooze ${snoozeMinutes}m", snoozePendingIntent)
            .build()
    }

    private fun startAlarmSoundAndVibration() {
        val savedSoundUri = AlarmStorage.getSoundUri(this)
        val gentleUri = Uri.parse("android.resource://" + packageName + "/" + R.raw.alarm_gentle)
        val candidateUris = buildList {
            if (savedSoundUri.isNotBlank()) {
                add(Uri.parse(savedSoundUri))
            }
            add(gentleUri)
            RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM)?.let { add(it) }
            RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION)?.let { add(it) }
        }

        val audioAttrs = AudioAttributes.Builder()
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setLegacyStreamType(AudioManager.STREAM_ALARM)
            .build()

        for (uri in candidateUris) {
            try {
                mediaPlayer = MediaPlayer().apply {
                    setDataSource(applicationContext, uri)
                    setAudioAttributes(audioAttrs)
                    isLooping = true
                    prepare()
                    start()
                }
                break
            } catch (e: Exception) {
                mediaPlayer?.release()
                mediaPlayer = null
            }
        }

        if (!AlarmStorage.isVibrateEnabled(this)) {
            return
        }

        try {
            vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                val vm = getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                vm?.defaultVibrator
            } else {
                @Suppress("DEPRECATION")
                getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
            }

            // Rhythmic heartbeat double-pulse: 0 delay, 120ms thud, 180ms rest, 220ms thud, 1500ms pause
            val timings = longArrayOf(0, 120, 180, 220, 1500)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                if (vibrator?.hasAmplitudeControl() == true) {
                    val amplitudes = intArrayOf(0, 130, 0, 240, 0)
                    vibrator?.vibrate(VibrationEffect.createWaveform(timings, amplitudes, 0))
                } else {
                    vibrator?.vibrate(VibrationEffect.createWaveform(timings, 0))
                }
            } else {
                @Suppress("DEPRECATION")
                vibrator?.vibrate(timings, 0)
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    private fun launchAlarmActivity(
        alarmId: String,
        title: String,
        message: String,
        stage: String,
        targetTime: String
    ) {
        val keyguardManager = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        val powerManager = getSystemService(Context.POWER_SERVICE) as? PowerManager

        val isScreenLocked = keyguardManager?.isKeyguardLocked == true
        val isScreenInteractive = powerManager?.isInteractive == true

        // If screen is off or locked, start AlarmActivity immediately
        val activityIntent = Intent(this, AlarmActivity::class.java).apply {
            putExtra(AlarmReceiver.EXTRA_ALARM_ID, alarmId)
            putExtra(AlarmReceiver.EXTRA_TITLE, title)
            putExtra(AlarmReceiver.EXTRA_MESSAGE, message)
            putExtra(AlarmReceiver.EXTRA_STAGE, stage)
            putExtra(AlarmReceiver.EXTRA_TARGET_TIME, targetTime)
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
            )
        }

        try {
            startActivity(activityIntent)
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        activeServiceInstance = null

        try {
            mediaPlayer?.stop()
            mediaPlayer?.release()
            mediaPlayer = null
        } catch (e: Exception) {
            e.printStackTrace()
        }

        try {
            vibrator?.cancel()
            vibrator = null
        } catch (e: Exception) {
            e.printStackTrace()
        }

        try {
            if (wakeLock?.isHeld == true) {
                wakeLock?.release()
            }
        } catch (e: Exception) {
            e.printStackTrace()
        }
    }
}

