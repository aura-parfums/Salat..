package com.salat.prayer

import android.Manifest
import android.annotation.SuppressLint
import android.app.ActivityManager
import android.app.AlarmManager
import android.app.NotificationManager
import android.appwidget.AppWidgetManager
import android.content.BroadcastReceiver
import android.content.ClipData
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Color
import android.hardware.GeomagneticField
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.media.AudioManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.PowerManager
import android.os.VibrationEffect
import android.os.Vibrator
import android.os.VibratorManager
import android.provider.Settings
import android.util.Base64
import android.view.HapticFeedbackConstants
import android.webkit.GeolocationPermissions
import android.webkit.JavascriptInterface
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream
import java.io.File
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.Calendar
import org.json.JSONObject

class MainActivity : AppCompatActivity(), SensorEventListener {

    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader
    private var nativeSplashOverlay: View? = null
    private var splashMinElapsed = false
    private var webPageFinished = false
    private var pendingGeolocationCallback: GeolocationPermissions.Callback? = null
    private var pendingGeolocationOrigin: String? = null
    private var filePathCallback: ValueCallback<Array<Uri>>? = null

    private var sensorManager: SensorManager? = null
    private var rotationSensor: Sensor? = null
    private var accelSensor: Sensor? = null
    private var magSensor: Sensor? = null
    private val lastAccel = FloatArray(3)
    private val lastMag = FloatArray(3)
    private var hasAccel = false
    private var hasMag = false
    private var compassActive = false
    private var compassDeclination = 0f
    private var lastCompassDispatchMs = 0L
    private var currentSensorAccuracy = SensorManager.SENSOR_STATUS_ACCURACY_HIGH
    private val promptedPermissionSteps = HashSet<String>()
    private var waitingPermissionStepResume = false
    private var permissionsRequested = false

