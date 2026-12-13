package com.salat.prayer

import android.app.AlarmManager
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.icu.util.ULocale
import android.net.Uri
import android.os.Build
import android.os.PowerManager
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
    val autoDndMinutes: Int = 15,
    val reminderMode: String = "app_blocker",
    val repeatReminderMinutes: Int = 10,
    val sunnahFastingEnabled: Boolean = true
)

data class PrayerWidgetSnapshot(
    val cityNameAr: String,
    val nextPrayerNameAr: String,
    val nextPrayerTime24h: String,
    val remainingText: String,
    val progressPercent: Int
)

data class PendingLockItem(
    val key: String,
    val dateKey: String,
    val prayerId: String,
    val prayerNameAr: String,
    val time24h: String,
    val triggeredAt: Long
)

object PrayerScheduler {

    private const val PREFS_NAME = "salat_native_prefs"
    private const val KEY_CITY_JSON = "city_json"
    private const val KEY_SETTINGS_JSON = "settings_json"
    private const val KEY_SYNCED_SCHEDULE_JSON = "synced_schedule_json"
    private const val KEY_CONFIRMED_KEYS = "confirmed_keys"
    private const val KEY_NATIVE_CONFIRMED_SET = "native_confirmed_set"
    private const val KEY_ACTIVE_REPEAT_KEY = "active_repeat_key"
    private const val KEY_PENDING_CONFIRM_SYNC = "pending_confirm_sync"
    private const val KEY_PENDING_LOCKS_JSON = "pending_locks_json"
    private const val KEY_FIRED_ADHAN_KEYS = "fired_adhan_keys"
    private const val KEY_PREV_DND_FILTER = "prev_dnd_filter"
    private const val KEY_DIAG_LAST_EVENT = "diag_last_event"
    private const val KEY_DIAG_LAST_EVENT_MS = "diag_last_event_ms"
    private const val KEY_DIAG_LAST_ERROR = "diag_last_error"
    private const val KEY_DIAG_LAST_ALARM_PRAYER = "diag_last_alarm_prayer"
    private const val KEY_DIAG_LAST_ALARM_MS = "diag_last_alarm_ms"
    private const val REPEAT_REQUEST_CODE = 5100
    private const val STRICT_WATCHDOG_REQUEST_CODE = 5300
    private const val TEST_ADHAN_REQUEST_CODE = 1099
    private const val STRICT_WATCHDOG_INTERVAL_MS = 4 * 60_000L

