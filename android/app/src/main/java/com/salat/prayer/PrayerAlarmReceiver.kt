package com.salat.prayer

import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.os.Build
import android.os.PowerManager
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat

class PrayerAlarmReceiver : BroadcastReceiver() {

    override fun onReceive(context: Context, intent: Intent) {
        val alarmType = intent.getStringExtra("alarmType") ?: "adhan"

        when (alarmType) {
            "restore_dnd" -> {
                restoreAutoDnd(context)
                return
            }

            "pre_adhan" -> {
                val prayerTriggerAtMs = intent.getLongExtra("prayerTriggerAtMs", 0L)
                // Never fire delayed "prepare for Wudu" alert right when Adhan time arrives
                if (prayerTriggerAtMs > 0L && System.currentTimeMillis() >= prayerTriggerAtMs - 60_000L) {
                    return
                }
                val prayerNameAr = intent.getStringExtra("prayerNameAr") ?: "الصلاة"
                val cityNameAr = intent.getStringExtra("cityNameAr") ?: ""
                val leadMinutes = intent.getIntExtra("leadMinutes", 10)
                postReminderNotification(
                    context = context,
                    notificationId = 8101,
                    title = "اقترب موعد صلاة $prayerNameAr",
                    body = "متبقي $leadMinutes دقيقة · استعد للوضوء والصلاة ($cityNameAr)"
                )
                SalatCircularWidgetProvider.updateAllWidgets(context)
                return
            }

            "last_third" -> {
                val time24h = intent.getStringExtra("time24h") ?: ""
                postReminderNotification(
                    context = context,
                    notificationId = 8102,
                    title = "دخل الثلث الأخير من الليل",
                    body = "وقت مبارك للدعاء والوتر والاستغفار ($time24h)"
                )
                PrayerScheduler.scheduleNextPrayers(context)
                return
            }

            "friday_kahf" -> {
                postReminderNotification(
                    context = context,
                    notificationId = 8103,
                    title = "جمعة مباركة · تذكير سورة الكهف",
                    body = "لا تنس قراءة سورة الكهف والإكثار من الصلاة على النبي ﷺ"
                )
                PrayerScheduler.scheduleNextPrayers(context)
                return
            }

            "friday_dua" -> {
                postReminderNotification(
                    context = context,
                    notificationId = 8104,
                    title = "ساعة الاستجابة يوم الجمعة",
                    body = "أوشكت الشمس على الغروب · اغتنم هذه الساعة بالدعاء"
                )
                PrayerScheduler.scheduleNextPrayers(context)
                return
            }
        }

        val pendingResult = goAsync()
        // Dismiss any lingering pre-Adhan Wudu notification once Adhan arrives
        try {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            nm?.cancel(8101)
        } catch (_: Exception) {
        }
        val prayerId = intent.getStringExtra("prayerId") ?: "maghrib"
        val prayerNameAr = intent.getStringExtra("prayerNameAr") ?: "المغرب"
        val cityNameAr = intent.getStringExtra("cityNameAr") ?: "الدار البيضاء"
        val time24h = intent.getStringExtra("time24h") ?: ""
        val dateKey = intent.getStringExtra("dateKey") ?: ""

        val settings = PrayerScheduler.getSettings(context)
        val voiceId = intent.getStringExtra("voiceId") ?: settings.adhanVoiceId
        val fadeIn = if (intent.hasExtra("fadeIn")) {
            intent.getBooleanExtra("fadeIn", false)
        } else {
            settings.fadeInMode == "all" || (settings.fadeInMode == "fajr" && prayerId == "fajr")
        }

        // #4 Auto DND during prayer (silences calls & other notifications while keeping Adhan audible)
        if (settings.autoDndEnabled) {
            enableAutoDnd(context, settings.autoDndMinutes)
        }

        // Wake the screen from sleep immediately
        var wakeLock: PowerManager.WakeLock? = null
        try {
            val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
            @Suppress("DEPRECATION")
            wakeLock = pm?.newWakeLock(
                PowerManager.SCREEN_BRIGHT_WAKE_LOCK or
                    PowerManager.ACQUIRE_CAUSES_WAKEUP or
                    PowerManager.ON_AFTER_RELEASE,
                "SalatApp:AdhanWakeLock"
            )
            wakeLock?.acquire(20_000L)
        } catch (_: Exception) {
        }

        try {
            val serviceIntent = Intent(context, PrayerOverlayService::class.java).apply {
                putExtra("prayerId", prayerId)
                putExtra("prayerNameAr", prayerNameAr)
                putExtra("cityNameAr", cityNameAr)
                putExtra("time24h", time24h)
                putExtra("dateKey", dateKey)
                putExtra("voiceId", voiceId)
                putExtra("fadeIn", fadeIn)
            }
            var startedService = false
            try {
                ContextCompat.startForegroundService(context, serviceIntent)
                startedService = true
            } catch (_: Exception) {
                startedService = false
            }

            // Fallback when OEM/Android 12+ blocks FGS start from background receiver
            if (!startedService) {
                launchFallbackAlarmUi(
                    context = context,
                    prayerId = prayerId,
                    prayerNameAr = prayerNameAr,
                    cityNameAr = cityNameAr,
                    time24h = time24h,
                    dateKey = dateKey,
                    voiceId = voiceId,
                    fadeIn = fadeIn
                )
            }

            // Reschedule remaining upcoming prayers & refresh home widget
            PrayerScheduler.scheduleNextPrayers(context)
        } finally {
            try {
                if (wakeLock?.isHeld == true) {
                    // Keep short hold for screen turn-on; system releases after 20s timeout anyway
                }
            } catch (_: Exception) {
            }
            pendingResult.finish()
        }
    }

