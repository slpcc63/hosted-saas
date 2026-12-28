import { spawnSync } from 'node:child_process';
import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// An allowlisted public artifact: no functions, middleware, app routes, env files,
// customer data, or server code can be copied to the deployment.
const doxleOrigin = 'https://www.doxleapps.com';
// Switch to https://app.doxleapps.com/sign-in after Platform's production move (keep in step with lib/doxle-contact.ts).
const doxleSignIn = 'https://app.slpcc63.com/sign-in';
// Product pages at www.doxleapps.com/<name>.
const productPages = ['cadence', 'sentinel', 'handoff'];
// Everything on the old SLPCC63 hosts except the frozen legal pages and their assets.
const slpccRedirectSrc = '^/(?!(?:privacy|terms)(?:/|\\.html)?$|_next/)(.*)';

export async function packagePublicSite(root) {
  const output = resolve(root, '.vercel/output');
  const pages = [
    ['index.html', 'index.html'], ['privacy.html', 'privacy.html'], ['terms.html', 'terms.html'],
    // Doxle legal pages: served only on www.doxleapps.com (routes below). The SLPCC63 pages above stay
    // unchanged on www.slpcc63.com until the new Twilio campaign is approved.
    ['doxle/privacy.html', 'doxle-privacy.html'], ['doxle/terms.html', 'doxle-terms.html'],
    ['doxle/sentinel-sms-consent.html', 'doxle-sentinel-sms-consent.html'], ['doxle/gloam-privacy.html', 'doxle-gloam-privacy.html'],
    ...productPages.map(name => [`doxle/${name}.html`, `doxle-${name}.html`]),
    ['doxle/home.html', 'doxle-index.html']
  ];
  const contents = await Promise.all(pages.map(async ([source, target]) => {
    const html = await readFile(resolve(root, '.next/server/app', source), 'utf8');
    if (!html.includes('<html') || !html.includes('</html>')) throw new Error(`Public page is not prerendered HTML: ${source}`);
    return [target, html];
  }));
  // Remove only this generated output, after all required source pages validate.
  await rm(output, { recursive: true, force: true });
  await mkdir(resolve(output, 'static/_next'), { recursive: true });
  for (const [target, html] of contents) await writeFile(resolve(output, 'static', target), html);
  await cp(resolve(root, '.next/static'), resolve(output, 'static/_next/static'), { recursive: true });
  await writeFile(resolve(output, 'static/doxle-robots.txt'), `User-agent: *\nAllow: /\n\nSitemap: ${doxleOrigin}/sitemap.xml\n`);
  await writeFile(resolve(output, 'static/doxle-sitemap.xml'), '<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
    + ['/', ...productPages.map(name => `/${name}`), '/privacy', '/terms', '/sentinel/sms-consent'].map(path => `  <url><loc>${doxleOrigin}${path}</loc></url>\n`).join('') + '</urlset>\n');
  await writeFile(resolve(output, 'static/doxle-404.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>Page not found | Doxle</title><style>body{margin:0;font:16px/1.5 system-ui,sans-serif;background:#0B1023;color:#F7F8FC;padding:48px 24px}a{color:#B7C6FF}@media (prefers-color-scheme:light){body{background:#F7F8FC;color:#18213A}a{color:#354AC8}}</style><h1>Page not found</h1><p><a href="/">Go to the Doxle homepage</a> or <a href="' + doxleSignIn + '">sign in</a>.</p></html>');
  await writeFile(resolve(output, 'static/404.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Page not found | SLPCC63</title><h1>Page not found</h1><p><a href="/">Return to SLPCC63</a> or <a href="https://app.slpcc63.com/sign-in">sign in to your customer account</a>.</p></html>');
  const config = {
    version: 3,
    routes: [
      { src: '/.*', headers: { 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'strict-origin-when-cross-origin' }, continue: true },
      { src: '/(.*)', has: [{ type: 'host', value: 'doxleapps.com' }], status: 308, headers: { Location: 'https://www.doxleapps.com/$1' } },
      { src: '/privacy/?$', has: [{ type: 'host', value: 'www.doxleapps.com' }], dest: '/doxle-privacy.html' },
      { src: '/terms/?$', has: [{ type: 'host', value: 'www.doxleapps.com' }], dest: '/doxle-terms.html' },
      { src: '/sentinel/sms-consent/?$', has: [{ type: 'host', value: 'www.doxleapps.com' }], dest: '/doxle-sentinel-sms-consent.html' },
      { src: '/gloam/privacy/?$', has: [{ type: 'host', value: 'www.doxleapps.com' }], dest: '/doxle-gloam-privacy.html' },
      ...productPages.map(name => ({ src: `/${name}/?$`, has: [{ type: 'host', value: 'www.doxleapps.com' }], dest: `/doxle-${name}.html` })),
      { src: '/(?:index\\.html)?$', has: [{ type: 'host', value: 'www.doxleapps.com' }], dest: '/doxle-index.html' },
      { src: '/robots\\.txt$', has: [{ type: 'host', value: 'www.doxleapps.com' }], dest: '/doxle-robots.txt' },
      { src: '/sitemap\\.xml$', has: [{ type: 'host', value: 'www.doxleapps.com' }], dest: '/doxle-sitemap.xml' },
      { src: '/(?:sign-in|app|dashboard)/?$', has: [{ type: 'host', value: 'www.doxleapps.com' }], status: 307, headers: { Location: doxleSignIn } },
      { src: '/doxle-[^/]*$', missing: [{ type: 'host', value: 'www.doxleapps.com' }], status: 404, dest: '/404.html' },
      { src: '/privacy/?$', dest: '/privacy.html' },
      { src: '/terms/?$', dest: '/terms.html' },
      { src: '/sign-in/?$', status: 307, headers: { Location: 'https://app.slpcc63.com/sign-in' } },
      { src: '/app/?$', status: 307, headers: { Location: 'https://app.slpcc63.com/dashboard' } },
      { src: '/(?:app/)?(dashboard|calendar-sink|time-card-manager|subscriptions|account)/?$', status: 307, headers: { Location: 'https://app.slpcc63.com/$1' } },
      // Old SLPCC63 marketing names go to Doxle, path kept. Excluded until the new Twilio campaign is approved:
      // /privacy and /terms (frozen campaign URLs), their .html files and the /_next assets they load.
      ...['slpcc63.com', 'www.slpcc63.com'].map(host => ({ src: slpccRedirectSrc, has: [{ type: 'host', value: host }], status: 308, headers: { Location: `${doxleOrigin}/$1` } })),
      { handle: 'filesystem' },
      { src: '/.*', has: [{ type: 'host', value: 'www.doxleapps.com' }], status: 404, dest: '/doxle-404.html' },
      { src: '/.*', status: 404, dest: '/404.html' }
    ]
  };
  await writeFile(resolve(output, 'config.json'), JSON.stringify(config, null, 2) + '\n');
  return output;
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const root = process.cwd();
  const db = 'postgresql://preview_disabled:preview_disabled@127.0.0.1:1/no_database?connect_timeout=2';
  const result = spawnSync(process.execPath, [resolve(root, 'node_modules/next/dist/bin/next'), 'build'], {
    cwd: root, stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: db, DATABASE_URL_UNPOOLED: db,
      BILLING_CHECKOUT_ENABLED: 'false', TIME_CARD_MISSING_PUNCH_LIVE: 'false', TIME_CARD_TEXTING_LIVE: 'false',
      SQUARE_APPLICATION_SECRET: 'preview-disabled', RESEND_API_KEY: 'preview-disabled', TWILIO_AUTH_TOKEN: 'preview-disabled' }
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
  console.log(`Public-only artifact ready: ${await packagePublicSite(root)}`);
}