    fun recordDiagnosticEvent(
        context: Context,
        event: String,
        prayerLabel: String? = null,
        errorDetail: String? = null
    ) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val editor = prefs.edit()
            .putString(KEY_DIAG_LAST_EVENT, event)
            .putLong(KEY_DIAG_LAST_EVENT_MS, System.currentTimeMillis())
        if (!prayerLabel.isNullOrBlank()) {
            editor.putString(KEY_DIAG_LAST_ALARM_PRAYER, prayerLabel)
                .putLong(KEY_DIAG_LAST_ALARM_MS, System.currentTimeMillis())
        }
        if (errorDetail != null) {
            editor.putString(KEY_DIAG_LAST_ERROR, errorDetail)
        }
        editor.apply()
    }

    fun getDiagnosticsJson(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val am = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
        val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
        val pm = context.getSystemService(Context.POWER_SERVICE) as? PowerManager
        val channelImportance = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            nm?.getNotificationChannel(SalatApplication.CHANNEL_ADHAN)?.importance ?: -1
        } else {
            4
        }
        return JSONObject().apply {
            put("manufacturer", Build.MANUFACTURER ?: "")
            put("model", Build.MODEL ?: "")
            put("sdkInt", Build.VERSION.SDK_INT)
            put(
                "exactAlarmAllowed",
                Build.VERSION.SDK_INT < Build.VERSION_CODES.S || am?.canScheduleExactAlarms() == true
            )
            put(
                "fullScreenIntentAllowed",
                Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE ||
                    nm?.canUseFullScreenIntent() == true
            )
            put(
                "overlayAllowed",
                Build.VERSION.SDK_INT < Build.VERSION_CODES.M ||
                    android.provider.Settings.canDrawOverlays(context)
            )
            put(
                "batteryExempt",
                Build.VERSION.SDK_INT < Build.VERSION_CODES.M ||
                    pm?.isIgnoringBatteryOptimizations(context.packageName) == true
            )
            put("adhanChannelImportance", channelImportance)
            put("reminderMode", getSettings(context).reminderMode)
            put("usageStatsAllowed", AppBlockerGuard.hasUsageStatsAccess(context))
            put("accessibilityBlockerAllowed", AppBlockerGuard.isAccessibilityBlockerEnabled(context))
            put("pendingLocksCount", getPendingLocks(context).size)
            put("lastEvent", prefs.getString(KEY_DIAG_LAST_EVENT, "") ?: "")
            put("lastEventMs", prefs.getLong(KEY_DIAG_LAST_EVENT_MS, 0L))
            put("lastAlarmPrayer", prefs.getString(KEY_DIAG_LAST_ALARM_PRAYER, "") ?: "")
            put("lastAlarmMs", prefs.getLong(KEY_DIAG_LAST_ALARM_MS, 0L))
            put("lastError", prefs.getString(KEY_DIAG_LAST_ERROR, "") ?: "")
        }.toString()
    }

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
                autoDndMinutes = obj.optInt("autoDndMinutes", 15).let { if (it == 20) 20 else 15 },
                reminderMode = obj.optString("reminderMode", "app_blocker").let {
                    when (it) {
                        "strict_lock" -> "strict_lock"
                        "repeat_reminder" -> "repeat_reminder"
                        else -> "app_blocker"
                    }
                },
                repeatReminderMinutes = obj.optInt("repeatReminderMinutes", 10).let {
                    if (it == 5 || it == 10 || it == 15 || it == 20 || it == 30) it else 10
                },
                sunnahFastingEnabled = obj.optBoolean("sunnahFastingEnabled", true)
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

    private fun prayerOrderIndex(prayerId: String): Int {
        return when (prayerId) {
            "fajr" -> 0
            "sunrise" -> 1
            "dhuhr" -> 2
            "asr" -> 3
            "maghrib" -> 4
            "isha" -> 5
            else -> 6
        }
    }

    fun markAdhanFired(context: Context, dateKey: String, prayerId: String) {
        if (dateKey.isBlank() || prayerId.isBlank()) return
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val existing = prefs.getStringSet(KEY_FIRED_ADHAN_KEYS, emptySet()) ?: emptySet()
        val updated = existing.toMutableSet()
        updated.add("$dateKey-$prayerId")
        val finalSet = if (updated.size > 40) updated.toList().takeLast(40).toSet() else updated
        prefs.edit().putStringSet(KEY_FIRED_ADHAN_KEYS, finalSet).apply()
    }

    fun isAdhanFired(context: Context, dateKey: String, prayerId: String): Boolean {
        if (dateKey.isBlank() || prayerId.isBlank()) return false
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val existing = prefs.getStringSet(KEY_FIRED_ADHAN_KEYS, null) ?: return false
        return existing.contains("$dateKey-$prayerId")
    }

    private fun sortAndFilterPendingLocks(
        context: Context,
        items: List<PendingLockItem>
    ): List<PendingLockItem> {
        val nowMs = System.currentTimeMillis()
        val deduped = LinkedHashMap<String, PendingLockItem>()
        for (item in items) {
            if (item.dateKey.isBlank() || item.prayerId.isBlank()) continue
            if (item.dateKey == "test-preview" && nowMs - item.triggeredAt > 10 * 60_000L) continue
            if (item.dateKey != "test-preview" && isPrayerConfirmed(context, item.dateKey, item.prayerId)) continue
            val k = "${item.dateKey}-${item.prayerId}"
            if (!deduped.containsKey(k)) {
                deduped[k] = item.copy(key = k)
            }
        }
        return deduped.values.sortedWith(
            compareBy<PendingLockItem>({ it.dateKey }, { prayerOrderIndex(it.prayerId) })
        )
    }

    private fun savePendingLocks(context: Context, items: List<PendingLockItem>) {
        val arr = JSONArray()
        for (item in items) {
            arr.put(
                JSONObject().apply {
                    put("key", item.key)
                    put("dateKey", item.dateKey)
                    put("prayerId", item.prayerId)
                    put("prayerNameAr", item.prayerNameAr)
                    put("time24h", item.time24h)
                    put("triggeredAt", item.triggeredAt)
                }
            )
        }
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_PENDING_LOCKS_JSON, arr.toString())
            .apply()
        reconcileStrictLockWatchdog(context, items)
    }

    fun getPendingLocks(context: Context): List<PendingLockItem> {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_PENDING_LOCKS_JSON, null) ?: return emptyList()
        return try {
            val arr = JSONArray(raw)
            val list = mutableListOf<PendingLockItem>()
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val dateKey = obj.optString("dateKey", "")
                val prayerId = obj.optString("prayerId", "")
                val prayerNameAr = obj.optString("prayerNameAr", "")
                val time24h = obj.optString("time24h", "")
                val triggeredAt = obj.optLong("triggeredAt", System.currentTimeMillis())
                val key = obj.optString("key", "$dateKey-$prayerId")
                if (dateKey.isNotBlank() && prayerId.isNotBlank()) {
                    list.add(
                        PendingLockItem(
                            key = key,
                            dateKey = dateKey,
                            prayerId = prayerId,
                            prayerNameAr = prayerNameAr.ifBlank { "الصلاة" },
                            time24h = time24h,
                            triggeredAt = triggeredAt
                        )
                    )
                }
            }
            val cleaned = sortAndFilterPendingLocks(context, list)
            if (cleaned.size != list.size) {
                savePendingLocks(context, cleaned)
            }
            cleaned
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun getPendingLocksJson(context: Context): String {
        val locks = getPendingLocks(context)
        val arr = JSONArray()
        for (item in locks) {
            arr.put(
                JSONObject().apply {
                    put("key", item.key)
                    put("dateKey", item.dateKey)
                    put("prayerId", item.prayerId)
                    put("prayerNameAr", item.prayerNameAr)
                    put("time24h", item.time24h)
                    put("triggeredAt", item.triggeredAt)
                }
            )
        }
        return arr.toString()
    }

    fun enqueuePendingLock(
        context: Context,
        dateKey: String,
        prayerId: String,
        prayerNameAr: String,
        time24h: String,
        triggeredAt: Long = System.currentTimeMillis()
    ): List<PendingLockItem> {
        if (dateKey.isBlank() || prayerId.isBlank()) return getPendingLocks(context)
        val current = getPendingLocks(context).toMutableList()
        val key = "$dateKey-$prayerId"
        if (current.none { it.key == key } && !isPrayerConfirmed(context, dateKey, prayerId)) {
            current.add(
                PendingLockItem(
                    key = key,
                    dateKey = dateKey,
                    prayerId = prayerId,
                    prayerNameAr = prayerNameAr.ifBlank { "الصلاة" },
                    time24h = time24h,
                    triggeredAt = triggeredAt
                )
            )
        }
        val sorted = sortAndFilterPendingLocks(context, current)
        savePendingLocks(context, sorted)
        return sorted
    }

    fun removePendingLock(context: Context, dateKey: String, prayerId: String): List<PendingLockItem> {
        val targetKey = "$dateKey-$prayerId"
        val current = getPendingLocks(context).filterNot { it.key == targetKey }
        val sorted = sortAndFilterPendingLocks(context, current)
        savePendingLocks(context, sorted)
        return sorted
    }

    fun syncPendingLocksFromWeb(context: Context, locksJson: String) {
        if (locksJson.isBlank() || locksJson == "null") return
        try {
            val arr = JSONArray(locksJson)
            val incoming = mutableListOf<PendingLockItem>()
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val dateKey = obj.optString("dateKey", "")
                val prayerId = obj.optString("prayerId", "")
                val prayerNameAr = obj.optString("prayerNameAr", "")
                val time24h = obj.optString("time24h", "")
                val triggeredAt = obj.optLong("triggeredAt", System.currentTimeMillis())
                if (dateKey.isNotBlank() && prayerId.isNotBlank()) {
                    incoming.add(
                        PendingLockItem(
                            key = "$dateKey-$prayerId",
                            dateKey = dateKey,
                            prayerId = prayerId,
                            prayerNameAr = prayerNameAr.ifBlank { "الصلاة" },
                            time24h = time24h,
                            triggeredAt = triggeredAt
                        )
                    )
                }
            }
            val cleaned = sortAndFilterPendingLocks(context, incoming)
            savePendingLocks(context, cleaned)
        } catch (_: Exception) {
        }
    }

    fun syncConfirmedFromWeb(context: Context, completedJson: String) {
        if (completedJson.isBlank() || completedJson == "null") return
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit()
            .putString(KEY_CONFIRMED_KEYS, completedJson)
            .apply()

        // Prune any pending locks that are now confirmed from web
        val currentLocks = getPendingLocks(context)
        savePendingLocks(context, currentLocks)

        val activeRepeatKey = prefs.getString(KEY_ACTIVE_REPEAT_KEY, null) ?: return
        val splitIndex = activeRepeatKey.lastIndexOf('-')
        if (splitIndex > 0 && splitIndex < activeRepeatKey.length - 1) {
            val dateKey = activeRepeatKey.substring(0, splitIndex)
            val prayerId = activeRepeatKey.substring(splitIndex + 1)
            if (isPrayerConfirmed(context, dateKey, prayerId)) {
                cancelRepeatReminder(context)
            }
        }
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

        val existingSet = prefs.getStringSet(KEY_NATIVE_CONFIRMED_SET, emptySet()) ?: emptySet()
        val updatedSet = existingSet.toMutableSet()
        if (dateKey.isNotBlank() && prayerId.isNotBlank()) {
            updatedSet.add("$dateKey-$prayerId")
        }
        if (updatedSet.size > 50) {
            val trimmed = updatedSet.toList().takeLast(50).toSet()
            updatedSet.clear()
            updatedSet.addAll(trimmed)
        }

        prefs.edit()
            .putString(KEY_PENDING_CONFIRM_SYNC, arr.toString())
            .putStringSet(KEY_NATIVE_CONFIRMED_SET, updatedSet)
            .apply()

        removePendingLock(context, dateKey, prayerId)

        val activeRepeatKey = prefs.getString(KEY_ACTIVE_REPEAT_KEY, null)
        if (activeRepeatKey == "$dateKey-$prayerId") {
            cancelRepeatReminder(context)
        }
    }

    fun isPrayerConfirmed(context: Context, dateKey: String, prayerId: String): Boolean {
        if (dateKey.isBlank() || prayerId.isBlank()) return false
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val nativeSet = prefs.getStringSet(KEY_NATIVE_CONFIRMED_SET, null)
        if (nativeSet != null && nativeSet.contains("$dateKey-$prayerId")) {
            return true
        }
        val raw = prefs.getString(KEY_CONFIRMED_KEYS, null) ?: return false
        return try {
            val root = JSONObject(raw)
            root.optJSONObject(dateKey)?.optBoolean(prayerId, false) == true
        } catch (_: Exception) {
            false
        }
    }

    fun scheduleRepeatReminder(
        context: Context,
        prayerId: String,
        prayerNameAr: String,
        cityNameAr: String,
        time24h: String,
        dateKey: String,
        intervalMinutes: Int,
        repeatCount: Int
    ) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (dateKey.isNotBlank() && prayerId.isNotBlank()) {
            prefs.edit().putString(KEY_ACTIVE_REPEAT_KEY, "$dateKey-$prayerId").apply()
        }
        val safeMins = intervalMinutes.coerceIn(5, 30)
        val triggerAtMs = System.currentTimeMillis() + safeMins * 60_000L
        val repeatIntent = Intent(context, PrayerAlarmReceiver::class.java).apply {
            putExtra("alarmType", "repeat_reminder")
            putExtra("prayerId", prayerId)
            putExtra("prayerNameAr", prayerNameAr)
            putExtra("cityNameAr", cityNameAr)
            putExtra("time24h", time24h)
            putExtra("dateKey", dateKey)
            putExtra("repeatCount", repeatCount)
        }
        scheduleExact(alarmManager, context, REPEAT_REQUEST_CODE, triggerAtMs, repeatIntent, false)
    }

    fun cancelRepeatReminder(context: Context) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager
        if (alarmManager != null) {
            cancelAlarm(alarmManager, context, REPEAT_REQUEST_CODE)
        }
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .remove(KEY_ACTIVE_REPEAT_KEY)
            .apply()
        try {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            nm?.cancel(PrayerAlarmReceiver.REPEAT_NOTIFICATION_ID)
        } catch (_: Exception) {
        }
    }

    fun scheduleStrictLockWatchdog(context: Context) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val triggerAtMs = System.currentTimeMillis() + STRICT_WATCHDOG_INTERVAL_MS
        val watchdogIntent = Intent(context, PrayerAlarmReceiver::class.java).apply {
            putExtra("alarmType", "strict_lock_watchdog")
        }
        scheduleExact(alarmManager, context, STRICT_WATCHDOG_REQUEST_CODE, triggerAtMs, watchdogIntent, false)
    }

    fun cancelStrictLockWatchdog(context: Context) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        cancelAlarm(alarmManager, context, STRICT_WATCHDOG_REQUEST_CODE)
    }

    fun reconcileStrictLockWatchdog(
        context: Context,
        locksOverride: List<PendingLockItem>? = null
    ) {
        val settings = getSettings(context)
        val locks = locksOverride ?: getPendingLocks(context)
        val needsLockOrBlocker =
            settings.reminderMode == "strict_lock" || settings.reminderMode == "app_blocker"
        if (needsLockOrBlocker && locks.isNotEmpty()) {
            scheduleStrictLockWatchdog(context)
        } else {
            cancelStrictLockWatchdog(context)
        }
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
            hours > 0 && mins > 0 -> "متبقٍّ ${hours} س ${mins} د"
            hours > 0 -> "متبقٍّ ${hours} س"
            else -> "متبقٍّ ${mins} د"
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
        return buildCombinedTimeline(context, 0, 2)
            .filter {
                it.triggerAtMs > nowMs - 20_000L &&
                    !isPrayerConfirmed(context, it.dateKey, it.id) &&
                    !isAdhanFired(context, it.dateKey, it.id)
            }
    }

    fun scheduleNextPrayers(context: Context) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val (cityNameAr, lat, lng) = getCityInfo(context)
        val settings = getSettings(context)
        val upcoming = computeUpcomingPrayers(context).take(10)
        val nowMs = System.currentTimeMillis()

        // 1. Adhan Alarms (1000..1009) + Pre-Adhan Alerts (3000..3009)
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
            val safeTriggerAtMs = maxOf(prayer.triggerAtMs, nowMs + 250L)
            scheduleExact(
                alarmManager = alarmManager,
                context = context,
                requestCode = 1000 + index,
                triggerAtMs = safeTriggerAtMs,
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

        for (unusedIndex in upcoming.size until 10) {
            cancelAlarm(alarmManager, context, 1000 + unusedIndex)
            cancelAlarm(alarmManager, context, 3000 + unusedIndex)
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

        // 3. Sunnah Fasting Reminders (4004 = eve after Isha, 4005 = pre-Fajr suhoor)
        if (settings.sunnahFastingEnabled) {
            var fastingEveAt: Long? = null
            var fastingEveLabel = ""
            var fastingSuhoorAt: Long? = null
            var fastingSuhoorLabel = ""

            for (offset in 0..14) {
                val (pt, _) = prayerTimesForOffset(coordinates, params, tz, nowMs, offset)
                if (fastingEveAt == null) {
                    val (isTomorrowFast, tomorrowLabel) = isSunnahFastingDay(tz, nowMs, offset + 1)
                    if (isTomorrowFast) {
                        val candidateEve = pt.isha.time + 20 * 60_000L
                        if (candidateEve > nowMs + 2000L) {
                            fastingEveAt = candidateEve
                            fastingEveLabel = tomorrowLabel
                        }
                    }
                }
                if (fastingSuhoorAt == null) {
                    val (isTodayFast, todayLabel) = isSunnahFastingDay(tz, nowMs, offset)
                    if (isTodayFast) {
                        val candidateSuhoor = pt.fajr.time - 40 * 60_000L
                        if (candidateSuhoor > nowMs + 2000L) {
                            fastingSuhoorAt = candidateSuhoor
                            fastingSuhoorLabel = todayLabel
                        }
                    }
                }
                if (fastingEveAt != null && fastingSuhoorAt != null) break
            }

            if (fastingEveAt != null) {
                val eveIntent = Intent(context, PrayerAlarmReceiver::class.java).apply {
                    putExtra("alarmType", "fasting_eve")
                    putExtra("labelAr", fastingEveLabel)
                    putExtra("cityNameAr", cityNameAr)
                }
                scheduleExact(alarmManager, context, 4004, fastingEveAt, eveIntent, false)
            } else {
                cancelAlarm(alarmManager, context, 4004)
            }

            if (fastingSuhoorAt != null) {
                val suhoorIntent = Intent(context, PrayerAlarmReceiver::class.java).apply {
                    putExtra("alarmType", "fasting_suhoor")
                    putExtra("labelAr", fastingSuhoorLabel)
                    putExtra("cityNameAr", cityNameAr)
                }
                scheduleExact(alarmManager, context, 4005, fastingSuhoorAt, suhoorIntent, false)
            } else {
                cancelAlarm(alarmManager, context, 4005)
            }
        } else {
            cancelAlarm(alarmManager, context, 4004)
            cancelAlarm(alarmManager, context, 4005)
        }

        // 4. Daily rolling maintenance alarm (4900) so future prayers never run out even offline
        val nextRescheduleCal = Calendar.getInstance(tz).apply {
            timeInMillis = nowMs
            add(Calendar.DAY_OF_YEAR, 1)
            set(Calendar.HOUR_OF_DAY, 0)
            set(Calendar.MINUTE, 10)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
        }
        val rescheduleIntent = Intent(context, PrayerAlarmReceiver::class.java).apply {
            putExtra("alarmType", "reschedule_tick")
        }
        scheduleExact(alarmManager, context, 4900, nextRescheduleCal.timeInMillis, rescheduleIntent, false)

        reconcileStrictLockWatchdog(context)
        SalatCircularWidgetProvider.updateAllWidgets(context)
    }

    private fun isSunnahFastingDay(tz: TimeZone, nowMs: Long, dayOffset: Int): Pair<Boolean, String> {
        val gregCal = Calendar.getInstance(tz).apply {
            timeInMillis = nowMs
            add(Calendar.DAY_OF_YEAR, dayOffset)
        }
        val dow = gregCal.get(Calendar.DAY_OF_WEEK)
        val isMon = dow == Calendar.MONDAY
        val isThu = dow == Calendar.THURSDAY

        val isWhiteDay: Boolean
        val hijriDay: Int
        try {
            val icuTz = android.icu.util.TimeZone.getTimeZone(tz.id)
            val hijriCal = android.icu.util.Calendar.getInstance(
                icuTz,
                ULocale("en@calendar=islamic-umalqura")
            ).apply {
                timeInMillis = gregCal.timeInMillis
            }
            hijriDay = hijriCal.get(android.icu.util.Calendar.DAY_OF_MONTH)
            isWhiteDay = hijriDay in 13..15
        } catch (_: Exception) {
            return (isMon || isThu) to if (isMon) "صيام الاثنين" else if (isThu) "صيام الخميس" else ""
        }

        if (!isMon && !isThu && !isWhiteDay) {
            return false to ""
        }
        val parts = mutableListOf<String>()
        if (isMon) parts.add("الاثنين")
        if (isThu) parts.add("الخميس")
        if (isWhiteDay) parts.add("الأيام البيض ($hijriDay هـ)")
        return true to "صيام ${parts.joinToString(" و")}"
    }

    fun scheduleRestoreDnd(context: Context, durationMinutes: Int) {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return
        val restoreAtMs = System.currentTimeMillis() + durationMinutes.coerceIn(5, 45) * 60_000L
        val intent = Intent(context, PrayerAlarmReceiver::class.java).apply {
            putExtra("alarmType", "restore_dnd")
        }
        scheduleExact(alarmManager, context, 4500, restoreAtMs, intent, false)
    }

    fun scheduleTestPrayerAlarm(context: Context, delaySeconds: Int = 5): Boolean {
        val alarmManager = context.getSystemService(Context.ALARM_SERVICE) as? AlarmManager ?: return false
        val safeDelaySec = delaySeconds.coerceIn(3, 60)
        val triggerAtMs = System.currentTimeMillis() + safeDelaySec * 1000L
        val (cityNameAr, _, _) = getCityInfo(context)
        val settings = getSettings(context)
        val tz = TimeZone.getTimeZone(getTimeZoneId(context))
        val timeFmt = SimpleDateFormat("HH:mm", Locale.US).apply { timeZone = tz }

        val testIntent = Intent(context, PrayerAlarmReceiver::class.java).apply {
            putExtra("alarmType", "adhan")
            putExtra("prayerId", "maghrib")
            putExtra("prayerNameAr", "المغرب (تجربة)")
            putExtra("cityNameAr", cityNameAr)
            putExtra("time24h", timeFmt.format(java.util.Date(triggerAtMs)))
            putExtra("dateKey", "test-preview")
            putExtra("voiceId", settings.adhanVoiceId)
            putExtra("fadeIn", false)
            putExtra("isTest", true)
        }
        scheduleExact(
            alarmManager = alarmManager,
            context = context,
            requestCode = TEST_ADHAN_REQUEST_CODE,
            triggerAtMs = triggerAtMs,
            intent = testIntent,
            useAlarmClock = true
        )
        recordDiagnosticEvent(context, "test_scheduled_${safeDelaySec}s", "المغرب (تجربة)", "")
        return true
    }

    private fun scheduleExact(
        alarmManager: AlarmManager,
        context: Context,
        requestCode: Int,
        triggerAtMs: Long,
        intent: Intent,
        useAlarmClock: Boolean
    ) {
        intent.data = Uri.parse("salat://alarm/$requestCode")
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
        } catch (ex: SecurityException) {
            recordDiagnosticEvent(
                context = context,
                event = "exact_alarm_permission_fallback_$requestCode",
                errorDetail = ex.javaClass.simpleName
            )
            try {
                // Best-effort fallback only. Exact prayer-time delivery requires the
                // user-granted Alarms & reminders access on Android 12+.
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMs, pendingIntent)
            } catch (fallbackError: Exception) {
                recordDiagnosticEvent(
                    context = context,
                    event = "alarm_schedule_failed_$requestCode",
                    errorDetail = fallbackError.javaClass.simpleName
                )
            }
        }
    }

    private fun cancelAlarm(alarmManager: AlarmManager, context: Context, requestCode: Int) {
        val intent = Intent(context, PrayerAlarmReceiver::class.java).apply {
            data = Uri.parse("salat://alarm/$requestCode")
        }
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
