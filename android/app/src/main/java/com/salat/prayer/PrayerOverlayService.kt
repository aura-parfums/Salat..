package com.salat.prayer

import android.app.ActivityOptions
import android.app.KeyguardManager
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.graphics.PixelFormat
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaPlayer
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.os.PowerManager
import android.provider.Settings
import androidx.core.content.ContextCompat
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
        const val ACTION_ENSURE_LOCK_ACTIVE = "com.salat.prayer.ACTION_ENSURE_LOCK_ACTIVE"
        const val ACTION_STOP_AUDIO_ONLY = "com.salat.prayer.ACTION_STOP_AUDIO_ONLY"
        const val ACTION_PRAYER_CONFIRMED_LOCALLY = "com.salat.prayer.ACTION_PRAYER_CONFIRMED_LOCALLY"

        @Volatile
        var isServiceRunning: Boolean = false

        @Volatile
        var isAdhanAudioPlaying: Boolean = false

        @Volatile
        var hasActiveOverlay: Boolean = false

        @Volatile
        var activeInReminderMode: Boolean = false

        private val handoffLock = Any()
        private var handoffWakeLock: PowerManager.WakeLock? = null

        fun acquireHandoffWakeLock(context: Context) {
            synchronized(handoffLock) {
                try {
                    if (handoffWakeLock?.isHeld == true) return
                    val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
                    handoffWakeLock = pm.newWakeLock(
                        PowerManager.PARTIAL_WAKE_LOCK,
                        "SalatApp:AdhanHandoffWakeLock"
                    ).apply {
                        setReferenceCounted(false)
                        acquire(35_000L)
                    }
                } catch (_: Exception) {
                }
            }
        }

        fun releaseHandoffWakeLock() {
            synchronized(handoffLock) {
                try {
                    if (handoffWakeLock?.isHeld == true) {
                        handoffWakeLock?.release()
                    }
                } catch (_: Exception) {
                } finally {
                    handoffWakeLock = null
                }
            }
        }
    }

    private var windowManager: WindowManager? = null
    private var overlayWrapper: FrameLayout? = null
    private var overlayLayoutParams: WindowManager.LayoutParams? = null
    private var mediaPlayer: MediaPlayer? = null
    private var isInReminderMode = false
    private var isForegroundActive = false
    private var serviceWakeLock: PowerManager.WakeLock? = null
    private var audioManager: AudioManager? = null
    private var audioFocusRequest: AudioFocusRequest? = null
    private var screenReceiverRegistered = false

    private val mainHandler = Handler(Looper.getMainLooper())
    private var fadeRunnable: Runnable? = null

    private var currentPrayerId = "maghrib"
    private var currentPrayerNameAr = "المغرب"
    private var currentCityNameAr = "الدار البيضاء"
    private var currentTime24h = ""
    private var currentDateKey = ""
    private var currentVoiceId = "default"
    private var currentFadeIn = false
    private var adhanRetryCount = 0
    private var isAppBlockerMode = false
    private var currentBlockedAppLabel = ""
    private var lastAppPollTriggerMs = 0L
    private var appMonitorRunnable: Runnable? = null

    private val screenStateReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val mode = PrayerScheduler.getSettings(this@PrayerOverlayService).reminderMode
            val locks = PrayerScheduler.getPendingLocks(this@PrayerOverlayService)
            if (locks.isEmpty() || (mode != "strict_lock" && mode != "app_blocker")) {
                return
            }
            when (intent?.action) {
                Intent.ACTION_SCREEN_OFF -> {
                    // Stop polling while screen is off (0% battery drain overnight) & clear unlocked overlay
                    mainHandler.post {
                        stopAppMonitorLoop()
                        removeOverlayOnly()
                    }
                }
                Intent.ACTION_SCREEN_ON, Intent.ACTION_USER_PRESENT -> {
                    mainHandler.post {
                        if (PrayerScheduler.getPendingLocks(this@PrayerOverlayService).isNotEmpty()) {
                            if (mode == "app_blocker") {
                                isAppBlockerMode = true
                                startAppMonitorLoop()
                            } else {
                                displayOverAppsAndLockScreen()
                            }
                        }
                    }
                }
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        isServiceRunning = true
        audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        if (!screenReceiverRegistered) {
            val filter = IntentFilter().apply {
                addAction(Intent.ACTION_SCREEN_ON)
                addAction(Intent.ACTION_SCREEN_OFF)
                addAction(Intent.ACTION_USER_PRESENT)
            }
            ContextCompat.registerReceiver(
                this,
                screenStateReceiver,
                filter,
                ContextCompat.RECEIVER_EXPORTED
            )
            screenReceiverRegistered = true
        }
    }

    override fun onTaskRemoved(rootIntent: Intent?) {
        super.onTaskRemoved(rootIntent)
        val settings = PrayerScheduler.getSettings(this)
        val locks = PrayerScheduler.getPendingLocks(this)
        if ((settings.reminderMode == "strict_lock" || settings.reminderMode == "app_blocker") && locks.isNotEmpty()) {
            PrayerScheduler.reconcileStrictLockWatchdog(this, locks)
            mainHandler.post {
                startForegroundNotificationSafe()
                if (settings.reminderMode == "app_blocker") {
                    isAppBlockerMode = true
                    startAppMonitorLoop()
                } else {
                    displayOverAppsAndLockScreen()
                }
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // Sticky service restart (intent == null after OS process death while Reminder lock was active)
        if (intent == null) {
            val mode = PrayerScheduler.getSettings(this).reminderMode
            val locks = PrayerScheduler.getPendingLocks(this)
            if ((mode != "strict_lock" && mode != "app_blocker") || locks.isEmpty()) {
                PrayerScheduler.cancelStrictLockWatchdog(this)
                stopAppMonitorLoop()
                releaseHandoffWakeLock()
                stopSelf()
                return START_NOT_STICKY
            }
            val first = locks.first()
            isInReminderMode = true
            activeInReminderMode = true
            isAdhanAudioPlaying = false
            isAppBlockerMode = mode == "app_blocker"
            currentPrayerId = first.prayerId
            currentPrayerNameAr = first.prayerNameAr
            currentCityNameAr = PrayerScheduler.getCityInfo(this).first
            currentTime24h = first.time24h
            currentDateKey = first.dateKey
            PrayerScheduler.reconcileStrictLockWatchdog(this, locks)
            if (!startForegroundNotificationSafe(forceFreshAlert = !isAppBlockerMode)) {
                if (!isAppBlockerMode) {
                    launchLockActivity(playAudioLocally = false)
                    releaseHandoffWakeLock()
                    stopSelf()
                    return START_NOT_STICKY
                }
                releaseHandoffWakeLock()
                return START_NOT_STICKY
            }
            releaseHandoffWakeLock()
            mainHandler.post {
                if (isAppBlockerMode) {
                    startAppMonitorLoop()
                } else {
                    displayOverAppsAndLockScreen()
                }
            }
            return START_STICKY
        }

        if (intent.action == ACTION_STOP_AUDIO_ONLY) {
            if (!startForegroundNotificationSafe()) {
                releaseHandoffWakeLock()
                return START_NOT_STICKY
            }
            stopAudioOnly()
            switchToReminderMode()
            releaseHandoffWakeLock()
            return if (PrayerScheduler.getPendingLocks(this).isNotEmpty()) START_STICKY else START_NOT_STICKY
        }

        if (intent.action == ACTION_ENSURE_LOCK_ACTIVE) {
            val mode = PrayerScheduler.getSettings(this).reminderMode
            val locks = PrayerScheduler.getPendingLocks(this)
            if ((mode != "strict_lock" && mode != "app_blocker") || locks.isEmpty()) {
                PrayerScheduler.cancelStrictLockWatchdog(this)
                stopAppMonitorLoop()
                removeOverlayOnly()
                sendBroadcast(Intent(ACTION_DISMISS_LOCK_ACTIVITY).setPackage(packageName))
                isForegroundActive = false
                activeInReminderMode = false
                stopForeground(STOP_FOREGROUND_REMOVE)
                releaseHandoffWakeLock()
                stopSelf()
                return START_NOT_STICKY
            }
            isAppBlockerMode = mode == "app_blocker"
            val first = locks.first()
            currentPrayerId = first.prayerId
            currentPrayerNameAr = first.prayerNameAr
            currentCityNameAr = PrayerScheduler.getCityInfo(this).first
            currentTime24h = first.time24h
            currentDateKey = first.dateKey
            val playingNow = mediaPlayer?.isPlaying == true
            isAdhanAudioPlaying = playingNow
            if (!playingNow) {
                isInReminderMode = true
                activeInReminderMode = true
            }
            PrayerScheduler.reconcileStrictLockWatchdog(this, locks)

            val missingUi = !isAppBlockerMode && !PrayerLockActivity.isActivityVisible && overlayWrapper == null
            if (!startForegroundNotificationSafe(forceFreshAlert = missingUi && !playingNow)) {
                if (!isAppBlockerMode) {
                    launchLockActivity(playAudioLocally = false)
                }
                releaseHandoffWakeLock()
                return START_STICKY
            }
            releaseHandoffWakeLock()
            mainHandler.post {
                if (isAppBlockerMode) {
                    if (!playingNow) {
                        startAppMonitorLoop()
                    }
                } else {
                    overlayWrapper?.let { bindLockViews(it) }
                    displayOverAppsAndLockScreen()
                }
            }
            return START_STICKY
        }

        if (intent.action == ACTION_SHOW_OVERLAY_IF_UNLOCKED) {
            if (!startForegroundNotificationSafe()) {
                releaseHandoffWakeLock()
                return START_NOT_STICKY
            }
            val mode = PrayerScheduler.getSettings(this).reminderMode
            if (mode == "app_blocker") {
                isAppBlockerMode = true
                mainHandler.post { startAppMonitorLoop() }
                releaseHandoffWakeLock()
                return if (PrayerScheduler.getPendingLocks(this).isNotEmpty()) START_STICKY else START_NOT_STICKY
            }
            val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
            val canOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this)
            if (km?.isKeyguardLocked != true && canOverlay) {
                mainHandler.post {
                    if (overlayWrapper == null) {
                        showSystemOverlay()
                    } else {
                        overlayWrapper?.let { bindLockViews(it) }
                    }
                }
            }
            releaseHandoffWakeLock()
            return if (PrayerScheduler.getPendingLocks(this).isNotEmpty()) START_STICKY else START_NOT_STICKY
        }

        val wasAlreadyForeground = isForegroundActive
        val activeMode = PrayerScheduler.getSettings(this).reminderMode
        isAppBlockerMode = activeMode == "app_blocker"
        currentBlockedAppLabel = ""
        stopAppMonitorLoop()
        isInReminderMode = false
        activeInReminderMode = false
        currentPrayerId = intent.getStringExtra("prayerId") ?: currentPrayerId
        currentPrayerNameAr = intent.getStringExtra("prayerNameAr") ?: currentPrayerNameAr
        currentCityNameAr = intent.getStringExtra("cityNameAr") ?: currentCityNameAr
        currentTime24h = intent.getStringExtra("time24h") ?: currentTime24h
        currentDateKey = intent.getStringExtra("dateKey") ?: currentDateKey
        currentVoiceId = intent.getStringExtra("voiceId") ?: currentVoiceId
        currentFadeIn = intent.getBooleanExtra("fadeIn", false)
        adhanRetryCount = 0

        if (activeMode == "strict_lock" || activeMode == "app_blocker") {
            PrayerScheduler.enqueuePendingLock(
                context = this,
                dateKey = currentDateKey,
                prayerId = currentPrayerId,
                prayerNameAr = currentPrayerNameAr,
                time24h = currentTime24h,
                triggeredAt = System.currentTimeMillis()
            )
        }

        // If service was ALREADY running in Reminder Mode when a new prayer Adhan arrived,
        // detach & cancel NOTIFICATION_ID first so Android fires a fresh FullScreenIntent (never silent update).
        // Also DO NOT wake screen before posting FullScreenIntent, otherwise Android suppresses FullScreenIntent!
        if (wasAlreadyForeground) {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    stopForeground(STOP_FOREGROUND_DETACH)
                } else {
                    @Suppress("DEPRECATION")
                    stopForeground(false)
                }
                isForegroundActive = false
                val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                nm?.cancel(NOTIFICATION_ID)
            } catch (_: Exception) {
            }
        }

        if (!startForegroundNotificationSafe(forceFreshAlert = true)) {
            // If OS denied foreground start in background, launch LockActivity directly with local audio + FSI notification
            launchLockActivity(playAudioLocally = true)
            releaseHandoffWakeLock()
            stopSelf()
            return START_NOT_STICKY
        }

        acquireAdhanWakeLock()
        releaseHandoffWakeLock()
        startAzanAudio()

        mainHandler.post {
            displayOverAppsAndLockScreen()
        }

        return START_STICKY
    }

    private fun displayOverAppsAndLockScreen() {
        val canOverlay = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this)
        val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
        val isLocked = km?.isKeyguardLocked == true
        val isScreenOff = pm?.isInteractive == false

        // When locked or screen off, TYPE_APPLICATION_OVERLAY cannot reliably wake the screen or sit above Keyguard.
        // Launch PrayerLockActivity AFTER FullScreenIntent is posted, apply BAL opt-in + fallback wake, and verify launch.
        if (isLocked || isScreenOff) {
            removeOverlayOnly()
            launchLockActivity(playAudioLocally = false)
            mainHandler.postDelayed({
                try {
                    if (pm?.isInteractive == false && !isInReminderMode) {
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
            }, 450L)

            // Retry & rescue if Screen-ON Lockscreen or OEM BAL blocked initial PrayerLockActivity launch
            mainHandler.postDelayed({
                val stillNeedsLock = isAdhanAudioPlaying ||
                    PrayerScheduler.getPendingLocks(this).isNotEmpty()
                if (stillNeedsLock && !PrayerLockActivity.isActivityVisible && !hasActiveOverlay) {
                    val lockedNow = km?.isKeyguardLocked == true
                    val canOverlayNow = Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this)
                    PrayerScheduler.recordDiagnosticEvent(
                        context = this,
                        event = "lock_ui_retry",
                        errorDetail = if (lockedNow) "RETRY_LOCKED" else "RETRY_UNLOCKED"
                    )
                    if (!lockedNow && canOverlayNow) {
                        if (!showSystemOverlay()) {
                            launchLockActivity(playAudioLocally = false)
                        }
                    } else {
                        try {
                            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                            nm?.notify(NOTIFICATION_ID, buildAlarmNotification(playAudioLocallyOnTap = false, forceAlert = true))
                        } catch (_: Exception) {
                        }
                        launchLockActivity(playAudioLocally = false)
                        if (pm?.isInteractive == true && canOverlayNow) {
                            mainHandler.postDelayed({
                                if (!PrayerLockActivity.isActivityVisible && !hasActiveOverlay &&
                                    (isAdhanAudioPlaying || PrayerScheduler.getPendingLocks(this).isNotEmpty())
                                ) {
                                    showSystemOverlay()
                                }
                            }, 750L)
                        }
                    }
                }
            }, 850L)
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

    private fun buildAlarmNotification(
        playAudioLocallyOnTap: Boolean = false,
        forceAlert: Boolean = false
    ): Notification {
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
            putExtra("appBlockerMode", isAppBlockerMode)
            putExtra("blockedAppLabel", currentBlockedAppLabel)
        }
        val fsiRequestCode = ("$currentDateKey-$currentPrayerId").hashCode()
        val fullScreenPendingIntent = PendingIntent.getActivity(
            this,
            fsiRequestCode,
            lockIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val largeIcon = SalatApplication.decodeRoundedLargeIcon(this)
        val titleText = if (isInReminderMode) {
            if (isAppBlockerMode) {
                "تذكير: صلاة $currentPrayerNameAr · التطبيقات محجوبة"
            } else {
                "تذكير: صلاة $currentPrayerNameAr"
            }
        } else {
            "حان الآن موعد صلاة $currentPrayerNameAr"
        }
        val bodyText = if (isInReminderMode) {
            if (isAppBlockerMode) {
                "جميع التطبيقات محجوبة مؤقتاً حتى تؤدي صلاة $currentPrayerNameAr ($currentTime24h). اضغط لتأكيد الصلاة وفتح التطبيقات."
            } else {
                "تذكير بأداء صلاة $currentPrayerNameAr في وقتها ($currentCityNameAr · $currentTime24h)\nاضغط لتأكيد إتمام الصلاة."
            }
        } else {
            "حيّ على الصلاة، حيّ على الفلاح · $currentCityNameAr ($currentTime24h)\nاضغط لفتح شاشة الأذان والتأكيد."
        }

        val effectiveChannel = if (isInReminderMode && isAppBlockerMode) {
            SalatApplication.CHANNEL_SERVICE
        } else {
            SalatApplication.CHANNEL_ADHAN
        }

        val builder = NotificationCompat.Builder(this, effectiveChannel)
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
            .setOnlyAlertOnce(isInReminderMode && !forceAlert)
            .setPriority(if (isInReminderMode && isAppBlockerMode) NotificationCompat.PRIORITY_LOW else NotificationCompat.PRIORITY_MAX)
            .setCategory(if (isInReminderMode && isAppBlockerMode) NotificationCompat.CATEGORY_SERVICE else NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setAutoCancel(false)
            .setContentIntent(fullScreenPendingIntent)

        if (!isInReminderMode || !isAppBlockerMode) {
            builder.setFullScreenIntent(fullScreenPendingIntent, true)
        }
        return builder.build()
    }

    private fun startForegroundNotificationSafe(forceFreshAlert: Boolean = false): Boolean {
        val notification = buildAlarmNotification(
            playAudioLocallyOnTap = false,
            forceAlert = forceFreshAlert
        )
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
            isForegroundActive = true
            true
        } catch (_: Exception) {
            isForegroundActive = false
            try {
                val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                nm?.notify(
                    NOTIFICATION_ID,
                    buildAlarmNotification(playAudioLocallyOnTap = !isInReminderMode, forceAlert = true)
                )
            } catch (_: Exception) {
            }
            false
        }
    }

    private fun acquireAdhanWakeLock() {
        try {
            if (serviceWakeLock?.isHeld == true) return
            val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager ?: return
            serviceWakeLock = pm.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "SalatApp:ServiceAdhanWakeLock"
            ).apply {
                setReferenceCounted(false)
                acquire(240_000L)
            }
        } catch (_: Exception) {
        }
    }

    private fun releaseAdhanWakeLock() {
        try {
            if (serviceWakeLock?.isHeld == true) {
                serviceWakeLock?.release()
            }
        } catch (_: Exception) {
        } finally {
            serviceWakeLock = null
        }
    }

    private fun requestAdhanAudioFocus(alarmAttrs: AudioAttributes) {
        val am = audioManager ?: return
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT)
                    .setAudioAttributes(alarmAttrs)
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

    private fun abandonAdhanAudioFocus() {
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

    private fun buildRawFallbackPlayer(alarmAttrs: AudioAttributes): MediaPlayer? {
        return try {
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

    private fun startPreparedAdhanPlayer(activeMp: MediaPlayer, alarmAttrs: AudioAttributes, allowRawRetry: Boolean) {
        try {
            if (currentFadeIn) {
                activeMp.setVolume(0.10f, 0.10f)
            } else {
                activeMp.setVolume(1.0f, 1.0f)
            }

            activeMp.setOnCompletionListener {
                cancelFadeTimer()
                abandonAdhanAudioFocus()
                releaseAdhanWakeLock()
                switchToReminderMode()
            }

            activeMp.setOnErrorListener { failedMp, _, _ ->
                cancelFadeTimer()
                try {
                    failedMp.release()
                } catch (_: Exception) {
                }
                mediaPlayer = null
                if (allowRawRetry) {
                    val fallback = buildRawFallbackPlayer(alarmAttrs)
                    if (fallback != null) {
                        startPreparedAdhanPlayer(fallback, alarmAttrs, allowRawRetry = false)
                        return@setOnErrorListener true
                    }
                }
                abandonAdhanAudioFocus()
                releaseAdhanWakeLock()
                scheduleAdhanRetry()
                true
            }

            activeMp.start()
            mediaPlayer = activeMp
            isAdhanAudioPlaying = true
            adhanRetryCount = 0

            if (currentFadeIn) {
                startFadeInRamp(activeMp)
            }
        } catch (_: Exception) {
            try {
                activeMp.release()
            } catch (_: Exception) {
            }
            mediaPlayer = null
            if (allowRawRetry) {
                val fallback = buildRawFallbackPlayer(alarmAttrs)
                if (fallback != null) {
                    startPreparedAdhanPlayer(fallback, alarmAttrs, allowRawRetry = false)
                    return
                }
            }
            abandonAdhanAudioFocus()
            releaseAdhanWakeLock()
            scheduleAdhanRetry()
        }
    }

    private fun scheduleAdhanRetry() {
        if (adhanRetryCount < 2) {
            adhanRetryCount += 1
            PrayerScheduler.recordDiagnosticEvent(
                this,
                event = "adhan_audio_retry_$adhanRetryCount",
                prayerLabel = "$currentPrayerNameAr ($currentTime24h)"
            )
            mainHandler.postDelayed({
                if (isServiceRunning && !isInReminderMode) {
                    startAzanAudio()
                }
            }, 1_800L)
        } else {
            PrayerScheduler.recordDiagnosticEvent(
                this,
                event = "adhan_audio_failed",
                prayerLabel = "$currentPrayerNameAr ($currentTime24h)",
                errorDetail = "Playback failed after two retries"
            )
            switchToReminderMode()
        }
    }

    private fun startAzanAudio() {
        stopAudioOnly()
        acquireAdhanWakeLock()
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

        requestAdhanAudioFocus(alarmAttrs)

        var mp: MediaPlayer? = null
        var usedExternalSource = false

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
                    usedExternalSource = true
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
                    usedExternalSource = true
                } catch (_: Exception) {
                    mp?.release()
                    mp = null
                }
            }
        }

        if (mp == null) {
            mp = buildRawFallbackPlayer(alarmAttrs)
            usedExternalSource = false
        }

        val activeMp = mp ?: run {
            abandonAdhanAudioFocus()
            releaseAdhanWakeLock()
            scheduleAdhanRetry()
            return
        }
        startPreparedAdhanPlayer(activeMp, alarmAttrs, allowRawRetry = usedExternalSource)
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
        isAdhanAudioPlaying = false
        try {
            mediaPlayer?.let {
                if (it.isPlaying) it.stop()
                it.release()
            }
        } catch (_: Exception) {
        } finally {
            mediaPlayer = null
        }
        abandonAdhanAudioFocus()
        releaseAdhanWakeLock()
    }

    private fun showSystemOverlay(): Boolean {
        removeOverlayOnly()
        val wm = getSystemService(Context.WINDOW_SERVICE) as? WindowManager ?: return false
        windowManager = wm

        return try {
            val themedContext = ContextThemeWrapper(this, R.style.Theme_Salat_LockScreen)
            val wrapper = object : FrameLayout(themedContext) {
                override fun dispatchKeyEvent(event: KeyEvent): Boolean {
                    if (event.keyCode == KeyEvent.KEYCODE_BACK) {
                        if (isAppBlockerMode && event.action == KeyEvent.ACTION_UP) {
                            exitToHomeWithoutOpeningBlockedApp()
                        }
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
            val baseFlags = WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS or
                WindowManager.LayoutParams.FLAG_FULLSCREEN or
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
            val flags = if (!isInReminderMode) {
                baseFlags or WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            } else {
                baseFlags
            }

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
            overlayLayoutParams = params
            hasActiveOverlay = true
            applyImmersiveToOverlay(wrapper)
            true
        } catch (_: Exception) {
            hasActiveOverlay = false
            false
        }
    }

    private fun updateOverlayKeepScreenOn(keepOn: Boolean) {
        val wrapper = overlayWrapper ?: return
        val params = overlayLayoutParams ?: return
        val wm = windowManager ?: return
        try {
            if (keepOn) {
                params.flags = params.flags or WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            } else {
                params.flags = params.flags and WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON.inv()
            }
            wm.updateViewLayout(wrapper, params)
        } catch (_: Exception) {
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
        val reminderLockNotice = root.findViewById<TextView>(R.id.reminderLockNotice)
        val btnConfirmPrayer = root.findViewById<Button>(R.id.btnConfirmPrayer)
        val btnReturnHome = root.findViewById<Button>(R.id.btnReturnHome)

        val singleLockNoticeRow = root.findViewById<View>(R.id.singleLockNoticeRow)
        val overlapContainer = root.findViewById<View>(R.id.overlapContainer)
        val overlapCountBadge = root.findViewById<TextView>(R.id.overlapCountBadge)
        val missedPrayersText = root.findViewById<TextView>(R.id.missedPrayersText)
        val missedPrayerTimeText = root.findViewById<TextView>(R.id.missedPrayerTimeText)
        val currentPrayerText = root.findViewById<TextView>(R.id.currentPrayerText)
        val currentPrayerTimeText = root.findViewById<TextView>(R.id.currentPrayerTimeText)
        val overlapHintText = root.findViewById<TextView>(R.id.overlapHintText)

        adhanTitle.text = "صلاة $currentPrayerNameAr"
        adhanCity.text = currentCityNameAr

        if (isAppBlockerMode) {
            reminderLockNotice?.text = if (currentBlockedAppLabel.isNotBlank()) {
                "تم حجب «$currentBlockedAppLabel» — جميع التطبيقات محجوبة حتى تؤكد الصلاة"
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

        btnReturnHome?.setOnClickListener {
            exitToHomeWithoutOpeningBlockedApp()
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
            val displayId = active?.prayerId ?: currentPrayerId
            val displayName = active?.prayerNameAr ?: currentPrayerNameAr
            val displayTime = active?.time24h ?: currentTime24h

            reminderPrayerName.text = "صلاة $displayName"
            reminderPrayerTime.text = displayTime
            reminderMosqueImage.setImageResource(getMosqueDrawableForPrayer(displayId))

            singleLockNoticeRow?.visibility = View.VISIBLE
            overlapContainer?.visibility = View.GONE
            overlapHintText?.visibility = View.GONE
            btnConfirmPrayer.text = "أقسم بالله العلي العظيم أني صليت"
        }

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
            val currentLocks = PrayerScheduler.getPendingLocks(this)
            val target = currentLocks.firstOrNull()
            val targetDateKey = target?.dateKey ?: currentDateKey
            val targetPrayerId = target?.prayerId ?: currentPrayerId
            if (targetDateKey == "test-preview") {
                PrayerScheduler.removePendingLock(this, targetDateKey, targetPrayerId)
            } else {
                PrayerScheduler.markPrayerConfirmedNatively(this, targetDateKey, targetPrayerId)
                sendBroadcast(Intent(ACTION_PRAYER_CONFIRMED_LOCALLY).setPackage(packageName))
            }

            val remaining = PrayerScheduler.getPendingLocks(this)
            if (remaining.isNotEmpty()) {
                val nextLock = remaining.first()
                currentPrayerId = nextLock.prayerId
                currentPrayerNameAr = nextLock.prayerNameAr
                currentTime24h = nextLock.time24h
                currentDateKey = nextLock.dateKey
                isInReminderMode = true
                activeInReminderMode = true
                overlayWrapper?.let { wrapper -> bindLockViews(wrapper) }
                sendBroadcast(Intent(ACTION_SWITCH_TO_REMINDER).setPackage(packageName))
                try {
                    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                    nm?.notify(NOTIFICATION_ID, buildAlarmNotification(playAudioLocallyOnTap = false))
                } catch (_: Exception) {
                }
            } else {
                stopAppMonitorLoop()
                stopAudioOnly()
                removeOverlayOnly()
                sendBroadcast(Intent(ACTION_DISMISS_LOCK_ACTIVITY).setPackage(packageName))
                isForegroundActive = false
                activeInReminderMode = false
                PrayerScheduler.cancelStrictLockWatchdog(this)
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
            }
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

    private fun exitToHomeWithoutOpeningBlockedApp() {
        removeOverlayOnly()
        sendBroadcast(Intent(ACTION_DISMISS_LOCK_ACTIVITY).setPackage(packageName))
        try {
            val homeIntent = Intent(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_HOME)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            startActivity(homeIntent)
        } catch (_: Exception) {
        }
    }

    private fun startAppMonitorLoop() {
        stopAppMonitorLoop()
        if (!isAppBlockerMode || isAdhanAudioPlaying) return
        if (!AppBlockerGuard.hasUsageStatsAccess(this)) return

        val runnable = object : Runnable {
            override fun run() {
                if (!isAppBlockerMode || !isInReminderMode || isAdhanAudioPlaying) {
                    return
                }
                val locks = PrayerScheduler.getPendingLocks(this@PrayerOverlayService)
                if (locks.isEmpty()) {
                    stopAppMonitorLoop()
                    removeOverlayOnly()
                    sendBroadcast(Intent(ACTION_DISMISS_LOCK_ACTIVITY).setPackage(packageName))
                    isForegroundActive = false
                    activeInReminderMode = false
                    PrayerScheduler.cancelStrictLockWatchdog(this@PrayerOverlayService)
                    stopForeground(STOP_FOREGROUND_REMOVE)
                    stopSelf()
                    return
                }

                val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
                val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
                if (pm?.isInteractive == true && km?.isKeyguardLocked != true) {
                    val fgPkg = AppBlockerGuard.getForegroundPackageViaUsageStats(this@PrayerOverlayService)
                    val isExemptNow = fgPkg == null || AppBlockerGuard.isPackageExempt(this@PrayerOverlayService, fgPkg)
                    if (isExemptNow) {
                        // User returned to Home screen, Dialer, Settings, or Salat itself: lift overlay cleanly
                        if (hasActiveOverlay) {
                            removeOverlayOnly()
                        }
                    } else if (!hasActiveOverlay && !PrayerLockActivity.isActivityVisible) {
                        val now = System.currentTimeMillis()
                        if (now - lastAppPollTriggerMs >= 850L) {
                            lastAppPollTriggerMs = now
                            currentBlockedAppLabel = AppBlockerGuard.getAppDisplayName(
                                this@PrayerOverlayService,
                                fgPkg
                            )
                            val first = locks.first()
                            currentPrayerId = first.prayerId
                            currentPrayerNameAr = first.prayerNameAr
                            currentTime24h = first.time24h
                            currentDateKey = first.dateKey
                            val canOverlay =
                                Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(this@PrayerOverlayService)
                            if (canOverlay) {
                                if (!showSystemOverlay()) {
                                    launchLockActivity(playAudioLocally = false)
                                }
                            } else {
                                launchLockActivity(playAudioLocally = false)
                            }
                        }
                    }
                }
                mainHandler.postDelayed(this, 450L)
            }
        }
        appMonitorRunnable = runnable
        mainHandler.postDelayed(runnable, 350L)
    }

    private fun stopAppMonitorLoop() {
        appMonitorRunnable?.let { mainHandler.removeCallbacks(it) }
        appMonitorRunnable = null
    }

    private fun switchToReminderMode() {
        isInReminderMode = true
        activeInReminderMode = true
        isAdhanAudioPlaying = false
        val settings = PrayerScheduler.getSettings(this)
        isAppBlockerMode = settings.reminderMode == "app_blocker"
        PrayerScheduler.reconcileStrictLockWatchdog(this)
        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            nm?.notify(NOTIFICATION_ID, buildAlarmNotification(playAudioLocallyOnTap = false))
        } catch (_: Exception) {
        }
        if (isAppBlockerMode) {
            mainHandler.post {
                removeOverlayOnly()
                sendBroadcast(Intent(ACTION_DISMISS_LOCK_ACTIVITY).setPackage(packageName))
                startAppMonitorLoop()
            }
            return
        }
        sendBroadcast(Intent(ACTION_SWITCH_TO_REMINDER).setPackage(packageName))
        mainHandler.post {
            updateOverlayKeepScreenOn(false)
            overlayWrapper?.let { wrapper ->
                bindLockViews(wrapper)
            }
        }
    }

    private fun launchLockActivity(playAudioLocally: Boolean = false) {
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
            putExtra("appBlockerMode", isAppBlockerMode)
            putExtra("blockedAppLabel", currentBlockedAppLabel)
            putExtra("isTest", currentDateKey == "test-preview")
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                val opts = ActivityOptions.makeBasic()
                    .setPendingIntentBackgroundActivityStartMode(
                        ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED
                    )
                val pi = PendingIntent.getActivity(
                    this,
                    3100,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                pi.send(this, 0, null, null, null, null, opts.toBundle())
            } else {
                startActivity(intent)
            }
        } catch (ex: Exception) {
            PrayerScheduler.recordDiagnosticEvent(
                context = this,
                event = "launch_lock_activity_err",
                errorDetail = ex.javaClass.simpleName
            )
            try {
                startActivity(intent)
            } catch (_: Exception) {
            }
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
        overlayLayoutParams = null
        hasActiveOverlay = false
    }

    override fun onDestroy() {
        isServiceRunning = false
        isAdhanAudioPlaying = false
        activeInReminderMode = false
        isForegroundActive = false
        stopAppMonitorLoop()
        if (screenReceiverRegistered) {
            try {
                unregisterReceiver(screenStateReceiver)
            } catch (_: Exception) {
            }
            screenReceiverRegistered = false
        }
        stopAudioOnly()
        removeOverlayOnly()
        releaseHandoffWakeLock()
        super.onDestroy()
    }
}
