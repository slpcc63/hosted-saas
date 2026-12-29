import type { Metadata } from "next";
import type { StaticImageData } from "next/image";
import home from "@/components/doxle/doxle-home.module.css";
import s from "@/components/doxle/product-page.module.css";
import doxleD from "@/components/doxle/doxle-d-128.png";
import ogImage from "@/components/doxle/og-doxle.png";
import { doxleIcons } from "@/lib/doxle-meta";
import { doxleAppSignIn, doxleSiteOrigin, doxleSupportHref } from "@/lib/doxle-contact";

// Shared layout for www.doxleapps.com/cadence, /sentinel and /handoff. Words and screens live in lib/doxle-product-pages.ts.
export type Shot = { light: StaticImageData; dark?: StaticImageData; alt: string; caption: string; kind: "phone" | "screen" };
export type ProductPageData = {
  id: string; name: string; icon: StaticImageData; tagline: string; lead: string; status: string;
  metaTitle: string; metaDescription: string;
  primary: { label: string; href: string }; showSignIn: boolean;
  hero: Shot;
  steps: { title: string; text: string; shot?: Shot }[];
  features: { title: string; text: string }[];
  building?: { title: string; items: string[] };
  needs: string[]; data: string[];
  faq: { q: string; a: string }[];
  closing: { title: string; text: string };
};

const siblings = [
  { id: "cadence", name: "Cadence", line: "Square shifts in everyone’s own calendar." },
  { id: "sentinel", name: "Sentinel", line: "Missed punches, answered and reviewed." },
  { id: "handoff", name: "Handoff", line: "Every shift sets up the next one." }
];

export function productMetadata(p: ProductPageData): Metadata {
  const url = `${doxleSiteOrigin}/${p.id}`;
  return {
    metadataBase: new URL(doxleSiteOrigin), title: p.metaTitle, description: p.metaDescription, icons: doxleIcons,
    alternates: { canonical: url },
    openGraph: { type: "website", url, siteName: "Doxle", title: p.metaTitle, description: p.metaDescription, images: [{ url: ogImage.src, width: 1200, height: 630, alt: "Doxle" }] },
    twitter: { card: "summary_large_image", title: p.metaTitle, description: p.metaDescription, images: [ogImage.src] },
    robots: { index: true, follow: true }
  };
}

function Screen({ shot, eager }: { shot: Shot; eager?: boolean }) {
  return <figure className={shot.kind === "phone" ? s.phone : s.screen}>
    <picture>
      {shot.dark ? <source media="(prefers-color-scheme: dark)" srcSet={shot.dark.src} width={shot.dark.width} height={shot.dark.height} /> : null}
      <img src={shot.light.src} width={shot.light.width} height={shot.light.height} alt={shot.alt} loading={eager ? "eager" : "lazy"} />
    </picture>
    <figcaption>{shot.caption}</figcaption>
  </figure>;
}

