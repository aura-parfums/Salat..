package com.salat.prayer

import android.accessibilityservice.AccessibilityServiceInfo
import android.app.AppOpsManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStatsManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Process
import android.provider.Settings
import android.telecom.TelecomManager
import android.view.accessibility.AccessibilityManager
import android.view.inputmethod.InputMethodManager

object AppBlockerGuard {

    @Volatile
    private var cachedExemptPackages: Set<String>? = null

    @Volatile
    private var lastCacheMs: Long = 0L

    @Volatile
    private var lastObservedUsagePkg: String? = null

    @Volatile
    private var lastUsageQueryEndMs: Long = 0L

    private val STATIC_EXEMPT_PACKAGES = setOf(
        "android",
        "com.android.systemui",
        "com.android.settings",
        "com.android.phone",
        "com.android.server.telecom",
        "com.android.incallui",
        "com.android.dialer",
        "com.google.android.dialer",
        "com.samsung.android.dialer",
        "com.samsung.android.incallui",
        "com.android.emergency",
        "com.android.contacts",
        "com.google.android.contacts",
        "com.android.permissioncontroller",
        "com.google.android.permissioncontroller",
        "com.android.packageinstaller",
        "com.google.android.packageinstaller",
        "com.miui.home",
        "com.mi.android.globallauncher",
        "com.sec.android.app.launcher",
        "com.google.android.apps.nexuslauncher",
        "com.transsion.XOSLauncher",
        "com.transsion.hilauncher",
        "com.itel.launcher",
        "com.oppo.launcher",
        "com.coloros.launcher",
        "com.huawei.android.launcher",
        "com.bbk.launcher2",
        "com.android.launcher",
        "com.android.launcher3",
        "com.google.android.inputmethod.latin"
    )

