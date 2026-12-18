import { readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import { PUBLIC_CHROME_STORE_URL } from '$app/env/public';
import { EXTENSION_SURFACE_FLAGS } from '@pulse/domain';
import Home from '../src/routes/+page.svelte';

const homeUrl = 'https://www.missionpulse.app/';
const imageUrl = `${homeUrl}og-image.png`;
const trackingLive = EXTENSION_SURFACE_FLAGS.applications;

function expectPng(path: string, width: number, height: number) {
  const png = readFileSync(new URL(`../static${path}`, import.meta.url));
  expect(png.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a');
  expect(png.readUInt32BE(16)).toBe(width);
  expect(png.readUInt32BE(20)).toBe(height);
}

describe('landing page SSR', () => {
  const { body, head } = render(Home);

  it('ships the brand logo and the icons linked from the document shell', () => {
    const shell = readFileSync(new URL('../src/app.html', import.meta.url), 'utf8');
    expect(shell).toContain('rel="icon" href="/favicon.ico"');
    expect(shell).toContain('rel="icon" type="image/png" sizes="32x32" href="/favicon-32.png"');
    expect(shell).toContain('rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png"');
    const ico = readFileSync(new URL('../static/favicon.ico', import.meta.url));
    expect(ico.subarray(0, 4).toString('hex')).toBe('00000100');
    expectPng('/favicon-32.png', 32, 32);
    expectPng('/apple-touch-icon.png', 180, 180);
    expectPng('/logos/missionpulse.png', 512, 512);
    expect(body.match(/src="\/logos\/missionpulse\.png"/g)).toHaveLength(2);
  });

  it('renders the ten sections in order, with all answers and the footer in the initial HTML', () => {
    const sections = Array.from(body.matchAll(/<section\b[^>]* id="([^"]+)"/g), ([, id]) => id);
    expect(sections).toEqual([
      'hero',
      'platforms',
      'score',
      'profil',
      'alertes',
      ...(trackingLive ? ['suivi'] : []),
      'fonctionnement',
      'confidentialite',
      'questions',
      'install',
    ]);
    expect(body.match(/<h1\b/g)).toHaveLength(1);
    expect(body).toMatch(/<h1\b[^>]*>4 plateformes\.\s*<br\s*\/?>\s*1 seul feed\.<\/h1>/);
    expect(body).toMatch(/<section[^>]* id="install"[^>]*>.*?<a [^>]*data-primary-cta/s);
    const faq = body.match(/<section[^>]* id="questions"[^>]*>(.*?)<\/section>/s)?.[1] ?? '';
    expect(faq.match(/<dt\b/g)).toHaveLength(4);
    expect(faq.match(/<dd\b/g)).toHaveLength(4);
    expect(faq).toContain('Google Chrome (version 114 ou ultérieure).');
    expect(body).toContain('© 2026 Lukaya');
  });

  it('links to the on-page sections, the privacy policy and the existing project contacts', () => {
    const nav = body.match(/<nav\b.*?<\/nav>/s)?.[0] ?? '';
    for (const id of ['fonctionnement', 'confidentialite', 'questions']) {
      expect(nav).toContain(`href="#${id}"`);
    }
    expect(body).toMatch(/href="#fonctionnement"[^>]*>Voir comment ça marche/);
    const footer = body.match(/<footer\b.*?<\/footer>/s)?.[0] ?? '';
    expect(footer).toContain('href="/privacy"');
    expect(footer).toContain('href="https://github.com/guyghost/pulse"');
    expect(footer).toContain('href="mailto:contact@missionpulse.app"');
  });

  it('sends all three install links to the configured listing or the official fallback', () => {
    const listing =
      PUBLIC_CHROME_STORE_URL?.trim() ||
      'https://chromewebstore.google.com/detail/missionpulse/pagnhbllblepkbbcimbbmppdfkilnmma';
    const links = Array.from(
      body.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>Ajouter à Chrome( — gratuit)?<\/a>/g),
      ([, href]) => href
    );
    expect(links).toEqual([listing, listing, listing]);
  });

  it.each([
    ['hero', '01b-feed-scrolled', 1322],
    ['score', '02-mission-detail', 1322],
    ['profil', '03-filters-settings', 1322],
    ['alertes', '04-alerts', 1322],
    ['suivi', 'suivi-candidatures-dossier', 1800],
    ['suivi', 'suivi-candidatures-avancement', 1806],
  ] as const)(
    'ships the %s capture at its declared size with an accessible description',
    (id, file, height) => {
      if (id === 'suivi' && !trackingLive) {
        expect(body).not.toContain('id="suivi"');
        expect(body).not.toContain(`/captures/${file}.png`);
        return;
      }
      const section = body.split(`id="${id}"`)[1].split('</section>')[0];
      const path = `/captures/${file}.png`;
      const img =
        Array.from(section.matchAll(/<img\b[^>]*>/g), ([tag]) => tag).find((tag) =>
          tag.includes(path)
        ) ?? '';
      expect(img).toContain(`src="${path}"`);
      expect(img).toMatch(/alt="[^"]+"/);
      expect(img).toContain('width="840"');
      expect(img).toContain(`height="${height}"`);
      expect(img.includes('loading="lazy"')).toBe(id !== 'hero');
      expect(section).toMatch(/<figcaption\b[^>]*>[^<]*Données d'exemple<\/figcaption>/);
      expectPng(path, 840, height);
    }
  );

  it('uses one absolute canonical URL and consistent social metadata', () => {
    expect(head.match(/<link\b[^>]*rel="canonical"[^>]*>/g)).toHaveLength(1);
    expect(head).toContain(`rel="canonical" href="${homeUrl}"`);

    const meta = Object.fromEntries(
      Array.from(
        head.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]+)"/g),
        ([, key, value]) => [key, value]
      )
    );
    const socialTitle = 'MissionPulse — 4 plateformes. 1 seul feed.';
    expect(meta.title).toBe('MissionPulse — 4 plateformes freelance, 1 seul feed dans Chrome');
    expect(head).toContain(`<title>${meta.title}</title>`);
    expect(meta.description).toBe(
      'Free-Work, LeHibou, Hiway et Cherry Pick réunis dans un feed Chrome classé de A à F selon ta stack, ton TJM et ton mode de travail. Gratuit, sans compte, local par défaut.'
    );
    expectPng('/og-image.png', 1200, 630);
    expect(meta).toMatchObject({
      robots: 'index, follow',
      'og:type': 'website',
      'og:url': homeUrl,
      'og:site_name': 'MissionPulse',
      'og:locale': 'fr_FR',
      'og:title': socialTitle,
      'og:description': meta.description,
      'og:image': imageUrl,
      'og:image:secure_url': imageUrl,
      'og:image:type': 'image/png',
      'og:image:width': '1200',
      'og:image:height': '630',
      'og:image:alt': socialTitle,
      'twitter:card': 'summary_large_image',
      'twitter:url': homeUrl,
      'twitter:title': meta.title,
      'twitter:description': meta.description,
      'twitter:image': imageUrl,
      'twitter:image:alt': meta['og:image:alt'],
    });
  });
});

describe('crawler discovery', () => {
  it('allows crawling and advertises the sitemap', () => {
    const robots = readFileSync(new URL('../static/robots.txt', import.meta.url), 'utf8');
    expect(robots.trim()).toBe(`User-agent: *\nAllow: /\n\nSitemap: ${homeUrl}sitemap.xml`);
  });

  it('lists only the indexable homepage', () => {
    const sitemap = readFileSync(new URL('../static/sitemap.xml', import.meta.url), 'utf8');
    expect(sitemap.trim().replace(/>\s+</g, '><')).toBe(
      '<?xml version="1.0" encoding="UTF-8"?>' +
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">' +
        `<url><loc>${homeUrl}</loc></url></urlset>`
    );
  });
});
