"use client";
import { useEffect, useRef, useState, useCallback } from "react";
import { rng, makeNoise, contours, lerpColor, useCanvas, pointer, useLoop } from "../lib/sketch";

// ── Shared controls ──────────────────────────────────────────
export function Slider({ label, value, min, max, step = 1, onChange, fmt = (v) => v }) {
  return (
    <label className="pg-slider">
      <span className="pg-slider-top"><span>{label}</span><b>{fmt(value)}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(e) => onChange(parseFloat(e.target.value))} />
    </label>
  );
}
export function Seg({ label, options, value, onChange, grid = false }) {
  return (
    <div className="pg-seg-wrap">
      {label && <span className="pg-seg-label">{label}</span>}
      <div className={`pg-seg ${grid ? "grid" : ""}`} role="group" aria-label={label}>
        {options.map((o) => (
          <button key={o.value} className={value === o.value ? "on" : ""} aria-pressed={value === o.value} onClick={() => onChange(o.value)}>{o.label}</button>
        ))}
      </div>
    </div>
  );
}
function Shell({ wrapRef, canvasRef, controls, hint, readout, canvasProps = {} }) {
  return (
    <div className="pg-shell">
      <div className="pg-stage" ref={wrapRef}>
        <canvas ref={canvasRef} {...canvasProps} />
        {readout && <div className="pg-readout">{readout}</div>}
      </div>
      <aside className="pg-controls">
        {controls}
        {hint && <p className="pg-hint">{hint}</p>}
      </aside>
    </div>
  );
}
const stageAspect = (w) => (w < 560 ? 1 : 1.55);
const PAPER = "#f4f1ea";
const INK = "#1c2420";
const GREEN = "#3e5a44";

