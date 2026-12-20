import { expect, test, type Page } from '@playwright/test';

// Software rendering in CI is slow; the 2D wheel exercises the same game logic.
test.use({ launchOptions: { args: ['--disable-webgl', '--disable-3d-apis'] } });

async function startDemo(page: Page) {
  await page.goto('/#/');
  await page.getByRole('button', { name: 'Nümayiş oyunu' }).click();
  await expect(page).toHaveURL(/#\/game\//);
  await expect(page.getByRole('button', { name: 'Çarxı fırlat' }).first()).toBeVisible();
}

/** Spins and waits until the question is ready for answering. */
async function spinToQuestion(page: Page) {
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Düzgün cavab' }).first()).toBeVisible({ timeout: 20_000 });
}

test('home page renders in Azerbaijani', async ({ page }) => {
  await page.goto('/#/');
  await expect(page.locator('html')).toHaveAttribute('lang', 'az');
  await expect(page.getByRole('heading', { name: /Bilik/ }).first()).toBeVisible();
  await expect(page.getByRole('button', { name: 'Yeni oyun' }).first()).toBeVisible();
  await expect(page.getByText('Çarxı fırlat, biliyini sına!')).toBeVisible();
});

test('demo game: spin, mark correct, score updates, undo restores', async ({ page }) => {
  await startDemo(page);
  await spinToQuestion(page);
  await page.getByRole('button', { name: 'Düzgün cavab' }).first().click();
  await expect(page.getByRole('button', { name: 'Növbəti iştirakçı' })).toBeVisible();
  const board = page.getByRole('list', { name: 'Xal cədvəli' });
  await expect(board.getByText('10', { exact: true }).first()).toBeVisible();

  await page.keyboard.press('Control+z');
  await expect(page.getByText(/Geri qaytarıldı/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Düzgün cavab' }).first()).toBeVisible();
});

test('double clicking spin starts only one spin', async ({ page }) => {
  await startDemo(page);
  const remaining = page.getByText(/Qalan suallar/);
  const before = await remaining.textContent();
  const spin = page.getByRole('button', { name: 'Çarxı fırlat' }).last();
  await spin.dblclick();
  await expect(page.getByRole('button', { name: 'Düzgün cavab' }).first()).toBeVisible({ timeout: 20_000 });
  const n = (s: string | null) => Number((s ?? '').replace(/\D+/g, ''));
  expect(n(await remaining.textContent())).toBe(n(before) - 1);
});

test('refresh during a turn keeps the same question (no reroll)', async ({ page }) => {
  await startDemo(page);
  await spinToQuestion(page);
  const question = (await page.locator('h2').filter({ hasNotText: 'Xal cədvəli' }).first().textContent()) ?? '';
  expect(question.length).toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByRole('button', { name: 'Düzgün cavab' }).first()).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('h2').filter({ hasNotText: 'Xal cədvəli' }).first()).toHaveText(question);
});

test('presenter window syncs and never shows the answer before evaluation', async ({ page, context }) => {
  await startDemo(page);
  const id = page.url().split('/game/')[1];
  const presenter = await context.newPage();
  await presenter.goto(`/#/present/${id}`);
  await expect(page.getByText('Təqdimat ekranı qoşulub')).toBeVisible({ timeout: 10_000 });

  await page.bringToFront();
  await spinToQuestion(page);
  await expect(presenter.locator('h2').first()).toBeVisible();
  await expect(presenter.getByText('Düzgün cavab', { exact: true })).toHaveCount(0);
  await expect(presenter.getByText('Cavab verir')).toHaveCount(0);

  await page.getByRole('button', { name: 'Səhv cavab' }).first().click();
  await expect(presenter.getByText('Səhv cavab').first()).toBeVisible();
});

test('finishing a game shows the results ceremony and history', async ({ page }) => {
  await startDemo(page);
  await spinToQuestion(page);
  await page.getByRole('button', { name: 'Düzgün cavab' }).first().click();
  await page.getByRole('button', { name: 'Oyunu bitir' }).first().click();
  await page.getByRole('dialog').getByRole('button', { name: 'Oyunu bitir' }).click();
  await expect(page).toHaveURL(/#\/results\//, { timeout: 10_000 });
  await expect(page.getByText('Təbrik edirik!')).toBeVisible();
  await expect(page.getByText('Tam xal cədvəli')).toBeVisible();

  await page.goto('/#/history');
  await expect(page.getByText('Nümayiş oyunu').first()).toBeVisible();
});

test('question bank: create a question with math and find it by search', async ({ page }) => {
  await page.goto('/#/bank');
  await page.getByRole('button', { name: 'Sual əlavə et' }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('radio', { name: /Açıq sual/ }).click();
  await dialog.getByRole('textbox').first().fill('Sahəni tapın: $a^2$, burada a = 7');
  await dialog.getByRole('button', { name: 'Yadda saxla', exact: true }).click();
  await expect(dialog).toBeHidden();
  await page.getByPlaceholder(/Axtar/).first().fill('Sahəni');
  await expect(page.getByText(/Sahəni tapın/)).toBeVisible();
});

test('new game wizard blocks start without participants', async ({ page }) => {
  await page.goto('/#/new');
  await page.getByRole('button', { name: 'İrəli' }).click();
  await page.getByRole('button', { name: 'İrəli' }).click();
  await expect(page.getByText('Ən azı bir aktiv iştirakçı əlavə edin.').first()).toBeVisible();
});

test('works offline after the first visit', async ({ page, context }) => {
  await page.goto('/#/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });
  // the first load is not yet controlled by the worker; reload once to be controlled
  await page.reload();
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await context.setOffline(true);
  await page.reload();
  await expect(page.getByText('Çarxı fırlat, biliyini sına!')).toBeVisible();
  await page.getByRole('button', { name: 'Nümayiş oyunu' }).click();
  await expect(page.getByRole('button', { name: 'Çarxı fırlat' }).first()).toBeVisible();
  await context.setOffline(false);
});
