package com.salat.prayer

import android.app.KeyguardManager
import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.ImageView
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import java.io.File

class PrayerLockActivity : AppCompatActivity() {

    private var isConfirmed = false
    private var prayerId = "maghrib"
    private var dateKey = ""
    private var playsAudioLocally = false
    private var localPlayer: MediaPlayer? = null

    private val dismissReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            isConfirmed = true
            stopLocalPlayer()
            finish()
        }
    }

    private val switchToReminderReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            findViewById<View>(R.id.adhanContainer)?.visibility = View.GONE
            findViewById<View>(R.id.reminderContainer)?.visibility = View.VISIBLE
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        // Show cleanly above lock screen and turn screen on WITHOUT forcing PIN/fingerprint prompt on top
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON
            )
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        setContentView(R.layout.overlay_prayer_lock)
        hideSystemBars()

        applyIntentExtras(intent)

        val btnCloseAdhan = findViewById<Button>(R.id.btnCloseAdhan)
        val btnConfirmPrayer = findViewById<Button>(R.id.btnConfirmPrayer)

        btnCloseAdhan.setOnClickListener {
            stopLocalPlayer()
            findViewById<View>(R.id.adhanContainer)?.visibility = View.GONE
            findViewById<View>(R.id.reminderContainer)?.visibility = View.VISIBLE
            if (!playsAudioLocally) {
                try {
                    ContextCompat.startForegroundService(
                        this,
                        Intent(this, PrayerOverlayService::class.java)
                            .setAction(PrayerOverlayService.ACTION_STOP_AUDIO_ONLY)
                    )
                } catch (_: Exception) {
                }
            }
        }

        btnConfirmPrayer.setOnClickListener {
            isConfirmed = true
            stopLocalPlayer()
            PrayerScheduler.markPrayerConfirmedNatively(this, dateKey, prayerId)
            sendBroadcast(
                Intent(PrayerOverlayService.ACTION_PRAYER_CONFIRMED_LOCALLY).setPackage(packageName)
            )
            try {
                stopService(Intent(this, PrayerOverlayService::class.java))
            } catch (_: Exception) {
            }
            try {
                val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                nm?.cancel(PrayerOverlayService.NOTIFICATION_ID)
            } catch (_: Exception) {
            }
            finish()
        }

        // Completely block system Back button while unconfirmed
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // Intentionally blocked until prayer is confirmed
            }
        })

        ContextCompat.registerReceiver(
            this,
            dismissReceiver,
            IntentFilter(PrayerOverlayService.ACTION_DISMISS_LOCK_ACTIVITY),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
        ContextCompat.registerReceiver(
            this,
            switchToReminderReceiver,
            IntentFilter(PrayerOverlayService.ACTION_SWITCH_TO_REMINDER),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        applyIntentExtras(intent)
        hideSystemBars()
    }

    private fun applyIntentExtras(srcIntent: Intent?) {
        val i = srcIntent ?: return
        isConfirmed = false
        prayerId = i.getStringExtra("prayerId") ?: "maghrib"
        val prayerNameAr = i.getStringExtra("prayerNameAr") ?: "المغرب"
        val cityNameAr = i.getStringExtra("cityNameAr") ?: "الدار البيضاء"
        val time24h = i.getStringExtra("time24h") ?: ""
        dateKey = i.getStringExtra("dateKey") ?: ""
        val reminderMode = i.getBooleanExtra("reminderMode", false)
        playsAudioLocally = i.getBooleanExtra("playAudioLocally", false)
        val voiceId = i.getStringExtra("voiceId") ?: "default"

        val adhanContainer = findViewById<View>(R.id.adhanContainer)
        val reminderContainer = findViewById<View>(R.id.reminderContainer)
        val adhanTitle = findViewById<TextView>(R.id.adhanPrayerTitle)
        val adhanCity = findViewById<TextView>(R.id.adhanCityText)
        val reminderPrayerName = findViewById<TextView>(R.id.reminderPrayerName)
        val reminderPrayerTime = findViewById<TextView>(R.id.reminderPrayerTime)
        val reminderMosqueImage = findViewById<ImageView>(R.id.reminderMosqueImage)

        adhanTitle.text = "صلاة $prayerNameAr"
        adhanCity.text = cityNameAr
        reminderPrayerName.text = "صلاة $prayerNameAr"
        reminderPrayerTime.text = time24h
        reminderMosqueImage.setImageResource(
            when (prayerId) {
                "fajr" -> R.drawable.mosque_fajr
                "dhuhr" -> R.drawable.mosque_dhuhr
                "asr" -> R.drawable.mosque_asr
                "maghrib" -> R.drawable.mosque_maghrib
                else -> R.drawable.mosque_isha
            }
        )

        if (reminderMode) {
            adhanContainer.visibility = View.GONE
            reminderContainer.visibility = View.VISIBLE
        } else {
            adhanContainer.visibility = View.VISIBLE
            reminderContainer.visibility = View.GONE
            if (playsAudioLocally) {
                startLocalAudio(voiceId) {
                    runOnUiThread {
                        adhanContainer.visibility = View.GONE
                        reminderContainer.visibility = View.VISIBLE
                    }
                }
            }
        }
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (!isConfirmed && !isFinishing && !playsAudioLocally) {
            val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
            val canOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this)
            if (km?.isKeyguardLocked != true && canOverlay) {
                try {
                    ContextCompat.startForegroundService(
                        this,
                        Intent(this, PrayerOverlayService::class.java)
                            .setAction(PrayerOverlayService.ACTION_SHOW_OVERLAY_IF_UNLOCKED)
                    )
                } catch (_: Exception) {
                }
            }
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) {
            hideSystemBars()
        }
    }

    private fun hideSystemBars() {
        try {
            val controller = WindowCompat.getInsetsController(window, window.decorView)
            controller.systemBarsBehavior =
                WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            controller.hide(WindowInsetsCompat.Type.systemBars())
        } catch (_: Exception) {
        }
    }

    private fun startLocalAudio(voiceId: String, onFinished: () -> Unit) {
        stopLocalPlayer()
        val attrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build()
        var mp: MediaPlayer? = null
        if (voiceId == "custom") {
            val f = File(filesDir, "adhan_voices/custom.audio")
            if (f.exists() && f.length() > 1024L) {
                try {
                    mp = MediaPlayer().apply {
                        setAudioAttributes(attrs)
                        setWakeMode(applicationContext, PowerManager.PARTIAL_WAKE_LOCK)
                        setDataSource(f.absolutePath)
                        prepare()
                    }
                } catch (_: Exception) {
                    mp?.release()
                    mp = null
                }
            }
        } else if (voiceId != "default") {
            val f = File(cacheDir, "adhan_voices/$voiceId.mp3")
            if (f.exists() && f.length() > 1024L) {
                try {
                    mp = MediaPlayer().apply {
                        setAudioAttributes(attrs)
                        setWakeMode(applicationContext, PowerManager.PARTIAL_WAKE_LOCK)
                        setDataSource(f.absolutePath)
                        prepare()
                    }
                } catch (_: Exception) {
                    mp?.release()
                    mp = null
                }
            }
        }
        if (mp == null) {
            mp = try {
                resources.openRawResourceFd(R.raw.azan).use { afd ->
                    MediaPlayer().apply {
                        setAudioAttributes(attrs)
                        setWakeMode(applicationContext, PowerManager.PARTIAL_WAKE_LOCK)
                        setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
                        prepare()
                    }
                }
            } catch (_: Exception) {
                null
            }
        }
        val active = mp ?: return
        try {
            active.setOnCompletionListener { onFinished() }
            active.start()
            localPlayer = active
        } catch (_: Exception) {
            try {
                active.release()
            } catch (_: Exception) {
            }
        }
    }

    private fun stopLocalPlayer() {
        try {
            localPlayer?.let {
                if (it.isPlaying) it.stop()
                it.release()
            }
        } catch (_: Exception) {
        } finally {
            localPlayer = null
        }
    }

    override fun onDestroy() {
        stopLocalPlayer()
        try {
            unregisterReceiver(dismissReceiver)
        } catch (_: Exception) {
        }
        try {
            unregisterReceiver(switchToReminderReceiver)
        } catch (_: Exception) {
        }
        super.onDestroy()
    }
}
