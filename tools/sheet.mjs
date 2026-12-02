// Kontaktbogen: node tools/sheet.mjs <ordner> <regex> <ausgabe.png> [spalten] – legt die passenden Bilder (Mitte vergrößert) mit Namen in ein Raster
import { chromium } from 'playwright-core';
import { readdirSync, writeFileSync, unlinkSync } from 'node:fs';
const [dir, re = '.', out = 'sheet.png', cols = '4', zoom = '1.9'] = process.argv.slice(2);
const files = readdirSync(dir).filter(f => f.endsWith('.png') && new RegExp(re).test(f) && !f.startsWith('sheet')).sort();
const n = +cols, w = Math.floor(1920 / n), h = Math.round(w * 0.72);
const html = `<body style="margin:0;background:#111;display:grid;grid-template-columns:repeat(${n},${w}px);font:13px sans-serif;color:#fff">` + files.map(f =>
  `<div style="position:relative;width:${w}px;height:${h}px;overflow:hidden"><img src="${f}" style="position:absolute;left:50%;top:52%;width:${w * +zoom}px;transform:translate(-50%,-50%)"><span style="position:absolute;left:4px;top:2px;background:#000a;padding:1px 4px">${f.replace(/^hang-|\.png$/g, '')}</span></div>`).join('') + '</body>';
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage({ viewport: { width: 1920, height: Math.ceil(files.length / n) * h } });
writeFileSync(`${dir}/_sheet.html`, html); await page.goto(`file://${dir}/_sheet.html`); await page.waitForLoadState('load'); await page.waitForTimeout(300); unlinkSync(`${dir}/_sheet.html`);
await page.screenshot({ path: out }); await browser.close();
console.log(files.length, 'Bilder →', out);
