// Renders the website's social preview image from the running dev site.
// Usage: npm --prefix web run dev, then node scripts/og.mjs [url]
import { writeFile } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';

const url = process.argv[2] ?? 'http://localhost:5180/';
const browser = await puppeteer.launch({
  ...(process.env.CLICKSAVER_CHROME ? { executablePath: process.env.CLICKSAVER_CHROME } : { channel: 'chrome' }),
  headless: true,
});
try {
  const page = await browser.newPage();
  await page.setViewport({ width: 1200, height: 630, deviceScaleFactor: 1 });
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await page.goto(url, { waitUntil: 'networkidle0' });
  await page.evaluate(async () => {
    await document.fonts.ready;
    document.querySelector('.nav').style.display = 'none';
    document.querySelector('.hero').style.paddingTop = '84px';
    for (const node of document.querySelectorAll('.pill-note, .cta-row, .fine, .demo-wrap')) node.style.display = 'none';
  });
  await writeFile(new URL('../web/public/og.png', import.meta.url), await page.screenshot({ type: 'png' }));
} finally {
  await browser.close();
}
process.stdout.write('Wrote web/public/og.png\n');
