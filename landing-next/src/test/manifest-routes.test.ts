import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import manifest from '../app/manifest';
import sitemap from '../app/sitemap';
import { NAV_ITEMS } from '../lib/navigation-config';

const landingNextRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const appManifest = manifest();

describe('active PWA manifest', () => {
  it.each(appManifest.shortcuts ?? [])('uses a mounted route for shortcut $name', (shortcut) => {
    const pathname = new URL(shortcut.url, 'https://byebut.test').pathname;
    const routePath = resolve(landingNextRoot, 'src/app', pathname.slice(1), 'page.tsx');

    expect(existsSync(routePath)).toBe(true);
  });

  it.each(appManifest.icons ?? [])('publishes the declared icon $src', (icon) => {
    expect(existsSync(resolve(landingNextRoot, 'public', icon.src.slice(1)))).toBe(true);
  });

  it('keeps dashboard eco-timing internal while /eco-timing is public', () => {
    const sitemapPaths = sitemap().map(({ url }) => new URL(url).pathname);

    expect(NAV_ITEMS.map(({ href }) => href)).not.toContain('/dashboard/eco-timing');
    expect(sitemapPaths).not.toContain('/dashboard/eco-timing');
    expect(sitemapPaths).toContain('/eco-timing');
  });
});
