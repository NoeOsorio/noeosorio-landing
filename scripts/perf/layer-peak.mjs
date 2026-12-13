// Peak compositor layer memory while scrolling a page at iPhone size, with the elements that hold it.
// This is how the phone passport (PR 14, NOE-558) was measured: 293 MB new vs 279 MB live, limit 297.
//
// Method
// - Chromium (Playwright's headless shell) through the DevTools LayerTree domain. WebKit has no equivalent API, so it is used
//   for layout checks only, not for memory.
// - Viewport 390 x 844, deviceScaleFactor 3, isMobile, hasTouch (an iPhone 13/14/15 class screen).
// - Scroll the whole page in 250 px steps, waiting 260 ms at each step, so transient layers (animations in flight) are caught.
// - Memory of a layer = width x height x 4 bytes x DPR² (width and height come back in CSS px). Only layers that draw content.
// - Layers taller than 2000 px are left out: those are the page-tall scrolling layers, which are tiled, so their full size
//   is not resident. Without that filter every page reads several hundred MB too high.
// - The result is the peak over the whole scroll, with a breakdown by element at that moment.
// Numbers are comparable only with this same script (an older script, homemem2.mjs, gave 297 MB for the live home).
//
// Usage: node scripts/perf/layer-peak.mjs <url>        e.g. node scripts/perf/layer-peak.mjs https://noeosorio.com/
// Needs Playwright with its Chromium; set PW to a playwright index.mjs if it is not resolvable from here.
import { execSync } from 'node:child_process';
const { chromium } = await import(process.env.PW || 'playwright');
const url = process.argv[2];
if (!url) { console.error('usage: node scripts/perf/layer-peak.mjs <url>'); process.exit(1); }
let executablePath;
try { executablePath = execSync('ls -d ~/Library/Caches/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-mac-arm64/chrome-headless-shell | tail -1').toString().trim() || undefined; } catch { /* use Playwright's default */ }
const b = await chromium.launch({ executablePath });
const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true });
await ctx.addInitScript(() => { try { localStorage.setItem('cookieConsent', 'false'); } catch { /* blocked storage */ } });
const p = await ctx.newPage();
const cdp = await ctx.newCDPSession(p);
let layers = [];
cdp.on('LayerTree.layerTreeDidChange', (e) => { if (e.layers) layers = e.layers; });
await cdp.send('LayerTree.enable'); await cdp.send('DOM.enable');
await p.goto(url, { waitUntil: 'networkidle' }); await p.waitForTimeout(1500);
const H = await p.evaluate(() => document.documentElement.scrollHeight);
const DPR2 = 9, MB = 1048576;
let best = { mb: 0, y: 0, snap: [] };
for (let y = 0; y < H; y += 250) {
  await p.evaluate((y) => scrollTo(0, y), y); await p.waitForTimeout(260);
  const L = layers.filter((l) => l.drawsContent && l.height < 2000);
  const mb = L.reduce((t, l) => t + l.width * l.height * 4 * DPR2, 0) / MB;
  if (mb > best.mb) best = { mb, y, snap: L.map((l) => ({ node: l.backendNodeId, w: Math.round(l.width), h: Math.round(l.height), mb: l.width * l.height * 4 * DPR2 / MB })) };
}
const agg = {};
for (const l of best.snap) {
  let d = '(no element: a blend or filter surface)';
  if (l.node) { try { const r = await cdp.send('DOM.describeNode', { backendNodeId: l.node }); d = (r.node.localName || '') + '.' + (((r.node.attributes || []).join(' ').match(/class (\S+)/) || [])[1] || ''); } catch { /* node gone */ } }
  agg[d] = agg[d] || { mb: 0, n: 0, size: '' }; agg[d].mb += l.mb; agg[d].n++; agg[d].size = l.w + 'x' + l.h;
}
console.log(`${url} peak ${Math.round(best.mb)} MB at scrollY ${best.y}`);
Object.entries(agg).sort((a, b) => b[1].mb - a[1].mb).slice(0, 12).forEach(([k, v]) => console.log(`  ${v.mb.toFixed(1)} MB  ${v.n} layer(s)  ${v.size}  ${k}`));
await b.close();
