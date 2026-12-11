import React, { useEffect, useRef } from 'react';
import { adhanAudio } from '../utils/adhanAudio';

interface AcousticWave {
  radius: number;
  maxRadius: number;
  speed: number;
  strength: number;
  phaseOffset: number;
}

interface MinaretWavesCanvasProps {
  anchorRef?: React.RefObject<HTMLElement | null>;
}

export const MinaretWavesCanvas: React.FC<MinaretWavesCanvasProps> = ({ anchorRef }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let animationFrameId = 0;
    let lastTimestamp = performance.now();
    let smoothRms = 0.2;
    let smoothWarmth = 0.25;
    let spawnAccumulator = 0;
    let prevRms = 0;

    // Seed gentle initial acoustic wavefronts radiating from the minaret lantern
    const waves: AcousticWave[] = [
      { radius: 26, maxRadius: 280, speed: 44, strength: 0.56, phaseOffset: 0.3 },
      { radius: 96, maxRadius: 280, speed: 43, strength: 0.48, phaseOffset: 1.7 },
      { radius: 168, maxRadius: 280, speed: 42, strength: 0.4, phaseOffset: 3.1 },
    ];

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const observer = new ResizeObserver(resize);
    observer.observe(canvas);

    const drawFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTimestamp) / 1000));
      lastTimestamp = now;

      const rect = canvas.getBoundingClientRect();
      const width = rect.width;
      const height = rect.height;
      if (width <= 0 || height <= 0) {
        animationFrameId = requestAnimationFrame(drawFrame);
        return;
      }

      ctx.clearRect(0, 0, width, height);

      // Measure actual rendered minaret box so waves originate directly from the crescent spire
      let cx = width * 0.5;
      let cy = height * 0.28;
      const anchorEl = anchorRef?.current;
      if (anchorEl) {
        const anchorRect = anchorEl.getBoundingClientRect();
        if (anchorRect.width > 0 && anchorRect.height > 0) {
          cx = anchorRect.left + anchorRect.width * 0.5 - rect.left;
          cy = anchorRect.top + anchorRect.height * 0.215 - rect.top;
        }
      }

      const maxRadius = Math.max(240, Math.min(width * 0.62, height * 0.46));

      const telemetry = adhanAudio.getVoiceTelemetry();
      const targetRms = telemetry.active
        ? Math.max(0.18, telemetry.rms)
        : 0.16 + 0.04 * Math.sin(now * 0.0018);
      const targetWarmth = telemetry.active ? telemetry.warmth : 0.22;

      smoothRms += (targetRms - smoothRms) * Math.min(1, dt * 10);
      smoothWarmth += (targetWarmth - smoothWarmth) * Math.min(1, dt * 8);

      if (!prefersReducedMotion) {
        const rise = smoothRms - prevRms;
        prevRms = smoothRms;
        spawnAccumulator += dt * (1.2 + smoothRms * 1.55);

        const shouldEmit =
          (spawnAccumulator >= 0.72 || (rise > 0.05 && spawnAccumulator >= 0.3)) &&
          waves.length < 9;

        if (shouldEmit) {
          spawnAccumulator = 0;
          waves.push({
            radius: 10,
            maxRadius,
            speed: 38 + smoothRms * 24,
            strength: Math.min(1, 0.36 + smoothRms * 0.72),
            phaseOffset: (now * 0.002) % (Math.PI * 2),
          });
        }
      }

      // Soft warm amber corona breathing subtly around the minaret summit
      const glowRadius = 36 + smoothRms * 34;
      const corona = ctx.createRadialGradient(cx, cy, 2, cx, cy, glowRadius);
      corona.addColorStop(0, `rgba(255, 226, 173, ${0.24 + smoothRms * 0.28})`);
      corona.addColorStop(0.5, `rgba(244, 184, 88, ${0.09 + smoothRms * 0.12})`);
      corona.addColorStop(1, 'rgba(244, 184, 88, 0)');
      ctx.fillStyle = corona;
      ctx.beginPath();
      ctx.arc(cx, cy, glowRadius, 0, Math.PI * 2);
      ctx.fill();

      // Expanding acoustic wavefronts radiating freely across the night sky
      for (let i = waves.length - 1; i >= 0; i--) {
        const wave = waves[i];
        if (!prefersReducedMotion) {
          wave.radius += wave.speed * dt;
        }
        wave.maxRadius = maxRadius;

        const progress = wave.radius / wave.maxRadius;
        if (progress >= 1) {
          waves.splice(i, 1);
          continue;
        }

        const fadeIn = Math.min(1, wave.radius / 22);
        const fadeOut = Math.pow(1 - progress, 1.55);
        const baseAlpha = fadeIn * fadeOut * wave.strength;
        if (baseAlpha <= 0.005) continue;

        const segments = 84;
        const startAngle = -Math.PI * 1.18;
        const sweepAngle = Math.PI * 1.36;
        const microRipple = (0.9 + smoothWarmth * 1.35) * (1 - progress * 0.45);

        ctx.save();
        ctx.lineCap = 'round';

        // Outer soft atmospheric bloom
        ctx.lineWidth = 4.2 * wave.strength * (1 - progress * 0.45);
        ctx.strokeStyle = `rgba(244, 184, 88, ${baseAlpha * 0.16})`;
        ctx.beginPath();
        for (let s = 0; s <= segments; s++) {
          const angle = startAngle + (s / segments) * sweepAngle;
          const wobble = Math.sin(angle * 4 + wave.phaseOffset + now * 0.0024) * microRipple;
          const r = wave.radius + wobble;
          const x = cx + Math.cos(angle) * r;
          const y = cy + Math.sin(angle) * r;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();

        // Crisp core wavefront tapering smoothly
        const grad = ctx.createRadialGradient(
          cx,
          cy - wave.radius * 0.35,
          wave.radius * 0.2,
          cx,
          cy,
          wave.radius * 1.08
        );
        grad.addColorStop(0, `rgba(255, 229, 180, ${baseAlpha * 0.74})`);
        grad.addColorStop(0.65, `rgba(244, 184, 88, ${baseAlpha * 0.44})`);
        grad.addColorStop(1, `rgba(244, 184, 88, ${baseAlpha * 0.04})`);

        ctx.lineWidth = 1.35;
        ctx.strokeStyle = grad;
        ctx.beginPath();
        for (let s = 0; s <= segments; s++) {
          const angle = startAngle + (s / segments) * sweepAngle;
          const wobble = Math.sin(angle * 4 + wave.phaseOffset + now * 0.0024) * microRipple;
          const r = wave.radius + wobble;
          const x = cx + Math.cos(angle) * r;
          const y = cy + Math.sin(angle) * r;
          if (s === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
        ctx.restore();
      }

      animationFrameId = requestAnimationFrame(drawFrame);
    };

    animationFrameId = requestAnimationFrame(drawFrame);

    return () => {
      cancelAnimationFrame(animationFrameId);
      observer.disconnect();
    };
  }, [anchorRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="absolute inset-0 w-full h-full pointer-events-none"
    />
  );
};
