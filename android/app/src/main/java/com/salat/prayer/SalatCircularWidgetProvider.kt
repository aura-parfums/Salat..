package com.salat.prayer

import android.app.ActivityManager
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
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.graphics.SweepGradient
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
            val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
            val lowRam = am?.isLowRamDevice == true
            val density = context.resources.displayMetrics.density
            val sizePx = if (lowRam) 200 else (156f * density).toInt().coerceIn(220, 360)
            val bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bmp)

            val cx = sizePx * 0.5f
            val cy = sizePx * 0.5f
            val outerPad = sizePx * 0.018f
            val bgRadius = (sizePx * 0.5f) - outerPad
            val strokePx = sizePx * 0.032f
            val arcInset = outerPad + sizePx * 0.042f

            // 1. Deep sapphire midnight dial with radial glow
            val bgPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                shader = RadialGradient(
                    cx,
                    cy - sizePx * 0.06f,
                    bgRadius * 1.08f,
                    intArrayOf(
                        Color.argb(246, 22, 42, 74),
                        Color.argb(246, 12, 24, 44),
                        Color.argb(250, 6, 13, 25)
                    ),
                    floatArrayOf(0f, 0.58f, 1f),
                    Shader.TileMode.CLAMP
                )
            }
            canvas.drawCircle(cx, cy, bgRadius, bgPaint)

            // 2. Crisp bezel perimeter rim
            val outerRimPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = maxOf(1.6f, sizePx * 0.008f)
                color = Color.argb(128, 244, 184, 88)
            }
            canvas.drawCircle(cx, cy, bgRadius, outerRimPaint)

            // 3. Subtle 8-point Rub-el-Hizb geometric filigree inside the central dial
            val starHalf = bgRadius * 0.50f
            val filigreePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = maxOf(1f, sizePx * 0.004f)
                color = Color.argb(20, 244, 184, 88)
            }
            val starRect = RectF(cx - starHalf, cy - starHalf, cx + starHalf, cy + starHalf)
            canvas.drawRect(starRect, filigreePaint)
            canvas.save()
            canvas.rotate(45f, cx, cy)
            canvas.drawRect(starRect, filigreePaint)
            canvas.restore()

            // 4. Delicate inner bezel hairline separating dial ticks from center sanctuary
            val innerRingRadius = (sizePx * 0.5f) - arcInset - strokePx * 2.15f
            val innerRingPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = maxOf(1f, sizePx * 0.004f)
                color = Color.argb(30, 255, 255, 255)
            }
            canvas.drawCircle(cx, cy, innerRingRadius, innerRingPaint)

            // 5. Precision 60-tick astronomical dial markers along inner track
            val clamped = progressPercent.coerceIn(3, 100)
            val progressFraction = clamped / 100f
            val majorTickPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeCap = Paint.Cap.ROUND
                strokeWidth = maxOf(1.4f, sizePx * 0.0065f)
            }
            val minorTickPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeCap = Paint.Cap.ROUND
                strokeWidth = maxOf(0.9f, sizePx * 0.004f)
            }
            val tickOuterR = (sizePx * 0.5f) - arcInset - strokePx * 0.95f
            for (i in 0 until 60) {
                val isMajor = i % 5 == 0
                val tickInnerR = tickOuterR - (if (isMajor) sizePx * 0.024f else sizePx * 0.013f)
                val angleRad = Math.toRadians(-90.0 + i * 6.0)
                val cosA = cos(angleRad).toFloat()
                val sinA = sin(angleRad).toFloat()
                val elapsed = (i / 60f) <= progressFraction
                val paint = if (isMajor) majorTickPaint else minorTickPaint
                paint.color = when {
                    elapsed && isMajor -> Color.argb(195, 255, 227, 174)
                    elapsed -> Color.argb(115, 244, 184, 88)
                    isMajor -> Color.argb(72, 255, 255, 255)
                    else -> Color.argb(34, 255, 255, 255)
                }
                canvas.drawLine(
                    cx + cosA * tickInnerR,
                    cy + sinA * tickInnerR,
                    cx + cosA * tickOuterR,
                    cy + sinA * tickOuterR,
                    paint
                )
            }

            // 6. Recessed orbital progress track
            val arcRect = RectF(arcInset, arcInset, sizePx - arcInset, sizePx - arcInset)
            val trackPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = strokePx
                color = Color.argb(32, 255, 255, 255)
            }
            canvas.drawOval(arcRect, trackPaint)

            // 7. Soft outer golden aura + SweepGradient progress arc from 12 o'clock (-90 deg)
            val sweepAngle = progressFraction * 360f
            val auraPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeCap = Paint.Cap.ROUND
                strokeWidth = strokePx * 2.25f
                color = Color.argb(44, 244, 184, 88)
            }
            canvas.drawArc(arcRect, -90f, sweepAngle, false, auraPaint)

            val sweepShader = SweepGradient(
                cx,
                cy,
                intArrayOf(
                    Color.rgb(188, 124, 28),
                    Color.rgb(244, 184, 88),
                    Color.rgb(255, 232, 184),
                    Color.rgb(244, 184, 88)
                ),
                floatArrayOf(0f, 0.45f, 0.88f, 1f)
            ).apply {
                val matrix = Matrix()
                matrix.postRotate(-90f, cx, cy)
                setLocalMatrix(matrix)
            }
            val progressPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeCap = Paint.Cap.ROUND
                strokeWidth = strokePx
                shader = sweepShader
            }
            canvas.drawArc(arcRect, -90f, sweepAngle, false, progressPaint)

            // 8. Jewelled luminous tip indicator dot
            val tipAngleRad = Math.toRadians((-90f + sweepAngle).toDouble())
            val arcRadius = (sizePx - arcInset * 2f) * 0.5f
            val tipX = cx + (cos(tipAngleRad) * arcRadius).toFloat()
            val tipY = cy + (sin(tipAngleRad) * arcRadius).toFloat()

            val tipGlowPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                color = Color.argb(78, 244, 184, 88)
            }
            val tipBezelPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                color = Color.rgb(244, 184, 88)
            }
            val tipCorePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                color = Color.rgb(255, 248, 232)
            }
            canvas.drawCircle(tipX, tipY, strokePx * 1.18f, tipGlowPaint)
            canvas.drawCircle(tipX, tipY, strokePx * 0.64f, tipBezelPaint)
            canvas.drawCircle(tipX, tipY, strokePx * 0.34f, tipCorePaint)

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
