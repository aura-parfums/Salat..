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

    companion object {
        const val ACTION_CONFIRM_REPEAT_PRAYER = "com.salat.prayer.ACTION_CONFIRM_REPEAT_PRAYER"
        const val REPEAT_NOTIFICATION_ID = 8201
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == ACTION_CONFIRM_REPEAT_PRAYER) {
            val prayerId = intent.getStringExtra("prayerId") ?: ""
            val dateKey = intent.getStringExtra("dateKey") ?: ""
            if (prayerId.isNotBlank() && dateKey.isNotBlank()) {
                PrayerScheduler.markPrayerConfirmedNatively(context, dateKey, prayerId)
                context.sendBroadcast(
                    Intent(PrayerOverlayService.ACTION_PRAYER_CONFIRMED_LOCALLY)
                        .setPackage(context.packageName)
                )
            }
            PrayerScheduler.cancelRepeatReminder(context)
            return
        }

        val alarmType = intent.getStringExtra("alarmType") ?: "adhan"

        when (alarmType) {
            "reschedule_tick" -> {
                PrayerScheduler.scheduleNextPrayers(context)
                return
            }

            "restore_dnd" -> {
                restoreAutoDnd(context)
                return
            }

            "pre_adhan" -> {
                val prayerTriggerAtMs = intent.getLongExtra("prayerTriggerAtMs", 0L)
                if (prayerTriggerAtMs > 0L && System.currentTimeMillis() >= prayerTriggerAtMs - 60_000L) {
                    return
                }
                val prayerNameAr = intent.getStringExtra("prayerNameAr") ?: "الصلاة"
                val cityNameAr = intent.getStringExtra("cityNameAr") ?: ""
                val leadMinutes = intent.getIntExtra("leadMinutes", 10)
                postReminderNotification(
                    context = context,
                    notificationId = 8101,
                    subText = if (cityNameAr.isNotBlank()) "استعداد للوضوء · $cityNameAr" else "استعداد للوضوء",
                    title = "اقترب موعد صلاة $prayerNameAr",
                    body = "تبقّت $leadMinutes ${if (leadMinutes in 3..10) "دقائق" else "دقيقة"} على الأذان — استعدّ للوضوء والصلاة بقلب حاضر."
                )
                SalatCircularWidgetProvider.updateAllWidgets(context)
                return
            }

            "last_third" -> {
                val time24h = intent.getStringExtra("time24h") ?: ""
                postReminderNotification(
                    context = context,
                    notificationId = 8102,
                    subText = if (time24h.isNotBlank()) "قيام الليل · $time24h" else "قيام الليل",
                    title = "دخل الثلث الأخير من الليل",
                    body = "ساعة إجابة ومناجاة — اغتنمها بركعتَي وترٍ ودعاءٍ صادقٍ واستغفار."
                )
                PrayerScheduler.scheduleNextPrayers(context)
                return
            }

            "friday_kahf" -> {
                postReminderNotification(
                    context = context,
                    notificationId = 8103,
                    subText = "سنن يوم الجمعة",
                    title = "جمعة مباركة · تذكير سورة الكهف",
                    body = "لا تنسَ قراءة سورة الكهف والإكثار من الصلاة والسلام على النبي ﷺ."
                )
                PrayerScheduler.scheduleNextPrayers(context)
                return
            }

            "friday_dua" -> {
                postReminderNotification(
                    context = context,
                    notificationId = 8104,
                    subText = "سنن يوم الجمعة",
                    title = "ساعة الاستجابة يوم الجمعة",
                    body = "أوشكت الشمس على الغروب — لا يوافقها عبدٌ مسلمٌ يسأل الله خيراً إلا أعطاه."
                )
                PrayerScheduler.scheduleNextPrayers(context)
                return
            }

            "fasting_eve" -> {
                val labelAr = intent.getStringExtra("labelAr") ?: "الصيام المستحب"
                postReminderNotification(
                    context = context,
                    notificationId = 8105,
                    subText = "صيام التطوّع",
                    title = "تذكير بصيام الغد · $labelAr",
                    body = "اعقد النية لصيام غدٍ وتجهّز للسحور قبل أذان الفجر بإذن الله."
                )
                PrayerScheduler.scheduleNextPrayers(context)
                return
            }

            "fasting_suhoor" -> {
                val labelAr = intent.getStringExtra("labelAr") ?: "الصيام المستحب"
                val cityNameAr = intent.getStringExtra("cityNameAr") ?: ""
                postReminderNotification(
                    context = context,
                    notificationId = 8106,
                    subText = if (cityNameAr.isNotBlank()) "السحور · $cityNameAr" else "السحور",
                    title = "وقت السحور · $labelAr",
                    body = "متبقٍّ نحو ٤٠ دقيقة على أذان الفجر — «تسحّروا فإنّ في السحور بركة»."
                )
                PrayerScheduler.scheduleNextPrayers(context)
                return
            }

            "repeat_reminder" -> {
                val settings = PrayerScheduler.getSettings(context)
                if (settings.reminderMode != "repeat_reminder") {
                    PrayerScheduler.cancelRepeatReminder(context)
                    return
                }
                val prayerId = intent.getStringExtra("prayerId") ?: ""
                val dateKey = intent.getStringExtra("dateKey") ?: ""
                if (PrayerScheduler.isPrayerConfirmed(context, dateKey, prayerId)) {
                    PrayerScheduler.cancelRepeatReminder(context)
                    return
                }
                val prayerNameAr = intent.getStringExtra("prayerNameAr") ?: "الصلاة"
                val cityNameAr = intent.getStringExtra("cityNameAr") ?: ""
                val time24h = intent.getStringExtra("time24h") ?: ""
                val repeatCount = intent.getIntExtra("repeatCount", 1).coerceAtLeast(1)
                val elapsedMins = repeatCount * settings.repeatReminderMinutes

                postRepeatPrayerNotification(
                    context = context,
                    prayerId = prayerId,
                    prayerNameAr = prayerNameAr,
                    cityNameAr = cityNameAr,
                    time24h = time24h,
                    dateKey = dateKey,
                    title = "تذكير: صلاة $prayerNameAr",
                    body = "${if (elapsedMins in 3..10) "مرّت $elapsedMins دقائق" else "مرّ $elapsedMins دقيقة"} على أذان $prayerNameAr ($time24h) — اضغط «صلّيت ✓» عند الانتهاء."
                )
                if (repeatCount < 24) {
                    PrayerScheduler.scheduleRepeatReminder(
                        context = context,
                        prayerId = prayerId,
                        prayerNameAr = prayerNameAr,
                        cityNameAr = cityNameAr,
                        time24h = time24h,
                        dateKey = dateKey,
                        intervalMinutes = settings.repeatReminderMinutes,
                        repeatCount = repeatCount + 1
                    )
                }
                return
            }
        }

        val pendingResult = goAsync()
        // Dismiss any lingering pre-Adhan Wudu notification and previous repeat cycle once Adhan arrives
        try {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            nm?.cancel(8101)
            context.sendBroadcast(
                Intent(QuranPlaybackService.ACTION_PAUSE_FOR_ADHAN)
                    .setPackage(context.packageName)
            )
        } catch (_: Exception) {
        }
        PrayerScheduler.cancelRepeatReminder(context)

        val prayerId = intent.getStringExtra("prayerId") ?: "maghrib"
        val prayerNameAr = intent.getStringExtra("prayerNameAr") ?: "المغرب"
        val cityNameAr = intent.getStringExtra("cityNameAr") ?: "الدار البيضاء"
        val time24h = intent.getStringExtra("time24h") ?: ""
        val dateKey = intent.getStringExtra("dateKey") ?: ""

        if (PrayerScheduler.isPrayerConfirmed(context, dateKey, prayerId)) {
            PrayerScheduler.scheduleNextPrayers(context)
            pendingResult.finish()
            return
        }

        // Mark this prayer Adhan as triggered so imminent reschedules never drop next prayer or double-fire
        PrayerScheduler.markAdhanFired(context, dateKey, prayerId)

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

        // Repeat Reminder Mode (Strict Lock OFF): never lock screen; send actionable notification & repeat every N minutes
        if (settings.reminderMode == "repeat_reminder") {
            try {
                context.stopService(Intent(context, PrayerOverlayService::class.java))
                context.sendBroadcast(
                    Intent(PrayerOverlayService.ACTION_DISMISS_LOCK_ACTIVITY)
                        .setPackage(context.packageName)
                )
            } catch (_: Exception) {
            }

            postRepeatPrayerNotification(
                context = context,
                prayerId = prayerId,
                prayerNameAr = prayerNameAr,
                cityNameAr = cityNameAr,
                time24h = time24h,
                dateKey = dateKey,
                title = "حان الآن موعد صلاة $prayerNameAr",
                body = "حيّ على الصلاة، حيّ على الفلاح ($time24h) — سيُعاد تذكيرك كل ${settings.repeatReminderMinutes} ${if (settings.repeatReminderMinutes in 3..10) "دقائق" else "دقيقة"} حتى تؤكد «صلّيت ✓»."
            )
            PrayerScheduler.scheduleRepeatReminder(
                context = context,
                prayerId = prayerId,
                prayerNameAr = prayerNameAr,
                cityNameAr = cityNameAr,
                time24h = time24h,
                dateKey = dateKey,
                intervalMinutes = settings.repeatReminderMinutes,
                repeatCount = 1
            )
            PrayerScheduler.scheduleNextPrayers(context)
            pendingResult.finish()
            return
        }

        // Strict Lock Mode: Persist prayer into pending lock queue immediately (preserving any unconfirmed previous prayer)
        PrayerScheduler.enqueuePendingLock(
            context = context,
            dateKey = dateKey,
            prayerId = prayerId,
            prayerNameAr = prayerNameAr,
            time24h = time24h,
            triggeredAt = System.currentTimeMillis()
        )

        // Keep CPU awake across BroadcastReceiver -> ForegroundService startup without waking screen prematurely before FullScreenIntent
        var wakeLock: PowerManager.WakeLock? = null
        try {
            val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
            wakeLock = pm?.newWakeLock(
                PowerManager.PARTIAL_WAKE_LOCK,
                "SalatApp:AdhanCpuWakeLock"
            )?.apply {
                setReferenceCounted(false)
                acquire(25_000L)
            }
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
                    wakeLock.release()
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
        val largeIcon = SalatApplication.decodeRoundedLargeIcon(context)
        val title = "حان الآن موعد صلاة $prayerNameAr"
        val body = "حيّ على الصلاة، حيّ على الفلاح · $cityNameAr ($time24h)\nاضغط لفتح شاشة الأذان وتأكيد الصلاة."
        val notification = NotificationCompat.Builder(context, SalatApplication.CHANNEL_ADHAN)
            .setSmallIcon(R.drawable.ic_stat_salat)
            .setLargeIcon(largeIcon)
            .setColor(SalatApplication.NOTIFICATION_GOLD_COLOR)
            .setSubText("مواقيت الصلاة · $cityNameAr")
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(
                NotificationCompat.BigTextStyle()
                    .setBigContentTitle(title)
                    .setSummaryText("صلاتك · نداء الأذان")
                    .bigText(body)
            )
            .setWhen(System.currentTimeMillis())
            .setShowWhen(true)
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

    private fun postRepeatPrayerNotification(
        context: Context,
        prayerId: String,
        prayerNameAr: String,
        cityNameAr: String,
        time24h: String,
        dateKey: String,
        title: String,
        body: String
    ) {
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager ?: return
        val launchIntent = Intent(context, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        val contentIntent = PendingIntent.getActivity(
            context,
            REPEAT_NOTIFICATION_ID,
            launchIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val confirmIntent = Intent(context, PrayerAlarmReceiver::class.java).apply {
            action = ACTION_CONFIRM_REPEAT_PRAYER
            putExtra("prayerId", prayerId)
            putExtra("prayerNameAr", prayerNameAr)
            putExtra("dateKey", dateKey)
        }
        val confirmPendingIntent = PendingIntent.getBroadcast(
            context,
            5201,
            confirmIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        val largeIcon = SalatApplication.decodeRoundedLargeIcon(context)
        val sub = listOf(cityNameAr, time24h).filter { it.isNotBlank() }.joinToString(" · ")

        val notification = NotificationCompat.Builder(context, SalatApplication.CHANNEL_REMINDERS)
            .setSmallIcon(R.drawable.ic_stat_salat)
            .setLargeIcon(largeIcon)
            .setColor(SalatApplication.NOTIFICATION_GOLD_COLOR)
            .setSubText(if (sub.isNotBlank()) sub else "تذكير الصلاة")
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(
                NotificationCompat.BigTextStyle()
                    .setBigContentTitle(title)
                    .setSummaryText("صلاتك · متابعة الصلاة")
                    .bigText(body)
            )
            .setWhen(System.currentTimeMillis())
            .setShowWhen(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(contentIntent)
            .addAction(0, "صلّيت بحمد الله ✓", confirmPendingIntent)
            .addAction(0, "فتح صلاتك", contentIntent)
            .build()

        nm.notify(REPEAT_NOTIFICATION_ID, notification)
    }

    private fun postReminderNotification(
        context: Context,
        notificationId: Int,
        subText: String,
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

        val largeIcon = SalatApplication.decodeRoundedLargeIcon(context)

        val notification = NotificationCompat.Builder(context, SalatApplication.CHANNEL_REMINDERS)
            .setSmallIcon(R.drawable.ic_stat_salat)
            .setLargeIcon(largeIcon)
            .setColor(SalatApplication.NOTIFICATION_GOLD_COLOR)
            .setSubText(subText)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(
                NotificationCompat.BigTextStyle()
                    .setBigContentTitle(title)
                    .setSummaryText("صلاتك · $subText")
                    .bigText(body)
            )
            .setWhen(System.currentTimeMillis())
            .setShowWhen(true)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .setContentIntent(contentIntent)
            .build()

        nm.notify(notificationId, notification)
    }
}
