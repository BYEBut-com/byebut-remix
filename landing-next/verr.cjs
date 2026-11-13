const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const errs = [];
  page.on('console', m => { if (m.type()==='error') errs.push(m.text().slice(0,300)); });
  page.on('pageerror', e => errs.push('PAGEERROR: '+e.message.slice(0,300)));
  await page.goto('http://127.0.0.1:3000/enterprise', { waitUntil: 'domcontentloaded', timeout: 60000 });
  await page.waitForTimeout(5000);
  console.log('TITLE:', await page.title());
  console.log('H1:', await page.evaluate(() => document.querySelector('h1')?.textContent || 'none'));
  console.log('ERRS:', JSON.stringify(errs.slice(0,10), null, 1));
  await browser.close();
})();
