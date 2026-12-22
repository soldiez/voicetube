import { expect, test } from '@playwright/test';

test.describe('VoiceTube UA MVP app (Stage 4)', () => {
  test.use({ locale: 'uk-UA' });
  test.beforeEach(async ({ page }) => {
    await page.route('**/api/search*', async (route) => {
      await route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          query: 'новини Києва',
          lang: 'uk',
          cached: false,
          items: [
            {
              videoId: 'vid1',
              title: 'Новини Києва сьогодні',
              channel: 'Київ Live',
              durationSec: 185,
              embeddable: true,
              madeForKids: false,
              description: 'Короткий опис новин Києва.'
            },
            {
              videoId: 'vid2',
              title: 'Вечірній огляд',
              channel: 'Україна Сьогодні',
              durationSec: 320,
              embeddable: true,
              madeForKids: false,
              description: 'Другий опис.'
            }
          ],
          quota: { searchesToday: 1, softLimit: 90, softLimitReached: false }
        })
      });
    });

    await page.addInitScript(() => {
      window.__spoken = [];
      window.__cancelled = 0;
      window.__nextTranscript = 'знайди новини Києва';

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
          getVoices: () => [{ name: 'Lesya', voiceURI: 'uk-lesya', lang: 'uk-UA', localService: true }],
          speak: (u) => {
            if (u.text) window.__spoken.push(u.text);
            setTimeout(() => u.onend?.(), 5);
          },
          cancel: () => {
            window.__cancelled += 1;
          }
        }
      });

      class FakeSpeechRecognition {
        start() {
          const text = window.__nextTranscript;
          setTimeout(() => {
            this.onresult?.({
              resultIndex: 0,
              results: [[{ transcript: text, confidence: 0.95 }]]
            });
            this.onend?.();
          }, 10);
        }
        abort() {}
      }
      FakeSpeechRecognition.available = async () => 'available';
      window.SpeechRecognition = FakeSpeechRecognition;
    });
  });

  test('UC-01: voice search fetches /api/search, renders results, and speaks first result', async ({ page }) => {
    await page.goto('/');

    await expect(page.locator('#live-status[role="status"]')).toHaveCount(1);
    await expect(page.locator('#live-alert[role="alert"]')).toHaveCount(1);
    await expect(page.locator('#privacy-banner')).toContainText('локально');

    await page.getByRole('button', { name: 'Говорити' }).click();
    await expect(page.locator('#results-list')).toContainText('Новини Києва сьогодні');
    await page.waitForFunction(() => window.__spoken.some((t) => t.includes('Знайдено 2')));

    const playerBox = await page.locator('.player-frame').boundingBox();
    expect(playerBox.width).toBeGreaterThanOrEqual(480);
    expect(playerBox.height).toBeGreaterThanOrEqual(270);
  });

  test('UC-03: voice switch to English updates UI and confirms in English', async ({ page }) => {
    await page.goto('/');
    await page.evaluate(() => {
      window.__nextTranscript = 'english';
    });

    await page.getByRole('button', { name: 'Говорити' }).click();
    await expect(page.locator('html')).toHaveAttribute('lang', 'en');
    await expect(page.locator('#btn-speak')).toHaveText('Speak');
    await page.waitForFunction(() => window.__spoken.some((t) => t.includes('Language changed to English')));
  });

  test('UC-06: screen-reader mode suppresses speechSynthesis and Escape cancels', async ({ page }) => {
    await page.goto('/');
    await page.getByLabel(/через скринрідер/i).check();
    await page.evaluate(() => {
      window.__spoken = [];
    });

    await page.getByRole('button', { name: 'Допомога' }).click();
    const spoken = await page.evaluate(() => window.__spoken);
    expect(spoken).toHaveLength(0);
    await expect(page.locator('#live-status')).not.toBeEmpty();

    const beforeCancel = await page.evaluate(() => window.__cancelled);
    await page.keyboard.press('Escape');
    const afterCancel = await page.evaluate(() => window.__cancelled);
    expect(afterCancel).toBeGreaterThan(beforeCancel);
  });

  test('fallback text search works and no letter hotkeys exist', async ({ page }) => {
    await page.goto('/');
    await page.keyboard.press('k');
    expect(await page.evaluate(() => window.__spoken)).toHaveLength(0);

    await page.getByLabel(/Текстовий пошук/i).fill('новини Києва');
    await page.getByRole('button', { name: 'Шукати' }).click();
    await expect(page.locator('#results-list')).toContainText('Київ Live');
  });

  test('resumes saved last video cued at position - 30s with full spoken units', async ({ page }) => {
    await page.addInitScript(() => {
      window.localStorage.setItem(
        'voicetube_ua_last_video',
        JSON.stringify({
          schemaVersion: 1,
          video: {
            videoId: 'saved1',
            title: 'Збережене відео',
            channel: 'Мій Канал',
            durationSec: 240,
            embeddable: true,
            madeForKids: false,
            description: 'Опис'
          },
          positionSec: 125,
          updatedAt: '2026-12-22T08:00:00Z'
        })
      );
    });

    await page.goto('/');
    await expect(page.locator('#results-list')).toContainText('Збережене відео');
    // 125 - 30 = 95 с = 1 хвилина 35 секунд (повні слова без скорочень)
    await expect(page.locator('#status-visible')).toContainText('1 хвилина 35 секунд');
    await expect(page.locator('#live-status')).toContainText('1 хвилина 35 секунд');
  });
});
