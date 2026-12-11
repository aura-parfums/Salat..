package com.salat.prayer

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.ServiceInfo
import android.graphics.Bitmap
import android.graphics.drawable.Icon
import android.media.AudioAttributes
import android.media.AudioFocusRequest
import android.media.AudioManager
import android.media.MediaMetadata
import android.media.session.MediaSession
import android.media.session.PlaybackState
import android.net.wifi.WifiManager
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.content.ContextCompat

class QuranPlaybackService : Service() {

    companion object {
        const val NOTIFICATION_ID = 7501
        const val ACTION_UPDATE_STATE = "com.salat.prayer.QURAN_UPDATE_STATE"
        const val ACTION_STOP_SERVICE = "com.salat.prayer.QURAN_STOP_SERVICE"
        const val ACTION_PAUSE_FOR_ADHAN = "com.salat.prayer.QURAN_PAUSE_FOR_ADHAN"
        const val ACTION_MEDIA_COMMAND = "com.salat.prayer.QURAN_MEDIA_COMMAND"

        private const val ACTION_NOTIF_PREV = "com.salat.prayer.QURAN_NOTIF_PREV"
        private const val ACTION_NOTIF_TOGGLE = "com.salat.prayer.QURAN_NOTIF_TOGGLE"
        private const val ACTION_NOTIF_NEXT = "com.salat.prayer.QURAN_NOTIF_NEXT"
        private const val ACTION_NOTIF_STOP = "com.salat.prayer.QURAN_NOTIF_STOP"
    }

    private var mediaSession: MediaSession? = null
    private var wakeLock: PowerManager.WakeLock? = null
    private var wifiLock: WifiManager.WifiLock? = null
    private var audioManager: AudioManager? = null
    private var focusRequest: AudioFocusRequest? = null
    private var hasAudioFocus = false
    private var pausedByTransientFocus = false
    private var isForegroundActive = false

    private var currentSurah = "المصحف الشريف"
    private var currentReciter = "القرآن الكريم"
    private var currentSubtitle = "تلاوة متواصلة"
    private var currentIsPlaying = false
    private var cachedArtwork: Bitmap? = null

    private val audioFocusListener = AudioManager.OnAudioFocusChangeListener { focusChange ->
        when (focusChange) {
            AudioManager.AUDIOFOCUS_LOSS -> {
                hasAudioFocus = false
                pausedByTransientFocus = false
                if (currentIsPlaying) {
                    dispatchCommand("pause")
                }
            }
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT,
            AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK -> {
                if (currentIsPlaying) {
                    pausedByTransientFocus = true
                    dispatchCommand("pause")
                }
            }
            AudioManager.AUDIOFOCUS_GAIN -> {
                hasAudioFocus = true
                if (pausedByTransientFocus && !currentIsPlaying) {
                    pausedByTransientFocus = false
                    dispatchCommand("play")
                }
            }
        }
    }