    private fun launchFallbackAlarmUi(
        context: Context,
        prayerId: String,
        prayerNameAr: String,
        cityNameAr: String,
        time24h: String,
        dateKey: String,
        voiceId: String,
        fadeIn: Boolean
    ) {
        val lockIntent = Intent(context, PrayerLockActivity::class.java).apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
            )
            putExtra("prayerId", prayerId)
            putExtra("prayerNameAr", prayerNameAr)
            putExtra("cityNameAr", cityNameAr)
            putExtra("time24h", time24h)
            putExtra("dateKey", dateKey)
            putExtra("voiceId", voiceId)
            putExtra("fadeIn", fadeIn)
            putExtra("playAudioLocally", true)
            putExtra("reminderMode", false)
        }
        val fullScreenPendingIntent = PendingIntent.getActivity(
            context,
            3009,
            lockIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        val largeIcon = try {
            BitmapFactory.decodeResource(context.resources, R.drawable.app_logo)
        } catch (_: Exception) {
            null
        }
        val notification = NotificationCompat.Builder(context, SalatApplication.CHANNEL_ADHAN)
            .setSmallIcon(R.drawable.ic_stat_salat)
            .setLargeIcon(largeIcon)
            .setContentTitle("حان الآن موعد صلاة $prayerNameAr")
            .setContentText("$cityNameAr · $time24h — اضغط لفتح شاشة الأذان والتأكيد")
            .setPriority(NotificationCompat.PRIORITY_MAX)
            .setCategory(NotificationCompat.CATEGORY_ALARM)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setOngoing(true)
            .setFullScreenIntent(fullScreenPendingIntent, true)
            .setContentIntent(fullScreenPendingIntent)
            .build()
        nm?.notify(PrayerOverlayService.NOTIFICATION_ID, notification)

        try {
            context.startActivity(lockIntent)
        } catch (_: Exception) {
        }
    }

    private fun enableAutoDnd(context: Context, durationMinutes: Int) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        if (!nm.isNotificationPolicyAccessGranted) return
        try {
            PrayerScheduler.savePrevDndFilterIfUnset(context, nm.currentInterruptionFilter)
            nm.setInterruptionFilter(NotificationManager.INTERRUPTION_FILTER_ALARMS)
            PrayerScheduler.scheduleRestoreDnd(context, durationMinutes)
        } catch (_: Exception) {
        }
    }

    private fun restoreAutoDnd(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val prevFilter = PrayerScheduler.consumePrevDndFilter(context) ?: return
        if (!nm.isNotificationPolicyAccessGranted) return
        try {
            nm.setInterruptionFilter(prevFilter)
        } catch (_: Exception) {
        }
    }

    private fun postReminderNotification(
        context: Context,
        notificationId: Int,
        title: String,
        body: String
    ) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val launchIntent = Intent(context, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val contentIntent = PendingIntent.getActivity(
            context,
            notificationId,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val largeIcon = try {
            BitmapFactory.decodeResource(context.resources, R.drawable.app_logo)
        } catch (_: Exception) {
            null
        }

        val notification = NotificationCompat.Builder(context, SalatApplication.CHANNEL_REMINDERS)
            .setSmallIcon(R.drawable.ic_stat_salat)
            .setLargeIcon(largeIcon)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(contentIntent)
            .build()

        nm.notify(notificationId, notification)
    }
}
