package com.salat.prayer

import android.app.Application
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Rect
import android.graphics.RectF
import android.os.Build

class SalatApplication : Application() {

    @Volatile
    var splashConsumedThisProcess: Boolean = false

    companion object {
        const val CHANNEL_ADHAN = "adhan_alarm_channel"
        const val CHANNEL_SERVICE = "adhan_service_channel"
        const val CHANNEL_REMINDERS = "salat_reminders_channel"
        const val CHANNEL_QURAN_PLAYBACK = "quran_playback_channel"

        const val NOTIFICATION_GOLD_COLOR = 0xFFF4B858.toInt()
        const val NOTIFICATION_NAVY_COLOR = 0xFF091626.toInt()

        fun decodeRoundedLargeIcon(context: Context, cornerRadiusRatio: Float = 0.24f): Bitmap? {
            return try {
                val src = BitmapFactory.decodeResource(context.resources, R.drawable.app_logo)
                    ?: return null
                val size = minOf(src.width, src.height).coerceAtLeast(64)
                val out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
                val canvas = Canvas(out)
                val paint = Paint(Paint.ANTI_ALIAS_FLAG)
                val rect = Rect(0, 0, size, size)
                val rectF = RectF(rect)
                val radius = size * cornerRadiusRatio

                canvas.drawARGB(0, 0, 0, 0)
                paint.color = NOTIFICATION_NAVY_COLOR
                canvas.drawRoundRect(rectF, radius, radius, paint)

                paint.xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_IN)
                canvas.drawBitmap(src, null, rect, paint)
                if (src !== out) src.recycle()
                out
            } catch (_: Exception) {
                try {
                    BitmapFactory.decodeResource(context.resources, R.drawable.app_logo)
                } catch (_: Exception) {
                    null
                }
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannels()
        PrayerScheduler.scheduleNextPrayers(this)
    }

    private fun createNotificationChannels() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = getSystemService(NotificationManager::class.java) ?: return

        val adhanChannel = NotificationChannel(
            CHANNEL_ADHAN,
            getString(R.string.channel_adhan_name),
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = getString(R.string.channel_adhan_desc)
            enableVibration(true)
            vibrationPattern = longArrayOf(0, 450, 180, 450, 180, 650)
            enableLights(true)
            lightColor = NOTIFICATION_GOLD_COLOR
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setBypassDnd(true)
            setSound(null, null)
        }

        val serviceChannel = NotificationChannel(
            CHANNEL_SERVICE,
            getString(R.string.channel_service_name),
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = getString(R.string.channel_service_desc)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setSound(null, null)
            setShowBadge(false)
        }

        val remindersChannel = NotificationChannel(
            CHANNEL_REMINDERS,
            getString(R.string.channel_reminders_name),
            NotificationManager.IMPORTANCE_HIGH
        ).apply {
            description = getString(R.string.channel_reminders_desc)
            enableVibration(true)
            enableLights(true)
            lightColor = NOTIFICATION_GOLD_COLOR
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
        }

        val quranChannel = NotificationChannel(
            CHANNEL_QURAN_PLAYBACK,
            getString(R.string.channel_quran_name),
            NotificationManager.IMPORTANCE_LOW
        ).apply {
            description = getString(R.string.channel_quran_desc)
            lockscreenVisibility = Notification.VISIBILITY_PUBLIC
            setSound(null, null)
            enableVibration(false)
            setShowBadge(false)
        }

        manager.createNotificationChannel(adhanChannel)
        manager.createNotificationChannel(serviceChannel)
        manager.createNotificationChannel(remindersChannel)
        manager.createNotificationChannel(quranChannel)
    }
}
