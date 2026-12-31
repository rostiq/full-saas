import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { test } from 'node:test';

const docs = new URL('../docs/', import.meta.url);
const canonical = 'https://full-saas.js.org/';
const read = (name) => readFileSync(new URL(name, docs));
const html = read('index.html').toString();

test('landing metadata, sitemap and robots agree on the public URL', () => {
  assert.ok(html.includes(`<link rel="canonical" href="${canonical}">`));
  assert.ok(html.includes(`<meta property="og:url" content="${canonical}">`));
  const json = html.match(/<script type="application\/ld\+json">([^<]+)<\/script>/);
  assert.equal(JSON.parse(json[1]).url, canonical);
  assert.ok(read('sitemap.xml').toString().includes(`<loc>${canonical}</loc>`));
  assert.ok(read('robots.txt').toString().includes(`Sitemap: ${canonical}sitemap.xml`));
});

test('landing assets are local, small and non-blocking', () => {
  const page = ['index.html', 'landing.css', 'landing.js'];
  const gzipSize = page.reduce((size, file) => size + gzipSync(read(file)).length, 0);
  assert.ok(gzipSize < 15 * 1024, `initial gzip budget: ${gzipSize}`);
  assert.ok(html.includes('<script src="landing.js" defer></script>'));
  assert.doesNotMatch(html, /<(?:script|link|img)\b[^>]*(?:src|href)="https?:\/\/(?!full-saas\.js\.org\/)/);
  assert.equal((html.match(/<h1\b/g) ?? []).length, 1);
  for (const [file, width, height, max] of [
    ['social.png', 1200, 630, 100 * 1024],
    ['favicon.png', 64, 64, 5 * 1024],
  ]) {
    const png = read(file);
    assert.equal(png.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
    assert.equal(png.readUInt32BE(16), width);
    assert.equal(png.readUInt32BE(20), height);
    assert.ok(png.length < max, `${file}: ${png.length}`);
  }
});

test('project landing explicitly distinguishes published CLI and verified source demo',()=>{
  assert.match(html,/v0\.1\.0 is live on npm/u);
  assert.match(html,/Verified source · not yet on npm/u);
  assert.match(html,/data-copy="npx full-saas@0\.1\.0 my-project/u);
  assert.match(html,/node dist\/cli\.js create demo-app --modules storybook --yes/u);
  assert.match(html,/test-mode Stripe only/u);
  assert.match(html,/not a hosted account or production deployment/u);
  assert.ok(html.includes('docs/INTEGRATIONS.md'));
  assert.ok(html.includes('templates/starter/docs/release.md'));
});
