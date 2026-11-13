const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.goto('http://127.0.0.1:3000/enterprise', { waitUntil: 'networkidle', timeout: 60000 }).catch(()=>{});
  await page.waitForTimeout(3000);
  const info = await page.evaluate(() => {
    const mains = [...document.querySelectorAll('main')].map(m => ({cls: m.className.slice(0,80), bg: getComputedStyle(m).backgroundColor}));
    const body = getComputedStyle(document.body).backgroundColor;
    let light = [];
    document.querySelectorAll('div,section').forEach(el => {
      const b = getComputedStyle(el).backgroundColor; const m = b.match(/\d+/g);
      if (m && (+m[0]>200 && +m[1]>200 && +m[2]>200)) light.push((el.className||'').toString().slice(0,100));
    });
    return { body, mains, light: light.slice(0,8) };
  });
  console.log(JSON.stringify(info, null, 1));
  await browser.close();
})();
