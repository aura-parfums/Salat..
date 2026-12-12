package com.salat.prayer

import android.app.ActivityManager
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
import android.os.Build
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.widget.RemoteViews
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import kotlin.math.cos
import kotlin.math.sin

class SalatTasbihWidgetProvider : AppWidgetProvider() {

    override fun onUpdate(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetIds: IntArray
    ) {
        for (appWidgetId in appWidgetIds) {
            updateWidget(context, appWidgetManager, appWidgetId)
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        when (intent.action) {
            ACTION_TASBIH_TAP -> {
                handleTap(context)
                updateAllWidgets(context)
            }
            ACTION_TASBIH_RESET -> {
                handleReset(context)
                updateAllWidgets(context)
            }
            ACTION_TASBIH_SWITCH -> {
                handleSwitchPhrase(context)
                updateAllWidgets(context)
            }
        }
    }

    companion object {
        const val ACTION_TASBIH_TAP = "com.salat.prayer.ACTION_TASBIH_TAP"
        const val ACTION_TASBIH_RESET = "com.salat.prayer.ACTION_TASBIH_RESET"
        const val ACTION_TASBIH_SWITCH = "com.salat.prayer.ACTION_TASBIH_SWITCH"

        private const val PREFS_NAME = "salat_tasbih_widget_prefs"
        private val FATIMA_PHRASES = arrayOf("سُبْحَانَ اللَّهِ", "الْحَمْدُ لِلَّهِ", "اللَّهُ أَكْبَرُ")
        private val FATIMA_TARGETS = intArrayOf(33, 33, 34)
        private val FREE_PHRASES = arrayOf(
            "أَسْتَغْفِرُ اللَّهَ",
            "لَا إِلَٰهَ إِلَّا اللَّهُ",
            "اللَّهُمَّ صَلِّ عَلَى مُحَمَّدٍ",
            "سُبْحَانَ اللَّهِ وَبِحَمْدِهِ",
            "لَا حَوْلَ وَلَا قُوَّةَ إِلَّا بِاللَّهِ"
        )

        private fun todayKey(): String {
            return SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        }

        private fun ensureSameDay(context: Context) {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val today = todayKey()
            if (prefs.getString("dateKey", "") != today) {
                prefs.edit()
                    .putString("dateKey", today)
                    .putInt("fatimaIndex", 0)
                    .putInt("fatimaPhaseCount", 0)
                    .putInt("fatimaCyclesToday", 0)
                    .putInt("freeCount", 0)
                    .putInt("totalToday", 0)
                    .putLong("updatedAt", System.currentTimeMillis())
                    .apply()
            }
        }

        private fun vibrate(context: Context, strong: Boolean) {
            try {
                val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                    vm?.defaultVibrator
                } else {
                    @Suppress("DEPRECATION")
                    context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                }
                if (vibrator?.hasVibrator() == true) {
                    val ms = if (strong) 34L else 12L
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        vibrator.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE))
                    } else {
                        @Suppress("DEPRECATION")
                        vibrator.vibrate(ms)
                    }
                }
            } catch (_: Exception) {
            }
        }

        private fun handleTap(context: Context) {
            ensureSameDay(context)
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val mode = prefs.getString("mode", "fatima") ?: "fatima"
            val totalToday = prefs.getInt("totalToday", 0) + 1
            var milestone = false

            val editor = prefs.edit()
                .putInt("totalToday", totalToday)
                .putLong("updatedAt", System.currentTimeMillis())

            if (mode == "fatima") {
                val idx = prefs.getInt("fatimaIndex", 0).coerceIn(0, 2)
                val target = FATIMA_TARGETS[idx]
                val next = prefs.getInt("fatimaPhaseCount", 0) + 1
                if (next >= target) {
                    milestone = true
                    if (idx < 2) {
                        editor.putInt("fatimaIndex", idx + 1)
                        editor.putInt("fatimaPhaseCount", 0)
                    } else {
                        editor.putInt("fatimaIndex", 0)
                        editor.putInt("fatimaPhaseCount", 0)
                        editor.putInt("fatimaCyclesToday", prefs.getInt("fatimaCyclesToday", 0) + 1)
                    }
                } else {
                    editor.putInt("fatimaPhaseCount", next)
                }
            } else {
                val next = prefs.getInt("freeCount", 0) + 1
                val freeTarget = prefs.getInt("freeTarget", 33)
                if (next % 100 == 0 || (freeTarget > 0 && next % freeTarget == 0) || next % 33 == 0) {
                    milestone = true
                }
                editor.putInt("freeCount", next)
            }

            editor.apply()
            vibrate(context, milestone)
        }

        private fun handleReset(context: Context) {
            ensureSameDay(context)
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val mode = prefs.getString("mode", "fatima") ?: "fatima"
            val editor = prefs.edit().putLong("updatedAt", System.currentTimeMillis())
            if (mode == "fatima") {
                editor.putInt("fatimaIndex", 0).putInt("fatimaPhaseCount", 0)
            } else {
                editor.putInt("freeCount", 0)
            }
            editor.apply()
            vibrate(context, false)
        }

        private fun handleSwitchPhrase(context: Context) {
            ensureSameDay(context)
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val mode = prefs.getString("mode", "fatima") ?: "fatima"
            val editor = prefs.edit().putLong("updatedAt", System.currentTimeMillis())
            if (mode == "fatima") {
                editor.putString("mode", "free").putInt("freePhraseIndex", 0)
            } else {
                val nextIdx = prefs.getInt("freePhraseIndex", 0) + 1
                if (nextIdx >= FREE_PHRASES.size) {
                    editor.putString("mode", "fatima")
                } else {
                    editor.putInt("freePhraseIndex", nextIdx)
                }
            }
            editor.apply()
            vibrate(context, false)
        }

        fun syncFromWeb(context: Context, jsonStr: String) {
            try {
                val obj = JSONObject(jsonStr)
                val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                prefs.edit()
                    .putString("dateKey", obj.optString("dateKey", todayKey()))
                    .putString("mode", obj.optString("mode", "fatima"))
                    .putInt("fatimaIndex", obj.optInt("fatimaIndex", 0).coerceIn(0, 2))
                    .putInt("fatimaPhaseCount", obj.optInt("fatimaPhaseCount", 0))
                    .putInt("fatimaCyclesToday", obj.optInt("fatimaCyclesToday", 0))
                    .putInt("freePhraseIndex", obj.optInt("freePhraseIndex", 0).coerceIn(0, FREE_PHRASES.size - 1))
                    .putInt("freeCount", obj.optInt("freeCount", 0))
                    .putInt("freeTarget", obj.optInt("freeTarget", 33))
                    .putString("beadMaterial", obj.optString("beadMaterial", "amber"))
                    .putInt("totalToday", obj.optInt("totalToday", 0))
                    .putLong("updatedAt", obj.optLong("updatedAt", System.currentTimeMillis()))
                    .apply()
                updateAllWidgets(context)
            } catch (_: Exception) {
            }
        }

        fun getWidgetStateJson(context: Context): String {
            ensureSameDay(context)
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val obj = JSONObject().apply {
                put("dateKey", prefs.getString("dateKey", todayKey()))
                put("mode", prefs.getString("mode", "fatima"))
                put("fatimaIndex", prefs.getInt("fatimaIndex", 0))
                put("fatimaPhaseCount", prefs.getInt("fatimaPhaseCount", 0))
                put("fatimaCyclesToday", prefs.getInt("fatimaCyclesToday", 0))
                put("freePhraseIndex", prefs.getInt("freePhraseIndex", 0))
                put("freeCount", prefs.getInt("freeCount", 0))
                put("freeTarget", prefs.getInt("freeTarget", 33))
                put("beadMaterial", prefs.getString("beadMaterial", "amber"))
                put("totalToday", prefs.getInt("totalToday", 0))
                put("updatedAt", prefs.getLong("updatedAt", 0L))
            }
            return obj.toString()
        }

        fun updateAllWidgets(context: Context) {
            try {
                val manager = AppWidgetManager.getInstance(context)
                val component = ComponentName(context, SalatTasbihWidgetProvider::class.java)
                val ids = manager.getAppWidgetIds(component)
                if (ids.isEmpty()) return
                for (id in ids) {
                    updateWidget(context, manager, id)
                }
            } catch (_: Exception) {
            }
        }

        private fun updateWidget(
            context: Context,
            appWidgetManager: AppWidgetManager,
            appWidgetId: Int
        ) {
            ensureSameDay(context)
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val mode = prefs.getString("mode", "fatima") ?: "fatima"
            val fatimaIdx = prefs.getInt("fatimaIndex", 0).coerceIn(0, 2)
            val freeIdx = prefs.getInt("freePhraseIndex", 0).coerceIn(0, FREE_PHRASES.size - 1)
            val material = prefs.getString("beadMaterial", "amber") ?: "amber"
            val totalToday = prefs.getInt("totalToday", 0)

            val phrase: String
            val countVal: Int
            val ringTotal: Int
            val subText: String
            if (mode == "fatima") {
                phrase = FATIMA_PHRASES[fatimaIdx]
                countVal = prefs.getInt("fatimaPhaseCount", 0)
                ringTotal = FATIMA_TARGETS[fatimaIdx]
                subText = "من $ringTotal · اليوم $totalToday"
            } else {
                phrase = FREE_PHRASES[freeIdx]
                countVal = prefs.getInt("freeCount", 0)
                val freeTarget = prefs.getInt("freeTarget", 33)
                ringTotal = 33
                subText = if (freeTarget > 0) "من $freeTarget · اليوم $totalToday" else "اليوم $totalToday"
            }

            val filledOnRing = if (countVal == 0) {
                0
            } else if (mode == "fatima") {
                countVal.coerceAtMost(ringTotal)
            } else {
                ((countVal - 1) % ringTotal) + 1
            }

            val ringBitmap = renderFlatCircularBeadRing(context, material, filledOnRing, ringTotal)

            val tapIntent = PendingIntent.getBroadcast(
                context,
                7100 + appWidgetId,
                Intent(context, SalatTasbihWidgetProvider::class.java).apply { action = ACTION_TASBIH_TAP },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val resetIntent = PendingIntent.getBroadcast(
                context,
                7200 + appWidgetId,
                Intent(context, SalatTasbihWidgetProvider::class.java).apply { action = ACTION_TASBIH_RESET },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val switchIntent = PendingIntent.getBroadcast(
                context,
                7300 + appWidgetId,
                Intent(context, SalatTasbihWidgetProvider::class.java).apply { action = ACTION_TASBIH_SWITCH },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val openAppIntent = PendingIntent.getActivity(
                context,
                7400 + appWidgetId,
                Intent(context, MainActivity::class.java).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                },
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )

            val views = RemoteViews(context.packageName, R.layout.widget_salat_tasbih).apply {
                setImageViewBitmap(R.id.tasbihBeadsCanvas, ringBitmap)
                setTextViewText(R.id.tasbihPhrase, phrase)
                setTextViewText(R.id.tasbihCount, "$countVal")
                setTextViewText(R.id.tasbihSub, subText)
                setOnClickPendingIntent(R.id.tasbihTapArea, tapIntent)
                setOnClickPendingIntent(R.id.tasbihResetBtn, resetIntent)
                setOnClickPendingIntent(R.id.tasbihSwitchBtn, switchIntent)
                setOnClickPendingIntent(R.id.tasbihOpenAppBtn, openAppIntent)
            }
            appWidgetManager.updateAppWidget(appWidgetId, views)
        }

        /**
         * Renders a crisp, flat 2D circular ring of 33 (or 34) beads with zero 3D gradients.
         * Scales down bitmap size on low-RAM Android devices to stay ultra-lightweight.
         */
        private fun renderFlatCircularBeadRing(
            context: Context,
            material: String,
            filledCount: Int,
            totalBeads: Int
        ): Bitmap {
            val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
            val lowRam = am?.isLowRamDevice == true
            val sizePx = if (lowRam) 192 else 280
            val bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
            val canvas = Canvas(bmp)

            val cx = sizePx / 2f
            val cy = sizePx / 2f
            val ringRadius = sizePx * 0.415f

            val activeColor = when (material) {
                "emerald" -> Color.parseColor("#3BC493")
                "oud" -> Color.parseColor("#D28E58")
                "pearl" -> Color.parseColor("#7EB3E8")
                else -> Color.parseColor("#F4B858")
            }
            val inactiveColor = Color.parseColor("#2B3242")
            val dividerInactiveColor = Color.parseColor("#424C63")
            val threadColor = Color.parseColor("#252B3A")
            val innerFillColor = Color.parseColor("#161B27")

            // Soft flat inner disc
            val discPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
                color = innerFillColor
            }
            canvas.drawCircle(cx, cy, ringRadius * 0.84f, discPaint)

            // Circular flat thread line
            val threadPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = sizePx * 0.008f
                color = threadColor
            }
            canvas.drawCircle(cx, cy, ringRadius, threadPaint)

            val beadPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.FILL
            }
            val ringHighlightPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
                style = Paint.Style.STROKE
                strokeWidth = sizePx * 0.009f
                color = activeColor
                alpha = 140
            }

            val baseRadius = sizePx * 0.020f
            val dividerRadius = sizePx * 0.025f
            val currentRadius = sizePx * 0.029f

            for (i in 0 until totalBeads) {
                val angle = -Math.PI / 2.0 + (i.toDouble() / totalBeads.toDouble()) * Math.PI * 2.0
                val bx = cx + (cos(angle) * ringRadius).toFloat()
                val by = cy + (sin(angle) * ringRadius).toFloat()
                val beadNum = i + 1
                val isFilled = beadNum <= filledCount
                val isCurrent = beadNum == filledCount && filledCount > 0
                val isDivider = beadNum == 11 || beadNum == 22 || beadNum == totalBeads

                if (isCurrent) {
                    canvas.drawCircle(bx, by, currentRadius * 1.48f, ringHighlightPaint)
                }

                beadPaint.color = when {
                    isFilled -> activeColor
                    isDivider -> dividerInactiveColor
                    else -> inactiveColor
                }
                val r = when {
                    isCurrent -> currentRadius
                    isDivider -> dividerRadius
                    else -> baseRadius
                }
                canvas.drawCircle(bx, by, r, beadPaint)
            }

            return bmp
        }
    }
}
