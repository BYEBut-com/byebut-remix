const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  const logs = [];
  page.on('console', m => { if (['error','warning'].includes(m.type())) logs.push(m.type()+': '+m.text().slice(0,160)); });
  page.on('pageerror', e => logs.push('PAGEERROR: '+e.message.slice(0,160)));
  page.on('requestfailed', r => logs.push('REQFAIL: '+r.url().slice(0,120)));
  page.on('response', r => { if (r.status() >= 400) logs.push('HTTP'+r.status()+': '+r.url().slice(0,120)); });
  await page.goto('http://127.0.0.1:3100/', { waitUntil: 'networkidle', timeout: 60000 }).catch(()=>{});
  await page.waitForTimeout(8000);
  // scroll to trigger lazy stuff
  await page.mouse.wheel(0, 3000); await page.waitForTimeout(3000);
  await page.mouse.wheel(0, 3000); await page.waitForTimeout(3000);
  const counts = {};
  logs.forEach(l => { const k = l.slice(0,60); counts[k]=(counts[k]||0)+1; });
  console.log(JSON.stringify(counts, null, 1));
  await browser.close();
})();
