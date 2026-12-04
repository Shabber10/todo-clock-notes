package com.consistrack.app

import android.app.KeyguardManager
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import android.view.animation.AlphaAnimation
import android.view.animation.Animation
import android.view.animation.AnimationSet
import android.view.animation.ScaleAnimation
import android.widget.Button
import android.widget.ImageView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

class AlarmActivity : AppCompatActivity() {

    private lateinit var tvClockTime: TextView
    private lateinit var tvClockAmPm: TextView
    private lateinit var tvDate: TextView
    private lateinit var tvStage: TextView
    private lateinit var tvTaskTitle: TextView
    private lateinit var tvTaskMessage: TextView
    private lateinit var btnDismiss: Button
    private lateinit var btnSnooze: Button
    private lateinit var ivAlarmIcon: ImageView
    private lateinit var vAlarmHaloOuter: View
    private lateinit var vAlarmHaloInner: View

    private var alarmId: String = ""
    private var taskTitle: String = ""
    private var stage: String = ""

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Wake screen and show over keyguard (like native clock alarm)
        setupLockScreenFlags()

        setContentView(R.layout.activity_alarm)

        tvClockTime = findViewById(R.id.tvAlarmClockTime)
        tvClockAmPm = findViewById(R.id.tvAlarmClockAmPm)
        tvDate = findViewById(R.id.tvAlarmDate)
        tvStage = findViewById(R.id.tvAlarmStage)
        tvTaskTitle = findViewById(R.id.tvAlarmTaskTitle)
        tvTaskMessage = findViewById(R.id.tvAlarmTaskMessage)
        btnDismiss = findViewById(R.id.btnAlarmDismiss)
        btnSnooze = findViewById(R.id.btnAlarmSnooze)
        ivAlarmIcon = findViewById(R.id.ivAlarmIcon)
        vAlarmHaloOuter = findViewById(R.id.vAlarmHaloOuter)
        vAlarmHaloInner = findViewById(R.id.vAlarmHaloInner)

        // Read intent extras
        alarmId = intent.getStringExtra(AlarmReceiver.EXTRA_ALARM_ID) ?: "alarm"
        taskTitle = intent.getStringExtra(AlarmReceiver.EXTRA_TITLE) ?: "Task Reminder"
        val message = intent.getStringExtra(AlarmReceiver.EXTRA_MESSAGE) ?: "Time for your scheduled task."
        stage = intent.getStringExtra(AlarmReceiver.EXTRA_STAGE) ?: "start"

        tvTaskTitle.text = taskTitle
        tvTaskMessage.text = message

        // Format current digital time (e.g. 07:52) and separate AM/PM pill
        val now = Date()
        val timeFormat = SimpleDateFormat("hh:mm", Locale.getDefault())
        val amPmFormat = SimpleDateFormat("a", Locale.getDefault())
        val dateFormat = SimpleDateFormat("EEEE, MMMM d", Locale.getDefault())

        tvClockTime.text = timeFormat.format(now)
        tvClockAmPm.text = amPmFormat.format(now).uppercase(Locale.getDefault())
        tvDate.text = dateFormat.format(now)

        // Set stage display with clear human-readable status
        tvStage.text = when (stage) {
            "pre_start" -> "STARTS IN 5 MINUTES"
            "pre_end" -> "5 MINUTES REMAINING"
            else -> "TASK BEGINS NOW"
        }

        val snoozeMinutes = AlarmStorage.getSnoozeMinutes(this)
        btnSnooze.text = if (snoozeMinutes == 1) "Snooze (1 Minute)" else "Snooze ($snoozeMinutes Minutes)"

        // Start premium concentric pulsing halo animations
        startHaloAnimations()

        // Button Listeners
        btnDismiss.setOnClickListener {
            dismissAlarmAndOpenApp()
        }

        btnSnooze.setOnClickListener {
            snoozeAlarm()
        }
    }

    private fun setupLockScreenFlags() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
            val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
            km?.requestDismissKeyguard(this, null)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD or
                WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            )
        }
    }

    private fun startHaloAnimations() {
        // Outer halo breathing animation
        val outerScale = ScaleAnimation(
            0.85f, 1.35f,
            0.85f, 1.35f,
            Animation.RELATIVE_TO_SELF, 0.5f,
            Animation.RELATIVE_TO_SELF, 0.5f
        ).apply {
            duration = 1800
            repeatMode = Animation.REVERSE
            repeatCount = Animation.INFINITE
        }
        val outerAlpha = AlphaAnimation(0.25f, 0.75f).apply {
            duration = 1800
            repeatMode = Animation.REVERSE
            repeatCount = Animation.INFINITE
        }
        val outerSet = AnimationSet(true).apply {
            addAnimation(outerScale)
            addAnimation(outerAlpha)
        }
        vAlarmHaloOuter.startAnimation(outerSet)

        // Inner halo breathing animation (phase-shifted)
        val innerScale = ScaleAnimation(
            0.92f, 1.18f,
            0.92f, 1.18f,
            Animation.RELATIVE_TO_SELF, 0.5f,
            Animation.RELATIVE_TO_SELF, 0.5f
        ).apply {
            duration = 1400
            repeatMode = Animation.REVERSE
            repeatCount = Animation.INFINITE
        }
        val innerAlpha = AlphaAnimation(0.4f, 0.9f).apply {
            duration = 1400
            repeatMode = Animation.REVERSE
            repeatCount = Animation.INFINITE
        }
        val innerSet = AnimationSet(true).apply {
            addAnimation(innerScale)
            addAnimation(innerAlpha)
        }
        vAlarmHaloInner.startAnimation(innerSet)

        // Bell icon gentle rhythmic pulse
        val bellAnim = ScaleAnimation(
            1.0f, 1.12f,
            1.0f, 1.12f,
            Animation.RELATIVE_TO_SELF, 0.5f,
            Animation.RELATIVE_TO_SELF, 0.5f
        ).apply {
            duration = 900
            repeatMode = Animation.REVERSE
            repeatCount = Animation.INFINITE
        }
        ivAlarmIcon.startAnimation(bellAnim)
    }

    private fun dismissAlarmAndOpenApp() {
        // Stop the alarm audio and notification service
        AlarmService.stopAlarmService(this)

        // Open MainActivity
        val mainIntent = Intent(this, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            putExtra("ALARM_DISMISSED_ID", alarmId)
        }
        startActivity(mainIntent)
        finish()
    }

    private fun snoozeAlarm() {
        val snoozeMinutes = AlarmStorage.getSnoozeMinutes(this)
        AlarmScheduler.snoozeAlarm(this, alarmId, snoozeMinutes, taskTitle, stage)
        AlarmService.stopAlarmService(this)
        finish()
    }

    override fun onDestroy() {
        super.onDestroy()
        vAlarmHaloOuter.clearAnimation()
        vAlarmHaloInner.clearAnimation()
        ivAlarmIcon.clearAnimation()
    }
}
