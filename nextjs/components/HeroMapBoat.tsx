"use client";

import { useEffect, useRef } from "react";
import { COASTAL_PORTS, COASTAL_VOYAGE, seaPathLength, seaRoute, type SeaPoint } from "../lib/heroSea";

const SPEED = 70;
const COMPASS_R = 40;

type Seg = {
  from: string;
  to: string;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  len: number;
  jump: boolean;
};

function segments(points: SeaPoint[], names: string[]): Seg[] {
  const segs: Seg[] = [];
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    segs.push({
      from: names[i - 1] || "",
      to: names[i] || "",
      x0: a.x,
      y0: a.y,
      x1: b.x,
      y1: b.y,
      len: b.jump ? 0 : Math.hypot(b.x - a.x, b.y - a.y),
      jump: Boolean(b.jump),
    });
  }
  return segs;
}

function angleDelta(from: number, to: number) {
  return ((to - from + 540) % 360) - 180;
}

export default function HeroMapBoat() {
  const boatRef = useRef<SVGGElement>(null);
  const compassRef = useRef<SVGGElement>(null);
  const needleRef = useRef<SVGGElement>(null);

  useEffect(() => {
    const boat = boatRef.current;
    const compass = compassRef.current;
    const needle = needleRef.current;
    const svg = boat?.ownerSVGElement;
    const section = svg?.closest("section");
    if (!boat || !compass || !needle || !svg || !section) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    let voyageAt = COASTAL_VOYAGE.indexOf("San Francisco");
    let headingTo = (voyageAt + 1) % COASTAL_VOYAGE.length;
    let target: string = COASTAL_VOYAGE[headingTo];
    const first = seaRoute("San Francisco", target);
    let segs = segments(first.points, first.nodes);
    let idx = 0;
    let walked = 0;
    let x = segs[0]?.x0 ?? 159.9;
    let y = segs[0]?.y0 ?? 145.1;
    let heading = 0;
    let needleDeg = 0;
    let settle: { from: number; to: number; start: number } | null = null;
    let pointer: { x: number; y: number } | null = null;
    let frame = 0;
    let last = 0;
    let running = true;

    const placeBoat = () => {
      boat.setAttribute("transform", `translate(${x.toFixed(2)} ${y.toFixed(2)}) rotate(${heading.toFixed(2)})`);
    };
    const placeNeedle = () => {
      needle.setAttribute("transform", `rotate(${needleDeg.toFixed(2)})`);
    };
    const placeCompass = () => {
      if (!pointer) {
        compass.setAttribute("opacity", "0");
        return;
      }
      const cx = Math.min(1000 - COMPASS_R, Math.max(COMPASS_R, pointer.x));
      const cy = Math.min(500 - COMPASS_R, Math.max(COMPASS_R, pointer.y));
      compass.setAttribute("opacity", "1");
      compass.setAttribute("transform", `translate(${cx.toFixed(1)} ${cy.toFixed(1)})`);
    };

    const load = (points: SeaPoint[], names: string[]) => {
      segs = segments(points, names);
      idx = 0;
      walked = 0;
      if (!segs.length) return;
      x = segs[0].x0;
      y = segs[0].y0;
      if (!segs[0].jump && segs[0].len > 0) heading = (Math.atan2(segs[0].y1 - segs[0].y0, segs[0].x1 - segs[0].x0) * 180) / Math.PI;
    };

    const arrive = () => {
      voyageAt = headingTo;
      headingTo = (voyageAt + 1) % COASTAL_VOYAGE.length;
      const at = COASTAL_VOYAGE[voyageAt];
      target = COASTAL_VOYAGE[headingTo];
      const next = seaRoute(at, target);
      if (!next.points.length) {
        segs = [];
        return;
      }
      load(next.points, next.nodes);
    };

    const retarget = (port: string) => {
      const seg = segs[Math.min(idx, Math.max(0, segs.length - 1))];
      const current = { x, y };
      const forward = seg?.to ? seaRoute(seg.to, port) : seaRoute(target, port);
      const back = seg?.from ? seaRoute(seg.from, port) : { points: [], nodes: [] };
      const forwardPoints = forward.points.length ? [current, ...forward.points] : [];
      const forwardNames = forward.nodes.length ? [seg?.from || forward.nodes[0], ...forward.nodes] : [];
      const backPoints = back.points.length ? [current, ...back.points] : [];
      const backNames = back.nodes.length ? [seg?.to || back.nodes[0], ...back.nodes] : [];
      const useBack = backPoints.length > 1 && seaPathLength(backPoints) < seaPathLength(forwardPoints);
      const points = useBack || !forwardPoints.length ? backPoints : forwardPoints;
      const names = useBack || !forwardPoints.length ? backNames : forwardNames;
      if (points.length < 2) return;
      const found = COASTAL_VOYAGE.indexOf(port as (typeof COASTAL_VOYAGE)[number]);
      if (found >= 0) headingTo = found;
      target = port;
      load(points, names);
      const nextHeading = segs[0] && !segs[0].jump ? (Math.atan2(segs[0].y1 - segs[0].y0, segs[0].x1 - segs[0].x0) * 180) / Math.PI : heading;
      settle = { from: needleDeg, to: nextHeading, start: performance.now() };
      if (reduce.matches) {
        const end = points[points.length - 1];
        x = end.x;
        y = end.y;
        heading = nextHeading;
        needleDeg = nextHeading;
        settle = null;
        placeBoat();
        placeNeedle();
      }
    };

    const sail = () => {
      const choices = COASTAL_PORTS.filter((port) => port !== target);
      const port = choices[Math.floor(Math.random() * choices.length)];
      if (port) retarget(port);
    };
    boat.addEventListener("click", sail);
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Enter" && event.key !== " ") return;
      event.preventDefault();
      sail();
    };
    boat.addEventListener("keydown", onKey);

    const onMove = (event: PointerEvent) => {
      const overCopy = event.target instanceof Element && Boolean(event.target.closest("[data-hero-copy]"));
      if (overCopy) {
        pointer = null;
        if (reduce.matches) placeCompass();
        return;
      }
      const rect = svg.getBoundingClientRect();
      const scale = Math.min(rect.width / 1000, rect.height / 500);
      if (scale <= 0) return;
      const px = (event.clientX - rect.left - (rect.width - 1000 * scale) / 2) / scale;
      const py = (event.clientY - rect.top - (rect.height - 500 * scale) / 2) / scale;
      pointer = px < 0 || py < 0 || px > 1000 || py > 500 ? null : { x: px, y: py };
      if (reduce.matches) placeCompass();
    };
    const onLeave = () => {
      pointer = null;
      if (reduce.matches) placeCompass();
    };
    section.addEventListener("pointermove", onMove);
    section.addEventListener("pointerleave", onLeave);

    const step = (now: number) => {
      if (!running) return;
      frame = requestAnimationFrame(step);
      if (document.hidden) {
        last = now;
        return;
      }
      const dt = last ? Math.min(0.05, (now - last) / 1000) : 0;
      last = now;
      if (!reduce.matches && segs.length) {
        let left = SPEED * dt;
        while (left > 0 && idx < segs.length) {
          const seg = segs[idx];
          if (seg.jump || seg.len === 0) {
            x = seg.x1;
            y = seg.y1;
            idx += 1;
            walked = 0;
            continue;
          }
          const remain = seg.len - walked;
          if (left < remain) {
            walked += left;
            const t = walked / seg.len;
            x = seg.x0 + (seg.x1 - seg.x0) * t;
            y = seg.y0 + (seg.y1 - seg.y0) * t;
            heading = (Math.atan2(seg.y1 - seg.y0, seg.x1 - seg.x0) * 180) / Math.PI;
            left = 0;
          } else {
            left -= remain;
            x = seg.x1;
            y = seg.y1;
            heading = (Math.atan2(seg.y1 - seg.y0, seg.x1 - seg.x0) * 180) / Math.PI;
            idx += 1;
            walked = 0;
          }
        }
        if (segs.length && idx >= segs.length) arrive();
        placeBoat();
      }
      if (settle) {
        const t = Math.min(1, (now - settle.start) / 680);
        const shift = Math.sin(t * Math.PI) * 16 * Math.sign(angleDelta(settle.from, settle.to) || 1);
        needleDeg = settle.from + angleDelta(settle.from, settle.to) * t + shift * (1 - t);
        if (t >= 1) {
          needleDeg = settle.to;
          settle = null;
        }
      } else {
        needleDeg += angleDelta(needleDeg, heading) * 0.12;
      }
      placeNeedle();
      placeCompass();
    };

    placeBoat();
    placeNeedle();
    if (!reduce.matches) frame = requestAnimationFrame(step);

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      boat.removeEventListener("click", sail);
      boat.removeEventListener("keydown", onKey);
      section.removeEventListener("pointermove", onMove);
      section.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <g>
      <g ref={compassRef} aria-hidden="true" opacity="0" pointerEvents="none">
        <circle r={COMPASS_R} fill="none" stroke="rgba(226,224,236,0.28)" strokeWidth="1.4" />
        <circle r="26" fill="none" stroke="rgba(226,224,236,0.16)" strokeWidth="0.8" />
        <path d="M0 -40 v7 M0 33 v7 M-40 0 h7 M33 0 h7" stroke="rgba(226,224,236,0.28)" strokeWidth="1.2" strokeLinecap="round" />
        <g ref={needleRef}>
          <path d="M0 -28 L3.4 0 L0 -2.2 L-3.4 0 Z" fill="rgba(110,231,183,0.55)" />
          <path d="M0 24 L3.4 0 L0 2.2 L-3.4 0 Z" fill="rgba(226,224,236,0.22)" />
        </g>
      </g>
      <g
        ref={boatRef}
        className="cp-map-boat pointer-events-auto cursor-pointer"
        role="button"
        tabIndex={0}
        aria-label="Sail to another coast"
      >
        <circle r="22" fill="transparent" />
        <path d="M22 3.6C11 3.6-2 7.2-20 6.8L-12 0-20-6.8C-2-7.2 11-3.6 22-3.6Z" fill="#0D9488" stroke="#083344" strokeWidth="0.9" />
        <path d="M-3 -2 L-3 -24 L14 -2.4 Z" fill="#99f6e4" />
      </g>
    </g>
  );
}
