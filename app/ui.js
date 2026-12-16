"use client";
// Shared interface pieces: scroll lock, swipe, image with blur preview,
// and the full-screen image viewer (Lightbox) used across the site.
import { useState, useEffect, useRef, useCallback, useLayoutEffect } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import BLUR from "./blur.json";

const useIsoLayout = typeof window === "undefined" ? useEffect : useLayoutEffect;

// ── Scroll lock ──────────────────────────────────────────────
// Counted, so a viewer opened on top of a project (and closed in any order)
// can never leave the page stuck. The page only unlocks when every overlay
// that asked for a lock has let go.
let locks = 0;
export function useLockScroll(active) {
  useIsoLayout(() => {
    if (!active) return;
    locks += 1;
    if (locks === 1) document.documentElement.classList.add("is-locked");
    return () => {
      locks = Math.max(0, locks - 1);
      if (locks === 0) document.documentElement.classList.remove("is-locked");
    };
  }, [active]);
}

// Keeps keyboard focus inside an open dialog and hands it back on close.
export function useDialogFocus(ref, ready = true) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !ready) return;
    const before = document.activeElement;
    const first = el.querySelector("[data-autofocus]") || el.querySelector("button, a[href]");
    first?.focus({ preventScroll: true });
    const trap = (e) => {
      if (e.key !== "Tab") return;
      const items = [...el.querySelectorAll('button:not([disabled]), a[href], input, textarea, [tabindex]:not([tabindex="-1"])')]
        .filter((n) => n.offsetParent !== null || n === document.activeElement);
      if (!items.length) return;
      const a = items[0], z = items[items.length - 1];
      if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); }
      else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
    };
    el.addEventListener("keydown", trap);
    return () => {
      el.removeEventListener("keydown", trap);
      if (before && typeof before.focus === "function" && document.contains(before)) before.focus({ preventScroll: true });
    };
  }, [ref, ready]);
}

// Horizontal swipe on touch screens
export function useSwipe(onLeft, onRight) {
  const start = useRef(null);
  return {
    onTouchStart: (e) => {
      if (e.touches.length !== 1) { start.current = null; return; }
      start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    },
    onTouchEnd: (e) => {
      if (!start.current) return;
      const dx = e.changedTouches[0].clientX - start.current.x, dy = e.changedTouches[0].clientY - start.current.y;
      start.current = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) (dx < 0 ? onLeft : onRight)();
    },
  };
}

export const prefersReducedMotion = () =>
  typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;

// Image that starts as a soft blurred preview and fades in when loaded.
// Use for photos shown with object-fit: cover.
export function Photo({ src, className = "", onLoad, ...rest }) {
  const [fresh, setFresh] = useState(false);
  const born = useRef(0);
  if (!born.current && typeof performance !== "undefined") born.current = performance.now();
  const blur = BLUR[src];
  return (
    <Image
      src={src}
      {...rest}
      {...(blur ? { placeholder: "blur", blurDataURL: blur } : {})}
      className={`photo ${fresh ? "is-fresh" : ""} ${className}`}
      onLoad={(e) => {
        // only animate photos that arrive after the page is up, never ones already showing
        if (performance.now() - born.current > 120) setFresh(true);
        onLoad?.(e);
      }}
    />
  );
}

