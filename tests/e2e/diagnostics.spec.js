import { expect, test } from '@playwright/test';

test.describe('Stage 0 diagnostics page', () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      window.__spoken = [];
      window.__cancelled = 0;

      class FakeUtterance {
        constructor(text) {
          this.text = text;
          this.lang = '';
          this.onend = null;
          this.onerror = null;
        }
      }

      window.SpeechSynthesisUtterance = FakeUtterance;
      Object.defineProperty(window, 'speechSynthesis', {
        configurable: true,
        value: {
          getVoices: () => [
            { name: 'Test UK', lang: 'uk-UA', localService: true, default: false },
            { name: 'Test RU', lang: 'ru-RU', localService: true, default: false },
            { name: 'Test EN', lang: 'en-US', localService: true, default: true }
          ],
          addEventListener: () => {},
          removeEventListener: () => {},
          speak: (utterance) => {
            window.__spoken.push(utterance.text);
            setTimeout(() => utterance.onend?.(), 10);
          },
          cancel: () => {
            window.__cancelled += 1;
          }
        }
      });

      class FakeSpeechRecognition {
        start() {}
        abort() {}
      }
      FakeSpeechRecognition.available = async ({ langs, processLocally }) => {
        if (processLocally && langs[0] === 'ru-RU') return 'unavailable';
        return 'available';
      };
      window.SpeechRecognition = FakeSpeechRecognition;
    });
  });

  test('renders live regions from load and all diagnostic sections', async ({ page }) => {
    await page.goto('/diagnostics.html');

    await expect(page.locator('#live-status[role="status"]')).toHaveCount(1);
    await expect(page.locator('#live-alert[role="alert"]')).toHaveCount(1);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('VoiceTube UA');

    await expect(page.locator('#webspeech-results')).toContainText('uk-UA');
    await expect(page.locator('#webspeech-results')).toContainText('ru-RU');
    await expect(page.locator('#webspeech-results')).toContainText('en-US');
    await expect(page.locator('#webspeech-results')).toContainText('audioTrack');
    await expect(page.locator('#tts-results')).toContainText('Test UK');
    await expect(page.locator('#webgpu-results')).toContainText('WebGPU');
  });

  test('speaks report in <=200 char chunks and stops on Escape', async ({ page }) => {
    await page.goto('/diagnostics.html');

    await page.getByRole('button', { name: 'Озвучити звіт' }).click();
    await page.waitForFunction(() => window.__spoken.length > 0);

    const spokenChunks = await page.evaluate(() => window.__spoken);
    expect(spokenChunks.length).toBeGreaterThan(0);
    for (const chunk of spokenChunks) {
      expect(chunk.length).toBeLessThanOrEqual(200);
    }

    const cancelledBefore = await page.evaluate(() => window.__cancelled);
    await page.keyboard.press('Escape');
    const cancelledAfter = await page.evaluate(() => window.__cancelled);
    expect(cancelledAfter).toBeGreaterThan(cancelledBefore);
  });

  test('screen reader mode suppresses speechSynthesis and uses live region', async ({ page }) => {
    await page.goto('/diagnostics.html');

    await page.getByLabel(/через скринрідер/i).check();
    await page.evaluate(() => {
      window.__spoken = [];
    });

    await page.getByRole('button', { name: 'Озвучити звіт' }).click();
    const spoken = await page.evaluate(() => window.__spoken);
    expect(spoken).toHaveLength(0);
    await expect(page.locator('#live-status')).not.toBeEmpty();
  });

  test('has no letter hotkeys and allows normal Tab navigation', async ({ page }) => {
    await page.goto('/diagnostics.html');

    await page.keyboard.press('a');
    await page.keyboard.press('s');
    const spokenAfterLetters = await page.evaluate(() => window.__spoken);
    expect(spokenAfterLetters).toHaveLength(0);

    await page.keyboard.press('Tab');
    const firstFocusedTag = await page.evaluate(() => document.activeElement?.tagName);
    expect(['A', 'BUTTON', 'INPUT']).toContain(firstFocusedTag);
  });
});
