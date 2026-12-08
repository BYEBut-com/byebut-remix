const { chromium } = require('playwright');
(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errs = [];
  page.on('pageerror', e => errs.push(e.message.slice(0,150)));
  for (const [name, path] of [['enterprise','/enterprise'],['family','/family'],['school','/school'],['casino','/casino'],['government','/government'],['healthcare','/healthcare'],['retail','/retail'],['office','/office']]) {
    try {
      await page.goto('http://127.0.0.1:3100' + path, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForTimeout(2500);
      const info = await page.evaluate(() => {
        const main = document.querySelector('main');
        let light = 0;
        document.querySelectorAll('div,section').forEach(el => {
          const b = getComputedStyle(el).backgroundColor; const m = b.match(/\d+/g);
          if (m && (+m[0]>200 && +m[1]>200 && +m[2]>200)) light++;
        });
        return { h1: document.querySelector('h1')?.textContent?.slice(0,50) || 'NONE', bg: main ? getComputedStyle(main).backgroundColor : 'no-main', light };
      });
      console.log(`${name}: h1="${info.h1}" bg=${info.bg} light=${info.light}`);
    } catch (e) { console.log(`${name}: FAIL ${e.message.slice(0,80)}`); }
  }
  console.log('PAGEERRORS:', errs.slice(0,5));
  await browser.close();
})();
