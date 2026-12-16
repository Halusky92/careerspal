"use client";

import { useEffect, useRef } from "react";

const SHOTS: readonly (readonly [number, number, string])[] = [
  [-138, -77, "#42ffe1"],
  [-17, -64, "#ffc549"],
  [-303, -68, "#fc85b6"],
  [-398, -41, "#68cfff"],
  [-207, -58, "#b497ff"],
  [-71, -84, "#fff291"],
];

const CYCLE_MS = 4100;
const startedAt = new Map<string, number>();

function shouldAutoplay(sessionId: string) {
  const recent = startedAt.get(sessionId) || 0;
  if (recent && Date.now() - recent < 1500) return true;
  const key = `cp_welcome_fireworks:${sessionId || "checkout"}`;
  try {
    if (sessionStorage.getItem(key)) return false;
    sessionStorage.setItem(key, "1");
  } catch {
    // Play when storage is blocked. The id is not logged.
  }
  startedAt.set(sessionId, Date.now());
  return true;
}

/** Six rising shots from the boat, then the same burst again until the screen closes. */
export default function WelcomeFireworks() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;
    const sessionId = new URLSearchParams(window.location.search).get("session_id") || "";
    let frame = 0;
    let stopped = false;
    let begun = 0;

    const draw = (now: number) => {
      if (stopped) return;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const cssW = canvas.clientWidth || 540;
      const cssH = canvas.clientHeight || 160;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const bitmapW = Math.round(cssW * dpr);
      const bitmapH = Math.round(cssH * dpr);
      if (canvas.width !== bitmapW || canvas.height !== bitmapH) {
        canvas.width = bitmapW;
        canvas.height = bitmapH;
      }
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, cssW, cssH);
      const scale = cssW / 540;
      const originX = cssW - 36 * Math.max(scale, 0.7);
      const originY = cssH - 8;
      const elapsed = (now - begun) % CYCLE_MS;
      for (let index = 0; index < SHOTS.length; index += 1) {
        const [dx, dy, color] = SHOTS[index];
        let t = (elapsed - index * 420) / 1000;
        if (t < 0 || t > 1.92) continue;
        const x = originX + dx * scale;
        const y = originY + dy * scale;
        ctx.lineWidth = 1.65;
        ctx.strokeStyle = color;
        ctx.globalAlpha = 1;
        const line = (a: number, b: number, d: number, e: number) => {
          ctx.beginPath();
          ctx.moveTo(a, b);
          ctx.lineTo(d, e);
          ctx.stroke();
        };
        if (t < 0.48) {
          const f = t / 0.48;
          const g = Math.max(0, f - 0.09);
          line(originX + (x - originX) * g, originY + (y - originY) * g * (2 - g), originX + (x - originX) * f, originY + (y - originY) * f * (2 - f));
          continue;
        }
        t -= 0.48;
        ctx.globalAlpha = Math.max(0, 1 - t / 1.44);
        for (let n = 0; n < 40; n += 1) {
          const angle = n * 2.4;
          const radius = (1 - Math.exp(-3 * t)) * (25 + (n % 7) * 4) * Math.max(scale, 0.75);
          const u = Math.cos(angle) * radius;
          const v = Math.sin(angle) * radius;
          line(x + u, y + v + 19 * t * t, x + u * 0.76, y + v * 0.76 + 19 * t * t - 2);
        }
      }
      ctx.globalAlpha = 1;
      frame = window.requestAnimationFrame(draw);
    };

    const start = () => {
      if (stopped) return;
      window.cancelAnimationFrame(frame);
      begun = performance.now();
      frame = window.requestAnimationFrame(draw);
    };

    if (shouldAutoplay(sessionId)) start();
    const onReplay = () => start();
    window.addEventListener("cp-welcome-replay", onReplay);
    return () => {
      stopped = true;
      window.cancelAnimationFrame(frame);
      window.removeEventListener("cp-welcome-replay", onReplay);
    };
  }, []);

  return <canvas ref={canvasRef} className="pointer-events-none absolute bottom-0 left-0 z-20 h-40 w-full" aria-hidden="true" />;
}
