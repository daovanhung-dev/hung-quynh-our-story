import { expect, test, type Page } from '@playwright/test';

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
});

async function enterGarden(page: Page): Promise<'ready' | 'fallback'> {
  await page.getByTestId('enter-garden').click();
  const stage = page.locator('.rose-garden-stage');
  await expect(stage).toHaveAttribute('data-scene-state', /^(ready|fallback)$/, { timeout: 35_000 });
  return (await stage.getAttribute('data-scene-state')) as 'ready' | 'fallback';
}

test('event card opens the original letter, then garden, hotspots, and the same garden again', async ({ page }) => {
  test.setTimeout(90_000);
  const modelResponses = new Map<string, number>();
  page.on('response', (response) => {
    const match = response.url().match(/october-20\/models\/([^/?]+\.(?:glb|gltf))(?:\?|$)/);
    if (match?.[1]) modelResponses.set(match[1], response.status());
  });
  await page.goto('/events');
  const card = page.locator('[data-item-id="october-20-2026"]');
  await expect(card).toBeVisible();
  await card.click();
  await expect(page).toHaveURL(/\/october-20\/?$/);
  await expect(page.getByTestId('october-letter')).toContainText('Gửi người vợ yêu dấu của anh!');
  await expect(page.getByTestId('october-letter')).toContainText('Mãi là chồng của vợ.');

  const trackRequest = page.waitForResponse((response) => /\/mp3\/Music_20_10\.(m4a|mp3)$/.test(response.url()));
  const sceneState = await enterGarden(page);
  if (sceneState === 'ready') {
    expect([...modelResponses.entries()].sort()).toEqual([
      ['butterfly-rukh3d.gltf', 200],
      ['quaternius-bamboo.glb', 200],
      ['sparrow-microsoft.glb', 200],
    ]);
  }
  expect([200, 206]).toContain((await trackRequest).status());
  await expect(page.getByTestId('october-garden')).toBeVisible();
  await expect(page.getByText('Chồng muốn chúng mình mãi bên nhau, cùng vun đắp một mái ấm bình yên và xây cho vợ một khu vườn như thế này trong tương lai.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Xem toàn cảnh' })).toBeVisible();
  await page.getByRole('button', { name: 'Xem toàn cảnh' }).click();
  await page.getByRole('button', { name: 'Về góc nhìn ban đầu' }).click();

  const hotspotIds = ['rose-red', 'rose-pink', 'bench', 'lantern', 'bridge-water', 'butterfly'];
  const buttons = page.locator('.hotspot-button');
  await expect(buttons).toHaveCount(7);
  await expect(page.getByRole('button', { name: 'Đổi ảnh kỷ niệm' })).toHaveCount(0);
  await expect(page.locator('.dialog-memory-photo')).toHaveCount(0);
  await page.getByText('Lời nhắn quanh vườn').click();
  for (const id of hotspotIds) {
    const button = page.locator(`[data-hotspot-id="${id}"]`);
    await button.click();
    await expect(page.getByRole('dialog')).toBeVisible();
    if (id === 'bench') {
      await expect(page.getByRole('dialog')).toContainText('Nơi mình ngồi cạnh nhau');
      await expect(page.getByRole('dialog')).toContainText('Chiếc ghế nhỏ vẫn ở đây');
    }
    if (id === 'bridge-water') await expect(page.getByRole('dialog')).toContainText('Dù cách nhau ngàn dặm, thương nhớ vẫn tìm về nhau.');
    if (id === 'lantern') {
      await page.getByRole('button', { name: 'Bật đèn và ngắm khu vườn buổi tối' }).click();
      await expect(page.getByRole('button', { name: 'Trở về ánh sáng chiều' })).toBeVisible();
    }
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(button).toBeFocused();
  }

  await page.locator('[data-hotspot-id="letter-box"]').click();
  await expect(page.getByTestId('october-letter')).toBeVisible();
  await expect(page.getByTestId('october-letter')).toContainText('Mãi là chồng của vợ.');
  await page.getByRole('button', { name: 'Đóng thư và trở lại khu vườn' }).click();
  await expect(page.getByTestId('october-garden')).toBeVisible();
  await expect(page.locator('.rose-garden-stage')).toHaveAttribute('data-scene-state', sceneState);

  const audio = page.getByTestId('garden-audio');
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentSrc)).toMatch(/\/mp3\/Music_20_10\.(m4a|mp3)$/);
  await expect(page.getByTestId('garden-music-status')).toContainText('Đang phát nhạc khu vườn.');
  await expect(page.getByRole('button', { name: 'Tắt nhạc' }).first()).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(false);
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => ({
    paused: element.paused,
    currentTime: element.currentTime,
    errorCode: element.error?.code ?? 0,
    readyState: element.readyState,
    networkState: element.networkState
  })), { timeout: 15_000 }).toMatchObject({ paused: false, errorCode: 0 });
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime), { timeout: 5_000 }).toBeGreaterThan(0.25);
  await page.getByRole('button', { name: 'Tắt nhạc' }).first().click();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(true);
  await expect(page.getByRole('button', { name: 'Bật nhạc' }).first()).toHaveAttribute('aria-pressed', 'false');
  await page.getByRole('button', { name: 'Bật nhạc' }).first().click();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(false);
  await page.getByRole('button', { name: 'Tắt nhạc' }).first().click();
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(true);
});

