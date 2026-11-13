const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage();
  await page.goto('http://127.0.0.1:3000/community', { waitUntil: 'domcontentloaded', timeout: 40000 });
  await page.waitForTimeout(2000);
  const els = await page.evaluate(() => {
    const out = [];
    document.querySelectorAll('div,section,article').forEach(el => {
      const b = getComputedStyle(el).backgroundColor;
      const m = b.match(/\d+/g);
      if (m && (+m[0] > 200 && +m[1] > 200 && +m[2] > 200)) {
        const r = el.getBoundingClientRect();
        out.push({ cls: (el.className||'').toString().slice(0,120), tag: el.tagName, w: Math.round(r.width), h: Math.round(r.height) });
      }
    });
    return out.slice(0,10);
  });
  console.log(JSON.stringify(els, null, 1));
  await browser.close();
})();
