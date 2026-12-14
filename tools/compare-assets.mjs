// Compare actual model renders, without retouching or synthetic concept art.
// node tools/compare-assets.mjs <before-directory> <after-directory> <output-directory>
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
const [before, after, destination] = process.argv.slice(2);
if (!before || !after || !destination) throw new Error('Expected before, after and output directories');
const out = resolve(destination);
mkdirSync(out, { recursive: true });
const cases = [[0, 'Sepp'], [4, 'Cattle'], [6, 'Sheep'], [8, 'Pig'], [10, 'Wolf'], [11, 'Deer'], [5, 'Pack donkey'], [13, 'Hen']];
const png = (dir, i) => 'data:image/png;base64,' + readFileSync(join(dir, `actor-${String(i).padStart(2, '0')}.png`)).toString('base64');
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Almsimulator · Original asset revision</title>
<style>*{box-sizing:border-box}body{margin:0;padding:28px;background:#111b17;color:#dec99c;font:14px system-ui}h1{font:32px Georgia;margin:0 0 8px}header p{color:#a7b2a5;margin:0 0 24px}main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}article{border:1px solid #625c42;background:#1c2623}h2{font:18px Georgia;margin:12px 16px}.pair{display:grid;grid-template-columns:1fr 1fr}.pair>div+div{border-left:1px solid #625c42}img{display:block;width:100%}.label{margin:8px 16px 14px;color:#b9c3b4}footer{margin-top:24px;color:#a7b2a5}@media(max-width:700px){main{grid-template-columns:1fr}body{padding:16px}}</style>
<header><h1>Almsimulator · Original asset revision</h1><p>Actual game models · Same studio lighting · Framing fitted to each model · No imported models</p></header>
<main>${cases.map(([i, name]) => `<article><h2>${name}</h2><div class="pair"><div><img alt="${name}: previous version" src="${png(before, i)}"><p class="label">Previous procedural model</p></div><div><img alt="${name}: revised version" src="${png(after, i)}"><p class="label">Original continuous mesh</p></div></div></article>`).join('')}</main>
<footer>14 December 2026 · Comparison generated from browser renders; images have not been retouched.</footer></html>`;
writeFileSync(join(out, 'comparison.html'), html);
for (const name of ['reference-sheet.png', 'poses-sheet.png', 'geometry.json']) copyFileSync(join(after, name), join(out, name));
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(pathToFileURL(join(out, 'comparison.html')).href);
  await page.evaluate(() => Promise.all(Array.from(document.images, i => i.decode())));
  await page.screenshot({ path: join(out, 'comparison.png'), fullPage: true });
} finally { await browser.close(); }
console.log(join(out, 'comparison.png'));
