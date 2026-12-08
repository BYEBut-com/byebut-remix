const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const APP = path.join(__dirname, 'src', 'app');
function routeExists(route) {
  const clean = route.split('?')[0].split('#')[0].replace(/^\//, '');
  if (!clean) return true;
  const candidates = [
    path.join(APP, clean, 'page.tsx'),
    path.join(APP, clean, 'page.ts'),
    path.join(APP, clean + '.tsx'),
    path.join(APP, '(marketing)', clean, 'page.tsx'),
  ];
  return candidates.some(c => fs.existsSync(c)) || fs.existsSync(path.join(APP, clean));
}
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const pages = ['/', '/blog', '/resources', '/community', '/faq', '/contact', '/about', '/partners', '/families', '/schools', '/enterprise', '/energy-discovery'];
  const all = new Set();
  for (const p of pages) {
    try {
      await page.goto('http://127.0.0.1:3100' + p, { waitUntil: 'domcontentloaded', timeout: 45000 });
      await page.waitForTimeout(1200);
      const hrefs = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map(a => a.getAttribute('href')));
      hrefs.filter(h => h && h.startsWith('/') && !h.startsWith('/api') && !h.startsWith('/dashboard') && !h.startsWith('/_next')).forEach(h => all.add(h.split('#')[0]));
    } catch(e) { console.log('NAV FAIL', p, e.message.slice(0,60)); }
  }
  const missing = [...all].filter(h => !routeExists(h));
  console.log('TOTAL UNIQUE:', all.size);
  console.log('MISSING:', JSON.stringify(missing, null, 1));
  await browser.close();
})();
