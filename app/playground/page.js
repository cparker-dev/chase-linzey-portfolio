"use client";
import { useState, useRef } from "react";
import Link from "next/link";
import { TerrainSim, ShadeSim, TreeSim, PhylloSim, FlockSim } from "./sims";

const SKETCHES = [
  { id: "terrain", n: "01", title: "Terrain & Runoff", blurb: "Sculpt a landform and watch rain find its way downhill.", tag: "Grading · Hydrology", Comp: TerrainSim,
    glyph: <g fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M6 30c8-14 14-4 20-12s12-6 16 2" /><path d="M6 36c8-10 14-2 20-8s12-4 16 3" opacity=".6" /><path d="M6 24c8-16 14-8 20-16" opacity=".35" /></g> },
  { id: "shade", n: "02", title: "Sun & Shade", blurb: "Plant trees on a plaza and scrub through an Orlando day.", tag: "Microclimate", Comp: ShadeSim,
    glyph: <g fill="none" stroke="currentColor" strokeWidth="1.4"><circle cx="16" cy="18" r="8" /><ellipse cx="30" cy="30" rx="9" ry="6" fill="currentColor" opacity=".18" stroke="none" /><circle cx="38" cy="10" r="3.5" /></g> },
  { id: "tree", n: "03", title: "Grow a Tree", blurb: "A few recursive rules, a little wind, and four seasons.", tag: "Recursion", Comp: TreeSim,
    glyph: <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><path d="M24 42V26M24 26l-8-10M24 26l8-10M16 16l-5-6M16 16l2-8M32 16l5-6M32 16l-2-8" /></g> },
  { id: "phyllo", n: "04", title: "Phyllotaxis", blurb: "The golden-angle spiral behind every sunflower head.", tag: "Botany · Geometry", Comp: PhylloSim,
    glyph: <g fill="currentColor">{Array.from({ length: 40 }, (_, i) => { const r = 2.6 * Math.sqrt(i), a = i * 2.39996; return <circle key={i} cx={24 + Math.cos(a) * r} cy={24 + Math.sin(a) * r} r={0.6 + i * 0.03} />; })}</g> },
  { id: "flock", n: "05", title: "Flocking", blurb: "Three simple rules, one hundred and sixty birds.", tag: "Emergence · Habitat", Comp: FlockSim,
    glyph: <g fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round"><path d="M8 20l5 3 5-3M20 12l5 3 5-3M26 26l5 3 5-3M14 34l5 3 5-3" /></g> },
];

export default function Playground() {
  const [active, setActive] = useState("terrain");
  const stageRef = useRef(null);
  const S = SKETCHES.find((s) => s.id === active);
  const pick = (id) => {
    setActive(id);
    requestAnimationFrame(() => stageRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  };
  return (
    <>
      <header className="nav scrolled">
        <div className="wrap nav-inner">
          <Link href="/" className="brand">Chase Linzey<span>.</span></Link>
          <Link href="/" className="pg-back">← Back to portfolio</Link>
        </div>
      </header>
      <main className="pg">
        <section className="wrap pg-intro">
          <div className="eyebrow">Playground</div>
          <h1 className="pg-title">Small sketches about <em>how landscapes work.</em></h1>
          <p className="lede">
            A side project: interactive studies of the systems I think about when I design, like grading, shade,
            growth, and habitat. Pick one and play. Nothing to install.
          </p>
        </section>
        <section className="wrap">
          <div className="pg-tiles" role="tablist" aria-label="Sketches">
            {SKETCHES.map((s) => (
              <button key={s.id} role="tab" aria-selected={active === s.id} className={`pg-tile ${active === s.id ? "on" : ""}`} onClick={() => pick(s.id)}>
                <svg viewBox="0 0 48 48" className="pg-glyph" aria-hidden>{s.glyph}</svg>
                <span className="pg-tile-n">{s.n}</span>
                <span className="pg-tile-title">{s.title}</span>
                <span className="pg-tile-blurb">{s.blurb}</span>
              </button>
            ))}
          </div>
          <div className="pg-active" ref={stageRef}>
            <div className="pg-active-head">
              <div>
                <span className="pg-tag">{S.tag}</span>
                <h2>{S.n} — {S.title}</h2>
              </div>
            </div>
            <S.Comp key={S.id} />
          </div>
        </section>
        <section className="wrap pg-foot">
          <p>Want to see the real work? <Link href="/#work">View projects →</Link></p>
        </section>
      </main>
    </>
  );
}
