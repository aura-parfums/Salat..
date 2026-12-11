package com.salat.prayer

import android.app.AlarmManager
import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.RectF
import android.widget.RemoteViews
import kotlin.math.cos
import kotlin.math.sin

class SalatCircularWidgetProvider : AppWidgetProvider() {

    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        updateAllWidgets(context)
        scheduleNextMinuteTick(context)
    }

    override fun onDisabled(context: Context) {
        cancelMinuteTick(context)
        super.onDisabled(context)
    }

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId)
        }
        scheduleNextMinuteTick(context)
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        when (intent.action) {
            ACTION_WIDGET_TICK,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED,
            Intent.ACTION_DATE_CHANGED -> {
                updateAllWidgets(context)
                scheduleNextMinuteTick(context)
            }
        }
    }

    companion object {
        const val ACTION_WIDGET_TICK = "com.salat.prayer.ACTION_WIDGET_TICK"
        private const val TICK_REQUEST_CODE = 6100

        fun updateAllWidgets(context: Context) {
            try {
                val manager = AppWidgetManager.getInstance(context)
                val component = ComponentName(context, SalatCircularWidgetProvider::class.java)
                val ids = manager.getAppWidgetIds(component)
                if (ids.isEmpty()) return
                for (id in ids) {
                    updateWidget(context, manager, id)
                }
                scheduleNextMinuteTick(context)
            } catch (_: Exception) {
            }
        }

        private fun updateWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            val snapshot = PrayerScheduler.getNextPrayerSnapshot(context)
            val ringBitmap = renderCircularRingBitmap(context, snapshot.progressPercent)

            val views = RemoteViews(context.packageName, R.layout.widget_salat_circular).apply {
                setImageViewBitmap(R.id.widgetRingCanvas, ringBitmap)
                setTextViewText(R.id.widgetPrayerName, snapshot.nextPrayerNameAr)
                setTextViewText(R.id.widgetPrayerTime, snapshot.nextPrayerTime24h)
                setTextViewText(R.id.widgetRemaining, snapshot.remainingText)
                setTextViewText(R.id.widgetCityName, snapshot.cityNameAr)

                val launchIntent = Intent(context, MainActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                }
                val pendingIntent = PendingIntent.getActivity(
                    context,
                    5000 + appWidgetId,
                    launchIntent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                setOnClickPendingIntent(R.id.widgetRoot, pendingIntent)
            }
            appWidgetManager.updateAppWidget(appWidgetId, views)
        }

        private fun renderCircularRingBitmap(context: Context, progressPercent: Int): Bitmap {
            val density = context.resources.displayMetrics.density
            val sizePx = (148f * density).toInt().coerceIn(220, 440)
            val bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bmp)

            val cx = sizePx * 0.5f
            val cy = sizePx * 0.5f
            val strokePx = sizePx * 0.036f
            val inset = strokePx * 1.4f
            val bgRadius = (sizePx * 0.5f) - strokePx * 0.5f

            // Circular dark surface background + subtle outer rim
            val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                color = Color.argb(238, 14, 19, 30)
            }
            canvas.drawCircle(cx, cy, bgRadius, fillPaint)

            val borderPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = maxOf(1.5f, sizePx * 0.008f)
                color = Color.argb(80, 244, 184, 88)
            }
            canvas.drawCircle(cx, cy, bgRadius, borderPaint)

            // Subtle progress track ring
            val arcRect = RectF(inset, inset, sizePx - inset, sizePx - inset)
            val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = strokePx
                color = Color.argb(42, 255, 255, 255)
            }
            canvas.drawOval(arcRect, trackPaint)

            // Active golden progress arc starting at 12 o'clock (-90 deg)
            val clamped = progressPercent.coerceIn(2, 100)
            val sweepAngle = (clamped / 100f) * 360f
            val progressPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeCap = Paint.Cap.ROUND
                strokeWidth = strokePx
                color = Color.rgb(244, 184, 88)
            }
            canvas.drawArc(arcRect, -90f, sweepAngle, false, progressPaint)

            // Soft glowing tip indicator dot
            val angleRad = Math.toRadians((-90f + sweepAngle).toDouble())
            val arcRadius = (sizePx - inset * 2f) * 0.5f
            val tipX = cx + (cos(angleRad) * arcRadius).toFloat()
            val tipY = cy + (sin(angleRad) * arcRadius).toFloat()
            val tipPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                color = Color.rgb(255, 224, 168)
            }
            canvas.drawCircle(tipX, tipY, strokePx * 0.65f, tipPaint)

            return bmp
        }

        private fun scheduleNextMinuteTick(context: Context) {
            try {
                val manager = AppWidgetManager.getInstance(context)
                val component = ComponentName(context, SalatCircularWidgetProvider::class.java)
                if (manager.getAppWidgetIds(component).isEmpty()) return

                val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
                val nowMs = System.currentTimeMillis()
                val nextMinuteMs = ((nowMs / 60_000L) + 1L) * 60_000L + 300L

                val intent = Intent(context, SalatCircularWidgetProvider::class.java).apply {
                    action = ACTION_WIDGET_TICK
                }
                val pi = PendingIntent.getBroadcast(
                    context,
                    TICK_REQUEST_CODE,
                    intent,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                // Non-waking RTC window preserves battery while keeping countdown fresh minute-by-minute
                am.setWindow(AlarmManager.RTC, nextMinuteMs, 10_000L, pi)
            } catch (_: Exception) {
            }
        }

        private fun cancelMinuteTick(context: Context) {
            try {
                val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
                val intent = Intent(context, SalatCircularWidgetProvider::class.java).apply {
                    action = ACTION_WIDGET_TICK
                }
                val pi = PendingIntent.getBroadcast(
                    context,
                    TICK_REQUEST_CODE,
                    intent,
                    PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
                ) ?: return
                am.cancel(pi)
                pi.cancel()
            } catch (_: Exception) {
            }
        }
    }
}
