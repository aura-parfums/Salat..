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
    private var prayerNameAr = "المغرب"
    private var time24h = ""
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
            refreshReminderQueueViews()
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
            refreshReminderQueueViews()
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
            val currentLocks = PrayerScheduler.getPendingLocks(this)
            val target = currentLocks.firstOrNull()
            if (target != null) {
                PrayerScheduler.markPrayerConfirmedNatively(this, target.dateKey, target.prayerId)
            } else {
                PrayerScheduler.markPrayerConfirmedNatively(this, dateKey, prayerId)
            }
            sendBroadcast(
                Intent(PrayerOverlayService.ACTION_PRAYER_CONFIRMED_LOCALLY).setPackage(packageName)
            )

            val remaining = PrayerScheduler.getPendingLocks(this)
            if (remaining.isNotEmpty()) {
                isConfirmed = false
                val next = remaining.first()
                prayerId = next.prayerId
                prayerNameAr = next.prayerNameAr
                time24h = next.time24h
                dateKey = next.dateKey
                findViewById<View>(R.id.adhanContainer)?.visibility = View.GONE
                findViewById<View>(R.id.reminderContainer)?.visibility = View.VISIBLE
                refreshReminderQueueViews()
                try {
                    ContextCompat.startForegroundService(
                        this,
                        Intent(this, PrayerOverlayService::class.java)
                            .setAction(PrayerOverlayService.ACTION_ENSURE_LOCK_ACTIVE)
                    )
                } catch (_: Exception) {
                }
            } else {
                isConfirmed = true
                stopLocalPlayer()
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
        }

        // Completely block system Back button while unconfirmed
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // Intentionally blocked until all pending prayers are confirmed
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

    override fun onResume() {
        super.onResume()
        hideSystemBars()
        if (PrayerScheduler.getSettings(this).reminderMode == "strict_lock") {
            val locks = PrayerScheduler.getPendingLocks(this)
            if (locks.isNotEmpty()) {
                refreshReminderQueueViews()
            } else if (isConfirmed) {
                finish()
            }
        }
    }

    private fun refreshReminderQueueViews() {
        val reminderPrayerName = findViewById<TextView>(R.id.reminderPrayerName) ?: return
        val reminderPrayerTime = findViewById<TextView>(R.id.reminderPrayerTime) ?: return
        val reminderMosqueImage = findViewById<ImageView>(R.id.reminderMosqueImage) ?: return
        val btnConfirmPrayer = findViewById<Button>(R.id.btnConfirmPrayer) ?: return

        val singleLockNoticeRow = findViewById<View>(R.id.singleLockNoticeRow)
        val overlapContainer = findViewById<View>(R.id.overlapContainer)
        val overlapCountBadge = findViewById<TextView>(R.id.overlapCountBadge)
        val missedPrayersText = findViewById<TextView>(R.id.missedPrayersText)
        val missedPrayerTimeText = findViewById<TextView>(R.id.missedPrayerTimeText)
        val currentPrayerText = findViewById<TextView>(R.id.currentPrayerText)
        val currentPrayerTimeText = findViewById<TextView>(R.id.currentPrayerTimeText)
        val overlapHintText = findViewById<TextView>(R.id.overlapHintText)

        val locks = PrayerScheduler.getPendingLocks(this)
        if (locks.size > 1) {
            val firstMissed = locks.first()
            val latestCurrent = locks.last()
            val missedItems = locks.dropLast(1)
            reminderPrayerName.text = "الصلاة الفائتة: صلاة ${firstMissed.prayerNameAr}"
            reminderPrayerTime.text = firstMissed.time24h
            reminderMosqueImage.setImageResource(getMosqueDrawableForPrayer(firstMissed.prayerId))

            singleLockNoticeRow?.visibility = View.GONE
            overlapContainer?.visibility = View.VISIBLE
            overlapHintText?.visibility = View.VISIBLE
            overlapCountBadge?.text = "1 من ${locks.size}"
            missedPrayersText?.text = missedItems.joinToString(" + ") { "صلاة ${it.prayerNameAr}" }
            missedPrayerTimeText?.text = firstMissed.time24h
            currentPrayerText?.text = "صلاة ${latestCurrent.prayerNameAr}"
            currentPrayerTimeText?.text = latestCurrent.time24h
            overlapHintText?.text =
                "أكّد الصلاة الفائتة (${firstMissed.prayerNameAr}) أولاً، وتبقى الشاشة لصلاة ${locks[1].prayerNameAr}"
            btnConfirmPrayer.text = "أقسم بالله أني صليت ${firstMissed.prayerNameAr}"
        } else {
            val active = locks.firstOrNull()
            val displayId = active?.prayerId ?: prayerId
            val displayName = active?.prayerNameAr ?: prayerNameAr
            val displayTime = active?.time24h ?: time24h
            reminderPrayerName.text = "صلاة $displayName"
            reminderPrayerTime.text = displayTime
            reminderMosqueImage.setImageResource(getMosqueDrawableForPrayer(displayId))

            singleLockNoticeRow?.visibility = View.VISIBLE
            overlapContainer?.visibility = View.GONE
            overlapHintText?.visibility = View.GONE
            btnConfirmPrayer.text = "أقسم بالله العلي العظيم أني صليت"
        }
    }

    private fun getMosqueDrawableForPrayer(id: String): Int {
        return when (id) {
            "fajr" -> R.drawable.mosque_fajr
            "dhuhr" -> R.drawable.mosque_dhuhr
            "asr" -> R.drawable.mosque_asr
            "maghrib" -> R.drawable.mosque_maghrib
            else -> R.drawable.mosque_isha
        }
    }

    private fun applyIntentExtras(srcIntent: Intent?) {
        val i = srcIntent ?: return
        isConfirmed = false
        prayerId = i.getStringExtra("prayerId") ?: "maghrib"
        prayerNameAr = i.getStringExtra("prayerNameAr") ?: "المغرب"
        val cityNameAr = i.getStringExtra("cityNameAr") ?: "الدار البيضاء"
        time24h = i.getStringExtra("time24h") ?: ""
        dateKey = i.getStringExtra("dateKey") ?: ""
        val reminderMode = i.getBooleanExtra("reminderMode", false)
        playsAudioLocally = i.getBooleanExtra("playAudioLocally", false)
        val voiceId = i.getStringExtra("voiceId") ?: "default"

        if (PrayerScheduler.getSettings(this).reminderMode == "strict_lock" && dateKey.isNotBlank()) {
            PrayerScheduler.enqueuePendingLock(this, dateKey, prayerId, prayerNameAr, time24h)
        }

        val adhanContainer = findViewById<View>(R.id.adhanContainer)
        val reminderContainer = findViewById<View>(R.id.reminderContainer)
        val adhanTitle = findViewById<TextView>(R.id.adhanPrayerTitle)
        val adhanCity = findViewById<TextView>(R.id.adhanCityText)

        adhanTitle.text = "صلاة $prayerNameAr"
        adhanCity.text = cityNameAr
        refreshReminderQueueViews()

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
                        refreshReminderQueueViews()
                    }
                }
            }
        }
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (!isConfirmed && !isFinishing && PrayerScheduler.getPendingLocks(this).isNotEmpty()) {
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
