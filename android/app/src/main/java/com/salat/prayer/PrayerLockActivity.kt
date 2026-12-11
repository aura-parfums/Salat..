package com.salat.prayer

import android.app.KeyguardManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.os.Bundle
import android.view.View
import android.view.WindowManager
import android.widget.Button
import android.widget.ImageView
import android.widget.TextView
import androidx.activity.OnBackPressedCallback
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat

class PrayerLockActivity : AppCompatActivity() {

    private var isConfirmed = false
    private var prayerId = "maghrib"
    private var dateKey = ""

    private val dismissReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            isConfirmed = true
            finish()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true)
            setTurnScreenOn(true)
            val km = getSystemService(Context.KEYGUARD_SERVICE) as? KeyguardManager
            km?.requestDismissKeyguard(this, null)
        } else {
            @Suppress("DEPRECATION")
            window.addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED or
                    WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON or
                    WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD or
                    WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            )
        }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        setContentView(R.layout.overlay_prayer_lock)

        prayerId = intent.getStringExtra("prayerId") ?: "maghrib"
        val prayerNameAr = intent.getStringExtra("prayerNameAr") ?: "المغرب"
        val cityNameAr = intent.getStringExtra("cityNameAr") ?: "الدار البيضاء"
        val time24h = intent.getStringExtra("time24h") ?: ""
        dateKey = intent.getStringExtra("dateKey") ?: ""
        val reminderMode = intent.getBooleanExtra("reminderMode", false)

        val adhanContainer = findViewById<View>(R.id.adhanContainer)
        val reminderContainer = findViewById<View>(R.id.reminderContainer)
        val adhanTitle = findViewById<TextView>(R.id.adhanPrayerTitle)
        val adhanCity = findViewById<TextView>(R.id.adhanCityText)
        val btnCloseAdhan = findViewById<Button>(R.id.btnCloseAdhan)
        val reminderPrayerName = findViewById<TextView>(R.id.reminderPrayerName)
        val reminderPrayerTime = findViewById<TextView>(R.id.reminderPrayerTime)
        val reminderMosqueImage = findViewById<ImageView>(R.id.reminderMosqueImage)
        val btnConfirmPrayer = findViewById<Button>(R.id.btnConfirmPrayer)

        adhanTitle.text = "صلاة $prayerNameAr"
        adhanCity.text = cityNameAr
        reminderPrayerName.text = "صلاة $prayerNameAr"
        reminderPrayerTime.text = time24h
        reminderMosqueImage.setImageResource(
            when (prayerId) {
                "fajr" -> R.drawable.mosque_fajr
                "dhuhr" -> R.drawable.mosque_dhuhr
                "asr" -> R.drawable.mosque_asr
                "maghrib" -> R.drawable.mosque_maghrib
                else -> R.drawable.mosque_isha
            }
        )

        if (reminderMode) {
            adhanContainer.visibility = View.GONE
            reminderContainer.visibility = View.VISIBLE
        }

        btnCloseAdhan.setOnClickListener {
            adhanContainer.visibility = View.GONE
            reminderContainer.visibility = View.VISIBLE
            try {
                startService(
                    Intent(this, PrayerOverlayService::class.java)
                        .setAction(PrayerOverlayService.ACTION_STOP_AUDIO_ONLY)
                )
            } catch (_: Exception) {
            }
        }

        btnConfirmPrayer.setOnClickListener {
            isConfirmed = true
            PrayerScheduler.markPrayerConfirmedNatively(this, dateKey, prayerId)
            stopService(Intent(this, PrayerOverlayService::class.java))
            finish()
        }

        // Completely block system Back button while unconfirmed
        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // Intentionally blocked until prayer is confirmed
            }
        })

        ContextCompat.registerReceiver(
            this,
            dismissReceiver,
            IntentFilter(PrayerOverlayService.ACTION_DISMISS_LOCK_ACTIVITY),
            ContextCompat.RECEIVER_NOT_EXPORTED
        )
    }

    override fun onDestroy() {
        try {
            unregisterReceiver(dismissReceiver)
        } catch (_: Exception) {
        }
        super.onDestroy()
    }
}
