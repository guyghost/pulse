import { test, expect } from '@playwright/test';
import { feedSearchInput, hideMission, seedSelectionFeed, missionCards } from './helpers';
import type { Page } from '@playwright/test';

const list = (page: Page) => page.getByRole('listbox', { name: 'Missions' });
const why = (page: Page) => page.getByRole('region', { name: /^Pourquoi / });

async function recordOpenings(page: Page) {
  await page.evaluate(() => {
    const original = chrome.runtime.sendMessage.bind(chrome.runtime);
    const urls: string[] = [];
    Object.assign(window, { openedUrls: urls });
    chrome.runtime.sendMessage = async (request: unknown) => {
      const message = request as { type: string; payload: { url: string } };
      if (message.type === 'OPEN_EXTERNAL_URL') {
        urls.push(message.payload.url);
      }
      return original(request);
    };
  });
  return () => page.evaluate(() => (window as unknown as { openedUrls: string[] }).openedUrls);
}

async function expectActive(page: Page, index: number) {
  const row = missionCards(page).nth(index);
  await expect(list(page)).toHaveAttribute(
    'aria-activedescendant',
    (await row.getAttribute('id'))!
  );
  await expect(list(page)).toBeFocused();
}

test('Enter opens in two steps, never on repeat, and Space only toggles the block', async ({
  page,
}) => {
  await seedSelectionFeed(page);
  const opened = await recordOpenings(page);
  await list(page).focus();
  await page.keyboard.press('Home');
  await page.keyboard.down('Enter');
  await page.keyboard.down('Enter');
  await page.keyboard.up('Enter');
  await expect(why(page)).toBeVisible();
  expect(await opened()).toEqual([]);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Enter');
  await expect.poll(opened).toHaveLength(2);
  const [url, again] = await opened();
  expect(again).toBe(url);
  await page.keyboard.press('ArrowDown');
  await expectActive(page, 1);
  await expect(missionCards(page).nth(1)).toHaveAttribute('aria-selected', 'true');
  await page.keyboard.press('Enter');
  await expect.poll(opened).toHaveLength(3);
  expect((await opened())[2]).not.toBe(url);
  await page.keyboard.press('Space');
  await expect(why(page)).toHaveCount(0);
  await page.keyboard.press('Space');
  await expect(why(page)).toHaveCount(1);
  expect(await opened()).toHaveLength(3);
});

test('End mounts the full list, the selection follows and the cursor never wraps', async ({
  page,
}) => {
  await seedSelectionFeed(page, 48);
  const rows = missionCards(page);
  await expect(rows).toHaveCount(20);
  await rows.first().click();
  await rows.first().click();
  await expect(why(page)).toHaveCount(1);
  await page.keyboard.press('End');
  await expect(rows).toHaveCount(48);
  await expectActive(page, 47);
  await page.keyboard.press('ArrowDown');
  await expectActive(page, 47);
  await expect(rows.last()).toHaveAttribute('aria-selected', 'true');
  await expect(rows.last()).toBeInViewport();
  await expect(why(page)).toBeInViewport();
  await expect(list(page)).toHaveAttribute(
    'aria-owns',
    await rows.evaluateAll((nodes) => nodes.map((node) => node.id).join(' '))
  );
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowUp');
  await expectActive(page, 0);
  await expect(rows.first()).toHaveAttribute('aria-selected', 'true');
  await expect(rows.last()).not.toHaveAttribute('aria-controls');
});

