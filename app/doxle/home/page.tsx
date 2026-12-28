import type { Metadata } from "next";
import s from "@/components/doxle/doxle-home.module.css";
import { DoxleCatalog, DoxleNav } from "@/components/doxle/doxle-home-client";
import doxleD from "@/components/doxle/doxle-d-128.png";
import appleIcon from "@/components/doxle/apple-touch-icon.png";
import ogImage from "@/components/doxle/og-doxle.png";
import { doxleIcons } from "@/lib/doxle-meta";
import { apps, creationSuite, extensions, faq, heroIcons } from "@/lib/doxle-catalog";
import { doxleAppSignIn, doxlePilotHref, doxleSiteOrigin, doxleSupportEmail, doxleSupportHref } from "@/lib/doxle-contact";

// Served only on www.doxleapps.com/ (see scripts/build-public-site.mjs). Mockup: claude.ai artifact MbN6s9D9T5PFJnXE8LmWYA.
const title = "Doxle | Square scheduling, time card & closing tools";
const description = "Square extensions for shift-based teams: sync schedules to any calendar, confirm missed punches before review, and run closing checklists. Plus focused Mac and iPhone apps.";

export const metadata: Metadata = {
  metadataBase: new URL(doxleSiteOrigin),
  title, description,
  alternates: { canonical: `${doxleSiteOrigin}/` },
  icons: doxleIcons,
  openGraph: { type: "website", url: `${doxleSiteOrigin}/`, siteName: "Doxle", title, description,
    images: [{ url: ogImage.src, width: 1200, height: 630, alt: "Doxle: Square schedules, time cards and closing, made easier." }] },
  twitter: { card: "summary_large_image", title, description, images: [ogImage.src] },
  robots: { index: true, follow: true }
};

const jsonLd = [
  { "@context": "https://schema.org", "@type": "Organization", name: "Doxle", url: `${doxleSiteOrigin}/`,
    logo: `${doxleSiteOrigin}${appleIcon.src}`, email: doxleSupportEmail },
  { "@context": "https://schema.org", "@type": "WebSite", name: "Doxle", url: `${doxleSiteOrigin}/` },
  { "@context": "https://schema.org", "@type": "FAQPage",
    mainEntity: faq.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })) },
  ...extensions.map(p => ({ "@context": "https://schema.org", "@type": "SoftwareApplication", name: p.name,
    applicationCategory: "BusinessApplication", operatingSystem: "Web", description: p.desc,
    url: `${doxleSiteOrigin}/#${p.id}`, publisher: { "@type": "Organization", name: "Doxle" } }))
];

export default function DoxleHomePage() {
  return <div className={s.page}>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
    <a className={s.skip} href="#main">Skip to content</a>
    <header className={s.header}>
      <a className={s.brand} href="/" aria-label="Doxle home"><img src={doxleD.src} alt="" width={36} height={36} /><span>Doxle</span></a>
      <DoxleNav signInHref={doxleAppSignIn} />
    </header>
    <main id="main">
      <section className={`${s.wrap} ${s.hero}`} aria-labelledby="hero-title">
        <div className={s.heroText}>
          <p className={s.eyebrow}>Square extensions · Mac and iPhone apps</p>
          <h1 id="hero-title">Square schedules, time cards and closing, made easier.</h1>
          <p className={s.lead}>Doxle builds extensions for shift-based teams on Square: schedules in every calendar, missed punches confirmed before review, and a closing checklist your crew can follow. Plus focused apps for Mac and iPhone.</p>
          <div className={s.actions}>
            <a className={s.btn} href="#access">Join the pilot list</a>
            <a className={s.outlineBtn} style={{ minHeight: 48, padding: "0 20px" }} href="#extensions">See the Square extensions</a>
          </div>
          <p className={s.small}>Works alongside Square. Employees don’t need an account.</p>
        </div>
        <div className={s.heroArt} aria-hidden="true">{heroIcons.map((icon, i) => <img key={i} src={icon.src} alt="" width={120} height={120} />)}</div>
      </section>

      <DoxleCatalog extensions={extensions} apps={apps} creationSuite={creationSuite} />

      <section id="access" className={`${s.wrap} ${s.section}`} aria-labelledby="access-title">
        <h2 id="access-title">Get access</h2>
        <div className={s.accessGrid}>
          <div className={s.panel}><h3>Owners and managers</h3><p>Sign in to your Doxle account to use the extensions your business has access to. Pilots and demos are set up with us; signing in alone doesn’t grant access.</p></div>
          <div className={s.panel}><h3>Employees</h3><p>Use the private link your employer sent you. You don’t need an account. If your link is missing or expired, ask your manager for a new one, and keep it private.</p></div>
          <div className={s.panelAlt}><h3>New Square businesses</h3><p>We’re starting with a small first group of Square businesses and adding more as each extension proves itself. Tell us your business, team size and which extension you’re interested in. Custom work is available by quote.</p>
            <a className={s.cardBtn} href={doxlePilotHref}>Join the pilot list</a></div>
        </div>
      </section>

      <section id="faq" className={`${s.wrap} ${s.section}`} aria-labelledby="faq-title">
        <h2 id="faq-title">Questions</h2>
        <div className={s.faq}>{faq.map(({ q, a }) => <div key={q}><h3>{q}</h3><p>{a}</p></div>)}</div>
      </section>
    </main>
    <footer className={s.footer}>
      <span><img src={doxleD.src} alt="" width={20} height={20} />© 2026 Doxle</span>
      <nav aria-label="Footer"><a href="/privacy">Privacy</a><a href="/terms">Terms</a><a href={doxleSupportHref}>Support</a><a href={doxleAppSignIn}>Customer sign-in</a></nav>
    </footer>
  </div>;
}