export function DoxleProductPage({ p }: { p: ProductPageData }) {
  const url = `${doxleSiteOrigin}/${p.id}`;
  const jsonLd = [
    { "@context": "https://schema.org", "@type": "SoftwareApplication", name: p.name, applicationCategory: "BusinessApplication", operatingSystem: "Web",
      description: p.metaDescription, url, publisher: { "@type": "Organization", name: "Doxle", url: `${doxleSiteOrigin}/` } },
    { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: p.faq.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
    { "@context": "https://schema.org", "@type": "BreadcrumbList", itemListElement: [
      { "@type": "ListItem", position: 1, name: "Doxle", item: `${doxleSiteOrigin}/` }, { "@type": "ListItem", position: 2, name: p.name, item: url }] }
  ];
  return <div className={home.page}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    <a className={home.skip} href="#main">Skip to content</a>
    <header className={home.header}>
      <a className={home.brand} href="/" aria-label="Doxle home"><img src={doxleD.src} alt="" width={36} height={36} /><span>Doxle</span></a>
      <div className={home.headerRight}>
        <nav aria-label="Square extensions" className={home.links}>
          {siblings.map(x => <a key={x.id} href={`/${x.id}`} aria-current={x.id === p.id ? "page" : undefined}>{x.name}</a>)}
        </nav>
        <a className={home.outlineBtn} href={doxleAppSignIn}>Sign in</a>
      </div>
    </header>
    <main id="main">
      <section className={`${home.wrap} ${s.hero} ${p.hero.kind === "phone" ? s.heroPhone : ""}`} aria-labelledby="title">
        <div className={s.heroText}>
          <p className={s.crumb}><a href="/#extensions">Square extensions</a></p>
          <div className={s.name}><img src={p.icon.src} alt="" width={72} height={72} /><h1 id="title">{p.name}</h1></div>
          <p className={s.tagline}>{p.tagline}</p>
          <p className={home.lead}>{p.lead}</p>
          <div className={home.actions}>
            <a className={home.btn} href={p.primary.href}>{p.primary.label}</a>
            <a className={`${home.outlineBtn} ${s.tall}`} href="#how">See how it works</a>
          </div>
          <p className={s.meta}><span className={home.status}>{p.status}</span> Requires a Square account</p>
        </div>
        <Screen shot={p.hero} eager />
      </section>

      <section id="how" className={`${home.wrap} ${home.section}`} aria-labelledby="how-title">
        <h2 id="how-title">How {p.name} works</h2>
        <ol className={s.steps}>
          {p.steps.map((step, i) => <li key={step.title} className={step.shot ? `${s.step} ${step.shot.kind === "phone" ? s.stepPhone : ""}` : s.stepPlain}>
            <div className={s.stepText}><span className={s.num} aria-hidden="true">{i + 1}</span><h3>{step.title}</h3><p>{step.text}</p></div>
            {step.shot ? <Screen shot={step.shot} /> : null}
          </li>)}
        </ol>
      </section>

      <section className={`${home.wrap} ${home.section}`} aria-labelledby="features-title">
        <h2 id="features-title">What you get</h2>
        <dl className={s.features}>{p.features.map(f => <div key={f.title}><dt>{f.title}</dt><dd>{f.text}</dd></div>)}</dl>
        {p.building ? <div className={s.building}><h3>{p.building.title}</h3><ul>{p.building.items.map(x => <li key={x}>{x}</li>)}</ul></div> : null}
      </section>

      <section className={`${home.wrap} ${home.section} ${s.two}`} aria-label="Requirements and data">
        <div><h2>What you need</h2><ul>{p.needs.map(x => <li key={x}>{x}</li>)}</ul></div>
        <div><h2>Your data</h2><ul>{p.data.map(x => <li key={x}>{x}</li>)}</ul><p><a href="/privacy">Read the Privacy Policy</a></p></div>
      </section>

      <section className={`${home.wrap} ${home.section}`} aria-labelledby="faq-title">
        <h2 id="faq-title">Questions</h2>
        <div className={`${home.faq} ${s.faq}`}>{p.faq.map(({ q, a }) => <div key={q}><h3>{q}</h3><p>{a}</p></div>)}</div>
      </section>

      <section className={home.wrap} aria-labelledby="closing-title">
        <div className={s.closing}>
          <div><h2 id="closing-title">{p.closing.title}</h2><p>{p.closing.text}</p></div>
          <div className={s.closingActions}><a className={home.btn} href={p.primary.href}>{p.primary.label}</a>{p.showSignIn ? <a className={home.cardLink} href={doxleAppSignIn}>Sign in</a> : null}</div>
        </div>
        <nav className={s.others} aria-label="Other Square extensions">
          {siblings.filter(x => x.id !== p.id).map(x => <a key={x.id} href={`/${x.id}`}><strong>{x.name}</strong><span>{x.line}</span></a>)}
        </nav>
        <p className={s.trademark}>Screens show sample data. Square, Apple Calendar and Google Calendar are trademarks of their owners. Doxle is a separate company and isn’t affiliated with them.</p>
      </section>
    </main>
    <footer className={home.footer}>
      <span><img src={doxleD.src} alt="" width={20} height={20} />© 2026 Doxle</span>
      <nav aria-label="Footer"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href={doxleSupportHref}>Support</a><a href={doxleAppSignIn}>Customer sign-in</a></nav>
    </footer>
  </div>;
}
