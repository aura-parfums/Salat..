package com.salat.prayer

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
    }

    private var windowManager: WindowManager? = null
    private var overlayWrapper: FrameLayout? = null
    private var mediaPlayer: MediaPlayer? = null
    private var isInReminderMode = false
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

    private val screenStateReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val locks = PrayerScheduler.getPendingLocks(this@PrayerOverlayService)
            if (locks.isEmpty() || PrayerScheduler.getSettings(this@PrayerOverlayService).reminderMode != "strict_lock") {
                return
            }
            if (intent?.action == Intent.ACTION_SCREEN_ON || intent?.action == Intent.ACTION_USER_PRESENT) {
                mainHandler.post {
                    if (PrayerScheduler.getPendingLocks(this@PrayerOverlayService).isNotEmpty()) {
                        displayOverAppsAndLockScreen()
                    }
                }
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        if (!screenReceiverRegistered) {
            val filter = IntentFilter().apply {
                addAction(Intent.ACTION_SCREEN_ON)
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
        if (settings.reminderMode == "strict_lock" && locks.isNotEmpty()) {
            mainHandler.post {
                startForegroundNotificationSafe()
                displayOverAppsAndLockScreen()
            }
        }
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        // Sticky service restart (intent == null after OS process death while Reminder lock was active)
        if (intent == null) {
            val locks = PrayerScheduler.getPendingLocks(this)
            if (PrayerScheduler.getSettings(this).reminderMode != "strict_lock" || locks.isEmpty()) {
                stopSelf()
                return START_NOT_STICKY
            }
            val latest = locks.last()
            isInReminderMode = true
            currentPrayerId = latest.prayerId
            currentPrayerNameAr = latest.prayerNameAr
            currentCityNameAr = PrayerScheduler.getCityInfo(this).first
            currentTime24h = latest.time24h
            currentDateKey = latest.dateKey
            if (!startForegroundNotificationSafe()) {
                launchLockActivity(playAudioLocally = false)
                stopSelf()
                return START_NOT_STICKY
            }
            mainHandler.post { displayOverAppsAndLockScreen() }
            return START_STICKY
        }

        if (intent.action == ACTION_STOP_AUDIO_ONLY) {
            if (!startForegroundNotificationSafe()) {
                return START_NOT_STICKY
            }
            stopAudioOnly()
            switchToReminderMode()
            return if (PrayerScheduler.getPendingLocks(this).isNotEmpty()) START_STICKY else START_NOT_STICKY
        }

        if (intent.action == ACTION_ENSURE_LOCK_ACTIVE) {
            val locks = PrayerScheduler.getPendingLocks(this)
            if (PrayerScheduler.getSettings(this).reminderMode != "strict_lock" || locks.isEmpty()) {
                removeOverlayOnly()
                sendBroadcast(Intent(ACTION_DISMISS_LOCK_ACTIVITY).setPackage(packageName))
                stopForeground(STOP_FOREGROUND_REMOVE)
                stopSelf()
                return START_NOT_STICKY
            }
            val first = locks.first()
            currentPrayerId = first.prayerId
            currentPrayerNameAr = first.prayerNameAr
            currentCityNameAr = PrayerScheduler.getCityInfo(this).first
            currentTime24h = first.time24h
            currentDateKey = first.dateKey
            if (mediaPlayer?.isPlaying != true) {
                isInReminderMode = true
            }
            if (!startForegroundNotificationSafe()) {
                launchLockActivity(playAudioLocally = false)
                return START_STICKY
            }
            mainHandler.post {
                overlayWrapper?.let { bindLockViews(it) }
                displayOverAppsAndLockScreen()
            }
            return START_STICKY
        }

        if (intent.action == ACTION_SHOW_OVERLAY_IF_UNLOCKED) {
            if (!startForegroundNotificationSafe()) {
                return START_NOT_STICKY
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
            return if (PrayerScheduler.getPendingLocks(this).isNotEmpty()) START_STICKY else START_NOT_STICKY
        }

        isInReminderMode = false
        currentPrayerId = intent.getStringExtra("prayerId") ?: currentPrayerId
        currentPrayerNameAr = intent.getStringExtra("prayerNameAr") ?: currentPrayerNameAr
        currentCityNameAr = intent.getStringExtra("cityNameAr") ?: currentCityNameAr
        currentTime24h = intent.getStringExtra("time24h") ?: currentTime24h
        currentDateKey = intent.getStringExtra("dateKey") ?: currentDateKey
        currentVoiceId = intent.getStringExtra("voiceId") ?: currentVoiceId
        currentFadeIn = intent.getBooleanExtra("fadeIn", false)

        if (PrayerScheduler.getSettings(this).reminderMode == "strict_lock") {
            PrayerScheduler.enqueuePendingLock(
                context = this,
                dateKey = currentDateKey,
                prayerId = currentPrayerId,
                prayerNameAr = currentPrayerNameAr,
                time24h = currentTime24h,
                triggeredAt = System.currentTimeMillis()
            )
        }

        if (!startForegroundNotificationSafe()) {
            // If OS denied foreground start in background, launch LockActivity directly with local audio + FSI notification
            launchLockActivity(playAudioLocally = true)
            stopSelf()
            return START_NOT_STICKY
        }

        // If service was ALREADY running in Reminder Mode when a new prayer Adhan arrived while screen is OFF,
        // re-notify so FullScreenIntent wakes the screen reliably and wake screen immediately
        val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
        if (pm?.isInteractive == false) {
            try {
                @Suppress("DEPRECATION")
                val immediateWake = pm.newWakeLock(
                    PowerManager.SCREEN_BRIGHT_WAKE_LOCK or
                        PowerManager.ACQUIRE_CAUSES_WAKEUP or
                        PowerManager.ON_AFTER_RELEASE,
                    "SalatApp:ImmediateAdhanWake"
                )
                immediateWake.acquire(8_000L)
            } catch (_: Exception) {
            }
            try {
                val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                nm?.notify(NOTIFICATION_ID, buildAlarmNotification(playAudioLocallyOnTap = false))
            } catch (_: Exception) {
            }
        }

        acquireAdhanWakeLock()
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
        val fsiRequestCode = ("$currentDateKey-$currentPrayerId").hashCode()
        val fullScreenPendingIntent = PendingIntent.getActivity(
            this,
            fsiRequestCode,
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
            .setOnlyAlertOnce(isInReminderMode)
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
                switchToReminderMode()
                true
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
            if (allowRawRetry) {
                val fallback = buildRawFallbackPlayer(alarmAttrs)
                if (fallback != null) {
                    startPreparedAdhanPlayer(fallback, alarmAttrs, allowRawRetry = false)
                    return
                }
            }
            abandonAdhanAudioFocus()
            releaseAdhanWakeLock()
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
            if (target != null) {
                PrayerScheduler.markPrayerConfirmedNatively(this, target.dateKey, target.prayerId)
            } else {
                PrayerScheduler.markPrayerConfirmedNatively(this, currentDateKey, currentPrayerId)
            }
            sendBroadcast(Intent(ACTION_PRAYER_CONFIRMED_LOCALLY).setPackage(packageName))

            val remaining = PrayerScheduler.getPendingLocks(this)
            if (remaining.isNotEmpty()) {
                val nextLock = remaining.first()
                currentPrayerId = nextLock.prayerId
                currentPrayerNameAr = nextLock.prayerNameAr
                currentTime24h = nextLock.time24h
                currentDateKey = nextLock.dateKey
                isInReminderMode = true
                overlayWrapper?.let { wrapper -> bindLockViews(wrapper) }
                sendBroadcast(Intent(ACTION_SWITCH_TO_REMINDER).setPackage(packageName))
                try {
                    val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                    nm?.notify(NOTIFICATION_ID, buildAlarmNotification(playAudioLocallyOnTap = false))
                } catch (_: Exception) {
                }
            } else {
                stopAudioOnly()
                removeOverlayOnly()
                sendBroadcast(Intent(ACTION_DISMISS_LOCK_ACTIVITY).setPackage(packageName))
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
                bindLockViews(wrapper)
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
        if (screenReceiverRegistered) {
            try {
                unregisterReceiver(screenStateReceiver)
            } catch (_: Exception) {
            }
            screenReceiverRegistered = false
        }
        stopAudioOnly()
        removeOverlayOnly()
        super.onDestroy()
    }
}
