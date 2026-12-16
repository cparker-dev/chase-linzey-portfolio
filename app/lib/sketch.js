"use client";
import { useEffect, useRef, useState } from "react";

// Seeded random number generator (mulberry32)
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Smooth 2D value noise with fractal octaves
export function makeNoise(seed) {
  const r = rng(seed);
  const N = 256;
  const perm = new Uint8Array(N * 2);
  const vals = new Float32Array(N);
  for (let i = 0; i < N; i++) { perm[i] = i; vals[i] = r(); }
  for (let i = N - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < N; i++) perm[i + N] = perm[i];
  const v = (x, y) => vals[perm[(x & 255) + perm[y & 255]]];
  const s = (t) => t * t * (3 - 2 * t);
  const n2 = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = s(x - xi), yf = s(y - yi);
    const a = v(xi, yi), b = v(xi + 1, yi), c = v(xi, yi + 1), d = v(xi + 1, yi + 1);
    return a + (b - a) * xf + (c - a) * yf + (a - b - c + d) * xf * yf;
  };
  return (x, y, oct = 4) => {
    let sum = 0, amp = 1, f = 1, norm = 0;
    for (let o = 0; o < oct; o++) { sum += n2(x * f, y * f) * amp; norm += amp; amp *= 0.5; f *= 2; }
    return sum / norm;
  };
}

// Marching-squares contour segments for a scalar grid.
// Calls seg(x1,y1,x2,y2) in grid units.
export function contours(h, cols, rows, level, seg) {
  for (let y = 0; y < rows - 1; y++) {
    for (let x = 0; x < cols - 1; x++) {
      const a = h[y * cols + x], b = h[y * cols + x + 1], c = h[(y + 1) * cols + x + 1], d = h[(y + 1) * cols + x];
      const pts = [];
      if ((a - level) * (b - level) < 0) pts.push([x + (level - a) / (b - a), y]);
      if ((b - level) * (c - level) < 0) pts.push([x + 1, y + (level - b) / (c - b)]);
      if ((c - level) * (d - level) < 0) pts.push([x + 1 - (level - c) / (d - c), y + 1]);
      if ((d - level) * (a - level) < 0) pts.push([x, y + 1 - (level - d) / (a - d)]);
      if (pts.length >= 2) seg(pts[0][0], pts[0][1], pts[1][0], pts[1][1]);
      if (pts.length === 4) seg(pts[2][0], pts[2][1], pts[3][0], pts[3][1]);
    }
  }
}

export function lerpColor(stops, t) {
  t = Math.max(0, Math.min(1, t));
  const p = t * (stops.length - 1), i = Math.min(stops.length - 2, Math.floor(p)), f = p - i;
  const A = stops[i], B = stops[i + 1];
  return `rgb(${A[0] + (B[0] - A[0]) * f | 0},${A[1] + (B[1] - A[1]) * f | 0},${A[2] + (B[2] - A[2]) * f | 0})`;
}

// Responsive, crisp canvas. Returns refs + CSS size; draw with ctx in CSS pixels.
export function useCanvas(aspect = 1.6) {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const fit = () => {
      const w = el.clientWidth;
      const a = typeof aspect === "function" ? aspect(w) : aspect;
      const h = Math.round(w / a);
      const c = canvasRef.current, dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (!c || !w) return; // sketch was switched away, or not laid out yet
      c.width = Math.round(w * dpr); c.height = Math.round(h * dpr);
      c.style.width = w + "px"; c.style.height = h + "px";
      c.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
      setSize({ w, h });
    };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, [aspect]);
  return { wrapRef, canvasRef, size };
}

export function pointer(e, canvas) {
  const r = canvas.getBoundingClientRect();
  return { x: e.clientX - r.left, y: e.clientY - r.top };
}

// Runs cb(t, dt) every animation frame while `on` is true and the element is on screen.
export function useLoop(on, cb, ref) {
  const cbRef = useRef(cb);
  cbRef.current = cb;
  useEffect(() => {
    if (!on) return;
    let raf, last = performance.now(), visible = true;
    const io = ref?.current ? new IntersectionObserver(([e]) => { visible = e.isIntersecting; }) : null;
    if (io) io.observe(ref.current);
    const tick = (now) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (visible && !document.hidden) cbRef.current(now / 1000, dt);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { cancelAnimationFrame(raf); io?.disconnect(); };
  }, [on, ref]);
}

export const reducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