// ── Lightbox (full-screen viewer with zoom) ─────────────────
// items: [{ src, alt, caption? }]. Click or tap the image to zoom in on that
// spot, drag to pan, pinch or scroll-wheel to zoom, arrows / swipe to move.
const MAX_ZOOM = 4;
export function Lightbox({ items, start = 0, onClose, title }) {
  const [i, setI] = useState(start);
  const [z, setZ] = useState({ s: 1, x: 0, y: 0 });
  const [closing, setClosing] = useState(false);
  const root = useRef(null), stage = useRef(null);
  const n = items.length;
  const zoomed = z.s > 1.01;

  useLockScroll(true);
  useDialogFocus(root);

  const close = useCallback(() => {
    if (closing) return;
    if (prefersReducedMotion()) return onClose();
    setClosing(true);
    setTimeout(onClose, 220);
  }, [closing, onClose]);

  const go = useCallback((d) => {
    setZ({ s: 1, x: 0, y: 0 });
    setI((v) => (v + d + n) % n);
  }, [n]);

  // keep the zoomed image from being dragged off screen
  const clamp = useCallback((s, x, y) => {
    const el = stage.current;
    if (!el || s <= 1) return { s: 1, x: 0, y: 0 };
    const w = el.clientWidth, h = el.clientHeight;
    const mx = (w * (s - 1)) / 2, my = (h * (s - 1)) / 2;
    return { s, x: Math.max(-mx, Math.min(mx, x)), y: Math.max(-my, Math.min(my, y)) };
  }, []);

  // zoom so that the point (px, py) relative to the stage centre stays put
  const zoomAt = useCallback((next, px, py) => {
    setZ((cur) => {
      const s = Math.max(1, Math.min(MAX_ZOOM, next));
      const k = s / cur.s;
      return clamp(s, px - (px - cur.x) * k, py - (py - cur.y) * k);
    });
  }, [clamp]);

  useEffect(() => {
    const k = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); e.preventDefault(); close(); }
      else if (e.key === "ArrowRight" && n > 1) { e.stopPropagation(); go(1); }
      else if (e.key === "ArrowLeft" && n > 1) { e.stopPropagation(); go(-1); }
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [go, close, n]);

  // pointer handling: tap = toggle zoom, drag = pan (or swipe when not zoomed), two fingers = pinch
  const ptrs = useRef(new Map());
  const gesture = useRef(null);
  const rel = (e) => {
    const r = stage.current.getBoundingClientRect();
    return { x: e.clientX - r.left - r.width / 2, y: e.clientY - r.top - r.height / 2 };
  };
  // true when the pointer is over the visible picture, not the letterbox around it
  const onPicture = (e) => {
    const img = stage.current?.querySelector(".lb-slide.on img");
    if (!img || !img.naturalWidth) return true;
    const r = stage.current.getBoundingClientRect();
    const k = Math.min(r.width / img.naturalWidth, r.height / img.naturalHeight);
    const w = img.naturalWidth * k, h = img.naturalHeight * k;
    const x = e.clientX - r.left - (r.width - w) / 2, y = e.clientY - r.top - (r.height - h) / 2;
    return x >= 0 && y >= 0 && x <= w && y <= h;
  };
  const onPointerDown = (e) => {
    if (e.button !== undefined && e.button !== 0) return;
    stage.current?.classList.add("is-active");
    e.currentTarget.setPointerCapture?.(e.pointerId);
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()];
      gesture.current = { type: "pinch", d: Math.hypot(a.x - b.x, a.y - b.y), s: z.s };
    } else {
      gesture.current = { type: "tap", sx: e.clientX, sy: e.clientY, ox: z.x, oy: z.y, t: performance.now(), moved: false };
    }
  };
  const onPointerMove = (e) => {
    if (!ptrs.current.has(e.pointerId)) return;
    ptrs.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    if (g.type === "pinch" && ptrs.current.size === 2) {
      const [a, b] = [...ptrs.current.values()];
      const r = stage.current.getBoundingClientRect();
      const cx = (a.x + b.x) / 2 - r.left - r.width / 2, cy = (a.y + b.y) / 2 - r.top - r.height / 2;
      zoomAt(g.s * Math.hypot(a.x - b.x, a.y - b.y) / g.d, cx, cy);
      return;
    }
    const dx = e.clientX - g.sx, dy = e.clientY - g.sy;
    if (Math.hypot(dx, dy) > 6) g.moved = true;
    if (g.moved && zoomed) setZ((cur) => clamp(cur.s, g.ox + dx, g.oy + dy));
  };
  const onPointerUp = (e) => {
    if (ptrs.current.size <= 1) stage.current?.classList.remove("is-active");
    const g = gesture.current;
    ptrs.current.delete(e.pointerId);
    if (!g) return;
    if (g.type === "pinch") { gesture.current = null; return; } // lifting a finger ends the pinch
    gesture.current = null;
    const dx = e.clientX - g.sx, dy = e.clientY - g.sy;
    if (!g.moved) {
      const p = rel(e);
      if (zoomed) setZ({ s: 1, x: 0, y: 0 });
      else if (onPicture(e)) zoomAt(2.5, p.x, p.y);
      else close(); // tapped the dark area around the picture
    } else if (!zoomed && n > 1 && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      go(dx < 0 ? 1 : -1);
    }
  };
  const onPointerCancel = (e) => { ptrs.current.delete(e.pointerId); gesture.current = null; stage.current?.classList.remove("is-active"); };
  const onWheel = (e) => {
    if (!stage.current) return;
    const p = rel(e);
    zoomAt(z.s * Math.exp(-e.deltaY * 0.0022), p.x, p.y);
  };
  // stop the page behind from scrolling on wheel while open
  useEffect(() => {
    const el = root.current;
    if (!el) return;
    const stop = (e) => e.preventDefault();
    el.addEventListener("wheel", stop, { passive: false });
    return () => el.removeEventListener("wheel", stop);
  }, []);

  const near = new Set([i, (i + 1) % n, (i - 1 + n) % n]);
  const item = items[i];

  return createPortal(
    <div
      ref={root}
      className={`lightbox ${closing ? "is-closing" : ""} ${zoomed ? "is-zoomed" : ""}`}
      role="dialog" aria-modal="true" aria-label={`${title} image viewer`}
      onClick={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) close(); }}
    >
      <div className="lb-bar">
        <div className="lb-title">
          <b>{title}</b>
          {n > 1 && <span>{i + 1} / {n}</span>}
        </div>
        <div className="lb-tools">
          <button className="lb-btn" onClick={() => (zoomed ? setZ({ s: 1, x: 0, y: 0 }) : zoomAt(2.5, 0, 0))} aria-label={zoomed ? "Zoom out" : "Zoom in"}>
            {zoomed ? "−" : "+"}
          </button>
          <button className="lb-btn" onClick={close} aria-label="Close viewer" data-autofocus>✕</button>
        </div>
      </div>

      <div
        className="lb-stage" ref={stage}
        onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerCancel}
        onWheel={onWheel}
      >
        {items.map((it, k) => near.has(k) && (
          <div
            key={it.src}
            className={`lb-slide ${k === i ? "on" : ""}`}
            style={k === i ? { transform: `translate3d(${z.x}px, ${z.y}px, 0) scale(${z.s})` } : undefined}
            aria-hidden={k !== i}
          >
            <Image src={it.src} alt={it.alt || `${title}, image ${k + 1}`} fill quality={85} draggable={false}
              sizes={k === i && zoomed ? "300vw" : "100vw"} priority={k === i} />
          </div>
        ))}
      </div>

      {n > 1 && <button className="lb-arrow l" onClick={() => go(-1)} aria-label="Previous image">‹</button>}
      {n > 1 && <button className="lb-arrow r" onClick={() => go(1)} aria-label="Next image">›</button>}
      <div className="lb-foot">
        {item.caption ? <span>{item.caption}</span> : <span />}
        <span className="lb-hint">{zoomed ? "Drag to look around · tap to zoom out" : "Tap the image to zoom in"}</span>
      </div>
    </div>,
    document.body
  );
}
