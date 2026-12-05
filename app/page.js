"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import Image from "next/image";
import Link from "next/link";
import { SITE, FILTERS } from "./data";
import { makeNoise, contours, useLoop, reducedMotion } from "./lib/sketch";

const SECTIONS = [
  { id: "about", label: "About" },
  { id: "experience", label: "Experience" },
  { id: "work", label: "Work" },
  { id: "field", label: "In the Field" },
];

// Free form service: https://web3forms.com — the access key is set in Vercel
// as NEXT_PUBLIC_WEB3FORMS_KEY (see README). Without it the form falls back
// to opening the visitor's email app.
const FORM_KEY = process.env.NEXT_PUBLIC_WEB3FORMS_KEY;

// ── Helpers ──────────────────────────────────────────────────
function Reveal({ children, className = "", as: Tag = "div", ...rest }) {
  const ref = useRef(null);
  const [inView, setInView] = useState(false);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const o = new IntersectionObserver(([e]) => e.isIntersecting && setInView(true), { threshold: 0.08 });
    o.observe(el);
    return () => o.disconnect();
  }, []);
  return (
    <Tag ref={ref} className={`reveal ${inView ? "in" : ""} ${className}`} {...rest}>
      {children}
    </Tag>
  );
}

const CHAPTERS = {
  about: "01", experience: "02", work: "03", field: "04", playground: "05", contact: "06",
};
const CHAPTER_LABELS = {
  about: "About", experience: "Experience", work: "Selected Work", field: "In the Field", playground: "Playground", contact: "Contact",
};
function Eyebrow({ id, children }) {
  return <div className="eyebrow"><span className="eyebrow-n">{CHAPTERS[id]}</span>{children || CHAPTER_LABELS[id]}</div>;
}

// Self-drawing contour lines that open each chapter
function Divider({ seed = 1 }) {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const o = new IntersectionObserver(([e]) => e.isIntersecting && setOn(true), { threshold: 0.4 });
    o.observe(el); return () => o.disconnect();
  }, []);
  const paths = [0, 1, 2].map((k) => {
    let d = "";
    for (let x = 0; x <= 1200; x += 20) {
      const y = 30 + k * 9 + Math.sin(x / (170 + seed * 23) + seed * 1.7 + k * 0.5) * (9 - k * 2) + Math.sin(x / 61 + seed + k) * 2.5;
      d += (x ? "L" : "M") + x + " " + y.toFixed(1);
    }
    return d;
  });
  return (
    <div className={`divider ${on ? "in" : ""}`} ref={ref} aria-hidden="true">
      <svg viewBox="0 0 1200 70" preserveAspectRatio="none">
        {paths.map((d, k) => <path key={k} d={d} pathLength="1" style={{ transitionDelay: `${k * 0.18}s` }} />)}
      </svg>
    </div>
  );
}

// Horizontal swipe on touch screens
function useSwipe(onLeft, onRight) {
  const start = useRef(null);
  return {
    onTouchStart: (e) => { start.current = { x: e.touches[0].clientX, y: e.touches[0].clientY }; },
    onTouchEnd: (e) => {
      if (!start.current) return;
      const dx = e.changedTouches[0].clientX - start.current.x, dy = e.changedTouches[0].clientY - start.current.y;
      start.current = null;
      if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3) (dx < 0 ? onLeft : onRight)();
    },
  };
}

function useLockScroll(active) {
  useEffect(() => {
    if (!active) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.body.style.overflow = prev; };
  }, [active]);
}

