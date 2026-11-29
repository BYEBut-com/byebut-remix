import { chromium } from 'playwright';

const browser = await chromium.launch();

for (const [name, viewport] of [
  ['desktop-pricing', { width: 1440, height: 900 }],
  ['mobile-home', { width: 390, height: 844 }],
]) {
  const page = await browser.newPage({ viewport });
  const url = name.includes('pricing') ? 'https://www.byebut.com/pricing' : 'https://www.byebut.com/';
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 300)));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForTimeout(4000);

  const probe = await page.evaluate(() => {
    const sol = [...document.querySelectorAll('button')].find((b) =>
      b.textContent?.includes('Soluciones')
    );
    const hydrated = sol ? Object.keys(sol).some((k) => k.startsWith('__react')) : false;
    // buscar texto byebut.com junto al logo
    const header = document.querySelector('header');
    const headerText = header?.textContent?.replace(/\s+/g, ' ').slice(0, 200) ?? '';
    return { hydrated, headerText, hasByebutCom: /byebut\.com/i.test(headerText) };
  });
  console.log(`\n=== ${name} ===`);
  console.log(JSON.stringify(probe, null, 1));
  console.log('pageerrors:', pageErrors.length ? pageErrors : 'none');

  if (name === 'mobile-home') {
    // probar hamburger
    const burger = page.locator('button[aria-label="Abrir menú"]');
    if (await burger.count()) {
      await burger.click();
      await page.waitForTimeout(600);
      const open = await page.evaluate(() =>
        [...document.querySelectorAll('a')].some(
          (a) => a.textContent?.trim() === 'Familias' && a.offsetParent !== null
        )
      );
      console.log('mobile menu open:', open);
    }
  }
  await page.close();
}
await browser.close();
