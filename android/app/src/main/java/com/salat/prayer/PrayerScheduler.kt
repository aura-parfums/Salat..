package com.salat.prayer

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import com.batoulapps.adhan.CalculationMethod
import com.batoulapps.adhan.CalculationParameters
import com.batoulapps.adhan.Coordinates
import com.batoulapps.adhan.Madhab
import com.batoulapps.adhan.PrayerTimes
import com.batoulapps.adhan.data.DateComponents
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

data class ScheduledPrayer(
    val id: String,
    val nameAr: String,
    val triggerAtMs: Long,
    val time24h: String,
    val dateKey: String
)

data class SalatNativeSettings(
    val adhanVoiceId: String = "default",
    val fadeInMode: String = "fajr",
    val preAdhanMinutes: Int = 10,
    val lastThirdNightEnabled: Boolean = false,
    val fridayRemindersEnabled: Boolean = true,
    val autoDndEnabled: Boolean = false,
    val autoDndMinutes: Int = 15
)

data class PrayerWidgetSnapshot(
    val cityNameAr: String,
    val nextPrayerNameAr: String,
    val nextPrayerTime24h: String,
    val remainingText: String,
    val progressPercent: Int
)

object PrayerScheduler {

    private const val PREFS_NAME = "salat_native_prefs"
    private const val KEY_CITY_JSON = "city_json"
    private const val KEY_SETTINGS_JSON = "settings_json"
    private const val KEY_SYNCED_SCHEDULE_JSON = "synced_schedule_json"
    private const val KEY_CONFIRMED_KEYS = "confirmed_keys"
    private const val KEY_PENDING_CONFIRM_SYNC = "pending_confirm_sync"
    private const val KEY_PREV_DND_FILTER = "prev_dnd_filter"