    private val systemEventReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            when (intent?.action) {
                AudioManager.ACTION_AUDIO_BECOMING_NOISY -> {
                    if (currentIsPlaying) {
                        pausedByTransientFocus = false
                        dispatchCommand("pause")
                    }
                }
                ACTION_PAUSE_FOR_ADHAN -> {
                    pausedByTransientFocus = false
                    if (currentIsPlaying) {
                        dispatchCommand("pause")
                    }
                }
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        audioManager = getSystemService(Context.AUDIO_SERVICE) as? AudioManager
        cachedArtwork = SalatApplication.decodeQuranArtworkBitmap(this)

        mediaSession = MediaSession(this, "SalatQuranSession").apply {
            setCallback(object : MediaSession.Callback() {
                override fun onPlay() {
                    pausedByTransientFocus = false
                    dispatchCommand("play")
                }

                override fun onPause() {
                    pausedByTransientFocus = false
                    dispatchCommand("pause")
                }

                override fun onSkipToNext() {
                    dispatchCommand("next")
                }

                override fun onSkipToPrevious() {
                    dispatchCommand("prev")
                }

                override fun onStop() {
                    pausedByTransientFocus = false
                    dispatchCommand("stop")
                    stopPlaybackService()
                }
            })
            isActive = true
        }

        val filter = IntentFilter().apply {
            addAction(AudioManager.ACTION_AUDIO_BECOMING_NOISY)
            addAction(ACTION_PAUSE_FOR_ADHAN)
        }
        ContextCompat.registerReceiver(
            this,
            systemEventReceiver,
            filter,
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        when (intent?.action) {
            ACTION_STOP_SERVICE -> {
                stopPlaybackService()
                return START_NOT_STICKY
            }
            ACTION_NOTIF_PREV -> {
                dispatchCommand("prev")
                return START_STICKY
            }
            ACTION_NOTIF_NEXT -> {
                dispatchCommand("next")
                return START_STICKY
            }
            ACTION_NOTIF_TOGGLE -> {
                pausedByTransientFocus = false
                dispatchCommand(if (currentIsPlaying) "pause" else "play")
                return START_STICKY
            }
            ACTION_NOTIF_STOP -> {
                pausedByTransientFocus = false
                dispatchCommand("stop")
                stopPlaybackService()
                return START_NOT_STICKY
            }
        }

        currentSurah = intent?.getStringExtra("surahName") ?: currentSurah
        currentReciter = intent?.getStringExtra("reciterName") ?: currentReciter
        currentSubtitle = intent?.getStringExtra("subtitle") ?: currentSubtitle
        currentIsPlaying = intent?.getBooleanExtra("isPlaying", currentIsPlaying) ?: currentIsPlaying

        updateMediaSessionState()

        if (currentIsPlaying) {
            acquireBackgroundLocks()
            requestAudioFocus()
        } else {
            releaseBackgroundLocks()
        }

        val notification = buildMediaNotification()
        if (!isForegroundActive) {
            try {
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
            } catch (_: Exception) {
                val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                nm?.notify(NOTIFICATION_ID, notification)
            }
        } else {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            nm?.notify(NOTIFICATION_ID, notification)
        }

        return START_STICKY
    }

    private fun updateMediaSessionState() {
        val session = mediaSession ?: return
        val metadataBuilder = MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, currentSurah)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, currentReciter)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, "المصحف الشريف · صلاتك")
            .putString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE, currentSubtitle)
        cachedArtwork?.let {
            metadataBuilder.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, it)
            metadataBuilder.putBitmap(MediaMetadata.METADATA_KEY_DISPLAY_ICON, it)
        }
        session.setMetadata(metadataBuilder.build())

        val actions = PlaybackState.ACTION_PLAY or
            PlaybackState.ACTION_PAUSE or
            PlaybackState.ACTION_PLAY_PAUSE or
            PlaybackState.ACTION_SKIP_TO_NEXT or
            PlaybackState.ACTION_SKIP_TO_PREVIOUS or
            PlaybackState.ACTION_STOP

        val stateCode = if (currentIsPlaying) {
            PlaybackState.STATE_PLAYING
        } else {
            PlaybackState.STATE_PAUSED
        }

        session.setPlaybackState(
            PlaybackState.Builder()
                .setActions(actions)
                .setState(stateCode, PlaybackState.PLAYBACK_POSITION_UNKNOWN, if (currentIsPlaying) 1.0f else 0f)
                .build()
        )
        session.isActive = true
    }

    @Suppress("DEPRECATION")
    private fun buildMediaNotification(): Notification {
        val openAppIntent = Intent(this, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val contentPendingIntent = PendingIntent.getActivity(
            this,
            7510,
            openAppIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val prevPending = serviceActionPendingIntent(ACTION_NOTIF_PREV, 7511)
        val togglePending = serviceActionPendingIntent(ACTION_NOTIF_TOGGLE, 7512)
        val nextPending = serviceActionPendingIntent(ACTION_NOTIF_NEXT, 7513)
        val stopPending = serviceActionPendingIntent(ACTION_NOTIF_STOP, 7514)
        val dismissPending = serviceActionPendingIntent(ACTION_NOTIF_STOP, 7515)

        val toggleIconRes = if (currentIsPlaying) R.drawable.ic_notif_pause else R.drawable.ic_notif_play
        val toggleLabel = if (currentIsPlaying) "إيقاف مؤقت" else "استئناف"
        val statusTag = if (currentIsPlaying) "يُتلى الآن" else "متوقف مؤقتاً"
        val infoLine = if (currentSubtitle.isNotBlank()) {
            "$currentReciter · $currentSubtitle"
        } else {
            currentReciter
        }

        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, SalatApplication.CHANNEL_QURAN_PLAYBACK)
                .setColorized(true)
        } else {
            Notification.Builder(this)
        }

        builder
            .setSmallIcon(R.drawable.ic_stat_salat)
            .setColor(SalatApplication.NOTIFICATION_MIDNIGHT_COLOR)
            .setSubText("المصحف الشريف · $statusTag")
            .setContentTitle(currentSurah)
            .setContentText(infoLine)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .setOngoing(currentIsPlaying)
            .setOnlyAlertOnce(true)
            .setShowWhen(false)
            .setContentIntent(contentPendingIntent)
            .setDeleteIntent(dismissPending)
            .addAction(
                Notification.Action.Builder(
                    Icon.createWithResource(this, R.drawable.ic_notif_prev),
                    "السابقة",
                    prevPending
                ).build()
            )
            .addAction(
                Notification.Action.Builder(
                    Icon.createWithResource(this, toggleIconRes),
                    toggleLabel,
                    togglePending
                ).build()
            )
            .addAction(
                Notification.Action.Builder(
                    Icon.createWithResource(this, R.drawable.ic_notif_next),
                    "التالية",
                    nextPending
                ).build()
            )
            .addAction(
                Notification.Action.Builder(
                    Icon.createWithResource(this, R.drawable.ic_notif_stop),
                    "إغلاق",
                    stopPending
                ).build()
            )

        cachedArtwork?.let { builder.setLargeIcon(it) }

        val style = Notification.MediaStyle()
            .setShowActionsInCompactView(0, 1, 2)
        mediaSession?.sessionToken?.let { style.setMediaSession(it) }
        builder.style = style

        return builder.build()
    }

    private fun serviceActionPendingIntent(action: String, requestCode: Int): PendingIntent {
        val intent = Intent(this, QuranPlaybackService::class.java).apply {
            this.action = action
        }
        return PendingIntent.getService(
            this,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
    }

    private fun dispatchCommand(command: String) {
        sendBroadcast(
            Intent(ACTION_MEDIA_COMMAND)
                .setPackage(packageName)
                .putExtra("command", command)
        )
    }

    private fun requestAudioFocus() {
        val am = audioManager ?: return
        if (hasAudioFocus) return
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val attrs = AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build()
                val req = AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(attrs)
                    .setOnAudioFocusChangeListener(audioFocusListener)
                    .build()
                focusRequest = req
                hasAudioFocus = am.requestAudioFocus(req) == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
            } else {
                @Suppress("DEPRECATION")
                val granted = am.requestAudioFocus(
                    audioFocusListener,
                    AudioManager.STREAM_MUSIC,
                    AudioManager.AUDIOFOCUS_GAIN
                )
                hasAudioFocus = granted == AudioManager.AUDIOFOCUS_REQUEST_GRANTED
            }
        } catch (_: Exception) {
        }
    }

    private fun abandonAudioFocus() {
        val am = audioManager ?: return
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                focusRequest?.let { am.abandonAudioFocusRequest(it) }
            } else {
                @Suppress("DEPRECATION")
                am.abandonAudioFocus(audioFocusListener)
            }
        } catch (_: Exception) {
        } finally {
            hasAudioFocus = false
            focusRequest = null
        }
    }

    private fun acquireBackgroundLocks() {
        try {
            if (wakeLock == null) {
                val pm = getSystemService(Context.POWER_SERVICE) as? PowerManager
                wakeLock = pm?.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK,
                    "SalatApp:QuranBackgroundWakeLock"
                )?.apply {
                    setReferenceCounted(false)
                }
            }
            if (wakeLock?.isHeld == false) {
                wakeLock?.acquire(4 * 60 * 60 * 1000L) // Safety cap 4h
            }
        } catch (_: Exception) {
        }

        try {
            if (wifiLock == null) {
                val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
                val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                } else {
                    @Suppress("DEPRECATION")
                    WifiManager.WIFI_MODE_FULL_HIGH_PERF
                }
                wifiLock = wm?.createWifiLock(mode, "SalatApp:QuranWifiLock")?.apply {
                    setReferenceCounted(false)
                }
            }
            if (wifiLock?.isHeld == false) {
                wifiLock?.acquire()
            }
        } catch (_: Exception) {
        }
    }

    private fun releaseBackgroundLocks() {
        try {
            if (wakeLock?.isHeld == true) wakeLock?.release()
        } catch (_: Exception) {
        }
        try {
            if (wifiLock?.isHeld == true) wifiLock?.release()
        } catch (_: Exception) {
        }
    }

    private fun stopPlaybackService() {
        releaseBackgroundLocks()
        abandonAudioFocus()
        if (isForegroundActive) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                stopForeground(STOP_FOREGROUND_REMOVE)
            } else {
                @Suppress("DEPRECATION")
                stopForeground(true)
            }
            isForegroundActive = false
        }
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        nm?.cancel(NOTIFICATION_ID)
        stopSelf()
    }

    override fun onDestroy() {
        releaseBackgroundLocks()
        abandonAudioFocus()
        try {
            unregisterReceiver(systemEventReceiver)
        } catch (_: Exception) {
        }
        try {
            mediaSession?.isActive = false
            mediaSession?.release()
        } catch (_: Exception) {
        }
        mediaSession = null
        super.onDestroy()
    }
}