test('Tab enters the block in order, controls own Enter and Space, Escape closes one layer', async ({
  page,
}) => {
  await seedSelectionFeed(page);
  const opened = await recordOpenings(page);
  await missionCards(page).first().click();
  const controls = why(page).locator('[data-why-control]');
  await expect(controls.nth(1)).toBeEnabled();
  for (const name of ['Ouvrir sur', 'Suivre', 'Écarter', 'Voir la fiche']) {
    await page.keyboard.press('Tab');
    await expect(why(page).locator(':focus')).toContainText(name);
  }
  await page.keyboard.press('Space');
  await expect(page.getByRole('dialog', { name: 'Investigation mission' })).toBeVisible();
  await page.keyboard.press('x');
  await page.keyboard.press('Escape');
  await expect(controls.last()).toBeFocused();
  await expect(why(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(why(page)).toHaveCount(0);
  await expect(list(page)).toBeFocused();
  expect(await opened()).toEqual([]);
  await page.keyboard.press('?');
  const help = page.getByRole('dialog');
  await expect(help).toContainText('Écarter ou restaurer');
  await page.keyboard.press('Escape');
  await expect(help).toHaveCount(0);
});

test('Escape respects pending and applied search, typing never transfers focus', async ({
  page,
}) => {
  await seedSelectionFeed(page);
  const search = feedSearchInput(page);
  await missionCards(page).first().click();
  await page.keyboard.press('/');
  await expect(search).toBeFocused();
  await page.keyboard.type('sx');
  await expect(search).toHaveValue('sx');
  await page.keyboard.press('Escape');
  await expect(search).toHaveValue('');
  await expect(why(page)).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(list(page)).toBeFocused();
  await expect(why(page)).toHaveCount(0);
  await search.fill('React');
  await expect(missionCards(page)).toHaveCount(2);
  await missionCards(page).first().click();
  await page.keyboard.press('Escape');
  await expect(search).toHaveValue('React');
  await page.keyboard.press('Escape');
  await expect(search).toHaveValue('');
  await expect(missionCards(page)).toHaveCount(10);
  await missionCards(page).first().click();
  await search.fill('zzzz-no-match');
  await expect(missionCards(page)).toHaveCount(0);
  await expect(why(page)).toHaveCount(0);
  await expect(search).toBeFocused();
});

test('S and X act on the active mission, ignore repeat, and restore through h', async ({
  page,
}) => {
  await seedSelectionFeed(page);
  const rows = missionCards(page);
  await list(page).focus();
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('s');
  await expect(rows).toHaveCount(9);
  await expectActive(page, 1);
  await page.getByRole('tab', { name: 'Toutes' }).click();
  await rows.nth(1).click();
  const followed = why(page).getByRole('button', { name: 'Suivie' });
  await expect(followed).toBeDisabled();
  await page.keyboard.press('Escape');
  await page.keyboard.down('x');
  await page.keyboard.down('x');
  await page.keyboard.up('x');
  await expect(rows).toHaveCount(9);
  await expectActive(page, 1);
  await page.keyboard.press('h');
  await expect(rows).toHaveCount(10);
  await rows.nth(1).click();
  const restore = why(page).getByRole('button', { name: 'Restaurer' });
  await restore.focus();
  await page.keyboard.press('x');
  await expect(why(page).getByRole('button', { name: 'Écarter' })).toBeVisible();
  await page.keyboard.press('h');
  await expect(rows).toHaveCount(10);
  await why(page).getByRole('button', { name: 'Écarter' }).press('Enter');
  await expect(why(page)).toHaveCount(0);
  await expectActive(page, 1);
});

test('dismissing from the sheet returns focus to the same list position', async ({ page }) => {
  await seedSelectionFeed(page);
  await hideMission(missionCards(page).nth(2));
  await expect(missionCards(page)).toHaveCount(9);
  await expect(why(page)).toHaveCount(0);
  await expectActive(page, 2);
});

test('removing the last selected row restores focus to the empty heading', async ({ page }) => {
  await seedSelectionFeed(page, 1);
  await missionCards(page).first().click();
  await why(page).getByRole('button', { name: 'Écarter' }).click();
  await expect(page.getByTestId('feed-list-empty').getByRole('heading')).toBeFocused();
});

for (const action of ['Enter', 'button', 'sheet']) {
  test(`selection preserves Nouveau until opening via ${action}`, async ({ page }) => {
    await seedSelectionFeed(page);
    // Freeze the dwell clock on a previously offscreen row, isolating explicit opens.
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    const opened = await recordOpenings(page);
    const row = missionCards(page).last();
    await row.click();
    await page.clock.runFor(150);
    await expect(row.getByText('Nouveau')).toBeVisible();
    expect(await opened()).toEqual([]);
    if (action === 'sheet') {
      await why(page).getByRole('link').click();
    } else if (action === 'button') {
      await why(page)
        .getByRole('button', { name: /^Ouvrir sur/ })
        .click();
    } else {
      await page.keyboard.press('Enter');
    }
    await page.clock.runFor(150);
    if (action === 'sheet') {
      await page.keyboard.press('Escape');
    }
    await expect(row.getByText('Nouveau')).toHaveCount(0);
    expect(await opened()).toHaveLength(action === 'sheet' ? 0 : 1);
  });
}

test('default feed also marks a continuously visible row seen', async ({ page }) => {
  await seedSelectionFeed(page);
  const row = missionCards(page).first();
  await expect(row).toBeInViewport();
  await expect(row.getByText('Nouveau')).toHaveCount(0, { timeout: 4000 });
  await expect(row).toHaveAttribute('aria-selected', 'false');
});
