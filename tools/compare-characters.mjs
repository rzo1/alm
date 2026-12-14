// Compare the actual character models using unchanged studio lighting and cameras.
// node tools/compare-characters.mjs <before-directory> <after-directory> <output-directory>
import { readFileSync, writeFileSync, mkdirSync, copyFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright-core';
const [before, after, destination] = process.argv.slice(2);
if (!before || !after || !destination) throw new Error('Expected before, after and output directories');
const out = resolve(destination);
mkdirSync(out, { recursive: true });
const cases = [['sepp', 'Sepp · senior herdsman'], ['vroni', 'Vroni · dairy worker'], ['knecht', 'Farmhand'], ['soeldner', 'Guard']];
const png = (dir, look, kind) => 'data:image/png;base64,' + readFileSync(join(dir, `${look}-${kind}.png`)).toString('base64');
const section = (kind, title) => `<section><h2>${title}</h2><main>${cases.map(([look, name]) => `<article><h3>${name}</h3><div class="pair"><div><img alt="${name}: before" src="${png(before, look, kind)}"><p>Before</p></div><div><img alt="${name}: after" src="${png(after, look, kind)}"><p>Revised original model</p></div></div></article>`).join('')}</main></section>`;
const html = `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Almsimulator · Character comparison</title>
<style>*{box-sizing:border-box}body{margin:0;padding:28px;background:#111b17;color:#dec99c;font:14px system-ui}h1{font:32px Georgia;margin:0 0 8px}header p{color:#a7b2a5;margin:0 0 24px}h2{font:25px Georgia;margin:24px 0 14px}main{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}article{border:1px solid #625c42;background:#202827}h3{font:18px Georgia;margin:12px 16px}.pair{display:grid;grid-template-columns:1fr 1fr}.pair>div+div{border-left:1px solid #625c42}img{display:block;width:100%}.pair p{margin:8px 16px 14px;color:#b9c3b4}footer{margin-top:24px;color:#a7b2a5}@media(max-width:700px){main{grid-template-columns:1fr}body{padding:16px}}</style>
<header><h1>Almsimulator · Character comparison</h1><p>Actual game models · Identical lighting and cameras · Original procedural geometry and textures</p></header>
${section('portrait', 'Faces, hair and materials')}${section('full', 'Clothing, proportions and equipment')}
<footer>14 December 2026 · Before: asset revision e0aba52 · Browser renders without retouching.</footer></html>`;
writeFileSync(join(out, 'comparison.html'), html);
for (const name of ['full-sheet.png', 'portrait-sheet.png', 'poses-sheet.png', 'geometry.json']) copyFileSync(join(after, name), join(out, name));
const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto(pathToFileURL(join(out, 'comparison.html')).href);
  await page.evaluate(() => Promise.all(Array.from(document.images, i => i.decode())));
  await page.screenshot({ path: join(out, 'comparison.png'), fullPage: true });
} finally { await browser.close(); }
console.log(join(out, 'comparison.png'));