// ─────────────────────────────────────────────────────────────
// 1. Terrain & Runoff — sculpt a landform, watch rain find the low points
// ─────────────────────────────────────────────────────────────
const TERRAIN_STOPS = [[214, 226, 206], [190, 208, 178], [168, 192, 152], [205, 196, 160], [186, 166, 128], [236, 230, 216]];
export function TerrainSim() {
  const { wrapRef, canvasRef, size } = useCanvas(stageAspect);
  const [seed, setSeed] = useState(7);
  const [scale, setScale] = useState(3);
  const [interval, setContour] = useState(0.05);
  const [rain, setRain] = useState(true);
  const [brush, setBrush] = useState("raise");
  const G = useRef({ h: null, cols: 0, rows: 0, dirty: true, off: null, drops: [], drag: false });

  // Build height field
  useEffect(() => {
    if (!size.w) return;
    const cols = 110, rows = Math.round(cols * size.h / size.w);
    const noise = makeNoise(seed);
    const h = new Float32Array(cols * rows);
    let mn = 1, mx = 0;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const v = noise((x / cols) * scale + 10, (y / cols) * scale + 10, 5);
      h[y * cols + x] = v; mn = Math.min(mn, v); mx = Math.max(mx, v);
    }
    for (let i = 0; i < h.length; i++) h[i] = (h[i] - mn) / (mx - mn || 1);
    Object.assign(G.current, { h, cols, rows, dirty: true, drops: [] });
  }, [seed, scale, size.w, size.h]);
  useEffect(() => { G.current.dirty = true; }, [interval]);

  const sample = (x, y) => {
    const { h, cols, rows } = G.current;
    x = Math.max(0, Math.min(cols - 1.001, x)); y = Math.max(0, Math.min(rows - 1.001, y));
    const xi = x | 0, yi = y | 0, fx = x - xi, fy = y - yi;
    const a = h[yi * cols + xi], b = h[yi * cols + xi + 1], c = h[(yi + 1) * cols + xi], d = h[(yi + 1) * cols + xi + 1];
    return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy;
  };

  const renderOff = () => {
    const g = G.current;
    const { w, h: H } = size;
    if (!g.off) g.off = document.createElement("canvas");
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    g.off.width = w * dpr; g.off.height = H * dpr;
    const c = g.off.getContext("2d");
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cell = w / (g.cols - 1);
    for (let y = 0; y < g.rows; y++) for (let x = 0; x < g.cols; x++) {
      const v = g.h[y * g.cols + x];
      c.fillStyle = lerpColor(TERRAIN_STOPS, Math.floor(v / interval) * interval);
      c.fillRect((x - 0.5) * cell, (y - 0.5) * cell, cell + 1, cell + 1);
    }
    let k = 0;
    for (let L = interval; L < 1; L += interval, k++) {
      const index = k % 5 === 4;
      c.strokeStyle = index ? "rgba(44,66,49,.7)" : "rgba(44,66,49,.3)";
      c.lineWidth = index ? 1.3 : 0.7;
      c.beginPath();
      contours(g.h, g.cols, g.rows, L, (x1, y1, x2, y2) => { c.moveTo(x1 * cell, y1 * cell); c.lineTo(x2 * cell, y2 * cell); });
      c.stroke();
    }
    g.dirty = false;
  };

  const sculpt = (e) => {
    const g = G.current;
    if (!g.h) return;
    const p = pointer(e, canvasRef.current), cell = size.w / (g.cols - 1);
    const gx = p.x / cell, gy = p.y / cell, R = 7, amt = brush === "raise" ? 0.035 : -0.035;
    for (let y = Math.max(0, gy - R * 2 | 0); y < Math.min(g.rows, gy + R * 2); y++)
      for (let x = Math.max(0, gx - R * 2 | 0); x < Math.min(g.cols, gx + R * 2); x++) {
        const d2 = (x - gx) ** 2 + (y - gy) ** 2;
        const i = y * g.cols + x;
        g.h[i] = Math.max(0, Math.min(1, g.h[i] + amt * Math.exp(-d2 / (2 * (R / 2.2) ** 2))));
      }
    g.dirty = true;
  };

  useLoop(size.w > 0, () => {
    const g = G.current, ctx = canvasRef.current?.getContext("2d");
    if (!ctx || !g.h) return;
    if (g.dirty) renderOff();
    ctx.clearRect(0, 0, size.w, size.h);
    ctx.drawImage(g.off, 0, 0, size.w, size.h);
    if (!rain) return;
    const cell = size.w / (g.cols - 1);
    const r = Math.random;
    while (g.drops.length < 420) g.drops.push({ x: r() * (g.cols - 1), y: r() * (g.rows - 1), vx: 0, vy: 0, age: r() * 200 | 0, trail: [] });
    ctx.lineCap = "round";
    for (const d of g.drops) {
      const gx = (sample(d.x + 0.5, d.y) - sample(d.x - 0.5, d.y));
      const gy = (sample(d.x, d.y + 0.5) - sample(d.x, d.y - 0.5));
      d.vx = d.vx * 0.9 - gx * 2.4; d.vy = d.vy * 0.9 - gy * 2.4;
      const sp = Math.hypot(d.vx, d.vy); if (sp > 0.6) { d.vx *= 0.6 / sp; d.vy *= 0.6 / sp; }
      d.x += d.vx; d.y += d.vy; d.age++;
      d.trail.push(d.x, d.y); if (d.trail.length > 36) d.trail.splice(0, 2);
      if (d.age > 260 || d.x < 0 || d.y < 0 || d.x > g.cols - 1 || d.y > g.rows - 1) {
        Object.assign(d, { x: r() * (g.cols - 1), y: r() * (g.rows - 1), vx: 0, vy: 0, age: 0, trail: [] });
        continue;
      }
      if (d.trail.length >= 4) {
        ctx.strokeStyle = `rgba(52,104,150,${Math.min(0.55, d.age / 60)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(d.trail[0] * cell, d.trail[1] * cell);
        for (let i = 2; i < d.trail.length; i += 2) ctx.lineTo(d.trail[i] * cell, d.trail[i + 1] * cell);
        ctx.stroke();
      }
      if (sp < 0.03 && d.age > 60) { ctx.fillStyle = "rgba(52,104,150,.35)"; ctx.beginPath(); ctx.arc(d.x * cell, d.y * cell, 2.2, 0, 7); ctx.fill(); }
    }
  }, wrapRef);

  return (
    <Shell
      wrapRef={wrapRef} canvasRef={canvasRef}
      canvasProps={{
        style: { cursor: "crosshair", touchAction: "none" },
        onPointerDown: (e) => { G.current.drag = true; e.currentTarget.setPointerCapture(e.pointerId); sculpt(e); },
        onPointerMove: (e) => G.current.drag && sculpt(e),
        onPointerUp: () => { G.current.drag = false; },
      }}
      readout={<>Contour interval <b>{Math.round(interval * 100)} ft</b> · index line every 5th</>}
      hint="Click and drag on the map to sculpt the landform. Rain follows the steepest path downhill and collects in the low points, the same logic behind grading and water-harvesting basins."
      controls={<>
        <Seg label="Brush" value={brush} onChange={setBrush} options={[{ label: "Raise", value: "raise" }, { label: "Lower", value: "lower" }]} />
        <Slider label="Landform scale" value={scale} min={1.2} max={7} step={0.1} onChange={setScale} fmt={(v) => v.toFixed(1)} />
        <Slider label="Contour interval" value={interval} min={0.025} max={0.1} step={0.005} onChange={setContour} fmt={(v) => `${Math.round(v * 100)} ft`} />
        <div className="pg-btns">
          <button className={`pg-btn ${rain ? "on" : ""}`} onClick={() => setRain(!rain)}>{rain ? "Stop rain" : "Let it rain"}</button>
          <button className="pg-btn" onClick={() => setSeed((s) => s + 1)}>New terrain</button>
        </div>
      </>}
    />
  );
}

// ─────────────────────────────────────────────────────────────
// 2. Sun & Shade — place trees, scrub the day, measure shade
// ─────────────────────────────────────────────────────────────
const LAT = 28.5; // Orlando
const SEASONS = { summer: 23.44, equinox: 0, winter: -23.44 };
function sunPos(hour, decl) {
  const r = Math.PI / 180, phi = LAT * r, d = decl * r, H = (hour - 12) * 15 * r;
  const alt = Math.asin(Math.sin(phi) * Math.sin(d) + Math.cos(phi) * Math.cos(d) * Math.cos(H));
  const azS = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(d) * Math.cos(phi)); // from south, + toward west
  return { alt, sunBearing: azS + Math.PI, shadowBearing: azS };
}
const fmtTime = (h) => { const hh = Math.floor(h), mm = Math.round((h - hh) * 60); return `${((hh + 11) % 12) + 1}:${String(mm).padStart(2, "0")} ${hh < 12 ? "am" : "pm"}`; };

export function ShadeSim() {
  const { wrapRef, canvasRef, size } = useCanvas(stageAspect);
  const [hour, setHour] = useState(15);
  const [season, setSeason] = useState("summer");
  const [canopy, setCanopy] = useState(0.06);
  const [play, setPlay] = useState(false);
  const [trees, setTrees] = useState([{ x: 0.3, y: 0.38, r: 0.07 }, { x: 0.55, y: 0.6, r: 0.055 }, { x: 0.72, y: 0.32, r: 0.065 }]);
  const [shade, setShade] = useState(0);
  const hourRef = useRef(hour); hourRef.current = hour;

  const draw = useCallback(() => {
    const ctx = canvasRef.current?.getContext("2d");
    const { w, h } = size;
    if (!ctx || !w) return;
    const { alt, sunBearing, shadowBearing } = sunPos(hour, SEASONS[season]);
    const day = alt > 0.01;
    ctx.fillStyle = "#eae6dc"; ctx.fillRect(0, 0, w, h);
    const px = w * 0.07, py = h * 0.1, pw = w * 0.86, ph = h * 0.8;
    ctx.fillStyle = "#f6f3ec"; ctx.fillRect(px, py, pw, ph);
    ctx.strokeStyle = "rgba(0,0,0,.05)"; ctx.lineWidth = 1;
    for (let x = px; x <= px + pw; x += 22) { ctx.beginPath(); ctx.moveTo(x, py); ctx.lineTo(x, py + ph); ctx.stroke(); }
    for (let y = py; y <= py + ph; y += 22) { ctx.beginPath(); ctx.moveTo(px, y); ctx.lineTo(px + pw, y); ctx.stroke(); }
    ctx.strokeStyle = "rgba(28,36,32,.25)"; ctx.strokeRect(px, py, pw, ph);

    // shadows
    const sh = trees.map((t) => {
      const r = t.r * w, H = r * 2.6, L = day ? Math.min(w * 3, (H * 0.62) / Math.tan(alt)) : 0;
      return { x: t.x * w, y: t.y * h, r, dx: Math.sin(shadowBearing) * L, dy: -Math.cos(shadowBearing) * L };
    });
    if (day) {
      ctx.fillStyle = "rgba(38,54,44,.26)";
      for (const s of sh) {
        ctx.beginPath(); ctx.arc(s.x + s.dx, s.y + s.dy, s.r, 0, 7); ctx.fill();
        ctx.save(); ctx.strokeStyle = "rgba(38,54,44,.26)"; ctx.lineWidth = s.r * 0.16;
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x + s.dx * 0.6, s.y + s.dy * 0.6); ctx.stroke(); ctx.restore();
      }
    }
    // canopies
    for (const s of sh) {
      ctx.fillStyle = "rgba(94,130,92,.78)"; ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, 7); ctx.fill();
      ctx.strokeStyle = "rgba(44,66,49,.5)"; ctx.lineWidth = 1;
      for (let k = 0.45; k < 1; k += 0.27) { ctx.beginPath(); ctx.arc(s.x, s.y, s.r * k, 0, 7); ctx.stroke(); }
      ctx.fillStyle = "#4a3f35"; ctx.beginPath(); ctx.arc(s.x, s.y, 2.5, 0, 7); ctx.fill();
    }
    if (!day) { ctx.fillStyle = "rgba(20,28,36,.45)"; ctx.fillRect(0, 0, w, h); }

    // compass + sun
    const cx = w - 44, cy = 44, R = 26;
    ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.beginPath(); ctx.arc(cx, cy, R + 8, 0, 7); ctx.fill();
    ctx.strokeStyle = "rgba(28,36,32,.2)"; ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7); ctx.stroke();
    ctx.fillStyle = INK; ctx.font = '600 10px "Manrope Variable", sans-serif'; ctx.textAlign = "center"; ctx.fillText("N", cx, cy - R + 12);
    if (day) {
      const sx = cx + Math.sin(sunBearing) * R, sy = cy - Math.cos(sunBearing) * R;
      ctx.fillStyle = "#e0a234"; ctx.beginPath(); ctx.arc(sx, sy, 6, 0, 7); ctx.fill();
    }

    // shade coverage of plaza
    let inShade = 0, tot = 0;
    if (day) {
      for (let i = 0; i < 46; i++) for (let j = 0; j < 30; j++) {
        const x = px + (i + 0.5) * pw / 46, y = py + (j + 0.5) * ph / 30; tot++;
        if (sh.some((s) => (x - s.x - s.dx) ** 2 + (y - s.y - s.dy) ** 2 < s.r * s.r)) inShade++;
      }
    }
    setShade(day ? Math.round((inShade / tot) * 100) : 100);
  }, [size, hour, season, trees, canvasRef]);

  useEffect(draw, [draw]);
  useLoop(play, (t, dt) => setHour((h) => (h + dt * 1.6 > 20 ? 5.5 : h + dt * 1.6)), wrapRef);

  const click = (e) => {
    const p = pointer(e, canvasRef.current);
    const nx = p.x / size.w, ny = p.y / size.h;
    const hit = trees.findIndex((t) => Math.hypot((t.x - nx) * size.w, (t.y - ny) * size.h) < t.r * size.w);
    if (hit >= 0) setTrees(trees.filter((_, i) => i !== hit));
    else setTrees([...trees, { x: nx, y: ny, r: canopy }]);
  };
  const { alt } = sunPos(hour, SEASONS[season]);

  return (
    <Shell
      wrapRef={wrapRef} canvasRef={canvasRef}
      canvasProps={{ onClick: click, style: { cursor: "copy" } }}
      readout={alt > 0.01 ? <>{fmtTime(hour)} · sun {Math.round(alt * 57.3)}° up · <b>{shade}% of plaza shaded</b></> : <>{fmtTime(hour)} · sun below the horizon</>}
      hint="Click the plaza to plant a tree, and click a tree to remove it. Sun angles are calculated for Orlando's latitude, in solar time. Try to keep the plaza at least 40% shaded through a summer afternoon."
      controls={<>
        <Slider label="Time of day" value={hour} min={5.5} max={20} step={0.05} onChange={(v) => { setPlay(false); setHour(v); }} fmt={fmtTime} />
        <Seg label="Season" value={season} onChange={setSeason} options={[{ label: "Summer", value: "summer" }, { label: "Equinox", value: "equinox" }, { label: "Winter", value: "winter" }]} />
        <Slider label="New tree canopy" value={canopy} min={0.03} max={0.1} step={0.005} onChange={setCanopy} fmt={(v) => `${Math.round(v * 400)} ft`} />
        <div className="pg-btns">
          <button className={`pg-btn ${play ? "on" : ""}`} onClick={() => setPlay(!play)}>{play ? "Pause" : "Play the day"}</button>
          <button className="pg-btn" onClick={() => setTrees([])}>Clear trees</button>
        </div>
      </>}
    />
  );
}

// ─────────────────────────────────────────────────────────────
// 3. Grow a Tree — recursive branching with wind and seasons
// ─────────────────────────────────────────────────────────────
const LEAVES = {
  spring: ["#a9c98d", "#c6dca4", "#f0c9d4"],
  summer: ["#4f7a4a", "#6a9358", "#3e6a44"],
  fall: ["#c98a4b", "#d9a648", "#b3563a", "#8a6a3c"],
  winter: [],
};
export function TreeSim() {
  const { wrapRef, canvasRef, size } = useCanvas(stageAspect);
  const [depth, setDepth] = useState(9);
  const [angle, setAngle] = useState(24);
  const [ratio, setRatio] = useState(0.74);
  const [wind, setWind] = useState(0.35);
  const [season, setSeason] = useState("summer");
  const [seed, setSeed] = useState(3);

  const draw = (t = 0) => {
    const ctx = canvasRef.current?.getContext("2d");
    const { w, h } = size;
    if (!ctx || !w) return;
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(28,36,32,.18)"; ctx.beginPath(); ctx.moveTo(0, h - 30); ctx.lineTo(w, h - 30); ctx.stroke();
    const r = rng(seed), leaves = LEAVES[season], A = (angle * Math.PI) / 180;
    const tips = [];
    const branch = (x, y, len, ang, d) => {
      const sway = Math.sin(t * 1.4 + d * 0.7 + x * 0.004) * wind * 0.06 * (d / depth + 0.15);
      const a = ang + sway;
      const x2 = x + Math.sin(a) * len, y2 = y - Math.cos(a) * len;
      ctx.strokeStyle = "#4a3f35";
      ctx.lineWidth = Math.max(0.6, Math.pow(depth - d + 1, 1.35) * 0.55);
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x2, y2); ctx.stroke();
      const j1 = r(), j2 = r(), j3 = r(), j4 = r(), j5 = r();
      if (d >= depth) { tips.push([x2, y2, j1, j2]); return; }
      branch(x2, y2, len * (ratio + (j3 - 0.5) * 0.12), a - A * (0.7 + j1 * 0.6), d + 1);
      branch(x2, y2, len * (ratio + (j4 - 0.5) * 0.12), a + A * (0.7 + j2 * 0.6), d + 1);
      if (j5 < 0.12 && d > 2 && d < depth - 1) branch(x2, y2, len * ratio * 0.8, a + (j5 - 0.06) * 4, d + 2);
    };
    ctx.lineCap = "round";
    const base = Math.min(h * 0.24, w * 0.22);
    branch(w / 2, h - 30, base, 0, 1);
    if (leaves.length) for (const [x, y, a, b] of tips) {
      ctx.fillStyle = leaves[Math.floor(a * leaves.length)];
      ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.arc(x, y, 2 + b * 2.6, 0, 7); ctx.fill();
    }
    ctx.globalAlpha = 1;
  };
  useEffect(() => draw(performance.now() / 1000));
  useLoop(wind > 0, (t) => draw(t), wrapRef);

  return (
    <Shell
      wrapRef={wrapRef} canvasRef={canvasRef}
      readout={<>{Math.pow(2, depth - 1).toLocaleString()}+ branch tips · seed {seed}</>}
      hint="Each branch splits into two smaller copies of itself, so a few simple rules make a convincing tree. Try a wide angle with a short ratio for an oak-like spread, or a narrow angle for something columnar."
      controls={<>
        <Slider label="Branching depth" value={depth} min={3} max={11} onChange={setDepth} />
        <Slider label="Branch angle" value={angle} min={8} max={50} onChange={setAngle} fmt={(v) => `${v}°`} />
        <Slider label="Length ratio" value={ratio} min={0.6} max={0.82} step={0.01} onChange={setRatio} fmt={(v) => v.toFixed(2)} />
        <Slider label="Wind" value={wind} min={0} max={1} step={0.05} onChange={setWind} fmt={(v) => (v === 0 ? "Calm" : `${Math.round(v * 30)} mph`)} />
        <Seg label="Season" value={season} onChange={setSeason} options={[{ label: "Spring", value: "spring" }, { label: "Summer", value: "summer" }, { label: "Fall", value: "fall" }, { label: "Winter", value: "winter" }]} />
        <div className="pg-btns"><button className="pg-btn" onClick={() => setSeed((s) => s + 1)}>Grow a new one</button></div>
      </>}
    />
  );
}

// ─────────────────────────────────────────────────────────────
// 4. Phyllotaxis — the golden-angle spiral of seed heads
// ─────────────────────────────────────────────────────────────
const GOLDEN = 137.508;
export function PhylloSim() {
  const { wrapRef, canvasRef, size } = useCanvas(stageAspect);
  const [count, setCount] = useState(700);
  const [angle, setAngle] = useState(GOLDEN);
  const [dot, setDot] = useState(0.85);
  const [grow, setGrow] = useState(null); // null or progress 0..1

  const draw = (n) => {
    const ctx = canvasRef.current?.getContext("2d");
    const { w, h } = size;
    if (!ctx || !w) return;
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, w, h);
    const c = (Math.min(w, h) / 2 - 16) / Math.sqrt(count);
    const a = (angle * Math.PI) / 180;
    for (let i = 0; i < n; i++) {
      const r = c * Math.sqrt(i), th = i * a, t = i / count;
      ctx.fillStyle = lerpColor([[214, 164, 72], [190, 140, 70], [120, 140, 90], [62, 90, 68]], t);
      ctx.beginPath(); ctx.arc(w / 2 + Math.cos(th) * r, h / 2 + Math.sin(th) * r, c * 0.5 * dot * (0.6 + t * 0.6), 0, 7); ctx.fill();
    }
  };
  useEffect(() => { if (grow === null) draw(count); });
  useLoop(grow !== null, (t, dt) => {
    setGrow((g) => {
      const next = g + dt * 0.35;
      draw(Math.floor(Math.min(1, next) * count));
      return next >= 1 ? null : next;
    });
  }, wrapRef);

  const off = Math.abs(angle - GOLDEN) < 0.01;
  return (
    <Shell
      wrapRef={wrapRef} canvasRef={canvasRef}
      readout={<>Divergence <b>{angle.toFixed(3)}°</b>{off ? " · golden angle" : ""}</>}
      hint="Sunflowers, pinecones, and succulents place each new seed about 137.5° from the last. Move the angle even a fraction of a degree and the even packing falls apart into spokes."
      controls={<>
        <Slider label="Divergence angle" value={angle} min={130} max={145} step={0.001} onChange={setAngle} fmt={(v) => `${v.toFixed(3)}°`} />
        <Slider label="Seeds" value={count} min={50} max={1600} step={10} onChange={setCount} />
        <Slider label="Seed size" value={dot} min={0.3} max={1.4} step={0.05} onChange={setDot} fmt={(v) => v.toFixed(2)} />
        <div className="pg-btns">
          <button className={`pg-btn ${off ? "on" : ""}`} onClick={() => setAngle(GOLDEN)}>Golden angle</button>
          <button className="pg-btn" onClick={() => setGrow(0)}>Watch it grow</button>
        </div>
      </>}
    />
  );
}

// ─────────────────────────────────────────────────────────────
// 5. Flocking — birds over a habitat (boids + flow field)
// ─────────────────────────────────────────────────────────────
export function FlockSim() {
  const { wrapRef, canvasRef, size } = useCanvas(stageAspect);
  const [n, setN] = useState(160);
  const [coh, setCoh] = useState(0.5);
  const [ali, setAli] = useState(0.6);
  const [sep, setSep] = useState(0.6);
  const [breeze, setBreeze] = useState(true);
  const S = useRef({ birds: [], mouse: null, noise: makeNoise(11) });

  useEffect(() => {
    if (!size.w) return;
    const b = S.current.birds;
    while (b.length < n) { const a = Math.random() * 7; b.push({ x: Math.random() * size.w, y: Math.random() * size.h, vx: Math.cos(a) * 2, vy: Math.sin(a) * 2 }); }
    b.length = n;
  }, [n, size.w, size.h]);

  useLoop(size.w > 0, (t, dt) => {
    const ctx = canvasRef.current?.getContext("2d");
    if (!ctx) return;
    const { w, h } = size, B = S.current.birds, m = S.current.mouse, k = dt * 60;
    ctx.fillStyle = "rgba(244,241,234,.32)"; ctx.fillRect(0, 0, w, h);
    for (const b of B) {
      let ax = 0, ay = 0, cx = 0, cy = 0, vx = 0, vy = 0, sx = 0, sy = 0, cnt = 0;
      for (const o of B) {
        if (o === b) continue;
        const dx = o.x - b.x, dy = o.y - b.y, d2 = dx * dx + dy * dy;
        if (d2 < 2500) { cx += o.x; cy += o.y; vx += o.vx; vy += o.vy; cnt++; if (d2 < 324) { sx -= dx / (d2 + 1); sy -= dy / (d2 + 1); } }
      }
      if (cnt) {
        ax += ((cx / cnt - b.x) * 0.0016) * coh + ((vx / cnt - b.vx) * 0.05) * ali;
        ay += ((cy / cnt - b.y) * 0.0016) * coh + ((vy / cnt - b.vy) * 0.05) * ali;
      }
      ax += sx * 1.6 * sep; ay += sy * 1.6 * sep;
      if (breeze) {
        const th = S.current.noise(b.x * 0.004, b.y * 0.004 + t * 0.05, 2) * Math.PI * 4;
        ax += Math.cos(th) * 0.04; ay += Math.sin(th) * 0.04;
      }
      if (m) { const dx = b.x - m.x, dy = b.y - m.y, d2 = dx * dx + dy * dy; if (d2 < 8100) { ax += dx / Math.sqrt(d2 + 1) * 0.5; ay += dy / Math.sqrt(d2 + 1) * 0.5; } }
      b.vx += ax * k; b.vy += ay * k;
      const sp = Math.hypot(b.vx, b.vy), mx = 2.8, mn = 1.3;
      if (sp > mx) { b.vx *= mx / sp; b.vy *= mx / sp; } else if (sp < mn) { b.vx *= mn / sp; b.vy *= mn / sp; }
      b.x = (b.x + b.vx * k + w) % w; b.y = (b.y + b.vy * k + h) % h;
      const a = Math.atan2(b.vy, b.vx);
      ctx.save(); ctx.translate(b.x, b.y); ctx.rotate(a);
      ctx.strokeStyle = INK; ctx.lineWidth = 1.3; ctx.lineCap = "round";
      ctx.beginPath(); ctx.moveTo(-5, -4); ctx.lineTo(1, 0); ctx.lineTo(-5, 4); ctx.stroke();
      ctx.restore();
    }
    if (m) { ctx.strokeStyle = "rgba(62,90,68,.35)"; ctx.beginPath(); ctx.arc(m.x, m.y, 90, 0, 7); ctx.stroke(); }
  }, wrapRef);

  return (
    <Shell
      wrapRef={wrapRef} canvasRef={canvasRef}
      canvasProps={{
        onPointerDown: (e) => { S.current.mouse = pointer(e, canvasRef.current); },
        onPointerMove: (e) => { S.current.mouse = pointer(e, canvasRef.current); },
        onPointerLeave: () => { S.current.mouse = null; },
        onPointerUp: (e) => { if (e.pointerType !== "mouse") S.current.mouse = null; },
        onPointerCancel: () => { S.current.mouse = null; },
        style: { touchAction: "pan-y" },
      }}
      readout={<>{n} birds · move your cursor (or finger) through the flock</>}
      hint="Each bird follows three local rules: stay near its neighbors, match their heading, and avoid crowding them. Your cursor acts like a hawk. The breeze adds a gentle, shifting flow field."
      controls={<>
        <Slider label="Birds" value={n} min={20} max={320} step={10} onChange={setN} />
        <Slider label="Cohesion" value={coh} min={0} max={1.5} step={0.05} onChange={setCoh} fmt={(v) => v.toFixed(2)} />
        <Slider label="Alignment" value={ali} min={0} max={1.5} step={0.05} onChange={setAli} fmt={(v) => v.toFixed(2)} />
        <Slider label="Separation" value={sep} min={0} max={1.5} step={0.05} onChange={setSep} fmt={(v) => v.toFixed(2)} />
        <div className="pg-btns"><button className={`pg-btn ${breeze ? "on" : ""}`} onClick={() => setBreeze(!breeze)}>{breeze ? "Breeze on" : "Breeze off"}</button></div>
      </>}
    />
  );
}

// ─────────────────────────────────────────────────────────────
// 6. Rain Garden — paint a yard, send a storm through it
// ─────────────────────────────────────────────────────────────
// Rates are simplified, illustrative values (inches per hour), chosen so the
// relative behaviour is right: pavement sheds everything, compacted lawn
// soaks in a little, planting beds more, and an amended rain garden the most.
const RG_MATS = [
  { key: "pave", label: "Pavement", color: [184, 180, 172], soak: 0 },
  { key: "lawn", label: "Lawn", color: [176, 198, 146], soak: 0.5 },
  { key: "bed", label: "Planting", color: [150, 132, 98], soak: 1.5 },
  { key: "garden", label: "Rain garden", color: [104, 134, 96], soak: 4 },
];
const RG_STEP = 1 / 60;       // simulation step, seconds
const RG_STORM_SECS = 12;     // a one-hour storm, sped up to 12 seconds
const RG_SLOPE = 14;          // inches of fall from the back of the yard to the street
const RG_DIP = 6;             // a rain garden sits about 6 inches below grade
const swatch = (c) => <i className="pg-sw" style={{ background: `rgb(${c.join(",")})` }} />;

export function RainSim() {
  const { wrapRef, canvasRef, size } = useCanvas(stageAspect);
  const [mat, setMat] = useState(3);
  const [brush, setBrush] = useState(2);
  const [inten, setInten] = useState(1.5);
  const [storm, setStorm] = useState(false);
  const [stats, setStats] = useState({ rain: 0, soak: 0, out: 0, pond: 0, progress: 0 });
  const S = useRef(null);
  const intenRef = useRef(inten); intenRef.current = inten;

  const layout = useCallback(() => {
    const cols = 64, cell = size.w / cols, rows = Math.max(20, Math.floor((size.h - 28) / cell));
    const m = new Uint8Array(cols * rows).fill(1);
    const set = (x0, y0, x1, y1, v) => {
      for (let y = Math.max(0, y0); y < Math.min(rows, y1); y++) for (let x = Math.max(0, x0); x < Math.min(cols, x1); x++) m[y * cols + x] = v;
    };
    const rx = Math.round(cols * 0.32), rw = Math.round(cols * 0.36), ry = Math.round(rows * 0.12), rh = Math.round(rows * 0.3);
    set(rx, ry, rx + rw, ry + rh, 0);                                         // roof
    set(rx + rw - 8, ry + rh, rx + rw - 2, rows, 0);                         // driveway to the street
    set(rx - 3, ry, rx, ry + rh + 2, 2); set(rx, ry + rh, rx + rw - 8, ry + rh + 2, 2); // foundation beds
    const noise = makeNoise(5);
    const base = new Float32Array(cols * rows);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++)
      base[y * cols + x] = RG_SLOPE * (1 - y / (rows - 1)) + (noise(x * 0.18, y * 0.18, 3) - 0.5) * 0.8;
    S.current = { cols, rows, cell, m, base, elev: new Float32Array(cols * rows), w: new Float32Array(cols * rows), d: new Float32Array(cols * rows),
      tot: { rain: 0, soak: 0, out: 0 }, stormT: 0, acc: 0, frame: 0, drops: [], img: null };
    for (let i = 0; i < m.length; i++) S.current.elev[i] = base[i] - (m[i] === 3 ? RG_DIP : 0);
    setStorm(false);
    setStats({ rain: 0, soak: 0, out: 0, pond: 0, progress: 0 });
  }, [size.w, size.h]);
  useEffect(() => { if (size.w) layout(); }, [size.w, size.h, layout]);

  const paint = (e) => {
    const g = S.current; if (!g) return;
    const p = pointer(e, canvasRef.current), gx = p.x / g.cell, gy = p.y / g.cell, r = brush;
    for (let y = Math.floor(gy - r); y <= gy + r; y++) for (let x = Math.floor(gx - r); x <= gx + r; x++) {
      if (x < 0 || y < 0 || x >= g.cols || y >= g.rows || (x + 0.5 - gx) ** 2 + (y + 0.5 - gy) ** 2 > r * r) continue;
      const i = y * g.cols + x;
      g.m[i] = mat; g.elev[i] = g.base[i] - (mat === 3 ? RG_DIP : 0);
    }
  };

  // One simulation step. Depths are in inches; each step is 1/720 of a storm-hour.
  const step = (raining) => {
    const g = S.current, { cols, rows, m, elev, w, d } = g, N = cols * rows;
    const perStep = 1 / (RG_STORM_SECS / RG_STEP);
    const rain = raining ? intenRef.current * perStep : 0;
    for (let i = 0; i < N; i++) {
      if (rain) { w[i] += rain; g.tot.rain += rain; }
      const s = Math.min(w[i], RG_MATS[m[i]].soak * perStep);
      w[i] -= s; g.tot.soak += s;
    }
    d.fill(0);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      const i = y * cols + x, wi = w[i];
      if (wi < 1e-6) continue;
      const h = elev[i] + wi;
      // head drop to each neighbour (left, right, up, down); the bottom edge drains to the street
      const dl = x > 0 ? Math.max(0, h - elev[i - 1] - w[i - 1]) : 0;
      const dr = x < cols - 1 ? Math.max(0, h - elev[i + 1] - w[i + 1]) : 0;
      const du = y > 0 ? Math.max(0, h - elev[i - cols] - w[i - cols]) : 0;
      const dd = y < rows - 1 ? Math.max(0, h - elev[i + cols] - w[i + cols]) : wi + 0.3;
      const sum = dl + dr + du + dd;
      if (sum <= 0) continue;
      const move = Math.min(wi * 0.5, sum * 0.2), k = move / sum;
      d[i] -= move;
      if (dl) d[i - 1] += dl * k;
      if (dr) d[i + 1] += dr * k;
      if (du) d[i - cols] += du * k;
      if (dd) { if (y < rows - 1) d[i + cols] += dd * k; else g.tot.out += dd * k; }
    }
    for (let i = 0; i < N; i++) w[i] = Math.max(0, w[i] + d[i]);
  };

  useLoop(size.w > 0, (t, dt) => {
    const g = S.current, ctx = canvasRef.current?.getContext("2d");
    if (!g || !ctx) return;
    const { cols, rows, cell, m, w } = g;
    g.acc += dt;
    let raining = false;
    while (g.acc >= RG_STEP) {
      g.acc -= RG_STEP;
      raining = storm && g.stormT < RG_STORM_SECS;
      if (raining) g.stormT += RG_STEP;
      step(raining);
    }
    if (storm && g.stormT >= RG_STORM_SECS) setStorm(false);

    // ground
    if (!g.img || g.img.width !== cols || g.img.height !== rows) { g.img = new ImageData(cols, rows); g.off = document.createElement("canvas"); g.off.width = cols; g.off.height = rows; }
    const px = g.img.data;
    for (let i = 0; i < cols * rows; i++) {
      const c = RG_MATS[m[i]].color, n = ((i * 2654435761) >>> 24) / 255 * 10 - 5;
      const depth = w[i] > 0.04 ? Math.min(1, Math.sqrt((w[i] - 0.04) / 1.5) + 0.15) : 0;
      px[i * 4] = c[0] + n + (70 - c[0]) * depth * 0.75;
      px[i * 4 + 1] = c[1] + n + (124 - c[1]) * depth * 0.75;
      px[i * 4 + 2] = c[2] + n + (176 - c[2]) * depth * 0.75;
      px[i * 4 + 3] = 255;
    }
    g.off.getContext("2d").putImageData(g.img, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(g.off, 0, 0, cols * cell, rows * cell);
    ctx.imageSmoothingEnabled = true;
    // garden outlines
    ctx.strokeStyle = "rgba(44,66,49,.55)"; ctx.lineWidth = 1; ctx.beginPath();
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if (m[y * cols + x] !== 3) continue;
      if (x === 0 || m[y * cols + x - 1] !== 3) { ctx.moveTo(x * cell, y * cell); ctx.lineTo(x * cell, (y + 1) * cell); }
      if (x === cols - 1 || m[y * cols + x + 1] !== 3) { ctx.moveTo((x + 1) * cell, y * cell); ctx.lineTo((x + 1) * cell, (y + 1) * cell); }
      if (y === 0 || m[(y - 1) * cols + x] !== 3) { ctx.moveTo(x * cell, y * cell); ctx.lineTo((x + 1) * cell, y * cell); }
      if (y === rows - 1 || m[(y + 1) * cols + x] !== 3) { ctx.moveTo(x * cell, (y + 1) * cell); ctx.lineTo((x + 1) * cell, (y + 1) * cell); }
    }
    ctx.stroke();
    // runoff tracers: little streaks that ride downhill wherever water is moving
    if (!g.flow) g.flow = Array.from({ length: 220 }, () => ({ x: -1, y: -1, life: 0, trail: [] }));
    const head = (x, y) => { const i = y * cols + x; return g.elev[i] + w[i]; };
    ctx.strokeStyle = "rgba(30,84,150,.75)"; ctx.lineWidth = 1.5; ctx.lineCap = "round"; ctx.lineJoin = "round"; ctx.beginPath();
    for (const f of g.flow) {
      let cx = f.x | 0, cy = f.y | 0;
      if (f.life <= 0 || cx < 0 || cy < 0 || cx >= cols || cy >= rows || w[cy * cols + cx] < 0.05) {
        f.life = 0;
        const i = (Math.random() * cols * rows) | 0;
        if (w[i] > 0.05) { f.x = (i % cols) + Math.random(); f.y = ((i / cols) | 0) + Math.random(); f.life = 40 + Math.random() * 60; f.trail = []; }
        continue;
      }
      // steepest drop in water surface among the 8 neighbours
      let bx = 0, by = 0, best = 0;
      const h0 = head(cx, cy);
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const X = cx + dx, Y = cy + dy;
        const drop = Y >= rows ? 0.3 : (X < 0 || Y < 0 || X >= cols ? -1 : (h0 - head(X, Y)) / Math.hypot(dx, dy));
        if (drop > best) { best = drop; bx = dx; by = dy; }
      }
      if (best < 0.02) { f.life = 0; continue; } // ponded water: no current
      const sp = Math.min(0.5, 0.12 + best * 0.4), nx = f.x + bx * sp, ny = f.y + by * sp;
      f.trail.push(nx, ny); if (f.trail.length > 16) f.trail.splice(0, 2);
      ctx.moveTo(f.trail[0] * cell, f.trail[1] * cell);
      for (let q = 2; q < f.trail.length; q += 2) ctx.lineTo(f.trail[q] * cell, f.trail[q + 1] * cell);
      f.x = nx; f.y = ny; f.life--;
      if (f.y >= rows) f.life = 0;
    }
    ctx.stroke();
    // street
    const sy = rows * cell;
    ctx.fillStyle = "#5f6461"; ctx.fillRect(0, sy, size.w, size.h - sy);
    ctx.strokeStyle = "rgba(255,255,255,.5)"; ctx.setLineDash([10, 10]); ctx.beginPath(); ctx.moveTo(0, sy + (size.h - sy) / 2); ctx.lineTo(size.w, sy + (size.h - sy) / 2); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = "rgba(255,255,255,.85)"; ctx.font = '600 10px "Manrope Variable", sans-serif'; ctx.textAlign = "right";
    ctx.fillText("STREET · STORM DRAIN", size.w - 10, sy + (size.h - sy) / 2 - 4);
    ctx.textAlign = "left"; ctx.fillStyle = "rgba(28,36,32,.45)"; ctx.fillText("UPHILL ↑", 10, 16);
    // rain
    if (raining) {
      ctx.strokeStyle = "rgba(60,96,130,.35)"; ctx.lineWidth = 1; ctx.beginPath();
      const k = 40 + intenRef.current * 40;
      for (let n = 0; n < k; n++) { const x = Math.random() * size.w, y = Math.random() * sy; ctx.moveTo(x, y); ctx.lineTo(x - 3, y + 9); }
      ctx.stroke();
    }
    if (++g.frame % 8 === 0) {
      let pond = 0; for (let i = 0; i < cols * rows; i++) pond += w[i];
      if (!raining && pond < 1e-4 && g.settled) return;
      g.settled = !raining && pond < 1e-4;
      setStats({ rain: g.tot.rain, soak: g.tot.soak, out: g.tot.out, pond, progress: Math.min(1, g.stormT / RG_STORM_SECS) });
    }
  }, wrapRef);

  const pct = (v) => (stats.rain > 0 ? Math.round((v / stats.rain) * 100) : 0);
  const startStorm = () => {
    const g = S.current; if (!g) return;
    g.stormT = 0; g.tot = { rain: 0, soak: 0, out: 0 }; g.w.fill(0); g.settled = false;
    setStats({ rain: 0, soak: 0, out: 0, pond: 0, progress: 0 });
    setStorm(true);
  };
  return (
    <Shell
      wrapRef={wrapRef} canvasRef={canvasRef}
      canvasProps={{
        style: { cursor: "crosshair", touchAction: "none" },
        onPointerDown: (e) => { S.current && (S.current.drag = true); e.currentTarget.setPointerCapture(e.pointerId); paint(e); },
        onPointerMove: (e) => S.current?.drag && paint(e),
        onPointerUp: () => { if (S.current) S.current.drag = false; },
        onPointerCancel: () => { if (S.current) S.current.drag = false; },
      }}
      readout={stats.rain > 0
        ? <>{storm ? `Storm ${Math.round(stats.progress * 100)}% · ` : ""}Soaked in <b>{pct(stats.soak)}%</b> · runoff <b>{pct(stats.out)}%</b>{stats.pond / stats.rain > 0.02 ? ` · ponding ${pct(stats.pond)}%` : ""}</>
        : <>Paint the yard, then start a storm</>}
      hint="The yard slopes down toward the street. Roofs and pavement shed water, so runoff races downhill to the storm drain. Paint rain gardens where that water flows — they sit a little lower and soak water in fast — and compare how much rain stays on the site. Rates are simplified for illustration."
      controls={<>
        <Seg grid label="Paint" value={mat} onChange={setMat} options={RG_MATS.map((x, k) => ({ label: <>{swatch(x.color)}{x.label}</>, value: k }))} />
        <Slider label="Brush size" value={brush} min={1} max={5} step={1} onChange={setBrush} />
        <Slider label="Storm intensity" value={inten} min={0.5} max={3} step={0.25} onChange={setInten} fmt={(v) => `${v} in/hr`} />
        <div className="pg-btns">
          <button className={`pg-btn ${storm ? "on" : ""}`} onClick={() => (storm ? setStorm(false) : startStorm())}>{storm ? "Stop storm" : "Start storm"}</button>
          <button className="pg-btn" onClick={layout}>Reset yard</button>
        </div>
      </>}
    />
  );
}

// ─────────────────────────────────────────────────────────────
// 7. Urban Heat — paint a city block, see surface temperatures
// ─────────────────────────────────────────────────────────────
// Rough, typical midday surface temperatures for illustration: degrees above
// the air temperature in full sun. Tree canopy also shades nearby cells.
const HEAT_MATS = [
  { key: "asphalt", label: "Asphalt", color: [74, 76, 78], gain: 50 },
  { key: "concrete", label: "Concrete", color: [200, 196, 188], gain: 30 },
  { key: "turf", label: "Grass", color: [158, 190, 128], gain: 8 },
  { key: "bed", label: "Planting", color: [112, 148, 98], gain: 5 },
  { key: "water", label: "Water", color: [122, 168, 196], gain: -4 },
  { key: "tree", label: "Tree", color: [80, 118, 78], gain: -2 },
];
const HEAT_RAMP = [[44, 98, 160], [96, 168, 190], [236, 222, 150], [234, 150, 70], [196, 60, 44], [120, 24, 32]];
const heatColor = (f, airF) => lerpColor(HEAT_RAMP, (f - (airF - 8)) / 64);

export function HeatSim() {
  const { wrapRef, canvasRef, size } = useCanvas(stageAspect);
  const [mat, setMat] = useState(5);
  const [brush, setBrush] = useState(1);
  const [air, setAir] = useState(92);
  const [sun, setSun] = useState(1);
  const [view, setView] = useState("thermal");
  const [stats, setStats] = useState(null);
  const [probe, setProbe] = useState(null);
  const S = useRef(null);
  const [rev, setRev] = useState(0);

  const layout = useCallback(() => {
    const cols = 40, rows = Math.max(16, Math.round(cols * size.h / size.w));
    const m = new Uint8Array(cols * rows).fill(1);
    const set = (x0, y0, x1, y1, v) => { for (let y = Math.max(0, y0); y < Math.min(rows, y1); y++) for (let x = Math.max(0, x0); x < Math.min(cols, x1); x++) m[y * cols + x] = v; };
    const mid = Math.round(rows * 0.5);
    set(0, mid - 3, cols, mid + 3, 0);                    // street
    set(0, 0, Math.round(cols * 0.45), mid - 5, 0);      // parking lot
    for (let x = 4; x < Math.round(cols * 0.45); x += 5) set(x, 2, x + 1, mid - 7, 1); // stall striping
    set(Math.round(cols * 0.55), 0, cols, mid - 5, 2);   // pocket park
    set(Math.round(cols * 0.7), 3, Math.round(cols * 0.82), 6, 4); // fountain
    set(0, mid + 5, cols, rows, 1);                      // plaza across the street
    set(Math.round(cols * 0.6), mid + 7, cols - 2, rows - 2, 3);
    [[0.62, 0.12], [0.88, 0.2], [0.6, 0.32], [0.9, 0.36]].forEach(([fx, fy]) => { m[Math.round(fy * rows) * cols + Math.round(fx * cols)] = 5; });
    S.current = { cols, rows, m, t: new Float32Array(cols * rows), off: null, img: null };
    setRev((r) => r + 1);
  }, [size.w, size.h]);
  useEffect(() => { if (size.w) layout(); }, [size.w, size.h, layout]);

  const paint = (e) => {
    const g = S.current; if (!g) return;
    const p = pointer(e, canvasRef.current), cw = size.w / g.cols, ch = size.h / g.rows;
    const gx = p.x / cw, gy = p.y / ch, r = brush - 0.5;
    for (let y = Math.floor(gy - r); y <= gy + r; y++) for (let x = Math.floor(gx - r); x <= gx + r; x++) {
      if (x < 0 || y < 0 || x >= g.cols || y >= g.rows) continue;
      if (brush === 1 ? (x !== Math.floor(gx) || y !== Math.floor(gy)) : (x + 0.5 - gx) ** 2 + (y + 0.5 - gy) ** 2 > r * r + 0.5) continue;
      g.m[y * g.cols + x] = mat;
    }
    setRev((v) => v + 1);
  };
  const probeAt = (e) => {
    const g = S.current; if (!g) return;
    const p = pointer(e, canvasRef.current), x = Math.floor(p.x / (size.w / g.cols)), y = Math.floor(p.y / (size.h / g.rows));
    if (x < 0 || y < 0 || x >= g.cols || y >= g.rows) return setProbe(null);
    const i = y * g.cols + x;
    setProbe({ name: HEAT_MATS[g.m[i]].label, f: Math.round(g.t[i]) });
  };

  // compute temperatures, then draw
  useEffect(() => {
    const g = S.current, ctx = canvasRef.current?.getContext("2d");
    if (!g || !ctx || !size.w) return;
    const { cols, rows, m } = g, N = cols * rows;
    const shade = new Float32Array(N);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if (m[y * cols + x] !== 5) continue;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
        const X = x + dx, Y = y + dy, d = Math.hypot(dx, dy);
        if (X < 0 || Y < 0 || X >= cols || Y >= rows || d > 2.3) continue;
        shade[Y * cols + X] = Math.max(shade[Y * cols + X], d < 1.5 ? 0.7 : 0.4);
      }
    }
    const raw = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const gain = HEAT_MATS[m[i]].gain;
      raw[i] = air + (gain > 0 ? gain * (1 - shade[i]) : gain) * sun;
    }
    // a little lateral mixing so hot and cool areas bleed into each other
    const t = g.t;
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      let s = raw[y * cols + x] * 4, wsum = 4;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy;
        if (X < 0 || Y < 0 || X >= cols || Y >= rows) continue;
        s += raw[Y * cols + X]; wsum++;
      }
      t[y * cols + x] = s / wsum;
    }
    let sum = 0, hi = -Infinity, lo = Infinity;
    for (let i = 0; i < N; i++) { sum += t[i]; hi = Math.max(hi, t[i]); lo = Math.min(lo, t[i]); }
    setStats({ avg: sum / N, hi, lo });

    const cw = size.w / cols, ch = size.h / rows;
    if (!g.off) { g.off = document.createElement("canvas"); }
    g.off.width = cols; g.off.height = rows;
    const img = new ImageData(cols, rows), px = img.data;
    for (let i = 0; i < N; i++) {
      const c = view === "thermal" ? heatColor(t[i], air).match(/\d+/g).map(Number) : HEAT_MATS[m[i]].color;
      px[i * 4] = c[0]; px[i * 4 + 1] = c[1]; px[i * 4 + 2] = c[2]; px[i * 4 + 3] = 255;
    }
    g.off.getContext("2d").putImageData(img, 0, 0);
    ctx.clearRect(0, 0, size.w, size.h);
    ctx.imageSmoothingEnabled = view === "thermal";
    ctx.drawImage(g.off, 0, 0, size.w, size.h);
    ctx.imageSmoothingEnabled = true;
    if (view === "plan") {
      ctx.strokeStyle = "rgba(0,0,0,.06)"; ctx.lineWidth = 1; ctx.beginPath();
      for (let x = 1; x < cols; x++) { ctx.moveTo(x * cw, 0); ctx.lineTo(x * cw, size.h); }
      for (let y = 1; y < rows; y++) { ctx.moveTo(0, y * ch); ctx.lineTo(size.w, y * ch); }
      ctx.stroke();
    }
    // tree canopies on top in both views
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
      if (m[y * cols + x] !== 5) continue;
      const cx = (x + 0.5) * cw, cy = (y + 0.5) * ch, r = Math.min(cw, ch) * 1.35;
      ctx.fillStyle = view === "thermal" ? "rgba(255,255,255,.18)" : "rgba(80,118,78,.85)";
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill();
      ctx.strokeStyle = view === "thermal" ? "rgba(255,255,255,.7)" : "rgba(44,66,49,.7)"; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.stroke();
      ctx.beginPath(); ctx.arc(cx, cy, r * 0.55, 0, 7); ctx.stroke();
    }
    // legend
    if (view === "thermal") {
      const lw = Math.min(180, size.w * 0.4), lx = size.w - lw - 14, ly = 14;
      ctx.fillStyle = "rgba(255,255,255,.9)"; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(lx - 10, ly - 8, lw + 20, 38, 8); else ctx.rect(lx - 10, ly - 8, lw + 20, 38); ctx.fill();
      const grd = ctx.createLinearGradient(lx, 0, lx + lw, 0);
      HEAT_RAMP.forEach((c, k) => grd.addColorStop(k / (HEAT_RAMP.length - 1), `rgb(${c.join(",")})`));
      ctx.fillStyle = grd; ctx.fillRect(lx, ly, lw, 8);
      ctx.fillStyle = INK; ctx.font = '600 10px "Manrope Variable", sans-serif';
      ctx.textAlign = "left"; ctx.fillText(`${air - 8}°F`, lx, ly + 22);
      ctx.textAlign = "right"; ctx.fillText(`${air + 56}°F`, lx + lw, ly + 22);
      ctx.textAlign = "left";
    }
  }, [rev, air, sun, view, size, canvasRef]);

  return (
    <Shell
      wrapRef={wrapRef} canvasRef={canvasRef}
      canvasProps={{
        style: { cursor: "crosshair", touchAction: "none" },
        onPointerDown: (e) => { S.current && (S.current.drag = true); e.currentTarget.setPointerCapture(e.pointerId); paint(e); probeAt(e); },
        onPointerMove: (e) => { if (S.current?.drag) paint(e); probeAt(e); },
        onPointerUp: () => { if (S.current) S.current.drag = false; },
        onPointerCancel: () => { if (S.current) S.current.drag = false; },
        onPointerLeave: () => setProbe(null),
      }}
      readout={stats && <>
        {probe ? <>{probe.name} <b>{probe.f}°F</b> · </> : null}
        Block average <b>{Math.round(stats.avg)}°F</b> · {Math.round(stats.avg - air) >= 0 ? `${Math.round(stats.avg - air)}° above` : `${Math.round(air - stats.avg)}° below`} the air
      </>}
      hint="Dark asphalt soaks up sun and can run tens of degrees hotter than the air, while grass, planting, water, and especially tree shade stay close to it. Paint trees along the street and over the parking lot and watch the block cool. Temperatures are rough, typical midday values for illustration."
      controls={<>
        <Seg label="View" value={view} onChange={setView} options={[{ label: "Thermal", value: "thermal" }, { label: "Plan", value: "plan" }]} />
        <Seg grid label="Paint" value={mat} onChange={setMat} options={HEAT_MATS.map((x, k) => ({ label: <>{swatch(x.color)}{x.label}</>, value: k }))} />
        <Slider label="Brush size" value={brush} min={1} max={4} step={1} onChange={setBrush} />
        <Slider label="Air temperature" value={air} min={70} max={100} step={1} onChange={setAir} fmt={(v) => `${v}°F`} />
        <Slider label="Sun" value={sun} min={0} max={1} step={0.05} onChange={setSun} fmt={(v) => (v === 0 ? "Overcast" : `${Math.round(v * 100)}%`)} />
        <div className="pg-btns"><button className="pg-btn" onClick={layout}>Reset block</button></div>
      </>}
    />
  );
}

// ─────────────────────────────────────────────────────────────
// 8. Planting Over Time — place plants, scrub the years
// ─────────────────────────────────────────────────────────────
// Generic plant types with typical sizes; real growth varies by species,
// soil, water, and climate.
const PLANTS = [
  { key: "shade", label: "Shade tree", start: 6, mature: 40, years: 25, fill: "rgba(94,130,92,.55)", line: "rgba(44,66,49,.75)" },
  { key: "small", label: "Small tree", start: 4, mature: 20, years: 12, fill: "rgba(150,176,108,.6)", line: "rgba(84,110,60,.8)" },
  { key: "shrub", label: "Shrub", start: 1.5, mature: 6, years: 4, fill: "rgba(70,104,76,.75)", line: "rgba(36,58,42,.8)" },
  { key: "ground", label: "Groundcover", start: 1, mature: 4, years: 2, fill: "rgba(186,196,120,.7)", line: "rgba(120,130,70,.6)" },
];
const siteFt = (w) => (w < 560 ? 80 : 120); // narrower site on phones so plants stay legible
const spread = (p, yr) => { const T = PLANTS[p.t]; return T.start + (T.mature - T.start) * (1 - Math.exp((-3 * yr) / T.years)); };

export function GrowSim() {
  const { wrapRef, canvasRef, size } = useCanvas(stageAspect);
  const [type, setType] = useState(0);
  const [year, setYear] = useState(0);
  const [play, setPlay] = useState(false);
  const [ghost, setGhost] = useState(true);
  // positions are stored as fractions of the site, so the plan fits any screen
  const [spots, setSpots] = useState([
    { fx: 0.15, fy: 0.23, t: 0 }, { fx: 0.48, fy: 0.18, t: 0 }, { fx: 0.82, fy: 0.29, t: 0 },
    { fx: 0.3, fy: 0.65, t: 1 }, { fx: 0.67, fy: 0.68, t: 1 }, { fx: 0.55, fy: 0.44, t: 1 },
    { fx: 0.12, fy: 0.6, t: 2 }, { fx: 0.17, fy: 0.68, t: 2 }, { fx: 0.22, fy: 0.61, t: 2 }, { fx: 0.77, fy: 0.57, t: 2 }, { fx: 0.82, fy: 0.65, t: 2 },
    { fx: 0.38, fy: 0.39, t: 3 }, { fx: 0.42, fy: 0.43, t: 3 }, { fx: 0.37, fy: 0.45, t: 3 }, { fx: 0.87, fy: 0.52, t: 3 },
  ]);
  const [cover, setCover] = useState(0);
  const SITE_FT = siteFt(size.w);
  const ftH = size.w ? SITE_FT * size.h / size.w : 77;
  const plants = spots.map((p) => ({ x: p.fx * SITE_FT, y: p.fy * ftH, t: p.t }));

  // plants whose mature canopies would overlap heavily
  const crowded = new Set();
  plants.forEach((a, i) => plants.forEach((b, j) => {
    if (j <= i) return;
    const ra = PLANTS[a.t].mature / 2, rb = PLANTS[b.t].mature / 2, d = Math.hypot(a.x - b.x, a.y - b.y);
    if (a.t === b.t && d < (ra + rb) * 0.55) { crowded.add(i); crowded.add(j); }
  }));

  useEffect(() => {
    const ctx = canvasRef.current?.getContext("2d");
    const { w, h } = size;
    if (!ctx || !w) return;
    const k = w / SITE_FT;
    ctx.fillStyle = PAPER; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(28,36,32,.06)"; ctx.lineWidth = 1; ctx.beginPath();
    for (let x = 10; x < SITE_FT; x += 10) { ctx.moveTo(x * k, 0); ctx.lineTo(x * k, h); }
    for (let y = 10; y < ftH; y += 10) { ctx.moveTo(0, y * k); ctx.lineTo(w, y * k); }
    ctx.stroke();
    // a meandering path for context
    ctx.strokeStyle = "#e6dcc6"; ctx.lineWidth = 6 * k; ctx.lineCap = "round"; ctx.beginPath();
    ctx.moveTo(0, ftH * 0.78 * k);
    ctx.bezierCurveTo(0.25 * w, ftH * 0.6 * k, 0.5 * w, ftH * 0.95 * k, 0.75 * w, ftH * 0.7 * k);
    ctx.bezierCurveTo(0.875 * w, ftH * 0.58 * k, 0.96 * w, ftH * 0.66 * k, w, ftH * 0.62 * k);
    ctx.stroke();

    const order = plants.map((p, i) => i).sort((a, b) => PLANTS[plants[b].t].mature - PLANTS[plants[a].t].mature).reverse();
    for (const i of order) {
      const p = plants[i], T = PLANTS[p.t], r = (spread(p, year) / 2) * k, cx = p.x * k, cy = p.y * k;
      ctx.fillStyle = T.fill; ctx.strokeStyle = T.line; ctx.lineWidth = 1;
      if (p.t === 1) { // scalloped edge
        ctx.beginPath();
        for (let a = 0; a <= 24; a++) { const th = (a / 24) * Math.PI * 2, rr = r * (1 + 0.06 * Math.sin(a * Math.PI)); ctx.lineTo(cx + Math.cos(th) * rr, cy + Math.sin(th) * rr); }
        ctx.closePath(); ctx.fill(); ctx.stroke();
      } else {
        ctx.beginPath(); ctx.arc(cx, cy, r, 0, 7); ctx.fill(); ctx.stroke();
      }
      if (p.t === 0 && r > 6) { // branching lines
        ctx.strokeStyle = "rgba(44,66,49,.35)"; ctx.beginPath();
        for (let a = 0; a < 7; a++) { const th = a * 0.9 + p.x; ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(th) * r * 0.8, cy + Math.sin(th) * r * 0.8); }
        ctx.stroke();
      }
      if (p.t === 3) { ctx.fillStyle = "rgba(90,100,50,.35)"; for (let a = 0; a < 8; a++) { const th = a * 2.4 + p.y, rr = r * Math.sqrt((a + 0.5) / 8) * 0.8; ctx.beginPath(); ctx.arc(cx + Math.cos(th) * rr, cy + Math.sin(th) * rr, 0.9, 0, 7); ctx.fill(); } }
      if (p.t <= 1) { ctx.fillStyle = "#4a3f35"; ctx.beginPath(); ctx.arc(cx, cy, 2, 0, 7); ctx.fill(); }
      if (ghost) {
        ctx.save(); ctx.setLineDash([4, 4]);
        ctx.strokeStyle = crowded.has(i) ? "rgba(180,70,50,.8)" : "rgba(28,36,32,.28)";
        ctx.beginPath(); ctx.arc(cx, cy, (T.mature / 2) * k, 0, 7); ctx.stroke(); ctx.restore();
      }
    }
    // scale bar + year stamp
    ctx.fillStyle = INK; ctx.strokeStyle = INK; ctx.lineWidth = 1.5;
    const bx = 14, by = h - 16;
    ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + 20 * k, by); ctx.moveTo(bx, by - 4); ctx.lineTo(bx, by + 4); ctx.moveTo(bx + 10 * k, by - 3); ctx.lineTo(bx + 10 * k, by + 3); ctx.moveTo(bx + 20 * k, by - 4); ctx.lineTo(bx + 20 * k, by + 4); ctx.stroke();
    ctx.font = '600 10px "Manrope Variable", sans-serif'; ctx.textAlign = "left"; ctx.fillText("20 ft", bx + 20 * k + 6, by + 4);
    const fs = Math.round(Math.min(28, w / 16));
    ctx.textAlign = "right"; ctx.font = `700 ${fs}px "Bricolage Grotesque Variable", sans-serif`; ctx.fillStyle = "rgba(28,36,32,.75)";
    ctx.fillText(year < 1 ? "Planting day" : `Year ${Math.floor(year)}`, w - 14, fs + 10);
    ctx.textAlign = "left";

    // canopy coverage of the site
    let on = 0, tot = 0;
    for (let gx = 0; gx < 60; gx++) for (let gy = 0; gy < 40; gy++) {
      const x = (gx + 0.5) * SITE_FT / 60, y = (gy + 0.5) * ftH / 40; tot++;
      if (plants.some((p) => (p.x - x) ** 2 + (p.y - y) ** 2 < (spread(p, year) / 2) ** 2)) on++;
    }
    setCover(Math.round((on / tot) * 100));
  }, [spots, year, ghost, size, canvasRef]); // eslint-disable-line react-hooks/exhaustive-deps

  const yearRef = useRef(year); yearRef.current = year;
  useLoop(play, (t, dt) => {
    const n = Math.min(30, yearRef.current + dt * 3);
    yearRef.current = n; setYear(n);
    if (n >= 30) setPlay(false);
  }, wrapRef);

  const click = (e) => {
    const p = pointer(e, canvasRef.current), k = size.w / SITE_FT, x = p.x / k, y = p.y / k;
    const hit = plants.findIndex((q) => Math.hypot(q.x - x, q.y - y) < Math.max(spread(q, year) / 2, 8 / k) && (q.t === type || Math.hypot(q.x - x, q.y - y) < 2.5));
    if (hit >= 0) setSpots(spots.filter((_, i) => i !== hit));
    else setSpots([...spots, { fx: x / SITE_FT, fy: y / ftH, t: type }]);
  };

  return (
    <Shell
      wrapRef={wrapRef} canvasRef={canvasRef}
      canvasProps={{ onClick: click, style: { cursor: "copy" } }}
      readout={<>{year < 1 ? "Planting day" : `Year ${Math.floor(year)}`} · canopy covers <b>{cover}%</b> of the site{crowded.size ? ` · ${crowded.size} plants crowded at maturity` : ""}</>}
      hint="New plantings look sparse on day one. Dashed rings show each plant's typical mature spread; red rings warn that plants of the same kind are spaced too tightly and will crowd each other. Click to plant; click a plant of the selected kind, or any trunk, to remove it. Sizes are typical, not species-specific."
      controls={<>
        <Seg grid label="Plant" value={type} onChange={setType} options={PLANTS.map((x, k) => ({ label: x.label, value: k }))} />
        <Slider label="Years after planting" value={year} min={0} max={30} step={0.1} onChange={(v) => { setPlay(false); setYear(v); }} fmt={(v) => (v < 1 ? "0" : Math.floor(v))} />
        <div className="pg-btns">
          <button className={`pg-btn ${play ? "on" : ""}`} onClick={() => { if (!play && year >= 30) setYear(0); setPlay(!play); }}>{play ? "Pause" : "Watch it grow"}</button>
          <button className={`pg-btn ${ghost ? "on" : ""}`} onClick={() => setGhost(!ghost)}>Mature size</button>
          <button className="pg-btn" onClick={() => { setSpots([]); setYear(0); }}>Clear</button>
        </div>
      </>}
    />
  );
}
