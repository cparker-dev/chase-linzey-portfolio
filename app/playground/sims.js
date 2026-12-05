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
export function Seg({ label, options, value, onChange }) {
  return (
    <div className="pg-seg-wrap">
      {label && <span className="pg-seg-label">{label}</span>}
      <div className="pg-seg" role="group" aria-label={label}>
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
