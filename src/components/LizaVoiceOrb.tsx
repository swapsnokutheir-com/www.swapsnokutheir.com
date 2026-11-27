import { useEffect, useRef } from 'react';

export type LizaOrbState =
  | 'idle'
  | 'connecting'
  | 'listening'
  | 'speaking'
  | 'thinking'
  | 'reconnecting'
  | 'error';
export type LizaWaveState = LizaOrbState | 'transcribing';

interface LizaVoiceOrbProps {
  state: LizaOrbState;
  analyser?: AnalyserNode | null;
  size?: number;
  className?: string;
}

export function LizaVoiceOrb({ state, analyser = null, size = 216, className = '' }: LizaVoiceOrbProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<LizaOrbState>(state);
  const analyserRef = useRef<AnalyserNode | null>(analyser);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    analyserRef.current = analyser;
  }, [analyser]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    let smoothedBass = 0;
    let smoothedMid = 0;
    let smoothedHigh = 0;
    let smoothedAmp = 0;
    let freqData: Uint8Array<ArrayBuffer> | null = null;
    const startTime = performance.now();

    const drawFluidRing = (
      cx: number,
      cy: number,
      baseR: number,
      phaseOffset: number,
      deform: number,
      tilt: number,
      pointsCount: number
    ) => {
      const pts: Array<{ x: number; y: number }> = [];
      for (let i = 0; i < pointsCount; i++) {
        const theta = (i / pointsCount) * Math.PI * 2;
        const w1 = Math.sin(theta * 2 + phaseOffset * 1.1) * (0.42 + smoothedBass * 1.15);
        const w2 = Math.cos(theta * 3 - phaseOffset * 1.55) * (0.34 + smoothedMid * 1.05);
        const w3 = Math.sin(theta * 5 + phaseOffset * 2.1 + tilt) * (0.16 + smoothedHigh * 0.85);
        const radius = baseR * (1 + deform * (w1 + w2 + w3));
        pts.push({
          x: cx + Math.cos(theta) * radius,
          y: cy + Math.sin(theta) * radius,
        });
      }

      ctx.beginPath();
      for (let i = 0; i < pts.length; i++) {
        const curr = pts[i];
        const next = pts[(i + 1) % pts.length];
        const midX = (curr.x + next.x) * 0.5;
        const midY = (curr.y + next.y) * 0.5;
        if (i === 0) {
          const prev = pts[pts.length - 1];
          ctx.moveTo((prev.x + curr.x) * 0.5, (prev.y + curr.y) * 0.5);
        }
        ctx.quadraticCurveTo(curr.x, curr.y, midX, midY);
      }
      ctx.closePath();
    };

    const render = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(size * dpr);
      const targetH = Math.round(size * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, size, size);

      const t = (now - startTime) * 0.001;
      const mode = stateRef.current;
      const node = analyserRef.current;

      let bass = 0;
      let mid = 0;
      let high = 0;
      let amp = 0;

      if (node) {
        if (!freqData || freqData.length !== node.frequencyBinCount) {
          freqData = new Uint8Array(new ArrayBuffer(node.frequencyBinCount));
        }
        node.getByteFrequencyData(freqData);
        const len = freqData.length;
        const bEnd = Math.max(2, Math.floor(len * 0.16));
        const mEnd = Math.max(bEnd + 2, Math.floor(len * 0.5));
        let bSum = 0;
        let mSum = 0;
        let hSum = 0;
        for (let i = 0; i < len; i++) {
          const v = freqData[i] / 255;
          if (i < bEnd) bSum += v;
          else if (i < mEnd) mSum += v;
          else hSum += v;
        }
        bass = bSum / bEnd;
        mid = mSum / Math.max(1, mEnd - bEnd);
        high = hSum / Math.max(1, len - mEnd);
        amp = bass * 0.48 + mid * 0.36 + high * 0.16;
      } else if (mode === 'speaking') {
        bass = 0.24 + 0.14 * Math.sin(t * 5.2);
        mid = 0.22 + 0.12 * Math.cos(t * 7.1);
        high = 0.12 + 0.08 * Math.sin(t * 9.3);
        amp = 0.22 + 0.1 * Math.sin(t * 4.4);
      } else if (mode === 'connecting' || mode === 'thinking' || mode === 'reconnecting') {
        bass = 0.14 + 0.06 * Math.sin(t * 3.1);
        mid = 0.11 + 0.05 * Math.cos(t * 3.6);
        high = 0.06;
        amp = 0.13;
      }

      const rate = 0.16;
      smoothedBass += (bass - smoothedBass) * rate;
      smoothedMid += (mid - smoothedMid) * rate;
      smoothedHigh += (high - smoothedHigh) * rate;
      smoothedAmp += (amp - smoothedAmp) * rate;

      const cx = size * 0.5;
      const cy = size * 0.5;
      const breath = Math.sin(t * 1.55) * 0.025;
      const baseRadius = size * 0.31 * (1 + breath + smoothedAmp * 0.18);
      const speedScale =
        mode === 'speaking'
          ? 1.85
          : mode === 'listening'
          ? 1.3
          : mode === 'reconnecting' || mode === 'connecting'
          ? 1.65
          : 0.65;
      const deformAmount =
        mode === 'speaking'
          ? 0.055 + smoothedAmp * 0.11
          : mode === 'listening'
          ? 0.032 + smoothedAmp * 0.085
          : mode === 'connecting' || mode === 'thinking' || mode === 'reconnecting'
          ? 0.045
          : 0.022;

      // Subtle atmospheric ambient halo calibrated for Dark Navy #17243A
      const haloGrad = ctx.createRadialGradient(cx, cy, baseRadius * 0.4, cx, cy, size * 0.48);
      if (mode === 'error') {
        haloGrad.addColorStop(0, 'rgba(199, 91, 85, 0.26)');
        haloGrad.addColorStop(0.6, 'rgba(199, 91, 85, 0.08)');
        haloGrad.addColorStop(1, 'rgba(23, 36, 58, 0)');
      } else if (mode === 'reconnecting') {
        haloGrad.addColorStop(0, 'rgba(217, 154, 69, 0.28)');
        haloGrad.addColorStop(0.6, 'rgba(214, 193, 154, 0.10)');
        haloGrad.addColorStop(1, 'rgba(23, 36, 58, 0)');
      } else if (mode === 'speaking') {
        haloGrad.addColorStop(0, `rgba(214, 193, 154, ${0.32 + smoothedAmp * 0.2})`);
        haloGrad.addColorStop(0.55, 'rgba(184, 170, 150, 0.12)');
        haloGrad.addColorStop(1, 'rgba(23, 36, 58, 0)');
      } else if (mode === 'listening') {
        haloGrad.addColorStop(0, `rgba(247, 245, 240, ${0.24 + smoothedAmp * 0.18})`);
        haloGrad.addColorStop(0.55, 'rgba(214, 193, 154, 0.09)');
        haloGrad.addColorStop(1, 'rgba(23, 36, 58, 0)');
      } else {
        haloGrad.addColorStop(0, 'rgba(214, 193, 154, 0.18)');
        haloGrad.addColorStop(0.6, 'rgba(184, 170, 150, 0.06)');
        haloGrad.addColorStop(1, 'rgba(23, 36, 58, 0)');
      }
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, size * 0.48, 0, Math.PI * 2);
      ctx.fill();

      // Layer 1: Soft outer champagne veil
      drawFluidRing(cx, cy, baseRadius * 1.14, t * speedScale, deformAmount * 1.2, 0.7, 36);
      ctx.fillStyle =
        mode === 'error'
          ? 'rgba(199, 91, 85, 0.18)'
          : mode === 'speaking'
          ? 'rgba(214, 193, 154, 0.18)'
          : mode === 'listening'
          ? 'rgba(247, 245, 240, 0.14)'
          : 'rgba(184, 170, 150, 0.12)';
      ctx.fill();

      // Layer 2: Organic secondary counter-wave
      drawFluidRing(cx, cy, baseRadius * 1.05, -t * speedScale * 0.9 + 1.8, deformAmount, 1.9, 36);
      ctx.fillStyle =
        mode === 'speaking'
          ? 'rgba(247, 245, 240, 0.24)'
          : 'rgba(214, 193, 154, 0.16)';
      ctx.fill();

      // Layer 3: Sculptural primary champagne-ivory sphere
      const lightOffsetX = Math.cos(t * 0.65) * baseRadius * 0.24;
      const lightOffsetY = Math.sin(t * 0.5) * baseRadius * 0.22 - baseRadius * 0.16;
      const coreGrad = ctx.createRadialGradient(
        cx + lightOffsetX,
        cy + lightOffsetY,
        baseRadius * 0.08,
        cx,
        cy,
        baseRadius * 1.08
      );

      if (mode === 'error') {
        coreGrad.addColorStop(0, '#F7F5F0');
        coreGrad.addColorStop(0.45, '#C75B55');
        coreGrad.addColorStop(1, '#17243A');
      } else if (mode === 'reconnecting') {
        coreGrad.addColorStop(0, '#F7F5F0');
        coreGrad.addColorStop(0.5, '#D99A45');
        coreGrad.addColorStop(1, '#17243A');
      } else if (mode === 'speaking') {
        coreGrad.addColorStop(0, '#FFFFFF');
        coreGrad.addColorStop(0.38, '#F7F5F0');
        coreGrad.addColorStop(0.78, '#D6C19A');
        coreGrad.addColorStop(1, '#1F304D');
      } else if (mode === 'listening') {
        coreGrad.addColorStop(0, '#FFFFFF');
        coreGrad.addColorStop(0.42, '#F7F5F0');
        coreGrad.addColorStop(0.82, '#B8AA96');
        coreGrad.addColorStop(1, '#17243A');
      } else if (mode === 'connecting' || mode === 'thinking') {
        coreGrad.addColorStop(0, '#F7F5F0');
        coreGrad.addColorStop(0.5, '#D6C19A');
        coreGrad.addColorStop(1, '#1F304D');
      } else {
        coreGrad.addColorStop(0, '#F7F5F0');
        coreGrad.addColorStop(0.45, '#D6C19A');
        coreGrad.addColorStop(0.82, '#4A5B75');
        coreGrad.addColorStop(1, '#17243A');
      }

      drawFluidRing(cx, cy, baseRadius, t * speedScale * 1.15, deformAmount * 0.88, 0, 42);
      ctx.fillStyle = coreGrad;
      ctx.fill();

      // Subtle specular hairline on top of sphere
      ctx.strokeStyle =
        mode === 'speaking' ? 'rgba(247, 245, 240, 0.5)' : 'rgba(214, 193, 154, 0.32)';
      ctx.lineWidth = size > 100 ? 1.25 : 0.9;
      ctx.stroke();

      ctx.restore();
      rafId = window.requestAnimationFrame(render);
    };

    rafId = window.requestAnimationFrame(render);
    return () => window.cancelAnimationFrame(rafId);
  }, [size]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width: size, height: size }}
      className={`block select-none pointer-events-none ${className}`}
      aria-hidden="true"
    />
  );
}

