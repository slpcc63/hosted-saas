"use client";
import { useState } from "react";
import s from "./doxle-home.module.css";
import type { Platform, Product } from "@/lib/doxle-catalog";

export function DoxleNav({ signInHref }: { signInHref: string }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return <div className={s.headerRight}>
    <nav id="main-nav" aria-label="Main" className={`${s.links} ${open ? s.open : ""}`}>
      <a href="#extensions" onClick={close}>Square extensions</a>
      <a href="#apps" onClick={close}>Apps</a>
      <a href="#creation-suite" onClick={close}>Creation Suite</a>
      <a href="#access" onClick={close}>Get access</a>
      <a href="#faq" onClick={close}>FAQ</a>
    </nav>
    <a className={s.outlineBtn} href={signInHref}>Sign in</a>
    <button type="button" className={s.menuBtn} onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="main-nav" aria-label="Menu">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M3 6h14M3 10h14M3 14h14" /></svg>
    </button>
  </div>;
}

const filters: [Platform | "all", string][] = [["all", "All"], ["mac", "Mac"], ["ios", "iPhone & iPad"], ["android", "Android"], ["square", "Square"]];

function Card({ p, extension }: { p: Product; extension: boolean }) {
  return <article className={s.card} id={p.id}>
    {p.icon ? <img src={p.icon.src} alt="" width={64} height={64} loading="lazy" /> : <div className={s.noIcon} aria-hidden="true">Icon to come</div>}
    <div className={s.cardBody}>
      <h3>{p.name}</h3>
      <p className={s.desc}>{p.desc}</p>
      <div className={s.chips}>
        <span className={extension ? s.status : s.statusOutline}>{p.status}</span>
        {p.chips.map(c => <span className={s.chip} key={c}>{c}</span>)}
      </div>
      {extension ? <div className={s.cardFoot}>
        <p className={s.requires}>Requires a Square account</p>
        <div className={s.cardActions}>
          {p.primary ? <a className={s.cardBtn} href={p.primary.href}>{p.primary.label}</a> : null}
          {p.secondary ? <a className={s.cardLink} href={p.secondary.href}>{p.secondary.label}</a> : null}
        </div>
        {p.primary?.note ? <p className={s.note}>{p.primary.note}</p> : null}
      </div> : null}
    </div>
  </article>;
}

export function DoxleCatalog({ extensions, apps, creationSuite }: { extensions: Product[]; apps: Product[]; creationSuite: Product[] }) {
  const [f, setF] = useState<Platform | "all">("all");
  const keep = (p: Product) => f === "all" || p.platforms.includes(f);
  const exts = extensions.filter(keep), as = apps.filter(keep), suite = creationSuite.filter(keep);
  const showAll = <button type="button" className={s.linkBtn} onClick={() => setF("all")}>Show all products</button>;
  return <>
    <div className={s.wrap}>
      <div role="group" aria-label="Filter by platform" className={s.filter}>
        <span className={s.filterLabel}>Platform</span>
        {filters.map(([id, label]) => <button type="button" key={id} className={s.filterBtn} aria-pressed={f === id} onClick={() => setF(id)}>{label}</button>)}
      </div>
    </div>
    <section id="extensions" className={`${s.wrap} ${s.section}`} style={{ paddingTop: 48 }} aria-labelledby="ext-title">
      <h2 id="ext-title">Square extensions for shift-based teams</h2>
      <p className={s.sectionLead}>Built for restaurants, cafés and shops that schedule and clock in with Square. Each one works alongside Square, so your schedules and time cards stay where they are.</p>
      {exts.length === 0 ? <p className={s.empty}>No extensions for this platform. {showAll}</p> : null}
      <div className={`${s.grid} ${s.extGrid}`}>{exts.map(p => <Card p={p} extension key={p.id} />)}</div>
    </section>
    <section id="apps" className={`${s.wrap} ${s.section}`} aria-labelledby="apps-title">
      <h2 id="apps-title">Apps for Mac, iPhone and iPad</h2>
      <p className={s.sectionLead}>Focused apps for everyday life and work. They aren’t in the App Store yet; each card shows where it stands today.</p>
      {as.length === 0 ? <p className={s.empty}>No apps for this platform yet. {showAll}</p> : null}
      <div className={`${s.grid} ${s.appGrid}`}>{as.map(p => <Card p={p} extension={false} key={p.id} />)}</div>
    </section>
    <section id="creation-suite" className={`${s.wrap} ${s.section}`} aria-labelledby="suite-title">
      <h2 id="suite-title">Doxle Creation Suite</h2>
      <p className={s.sectionLead}>Apps for making games and comic books of your own. Gloam and Crosshatch are still being built and aren’t available to download yet.</p>
      {suite.length === 0 ? <p className={s.empty}>No Creation Suite apps for this platform yet. {showAll}</p> : null}
      <div className={`${s.grid} ${s.extGrid}`}>{suite.map(p => <Card p={p} extension={false} key={p.id} />)}</div>
      <p className={s.sectionLead} style={{ marginTop: 20 }}>Planned next: apps for books and short stories, animated series and training videos.</p>
    </section>
  </>;
}
