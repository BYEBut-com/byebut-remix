const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  page.on('pageerror', e => errs.push(e.message.slice(0,150)));
  await page.goto('http://127.0.0.1:3100/', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(3000);
  const ids = await page.evaluate(() => ['problema','beneficios-reales','comparativa','referidos','academia','partners','blog-preview','faq-home','empezar','pricing'].map(id => id + ':' + !!document.getElementById(id)).join(' '));
  console.log('SECTIONS:', ids);
  console.log('HEIGHT:', await page.evaluate(() => document.body.scrollHeight));
  console.log('ERRS:', errs.slice(0,5));
  // resources links audit
  await page.goto('http://127.0.0.1:3100/resources', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(2000);
  const links = await page.evaluate(() => [...document.querySelectorAll('a[href^="/"]')].map(a => a.getAttribute('href')));
  console.log('RESOURCE LINKS:', JSON.stringify([...new Set(links)]));
  await browser.close();
})();
