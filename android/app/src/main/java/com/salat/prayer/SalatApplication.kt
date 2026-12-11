package com.salat.prayer

import android.app.Application
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.PorterDuff
import android.graphics.PorterDuffXfermode
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.Shader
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
        const val NOTIFICATION_MIDNIGHT_COLOR = 0xFF0E1A2E.toInt()

        fun decodeRoundedLargeIcon(context: Context, cornerRadiusRatio: Float = 0.26f): Bitmap? {
            return try {
                val src = BitmapFactory.decodeResource(context.resources, R.drawable.app_logo)
                    ?: return null
                val size = minOf(src.width, src.height).coerceIn(96, 192)
                val out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
                val canvas = Canvas(out)
                val rect = Rect(0, 0, size, size)
                val rectF = RectF(rect)
                val radius = size * cornerRadiusRatio

                // Clip rounded logo inside
                val clipBitmap = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
                val clipCanvas = Canvas(clipBitmap)
                val clipPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = NOTIFICATION_NAVY_COLOR }
                clipCanvas.drawRoundRect(rectF, radius, radius, clipPaint)
                clipPaint.xfermode = PorterDuffXfermode(PorterDuff.Mode.SRC_IN)
                clipCanvas.drawBitmap(src, null, rect, clipPaint)

                canvas.drawBitmap(clipBitmap, 0f, 0f, null)
                clipBitmap.recycle()

                // Crisp gold hairline ring
                val strokeWidth = (size * 0.025f).coerceAtLeast(2f)
                val inset = strokeWidth / 2f
                val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    style = Paint.Style.STROKE
                    this.strokeWidth = strokeWidth
                    color = Color.argb(195, 244, 184, 88)
                }
                canvas.drawRoundRect(
                    RectF(inset, inset, size - inset, size - inset),
                    radius - inset,
                    radius - inset,
                    borderPaint
                )

                src.recycle()
                out
            } catch (_: Exception) {
                try {
                    BitmapFactory.decodeResource(context.resources, R.drawable.app_logo)
                } catch (_: Exception) {
                    null
                }
            }
        }

        fun decodeQuranArtworkBitmap(context: Context): Bitmap? {
            return try {
                val size = 256
                val out = Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888)
                val canvas = Canvas(out)

                // Deep sapphire midnight backdrop gradient
                val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    shader = LinearGradient(
                        0f, 0f, size.toFloat(), size.toFloat(),
                        intArrayOf(0xFF132540.toInt(), 0xFF0A1525.toInt(), 0xFF060D18.toInt()),
                        floatArrayOf(0f, 0.55f, 1f),
                        Shader.TileMode.CLAMP
                    )
                }
                canvas.drawRect(0f, 0f, size.toFloat(), size.toFloat(), bgPaint)

                // Soft inner geometric arch frame in subtle gold
                val outerFramePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    style = Paint.Style.STROKE
                    strokeWidth = 2.5f
                    color = Color.argb(120, 244, 184, 88)
                }
                canvas.drawRoundRect(RectF(14f, 14f, size - 14f, size - 14f), 26f, 26f, outerFramePaint)

                val innerRingPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                    style = Paint.Style.STROKE
                    strokeWidth = 1.5f
                    color = Color.argb(65, 255, 227, 179)
                }
                canvas.drawCircle(size / 2f, size / 2f, size * 0.34f, innerRingPaint)

                // Center medallion from app crest
                decodeRoundedLargeIcon(context, 0.28f)?.let { emblem ->
                    val emblemSize = (size * 0.56f).toInt()
                    val left = (size - emblemSize) / 2
                    val top = (size - emblemSize) / 2
                    val dest = Rect(left, top, left + emblemSize, top + emblemSize)
                    canvas.drawBitmap(emblem, null, dest, Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG))
                    emblem.recycle()
                }
                out
            } catch (_: Exception) {
                decodeRoundedLargeIcon(context)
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
