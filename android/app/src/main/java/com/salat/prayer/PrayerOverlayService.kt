package com.salat.prayer

import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.BitmapFactory
import android.graphics.PixelFormat
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import android.view.ContextThemeWrapper
import android.view.Gravity
import android.view.KeyEvent
import android.view.LayoutInflater
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.widget.Button
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.TextView
import androidx.core.app.NotificationCompat
import java.io.File

class PrayerOverlayService : Service() {

    companion object {
        const val NOTIFICATION_ID = 7001
        const val ACTION_DISMISS_LOCK_ACTIVITY = "com.salat.prayer.ACTION_DISMISS_LOCK_ACTIVITY"
        const val ACTION_SWITCH_TO_REMINDER = "com.salat.prayer.ACTION_SWITCH_TO_REMINDER"
        const val ACTION_SHOW_OVERLAY_IF_UNLOCKED = "com.salat.prayer.ACTION_SHOW_OVERLAY_IF_UNLOCKED"
        const val ACTION_STOP_AUDIO_ONLY = "com.salat.prayer.ACTION_STOP_AUDIO_ONLY"
        const val ACTION_PRAYER_CONFIRMED_LOCALLY = "com.salat.prayer.ACTION_PRAYER_CONFIRMED_LOCALLY"
    }

    private var windowManager: WindowManager? = null
    private var overlayWrapper: FrameLayout? = null
    private var mediaPlayer: MediaPlayer? = null
    private var isInReminderMode = false

    private val mainHandler = Handler(Looper.getMainLooper())
    private var fadeRunnable: Runnable? = null

