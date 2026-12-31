import { useEffect, useRef, useState } from 'react';

export type AirGestureEvent = 'swipe-left' | 'swipe-right' | 'wave-up';

interface UseHandMotionGesturesOptions {
  enabled: boolean;
  stream: MediaStream | null;
  onGesture: (gesture: AirGestureEvent) => void;
}

/**
 * Privacy-first local optical-flow motion detector.
 * Processes downscaled camera frames on an offscreen canvas with frame differencing
 * to detect hand waves left/right/up without sending video anywhere.
 */
export function useHandMotionGestures({ enabled, stream, onGesture }: UseHandMotionGesturesOptions) {
  const [motionEnergy, setMotionEnergy] = useState(0);
  const [lastGestureLabel, setLastGestureLabel] = useState('');
  const onGestureRef = useRef(onGesture);
  onGestureRef.current = onGesture;

  useEffect(() => {
    if (!enabled || !stream) {
      setMotionEnergy(0);
      return;
    }

    const video = document.createElement('video');
    video.srcObject = stream;
    video.muted = true;
    video.playsInline = true;
    void video.play().catch(() => {});

    const w = 64;
    const h = 36;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return;

    let prevGray: Uint8Array | null = null;
    let prevCentroidX: number | null = null;
    let prevCentroidY: number | null = null;
    let lastTriggerAt = 0;
    let rafId = 0;
    let tick = 0;

    const process = () => {
      rafId = requestAnimationFrame(process);
      tick++;
      if (tick % 3 !== 0) return; // ~20Hz light processing
      if (video.readyState < 2) return;

      ctx.drawImage(video, 0, 0, w, h);
      const data = ctx.getImageData(0, 0, w, h).data;
      const gray = new Uint8Array(w * h);

      let sumDiff = 0;
      let weightedX = 0;
      let weightedY = 0;

      for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          const i = y * w + x;
          const idx = i * 4;
          const lum = (data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114) | 0;
          gray[i] = lum;

          if (prevGray) {
            const diff = Math.abs(lum - prevGray[i]);
            if (diff > 28) {
              sumDiff += diff;
              // Mirror X so moving your real right hand registers rightward
              weightedX += (w - 1 - x) * diff;
              weightedY += y * diff;
            }
          }
        }
      }

      const normEnergy = Math.min(1, sumDiff / 65000);
      setMotionEnergy(normEnergy);

      const now = performance.now();
      if (prevGray && sumDiff > 16000) {
        const cx = weightedX / sumDiff;
        const cy = weightedY / sumDiff;

        if (prevCentroidX !== null && prevCentroidY !== null && now - lastTriggerAt > 950) {
          const dx = cx - prevCentroidX;
          const dy = cy - prevCentroidY;

          if (Math.abs(dx) > 9.5 && Math.abs(dx) > Math.abs(dy) * 1.25) {
            lastTriggerAt = now;
            if (dx > 0) {
              setLastGestureLabel('Gesto: avanzar');
              onGestureRef.current('swipe-right');
            } else {
              setLastGestureLabel('Gesto: retroceder');
              onGestureRef.current('swipe-left');
            }
          } else if (dy < -8.0 && Math.abs(dy) > Math.abs(dx) * 1.2) {
            lastTriggerAt = now;
            setLastGestureLabel('Gesto: reproducir / pausa');
            onGestureRef.current('wave-up');
          }
        }

        prevCentroidX = cx;
        prevCentroidY = cy;
      } else {
        prevCentroidX = null;
        prevCentroidY = null;
      }

      prevGray = gray;
    };

    rafId = requestAnimationFrame(process);

    return () => {
      cancelAnimationFrame(rafId);
      video.srcObject = null;
    };
  }, [enabled, stream]);

  return { motionEnergy, lastGestureLabel };
}