// ── Nav ──────────────────────────────────────────────────────
function Nav({ active }) {
  const [scrolled, setScrolled] = useState(false);
  const [open, setOpen] = useState(false);
  const bar = useRef(null);
  useEffect(() => {
    const on = () => {
      setScrolled(window.scrollY > 24);
      const max = document.documentElement.scrollHeight - window.innerHeight;
      if (bar.current) bar.current.style.transform = `scaleX(${max > 0 ? window.scrollY / max : 0})`;
    };
    on();
    window.addEventListener("scroll", on, { passive: true });
    return () => window.removeEventListener("scroll", on);
  }, []);
  return (
    <>
    <header className={`nav ${scrolled ? "scrolled" : ""} ${open ? "menu-open" : ""}`}>
      <div className="progress" ref={bar} aria-hidden="true" />
      <div className="wrap nav-inner">
        <a href="#top" className="brand" onClick={() => setOpen(false)}>
          Chase Linzey<span>.</span>
        </a>
        <button className={`menu-btn ${open ? "open" : ""}`} onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open}>
          <span />
        </button>
        <nav className={`nav-links ${open ? "open" : ""}`} aria-label="Main">
          {SECTIONS.map((s) => (
            <a key={s.id} href={`#${s.id}`} className={active === s.id ? "active" : ""} onClick={() => setOpen(false)}>
              {s.label}
            </a>
          ))}
          <Link href="/playground" className="nav-play" onClick={() => setOpen(false)}>Playground</Link>
          <a href="#contact" className="btn btn-primary nav-cta" onClick={() => setOpen(false)}>
            Contact
          </a>
        </nav>
      </div>
    </header>
    <div className={`chapter-pill ${active ? "show" : ""}`} aria-hidden="true">
      <span key={active} className="chapter-pill-inner"><b>{CHAPTERS[active]}</b>{CHAPTER_LABELS[active]}</span>
    </div>
    </>
  );
}

// ── Animated topographic backdrop ────────────────────────────
function Topo({ dark = false }) {
  const wrap = useRef(null), cv = useRef(null);
  const G = useRef(null);
  useEffect(() => {
    const fit = () => {
      const el = wrap.current, c = cv.current; if (!el || !c) return;
      const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
      c.width = w * dpr; c.height = h * dpr; c.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0);
      const cols = 90, rows = Math.max(10, Math.round(cols * h / w)), noise = makeNoise(dark ? 9 : 4);
      const hf = new Float32Array(cols * rows);
      for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) hf[y * cols + x] = noise(x / cols * 3.2 + 5, y / cols * 3.2 + 2, 4);
      G.current = { w, h, cols, rows, hf };
      draw(0);
    };
    fit();
    const ro = new ResizeObserver(fit); ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);
  const draw = (t) => {
    const g = G.current, ctx = cv.current?.getContext("2d"); if (!g || !ctx) return;
    ctx.clearRect(0, 0, g.w, g.h);
    const cell = g.w / (g.cols - 1), step = 0.028, phase = (t * 0.004) % step;
    let k = 0;
    for (let L = 0.18 + phase; L < 0.85; L += step, k++) {
      ctx.strokeStyle = dark ? (k % 5 === 0 ? "rgba(238,241,234,.12)" : "rgba(238,241,234,.05)") : (k % 5 === 0 ? "rgba(62,90,68,.22)" : "rgba(62,90,68,.1)");
      ctx.lineWidth = k % 5 === 0 ? 1.1 : 0.8;
      ctx.beginPath();
      contours(g.hf, g.cols, g.rows, L, (a, b, c, d) => { ctx.moveTo(a * cell, b * cell); ctx.lineTo(c * cell, d * cell); });
      ctx.stroke();
    }
  };
  const [motion, setMotion] = useState(false);
  useEffect(() => setMotion(!reducedMotion()), []);
  useLoop(motion, (t) => draw(t), wrap);
  return <div className={`topo ${dark ? "topo-dark" : ""}`} ref={wrap} aria-hidden="true"><canvas ref={cv} /></div>;
}

function Marquee() {
  const imgs = SITE.marquee;
  return (
    <div className="marquee" aria-hidden="true">
      <div className="marquee-track">
        {[...imgs, ...imgs].map((src, i) => (
          <div className="marquee-item" key={i}><Image src={src} alt="" fill sizes="300px" /></div>
        ))}
      </div>
    </div>
  );
}

