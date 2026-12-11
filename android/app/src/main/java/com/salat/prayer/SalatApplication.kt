package com.salat.prayer

import android.app.Application
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.media.AudioAttributes
import android.net.Uri
import android.os.Build

class SalatApplication : Application() {

    companion object {
        const val CHANNEL_ADHAN = "adhan_alarm_channel"
        const val CHANNEL_SERVICE = "adhan_service_channel"
        const val CHANNEL_REMINDERS = "salat_reminders_channel"
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannels()
        PrayerScheduler.scheduleNextPrayers(this)
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = getSystemService(NotificationManager::class.java) ?: return

        val audioAttrs = AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_ALARM)
            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
            .build()

        val adhanChannel = NotificationChannel(
            CHANNEL_ADHAN,
            getString(R.string.channel_adhan_name),
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = getString(R.string.channel_adhan_desc)
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 450, 180, 450, 180, 650)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setBypassDnd(true)
            setSound(
                Uri.parse("android.resource://$packageName/${R.raw.azan}"),
                audioAttrs
            )
        }

        val serviceChannel = NotificationChannel(
            CHANNEL_SERVICE,
            getString(R.string.channel_service_name),
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = getString(R.string.channel_service_desc)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setSound(null, null)
        }

        val remindersChannel = NotificationChannel(
            CHANNEL_REMINDERS,
            getString(R.string.channel_reminders_name),
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = getString(R.string.channel_reminders_desc)
            enableVibration(true)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }

        manager.createNotificationChannel(adhanChannel)
        manager.createNotificationChannel(serviceChannel)
        manager.createNotificationChannel(remindersChannel)
    }
}
