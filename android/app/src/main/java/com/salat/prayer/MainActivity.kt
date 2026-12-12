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
import androidx.webkit.WebViewAssetLoader
import java.io.ByteArrayInputStream
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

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
    private var promptedOverlayThisSession = false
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
        promptOverlayPermissionIfNeeded()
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
                if (::webView.isInitialized && webView.canGoBack()) {
                    webView.goBack()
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
            setBackgroundColor(Color.parseColor("#0D1522"))
            overScrollMode = View.OVER_SCROLL_NEVER
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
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

    private fun maybeRequestInitialPermissions() {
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
        if (::webView.isInitialized) {
            injectNativeSyncBridge(webView)
        }
        SalatCircularWidgetProvider.updateAllWidgets(this)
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
        try {
            stopService(Intent(this, QuranPlaybackService::class.java))
        } catch (_: Exception) {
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

        try {
            val conn = (URL(upstreamUrl).openConnection() as HttpURLConnection).apply {
                connectTimeout = 8000
                readTimeout = 10000
                setRequestProperty("Accept", "application/json")
            }
            if (conn.responseCode in 200..299) {
                val bytes = conn.inputStream.readBytes()
                if (isValidJsonPayload(bytes)) {
                    cacheFile.writeBytes(bytes)
                    return WebResourceResponse(
                        "application/json",
                        "UTF-8",
                        200,
                        "OK",
                        mapOf("Content-Type" to "application/json; charset=utf-8"),
                        ByteArrayInputStream(bytes)
                    )
                }
            }
        } catch (_: Exception) {
        }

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
                var pendingNative = window.SalatNative.consumeConfirmedPrayers();
                if (pendingNative && pendingNative !== '[]') {
                  var list = JSON.parse(pendingNative);
                  if (Array.isArray(list) && list.length > 0) {
                    var logs = JSON.parse(localStorage.getItem('prayer_app_completed_v1') || '{}');
                    var locks = JSON.parse(localStorage.getItem('prayer_app_pending_locks_v1') || '[]');
                    list.forEach(function(item) {
                      if (!logs[item.dateKey]) logs[item.dateKey] = {};
                      logs[item.dateKey][item.prayerId] = true;
                      var k = item.dateKey + '-' + item.prayerId;
                      locks = locks.filter(function(l) { return l.key !== k; });
                    });
                    localStorage.setItem('prayer_app_completed_v1', JSON.stringify(logs));
                    localStorage.setItem('prayer_app_pending_locks_v1', JSON.stringify(locks));
                    var existingQueue = Array.isArray(window.__salatPendingRewardConfirmations)
                      ? window.__salatPendingRewardConfirmations
                      : [];
                    window.__salatPendingRewardConfirmations = existingQueue.concat(list);
                    window.dispatchEvent(new CustomEvent('salat-native-synced', { detail: list }));
                  }
                }
                if (!window.__salatNativeHooked) {
                  window.__salatNativeHooked = true;
                  var origSetItem = localStorage.setItem.bind(localStorage);
                  localStorage.setItem = function(k, v) {
                    origSetItem(k, v);
                    if (k === 'prayer_app_city_v1') window.SalatNative.syncCity(v);
                    if (k === 'prayer_app_completed_v1') window.SalatNative.syncCompleted(v);
                    if (k === 'prayer_app_settings_v1') window.SalatNative.syncSettings(v);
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
        val needed = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                != PackageManager.PERMISSION_GRANTED
            ) {
                needed.add(Manifest.permission.POST_NOTIFICATIONS)
            }
        }
        if (needed.isNotEmpty()) {
            permissionLauncher.launch(needed.toTypedArray())
        } else {
            promptOverlayPermissionIfNeeded()
        }
    }

    private fun promptOverlayPermissionIfNeeded() {
        if (PrayerScheduler.getSettings(this).reminderMode != "strict_lock") {
            promptBatteryAndAlarmPermissions()
            return
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(this)) {
            if (promptedOverlayThisSession) return
            promptedOverlayThisSession = true

            AlertDialog.Builder(this)
                .setTitle("تفعيل شاشة الأذان والتذكير فوق التطبيقات")
                .setMessage("لتظهر شاشة الأذان وقفل التذكير تلقائياً عندما تكون خارج التطبيق أو أثناء سكون الهاتف، يُرجى تفعيل إذن «الظهور فوق التطبيقات الأخرى».")
                .setPositiveButton("تفعيل الآن") { _, _ ->
                    val intent = Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:$packageName")
                    )
                    startActivity(intent)
                    promptBatteryAndAlarmPermissions()
                }
                .setNegativeButton("لاحقاً") { _, _ ->
                    promptBatteryAndAlarmPermissions()
                }
                .show()
        } else {
            promptBatteryAndAlarmPermissions()
        }
    }

    private fun promptBatteryAndAlarmPermissions() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            val am = getSystemService(AlarmManager::class.java)
            if (am != null && !am.canScheduleExactAlarms()) {
                try {
                    startActivity(Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM))
                    return
                } catch (_: Exception) {
                }
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as? NotificationManager
            if (nm != null && !nm.canUseFullScreenIntent()) {
                try {
                    startActivity(
                        Intent(
                            Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT,
                            Uri.parse("package:$packageName")
                        )
                    )
                    return
                } catch (_: Exception) {
                }
            }
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            val pm = getSystemService(PowerManager::class.java)
            if (pm != null && !pm.isIgnoringBatteryOptimizations(packageName)) {
                try {
                    val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                        data = Uri.parse("package:$packageName")
                    }
                    startActivity(intent)
                } catch (_: Exception) {
                }
            }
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
    }
}