// ── Hero ─────────────────────────────────────────────────────
function Hero() {
  return (
    <section className="hero" id="top">
      <Topo />
      <div className="wrap">
        <div className="hero-grid">
          <Reveal>
            <div className="eyebrow">{SITE.role} · {SITE.location}</div>
            <h1>
              Thoughtful places, built around <em>people</em> and the land they share.
            </h1>
          </Reveal>
          <Reveal className="hero-side">
            <div className="hero-meta">
              <span><span className="dot" />Landscape Designer at <b>Innovations Design Group</b></span>
              <span>BLA, University of Arizona</span>
              <span>{SITE.status}</span>
            </div>
            <p>
              I design landscapes that balance how people use a place with the natural systems that sustain it — from
              site plans and planting design to the drawings that bring a project to life.
            </p>
            <div className="hero-actions">
              <a href="#work" className="btn btn-primary">View my work <span aria-hidden>→</span></a>
              <a href="#contact" className="btn btn-ghost">Get in touch</a>
            </div>
          </Reveal>
        </div>
        <Reveal className="hero-image wipe">
          <Image src={SITE.heroImage} alt="Rendering of a shaded, tree-lined streetscape from the Rio Rico Frontage Road project" fill priority sizes="(max-width: 1200px) 100vw, 1100px" />
          <span className="hero-caption">Rio Rico Frontage Road — ASLA submission</span>
        </Reveal>
      </div>
      <Marquee />
    </section>
  );
}

// ── About ────────────────────────────────────────────────────
function About() {
  return (
    <section className="section" id="about">
      <Divider seed={1} />
      <div className="wrap about-grid">
        <Reveal className="portrait wipe">
          <Image src={SITE.headshot} alt="Chase Linzey" fill sizes="(max-width: 960px) 380px, 420px" />
        </Reveal>
        <Reveal className="about-text">
          <Eyebrow id="about" />
          <h2 className="h2">Designing outdoor spaces that work for people and place.</h2>
          {SITE.about.paragraphs.map((p, i) => <p key={i}>{p}</p>)}
          <div className="chips" style={{ marginTop: 26 }}>
            <span className="chip green">{SITE.status}</span>
            <span className="chip">ASLA Member</span>
            <span className="chip">Orlando, FL</span>
          </div>
          <figure className="quote">
            <blockquote>“{SITE.about.quote}”</blockquote>
            <cite>— {SITE.about.quoteAuthor}</cite>
          </figure>
        </Reveal>
      </div>
    </section>
  );
}

