"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { flushSync } from "react-dom";
import { createPortal } from "react-dom";
import Image from "next/image";
import Link from "next/link";
import { SITE, FILTERS } from "./data";
import { makeNoise, contours, useLoop, reducedMotion } from "./lib/sketch";
import { Lightbox, Photo, useLockScroll, useDialogFocus, useSwipe, prefersReducedMotion } from "./ui";

// Smooth page-level morphs (card → project, filter reshuffles) where the
// browser supports View Transitions; everywhere else it just updates.
const canMorph = () => typeof document !== "undefined" && "startViewTransition" in document && !prefersReducedMotion();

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

// Which project a strip image belongs to, for the viewer caption
const projectFor = (src) => SITE.projects.find((p) => p.images.includes(src));

function Marquee({ onOpen }) {
  const imgs = SITE.marquee;
  return (
    <div className="marquee">
      <div className="marquee-track">
        {[...imgs, ...imgs].map((src, i) => {
          const copy = i >= imgs.length;
          const p = projectFor(src);
          return (
            <button
              className="marquee-item" key={i} onClick={() => onOpen(i % imgs.length)}
              aria-label={copy ? undefined : `Open ${p ? p.title : "image"} full screen`}
              aria-hidden={copy || undefined} tabIndex={copy ? -1 : undefined}
            >
              <Photo src={src} alt="" fill sizes="300px" />
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ── Hero ─────────────────────────────────────────────────────
const SLIDE_MS = 6500;
const HEADLINE = [["Thoughtful"], ["places,"], ["built"], ["around"], ["people", true], ["and"], ["the"], ["land"], ["they"], ["share."]];

function HeroCarousel({ onOpen, holding }) {
  const slides = SITE.heroSlides;
  const n = slides.length;
  const [i, setI] = useState(0);
  const [prev, setPrev] = useState(-1);
  const [mounted, setMounted] = useState(1); // slides load one step ahead, never all at once
  const [paused, setPaused] = useState(false);
  const [hover, setHover] = useState(false);
  const [visible, setVisible] = useState(true);
  const [still, setStill] = useState(false);
  const ref = useRef(null);
  useEffect(() => setStill(prefersReducedMotion()), []);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const o = new IntersectionObserver(([e]) => setVisible(e.isIntersecting), { threshold: 0.15 });
    o.observe(el); return () => o.disconnect();
  }, []);
  const show = (k) => {
    if (k === i) return;
    setPrev(i);
    setI(k);
    setMounted((m) => Math.max(m, Math.min(n, k + 2)));
  };
  const running = !still && !paused && !hover && visible && !holding;
  const cur = slides[i];

  return (
    <div
      className={`hero-image ${running ? "" : "is-held"}`} ref={ref}
      onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)}
      onPointerLeave={() => setHover(false)}
    >
      <button className="hero-frame" onClick={() => onOpen(i)} aria-label={`Open full image: ${cur.caption}`}>
        {slides.slice(0, mounted).map((s, k) => (
          <div
            key={s.src}
            className={`hero-slide ${k === i ? "on" : ""} ${k === prev ? "was" : ""}`}
            style={{ "--z": s.zoom || 1, "--focus": s.focus || "50% 50%" }}
            aria-hidden={k !== i}
          >
            <Photo
              src={s.src} alt={s.alt} fill priority={k === 0} sizes="(max-width: 1200px) 100vw, 1100px"
              onLoad={k === 0 ? () => setMounted((m) => Math.max(m, 2)) : undefined}
            />
          </div>
        ))}
        <span className="hero-expand" aria-hidden="true">
          <svg viewBox="0 0 16 16" width="14" height="14"><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" /></svg>
          View full board
        </span>
      </button>
      <span className="hero-caption" key={cur.caption} aria-live="polite">{cur.caption}</span>
      {n > 1 && (
        <div className="hero-ctrl">
          {slides.map((s, k) => (
            <button key={s.src} className={`hero-dot ${k === i ? "on" : ""}`} onClick={() => show(k)} aria-label={`Show image ${k + 1}: ${s.caption}`} aria-current={k === i}>
              {k === i && !still && (
                <i key={i} style={{ animationDuration: `${SLIDE_MS}ms`, animationPlayState: running ? "running" : "paused" }}
                  onAnimationEnd={() => show((i + 1) % n)} />
              )}
            </button>
          ))}
          {!still && (
            <button className="hero-pause" onClick={() => setPaused(!paused)} aria-label={paused ? "Play slideshow" : "Pause slideshow"}>
              {paused
                ? <svg viewBox="0 0 12 12" width="10" height="10"><path d="M3 1.5v9l7.5-4.5z" fill="currentColor" /></svg>
                : <svg viewBox="0 0 12 12" width="10" height="10"><path d="M3 1.5h2v9H3zM7 1.5h2v9H7z" fill="currentColor" /></svg>}
            </button>
          )}
        </div>
      )}
    </div>
  );
}

function Hero() {
  const [view, setView] = useState(null); // { items, start, title }
  const heroItems = SITE.heroSlides.map((s) => ({ src: s.src, alt: s.alt, caption: s.caption }));
  const stripItems = SITE.marquee.map((src) => {
    const p = projectFor(src);
    return { src, alt: p ? `${p.title} board` : "Project board", caption: p ? `${p.title} · ${p.subtitle}` : "" };
  });
  return (
    <section className="hero" id="top">
      <Topo />
      <div className="wrap">
        <div className="hero-grid">
          <div className="hero-copy">
            <div className="eyebrow hero-in" style={{ "--d": "0ms" }}>{SITE.role} · {SITE.location}</div>
            <h1 aria-label={SITE.heroLine}>
              {HEADLINE.map(([w, em], k) => (
                <span key={k}>
                  <span className="hw" aria-hidden="true">
                    <span style={{ "--d": `${120 + k * 55}ms` }}>{em ? <em>{w}</em> : w}</span>
                  </span>{k < HEADLINE.length - 1 ? " " : ""}
                </span>
              ))}
            </h1>
          </div>
          <div className="hero-side hero-in" style={{ "--d": "450ms" }}>
            <div className="hero-meta">
              <span><span className="dot dot-live" />{SITE.availability}</span>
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
          </div>
        </div>
        <HeroCarousel holding={!!view} onOpen={(k) => setView({ items: heroItems, start: k, title: "Featured work" })} />
      </div>
      <Marquee onOpen={(k) => setView({ items: stripItems, start: k, title: "Selected boards" })} />
      {view && <Lightbox items={view.items} start={view.start} title={view.title} onClose={() => setView(null)} />}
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
          <Photo src={SITE.headshot} alt="Chase Linzey" fill sizes="(max-width: 640px) 100vw, (max-width: 960px) 380px, 420px" />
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

// ── Project modal ────────────────────────────────────────────
function ProjectModal({ p, onClose, morphing }) {
  const [i, setI] = useState(0);
  const [zoom, setZoom] = useState(null);
  const [closing, setClosing] = useState(false);
  const n = p.images.length;
  const go = useCallback((d) => setI((v) => (v + d + n) % n), [n]);
  const thumbRef = useRef(null), panel = useRef(null);
  const swipe = useSwipe(() => go(1), () => go(-1));
  useLockScroll(true);
  useDialogFocus(panel);

  const close = useCallback(() => {
    if (closing) return;
    if (canMorph() || prefersReducedMotion()) return onClose(); // the page morphs it closed
    setClosing(true);
    setTimeout(onClose, 220);
  }, [closing, onClose]);

  useEffect(() => {
    if (zoom !== null) return;
    const k = (e) => {
      if (e.key === "Escape") close();
      if (e.key === "ArrowRight" && n > 1) go(1);
      if (e.key === "ArrowLeft" && n > 1) go(-1);
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [go, close, zoom, n]);
  useEffect(() => {
    const strip = thumbRef.current, t = strip?.children[i];
    if (!strip || !t) return;
    // centre the active thumbnail without scrolling anything else on the page
    strip.scrollTo({ left: t.offsetLeft - strip.clientWidth / 2 + t.clientWidth / 2, behavior: "smooth" });
  }, [i]);

  const near = new Set([i, (i + 1) % n, (i - 1 + n) % n]);
  return createPortal(
    <>
      <div className={`modal ${closing ? "is-closing" : ""} ${morphing ? "is-morphing" : ""}`} onClick={close}>
        <div className="modal-panel" ref={panel} onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" aria-label={p.title}>
          <div className="modal-top">
            <div>
              <div className="eyebrow" style={{ marginBottom: 10 }}>{p.subtitle}</div>
              <h3>{p.title}</h3>
            </div>
            <button className="close" onClick={close} aria-label="Close project" data-autofocus>✕</button>
          </div>
          <div className="viewer" style={{ viewTransitionName: "project-media" }} {...swipe}>
            {p.images.map((src, j) => near.has(j) && (
              <button key={src} className={`viewer-slide ${j === i ? "on" : ""}`} onClick={() => setZoom(j)}
                tabIndex={j === i ? 0 : -1} aria-hidden={j !== i} aria-label={`Open board ${j + 1} full screen`}>
                <Image src={src} alt={`${p.title} — board ${j + 1}`} fill sizes="(max-width: 1100px) 100vw, 1040px" priority={j === 0} />
              </button>
            ))}
            {n > 1 && <span className="counter">{i + 1} / {n}</span>}
            <span className="viewer-hint" aria-hidden="true">Click to enlarge</span>
            {n > 1 && <button className="arrow l" onClick={() => go(-1)} aria-label="Previous image">‹</button>}
            {n > 1 && <button className="arrow r" onClick={() => go(1)} aria-label="Next image">›</button>}
          </div>
          {n > 1 && (
            <div className="thumbs" ref={thumbRef}>
              {p.images.map((src, j) => (
                <button key={src} className={`thumb ${j === i ? "on" : ""}`} onClick={() => setI(j)} aria-label={`Show image ${j + 1}`} aria-current={j === i}>
                  <Photo src={src} alt="" fill sizes="96px" />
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
      {zoom !== null && (
        <Lightbox
          items={p.images.map((src, j) => ({ src, alt: `${p.title} — board ${j + 1}` }))}
          start={zoom} title={p.title}
          onClose={() => setZoom(null)}
        />
      )}
    </>,
    document.body
  );
}

// ── Work ─────────────────────────────────────────────────────
function Work() {
  const [filter, setFilter] = useState("all");
  const [open, setOpen] = useState(null);
  const [morph, setMorph] = useState(null); // project id whose cover is morphing
  const gridRef = useRef(null), pill = useRef(null);
  useEffect(() => { gridRef.current?.scrollTo({ left: 0 }); }, [filter]);
  const list = filter === "all" ? SITE.projects : SITE.projects.filter((p) => p.tags.includes(filter));
  const regular = list.filter((q) => !(q.featured && filter === "all"));

  const changeFilter = (v) => {
    if (v === filter) return;
    const g = gridRef.current;
    if (!canMorph() || !g) return setFilter(v);
    g.classList.add("vt-cards");
    const t = document.startViewTransition(() => flushSync(() => setFilter(v)));
    t.finished.finally(() => g.classList.remove("vt-cards"));
  };
  const openProject = (p) => {
    if (!canMorph()) { setMorph(null); return setOpen(p); }
    flushSync(() => setMorph(p.id));
    const t = document.startViewTransition(() => flushSync(() => setOpen(p)));
    t.finished.finally(() => setMorph(null));
  };
  const closeProject = () => {
    if (!open) return;
    if (!canMorph()) return setOpen(null);
    const id = open.id;
    const t = document.startViewTransition(() => flushSync(() => { setMorph(id); setOpen(null); }));
    t.finished.finally(() => setMorph(null));
  };

  // "View project" label that follows the cursor over cards (mouse only)
  const movePill = (e) => {
    const el = pill.current; if (!el || e.pointerType !== "mouse") return;
    el.style.transform = `translate3d(${e.clientX}px, ${e.clientY}px, 0)`;
    el.classList.toggle("on", !!e.target.closest?.(".card"));
  };
  const hidePill = () => pill.current?.classList.remove("on");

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
              <button key={f.value} className={`filter ${filter === f.value ? "on" : ""}`} aria-pressed={filter === f.value} onClick={() => changeFilter(f.value)}>
                {f.label}
              </button>
            ))}
          </div>
        </Reveal>
        <div className="grid" ref={gridRef} onPointerMove={movePill} onPointerLeave={hidePill}>
          {list.map((p, idx) => {
            const featured = (p.featured && filter === "all") || (regular.length % 2 === 1 && idx === list.length - 1);
            const named = morph === p.id && open?.id !== p.id;
            return (
              <Reveal as="button" key={p.id} className={`card ${featured ? "featured" : ""}`} onClick={() => openProject(p)}
                style={{ "--d": `${(idx % 2) * 90}ms`, "--vtn": `card-${p.id}` }} aria-label={`Open project: ${p.title}`}>
                <div className="card-img" style={named ? { viewTransitionName: "project-media" } : undefined}>
                  <Photo src={p.images[0]} alt="" fill sizes={featured ? "(max-width: 1200px) 100vw, 1100px" : "(max-width: 640px) 84vw, (max-width: 820px) 100vw, 550px"} />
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
      <div className="cursor-pill" ref={pill} aria-hidden="true"><span>View project</span></div>
      {open && <ProjectModal p={open} morphing={morph !== null} onClose={closeProject} />}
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
              <Photo src={src} alt={`Process photo ${i + 1}`} width={800} height={i === 0 || i === 7 ? 1067 : i === 6 ? 800 : 600} sizes="(max-width: 640px) 50vw, 400px" />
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
      {zoom !== null && <Lightbox items={SITE.processPhotos.map((src, i) => ({ src, alt: `Process photo ${i + 1}` }))} start={zoom} title="In the field" onClose={() => setZoom(null)} />}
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
            <p>A side project of small interactive sketches: sculpt terrain and watch the runoff, send a storm through a rain garden, paint a block and feel the heat, watch a planting plan grow in, and more.</p>
            <div className="teaser-list">
              {["Terrain & Runoff", "Sun & Shade", "Rain Garden", "Urban Heat", "Planting Over Time", "Grow a Tree", "Phyllotaxis", "Flocking"].map((t) => <span className="chip" key={t}>{t}</span>)}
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
