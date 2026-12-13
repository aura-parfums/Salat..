package com.salat.prayer

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.content.ContextCompat

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        PrayerScheduler.scheduleNextPrayers(context)
        val reminderMode = PrayerScheduler.getSettings(context).reminderMode
        if ((reminderMode == "strict_lock" || reminderMode == "app_blocker") &&
            PrayerScheduler.getPendingLocks(context).isNotEmpty()
        ) {
            try {
                val serviceIntent = Intent(context, PrayerOverlayService::class.java).apply {
                    action = PrayerOverlayService.ACTION_ENSURE_LOCK_ACTIVE
                }
                ContextCompat.startForegroundService(context, serviceIntent)
            } catch (_: Exception) {
            }
        }
    }
}
