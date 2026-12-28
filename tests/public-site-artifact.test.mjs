import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { packagePublicSite } from '../scripts/build-public-site.mjs';

test('public release excludes server functions, customer routes, public files and env secrets', async () => {
  const root = await mkdtemp(join(tmpdir(), 'public-artifact-'));
  try {
    await mkdir(join(root, '.next/server/app'), { recursive: true });
    await mkdir(join(root, '.next/static/chunks'), { recursive: true });
    await mkdir(join(root, '.vercel/output/functions/private.func'), { recursive: true });
    await mkdir(join(root, 'public'), { recursive: true });
    await writeFile(join(root, '.env.local'), 'DO_NOT_SHIP=secret');
    await writeFile(join(root, 'public/private.csv'), 'DO_NOT_SHIP');
    await writeFile(join(root, '.next/server/app/customer.html'), 'DO_NOT_SHIP');
    await writeFile(join(root, '.next/server/app/route.js'), 'DO_NOT_SHIP');
    await mkdir(join(root, '.next/server/app/doxle'), { recursive: true });
    for (const name of ['index', 'privacy', 'terms', 'doxle/privacy', 'doxle/terms', 'doxle/sentinel-sms-consent', 'doxle/gloam-privacy', 'doxle/cadence', 'doxle/sentinel', 'doxle/handoff', 'doxle/home']) await writeFile(join(root, `.next/server/app/${name}.html`), `<html><body>${name}</body></html>`);
    await writeFile(join(root, '.next/static/chunks/menu.js'), 'public menu');
    const output = await packagePublicSite(root);
    assert.deepEqual((await readdir(output)).sort(), ['config.json', 'static']);
    assert.deepEqual((await readdir(join(output, 'static'))).sort(), ['404.html', '_next', 'doxle-404.html', 'doxle-cadence.html', 'doxle-gloam-privacy.html', 'doxle-handoff.html', 'doxle-index.html', 'doxle-privacy.html', 'doxle-robots.txt', 'doxle-sentinel-sms-consent.html', 'doxle-sentinel.html', 'doxle-sitemap.xml', 'doxle-terms.html', 'index.html', 'privacy.html', 'terms.html']);
    assert.equal(await readFile(join(output, 'static/_next/static/chunks/menu.js'), 'utf8'), 'public menu');
    const config = JSON.parse(await readFile(join(output, 'config.json'), 'utf8'));
    assert.equal(config.version, 3);
    assert.equal(config.routes.at(-1).status, 404);
    assert.ok(config.routes.every(route => !route.middlewarePath));
    const slpccPrivacy = config.routes.find(route => route.src === '/privacy/?$' && !route.has);
    assert.equal(slpccPrivacy.dest, '/privacy.html');
    const doxlePrivacy = config.routes.find(route => route.src === '/privacy/?$' && route.has);
    assert.deepEqual(doxlePrivacy.has, [{ type: 'host', value: 'www.doxleapps.com' }]);
    assert.ok(config.routes.indexOf(doxlePrivacy) < config.routes.indexOf(slpccPrivacy));
    const gloamPrivacy = config.routes.find(route => route.dest === '/doxle-gloam-privacy.html');
    assert.equal(gloamPrivacy.src, '/gloam/privacy/?$');
    assert.deepEqual(gloamPrivacy.has, [{ type: 'host', value: 'www.doxleapps.com' }]);
    for (const name of ['cadence', 'sentinel', 'handoff']) {
      const product = config.routes.find(route => route.dest === `/doxle-${name}.html`);
      assert.equal(product.src, `/${name}/?$`);
      assert.deepEqual(product.has, [{ type: 'host', value: 'www.doxleapps.com' }]);
    }
    const doxleHome = config.routes.find(route => route.dest === '/doxle-index.html');
    assert.deepEqual(doxleHome.has, [{ type: 'host', value: 'www.doxleapps.com' }]);
    // Old SLPCC63 hosts redirect to Doxle, except the frozen campaign pages (/privacy, /terms) and their assets.
    const slpccRedirects = config.routes.filter(route => route.status === 308 && route.has?.[0].value.endsWith('slpcc63.com'));
    assert.deepEqual(slpccRedirects.map(route => route.has[0].value), ['slpcc63.com', 'www.slpcc63.com']);
    for (const route of slpccRedirects) {
      assert.equal(route.headers.Location, 'https://www.doxleapps.com/$1');
      assert.ok(config.routes.indexOf(route) < config.routes.findIndex(r => r.handle === 'filesystem'));
      const matches = path => new RegExp(route.src).test(path);
      for (const kept of ['/privacy', '/privacy/', '/privacy.html', '/terms', '/terms/', '/terms.html', '/_next/static/app.css']) assert.equal(matches(kept), false, kept);
      for (const moved of ['/', '/index.html', '/pricing', '/privacy-old', '/terms/extra']) assert.equal(matches(moved), true, moved);
      assert.equal('/pricing'.replace(new RegExp(route.src), '$1'), 'pricing');
    }
    const sitemap = await readFile(join(output, 'static/doxle-sitemap.xml'), 'utf8');
    assert.match(sitemap, /<loc>https:\/\/www\.doxleapps\.com\/privacy<\/loc>/);
    for (const name of ['cadence', 'sentinel', 'handoff']) assert.ok(sitemap.includes(`<loc>https://www.doxleapps.com/${name}</loc>`));
  } finally { await rm(root, { recursive: true, force: true }); }
});

test('packaging fails if a public page is missing, preserving the previous artifact', async () => {
  const root = await mkdtemp(join(tmpdir(), 'public-artifact-'));
  try {
    await mkdir(join(root, '.vercel/output'), { recursive: true });
    await writeFile(join(root, '.vercel/output/previous'), 'keep');
    await assert.rejects(packagePublicSite(root), /ENOENT/);
    assert.equal(await readFile(join(root, '.vercel/output/previous'), 'utf8'), 'keep');
  } finally { await rm(root, { recursive: true, force: true }); }
});