    fun hasUsageStatsAccess(context: Context): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.LOLLIPOP) return true
        val appOps = context.getSystemService(Context.APP_OPS_SERVICE) as? AppOpsManager ?: return false
        val mode = try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                appOps.unsafeCheckOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    context.packageName
                )
            } else {
                @Suppress("DEPRECATION")
                appOps.checkOpNoThrow(
                    AppOpsManager.OPSTR_GET_USAGE_STATS,
                    Process.myUid(),
                    context.packageName
                )
            }
        } catch (_: Exception) {
            return false
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    fun isAccessibilityBlockerEnabled(context: Context): Boolean {
        val am = context.getSystemService(Context.ACCESSIBILITY_SERVICE) as? AccessibilityManager
        val targetFull = ComponentName(context, SalatAppBlockerService::class.java).flattenToString()
        val targetShort = ComponentName(context, SalatAppBlockerService::class.java).flattenToShortString()

        try {
            val enabledServices = Settings.Secure.getString(
                context.contentResolver,
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            ) ?: ""
            if (enabledServices.isNotBlank()) {
                val items = enabledServices.split(':')
                if (items.any {
                        it.equals(targetFull, ignoreCase = true) ||
                            it.equals(targetShort, ignoreCase = true) ||
                            it.endsWith("/${SalatAppBlockerService::class.java.name}", ignoreCase = true)
                    }
                ) {
                    return true
                }
            }
        } catch (_: Exception) {
        }

        try {
            val enabledList = am?.getEnabledAccessibilityServiceList(AccessibilityServiceInfo.FEEDBACK_ALL_MASK)
            if (enabledList != null) {
                return enabledList.any {
                    it.resolveInfo?.serviceInfo?.packageName == context.packageName &&
                        it.resolveInfo?.serviceInfo?.name == SalatAppBlockerService::class.java.name
                }
            }
        } catch (_: Exception) {
        }
        return false
    }

    fun hasAnyBlockerPermission(context: Context): Boolean {
        return isAccessibilityBlockerEnabled(context) || hasUsageStatsAccess(context)
    }

    fun openUsageStatsSettings(context: Context) {
        val pkgUri = Uri.parse("package:${context.packageName}")
        try {
            val intent = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS, pkgUri).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
            try {
                val fallback = Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(fallback)
            } catch (_: Exception) {
            }
        }
    }

    fun openAccessibilitySettings(context: Context) {
        try {
            val intent = Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            context.startActivity(intent)
        } catch (_: Exception) {
        }
    }

    fun resetObservedUsageState() {
        lastObservedUsagePkg = null
        lastUsageQueryEndMs = 0L
    }

    fun isPackageExempt(context: Context, pkgName: String?): Boolean {
        val clean = pkgName?.trim()?.takeIf { it.isNotEmpty() } ?: return true
        if (clean == context.packageName) return true
        if (STATIC_EXEMPT_PACKAGES.contains(clean)) return true
        val exempt = getExemptPackages(context)
        return exempt.contains(clean)
    }

    private fun getExemptPackages(context: Context): Set<String> {
        val now = System.currentTimeMillis()
        val cached = cachedExemptPackages
        if (cached != null && now - lastCacheMs < 120_000L) {
            return cached
        }

        val set = HashSet<String>(STATIC_EXEMPT_PACKAGES)
        set.add(context.packageName)
        val pm = context.packageManager

        fun addActivitiesFor(intent: Intent) {
            try {
                val resolved = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    pm.queryIntentActivities(intent, PackageManager.ResolveInfoFlags.of(0L))
                } else {
                    @Suppress("DEPRECATION")
                    pm.queryIntentActivities(intent, 0)
                }
                for (ri in resolved) {
                    ri.activityInfo?.packageName?.let { set.add(it) }
                }
            } catch (_: Exception) {
            }
        }

        // Home launchers, dialer/emergency, settings
        addActivitiesFor(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME))
        addActivitiesFor(Intent(Intent.ACTION_DIAL))
        addActivitiesFor(Intent(Settings.ACTION_SETTINGS))

        // Default Dialer
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            try {
                val tm = context.getSystemService(Context.TELECOM_SERVICE) as? TelecomManager
                tm?.defaultDialerPackage?.let { set.add(it) }
            } catch (_: Exception) {
            }
        }

        // Active IME keyboards so typing in Salat/Dialer/Settings never triggers block
        try {
            val imm = context.getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
            imm?.enabledInputMethodList?.forEach { imi ->
                imi.packageName?.let { set.add(it) }
            }
        } catch (_: Exception) {
        }

        cachedExemptPackages = set
        lastCacheMs = now
        return set
    }

    fun getForegroundPackageViaUsageStats(context: Context): String? {
        if (!hasUsageStatsAccess(context)) return null
        val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager ?: return null
        val now = System.currentTimeMillis()
        val queryStart = if (lastUsageQueryEndMs > 0L && now - lastUsageQueryEndMs < 10 * 60_000L) {
            maxOf(0L, lastUsageQueryEndMs - 1500L)
        } else {
            maxOf(0L, now - 60_000L)
        }

        var latestTs = 0L
        var latestPkg: String? = null
        try {
            val events = usm.queryEvents(queryStart, now)
            val event = UsageEvents.Event()
            while (events.hasNextEvent()) {
                events.getNextEvent(event)
                val isForeground = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    event.eventType == UsageEvents.Event.ACTIVITY_RESUMED
                } else {
                    @Suppress("DEPRECATION")
                    event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND
                }
                if (isForeground && event.timeStamp >= latestTs && !event.packageName.isNullOrBlank()) {
                    latestTs = event.timeStamp
                    latestPkg = event.packageName
                }
            }
        } catch (_: Exception) {
            return lastObservedUsagePkg
        }

        if (latestPkg != null) {
            lastObservedUsagePkg = latestPkg
        }
        lastUsageQueryEndMs = now
        return lastObservedUsagePkg
    }

    fun getAppDisplayName(context: Context, pkgName: String?): String {
        val clean = pkgName?.trim()?.takeIf { it.isNotEmpty() } ?: return ""
        return try {
            val pm = context.packageManager
            val appInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                pm.getApplicationInfo(clean, PackageManager.ApplicationInfoFlags.of(0L))
            } else {
                @Suppress("DEPRECATION")
                pm.getApplicationInfo(clean, 0)
            }
            pm.getApplicationLabel(appInfo).toString().trim()
        } catch (_: Exception) {
            ""
        }
    }
}
