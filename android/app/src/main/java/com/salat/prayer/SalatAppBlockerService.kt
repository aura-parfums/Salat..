package com.salat.prayer

import android.accessibilityservice.AccessibilityService
import android.app.ActivityOptions
import android.app.KeyguardManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import android.view.accessibility.AccessibilityEvent
import androidx.core.content.ContextCompat

class SalatAppBlockerService : AccessibilityService() {

    @Volatile
    private var lastTriggerAtMs: Long = 0L

    @Volatile
    private var lastTriggeredPkg: String? = null

    override fun onServiceConnected() {
        super.onServiceConnected()
        val settings = PrayerScheduler.getSettings(this)
        val locks = PrayerScheduler.getPendingLocks(this)
        if (settings.reminderMode == "app_blocker" && locks.isNotEmpty()) {
            try {
                ContextCompat.startForegroundService(
                    this,
                    Intent(this, PrayerOverlayService::class.java)
                        .setAction(PrayerOverlayService.ACTION_ENSURE_LOCK_ACTIVE)
                )
            } catch (_: Exception) {
                PrayerScheduler.recordDiagnosticEvent(
                    this,
                    "accessibility_connected_service_restore_failed",
                    locks.firstOrNull()?.prayerNameAr
                )
            }
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        if (event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return

        val pkg = event.packageName?.toString()?.trim()
        if (pkg.isNullOrEmpty()) return

        val settings = PrayerScheduler.getSettings(this)
        if (settings.reminderMode != "app_blocker") return

        val locks = PrayerScheduler.getPendingLocks(this)
        if (locks.isEmpty()) return

        // Do not intercept while screen is locked on Keyguard or while Adhan audio is still playing full-screen
        val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
        if (km?.isKeyguardLocked == true) return
        if (PrayerOverlayService.isAdhanAudioPlaying) return

        if (AppBlockerGuard.isPackageExempt(this, pkg)) return

        val now = System.currentTimeMillis()
        if (pkg == lastTriggeredPkg && now - lastTriggerAtMs < 650L) {
            return
        }
        if (now - lastTriggerAtMs < 400L) {
            return
        }
        lastTriggerAtMs = now
        lastTriggeredPkg = pkg

        val firstLock = locks.first()
        val blockedLabel = AppBlockerGuard.getAppDisplayName(this, pkg)

        // Immediately send user to Home Screen to exit the opened app, then launch PrayerLockActivity
        try {
            performGlobalAction(GLOBAL_ACTION_HOME)
        } catch (_: Exception) {
        }

        val lockIntent = Intent(this, PrayerLockActivity::class.java).apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
            )
            putExtra("prayerId", firstLock.prayerId)
            putExtra("prayerNameAr", firstLock.prayerNameAr)
            putExtra("cityNameAr", PrayerScheduler.getCityInfo(this@SalatAppBlockerService).first)
            putExtra("time24h", firstLock.time24h)
            putExtra("dateKey", firstLock.dateKey)
            putExtra("voiceId", settings.adhanVoiceId)
            putExtra("fadeIn", false)
            putExtra("playAudioLocally", false)
            putExtra("reminderMode", true)
            putExtra("appBlockerMode", true)
            putExtra("blockedPackage", pkg)
            putExtra("blockedAppLabel", blockedLabel)
            putExtra("isTest", firstLock.dateKey == "test-preview")
        }

        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                val opts = ActivityOptions.makeBasic()
                    .setPendingIntentBackgroundActivityStartMode(
                        ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED
                    )
                val pi = PendingIntent.getActivity(
                    this,
                    3205,
                    lockIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                pi.send(this, 0, null, null, null, null, opts.toBundle())
            } else {
                startActivity(lockIntent)
            }
        } catch (_: Exception) {
            try {
                startActivity(lockIntent)
            } catch (_: Exception) {
            }
        }
    }

    override fun onInterrupt() {
        // No persistent state to clean up
    }
}