    private var currentPrayerId = "maghrib"
    private var currentPrayerNameAr = "المغرب"
    private var currentCityNameAr = "الدار البيضاء"
    private var currentTime24h = ""
    private var currentDateKey = ""
    private var currentVoiceId = "default"
    private var currentFadeIn = false

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP_AUDIO_ONLY) {
            if (!startForegroundNotificationSafe()) {
                return START_NOT_STICKY
            }
            stopAudioOnly()
            switchToReminderMode()
            return START_NOT_STICKY
        }

        if (intent?.action == ACTION_SHOW_OVERLAY_IF_UNLOCKED) {
            if (!startForegroundNotificationSafe()) {
                return START_NOT_STICKY
            }
            val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
            val canOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this)
            if (km?.isKeyguardLocked != true && canOverlay && overlayWrapper == null) {
                mainHandler.post { showSystemOverlay() }
            }
            return START_NOT_STICKY
        }

        isInReminderMode = false
        currentPrayerId = intent?.getStringExtra("prayerId") ?: currentPrayerId
        currentPrayerNameAr = intent?.getStringExtra("prayerNameAr") ?: currentPrayerNameAr
        currentCityNameAr = intent?.getStringExtra("cityNameAr") ?: currentCityNameAr
        currentTime24h = intent?.getStringExtra("time24h") ?: currentTime24h
        currentDateKey = intent?.getStringExtra("dateKey") ?: currentDateKey
        currentVoiceId = intent?.getStringExtra("voiceId") ?: currentVoiceId
        currentFadeIn = intent?.getBooleanExtra("fadeIn", false) ?: currentFadeIn

        if (!startForegroundNotificationSafe()) {
            // If OS denied foreground start in background, launch LockActivity directly with local audio + FSI notification
            launchLockActivity(playAudioLocally = true)
            stopSelf()
            return START_NOT_STICKY
        }

        startAzanAudio()

        mainHandler.post {
            displayOverAppsAndLockScreen()
        }

        return START_NOT_STICKY
    }

    private fun displayOverAppsAndLockScreen() {
        val canOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this)
        val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
        val isLocked = km?.isKeyguardLocked == true
        val isScreenOff = pm?.isInteractive == false

        // When locked or screen off, TYPE_APPLICATION_OVERLAY cannot reliably wake the screen or sit above Keyguard.
        // Rely on PrayerLockActivity (launched via FullScreenIntent + direct startActivity) to wake & show over Keyguard.
        if (isLocked || isScreenOff) {
            removeOverlayOnly()
            launchLockActivity(playAudioLocally = false)
            mainHandler.postDelayed({
                try {
                    if (pm?.isInteractive == false) {
                        @Suppress("DEPRECATION")
                        val screenWl = pm.newWakeLock(
                            PowerManager.SCREEN_BRIGHT_WAKE_LOCK or
                                PowerManager.ACQUIRE_CAUSES_WAKEUP or
                                PowerManager.ON_AFTER_RELEASE,
                            "SalatApp:FallbackScreenWake"
                        )
                        screenWl.acquire(6_000L)
                    }
                } catch (_: Exception) {
                }
            }, 260L)
            return
        }

        if (canOverlay) {
            val shown = showSystemOverlay()
            if (!shown) {
                launchLockActivity(playAudioLocally = false)
            }
        } else {
            launchLockActivity(playAudioLocally = false)
        }
    }

    private fun buildAlarmNotification(playAudioLocallyOnTap: Boolean = false): Notification {
        val lockIntent = Intent(this, PrayerLockActivity::class.java).apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP
            )
            putExtra("prayerId", currentPrayerId)
            putExtra("prayerNameAr", currentPrayerNameAr)
            putExtra("cityNameAr", currentCityNameAr)
            putExtra("time24h", currentTime24h)
            putExtra("dateKey", currentDateKey)
            putExtra("voiceId", currentVoiceId)
            putExtra("fadeIn", currentFadeIn)
            putExtra("playAudioLocally", playAudioLocallyOnTap)
            putExtra("reminderMode", isInReminderMode)
        }
        val fullScreenPendingIntent = PendingIntent.getActivity(
            this,
            3001,
            lockIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val largeIcon = SalatApplication.decodeRoundedLargeIcon(this)
        val titleText = if (isInReminderMode) {
            "تذكير: صلاة $currentPrayerNameAr"
        } else {
            "حان الآن موعد صلاة $currentPrayerNameAr"
        }
        val bodyText = if (isInReminderMode) {
            "تذكير بأداء صلاة $currentPrayerNameAr في وقتها ($currentCityNameAr · $currentTime24h)\nاضغط لتأكيد إتمام الصلاة."
        } else {
            "حيّ على الصلاة، حيّ على الفلاح · $currentCityNameAr ($currentTime24h)\nاضغط لفتح شاشة الأذان والتأكيد."
        }

        return NotificationCompat.Builder(this, SalatApplication.CHANNEL_ADHAN)
            .setSmallIcon(R.drawable.ic_stat_salat)
            .setLargeIcon(largeIcon)
            .setColor(SalatApplication.NOTIFICATION_GOLD_COLOR)
            .setSubText("مواقيت الصلاة · $currentCityNameAr")
            .setContentTitle(titleText)
            .setContentText(bodyText)
            .setStyle(
                NotificationCompat.BigTextStyle()
                    .setBigContentTitle(titleText)
                    .setSummaryText(if (isInReminderMode) "صلاتك · تذكير الصلاة" else "صلاتك · الأذان الفوري")
                    .bigText(bodyText)
            )
            .setWhen(System.currentTimeMillis())
            .setShowWhen(true)
            .setOnlyAlertOnce(true)
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setFullScreenIntent(fullScreenPendingIntent, true)
            .setContentIntent(fullScreenPendingIntent)
            .build()
    }

    private fun startForegroundNotificationSafe(): Boolean {
        val notification = buildAlarmNotification(playAudioLocallyOnTap = false)
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                startForeground(
                    NOTIFICATION_ID,
                    notification,
                    ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK
                )
            } else {
                startForeground(NOTIFICATION_ID, notification)
            }
            true
        } catch (_: Exception) {
            try {
                val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                nm?.notify(NOTIFICATION_ID, buildAlarmNotification(playAudioLocallyOnTap = true))
            } catch (_: Exception) {
            }
            false
        }
    }

    private fun startAzanAudio() {
        stopAudioOnly()
        try {
            sendBroadcast(
                Intent(QuranPlaybackService.ACTION_PAUSE_FOR_ADHAN)
                    .setPackage(packageName)
            )
        } catch (_: Exception) {
        }
        val alarmAttrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_MUSIC)
            .build()

        var mp: MediaPlayer? = null

        if (currentVoiceId == "custom") {
            val customVoice = File(filesDir, "adhan_voices/custom.audio")
            if (customVoice.exists() && customVoice.length() > 1024L) {
                try {
                    mp = MediaPlayer().apply {
                        setAudioAttributes(alarmAttrs)
                        setWakeMode(applicationContext, PowerManager.PARTIAL_WAKE_LOCK)
                        setDataSource(customVoice.absolutePath)
                        prepare()
                    }
                } catch (_: Exception) {
                    mp?.release()
                    mp = null
                }
            }
        } else if (currentVoiceId != "default") {
            val cachedVoice = File(cacheDir, "adhan_voices/$currentVoiceId.mp3")
            if (cachedVoice.exists() && cachedVoice.length() > 1024L) {
                try {
                    mp = MediaPlayer().apply {
                        setAudioAttributes(alarmAttrs)
                        setWakeMode(applicationContext, PowerManager.PARTIAL_WAKE_LOCK)
                        setDataSource(cachedVoice.absolutePath)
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
                        setAudioAttributes(alarmAttrs)
                        setWakeMode(applicationContext, PowerManager.PARTIAL_WAKE_LOCK)
                        setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
                        prepare()
                    }
                }
            } catch (_: Exception) {
                null
            }
        }

        val activeMp = mp ?: return
        try {
            if (currentFadeIn) {
                activeMp.setVolume(0.10f, 0.10f)
            } else {
                activeMp.setVolume(1.0f, 1.0f)
            }

            activeMp.setOnCompletionListener {
                cancelFadeTimer()
                switchToReminderMode()
            }
            activeMp.start()
            mediaPlayer = activeMp

            if (currentFadeIn) {
                startFadeInRamp(activeMp)
            }
        } catch (_: Exception) {
            try {
                activeMp.release()
            } catch (_: Exception) {
            }
            mediaPlayer = null
        }
    }

    private fun startFadeInRamp(mp: MediaPlayer) {
        cancelFadeTimer()
        val startMs = System.currentTimeMillis()
        val durationMs = 10_000f

        val runnable = object : Runnable {
            override fun run() {
                if (mediaPlayer !== mp) return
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

    private fun cancelFadeTimer() {
        fadeRunnable?.let { mainHandler.removeCallbacks(it) }
        fadeRunnable = null
    }

    private fun stopAudioOnly() {
        cancelFadeTimer()
        try {
            mediaPlayer?.let {
                if (it.isPlaying) it.stop()
                it.release()
            }
        } catch (_: Exception) {
        } finally {
            mediaPlayer = null
        }
    }

    private fun showSystemOverlay(): Boolean {
        removeOverlayOnly()
        val wm = getSystemService(Context.WINDOW_SERVICE) as? WindowManager ?: return false
        windowManager = wm

        return try {
            val themedContext = ContextThemeWrapper(this, R.style.Theme_Salat_LockScreen)
            val wrapper = object : FrameLayout(themedContext) {
                override fun dispatchKeyEvent(event: KeyEvent): Boolean {
                    // Block Back key completely so user cannot exit until confirming prayer
                    if (event.keyCode == KeyEvent.KEYCODE_BACK) {
                        return true
                    }
                    return super.dispatchKeyEvent(event)
                }
            }.apply {
                isFocusable = true
                isFocusableInTouchMode = true
                requestFocus()
            }

            val content = LayoutInflater.from(themedContext)
                .inflate(R.layout.overlay_prayer_lock, wrapper, false)
            wrapper.addView(content)
            bindLockViews(content)

            val overlayType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
            } else {
                @Suppress("DEPRECATION")
                WindowManager.LayoutParams.TYPE_SYSTEM_ERROR
            }

            @Suppress("DEPRECATION")
            val flags = WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
                WindowManager.LayoutParams.FLAG_FULLSCREEN or
                WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON or
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD

            val params = WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                overlayType,
                flags,
                PixelFormat.OPAQUE
            ).apply {
                gravity = Gravity.CENTER
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    layoutInDisplayCutoutMode =
                        WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
                }
            }

            wm.addView(wrapper, params)
            overlayWrapper = wrapper
            applyImmersiveToOverlay(wrapper)
            true
        } catch (_: Exception) {
            false
        }
    }

    private fun bindLockViews(root: View) {
        val adhanContainer = root.findViewById<View>(R.id.adhanContainer)
        val reminderContainer = root.findViewById<View>(R.id.reminderContainer)
        val adhanTitle = root.findViewById<TextView>(R.id.adhanPrayerTitle)
        val adhanCity = root.findViewById<TextView>(R.id.adhanCityText)
        val btnCloseAdhan = root.findViewById<Button>(R.id.btnCloseAdhan)
        val reminderPrayerName = root.findViewById<TextView>(R.id.reminderPrayerName)
        val reminderPrayerTime = root.findViewById<TextView>(R.id.reminderPrayerTime)
        val reminderMosqueImage = root.findViewById<ImageView>(R.id.reminderMosqueImage)
        val btnConfirmPrayer = root.findViewById<Button>(R.id.btnConfirmPrayer)

        adhanTitle.text = "صلاة $currentPrayerNameAr"
        adhanCity.text = currentCityNameAr
        reminderPrayerName.text = "صلاة $currentPrayerNameAr"
        reminderPrayerTime.text = currentTime24h
        reminderMosqueImage.setImageResource(getMosqueDrawableForPrayer(currentPrayerId))

        if (isInReminderMode) {
            adhanContainer.visibility = View.GONE
            reminderContainer.visibility = View.VISIBLE
        } else {
            adhanContainer.visibility = View.VISIBLE
            reminderContainer.visibility = View.GONE
        }

        btnCloseAdhan.setOnClickListener {
            stopAudioOnly()
            switchToReminderMode()
        }

        btnConfirmPrayer.setOnClickListener {
            PrayerScheduler.markPrayerConfirmedNatively(this, currentDateKey, currentPrayerId)
            sendBroadcast(Intent(ACTION_PRAYER_CONFIRMED_LOCALLY).setPackage(packageName))
            stopAudioOnly()
            removeOverlayOnly()
            sendBroadcast(Intent(ACTION_DISMISS_LOCK_ACTIVITY).setPackage(packageName))
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
        }
    }

    private fun applyImmersiveToOverlay(view: View) {
        view.post {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                    view.windowInsetsController?.let { controller ->
                        controller.hide(WindowInsets.Type.statusBars() or WindowInsets.Type.navigationBars())
                        controller.systemBarsBehavior =
                            WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                    }
                } else {
                    @Suppress("DEPRECATION")
                    view.systemUiVisibility = (
                        View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                            or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                            or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                            or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                            or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                            or View.SYSTEM_UI_FLAG_FULLSCREEN
                        )
                }
            } catch (_: Exception) {
            }
        }
    }

    private fun switchToReminderMode() {
        isInReminderMode = true
        sendBroadcast(Intent(ACTION_SWITCH_TO_REMINDER).setPackage(packageName))
        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            nm?.notify(NOTIFICATION_ID, buildAlarmNotification(playAudioLocallyOnTap = false))
        } catch (_: Exception) {
        }
        mainHandler.post {
            overlayWrapper?.let { wrapper ->
                wrapper.findViewById<View>(R.id.adhanContainer)?.visibility = View.GONE
                wrapper.findViewById<View>(R.id.reminderContainer)?.visibility = View.VISIBLE
            }
        }
    }

    private fun launchLockActivity(playAudioLocally: Boolean = false) {
        try {
            val intent = Intent(this, PrayerLockActivity::class.java).apply {
                addFlags(
                    Intent.FLAG_ACTIVITY_NEW_TASK or
                        Intent.FLAG_ACTIVITY_CLEAR_TOP or
                        Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                )
                putExtra("prayerId", currentPrayerId)
                putExtra("prayerNameAr", currentPrayerNameAr)
                putExtra("cityNameAr", currentCityNameAr)
                putExtra("time24h", currentTime24h)
                putExtra("dateKey", currentDateKey)
                putExtra("voiceId", currentVoiceId)
                putExtra("fadeIn", currentFadeIn)
                putExtra("playAudioLocally", playAudioLocally)
                putExtra("reminderMode", isInReminderMode)
            }
            startActivity(intent)
        } catch (_: Exception) {
        }
    }

    private fun getMosqueDrawableForPrayer(prayerId: String): Int {
        return when (prayerId) {
            "fajr" -> R.drawable.mosque_fajr
            "dhuhr" -> R.drawable.mosque_dhuhr
            "asr" -> R.drawable.mosque_asr
            "maghrib" -> R.drawable.mosque_maghrib
            else -> R.drawable.mosque_isha
        }
    }

    private fun removeOverlayOnly() {
        overlayWrapper?.let { view ->
            try {
                windowManager?.removeView(view)
            } catch (_: Exception) {
            }
        }
        overlayWrapper = null
    }

    override fun onDestroy() {
        stopAudioOnly()
        removeOverlayOnly()
        super.onDestroy()
    }
}
