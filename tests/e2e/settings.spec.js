import { expect, test } from '@playwright/test';

test.describe('VoiceTube UA settings page', () => {
  test.use({ locale: 'uk-UA' });

  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.__spoken = [];
      window.__cancelled = 0;

      class FakeUtterance {
        constructor(text) {
          this.text = text;
          this.lang = '';
          this.rate = 1;
          this.volume = 1;
          this.onend = null;
          this.onerror = null;
        }
      }

      window.SpeechSynthesisUtterance = FakeUtterance;
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: {
          getVoices: () => [
            { name: 'Lesya', voiceURI: 'uk-lesya', lang: 'uk-UA', localService: true },
            { name: 'Samantha', voiceURI: 'en-samantha', lang: 'en-US', localService: true }
          ],
          addEventListener: () => {},
          removeEventListener: () => {},
          speak: (u) => {
            if (u.text) window.__spoken.push({ text: u.text, lang: u.lang, rate: u.rate });
            setTimeout(() => u.onend?.(), 5);
          },
          cancel: () => {
            window.__cancelled += 1;
          }
        }
      });
    });
  });

  test('renders live regions, saves settings automatically, and persists after reload', async ({ page }) => {
    await page.goto('/settings.html');

    await expect(page.locator('#live-status[role="status"]')).toHaveCount(1);
    await expect(page.locator('#live-alert[role="alert"]')).toHaveCount(1);

    await page.locator('#opt-lang').selectOption('ru');
    await page.locator('#opt-silence-debounce').fill('5.5');
    await page.locator('#opt-silence-debounce').dispatchEvent('input');
    await page.locator('#opt-seek-step').selectOption('30');
    await page.locator('#opt-volume-step').selectOption('15');
    await page.locator('#opt-global-space').check();

    await page.reload();

    await expect(page.locator('#opt-lang')).toHaveValue('ru');
    await expect(page.locator('#out-silence-debounce')).toHaveText('5.5 с');
    await expect(page.locator('#opt-seek-step')).toHaveValue('30');
    await expect(page.locator('#opt-volume-step')).toHaveValue('15');
    await expect(page.locator('#opt-global-space')).toBeChecked();
  });

  test('supports test voice, undo, reset, and collapsible commands cheat sheet', async ({ page }) => {
    await page.goto('/settings.html');

    await page.locator('#opt-seek-step').selectOption('15');
    await page.getByRole('button', { name: 'Скасувати останню зміну' }).click();
    await expect(page.locator('#opt-seek-step')).toHaveValue('10');

    await page.getByRole('button', { name: 'Перевірити голос' }).click();
    await page.waitForFunction(() => window.__spoken.length > 0);
    const spoken = await page.evaluate(() => window.__spoken[0]);
    expect(spoken.text).toContain('VoiceTube');

    await page.getByRole('button', { name: 'Скинути до типових' }).click();
    await expect(page.locator('#out-silence-debounce')).toHaveText('3.5 с');
    await expect(page.locator('#opt-seek-step')).toHaveValue('10');

    await page.locator('details summary').click();
    await expect(page.locator('.cheat-list')).toBeVisible();
  });
});