test('a rejected first play is explained and the garden music retry succeeds', async ({ page }) => {
  await page.addInitScript(() => {
    const originalPlay = HTMLMediaElement.prototype.play;
    let rejectFirstGardenPlay = true;
    HTMLMediaElement.prototype.play = function () {
      if (this instanceof HTMLAudioElement && this.dataset['testid'] === 'garden-audio' && rejectFirstGardenPlay) {
        rejectFirstGardenPlay = false;
        return Promise.reject(new DOMException('Playback blocked by the browser', 'NotAllowedError'));
      }
      return originalPlay.call(this);
    };
  });
  const diagnostics: string[] = [];
  page.on('console', (message) => {
    if (message.text().includes('[October 20 music] Playback failed')) diagnostics.push(message.text());
  });

  await page.goto('/october-20');
  await expect(page.getByTestId('october-letter')).toBeVisible();
  await enterGarden(page);
  await expect(page.getByTestId('garden-music-error')).toContainText('Trình duyệt đã chặn phát nhạc');
  expect(diagnostics.join('\n')).toContain('NotAllowedError');
  expect(diagnostics.join('\n')).toContain('currentSrc');

  await page.getByRole('button', { name: 'Bật nhạc' }).first().click();
  const audio = page.getByTestId('garden-audio');
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.paused)).toBe(false);
  await expect(page.getByTestId('garden-music-status')).toContainText('Đang phát nhạc khu vườn.');
});

test('browsers without AAC support use the MP3 fallback and play on garden entry', async ({ page }) => {
  test.setTimeout(90_000);
  await page.route('**/mp3/Music_20_10.m4a', (route) => route.fulfill({
    status: 200,
    contentType: 'audio/mp4',
    body: 'This response simulates an AAC decoder failure.'
  }));
  const fallbackRequest = page.waitForResponse((response) => response.url().includes('/mp3/Music_20_10.mp3'), { timeout: 45_000 });

  await page.goto('/october-20');
  await expect(page.getByTestId('october-letter')).toBeVisible();
  await enterGarden(page);
  await expect(page.getByTestId('october-garden')).toBeVisible();
  expect([200, 206]).toContain((await fallbackRequest).status());

  const audio = page.getByTestId('garden-audio');
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentSrc)).toMatch(/\/mp3\/Music_20_10\.mp3$/);
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => ({ paused: element.paused, errorCode: element.error?.code ?? 0 })))
    .toMatchObject({ paused: false, errorCode: 0 });
  await expect.poll(() => audio.evaluate((element: HTMLAudioElement) => element.currentTime)).toBeGreaterThan(0.25);
  await expect(page.getByTestId('garden-music-status')).toContainText('Đang phát nhạc khu vườn.');
});

test('direct route refresh and reduced motion work without horizontal overflow at both acceptance sizes', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'mobile');
  for (const viewport of [{ width: 390, height: 844 }, { width: 360, height: 740 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/october-20');
    await expect(page.getByTestId('october-letter')).toContainText('Chồng iu vợ nhìu lắm');
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.reload();
    const sceneState = await enterGarden(page);
    await expect(page.getByTestId('october-garden')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Bật chuyển động' })).toHaveAttribute('aria-pressed', 'true');
    await expect(page.locator('.rose-garden-stage')).toHaveAttribute('data-scene-state', sceneState);
    await page.locator('.garden-scene-wrap').screenshot({ path: `/tmp/october-20-garden-${viewport.width}x${viewport.height}.png` });
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.getByText('Lời nhắn quanh vườn').click();
    await page.getByRole('button', { name: 'Cầu gỗ và ao sen' }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.keyboard.press('Escape');
  }
});

test('desktop garden composition stays readable at both target resolutions', async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== 'desktop');
  test.setTimeout(120_000);
  for (const viewport of [{ width: 1440, height: 900 }, { width: 1366, height: 768 }]) {
    await page.setViewportSize(viewport);
    await page.goto('/october-20');
    await expect(page.getByTestId('october-letter')).toBeVisible();
    const state = await enterGarden(page);
    await expect(page.getByTestId('october-garden')).toBeVisible();
    await expect(page.getByRole('button', { name: 'Xem toàn cảnh' })).toBeVisible();
    await page.locator('.garden-scene-wrap').screenshot({ path: `/tmp/october-20-garden-${viewport.width}x${viewport.height}.png` });
    await page.getByRole('button', { name: 'Xem toàn cảnh' }).click();
    await page.locator('.garden-scene-wrap').screenshot({ path: `/tmp/october-20-overview-${viewport.width}x${viewport.height}.png` });
    await page.getByRole('button', { name: 'Về góc nhìn ban đầu' }).click();
    await page.screenshot({ path: `/tmp/october-20-${viewport.width}x${viewport.height}.png` });
    await page.locator('.music-card').scrollIntoViewIfNeeded();
    await page.screenshot({ path: `/tmp/october-20-music-${viewport.width}x${viewport.height}.png` });
    expect(state).toMatch(/^(ready|fallback)$/);
  }
});

test('WebGL creation failure shows local artwork and keeps the reader route usable', async ({ page }) => {
  await page.addInitScript(() => {
    const originalGetContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type: string, ...args: unknown[]) {
      if (type.toLowerCase().includes('webgl')) return null;
      return originalGetContext.call(this, type as never, ...(args as []));
    };
  });
  await page.goto('/october-20');
  await expect(page.getByTestId('october-letter')).toBeVisible();
  await enterGarden(page);
  const fallback = page.locator('.garden-static-fallback');
  await expect(fallback).toBeVisible();
  await expect(fallback.locator('img')).toHaveCount(5);
  await page.getByText('Lời nhắn quanh vườn').click();
  await expect(page.getByRole('button', { name: 'Hộp thư của chồng' })).toBeVisible();
  await page.getByRole('button', { name: 'Hộp thư của chồng' }).click();
  await expect(page.getByTestId('october-letter')).toBeVisible();
});