// ── Experience ───────────────────────────────────────────────
function Experience() {
  const e = SITE.education;
  const [openExp, setOpenExp] = useState([0]);
  return (
    <section className="section tinted" id="experience">
      <Divider seed={2} />
      <div className="wrap">
        <Reveal>
          <Eyebrow id="experience" />
          <h2 className="h2">Where I've worked</h2>
        </Reveal>
        <div className="exp-list">
          {SITE.experience.map((x, i) => (
            <Reveal key={i} className={`exp ${openExp.includes(i) ? "open" : ""}`}>
              <div className="exp-period">
                {x.period}
                {x.current && <div className="exp-now"><span className="dot" />Current role</div>}
              </div>
              <div>
                <h3>{x.role}</h3>
                <div className="exp-org"><b>{x.org}</b> · {x.meta}</div>
                <ul id={`exp-${i}`}>{x.bullets.map((b, j) => <li key={j}>{b}</li>)}</ul>
                <button className="exp-toggle" aria-expanded={openExp.includes(i)} aria-controls={`exp-${i}`}
                  onClick={() => setOpenExp(openExp.includes(i) ? openExp.filter((k) => k !== i) : [...openExp, i])}>
                  {openExp.includes(i) ? "Show less" : `Show ${x.bullets.length} details`}
                </button>
              </div>
            </Reveal>
          ))}
        </div>
        <Reveal className="edu">
          <div className="exp-period">Education · {e.year}</div>
          <div>
            <h3>{e.degree}</h3>
            <p>{e.school}</p>
            <div className="chips">{e.awards.map((a) => <span key={a} className="chip">{a}</span>)}</div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

// ── Lightbox (full-screen single image) ──────────────────────
function Lightbox({ images, start, onClose, title }) {
  const [i, setI] = useState(start);
  const n = images.length;
  const go = useCallback((d) => setI((v) => (v + d + n) % n), [n]);
  useEffect(() => {
    const k = (e) => {
      if (e.key === "Escape") { e.stopPropagation(); onClose(); }
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", k, true);
    return () => window.removeEventListener("keydown", k, true);
  }, [go, onClose]);
  useLockScroll(true);
  const swipe = useSwipe(() => go(1), () => go(-1));
  return (
    <div className="lightbox" {...swipe} onClick={onClose} role="dialog" aria-modal="true" aria-label="Image viewer">
      <button className="close" onClick={onClose} aria-label="Close">✕</button>
      {n > 1 && <span className="counter">{i + 1} / {n}</span>}
      {n > 1 && <button className="arrow l" onClick={(e) => { e.stopPropagation(); go(-1); }} aria-label="Previous">‹</button>}
      <div className="lightbox-img" onClick={(e) => e.stopPropagation()}>
        <Image src={images[i]} alt={`${title} — image ${i + 1}`} fill sizes="94vw" quality={85} />
      </div>
      {n > 1 && <button className="arrow r" onClick={(e) => { e.stopPropagation(); go(1); }} aria-label="Next">›</button>}
    </div>
  );
}

// ── Project modal ────────────────────────────────────────────
function ProjectModal({ p, onClose }) {
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(null);
  const n = p.images.length;
  const go = useCallback((d) => setI((v) => (v + d + n) % n), [n]);
  const thumbRef = useRef(null);
  const swipe = useSwipe(() => go(1), () => go(-1));
  useLockScroll(true);
  useEffect(() => {
    if (zoom !== null) return;
    const k = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [go, onClose, zoom]);
  useEffect(() => {
    thumbRef.current?.children[i]?.scrollIntoView({ block: "nearest", inline: "center", behavior: "smooth" });
  }, [i]);

  return (
    <div className="modal" onClick={onClose} role="dialog" aria-modal="true" aria-label={p.title}>
      {zoom !== null && <Lightbox images={p.images} start={zoom} title={p.title} onClose={() => setZoom(null)} />}
      <div className="modal-panel" onClick={(e) => e.stopPropagation()}>
        <div className="modal-top">
          <div>
            <div className="eyebrow" style={{ marginBottom: 10 }}>{p.subtitle}</div>
            <h3>{p.title}</h3>
          </div>
          <button className="close" onClick={onClose} aria-label="Close">✕</button>
        </div>
        <div className="viewer" {...swipe}>
          {n > 1 && <span className="counter">{i + 1} / {n}</span>}
          {n > 1 && <button className="arrow l" onClick={() => go(-1)} aria-label="Previous image">‹</button>}
          <Image key={p.images[i]} src={p.images[i]} alt={`${p.title} — board ${i + 1}`} fill sizes="(max-width: 1100px) 100vw, 1040px" onClick={() => setZoom(i)} />
          {n > 1 && <button className="arrow r" onClick={() => go(1)} aria-label="Next image">›</button>}
        </div>
        {n > 1 && (
          <div className="thumbs" ref={thumbRef}>
            {p.images.map((src, j) => (
              <button key={src} className={`thumb ${j === i ? "on" : ""}`} onClick={() => setI(j)} aria-label={`Show image ${j + 1}`}>
                <Image src={src} alt="" fill sizes="96px" />
              </button>
            ))}
          </div>
        )}
        <div className="modal-body">
          <div>{p.description.map((d, j) => <p key={j}>{d}</p>)}</div>
          <dl className="facts">
            <div><dt>Location</dt><dd>{p.location}</dd></div>
            <div><dt>Size</dt><dd>{p.size}</dd></div>
            <div><dt>Date</dt><dd>{p.date}</dd></div>
          </dl>
        </div>
      </div>
    </div>
  );
}

// ── Work ─────────────────────────────────────────────────────
function Work() {
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState(null);
  const gridRef = useRef(null);
  useEffect(() => { gridRef.current?.scrollTo({ left: 0 }); }, [filter]);
  const list = filter === "all" ? SITE.projects : SITE.projects.filter((p) => p.tags.includes(filter));
  return (
    <section className="section" id="work">
      <Divider seed={3} />
      <div className="wrap">
        <Reveal className="work-head">
          <div>
            <Eyebrow id="work" />
            <h2 className="h2" style={{ marginBottom: 0 }}>Projects & studies</h2>
          </div>
          <div className="filters" role="group" aria-label="Filter projects">
            {FILTERS.map((f) => (
              <button key={f.value} className={`filter ${filter === f.value ? "on" : ""}`} aria-pressed={filter === f.value} onClick={() => setFilter(f.value)}>
                {f.label}
              </button>
            ))}
          </div>
        </Reveal>
        <div className="grid" ref={gridRef}>
          {list.map((p, idx) => {
            const regular = list.filter((q) => !(q.featured && filter === "all"));
            const featured = (p.featured && filter === "all") || (regular.length % 2 === 1 && idx === list.length - 1);
            return (
              <Reveal as="button" key={p.id} className={`card ${featured ? "featured" : ""}`} onClick={() => setOpen(p)} style={{ "--d": `${(idx % 2) * 90}ms` }}>
                <div className="card-img">
                  <Image src={p.images[0]} alt="" fill sizes={featured ? "(max-width: 1200px) 100vw, 1100px" : "(max-width: 820px) 100vw, 550px"} />
                  {p.featured && <span className="card-badge">Capstone</span>}
                  {p.images.length > 1 && <span className="card-count">{p.images.length} images</span>}
                </div>
                <div className="card-body">
                  <div>
                    <h3>{p.title}</h3>
                    <div className="card-sub">{p.subtitle}</div>
                  </div>
                  <div className="card-meta">{p.location}<br />{p.date}</div>
                </div>
              </Reveal>
            );
          })}
        </div>
        <div className="work-swipe" aria-hidden="true">Swipe to see all {list.length} projects <span>→</span></div>
      </div>
      {open && <ProjectModal p={open} onClose={() => setOpen(null)} />}
    </section>
  );
}

// ── In the field ─────────────────────────────────────────────
function Field() {
  const [zoom, setZoom] = useState(null);
  return (
    <section className="section tinted" id="field">
      <Divider seed={4} />
      <div className="wrap">
        <Reveal>
          <Eyebrow id="field" />
          <h2 className="h2">A closer look at the process</h2>
          <p className="lede">Site visits, presentations, model building, fieldwork, and everything in between.</p>
        </Reveal>
        <div className="field">
          {SITE.processPhotos.map((src, i) => (
            <button key={src} className="field-item" onClick={() => setZoom(i)} aria-label={`Open photo ${i + 1}`}>
              <Image src={src} alt={`Process photo ${i + 1}`} width={800} height={i === 0 || i === 7 ? 1067 : i === 6 ? 800 : 600} sizes="(max-width: 600px) 100vw, 400px" />
            </button>
          ))}
        </div>
        <Reveal className="cap-grid">
          <div className="cap">
            <h3>Software</h3>
            <div className="chips">{SITE.skills.software.map((s) => <span key={s} className="chip">{s}</span>)}</div>
          </div>
          <div className="cap">
            <h3>Design & Professional</h3>
            <div className="chips">{SITE.skills.design.map((s) => <span key={s} className="chip">{s}</span>)}</div>
          </div>
        </Reveal>
      </div>
      {zoom !== null && <Lightbox images={SITE.processPhotos} start={zoom} title="Process" onClose={() => setZoom(null)} />}
    </section>
  );
}

// ── Playground teaser ────────────────────────────────────────
function Teaser() {
  const wrap = useRef(null), cv = useRef(null);
  const [motion, setMotion] = useState(false);
  useEffect(() => setMotion(!reducedMotion()), []);
  const draw = (t) => {
    const el = wrap.current, c = cv.current; if (!el || !c) return;
    const w = el.clientWidth, h = el.clientHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (c.width !== Math.round(w * dpr) || c.height !== Math.round(h * dpr)) { c.width = Math.round(w * dpr); c.height = Math.round(h * dpr); }
    const ctx = c.getContext("2d"); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const n = 520, sc = (Math.min(w, h) / 2 - 20) / Math.sqrt(n), a = (137.508 + Math.sin(t * 0.3) * 0.12) * Math.PI / 180;
    for (let i = 0; i < n; i++) {
      const r = sc * Math.sqrt(i), th = i * a + t * 0.05, f = i / n;
      ctx.fillStyle = `rgba(${214 - f * 150 | 0},${164 - f * 74 | 0},${72 - f * 4 | 0},.9)`;
      ctx.beginPath(); ctx.arc(w / 2 + Math.cos(th) * r, h / 2 + Math.sin(th) * r, sc * 0.42 * (0.6 + f * 0.6), 0, 7); ctx.fill();
    }
  };
  useEffect(() => { draw(0); const ro = new ResizeObserver(() => draw(performance.now() / 1000)); ro.observe(wrap.current); return () => ro.disconnect(); }, []);
  useLoop(motion, (t) => draw(t), wrap);
  return (
    <section className="section" id="playground">
      <Divider seed={5} />
      <div className="wrap">
        <Link href="/playground" className="teaser">
          <div className="teaser-text">
            <Eyebrow id="playground" />
            <h2>Got a minute? <em>Play with a few landscape systems.</em></h2>
            <p>A side project of small interactive sketches: sculpt terrain and watch the runoff, cast tree shade across a plaza, grow a branching tree, and more.</p>
            <div className="teaser-list">
              {["Terrain & Runoff", "Sun & Shade", "Grow a Tree", "Phyllotaxis", "Flocking"].map((t) => <span className="chip" key={t}>{t}</span>)}
            </div>
            <span className="btn btn-primary" style={{ alignSelf: "flex-start" }}>Open the playground <span aria-hidden>→</span></span>
          </div>
          <div className="teaser-art" ref={wrap}><canvas ref={cv} aria-hidden="true" /></div>
        </Link>
      </div>
    </section>
  );
}

// ── Contact ──────────────────────────────────────────────────
function Contact() {
  const [form, setForm] = useState({ name: "", email: "", message: "" });
  const [state, setState] = useState("idle"); // idle | sending | sent | error
  const [error, setError] = useState("");
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError("");
    if (!form.name.trim() || !form.message.trim()) return setError("Please add your name and a message.");
    if (!/^\S+@\S+\.\S+$/.test(form.email)) return setError("Please enter a valid email address so I can reply.");
    if (e.target.botcheck?.checked) return; // spam bot

    if (!FORM_KEY) {
      const body = `${form.message}\n\n— ${form.name} (${form.email})`;
      window.location.href = `mailto:${SITE.contact.email}?subject=${encodeURIComponent(`Portfolio inquiry from ${form.name}`)}&body=${encodeURIComponent(body)}`;
      return;
    }

    setState("sending");
    try {
      const res = await fetch("https://api.web3forms.com/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        body: JSON.stringify({
          access_key: FORM_KEY,
          subject: `New message from ${form.name} — chaselinzey portfolio`,
          from_name: "Portfolio contact form",
          name: form.name,
          email: form.email,
          replyto: form.email,
          message: form.message,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.success === false) throw new Error(data.message || "Send failed");
      setState("sent");
      setForm({ name: "", email: "", message: "" });
    } catch {
      setState("error");
      setError(`Something went wrong sending your message. Please try again, or email me directly at ${SITE.contact.email}.`);
    }
  }

  return (
    <section className="section contact" id="contact">
      <svg className="contact-edge" viewBox="0 0 1440 120" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 120V70C160 30 300 18 470 38s300 66 500 52 320-70 470-62v112z" />
        <path className="edge-line" d="M0 58C160 18 300 6 470 26s300 66 500 52 320-70 470-62" />
        <path className="edge-line" d="M0 44C160 6 300 -4 470 14s300 64 500 50 320-70 470-62" />
      </svg>
      <Topo dark />
      <div className="wrap contact-grid">
        <Reveal>
          <Eyebrow id="contact" />
          <h2 className="h2">Let's talk about a project.</h2>
          <p className="lede">
            I'm glad to connect with fellow designers, firms, collaborators, and anyone interested in thoughtful
            landscape architecture. Send a note and I'll get back to you.
          </p>
          <dl className="contact-links">
            <div><dt>Email</dt><dd><a href={`mailto:${SITE.contact.email}`}>{SITE.contact.email}</a></dd></div>
            <div><dt>LinkedIn</dt><dd><a href={SITE.contact.linkedin} target="_blank" rel="noopener noreferrer">{SITE.contact.linkedinLabel}</a></dd></div>
          </dl>
        </Reveal>
        <Reveal>
          {state === "sent" ? (
            <div className="form form-success" role="status">
              <h3>Thanks — message sent.</h3>
              <p>I'll get back to you as soon as I can.</p>
              <button className="btn btn-ghost" onClick={() => setState("idle")}>Send another</button>
            </div>
          ) : (
            <form className="form" onSubmit={submit} noValidate>
              <div className="form-row">
                <label className="field-label">Name
                  <input className="input" name="name" autoComplete="name" value={form.name} onChange={set("name")} placeholder="Your name" required />
                </label>
                <label className="field-label">Email
                  <input className="input" name="email" type="email" autoComplete="email" value={form.email} onChange={set("email")} placeholder="you@example.com" required />
                </label>
              </div>
              <label className="field-label">Message
                <textarea className="input" name="message" rows={6} value={form.message} onChange={set("message")} placeholder="Tell me a little about what you have in mind…" required />
              </label>
              <label className="hp" aria-hidden="true">Leave empty<input type="checkbox" name="botcheck" tabIndex={-1} /></label>
              {error && <div className="form-error" role="alert">{error}</div>}
              <button className="btn btn-primary" type="submit" disabled={state === "sending"}>
                {state === "sending" ? "Sending…" : <>Send message <span aria-hidden>→</span></>}
              </button>
              {!FORM_KEY && <p className="form-note">This will open your email app with your message ready to send.</p>}
            </form>
          )}
        </Reveal>
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="wrap">
        <span>© {new Date().getFullYear()} Chase Linzey · Landscape Design</span>
        <span><a href={SITE.contact.linkedin} target="_blank" rel="noopener noreferrer">LinkedIn</a> · <a href="#top">Back to top ↑</a></span>
      </div>
    </footer>
  );
}

// ── Page ─────────────────────────────────────────────────────
export default function Page() {
  const [active, setActive] = useState("");
  useEffect(() => {
    const ids = [...SECTIONS.map((s) => s.id), "contact"];
    const obs = new IntersectionObserver(
      (es) => es.forEach((e) => e.isIntersecting && setActive(window.scrollY < 200 ? "" : e.target.id)),
      { rootMargin: "-45% 0px -50% 0px" }
    );
    ids.forEach((id) => { const el = document.getElementById(id); if (el) obs.observe(el); });
    const top = () => window.scrollY < 200 && setActive("");
    window.addEventListener("scroll", top, { passive: true });
    return () => { obs.disconnect(); window.removeEventListener("scroll", top); };
  }, []);
  return (
    <>
      <Nav active={active} />
      <main>
        <Hero />
        <About />
        <Experience />
        <Work />
        <Field />
        <Teaser />
        <Contact />
      </main>
      <Footer />
    </>
  );
}
