import { readFileSync } from 'node:fs';
import { render } from 'svelte/server';
import { describe, expect, it } from 'vitest';
import Home from '../src/routes/+page.svelte';

const homeUrl = 'https://missionpulse.app/';
const imageUrl = `${homeUrl}og-image.png`;

describe('landing page SSR', () => {
  const { body, head } = render(Home);

  it('renders all sections, the initial demo, the feature list and the footer', () => {
    for (const id of [
      'hero',
      'workflow',
      'shortlist',
      'features',
      'how-it-works',
      'plans',
      'platforms',
      'install',
    ]) {
      expect(body).toMatch(new RegExp(`<section\\b[^>]* id="${id}"`));
    }
    expect(body).toContain('aria-labelledby="showcase-tab-scanner"');
    expect(body).toContain('MissionPulse Feed');
    expect(body).toContain('class="feature-matrix__row"');
    expect(body).toMatch(/<section[^>]* id="install"[^>]*>.*?<a [^>]*data-primary-cta/s);
    expect(body).toMatch(/<footer\b.*?href="\/privacy"/s);
  });

  it('uses one absolute canonical URL and consistent social metadata', () => {
    expect(head.match(/<link\b[^>]*rel="canonical"[^>]*>/g)).toHaveLength(1);
    expect(head).toContain(`rel="canonical" href="${homeUrl}"`);

    const meta = Object.fromEntries(
      Array.from(
        head.matchAll(/<meta (?:name|property)="([^"]+)" content="([^"]+)"/g),
        ([, key, value]) => [key, value]
      )
    );
    expect(meta.title).toBeTruthy();
    expect(meta.description).toBeTruthy();
    expect(meta).toMatchObject({
      robots: 'index, follow',
      'og:type': 'website',
      'og:url': homeUrl,
      'og:site_name': 'MissionPulse',
      'og:locale': 'fr_FR',
      'og:title': meta.title,
      'og:description': meta.description,
      'og:image': imageUrl,
      'og:image:secure_url': imageUrl,
      'og:image:type': 'image/png',
      'og:image:width': '1200',
      'og:image:height': '630',
      'og:image:alt': expect.stringMatching(/\S/),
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