interface LizaAudioWaveProps {
  state: LizaWaveState;
  analyser?: AnalyserNode | null;
  barCount?: number;
  width?: number;
  height?: number;
  className?: string;
}

export function LizaAudioWave({
  state,
  analyser = null,
  barCount = 20,
  width = 160,
  height = 26,
  className = '',
}: LizaAudioWaveProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef<LizaWaveState>(state);
  const analyserRef = useRef<AnalyserNode | null>(analyser);

  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  useEffect(() => {
    analyserRef.current = analyser;
  }, [analyser]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const smoothedBars = new Float32Array(barCount).fill(0.14);
    let freqData: Uint8Array<ArrayBuffer> | null = null;
    const startTime = performance.now();
    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    const render = (now: number) => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.round(width * dpr);
      const targetH = Math.round(height * dpr);
      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, width, height);

      const t = prefersReducedMotion ? 0 : (now - startTime) * 0.001;
      const mode = stateRef.current;
      const node = analyserRef.current;

      if (node) {
        if (!freqData || freqData.length !== node.frequencyBinCount) {
          freqData = new Uint8Array(new ArrayBuffer(node.frequencyBinCount));
        }
        node.getByteFrequencyData(freqData);
      }

      const gap = 3;
      const totalGap = gap * (barCount - 1);
      const barWidth = Math.max(2, (width - totalGap) / barCount);
      const half = (barCount - 1) * 0.5;
      const maxBarH = height - 4;
      const minBarH = 3.5;

      for (let i = 0; i < barCount; i++) {
        // Symmetric distance from center for balanced editorial acoustic look
        const normDist = half > 0 ? Math.abs(i - half) / half : 0;
        const centerEnvelope = 1 - normDist * 0.52;
        let target = 0.14;

        if (node && freqData && freqData.length > 0 && (mode === 'listening' || mode === 'speaking')) {
          // Focus on speech band (~first 60% of bins) mirrored symmetrically
          const speechSpan = Math.max(4, Math.floor(freqData.length * 0.58));
          const idx = Math.min(
            freqData.length - 1,
            Math.floor(normDist * (speechSpan - 1))
          );
          const nextIdx = Math.min(freqData.length - 1, idx + 1);
          const raw = ((freqData[idx] + freqData[nextIdx]) * 0.5) / 255;
          const idleRipple = 0.11 + 0.08 * Math.sin(t * 3.6 - normDist * 2.4);
          target = Math.max(idleRipple, Math.min(1, raw * 1.45) * centerEnvelope);
        } else if (mode === 'speaking') {
          target =
            (0.32 +
              0.3 * Math.abs(Math.sin(t * 5.8 - i * 0.45)) +
              0.18 * Math.cos(t * 8.1 + normDist * 3.2)) *
            centerEnvelope;
        } else if (mode === 'transcribing' || mode === 'thinking' || mode === 'connecting') {
          target =
            (0.24 +
              0.28 * (0.5 + 0.5 * Math.sin(t * 4.4 - i * 0.52))) *
            centerEnvelope;
        } else if (mode === 'listening') {
          target =
            (0.2 +
              0.18 * (0.5 + 0.5 * Math.sin(t * 3.2 - normDist * 3.0))) *
            centerEnvelope;
        } else {
          target = 0.12 * centerEnvelope;
        }

        smoothedBars[i] += (target - smoothedBars[i]) * (prefersReducedMotion ? 1 : 0.24);
        const h = Math.max(minBarH, minBarH + smoothedBars[i] * (maxBarH - minBarH));
        const x = i * (barWidth + gap);
        const y = (height - h) * 0.5;
        const radius = Math.min(barWidth * 0.5, h * 0.5);
        const edgeAlpha = 0.5 + 0.5 * (1 - normDist * 0.55);

        if (mode === 'listening') {
          ctx.fillStyle = `rgba(244, 241, 234, ${(0.88 * edgeAlpha).toFixed(3)})`;
        } else if (mode === 'speaking' || mode === 'transcribing' || mode === 'thinking' || mode === 'connecting') {
          ctx.fillStyle = `rgba(201, 169, 110, ${(0.95 * edgeAlpha).toFixed(3)})`;
        } else {
          ctx.fillStyle = `rgba(163, 160, 152, ${(0.5 * edgeAlpha).toFixed(3)})`;
        }

        ctx.beginPath();
        ctx.roundRect(x, y, barWidth, h, radius);
        ctx.fill();
      }

      ctx.restore();
      if (!prefersReducedMotion) {
        rafId = window.requestAnimationFrame(render);
      }
    };

    rafId = window.requestAnimationFrame(render);
    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, [barCount, width, height]);

  return (
    <canvas
      ref={canvasRef}
      style={{ width, height }}
      className={`block select-none pointer-events-none ${className}`}
      aria-hidden="true"
    />
  );
}