    fun saveCityJson(context: Context, cityJson: String) {
        if (cityJson.isBlank() || cityJson == "null") return
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_CITY_JSON, cityJson)
            .apply()
        scheduleNextPrayers(context)
    }

    fun saveSettingsJson(context: Context, settingsJson: String) {
        if (settingsJson.isBlank() || settingsJson == "null") return
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_SETTINGS_JSON, settingsJson)
            .apply()
        scheduleNextPrayers(context)
    }

    fun saveSyncedScheduleJson(context: Context, scheduleJson: String) {
        if (scheduleJson.isBlank() || scheduleJson == "null") return
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_SYNCED_SCHEDULE_JSON, scheduleJson)
            .apply()
        scheduleNextPrayers(context)
    }

    fun getSettings(context: Context): SalatNativeSettings {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_SETTINGS_JSON, null) ?: return SalatNativeSettings()
        return try {
            val obj = JSONObject(raw)
            SalatNativeSettings(
                adhanVoiceId = obj.optString("adhanVoiceId", "default"),
                fadeInMode = obj.optString("fadeInMode", "fajr"),
                preAdhanMinutes = obj.optInt("preAdhanMinutes", 10),
                lastThirdNightEnabled = obj.optBoolean("lastThirdNightEnabled", false),
                fridayRemindersEnabled = obj.optBoolean("fridayRemindersEnabled", true),
                autoDndEnabled = obj.optBoolean("autoDndEnabled", false),
                autoDndMinutes = obj.optInt("autoDndMinutes", 15).let { if (it == 20) 20 else 15 }
            )
        } catch (_: Exception) {
            SalatNativeSettings()
        }
    }

    fun savePrevDndFilterIfUnset(context: Context, currentFilter: Int) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (!prefs.contains(KEY_PREV_DND_FILTER)) {
            prefs.edit().putInt(KEY_PREV_DND_FILTER, currentFilter).apply()
        }
    }

    fun consumePrevDndFilter(context: Context): Int? {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (!prefs.contains(KEY_PREV_DND_FILTER)) return null
        val filter = prefs.getInt(KEY_PREV_DND_FILTER, -1)
        prefs.edit().remove(KEY_PREV_DND_FILTER).apply()
        return if (filter >= 0) filter else null
    }

    fun syncConfirmedFromWeb(context: Context, completedJson: String) {
        if (completedJson.isBlank() || completedJson == "null") return
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_CONFIRMED_KEYS, completedJson)
            .apply()
    }

    fun markPrayerConfirmedNatively(context: Context, dateKey: String, prayerId: String) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_PENDING_CONFIRM_SYNC, "[]") ?: "[]"
        val arr = try {
            JSONArray(raw)
        } catch (_: Exception) {
            JSONArray()
        }
        val item = JSONObject().apply {
            put("dateKey", dateKey)
            put("prayerId", prayerId)
        }
        arr.put(item)
        prefs.edit().putString(KEY_PENDING_CONFIRM_SYNC, arr.toString()).apply()
    }

    fun consumePendingNativeConfirmations(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_PENDING_CONFIRM_SYNC, "[]") ?: "[]"
        if (raw != "[]") {
            prefs.edit().putString(KEY_PENDING_CONFIRM_SYNC, "[]").apply()
        }
        return raw
    }

    fun getCityInfo(context: Context): Triple<String, Double, Double> {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_CITY_JSON, null)
        if (!raw.isNullOrBlank()) {
            try {
                val obj = JSONObject(raw)
                val nameAr = obj.optString("nameAr", "الدار البيضاء")
                val lat = obj.optDouble("latitude", 33.5731)
                val lng = obj.optDouble("longitude", -7.5898)
                return Triple(nameAr, lat, lng)
            } catch (_: Exception) {
            }
        }
        return Triple("الدار البيضاء", 33.5731, -7.5898)
    }

    private fun getCityId(context: Context): String? {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_CITY_JSON, null) ?: return null
        return try {
            JSONObject(raw).optString("id", "").takeIf { it.isNotBlank() }
        } catch (_: Exception) {
            null
        }
    }

    private fun getSyncedPrayersMap(context: Context): Map<String, ScheduledPrayer> {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_SYNCED_SCHEDULE_JSON, null) ?: return emptyMap()
        return try {
            val obj = JSONObject(raw)
            val syncedCityId = obj.optString("cityId", "")
            val currentCityId = getCityId(context)
            if (currentCityId != null && syncedCityId.isNotBlank() && syncedCityId != currentCityId) {
                return emptyMap()
            }
            val arr = obj.optJSONArray("prayers") ?: return emptyMap()
            val map = LinkedHashMap<String, ScheduledPrayer>()
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                val id = item.optString("id", "")
                val nameAr = item.optString("nameAr", "")
                val triggerAtMs = item.optLong("triggerAtMs", 0L)
                val time24h = item.optString("time24h", "")
                val dateKey = item.optString("dateKey", "")
                if (id.isNotBlank() && triggerAtMs > 0L && dateKey.isNotBlank()) {
                    map["$dateKey-$id"] = ScheduledPrayer(id, nameAr, triggerAtMs, time24h, dateKey)
                }
            }
            map
        } catch (_: Exception) {
            emptyMap()
        }
    }

    private fun getMethodPreset(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_CITY_JSON, null) ?: return "morocco"
        return try {
            JSONObject(raw).optString("method", "morocco")
        } catch (_: Exception) {
            "morocco"
        }
    }

    private fun getTimeZoneId(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_CITY_JSON, null) ?: return "Africa/Casablanca"
        return try {
            JSONObject(raw).optString("timeZone", "Africa/Casablanca")
        } catch (_: Exception) {
            "Africa/Casablanca"
        }
    }

    private fun buildAdhanParams(preset: String): CalculationParameters {
        return when (preset) {
            "ummAlQura" -> CalculationMethod.UMM_AL_QURA.parameters
            "egyptian" -> CalculationMethod.EGYPTIAN.parameters
            "dubai" -> CalculationMethod.DUBAI.parameters
            "mwl" -> CalculationMethod.MUSLIM_WORLD_LEAGUE.parameters
            else -> CalculationMethod.MUSLIM_WORLD_LEAGUE.parameters.apply {
                fajrAngle = 19.0
                ishaAngle = 17.0
                madhab = Madhab.SHAFI
            }
        }
    }

    private fun prayerTimesForOffset(
        coordinates: Coordinates,
        params: CalculationParameters,
        tz: TimeZone,
        nowMs: Long,
        dayOffset: Int
    ): Pair<PrayerTimes, Calendar> {
        val cal = Calendar.getInstance(tz).apply {
            timeInMillis = nowMs
            add(Calendar.DAY_OF_YEAR, dayOffset)
        }
        val dc = DateComponents(
            cal.get(Calendar.YEAR),
            cal.get(Calendar.MONTH) + 1,
            cal.get(Calendar.DAY_OF_MONTH)
        )
        return PrayerTimes(coordinates, dc, params) to cal
    }

    private fun buildCombinedTimeline(context: Context, dayStart: Int, dayEnd: Int): List<ScheduledPrayer> {
        val (_, lat, lng) = getCityInfo(context)
        val preset = getMethodPreset(context)
        val tz = TimeZone.getTimeZone(getTimeZoneId(context))
        val coordinates = Coordinates(lat, lng)
        val params = buildAdhanParams(preset)
        val timeFmt = SimpleDateFormat("HH:mm", Locale.US).apply { timeZone = tz }
        val dateFmt = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply { timeZone = tz }
        val nowMs = System.currentTimeMillis()
        val syncedMap = getSyncedPrayersMap(context)

        val entries = mutableListOf<ScheduledPrayer>()
        for (dayOffset in dayStart..dayEnd) {
            val (pt, cal) = prayerTimesForOffset(coordinates, params, tz, nowMs, dayOffset)
            val dateKey = dateFmt.format(cal.time)
            listOf(
                Triple("fajr", "الفجر", pt.fajr),
                Triple("dhuhr", "الظهر", pt.dhuhr),
                Triple("asr", "العصر", pt.asr),
                Triple("maghrib", "المغرب", pt.maghrib),
                Triple("isha", "العشاء", pt.isha)
            ).forEach { (id, nameAr, date) ->
                val exactSynced = syncedMap["$dateKey-$id"]
                entries.add(
                    exactSynced ?: ScheduledPrayer(
                        id = id,
                        nameAr = nameAr,
                        triggerAtMs = date.time,
                        time24h = timeFmt.format(date),
                        dateKey = dateKey
                    )
                )
            }
        }
        return entries.sortedBy { it.triggerAtMs }
    }

    fun getNextPrayerSnapshot(context: Context): PrayerWidgetSnapshot {
        val (cityNameAr, _, _) = getCityInfo(context)
        val nowMs = System.currentTimeMillis()
        val sorted = buildCombinedTimeline(context, -1, 1)

        val next = sorted.firstOrNull { it.triggerAtMs > nowMs } ?: sorted.last()
        val prev = sorted.lastOrNull { it.triggerAtMs <= nowMs }

        val progress = if (prev != null && next.triggerAtMs > prev.triggerAtMs) {
            val span = (next.triggerAtMs - prev.triggerAtMs).toDouble()
            val elapsed = (nowMs - prev.triggerAtMs).toDouble()
            ((elapsed / span) * 100.0).toInt().coerceIn(4, 100)
        } else {
            50
        }

        val remainingMs = (next.triggerAtMs - nowMs).coerceAtLeast(0L)
        val totalMinutes = ((remainingMs + 30_000L) / 60_000L).toInt()
        val hours = totalMinutes / 60
        val mins = totalMinutes % 60
        val remainingText = when {
            remainingMs <= 45_000L -> "الآن"
            hours > 0 && mins > 0 -> "متبقي ${hours} س ${mins} د"
            hours > 0 -> "متبقي ${hours} س"
            else -> "متبقي ${mins} د"
        }

        return PrayerWidgetSnapshot(
            cityNameAr = cityNameAr,
            nextPrayerNameAr = next.nameAr,
            nextPrayerTime24h = next.time24h,
            remainingText = remainingText,
            progressPercent = progress
        )
    }

    fun computeUpcomingPrayers(context: Context): List<ScheduledPrayer> {
        val nowMs = System.currentTimeMillis()
        return buildCombinedTimeline(context, 0, 1)
            .filter { it.triggerAtMs > nowMs + 2000L }
    }

    fun scheduleNextPrayers(context: Context) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val (cityNameAr, lat, lng) = getCityInfo(context)
        val settings = getSettings(context)
        val upcoming = computeUpcomingPrayers(context).take(5)
        val nowMs = System.currentTimeMillis()

        // 1. Adhan Alarms (1000..1004) + Pre-Adhan Alerts (3000..3004)
        upcoming.forEachIndexed { index, prayer ->
            val shouldFadeIn =
                settings.fadeInMode == "all" ||
                    (settings.fadeInMode == "fajr" && prayer.id == "fajr")

            val adhanIntent = Intent(context, PrayerAlarmReceiver::class.java).apply {
                putExtra("alarmType", "adhan")
                putExtra("prayerId", prayer.id)
                putExtra("prayerNameAr", prayer.nameAr)
                putExtra("cityNameAr", cityNameAr)
                putExtra("time24h", prayer.time24h)
                putExtra("dateKey", prayer.dateKey)
                putExtra("voiceId", settings.adhanVoiceId)
                putExtra("fadeIn", shouldFadeIn)
            }
            scheduleExact(
                alarmManager = alarmManager,
                context = context,
                requestCode = 1000 + index,
                triggerAtMs = prayer.triggerAtMs,
                intent = adhanIntent,
                useAlarmClock = true
            )

            if (settings.preAdhanMinutes > 0) {
                val preTriggerAt = prayer.triggerAtMs - settings.preAdhanMinutes * 60_000L
                if (preTriggerAt > nowMs + 2000L) {
                    val preIntent = Intent(context, PrayerAlarmReceiver::class.java).apply {
                        putExtra("alarmType", "pre_adhan")
                        putExtra("prayerId", prayer.id)
                        putExtra("prayerNameAr", prayer.nameAr)
                        putExtra("cityNameAr", cityNameAr)
                        putExtra("time24h", prayer.time24h)
                        putExtra("leadMinutes", settings.preAdhanMinutes)
                        putExtra("prayerTriggerAtMs", prayer.triggerAtMs)
                    }
                    scheduleExact(
                        alarmManager = alarmManager,
                        context = context,
                        requestCode = 3000 + index,
                        triggerAtMs = preTriggerAt,
                        intent = preIntent,
                        useAlarmClock = false
                    )
                } else {
                    cancelAlarm(alarmManager, context, 3000 + index)
                }
            } else {
                cancelAlarm(alarmManager, context, 3000 + index)
            }
        }

        // 2. Last Third of Night Alert (4001) & Friday Reminders (4002, 4003)
        val preset = getMethodPreset(context)
        val tz = TimeZone.getTimeZone(getTimeZoneId(context))
        val coordinates = Coordinates(lat, lng)
        val params = buildAdhanParams(preset)

        if (settings.lastThirdNightEnabled) {
            var nextLastThirdMs: Long? = null
            for (offset in -1..0) {
                val (ptStart, _) = prayerTimesForOffset(coordinates, params, tz, nowMs, offset)
                val (ptEnd, _) = prayerTimesForOffset(coordinates, params, tz, nowMs, offset + 1)
                val nightStart = ptStart.maghrib.time
                val nightEnd = ptEnd.fajr.time
                if (nightEnd > nightStart) {
                    val candidate = nightStart + ((nightEnd - nightStart) * 2L / 3L)
                    if (candidate > nowMs + 2000L) {
                        nextLastThirdMs = candidate
                        break
                    }
                }
            }
            if (nextLastThirdMs != null) {
                val timeFmt = SimpleDateFormat("HH:mm", Locale.US).apply { timeZone = tz }
                val ltIntent = Intent(context, PrayerAlarmReceiver::class.java).apply {
                    putExtra("alarmType", "last_third")
                    putExtra("cityNameAr", cityNameAr)
                    putExtra("time24h", timeFmt.format(java.util.Date(nextLastThirdMs)))
                }
                scheduleExact(alarmManager, context, 4001, nextLastThirdMs, ltIntent, false)
            } else {
                cancelAlarm(alarmManager, context, 4001)
            }
        } else {
            cancelAlarm(alarmManager, context, 4001)
        }

        if (settings.fridayRemindersEnabled) {
            var kahfAt: Long? = null
            var duaAt: Long? = null
            for (offset in 0..7) {
                val (pt, cal) = prayerTimesForOffset(coordinates, params, tz, nowMs, offset)
                if (cal.get(Calendar.DAY_OF_WEEK) == Calendar.FRIDAY) {
                    val cKahf = pt.dhuhr.time - 2 * 60 * 60 * 1000L
                    val cDua = pt.maghrib.time - 45 * 60 * 1000L
                    if (kahfAt == null && cKahf > nowMs + 2000L) kahfAt = cKahf
                    if (duaAt == null && cDua > nowMs + 2000L) duaAt = cDua
                    if (kahfAt != null || duaAt != null) break
                }
            }
            if (kahfAt != null) {
                val kahfIntent = Intent(context, PrayerAlarmReceiver::class.java).apply {
                    putExtra("alarmType", "friday_kahf")
                    putExtra("cityNameAr", cityNameAr)
                }
                scheduleExact(alarmManager, context, 4002, kahfAt, kahfIntent, false)
            } else {
                cancelAlarm(alarmManager, context, 4002)
            }
            if (duaAt != null) {
                val duaIntent = Intent(context, PrayerAlarmReceiver::class.java).apply {
                    putExtra("alarmType", "friday_dua")
                    putExtra("cityNameAr", cityNameAr)
                }
                scheduleExact(alarmManager, context, 4003, duaAt, duaIntent, false)
            } else {
                cancelAlarm(alarmManager, context, 4003)
            }
        } else {
            cancelAlarm(alarmManager, context, 4002)
            cancelAlarm(alarmManager, context, 4003)
        }

        SalatCircularWidgetProvider.updateAllWidgets(context)
    }

    fun scheduleRestoreDnd(context: Context, durationMinutes: Int) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val restoreAtMs = System.currentTimeMillis() + durationMinutes.coerceIn(5, 45) * 60_000L
        val intent = Intent(context, PrayerAlarmReceiver::class.java).apply {
            putExtra("alarmType", "restore_dnd")
        }
        scheduleExact(alarmManager, context, 4500, restoreAtMs, intent, false)
    }

    private fun scheduleExact(
        alarmManager: AlarmManager,
        context: Context,
        requestCode: Int,
        triggerAtMs: Long,
        intent: Intent,
        useAlarmClock: Boolean
    ) {
        val pendingIntent = PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )

        try {
            if (useAlarmClock) {
                val launchIntent = PendingIntent.getActivity(
                    context,
                    2000 + (requestCode % 100),
                    Intent(context, MainActivity::class.java),
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
                )
                alarmManager.setAlarmClock(
                    AlarmManager.AlarmClockInfo(triggerAtMs, launchIntent),
                    pendingIntent
                )
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && !alarmManager.canScheduleExactAlarms()) {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pendingIntent)
            } else {
                alarmManager.setExactAndAllowWhileIdle(
                    AlarmManager.RTC_WAKEUP,
                    triggerAtMs,
                    pendingIntent
                )
            }
        } catch (_: SecurityException) {
            try {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pendingIntent)
            } catch (_: Exception) {
            }
        }
    }

    private fun cancelAlarm(alarmManager: AlarmManager, context: Context, requestCode: Int) {
        val intent = Intent(context, PrayerAlarmReceiver::class.java)
        val pendingIntent = PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE
        ) ?: return
        alarmManager.cancel(pendingIntent)
        pendingIntent.cancel()
    }
}
