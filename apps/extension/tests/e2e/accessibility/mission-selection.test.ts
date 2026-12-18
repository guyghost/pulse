import axe from 'axe-core';
import { test, expect } from '@playwright/test';
import { missionCards, seedSelectionFeed } from '../helpers';

for (const dark of [false, true]) {
  test(`mission list and explanation pass axe in ${dark ? 'dark' : 'light'} theme`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: 420, height: 800 });
    await seedSelectionFeed(page);
    await page.evaluate(
      (enabled) => document.documentElement.classList.toggle('dark', enabled),
      dark
    );
    const rows = missionCards(page);
    const newBadge = rows.last().getByText('Nouveau', { exact: true });
    await expect(newBadge).toHaveCSS('font-size', '12px');
    await expect(newBadge).toHaveCSS('color', dark ? 'rgb(96, 165, 250)' : 'rgb(10, 86, 201)');
    if (!dark) {
      await expect(newBadge).toHaveCSS('background-color', 'rgb(232, 240, 253)');
    }
    await rows.first().click();
    const region = page.getByRole('region', { name: /^Pourquoi / });
    const list = page.getByRole('listbox', { name: 'Missions' });
    const ids = await rows.evaluateAll((options) => options.map((option) => option.id));
    await expect(list).toHaveAttribute('aria-owns', ids.join(' '));
    await expect(list).toHaveAttribute('aria-activedescendant', ids[0]);
    await expect(rows.first()).toHaveAttribute('aria-controls', (await region.getAttribute('id'))!);
    const tree = await list.ariaSnapshot();
    expect(tree.match(/- option /g)).toHaveLength(ids.length);
    expect(tree).not.toMatch(/- region |Voir la fiche/);
    const badges = region.getByRole('img');
    await expect(badges).toHaveCount(4);
    await expect(badges.first()).toHaveCSS('width', '20px');
    await expect(badges.first()).toHaveCSS('height', '20px');
    await expect(badges.first()).toHaveCSS('border-radius', '5px');
    await expect(rows.first()).toHaveCSS(
      'background-color',
      await region.evaluate((el) => getComputedStyle(el).backgroundColor)
    );
    expect(await region.evaluate((el) => el.previousElementSibling?.id)).toBe(ids[0]);
    const link = region.getByRole('link');
    expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(24);
    if (!dark) {
      await expect(link).toHaveCSS('color', 'rgb(10, 86, 201)');
    }
    await page.addScriptTag({ content: axe.source });
    const violations = await page.evaluate(async () => {
      const result = await window.axe.run('[data-testid="mission-feed"]');
      return result.violations.map(({ id, nodes }) => [
        id,
        nodes.map((node) => [node.target, node.failureSummary]),
      ]);
    });
    expect(violations).toEqual([]);
  });
}