    private val nativeConfirmReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            if (::webView.isInitialized) {
                injectNativeSyncBridge(webView)
            }
        }
    }

    private val quranMediaReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            val command = intent?.getStringExtra("command") ?: return
            val safeCmd = command.replace("'", "")
            if (::webView.isInitialized) {
                webView.post {
                    webView.evaluateJavascript(
                        "window.__onSalatQuranMediaAction && window.__onSalatQuranMediaAction('$safeCmd');",
                        null
                    )
                }
            }
        }
    }

    private val fileChooserLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val callback = filePathCallback
        filePathCallback = null
        if (callback == null) return@registerForActivityResult
        val results = WebChromeClient.FileChooserParams.parseResult(result.resultCode, result.data)
        callback.onReceiveValue(results)
    }

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        pendingGeolocationCallback?.let { cb ->
            val granted = results[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
                results[Manifest.permission.ACCESS_COARSE_LOCATION] == true
            cb.invoke(pendingGeolocationOrigin, granted, false)
            pendingGeolocationCallback = null
            pendingGeolocationOrigin = null
        }
        if (isOnboardingDoneNative()) {
            promptNextCriticalPermission()
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        val splashScreen = installSplashScreen()
        splashScreen.setOnExitAnimationListener { splashProvider ->
            splashProvider.remove()
        }
        super.onCreate(savedInstanceState)

        val rootContainer = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#071324"))
        }

        val app = applicationContext as? SalatApplication
        val shouldShowSplash = app != null && !app.splashConsumedThisProcess
        if (shouldShowSplash && app != null) {
            app.splashConsumedThisProcess = true
            val splash = layoutInflater.inflate(R.layout.splash_overlay, rootContainer, false)
            splash.setOnClickListener { dismissNativeSplashNow() }
            rootContainer.addView(
                splash,
                FrameLayout.LayoutParams(
                    ViewGroup.LayoutParams.MATCH_PARENT,
                    ViewGroup.LayoutParams.MATCH_PARENT
                )
            )
            nativeSplashOverlay = splash
            val loadingFill = splash.findViewById<View>(R.id.splashLoadingFill)
            loadingFill?.apply {
                scaleX = 0.08f
                post {
                    pivotX = 0f
                    animate()
                        .scaleX(1f)
                        .setDuration(1550L)
                        .start()
                }
            }
            val splashHandler = Handler(Looper.getMainLooper())
            splashHandler.postDelayed({
                splashMinElapsed = true
                dismissNativeSplashIfReady()
            }, 1600L)
            splashHandler.postDelayed({
                dismissNativeSplashNow()
            }, 2500L)
        }

        // Paint Bismillah splash_overlay on frame 0 before instantiating Chromium WebView
        setContentView(rootContainer)

        ContextCompat.registerReceiver(
            this,
            nativeConfirmReceiver,
            IntentFilter(PrayerOverlayService.ACTION_PRAYER_CONFIRMED_LOCALLY),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
        ContextCompat.registerReceiver(
            this,
            quranMediaReceiver,
            IntentFilter(QuranPlaybackService.ACTION_MEDIA_COMMAND),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (::webView.isInitialized) {
                    webView.evaluateJavascript(
                        "(function(){ return window.__salatHandleAndroidBack ? Boolean(window.__salatHandleAndroidBack()) : false; })()"
                    ) { result ->
                        val handled = result?.trim()?.trim('"') == "true"
                        if (!handled) {
                            if (webView.canGoBack()) {
                                webView.goBack()
                            } else {
                                moveTaskToBack(true)
                            }
                        }
                    }
                } else {
                    moveTaskToBack(true)
                }
            }
        })

        rootContainer.post {
            if (!isFinishing && !isDestroyed) {
                setupWebView(rootContainer)
                if (!shouldShowSplash) {
                    maybeRequestInitialPermissions()
                }
            }
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun setupWebView(rootContainer: FrameLayout) {
        if (::webView.isInitialized) return

        webView = WebView(this).apply {
            setBackgroundColor(Color.parseColor("#10131A"))
            overScrollMode = View.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            isScrollbarFadingEnabled = true
            isHapticFeedbackEnabled = true
            setLayerType(View.LAYER_TYPE_HARDWARE, null)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false)
            }
        }
        // Insert behind splash_overlay (index 0) so Bismillah splash stays visible cleanly on top
        rootContainer.addView(
            webView,
            0,
            FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        )

        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        with(webView.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true
            databaseEnabled = true
            mediaPlaybackRequiresUserGesture = false
            allowFileAccess = false
            allowContentAccess = true
            cacheMode = WebSettings.LOAD_DEFAULT
            mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        }

        webView.addJavascriptInterface(SalatJsBridge(this), "SalatNative")

        webView.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                this@MainActivity.filePathCallback?.onReceiveValue(null)
                this@MainActivity.filePathCallback = filePathCallback
                return try {
                    val intent = Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "audio/*"
                    }
                    fileChooserLauncher.launch(Intent.createChooser(intent, "اختر صوت المؤذن"))
                    true
                } catch (_: Exception) {
                    this@MainActivity.filePathCallback = null
                    false
                }
            }

            override fun onGeolocationPermissionsShowPrompt(
                origin: String,
                callback: GeolocationPermissions.Callback
            ) {
                val hasFine = ContextCompat.checkSelfPermission(
                    this@MainActivity,
                    Manifest.permission.ACCESS_FINE_LOCATION
                ) == PackageManager.PERMISSION_GRANTED
                if (hasFine) {
                    callback.invoke(origin, true, false)
                } else {
                    pendingGeolocationCallback = callback
                    pendingGeolocationOrigin = origin
                    permissionLauncher.launch(
                        arrayOf(
                            Manifest.permission.ACCESS_FINE_LOCATION,
                            Manifest.permission.ACCESS_COARSE_LOCATION
                        )
                    )
                }
            }
        }

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                val url = request.url
                val path = url.path ?: ""

                // 1. Proxy Quran & Salah API requests natively + cache locally for offline use
                if (url.host == "appassets.androidplatform.net" && path.startsWith("/api/v1/")) {
                    return handleApiRequest(url.toString(), path, url.query)
                }

                // 2. Serve bundled Vite dist/ assets offline via WebViewAssetLoader
                if (url.host == "appassets.androidplatform.net") {
                    val assetPath = if (path == "/" || path.isEmpty()) "/www/index.html" else "/www$path"
                    val mappedUri = url.buildUpon().path(assetPath).build()
                    val response = assetLoader.shouldInterceptRequest(mappedUri)
                    if (response != null) return response
                    // SPA fallback to /www/index.html
                    return assetLoader.shouldInterceptRequest(
                        url.buildUpon().path("/www/index.html").build()
                    )
                }

                return super.shouldInterceptRequest(view, request)
            }

            override fun onPageFinished(view: WebView, url: String) {
                super.onPageFinished(view, url)
                webPageFinished = true
                dismissNativeSplashIfReady()
                injectNativeSyncBridge(view)
            }
        }

        webView.loadUrl("https://appassets.androidplatform.net/index.html")
    }

    private fun isOnboardingDoneNative(): Boolean {
        return getSharedPreferences("salat_native_prefs", Context.MODE_PRIVATE)
            .getBoolean("onboarding_completed_v1", false)
    }

    private fun maybeRequestInitialPermissions() {
        if (!isOnboardingDoneNative()) return
        if (permissionsRequested) return
        permissionsRequested = true
        requestInitialPermissions()
    }

    private fun dismissNativeSplashIfReady() {
        if (splashMinElapsed && webPageFinished) {
            dismissNativeSplashNow()
        }
    }

    private fun dismissNativeSplashNow() {
        val splash = nativeSplashOverlay ?: run {
            maybeRequestInitialPermissions()
            return
        }
        nativeSplashOverlay = null
        splash.animate()
            .alpha(0f)
            .scaleX(1.02f)
            .scaleY(1.02f)
            .setDuration(320L)
            .withEndAction {
                (splash.parent as? ViewGroup)?.removeView(splash)
                maybeRequestInitialPermissions()
            }
            .start()
    }

    override fun onResume() {
        super.onResume()
        PrayerScheduler.scheduleNextPrayers(this)
        val resumeMode = PrayerScheduler.getSettings(this).reminderMode
        if ((resumeMode == "strict_lock" || resumeMode == "app_blocker") &&
            PrayerScheduler.getPendingLocks(this).isNotEmpty()
        ) {
            try {
                val ensureIntent = Intent(this, PrayerOverlayService::class.java).apply {
                    action = PrayerOverlayService.ACTION_ENSURE_LOCK_ACTIVE
                }
                ContextCompat.startForegroundService(this, ensureIntent)
            } catch (_: Exception) {
            }
        }
        if (::webView.isInitialized) {
            injectNativeSyncBridge(webView)
        }
        SalatCircularWidgetProvider.updateAllWidgets(this)
        if (waitingPermissionStepResume && !isFinishing && !isDestroyed) {
            waitingPermissionStepResume = false
            Handler(Looper.getMainLooper()).postDelayed({
                if (!isFinishing && !isDestroyed) {
                    promptNextCriticalPermission()
                }
            }, 250L)
        }
        if (compassActive) {
            registerCompassSensor()
        }
    }

    override fun onPause() {
        super.onPause()
        unregisterCompassSensor()
    }

    override fun onDestroy() {
        try {
            unregisterReceiver(nativeConfirmReceiver)
        } catch (_: Exception) {
        }
        try {
            unregisterReceiver(quranMediaReceiver)
        } catch (_: Exception) {
        }
        if (!isChangingConfigurations) {
            try {
                stopService(Intent(this, QuranPlaybackService::class.java))
            } catch (_: Exception) {
            }
        }
        super.onDestroy()
    }

    private fun startNativeCompass(lat: Double, lng: Double) {
        if (sensorManager == null) {
            sensorManager = getSystemService(Context.SENSOR_SERVICE) as? SensorManager
            rotationSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR)
            if (rotationSensor == null) {
                accelSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_ACCELEROMETER)
                magSensor = sensorManager?.getDefaultSensor(Sensor.TYPE_MAGNETIC_FIELD)
            }
        }
        compassDeclination = try {
            GeomagneticField(
                lat.toFloat(),
                lng.toFloat(),
                50f,
                System.currentTimeMillis()
            ).declination
        } catch (_: Exception) {
            0f
        }
        compassActive = true
        runOnUiThread { registerCompassSensor() }
    }

    private fun stopNativeCompass() {
        compassActive = false
        hasAccel = false
        hasMag = false
        runOnUiThread { unregisterCompassSensor() }
    }

    private fun registerCompassSensor() {
        val rot = rotationSensor
        if (rot != null) {
            sensorManager?.registerListener(this, rot, SensorManager.SENSOR_DELAY_UI)
        } else {
            accelSensor?.let { sensorManager?.registerListener(this, it, SensorManager.SENSOR_DELAY_UI) }
            magSensor?.let { sensorManager?.registerListener(this, it, SensorManager.SENSOR_DELAY_UI) }
        }
    }

    private fun unregisterCompassSensor() {
        sensorManager?.unregisterListener(this)
    }

    override fun onSensorChanged(event: SensorEvent) {
        if (!compassActive) return

        val rotationMatrix = FloatArray(9)
        var ready = false

        when (event.sensor.type) {
            Sensor.TYPE_ROTATION_VECTOR -> {
                SensorManager.getRotationMatrixFromVector(rotationMatrix, event.values)
                ready = true
            }
            Sensor.TYPE_ACCELEROMETER -> {
                val alpha = 0.22f
                if (!hasAccel) {
                    System.arraycopy(event.values, 0, lastAccel, 0, 3)
                    hasAccel = true
                } else {
                    for (i in 0..2) {
                        lastAccel[i] = lastAccel[i] + alpha * (event.values[i] - lastAccel[i])
                    }
                }
                if (hasAccel && hasMag) {
                    ready = SensorManager.getRotationMatrix(rotationMatrix, null, lastAccel, lastMag)
                }
            }
            Sensor.TYPE_MAGNETIC_FIELD -> {
                val alpha = 0.22f
                if (!hasMag) {
                    System.arraycopy(event.values, 0, lastMag, 0, 3)
                    hasMag = true
                } else {
                    for (i in 0..2) {
                        lastMag[i] = lastMag[i] + alpha * (event.values[i] - lastMag[i])
                    }
                }
                if (hasAccel && hasMag) {
                    ready = SensorManager.getRotationMatrix(rotationMatrix, null, lastAccel, lastMag)
                }
            }
        }

        if (!ready) return
        val nowMs = System.currentTimeMillis()
        if (nowMs - lastCompassDispatchMs < 50L) return
        lastCompassDispatchMs = nowMs

        // Remap coordinate axes when device is held upright (> ~48 deg tilt) to prevent gimbal lock
        val adjustedMatrix = FloatArray(9)
        if (kotlin.math.abs(rotationMatrix[7]) > 0.74f) {
            SensorManager.remapCoordinateSystem(
                rotationMatrix,
                SensorManager.AXIS_X,
                SensorManager.AXIS_Z,
                adjustedMatrix
            )
        } else {
            System.arraycopy(rotationMatrix, 0, adjustedMatrix, 0, 9)
        }

        val orientation = FloatArray(3)
        SensorManager.getOrientation(adjustedMatrix, orientation)

        val magneticAzimuthDeg = Math.toDegrees(orientation[0].toDouble()).toFloat()
        val trueHeading = ((magneticAzimuthDeg + compassDeclination) % 360f + 360f) % 360f

        if (::webView.isInitialized) {
            val acc = currentSensorAccuracy
            webView.post {
                webView.evaluateJavascript(
                    "window.__onSalatCompassHeading && window.__onSalatCompassHeading($trueHeading, $acc);",
                    null
                )
            }
        }
    }

    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) {
        if (sensor?.type == Sensor.TYPE_ROTATION_VECTOR || sensor?.type == Sensor.TYPE_MAGNETIC_FIELD) {
            currentSensorAccuracy = accuracy
        }
    }

    private fun resolveAdhanVoiceUpstream(voiceId: String): String? {
        return when (voiceId) {
            "makkah" -> "https://cdn.aladhan.com/audio/adhans/a1.mp3"
            "madinah" -> "https://cdn.aladhan.com/audio/adhans/a2.mp3"
            "afasy" -> "https://cdn.aladhan.com/audio/adhans/a4.mp3"
            else -> null
        }
    }

    private fun handleAdhanAudioRequest(voiceId: String): WebResourceResponse {
        val cleanId = voiceId.trim('/').lowercase()
        val upstreamUrl = resolveAdhanVoiceUpstream(cleanId)
            ?: return WebResourceResponse(
                "application/json",
                "UTF-8",
                404,
                "Not Found",
                mapOf("Content-Type" to "application/json"),
                ByteArrayInputStream("{\"error\":\"Unknown voice\"}".toByteArray())
            )

        val voiceDir = File(cacheDir, "adhan_voices").apply { mkdirs() }
        val voiceFile = File(voiceDir, "$cleanId.mp3")

        if (voiceFile.exists() && voiceFile.length() > 1024L) {
            return WebResourceResponse(
                "audio/mpeg",
                null,
                200,
                "OK",
                mapOf("Content-Type" to "audio/mpeg", "Cache-Control" to "public, max-age=604800"),
                voiceFile.inputStream()
            )
        }

        try {
            val conn = (URL(upstreamUrl).openConnection() as HttpURLConnection).apply {
                connectTimeout = 10000
                readTimeout = 20000
            }
            if (conn.responseCode in 200..299) {
                val bytes = conn.inputStream.readBytes()
                if (bytes.size > 1024) {
                    voiceFile.writeBytes(bytes)
                }
                return WebResourceResponse(
                    "audio/mpeg",
                    null,
                    200,
                    "OK",
                    mapOf("Content-Type" to "audio/mpeg", "Cache-Control" to "public, max-age=604800"),
                    ByteArrayInputStream(bytes)
                )
            }
        } catch (_: Exception) {
        }

        return WebResourceResponse(
            "application/json",
            "UTF-8",
            503,
            "Offline",
            mapOf("Content-Type" to "application/json"),
            ByteArrayInputStream("{\"error\":\"Voice unavailable offline\"}".toByteArray())
        )
    }

    private fun prefetchAdhanVoiceInBackground(voiceId: String) {
        val cleanId = voiceId.trim().lowercase()
        val upstreamUrl = resolveAdhanVoiceUpstream(cleanId) ?: return
        val voiceDir = File(cacheDir, "adhan_voices").apply { mkdirs() }
        val voiceFile = File(voiceDir, "$cleanId.mp3")
        if (voiceFile.exists() && voiceFile.length() > 1024L) return

        Thread {
            try {
                val conn = (URL(upstreamUrl).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 10000
                    readTimeout = 20000
                }
                if (conn.responseCode in 200..299) {
                    val bytes = conn.inputStream.readBytes()
                    if (bytes.size > 1024) {
                        voiceFile.writeBytes(bytes)
                    }
                }
            } catch (_: Exception) {
            }
        }.start()
    }

    private fun handleApiRequest(fullUrl: String, path: String, query: String?): WebResourceResponse {
        if (path.startsWith("/api/v1/adhan-audio/")) {
            val voiceId = path.removePrefix("/api/v1/adhan-audio/")
            return handleAdhanAudioRequest(voiceId)
        }

        val upstreamUrl = when {
            path == "/api/v1/quran/surahs" -> "https://api.alquran.cloud/v1/surah"
            path.startsWith("/api/v1/quran/surah/") -> {
                val num = path.removePrefix("/api/v1/quran/surah/").trim('/')
                "https://api.alquran.cloud/v1/surah/$num/quran-uthmani"
            }
            path.startsWith("/api/v1/quran/page/") -> {
                val page = path.removePrefix("/api/v1/quran/page/").trim('/')
                "https://api.alquran.cloud/v1/page/$page/quran-uthmani"
            }
            path == "/api/v1/available-cities" -> "https://api-salah.vercel.app/api/v1/available-cities"
            path == "/api/v1/prayer-times" -> {
                val q = if (query.isNullOrBlank()) "" else "?$query"
                "https://api-salah.vercel.app/api/v1/prayer-times$q"
            }
            path == "/api/v1/aladhan-calendar" -> {
                val parsedUri = Uri.parse(fullUrl)
                val cal = Calendar.getInstance()
                val year = parsedUri.getQueryParameter("year")?.ifBlank { null }
                    ?: cal.get(Calendar.YEAR).toString()
                val month = parsedUri.getQueryParameter("month")?.ifBlank { null }
                    ?: (cal.get(Calendar.MONTH) + 1).toString()
                val lat = parsedUri.getQueryParameter("latitude")?.ifBlank { null } ?: "30.354"
                val lng = parsedUri.getQueryParameter("longitude")?.ifBlank { null } ?: "-9.476"
                val method = parsedUri.getQueryParameter("method")?.ifBlank { null } ?: "21"
                val tz = parsedUri.getQueryParameter("timezonestring")?.ifBlank { null }
                    ?: "Africa/Casablanca"
                "https://api.aladhan.com/v1/calendar/${Uri.encode(year)}/${Uri.encode(month)}?latitude=${Uri.encode(lat)}&longitude=${Uri.encode(lng)}&method=${Uri.encode(method)}&timezonestring=${Uri.encode(tz)}"
            }
            path == "/api/v1/health" -> "https://api-salah.vercel.app/api/v1/health"
            else -> null
        }

        if (upstreamUrl == null) {
            return WebResourceResponse(
                "application/json",
                "UTF-8",
                404,
                "Not Found",
                mapOf("Content-Type" to "application/json"),
                ByteArrayInputStream("{\"error\":\"Not found\"}".toByteArray())
            )
        }

        val cacheDir = File(cacheDir, "api_cache").apply { mkdirs() }
        val cacheFile = File(cacheDir, "${upstreamUrl.hashCode()}.json")

        fun isValidJsonPayload(raw: ByteArray): Boolean {
            val text = raw.toString(Charsets.UTF_8).trimStart('\uFEFF', ' ', '\t', '\r', '\n')
            return text.startsWith("{") || text.startsWith("[")
        }

        fun fetchAndSaveUpstream(): ByteArray? {
            return try {
                val conn = (URL(upstreamUrl).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 4500
                    readTimeout = 6000
                    setRequestProperty("Accept", "application/json")
                }
                if (conn.responseCode in 200..299) {
                    val bytes = conn.inputStream.readBytes()
                    if (isValidJsonPayload(bytes)) {
                        cacheFile.writeBytes(bytes)
                        bytes
                    } else {
                        null
                    }
                } else {
                    null
                }
            } catch (_: Exception) {
                null
            }
        }

        // Fast SWR cache hit: serve valid cache immediately (<6h fresh) & refresh asynchronously after 3h
        if (cacheFile.exists()) {
            val ageMs = System.currentTimeMillis() - cacheFile.lastModified()
            val freshWindowMs = if (path.startsWith("/api/v1/quran/")) 24 * 3600_000L else 6 * 3600_000L
            if (ageMs in 0L..freshWindowMs) {
                val cachedBytes = cacheFile.readBytes()
                if (isValidJsonPayload(cachedBytes)) {
                    if (ageMs > 3 * 3600_000L) {
                        Thread { fetchAndSaveUpstream() }.start()
                    }
                    return WebResourceResponse(
                        "application/json",
                        "UTF-8",
                        200,
                        "OK",
                        mapOf("Content-Type" to "application/json; charset=utf-8"),
                        ByteArrayInputStream(cachedBytes)
                    )
                } else {
                    cacheFile.delete()
                }
            }
        }

        val freshBytes = fetchAndSaveUpstream()
        if (freshBytes != null) {
            return WebResourceResponse(
                "application/json",
                "UTF-8",
                200,
                "OK",
                mapOf("Content-Type" to "application/json; charset=utf-8"),
                ByteArrayInputStream(freshBytes)
            )
        }

        // Stale fallback when offline
        if (cacheFile.exists()) {
            val cachedBytes = cacheFile.readBytes()
            if (isValidJsonPayload(cachedBytes)) {
                return WebResourceResponse(
                    "application/json",
                    "UTF-8",
                    200,
                    "OK",
                    mapOf("Content-Type" to "application/json; charset=utf-8"),
                    ByteArrayInputStream(cachedBytes)
                )
            } else {
                cacheFile.delete()
            }
        }

        return WebResourceResponse(
            "application/json",
            "UTF-8",
            503,
            "Offline",
            mapOf("Content-Type" to "application/json"),
            ByteArrayInputStream("{\"error\":\"Offline\"}".toByteArray())
        )
    }

    private fun injectNativeSyncBridge(view: WebView) {
        val js = """
            (function() {
              if (!window.SalatNative) return;
              try {
                var logs = JSON.parse(localStorage.getItem('prayer_app_completed_v1') || '{}');
                var locks = JSON.parse(localStorage.getItem('prayer_app_pending_locks_v1') || '[]');
                if (!Array.isArray(locks)) locks = [];
                var confirmedList = [];
                var locksUpdated = false;

                var pendingNative = window.SalatNative.consumeConfirmedPrayers();
                if (pendingNative && pendingNative !== '[]') {
                  var list = JSON.parse(pendingNative);
                  if (Array.isArray(list) && list.length > 0) {
                    confirmedList = list;
                    list.forEach(function(item) {
                      if (!logs[item.dateKey]) logs[item.dateKey] = {};
                      logs[item.dateKey][item.prayerId] = true;
                      var k = item.dateKey + '-' + item.prayerId;
                      locks = locks.filter(function(l) { return l.key !== k; });
                    });
                    localStorage.setItem('prayer_app_completed_v1', JSON.stringify(logs));
                    locksUpdated = true;
                  }
                }

                if (window.SalatNative.getPendingLocksJson) {
                  var nativeLocksRaw = window.SalatNative.getPendingLocksJson();
                  if (nativeLocksRaw && nativeLocksRaw !== '[]') {
                    var nativeLocks = JSON.parse(nativeLocksRaw);
                    if (Array.isArray(nativeLocks)) {
                      nativeLocks.forEach(function(nl) {
                        var alreadyDone = logs[nl.dateKey] && logs[nl.dateKey][nl.prayerId];
                        if (!alreadyDone && !locks.some(function(x) { return x.key === nl.key; })) {
                          locks.push(nl);
                          locksUpdated = true;
                        }
                      });
                    }
                  }
                }

                if (locksUpdated) {
                  var orderMap = { fajr: 0, sunrise: 1, dhuhr: 2, asr: 3, maghrib: 4, isha: 5 };
                  locks.sort(function(a, b) {
                    if (a.dateKey !== b.dateKey) return String(a.dateKey).localeCompare(String(b.dateKey));
                    return (orderMap[a.prayerId] || 0) - (orderMap[b.prayerId] || 0);
                  });
                  localStorage.setItem('prayer_app_pending_locks_v1', JSON.stringify(locks));
                }

                if (confirmedList.length > 0) {
                  var existingQueue = Array.isArray(window.__salatPendingRewardConfirmations)
                    ? window.__salatPendingRewardConfirmations
                    : [];
                  window.__salatPendingRewardConfirmations = existingQueue.concat(confirmedList);
                  window.dispatchEvent(new CustomEvent('salat-native-synced', { detail: confirmedList }));
                } else if (locksUpdated) {
                  window.dispatchEvent(new CustomEvent('salat-native-synced', { detail: [] }));
                }

                if (!window.__salatNativeHooked) {
                  window.__salatNativeHooked = true;
                  var origSetItem = localStorage.setItem.bind(localStorage);
                  localStorage.setItem = function(k, v) {
                    origSetItem(k, v);
                    if (k === 'prayer_app_city_v1') window.SalatNative.syncCity(v);
                    if (k === 'prayer_app_completed_v1') window.SalatNative.syncCompleted(v);
                    if (k === 'prayer_app_settings_v1') window.SalatNative.syncSettings(v);
                    if (k === 'prayer_app_pending_locks_v1' && window.SalatNative.syncPendingLocks) {
                      window.SalatNative.syncPendingLocks(v);
                    }
                  };
                  var city = localStorage.getItem('prayer_app_city_v1');
                  if (city) window.SalatNative.syncCity(city);
                  var logsNow = localStorage.getItem('prayer_app_completed_v1');
                  if (logsNow) window.SalatNative.syncCompleted(logsNow);
                  var savedSettings = localStorage.getItem('prayer_app_settings_v1');
                  if (savedSettings) window.SalatNative.syncSettings(savedSettings);
                }
              } catch (e) {}
            })();
        """.trimIndent()
        view.evaluateJavascript(js, null)
    }

    private fun requestInitialPermissions() {
        promptNextCriticalPermission()
    }

    private fun promptNextCriticalPermission() {
        if (isFinishing || isDestroyed || !isOnboardingDoneNative()) return

        // 1. Notifications (Android 13+)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            !promptedPermissionSteps.contains("notif") &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
            != PackageManager.PERMISSION_GRANTED
        ) {
            promptedPermissionSteps.add("notif")
            permissionLauncher.launch(arrayOf(Manifest.permission.POST_NOTIFICATIONS))
            return
        }

        // 2. Full-Screen Intent (Android 14+ sideloaded APKs default to OFF!)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE &&
            !promptedPermissionSteps.contains("fsi")
        ) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            if (nm != null && !nm.canUseFullScreenIntent()) {
                promptedPermissionSteps.add("fsi")
                AlertDialog.Builder(this)
                    .setTitle("تفعيل ظهور الأذان على شاشة القفل")
                    .setMessage("لإيقاظ الشاشة تلقائياً وإطلاق أذان الفجر والصلوات أثناء قفل الهاتف، فعّل إذن «إشعارات ملء الشاشة» لصلاتك.")
                    .setPositiveButton("تفعيل الآن") { _, _ ->
                        try {
                            waitingPermissionStepResume = true
                            startActivity(
                                Intent(
                                    Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                                    Uri.parse("package:$packageName")
                                )
                            )
                        } catch (_: Exception) {
                            waitingPermissionStepResume = false
                            promptNextCriticalPermission()
                        }
                    }
                    .setNegativeButton("لاحقاً") { _, _ ->
                        promptNextCriticalPermission()
                    }
                    .setOnCancelListener {
                        promptNextCriticalPermission()
                    }
                    .show()
                return
            }
        }

        // 3. Exact Alarms (Android 12+)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
            !promptedPermissionSteps.contains("alarm")
        ) {
            val am = getSystemService(AlarmManager::class.java)
            if (am != null && !am.canScheduleExactAlarms()) {
                promptedPermissionSteps.add("alarm")
                AlertDialog.Builder(this)
                    .setTitle("تفعيل المنبّهات الدقيقة للأذان")
                    .setMessage("لضمان أذان الفجر وباقي الصلوات في ثانيته الدقيقة أثناء نوم الهاتف، اسمح بإذن «المنبّهات والتذكيرات الدقيقة».")
                    .setPositiveButton("تفعيل الآن") { _, _ ->
                        try {
                            waitingPermissionStepResume = true
                            startActivity(
                                Intent(
                                    Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                                    Uri.parse("package:$packageName")
                                )
                            )
                        } catch (_: Exception) {
                            waitingPermissionStepResume = false
                            promptNextCriticalPermission()
                        }
                    }
                    .setNegativeButton("لاحقاً") { _, _ ->
                        promptNextCriticalPermission()
                    }
                    .setOnCancelListener {
                        promptNextCriticalPermission()
                    }
                    .show()
                return
            }
        }

        // 4. Battery Optimization Exemption (prevents OS Doze / OEM background kill overnight)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M &&
            !promptedPermissionSteps.contains("battery")
        ) {
            val pm = getSystemService(PowerManager::class.java)
            if (pm != null && !pm.isIgnoringBatteryOptimizations(packageName)) {
                promptedPermissionSteps.add("battery")
                AlertDialog.Builder(this)
                    .setTitle("استثناء التطبيق من قيود البطارية")
                    .setMessage("يمنع استثناء البطارية نظام الهاتف من إيقاف الأذان ليلاً أو إخفاء شاشة التذكير بعد مدة.")
                    .setPositiveButton("السماح الآن") { _, _ ->
                        try {
                            waitingPermissionStepResume = true
                            val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                                data = Uri.parse("package:$packageName")
                            }
                            startActivity(intent)
                        } catch (_: Exception) {
                            waitingPermissionStepResume = false
                            promptNextCriticalPermission()
                        }
                    }
                    .setNegativeButton("لاحقاً") { _, _ ->
                        promptNextCriticalPermission()
                    }
                    .setOnCancelListener {
                        promptNextCriticalPermission()
                    }
                    .show()
                return
            }
        }

        val activeReminderMode = PrayerScheduler.getSettings(this).reminderMode

        // 5. Display Over Other Apps (for Strict Lock & App Blocker overlays when phone is unlocked)
        if ((activeReminderMode == "strict_lock" || activeReminderMode == "app_blocker") &&
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.M &&
            !Settings.canDrawOverlays(this) &&
            !promptedPermissionSteps.contains("overlay")
        ) {
            promptedPermissionSteps.add("overlay")
            AlertDialog.Builder(this)
                .setTitle("تفعيل شاشة الأذان والتذكير فوق التطبيقات")
                .setMessage("لتظهر شاشة الأذان وقفل التذكير تلقائياً عند فتح أي تطبيق قبل الصلاة، يُرجى تفعيل إذن «الظهور فوق التطبيقات الأخرى».")
                .setPositiveButton("تفعيل الآن") { _, _ ->
                    try {
                        waitingPermissionStepResume = true
                        startActivity(
                            Intent(
                                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                                Uri.parse("package:$packageName")
                            )
                        )
                    } catch (_: Exception) {
                        waitingPermissionStepResume = false
                        promptNextCriticalPermission()
                    }
                }
                .setNegativeButton("لاحقاً") { _, _ ->
                    promptNextCriticalPermission()
                }
                .setOnCancelListener {
                    promptNextCriticalPermission()
                }
                .show()
            return
        }

        // 6. Usage Access for App Blocker mode (detects opened apps during unconfirmed prayer)
        if (activeReminderMode == "app_blocker" &&
            !AppBlockerGuard.hasAnyBlockerPermission(this) &&
            !promptedPermissionSteps.contains("usage_blocker")
        ) {
            promptedPermissionSteps.add("usage_blocker")
            AlertDialog.Builder(this)
                .setTitle("تفعيل حجب التطبيقات وقت الصلاة")
                .setMessage("لحجب التطبيقات الأخرى تلقائياً عند فتحها قبل تأكيد الصلاة مع بقاء الهاتف متاحاً للمكالمات وصلاتك، فعّل صلاحية «الوصول لبيانات الاستخدام» لتطبيق صلاتك.")
                .setPositiveButton("تفعيل الآن") { _, _ ->
                    waitingPermissionStepResume = true
                    AppBlockerGuard.openUsageStatsSettings(this)
                }
                .setNegativeButton("لاحقاً", null)
                .show()
        }
    }

    inner class SalatJsBridge(private val context: Context) {
        @JavascriptInterface
        fun consumeShouldShowSplash(): Boolean {
            // Native MainActivity splash_overlay already handles the single seamless cold-start splash
            return false
        }

        @JavascriptInterface
        fun syncCity(cityJson: String) {
            PrayerScheduler.saveCityJson(context, cityJson)
        }

        @JavascriptInterface
        fun syncUpcomingSchedule(scheduleJson: String) {
            PrayerScheduler.saveSyncedScheduleJson(context, scheduleJson)
        }

        @JavascriptInterface
        fun syncCompleted(completedJson: String) {
            PrayerScheduler.syncConfirmedFromWeb(context, completedJson)
        }

        @JavascriptInterface
        fun syncPendingLocks(locksJson: String) {
            PrayerScheduler.syncPendingLocksFromWeb(context, locksJson)
        }

        @JavascriptInterface
        fun getPendingLocksJson(): String {
            return PrayerScheduler.getPendingLocksJson(context)
        }

        @JavascriptInterface
        fun syncThemeColors(bgHex: String, isDark: Boolean) {
            runOnUiThread {
                try {
                    val parsedBg = Color.parseColor(bgHex)
                    window.statusBarColor = parsedBg
                    window.navigationBarColor = parsedBg
                    if (::webView.isInitialized) {
                        webView.setBackgroundColor(parsedBg)
                    }
                    WindowCompat.getInsetsController(window, window.decorView)?.apply {
                        isAppearanceLightStatusBars = !isDark
                        isAppearanceLightNavigationBars = !isDark
                    }
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun syncSettings(settingsJson: String) {
            PrayerScheduler.saveSettingsJson(context, settingsJson)
            val parsed = PrayerScheduler.getSettings(context)
            prefetchAdhanVoiceInBackground(parsed.adhanVoiceId)
            if (parsed.reminderMode == "repeat_reminder") {
                try {
                    context.stopService(Intent(context, PrayerOverlayService::class.java))
                    context.sendBroadcast(
                        Intent(PrayerOverlayService.ACTION_DISMISS_LOCK_ACTIVITY)
                            .setPackage(context.packageName)
                    )
                    val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
                    nm?.cancel(PrayerOverlayService.NOTIFICATION_ID)
                } catch (_: Exception) {
                }
            } else {
                PrayerScheduler.cancelRepeatReminder(context)
                if (PrayerScheduler.getPendingLocks(context).isNotEmpty()) {
                    try {
                        ContextCompat.startForegroundService(
                            context,
                            Intent(context, PrayerOverlayService::class.java)
                                .setAction(PrayerOverlayService.ACTION_ENSURE_LOCK_ACTIVE)
                        )
                    } catch (_: Exception) {
                    }
                }
            }
        }

        @JavascriptInterface
        fun hasDndAccess(): Boolean {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            return nm?.isNotificationPolicyAccessGranted == true
        }

        @JavascriptInterface
        fun openDndSettings() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                try {
                    val intent = Intent(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    context.startActivity(intent)
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun startCompass(lat: Double, lng: Double) {
            startNativeCompass(lat, lng)
        }

        @JavascriptInterface
        fun stopCompass() {
            stopNativeCompass()
        }

        @JavascriptInterface
        fun saveCustomVoiceBase64(base64Data: String, fileName: String): Boolean {
            return try {
                val bytes = Base64.decode(base64Data, Base64.DEFAULT)
                if (bytes.isEmpty()) return false
                val voiceDir = File(context.filesDir, "adhan_voices").apply { mkdirs() }
                val targetFile = File(voiceDir, "custom.audio")
                targetFile.writeBytes(bytes)
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun clearCustomVoice() {
            try {
                File(context.filesDir, "adhan_voices/custom.audio").delete()
            } catch (_: Exception) {
            }
        }

        @JavascriptInterface
        fun hasOverlayAccess(): Boolean {
            return Build.VERSION.SDK_INT < Build.VERSION_CODES.M || Settings.canDrawOverlays(context)
        }

        @JavascriptInterface
        fun openOverlaySettings() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                try {
                    val intent = Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:${context.packageName}")
                    ).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    context.startActivity(intent)
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun hasFullScreenIntentAccess(): Boolean {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.UPSIDE_DOWN_CAKE) return true
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            return nm?.canUseFullScreenIntent() == true
        }

        @JavascriptInterface
        fun openFullScreenIntentSettings() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                try {
                    val intent = Intent(
                        Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                        Uri.parse("package:${context.packageName}")
                    ).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    context.startActivity(intent)
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun hasExactAlarmAccess(): Boolean {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.S) return true
            val am = context.getSystemService(AlarmManager::class.java)
            return am?.canScheduleExactAlarms() == true
        }

        @JavascriptInterface
        fun openExactAlarmSettings() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                try {
                    val intent = Intent(
                        Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,
                        Uri.parse("package:${context.packageName}")
                    ).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    context.startActivity(intent)
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun hasBatteryOptimizationExemption(): Boolean {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true
            val pm = context.getSystemService(PowerManager::class.java)
            return pm?.isIgnoringBatteryOptimizations(context.packageName) == true
        }

        @JavascriptInterface
        fun openBatteryOptimizationSettings() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                try {
                    val intent = Intent(
                        Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                        Uri.parse("package:${context.packageName}")
                    ).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    context.startActivity(intent)
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun getAlarmVolumePercent(): Int {
            return try {
                val am = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return 100
                val curr = am.getStreamVolume(AudioManager.STREAM_ALARM)
                val max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM).coerceAtLeast(1)
                ((curr * 100f) / max).toInt().coerceIn(0, 100)
            } catch (_: Exception) {
                100
            }
        }

        @JavascriptInterface
        fun isAlarmVolumeZero(): Boolean {
            return getAlarmVolumePercent() <= 0
        }

        @JavascriptInterface
        fun consumeConfirmedPrayers(): String {
            return PrayerScheduler.consumePendingNativeConfirmations(context)
        }

        @JavascriptInterface
        fun syncQuranPlayback(
            surahName: String,
            reciterName: String,
            subtitle: String,
            isPlaying: Boolean
        ) {
            try {
                val intent = Intent(context, QuranPlaybackService::class.java).apply {
                    action = QuranPlaybackService.ACTION_UPDATE_STATE
                    putExtra("surahName", surahName)
                    putExtra("reciterName", reciterName)
                    putExtra("subtitle", subtitle)
                    putExtra("isPlaying", isPlaying)
                }
                if (isPlaying) {
                    ContextCompat.startForegroundService(context, intent)
                } else {
                    context.startService(intent)
                }
            } catch (_: Exception) {
            }
        }

        @JavascriptInterface
        fun stopQuranPlayback() {
            try {
                val intent = Intent(context, QuranPlaybackService::class.java).apply {
                    action = QuranPlaybackService.ACTION_STOP_SERVICE
                }
                context.startService(intent)
            } catch (_: Exception) {
                try {
                    context.stopService(Intent(context, QuranPlaybackService::class.java))
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun canShareNativeImage(): Boolean = true

        @JavascriptInterface
        fun shareImageBase64(
            base64Data: String,
            fileName: String,
            shareText: String,
            targetApp: String
        ): Boolean {
            return try {
                val cleanBase64 = base64Data.substringAfter("base64,", base64Data)
                val bytes = Base64.decode(cleanBase64, Base64.DEFAULT)
                if (bytes.isEmpty()) return false

                val shareDir = File(context.cacheDir, "shared_cards").apply { mkdirs() }
                val cutoff = System.currentTimeMillis() - 3_600_000L
                shareDir.listFiles()?.forEach { old ->
                    if (old.lastModified() < cutoff) {
                        old.delete()
                    }
                }

                val safeName = fileName
                    .replace(Regex("[^a-zA-Z0-9._-]"), "_")
                    .ifBlank { "salat-card.png" }
                val finalName = if (safeName.endsWith(".png", ignoreCase = true)) safeName else "$safeName.png"
                val imageFile = File(shareDir, finalName)
                imageFile.writeBytes(bytes)

                val contentUri = FileProvider.getUriForFile(
                    this@MainActivity,
                    "${context.packageName}.fileprovider",
                    imageFile
                )

                val sendIntent = Intent(Intent.ACTION_SEND).apply {
                    type = "image/png"
                    putExtra(Intent.EXTRA_STREAM, contentUri)
                    if (shareText.isNotBlank()) {
                        putExtra(Intent.EXTRA_TEXT, shareText)
                    }
                    clipData = ClipData.newRawUri(finalName, contentUri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                }

                runOnUiThread {
                    try {
                        if (targetApp.equals("whatsapp", ignoreCase = true)) {
                            val pm = packageManager
                            val waIntent = Intent(sendIntent).setPackage("com.whatsapp")
                            val wabIntent = Intent(sendIntent).setPackage("com.whatsapp.w4b")
                            when {
                                waIntent.resolveActivity(pm) != null -> startActivity(waIntent)
                                wabIntent.resolveActivity(pm) != null -> startActivity(wabIntent)
                                else -> startActivity(Intent.createChooser(sendIntent, "مشاركة البطاقة"))
                            }
                        } else {
                            startActivity(Intent.createChooser(sendIntent, "مشاركة البطاقة"))
                        }
                    } catch (_: Exception) {
                        try {
                            startActivity(Intent.createChooser(sendIntent, "مشاركة البطاقة"))
                        } catch (_: Exception) {
                        }
                    }
                }
                true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun performHaptic(kind: String) {
            runOnUiThread {
                try {
                    if (kind == "tap") {
                        webView.performHapticFeedback(HapticFeedbackConstants.CLOCK_TICK)
                        return@runOnUiThread
                    }
                    val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                        val vm = context.getSystemService(Context.VIBRATOR_MANAGER_SERVICE) as? VibratorManager
                        vm?.defaultVibrator
                    } else {
                        @Suppress("DEPRECATION")
                        context.getSystemService(Context.VIBRATOR_SERVICE) as? Vibrator
                    }
                    if (vibrator?.hasVibrator() == true) {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            when (kind) {
                                "milestone" -> vibrator.vibrate(
                                    VibrationEffect.createWaveform(longArrayOf(0, 20, 44, 28, 56, 42), -1)
                                )
                                "celebrate" -> vibrator.vibrate(
                                    VibrationEffect.createWaveform(longArrayOf(0, 22, 46, 34), -1)
                                )
                                "success" -> vibrator.vibrate(
                                    VibrationEffect.createWaveform(longArrayOf(0, 16, 34, 22), -1)
                                )
                                else -> vibrator.vibrate(
                                    VibrationEffect.createOneShot(18L, VibrationEffect.DEFAULT_AMPLITUDE)
                                )
                            }
                        } else {
                            @Suppress("DEPRECATION")
                            vibrator.vibrate(
                                when (kind) {
                                    "milestone" -> 60L
                                    "celebrate" -> 45L
                                    else -> 22L
                                }
                            )
                        }
                    } else {
                        webView.performHapticFeedback(HapticFeedbackConstants.VIRTUAL_KEY)
                    }
                } catch (_: Exception) {
                }
            }
        }

        @JavascriptInterface
        fun isLowRamDevice(): Boolean {
            return try {
                val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
                am?.isLowRamDevice == true
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun syncTasbihState(jsonStr: String) {
            SalatTasbihWidgetProvider.syncFromWeb(context, jsonStr)
        }

        @JavascriptInterface
        fun getTasbihWidgetState(): String {
            return SalatTasbihWidgetProvider.getWidgetStateJson(context)
        }

        @JavascriptInterface
        fun isPinWidgetSupported(): Boolean {
            return Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
                AppWidgetManager.getInstance(context).isRequestPinAppWidgetSupported
        }

        @JavascriptInterface
        fun requestPinTasbihWidget(): Boolean {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
            return try {
                val manager = AppWidgetManager.getInstance(context)
                if (!manager.isRequestPinAppWidgetSupported) return false
                val provider = ComponentName(context, SalatTasbihWidgetProvider::class.java)
                manager.requestPinAppWidget(provider, null, null)
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun requestPinPrayerWidget(): Boolean {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return false
            return try {
                val manager = AppWidgetManager.getInstance(context)
                if (!manager.isRequestPinAppWidgetSupported) return false
                val provider = ComponentName(context, SalatCircularWidgetProvider::class.java)
                manager.requestPinAppWidget(provider, null, null)
            } catch (_: Exception) {
                false
            }
        }

        @JavascriptInterface
        fun hasNotificationAccess(): Boolean {
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            val enabledInSystem = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                nm?.areNotificationsEnabled() == true
            } else {
                true
            }
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                return enabledInSystem && ContextCompat.checkSelfPermission(
                    context,
                    Manifest.permission.POST_NOTIFICATIONS
                ) == PackageManager.PERMISSION_GRANTED
            }
            return enabledInSystem
        }

        @JavascriptInterface
        fun requestNotificationPermission() {
            runOnUiThread {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
                    ContextCompat.checkSelfPermission(
                        this@MainActivity,
                        Manifest.permission.POST_NOTIFICATIONS
                    ) != PackageManager.PERMISSION_GRANTED
                ) {
                    permissionLauncher.launch(arrayOf(Manifest.permission.POST_NOTIFICATIONS))
                } else {
                    try {
                        val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                            Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).apply {
                                putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                            }
                        } else {
                            Intent(
                                Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                                Uri.parse("package:${context.packageName}")
                            )
                        }
                        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                        context.startActivity(intent)
                    } catch (_: Exception) {
                    }
                }
            }
        }

        @JavascriptInterface
        fun hasAdhanChannelEnabled(): Boolean {
            if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return true
            val nm = context.getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            val channel = nm?.getNotificationChannel(SalatApplication.CHANNEL_ADHAN) ?: return true
            return channel.importance != NotificationManager.IMPORTANCE_NONE
        }

        @JavascriptInterface
        fun openAdhanChannelSettings() {
            try {
                val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS).apply {
                        putExtra(Settings.EXTRA_APP_PACKAGE, context.packageName)
                        putExtra(Settings.EXTRA_CHANNEL_ID, SalatApplication.CHANNEL_ADHAN)
                    }
                } else {
                    Intent(
                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:${context.packageName}")
                    )
                }
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                context.startActivity(intent)
            } catch (_: Exception) {
            }
        }

        @JavascriptInterface
        fun openAppDetailsSettings() {
            try {
                val intent = Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:${context.packageName}")
                ).apply {
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                context.startActivity(intent)
            } catch (_: Exception) {
            }
        }

        @JavascriptInterface
        fun scheduleTestPrayerAlarm(delaySeconds: Int): Boolean {
            return PrayerScheduler.scheduleTestPrayerAlarm(context, delaySeconds)
        }

        @JavascriptInterface
        fun getAlarmDiagnosticsJson(): String {
            return PrayerScheduler.getDiagnosticsJson(context)
        }

        @JavascriptInterface
        fun hasUsageStatsAccess(): Boolean {
            return AppBlockerGuard.hasUsageStatsAccess(context)
        }

        @JavascriptInterface
        fun openUsageStatsSettings() {
            AppBlockerGuard.openUsageStatsSettings(context)
        }

        @JavascriptInterface
        fun isAccessibilityBlockerEnabled(): Boolean {
            return AppBlockerGuard.isAccessibilityBlockerEnabled(context)
        }

        @JavascriptInterface
        fun openAccessibilityBlockerSettings() {
            AppBlockerGuard.openAccessibilitySettings(context)
        }

        @JavascriptInterface
        fun hasAppBlockerAccess(): Boolean {
            return AppBlockerGuard.hasAnyBlockerPermission(context)
        }

        @JavascriptInterface
        fun isOnboardingCompleted(): Boolean {
            return context.getSharedPreferences("salat_native_prefs", Context.MODE_PRIVATE)
                .getBoolean("onboarding_completed_v1", false)
        }

        @JavascriptInterface
        fun setOnboardingCompleted(done: Boolean) {
            context.getSharedPreferences("salat_native_prefs", Context.MODE_PRIVATE)
                .edit()
                .putBoolean("onboarding_completed_v1", done)
                .apply()
            if (done) {
                runOnUiThread {
                    permissionsRequested = false
                    maybeRequestInitialPermissions()
                }
            }
        }

        @JavascriptInterface
        fun getAppVersionInfo(): String {
            return try {
                val pInfo = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                    packageManager.getPackageInfo(
                        packageName,
                        PackageManager.PackageInfoFlags.of(0L)
                    )
                } else {
                    @Suppress("DEPRECATION")
                    packageManager.getPackageInfo(packageName, 0)
                }
                val versionCode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
                    pInfo.longVersionCode.toInt()
                } else {
                    @Suppress("DEPRECATION")
                    pInfo.versionCode
                }
                val repoResId = resources.getIdentifier("salat_github_repo", "string", packageName)
                val repo = if (repoResId != 0) getString(repoResId).trim() else ""
                JSONObject().apply {
                    put("versionName", pInfo.versionName ?: "1.0.0")
                    put("versionCode", versionCode)
                    put("githubRepo", repo)
                }.toString()
            } catch (_: Exception) {
                "{\"versionName\":\"1.0.0\",\"versionCode\":1,\"githubRepo\":\"\"}"
            }
        }

        @JavascriptInterface
        fun hasInstallPackagesAccess(): Boolean {
            return Build.VERSION.SDK_INT < Build.VERSION_CODES.O ||
                packageManager.canRequestPackageInstalls()
        }

        @JavascriptInterface
        fun openInstallPackagesSettings() {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                try {
                    val intent = Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:${context.packageName}")
                    ).apply {
                        addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    context.startActivity(intent)
                } catch (_: Exception) {
                }
            }
        }

        private fun emitUpdateProgress(status: String, progress: Int, message: String = "") {
            val payload = JSONObject().apply {
                put("status", status)
                put("progress", progress)
                put("message", message)
            }.toString()
            if (::webView.isInitialized) {
                webView.post {
                    webView.evaluateJavascript(
                        "window.__onSalatUpdateProgress && window.__onSalatUpdateProgress($payload);",
                        null
                    )
                }
            }
        }

        @JavascriptInterface
        fun downloadAndInstallApk(apkUrl: String): Boolean {
            val cleanUrl = apkUrl.trim()
            if (!cleanUrl.startsWith("https://")) {
                emitUpdateProgress("error", 0, "رابط التحديث غير صالح")
                return false
            }

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
                !packageManager.canRequestPackageInstalls()
            ) {
                emitUpdateProgress(
                    "needs_permission",
                    0,
                    "اسمح للتطبيق بتثبيت التحديثات ثم أعد الضغط للتثبيت"
                )
                openInstallPackagesSettings()
                return false
            }

            Thread {
                emitUpdateProgress("downloading", 2, "جارٍ تحميل التحديث الجديد...")
                var conn: HttpURLConnection? = null
                try {
                    var currentUrl = cleanUrl
                    var redirects = 0
                    while (redirects < 5) {
                        val url = URL(currentUrl)
                        conn = (url.openConnection() as HttpURLConnection).apply {
                            connectTimeout = 15000
                            readTimeout = 60000
                            instanceFollowRedirects = false
                            setRequestProperty("User-Agent", "Salat-Android-Updater")
                        }
                        val code = conn.responseCode
                        if (code in 300..399) {
                            val loc = conn.getHeaderField("Location")
                            conn.disconnect()
                            if (loc.isNullOrBlank()) break
                            currentUrl = loc
                            redirects++
                        } else {
                            break
                        }
                    }

                    val activeConn = conn ?: throw Exception("Connection unavailable")
                    if (activeConn.responseCode !in 200..299) {
                        throw Exception("HTTP ${activeConn.responseCode}")
                    }

                    val totalBytes = activeConn.contentLengthLong
                    val updateDir = File(context.cacheDir, "apk_updates").apply { mkdirs() }
                    val apkFile = File(updateDir, "salat-update.apk")

                    activeConn.inputStream.use { input ->
                        FileOutputStream(apkFile).use { output ->
                            val buf = ByteArray(16 * 1024)
                            var downloaded = 0L
                            var lastPct = 2
                            while (true) {
                                val read = input.read(buf)
                                if (read == -1) break
                                output.write(buf, 0, read)
                                downloaded += read
                                if (totalBytes > 0) {
                                    val pct = ((downloaded * 100L) / totalBytes).toInt().coerceIn(2, 99)
                                    if (pct >= lastPct + 3 || pct == 99) {
                                        lastPct = pct
                                        emitUpdateProgress("downloading", pct, "جارٍ التحميل ($pct%)")
                                    }
                                }
                            }
                            output.flush()
                        }
                    }

                    emitUpdateProgress("installing", 100, "جارٍ فتح مثبت التحديث...")
                    val apkUri = FileProvider.getUriForFile(
                        this@MainActivity,
                        "${context.packageName}.fileprovider",
                        apkFile
                    )
                    val installIntent = Intent(Intent.ACTION_VIEW).apply {
                        setDataAndType(apkUri, "application/vnd.android.package-archive")
                        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
                    }
                    runOnUiThread {
                        startActivity(installIntent)
                    }
                } catch (_: Exception) {
                    emitUpdateProgress("error", 0, "تعذّر تحميل التحديث، تأكد من الاتصال بالإنترنت")
                } finally {
                    try {
                        conn?.disconnect()
                    } catch (_: Exception) {
                    }
                }
            }.start()
            return true
        }
    }
}
