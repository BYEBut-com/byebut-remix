const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  for (const [name, path] of [['community','/community'],['resources','/resources'],['schools','/schools'],['enterprise','/enterprise'],['home','/']]) {
    try {
      await page.goto('http://127.0.0.1:3000' + path, { waitUntil: 'domcontentloaded', timeout: 40000 });
      await page.waitForTimeout(2500);
      const info = await page.evaluate(() => {
        const main = document.querySelector('main') || document.body;
        let lightEls = 0;
        document.querySelectorAll('div,section,article').forEach(el => {
          const b = getComputedStyle(el).backgroundColor;
          const m = b.match(/\d+/g);
          if (m && (+m[0] > 200 && +m[1] > 200 && +m[2] > 200)) lightEls++;
        });
        return { bg: getComputedStyle(main).backgroundColor, lightEls };
      });
      console.log(`${name}: mainBg=${info.bg} lightBlocks=${info.lightEls}`);
    } catch (e) { console.log(`${name}: FAIL ${e.message.slice(0,100)}`); }
  }
  await browser.close();
})();
