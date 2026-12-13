// Draws the two stills that stand in for the Porter Galaxy canvas when WebGL is missing, and the preview image, from the built page.
//
//   npm run build && npx vite preview --port 4175 &
//   PLAYWRIGHT_DIR=/path/to/node_modules node scripts/porter-still.mjs [http://localhost:4175]
//
// Each still is the hero as the page draws it (galaxy and its names, nothing else, transparent), saved as webp under
// public/projects/porter-galaxy/. The preview image is the desktop hero at 1200x630 with its words.
import { createRequire } from 'node:module'
import fs from 'node:fs'
import path from 'node:path'

const base = process.argv[2] || 'http://localhost:4175'
const req = createRequire((process.env.PLAYWRIGHT_DIR || process.cwd() + '/node_modules') + '/')
const { chromium } = req('playwright')
const root = path.resolve(import.meta.dirname, '..')
const outDir = path.join(root, 'public/projects/porter-galaxy')
fs.mkdirSync(outDir, { recursive: true })

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] })

async function open(w, h, dsf) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: dsf })
  const page = await ctx.newPage()
  await page.goto(base + '/porter-galaxy', { waitUntil: 'networkidle' })
  await page.waitForTimeout(3000)
  return { ctx, page }
}

// The galaxy and its names alone, on a transparent page.
for (const [name, w, h, dsf, q] of [['still-d', 1440, 900, 1, 0.32], ['still-m', 390, 844, 1.6, 0.44]]) {
  const { ctx, page } = await open(w, h, dsf)
  await page.addStyleTag({ content: 'html,body{background:transparent!important}body *{visibility:hidden!important}.gl,.names,.names *:not([style*="hidden"]){visibility:visible!important}' })
  const png = await page.screenshot({ omitBackground: true })
  const b64 = await page.evaluate(async ([data, q]) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + data; await img.decode()
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
    c.getContext('2d').drawImage(img, 0, 0)
    const blob = await new Promise((r) => c.toBlob(r, 'image/webp', q))
    const buf = new Uint8Array(await blob.arrayBuffer()); let s = ''
    for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000))
    return btoa(s)
  }, [png.toString('base64'), q])
  const file = path.join(outDir, name + '.webp')
  fs.writeFileSync(file, Buffer.from(b64, 'base64'))
  console.log(name, Math.round(fs.statSync(file).size / 1024) + ' KB')
  await ctx.close()
}

// The preview image: the desktop hero, without the site header.
{
  const { ctx, page } = await open(1200, 630, 1)
  await page.evaluate(() => {
    const stage = document.querySelector('.stage')
    document.querySelectorAll('body *').forEach((e) => {
      const p = getComputedStyle(e).position
      if ((p === 'fixed' || p === 'sticky') && e !== stage && !stage.contains(e) && !e.contains(stage)) e.style.visibility = 'hidden'
    })
  })
  await page.screenshot({ path: path.join(root, 'public/og/porter-galaxy.png') })
  console.log('og/porter-galaxy.png written')
  await ctx.close()
}
await browser.close()
