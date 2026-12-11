package com.salat.prayer

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RadialGradient
import android.graphics.RectF
import android.graphics.Shader
import android.os.SystemClock
import android.util.AttributeSet
import android.view.View
import kotlin.math.PI
import kotlin.math.cos
import kotlin.math.max
import kotlin.math.min
import kotlin.math.pow
import kotlin.math.sin

class AdhanMinaretStageView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null,
    defStyleAttr: Int = 0
) : View(context, attrs, defStyleAttr) {

    private data class AcousticWave(
        var radius: Float,
        var maxRadius: Float,
        var speed: Float,
        var strength: Float,
        var phaseOffset: Float
    )

    private val density = resources.displayMetrics.density
    private val bgGlowPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val minaretPaint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG)
    private val vignettePaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val coronaPaint = Paint(Paint.ANTI_ALIAS_FLAG)
    private val waveBloomPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }
    private val waveCorePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
    }

    private val wavePath = Path()
    private val minaretDest = RectF()
    private val maskMatrix = Matrix()

    private val minaretBitmap: Bitmap? = try {
        BitmapFactory.decodeResource(resources, R.drawable.minaret_clean)
    } catch (_: Exception) {
        null
    }

    private val waves = mutableListOf(
        AcousticWave(radius = 26f * density, maxRadius = 280f * density, speed = 44f * density, strength = 0.56f, phaseOffset = 0.3f),
        AcousticWave(radius = 96f * density, maxRadius = 280f * density, speed = 43f * density, strength = 0.48f, phaseOffset = 1.7f),
        AcousticWave(radius = 168f * density, maxRadius = 280f * density, speed = 42f * density, strength = 0.40f, phaseOffset = 3.1f)
    )

    private var lastFrameMs = SystemClock.uptimeMillis()
    private var spawnAccumulator = 0f
    private var smoothRms = 0.22f
    private var prevRms = 0.22f
    private var isAnimating = false

    private val frameTick = object : Runnable {
        override fun run() {
            if (!isAnimating) return
            invalidate()
            postOnAnimation(this)
        }
    }

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        isAnimating = true
        lastFrameMs = SystemClock.uptimeMillis()
        postOnAnimation(frameTick)
    }

    override fun onDetachedFromWindow() {
        isAnimating = false
        removeCallbacks(frameTick)
        super.onDetachedFromWindow()
    }

    override fun onSizeChanged(w: Int, h: Int, oldw: Int, oldh: Int) {
        super.onSizeChanged(w, h, oldw, oldh)
        if (w <= 0 || h <= 0) return

        // Ambient twilight halo matching Web radial-gradient(circle at 50% 42%, ...)
        val radius = max(w, h) * 0.72f
        bgGlowPaint.shader = RadialGradient(
            w * 0.5f,
            h * 0.42f,
            radius,
            intArrayOf(
                Color.argb(24, 244, 184, 88),
                Color.argb(145, 16, 23, 36),
                Color.rgb(9, 14, 21)
            ),
            floatArrayOf(0f, 0.48f, 0.90f),
            Shader.TileMode.CLAMP
        )

        // Minaret stage matching Web h-[min(86vh,780px)] aspect-[3/4] pt-20 pb-4
        val topPad = 80f * density
        val bottomPad = 16f * density
        val stageH = min(h * 0.86f, 780f * density)
        val stageW = stageH * 0.75f
        val availCenterY = topPad + (h - topPad - bottomPad) * 0.5f

        minaretDest.set(
            w * 0.5f - stageW * 0.5f,
            availCenterY - stageH * 0.5f,
            w * 0.5f + stageW * 0.5f,
            availCenterY + stageH * 0.5f
        )

        // Seamless radial elliptical vignette blending minaret edges cleanly into #090E15
        val centerX = minaretDest.centerX()
        val centerY = minaretDest.top + minaretDest.height() * 0.52f
        val rx = minaretDest.width() * 0.50f
        val ry = minaretDest.height() * 0.54f

        val vignetteShader = RadialGradient(
            0f,
            0f,
            1f,
            intArrayOf(
                Color.TRANSPARENT,
                Color.argb(90, 9, 14, 21),
                Color.rgb(9, 14, 21)
            ),
            floatArrayOf(0.44f, 0.70f, 0.92f),
            Shader.TileMode.CLAMP
        )
        maskMatrix.reset()
        maskMatrix.setScale(rx, ry)
        maskMatrix.postTranslate(centerX, centerY)
        vignetteShader.setLocalMatrix(maskMatrix)
        vignettePaint.shader = vignetteShader
    }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val w = width.toFloat()
        val h = height.toFloat()
        if (w <= 0f || h <= 0f) return

        val nowMs = SystemClock.uptimeMillis()
        val dt = ((nowMs - lastFrameMs) / 1000f).coerceIn(0.001f, 0.05f)
        lastFrameMs = nowMs

        // 1. Deep night sky + warm twilight halo
        canvas.drawColor(Color.rgb(9, 14, 21))
        canvas.drawRect(0f, 0f, w, h, bgGlowPaint)

        // 2. Minaret artwork + seamless elliptical edge fade into #090E15
        minaretBitmap?.let { bmp ->
            val bmpRatio = bmp.width.toFloat() / bmp.height.toFloat()
            val destW = minaretDest.width()
            val destH = minaretDest.height()
            val drawW: Float
            val drawH: Float
            if (destW / destH > bmpRatio) {
                drawH = destH
                drawW = destH * bmpRatio
            } else {
                drawW = destW
                drawH = destW / bmpRatio
            }
            val imgRect = RectF(
                minaretDest.centerX() - drawW * 0.5f,
                minaretDest.centerY() - drawH * 0.5f,
                minaretDest.centerX() + drawW * 0.5f,
                minaretDest.centerY() + drawH * 0.5f
            )
            canvas.drawBitmap(bmp, null, imgRect, minaretPaint)
            canvas.drawRect(0f, 0f, w, h, vignettePaint)
        }

        // 3. Acoustic wavefronts radiating from the minaret crescent summit
        val cx = minaretDest.centerX()
        val cy = minaretDest.top + minaretDest.height() * 0.215f
        val maxRadius = max(240f * density, min(w * 0.62f, h * 0.46f))

        // Gentle organic cadence breathing smoothly during Adhan
        val tSec = nowMs / 1000f
        val targetRms = 0.24f + 0.14f * sin(tSec * 1.9f) + 0.07f * sin(tSec * 4.3f)
        smoothRms += (targetRms - smoothRms) * min(1f, dt * 8f)
        val rise = smoothRms - prevRms
        prevRms = smoothRms

        spawnAccumulator += dt * (1.25f + smoothRms * 1.5f)
        if ((spawnAccumulator >= 0.72f || (rise > 0.04f && spawnAccumulator >= 0.30f)) && waves.size < 9) {
            spawnAccumulator = 0f
            waves.add(
                AcousticWave(
                    radius = 10f * density,
                    maxRadius = maxRadius,
                    speed = (38f + smoothRms * 26f) * density,
                    strength = min(1f, 0.38f + smoothRms * 0.65f),
                    phaseOffset = (tSec * 2f) % (2f * PI.toFloat())
                )
            )
        }

        // Soft warm amber corona around the crescent summit
        val glowRadius = (36f + smoothRms * 34f) * density
        coronaPaint.shader = RadialGradient(
            cx,
            cy,
            glowRadius,
            intArrayOf(
                Color.argb(((0.24f + smoothRms * 0.26f) * 255).toInt(), 255, 226, 173),
                Color.argb(((0.09f + smoothRms * 0.11f) * 255).toInt(), 244, 184, 88),
                Color.TRANSPARENT
            ),
            floatArrayOf(0f, 0.5f, 1f),
            Shader.TileMode.CLAMP
        )
        canvas.drawCircle(cx, cy, glowRadius, coronaPaint)

        // Expanding acoustic arcs across the sky
        val segments = 72
        val startAngle = (-PI * 1.18).toFloat()
        val sweepAngle = (PI * 1.36).toFloat()

        for (i in waves.indices.reversed()) {
            val wave = waves[i]
            wave.radius += wave.speed * dt
            wave.maxRadius = maxRadius

            val progress = wave.radius / wave.maxRadius
            if (progress >= 1f) {
                waves.removeAt(i)
                continue
            }

            val fadeIn = min(1f, wave.radius / (22f * density))
            val fadeOut = (1f - progress).pow(1.55f)
            val baseAlpha = fadeIn * fadeOut * wave.strength
            if (baseAlpha <= 0.006f) continue

            val microRipple = (1.1f + smoothRms * 1.2f) * density * (1f - progress * 0.45f)

            wavePath.reset()
            for (s in 0..segments) {
                val angle = startAngle + (s.toFloat() / segments) * sweepAngle
                val wobble = sin(angle * 4f + wave.phaseOffset + tSec * 2.4f) * microRipple
                val r = wave.radius + wobble
                val x = cx + cos(angle) * r
                val y = cy + sin(angle) * r
                if (s == 0) wavePath.moveTo(x, y) else wavePath.lineTo(x, y)
            }

            // Outer soft glow
            waveBloomPaint.strokeWidth = 4.0f * density * wave.strength * (1f - progress * 0.45f)
            waveBloomPaint.color = Color.argb((baseAlpha * 0.17f * 255).toInt().coerceIn(0, 255), 244, 184, 88)
            canvas.drawPath(wavePath, waveBloomPaint)

            // Crisp bright wavefront core
            waveCorePaint.strokeWidth = 1.4f * density
            waveCorePaint.color = Color.argb((baseAlpha * 0.72f * 255).toInt().coerceIn(0, 255), 255, 229, 180)
            canvas.drawPath(wavePath, waveCorePaint)
        }
    }
}
