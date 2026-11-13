const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on('pageerror', e => errors.push('PAGEERROR: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('CONSOLE: ' + m.text().slice(0,150)); });

  for (const [name, path] of [['home','/'],['blog','/blog'],['resources','/resources'],['families','/families'],['faq','/faq'],['partners','/partners'],['community','/community']]) {
    try {
      await page.goto('http://127.0.0.1:3000' + path, { waitUntil: 'networkidle', timeout: 45000 });
      await page.waitForTimeout(2500);
      const bg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
      const mainBg = await page.evaluate(() => {
        const el = document.querySelector('main') || document.body;
        return getComputedStyle(el).backgroundColor;
      });
      await page.screenshot({ path: `shot-${name}.png`, fullPage: false });
      console.log(`${name}: body=${bg} main=${mainBg}`);
    } catch (e) { console.log(`${name}: FAIL ${e.message.slice(0,120)}`); }
  }
  console.log('ERRORS:', errors.length);
  errors.slice(0,8).forEach(e => console.log(' ', e));
  await browser.close();
})();
