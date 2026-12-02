package com.consistrack.app

import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.widget.Button
import android.widget.TextView
import android.widget.Toast
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import java.util.Locale

/**
 * Full-screen restriction overlay shown when the user tries to open an app
 * restricted by an active ConsisTrack task.
 */
class AppLockActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_BLOCKED_PACKAGE = "blocked_package"
        const val EXTRA_BLOCKED_APP_NAME = "blocked_app_name"
        const val EXTRA_TASK_ID = "task_id"
        const val EXTRA_TASK_TITLE = "task_title"
        const val EXTRA_END_TIME_MILLIS = "end_time_millis"
        const val EXTRA_MANUAL_FOCUS = "manual_focus"
    }

    private lateinit var tvTaskTitle: TextView
    private lateinit var tvRemainingTime: TextView
    private lateinit var tvBlockedMessage: TextView
    private lateinit var btnReturnToTask: Button
    private lateinit var btnQuickUnlock: Button

    private var blockedPackage: String = ""
    private var blockedAppName: String = "This app"
    private var taskId: String = ""
    private var taskTitle: String = "Scheduled Task"
    private var endTimeMillis: Long = 0L
    private var manualFocusActive: Boolean = false

    private val timerHandler = Handler(Looper.getMainLooper())
    private val countdownRunnable = object : Runnable {
        override fun run() {
            updateCountdownUI()
            timerHandler.postDelayed(this, 1000L)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_app_lock)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(false)
        }

        tvTaskTitle = findViewById(R.id.tvLockTaskTitle)
        tvRemainingTime = findViewById(R.id.tvLockRemainingTime)
        tvBlockedMessage = findViewById(R.id.tvLockBlockedMessage)
        btnReturnToTask = findViewById(R.id.btnLockReturnToTask)
        btnQuickUnlock = findViewById(R.id.btnLockQuickUnlock)

        applyIntentExtras(intent)

        btnReturnToTask.setOnClickListener {
            val returnIntent = Intent(this, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_REORDER_TO_FRONT or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            startActivity(returnIntent)
            finish()
        }

        btnQuickUnlock.setOnClickListener {
            AppLockStorage.grantQuickUnlock(this, taskId, endTimeMillis)
            Toast.makeText(
                this,
                "$blockedAppName unlocked for this task.",
                Toast.LENGTH_SHORT
            ).show()
            finish()
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                navigateHome()
            }
        })
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        applyIntentExtras(intent)
    }

    override fun onResume() {
        super.onResume()
        timerHandler.removeCallbacks(countdownRunnable)
        timerHandler.post(countdownRunnable)
    }

    override fun onPause() {
        super.onPause()
        timerHandler.removeCallbacks(countdownRunnable)
    }

    private fun applyIntentExtras(incoming: Intent?) {
        blockedPackage = incoming?.getStringExtra(EXTRA_BLOCKED_PACKAGE) ?: ""
        blockedAppName = incoming?.getStringExtra(EXTRA_BLOCKED_APP_NAME)?.takeIf { it.isNotBlank() }
            ?: "This app"
        taskId = incoming?.getStringExtra(EXTRA_TASK_ID) ?: ""
        taskTitle = incoming?.getStringExtra(EXTRA_TASK_TITLE)?.takeIf { it.isNotBlank() }
            ?: "Scheduled Task"
        endTimeMillis = incoming?.getLongExtra(EXTRA_END_TIME_MILLIS, 0L) ?: 0L
        manualFocusActive = incoming?.getBooleanExtra(EXTRA_MANUAL_FOCUS, false) ?: false

        tvTaskTitle.text = taskTitle
        tvBlockedMessage.text = "$blockedAppName is restricted until your task is completed."
        updateCountdownUI()
    }

    private fun updateCountdownUI() {
        val now = System.currentTimeMillis()
        if (endTimeMillis > 0L) {
            val remainingMs = endTimeMillis - now
            if (remainingMs <= 0L && !manualFocusActive) {
                finish()
                return
            }
            val safeRemainingSec = (remainingMs.coerceAtLeast(0L)) / 1000L
            val hours = safeRemainingSec / 3600L
            val mins = (safeRemainingSec % 3600L) / 60L
            val secs = safeRemainingSec % 60L
            tvRemainingTime.text = String.format(
                Locale.getDefault(),
                "Time remaining: %02d:%02d:%02d",
                hours,
                mins,
                secs
            )
        } else {
            tvRemainingTime.text = "Focus Session Active"
        }
    }

    private fun navigateHome() {
        val homeIntent = Intent(Intent.ACTION_MAIN).apply {
            addCategory(Intent.CATEGORY_HOME)
            flags = Intent.FLAG_ACTIVITY_NEW_TASK
        }
        startActivity(homeIntent)
        finish()
    }
}

