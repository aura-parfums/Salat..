package com.salat.prayer

import android.app.KeyguardManager
import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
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

    companion object {
        @Volatile
        var isActivityVisible: Boolean = false
    }

    private var isConfirmed = false
    private var prayerId = "maghrib"
    private var prayerNameAr = "المغرب"
    private var time24h = ""
    private var dateKey = ""
    private var playsAudioLocally = false
    private var isAppBlockerMode = false
    private var blockedAppLabel = ""
    private var localPlayer: MediaPlayer? = null
    private var localWakeLock: PowerManager.WakeLock? = null
    private var audioManager: AudioManager? = null
    private var audioFocusRequest: AudioFocusRequest? = null
    private val mainHandler = Handler(Looper.getMainLooper())
    private var fadeRunnable: Runnable? = null

    private val dismissReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            isConfirmed = true
            stopLocalPlayer()
            updateKeepScreenOnFlag(false)
            finish()
        }
    }

    private val switchToReminderReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            showReminderUi()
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
        audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        WindowCompat.setDecorFitsSystemWindows(window, false)
        setContentView(R.layout.overlay_prayer_lock)
        hideSystemBars()

        applyIntentExtras(intent)

        val btnCloseAdhan = findViewById<Button>(R.id.btnCloseAdhan)
        val btnConfirmPrayer = findViewById<Button>(R.id.btnConfirmPrayer)
        val btnReturnHome = findViewById<Button>(R.id.btnReturnHome)

        btnReturnHome?.setOnClickListener {
            exitToHomeWithoutOpeningBlockedApp()
        }

        btnCloseAdhan.setOnClickListener {
            stopLocalPlayer()
            if (isAppBlockerMode) {
                isConfirmed = true
                updateKeepScreenOnFlag(false)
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
                finish()
                return@setOnClickListener
            }
            showReminderUi()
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
            val targetDateKey = target?.dateKey ?: dateKey
            val targetPrayerId = target?.prayerId ?: prayerId
            if (targetDateKey == "test-preview") {
                PrayerScheduler.removePendingLock(this, targetDateKey, targetPrayerId)
            } else {
                PrayerScheduler.markPrayerConfirmedNatively(this, targetDateKey, targetPrayerId)
                sendBroadcast(
                    Intent(PrayerOverlayService.ACTION_PRAYER_CONFIRMED_LOCALLY).setPackage(packageName)
                )
            }

            val remaining = PrayerScheduler.getPendingLocks(this)
            if (remaining.isNotEmpty()) {
                isConfirmed = false
                val next = remaining.first()
                prayerId = next.prayerId
                prayerNameAr = next.prayerNameAr
                time24h = next.time24h
                dateKey = next.dateKey
                showReminderUi()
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
                updateKeepScreenOnFlag(false)
                PrayerScheduler.cancelStrictLockWatchdog(this)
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

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (isAppBlockerMode) {
                    exitToHomeWithoutOpeningBlockedApp()
                }
                // In strict_lock mode, intentionally blocked until all pending prayers are confirmed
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
        isActivityVisible = true
        hideSystemBars()
        if (PrayerScheduler.getSettings(this).reminderMode == "strict_lock") {
            val locks = PrayerScheduler.getPendingLocks(this)
            if (locks.isNotEmpty()) {
                if (!playsAudioLocally &&
                    !PrayerOverlayService.isAdhanAudioPlaying &&
                    PrayerOverlayService.activeInReminderMode
                ) {
                    showReminderUi()
                } else {
                    refreshReminderQueueViews()
                }
            } else if (isConfirmed) {
                updateKeepScreenOnFlag(false)
                finish()
            }
        }
    }

    override fun onPause() {
        isActivityVisible = false
        super.onPause()
    }

    private fun updateKeepScreenOnFlag(keepOn: Boolean) {
        try {
            if (keepOn) {
                window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            } else {
                window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
            }
        } catch (_: Exception) {
        }
    }

    private fun showReminderUi() {
        updateKeepScreenOnFlag(false)
        findViewById<View>(R.id.adhanContainer)?.visibility = View.GONE
        findViewById<View>(R.id.reminderContainer)?.visibility = View.VISIBLE
        refreshReminderQueueViews()
    }

    private fun refreshReminderQueueViews() {
        val reminderPrayerName = findViewById<TextView>(R.id.reminderPrayerName) ?: return
        val reminderPrayerTime = findViewById<TextView>(R.id.reminderPrayerTime) ?: return
        val reminderMosqueImage = findViewById<ImageView>(R.id.reminderMosqueImage) ?: return
        val reminderLockNotice = findViewById<TextView>(R.id.reminderLockNotice)
        val btnConfirmPrayer = findViewById<Button>(R.id.btnConfirmPrayer) ?: return
        val btnReturnHome = findViewById<Button>(R.id.btnReturnHome)

        val singleLockNoticeRow = findViewById<View>(R.id.singleLockNoticeRow)
        val overlapContainer = findViewById<View>(R.id.overlapContainer)
        val overlapCountBadge = findViewById<TextView>(R.id.overlapCountBadge)
        val missedPrayersText = findViewById<TextView>(R.id.missedPrayersText)
        val missedPrayerTimeText = findViewById<TextView>(R.id.missedPrayerTimeText)
        val currentPrayerText = findViewById<TextView>(R.id.currentPrayerText)
        val currentPrayerTimeText = findViewById<TextView>(R.id.currentPrayerTimeText)
        val overlapHintText = findViewById<TextView>(R.id.overlapHintText)

        if (isAppBlockerMode) {
            reminderLockNotice?.text = if (blockedAppLabel.isNotBlank()) {
                "تم إغلاق «$blockedAppLabel» مؤقتاً — جميع التطبيقات محجوبة حتى تؤكد الصلاة"
            } else {
                "جميع التطبيقات محجوبة حتى تؤدي الصلاة وتؤكدها"
            }
            btnReturnHome?.visibility = View.VISIBLE
            (btnConfirmPrayer.layoutParams as? android.view.ViewGroup.MarginLayoutParams)?.let { lp ->
                lp.bottomMargin = (10 * resources.displayMetrics.density).toInt()
                btnConfirmPrayer.layoutParams = lp
            }
        } else {
            reminderLockNotice?.text = "الشاشة مقفلة حتى تؤكد أداء الصلاة"
            btnReturnHome?.visibility = View.GONE
            (btnConfirmPrayer.layoutParams as? android.view.ViewGroup.MarginLayoutParams)?.let { lp ->
                lp.bottomMargin = (44 * resources.displayMetrics.density).toInt()
                btnConfirmPrayer.layoutParams = lp
            }
        }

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

    private fun exitToHomeWithoutOpeningBlockedApp() {
        isConfirmed = true
        updateKeepScreenOnFlag(false)
        try {
            val homeIntent = Intent(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_HOME)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(homeIntent)
        } catch (_: Exception) {
        }
        finish()
    }

    private fun applyIntentExtras(srcIntent: Intent?) {
        val i = srcIntent ?: return
        isConfirmed = false
        prayerId = i.getStringExtra("prayerId") ?: "maghrib"
        prayerNameAr = i.getStringExtra("prayerNameAr") ?: "المغرب"
        val cityNameAr = i.getStringExtra("cityNameAr") ?: "الدار البيضاء"
        time24h = i.getStringExtra("time24h") ?: ""
        dateKey = i.getStringExtra("dateKey") ?: ""
        val reminderModeExtra = i.getBooleanExtra("reminderMode", false)
        playsAudioLocally = i.getBooleanExtra("playAudioLocally", false)
        isAppBlockerMode = i.getBooleanExtra("appBlockerMode", false) ||
            PrayerScheduler.getSettings(this).reminderMode == "app_blocker"
        blockedAppLabel = i.getStringExtra("blockedAppLabel") ?: ""
        val fadeIn = i.getBooleanExtra("fadeIn", false)
        val voiceId = i.getStringExtra("voiceId") ?: "default"

        val modeNow = PrayerScheduler.getSettings(this).reminderMode
        if ((modeNow == "strict_lock" || modeNow == "app_blocker") && dateKey.isNotBlank()) {
            PrayerScheduler.enqueuePendingLock(this, dateKey, prayerId, prayerNameAr, time24h)
        }

        val adhanContainer = findViewById<View>(R.id.adhanContainer)
        val reminderContainer = findViewById<View>(R.id.reminderContainer)
        val adhanTitle = findViewById<TextView>(R.id.adhanPrayerTitle)
        val adhanCity = findViewById<TextView>(R.id.adhanCityText)

        adhanTitle.text = "صلاة $prayerNameAr"
        adhanCity.text = cityNameAr

        val effectiveReminderMode = reminderModeExtra ||
            (!playsAudioLocally && !PrayerOverlayService.isAdhanAudioPlaying && PrayerOverlayService.activeInReminderMode)

        if (effectiveReminderMode) {
            showReminderUi()
        } else {
            updateKeepScreenOnFlag(true)
            adhanContainer.visibility = View.VISIBLE
            reminderContainer.visibility = View.GONE
            refreshReminderQueueViews()
            if (playsAudioLocally) {
                startLocalAudio(voiceId, fadeIn) {
                    runOnUiThread {
                        stopLocalPlayer()
                        if (isAppBlockerMode) {
                            isConfirmed = true
                            updateKeepScreenOnFlag(false)
                            finish()
                        } else {
                            showReminderUi()
                        }
                    }
                }
            }
        }
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        if (isAppBlockerMode) {
            if (!isConfirmed && !isFinishing) {
                isConfirmed = true
                updateKeepScreenOnFlag(false)
                finish()
            }
            return
        }
        if (!isConfirmed && !isFinishing &&
            PrayerScheduler.getSettings(this).reminderMode == "strict_lock" &&
            PrayerScheduler.getPendingLocks(this).isNotEmpty()
        ) {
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
            mainHandler.postDelayed({
                if (!isConfirmed && !isFinishing && !isActivityVisible &&
                    !PrayerOverlayService.hasActiveOverlay &&
                    PrayerScheduler.getPendingLocks(this).isNotEmpty()
                ) {
                    try {
                        ContextCompat.startForegroundService(
                            this,
                            Intent(this, PrayerOverlayService::class.java)
                                .setAction(PrayerOverlayService.ACTION_ENSURE_LOCK_ACTIVE)
                        )
                    } catch (_: Exception) {
                    }
                }
            }, 420L)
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

    private fun acquireLocalWakeLock() {
        try {
            if (localWakeLock?.isHeld == true) return
            val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
            localWakeLock = pm.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "SalatApp:LocalAdhanWakeLock"
            ).apply {
                setReferenceCounted(false)
                acquire(240_000L)
            }
        } catch (_: Exception) {
        }
    }

    private fun releaseLocalWakeLock() {
        try {
            if (localWakeLock?.isHeld == true) {
                localWakeLock?.release()
            }
        } catch (_: Exception) {
        } finally {
            localWakeLock = null
        }
    }

    private fun requestLocalAudioFocus(attrs: AudioAttributes) {
        val am = audioManager ?: return
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                    .setAudioAttributes(attrs)
                    .setWillPauseWhenDucked(false)
                    .build()
                audioFocusRequest = req
                am.requestAudioFocus(req)
            } else {
                @Suppress("DEPRECATION")
                am.requestAudioFocus(
                    null,
                    AudioManager.STREAM_ALARM,
                    AudioManager.AUDIOFOCUS_GAIN_TRANSIENT
                )
            }
        } catch (_: Exception) {
        }
    }

    private fun abandonLocalAudioFocus() {
        val am = audioManager ?: return
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                audioFocusRequest?.let { am.abandonAudioFocusRequest(it) }
                audioFocusRequest = null
            } else {
                @Suppress("DEPRECATION")
                am.abandonAudioFocus(null)
            }
        } catch (_: Exception) {
        }
    }

    private fun startLocalFadeIn(mp: MediaPlayer) {
        fadeRunnable?.let { mainHandler.removeCallbacks(it) }
        val startMs = System.currentTimeMillis()
        val durationMs = 10_000f
        val runnable = object : Runnable {
            override fun run() {
                if (localPlayer !== mp) return
                val elapsed = (System.currentTimeMillis() - startMs).toFloat()
                val progress = (elapsed / durationMs).coerceIn(0f, 1f)
                val eased = if (progress < 0.5f) {
                    2f * progress * progress
                } else {
                    1f - ((-2f * progress + 2f) * (-2f * progress + 2f)) / 2f
                }
                val vol = (0.10f + 0.90f * eased).coerceIn(0.10f, 1.0f)
                try {
                    mp.setVolume(vol, vol)
                } catch (_: Exception) {
                    return
                }
                if (progress < 1f) {
                    mainHandler.postDelayed(this, 150L)
                }
            }
        }
        fadeRunnable = runnable
        mainHandler.postDelayed(runnable, 150L)
    }

    private fun startLocalAudio(voiceId: String, fadeIn: Boolean, onFinished: () -> Unit) {
        stopLocalPlayer()
        acquireLocalWakeLock()
        val attrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build()
        requestLocalAudioFocus(attrs)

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
        val active = mp ?: run {
            abandonLocalAudioFocus()
            releaseLocalWakeLock()
            onFinished()
            return
        }
        try {
            if (fadeIn) {
                active.setVolume(0.10f, 0.10f)
            } else {
                active.setVolume(1.0f, 1.0f)
            }
            active.setOnCompletionListener { onFinished() }
            active.setOnErrorListener { _, _, _ ->
                onFinished()
                true
            }
            active.start()
            localPlayer = active
            if (fadeIn) {
                startLocalFadeIn(active)
            }
        } catch (_: Exception) {
            try {
                active.release()
            } catch (_: Exception) {
            }
            abandonLocalAudioFocus()
            releaseLocalWakeLock()
            onFinished()
        }
    }

    private fun stopLocalPlayer() {
        fadeRunnable?.let { mainHandler.removeCallbacks(it) }
        fadeRunnable = null
        try {
            localPlayer?.let {
                if (it.isPlaying) it.stop()
                it.release()
            }
        } catch (_: Exception) {
        } finally {
            localPlayer = null
        }
        abandonLocalAudioFocus()
        releaseLocalWakeLock()
    }

    override fun onDestroy() {
        isActivityVisible = false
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
