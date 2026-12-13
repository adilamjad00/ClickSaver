// Renders assets/icon.svg to the PNG sizes Chrome uses. Run after changing the icon.
// Usage: node scripts/icons.mjs
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import puppeteer from 'puppeteer-core';

const svg = await readFile(new URL('../assets/icon.svg', import.meta.url), 'utf8');
const browser = await puppeteer.launch({
  ...(process.env.CLICKSAVER_CHROME ? { executablePath: process.env.CLICKSAVER_CHROME } : { channel: 'chrome' }),
  headless: true,
});
try {
  const page = await browser.newPage();
  await mkdir(new URL('../public/icons/', import.meta.url), { recursive: true });
  for (const size of [16, 32, 48, 128]) {
    await page.setViewport({ width: size, height: size, deviceScaleFactor: 1 });
    await page.setContent(`<style>html,body{margin:0;background:transparent}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
    const png = await page.screenshot({ omitBackground: true, clip: { x: 0, y: 0, width: size, height: size } });
    await writeFile(new URL(`../public/icons/icon-${size}.png`, import.meta.url), png);
  }
} finally {
  await browser.close();
}
process.stdout.write('Wrote public/icons/icon-{16,32,48,128}.png\n');
