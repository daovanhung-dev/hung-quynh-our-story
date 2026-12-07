import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { expect, test } from '@playwright/test';
import { parseTimePostOfficeLetter } from '../src/app/features/time-post-office/time-post-office.content';

const letterAssetPath = resolve(process.cwd(), 'public/content/time-post-office-letter-001.md');
const normalizeText = (text: string) => text.replace(/\s+/g, ' ').trim();
const gameFrameSelector = 'iframe[title="Giấc mơ của Hùng — thế giới Quỳnh khám phá"]';

async function readExpectedLetter() {
  return parseTimePostOfficeLetter(await readFile(letterAssetPath, 'utf8'));
}

async function zoomIntoDesk(page: import('@playwright/test').Page) {
  const canvas = page.locator('.mind-scene__canvas');
  if (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) {
    await canvas.evaluate((element) => {
      const send = (type: string, y: number) => element.dispatchEvent(new PointerEvent(type, {
        bubbles: true, pointerId: 79, pointerType: 'touch', isPrimary: true, clientX: 180, clientY: y
      }));
      send('pointerdown', 700);
      send('pointermove', 230);
      send('pointerup', 230);
      send('pointerdown', 700);
      send('pointermove', 360);
      send('pointerup', 360);
    });
  } else {
    const bounds = await canvas.boundingBox();
    expect(bounds).not.toBeNull();
    await page.mouse.move(bounds!.x + bounds!.width / 2, bounds!.y + bounds!.height / 2);
    for (let tick = 0; tick < 4; tick += 1) await page.mouse.wheel(0, 300);
  }
}

async function recordPhaseStart(page: import('@playwright/test').Page, phaseName: string, key: string) {
  await page.evaluate(({ phaseName, key }) => {
    const testWindow = window as Window & Record<string, number | undefined>;
    const observer = new MutationObserver(() => {
      const phase = document.querySelector('.experience')?.getAttribute('data-phase');
      if (phase !== phaseName || testWindow[key] !== undefined) return;
      testWindow[key] = performance.now();
      observer.disconnect();
    });
    observer.observe(document.body, { subtree: true, attributes: true, attributeFilter: ['data-phase'] });
  }, { phaseName, key });
}

async function getRecordedDuration(page: import('@playwright/test').Page, key: string) {
  const startedAt = await page.evaluate((key) => (window as Window & Record<string, number | undefined>)[key], key);
  expect(startedAt).toBeDefined();
  return page.evaluate((start) => performance.now() - start!, startedAt);
}

async function captureNarrationCaption(page: import('@playwright/test').Page) {
  await page.evaluate(() => {
    const target = window as Window & { __timePostOfficeCaption?: string };
    const capture = () => {
      const caption = document.querySelector('.voice-caption p')?.textContent?.trim();
      if (caption) target.__timePostOfficeCaption = caption;
    };
    new MutationObserver(capture).observe(document.body, { subtree: true, childList: true, characterData: true });
    capture();
  });
}

async function mockGameFrame(page: import('@playwright/test').Page) {
  const gameIndexPath = resolve(process.cwd(), 'public/time-post-office/above-the-desk/index.html');
  const gameIndex = await readFile(gameIndexPath, 'utf8');
  const mockedIndex = gameIndex.replace(
    /<script type="module"[^>]*><\/script>/,
    '<script>window.__timePostOfficeGameMocked = true;</script>'
  );
  if (mockedIndex === gameIndex) throw new Error('Could not replace the WebGL game bundle in the iframe fixture.');
  await page.route('**/time-post-office/above-the-desk/index.html', (route) => route.fulfill({
    status: 200,
    contentType: 'text/html; charset=utf-8',
    body: mockedIndex
  }));
}

test('the desk game reward handoff opens the letter reader', async ({ page }) => {
  test.setTimeout(150_000);
  const expectedLetter = await readExpectedLetter();
  const gameResponses = new Map<string, number>();
  // Chromium's SwiftShader exhausts memory compiling the 54-model scene; the real payload is checked by the content test and Pages verifier.
  await mockGameFrame(page);
  await page.route('**/audio/time-post-office/letter-001-look-distance.mp3', (route) => route.abort());
  page.on('response', (response) => {
    const pathname = new URL(response.url()).pathname;
    const marker = '/above-the-desk/';
    const index = pathname.indexOf(marker);
    if (index >= 0) gameResponses.set(pathname.slice(index + marker.length), response.status());
  });

  await page.goto('/events');
  const hubCard = page.locator('[data-item-id="time-post-office"]');
  await expect(hubCard).toBeVisible();
  await hubCard.click();
  await expect(page).toHaveURL(/\/time-post-office$/);
  await expect(page.getByRole('heading', { name: 'Bưu điện xuyên thời gian' })).toBeVisible();

  const letterCard = page.locator('.letter-card');
  await expect(page.locator('.letter-list > li')).toHaveCount(1);
  await expect(letterCard).toContainText('No. 001');
  await expect(letterCard).toContainText(expectedLetter.writtenDateLabel);
  await expect(letterCard).toContainText(expectedLetter.title);

  await recordPhaseStart(page, 'void', '__timePostOfficeVoidStartedAt');
  await letterCard.click();
  const experience = page.locator('.experience');
  const frame = page.frameLocator(gameFrameSelector);
  await expect(page.locator(gameFrameSelector)).toBeAttached({ timeout: 5_000 });
  await expect(experience).toHaveAttribute('data-phase', 'void', { timeout: 10_000 });
  await expect(frame.locator('#loading-status')).toContainText('Đang đánh thức thế giới trong mơ');
  await expect(page.locator('.voice-caption')).toHaveCount(0);
  await expect(experience).toHaveAttribute('data-phase', 'reveal', { timeout: 8_000 });
  expect(await getRecordedDuration(page, '__timePostOfficeVoidStartedAt')).toBeGreaterThanOrEqual(2_900);
  await expect(page.locator('.voice-caption')).toContainText('Nhìn kìa ở phía xa có vật gì đó');
  await expect(page.getByRole('button', { name: 'Chuyển sang bước phóng gần' })).toBeVisible();
  await page.getByRole('button', { name: 'Chuyển sang bước phóng gần' }).click();
  await expect(experience).toHaveAttribute('data-phase', 'zoom');

  await zoomIntoDesk(page);
  await expect(experience).toHaveAttribute('data-phase', 'gameLoading', { timeout: 10_000 });
  await expect(page.getByRole('heading', { name: 'Hùng đang dệt giấc mơ' })).toBeVisible();
  await expect(frame.locator('#loading')).toBeAttached({ timeout: 20_000 });
  await expect(frame.getByRole('heading', { name: 'Giấc mơ của Hùng' })).toBeAttached();
  await expect.poll(() => gameResponses.get('time-post-office-bridge.js')).toBe(200);

  const nestedWindow = page.frame({ url: /\/time-post-office\/above-the-desk\/index\.html/ });
  expect(nestedWindow).not.toBeNull();
  await nestedWindow!.evaluate(() => document.querySelector('#loading')?.classList.add('done'));
  await expect(experience).toHaveAttribute('data-phase', 'game', { timeout: 5_000 });
  await expect(frame.locator('#time-post-office-reward')).toBeAttached({ timeout: 20_000 });

  const guideButton = frame.getByRole('button', { name: /Hướng dẫn chi tiết/ });
  await expect(guideButton).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await guideButton.click();
  const guideDialog = frame.locator('#walkthrough-dialog');
  await expect(guideDialog).toBeVisible();
  await expect(frame.getByRole('heading', { name: 'Hướng dẫn từng bước' })).toBeFocused();
  await expect(frame.locator('.guide-chapter')).toHaveCount(10);
  await expect(guideDialog).toContainText('mảnh ký ức thứ nhất');
  await expect(guideDialog).toContainText('lá thư thứ nhất');
  await expect(guideDialog).toContainText('mảnh ký ức thứ ba');
  await expect(guideDialog).toContainText('Nhánh bí mật');
  await expect.poll(() => frame.locator('.walkthrough-content').evaluate((element) => element.scrollHeight > element.clientHeight)).toBe(true);
  await frame.getByRole('link', { name: /09 · Căn gác/ }).click();
  await expect(frame.locator('#guide-zone-9')).toHaveAttribute('open', '');
  await guideDialog.press('Escape');
  await expect(guideDialog).toBeHidden();
  await expect(guideButton).toBeFocused();
  await page.setViewportSize({ width: 1280, height: 900 });

  const readNowButton = frame.getByRole('button', { name: /Đọc thư ngay/ });
  await expect(readNowButton).toBeVisible();
  await readNowButton.click();
  await expect(experience).toHaveAttribute('data-phase', 'opening');
  await expect(experience).toHaveAttribute('data-phase', 'reading', { timeout: 7_000 });
  await expect(page.getByRole('heading', { level: 2, name: expectedLetter.title })).toBeVisible();
  await page.getByRole('button', { name: 'Khép thư và trở lại phong bì' }).click();
  await expect(experience).toHaveAttribute('data-phase', 'game');
  await expect(readNowButton).toBeFocused();

  const hasCoarsePointer = await frame.locator('body').evaluate(() => matchMedia('(pointer: coarse)').matches);
  if (hasCoarsePointer) {
    await nestedWindow!.evaluate(() => {
      document.querySelector('#start')?.classList.remove('visible');
      document.querySelector('#hud')?.classList.remove('hidden');
      (window as Window & { __timePostOfficeTestKeys?: string[] }).__timePostOfficeTestKeys = [];
      window.addEventListener('keydown', (event) => {
        (window as Window & { __timePostOfficeTestKeys?: string[] }).__timePostOfficeTestKeys?.push(`down:${event.code}`);
      });
      window.addEventListener('keyup', (event) => {
        (window as Window & { __timePostOfficeTestKeys?: string[] }).__timePostOfficeTestKeys?.push(`up:${event.code}`);
      });
    });
    await expect(frame.locator('#time-post-office-touch-controls')).toHaveAttribute('data-visible', 'true');
    await frame.getByRole('button', { name: 'Nhảy' }).tap();
    await expect.poll(() => nestedWindow!.evaluate(() =>
      (window as Window & { __timePostOfficeTestKeys?: string[] }).__timePostOfficeTestKeys ?? []
    )).toEqual(expect.arrayContaining(['down:Space', 'up:Space']));
  }
  await nestedWindow!.evaluate(() => {
    const completion = document.querySelector('#complete');
    if (!completion) throw new Error('The original completion screen is missing.');
    completion.classList.add('visible');
  });
  const rewardButton = frame.getByRole('button', { name: 'Mở lá thư Hùng gửi Quỳnh' });
  await expect(rewardButton).toBeVisible();
  await rewardButton.click();
  await expect(experience).toHaveAttribute('data-phase', 'opening');
  await expect(experience).toHaveAttribute('data-phase', 'handoff', { timeout: 5_000 });
  await expect(page.locator('.reader-handoff-curtain')).toBeVisible();
  await expect(page.locator('.reader-backdrop')).toHaveCount(0);
  await expect(experience).toHaveAttribute('data-phase', 'reading', { timeout: 5_000 });

  const readerTitle = page.getByRole('heading', { level: 2, name: expectedLetter.title });
  await expect(readerTitle).toBeVisible();
  await expect(readerTitle).toBeFocused();
  const letterImages = page.locator('.letter-photo-gallery img');
  const imageGallery = page.locator('.letter-photo-gallery');
  await expect(letterImages).toHaveCount(2);
  await expect(letterImages.nth(0)).toHaveAttribute('alt', 'Khoảnh khắc hai vợ chồng gọi video lúc 17:08:05 ngày 06.12.2026');
  await expect(letterImages.nth(1)).toHaveAttribute('alt', 'Khoảnh khắc hai vợ chồng gọi video lúc 17:08:11 ngày 06.12.2026');
  await expect(imageGallery).toContainText('17:08:05 · 06.12.2026');
  await expect(imageGallery).toContainText('17:08:11 · 06.12.2026');
  for (const image of await letterImages.all()) {
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
    await expect(image).toHaveAttribute('src', /\/images\/time-post-office\/letter-001\/.+\.webp$/);
  }
  const renderedBody = (await page.locator('.letter-copy .letter-paragraph').allInnerTexts()).join(' ');
  expect(normalizeText(renderedBody)).toBe(normalizeText(expectedLetter.plainText));

  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(() => imageGallery.evaluate((element) => getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/).length)).toBe(1);
  await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.setViewportSize({ width: 1280, height: 900 });
  await expect.poll(() => imageGallery.evaluate((element) => getComputedStyle(element).gridTemplateColumns.trim().split(/\s+/).length)).toBe(2);
  const photoBoxes = await page.locator('.letter-photo').evaluateAll((cards) => cards.map((card) => {
    const { x, y, width } = card.getBoundingClientRect();
    return { x, y, width };
  }));
  expect(Math.abs(photoBoxes[0].width - photoBoxes[1].width)).toBeLessThanOrEqual(1);
  expect(Math.abs(photoBoxes[0].y - photoBoxes[1].y)).toBeLessThanOrEqual(1);
  expect(normalizeText((await page.locator('.letter-copy .letter-paragraph').allInnerTexts()).join(' '))).toBe(normalizeText(expectedLetter.plainText));

  await page.getByRole('button', { name: 'Khép thư và trở lại phong bì' }).click();
  await expect(experience).toHaveAttribute('data-phase', 'game');
  await expect(rewardButton).toBeFocused();
  await page.locator('.experience-exit').click();
  await expect(experience).toHaveCount(0);
  await expect(letterCard).toBeFocused();
  await page.goBack();
  await expect(page).toHaveURL(/\/events$/);
  await expect(page.locator('[data-item-id="time-post-office"]')).toBeVisible();
  await page.goto('/time-post-office');
  await page.reload();
  await expect(page.locator('.letter-card')).toBeVisible();
  await expect(page.locator('.experience')).toHaveCount(0);
});

test('reduced motion keeps the three-second pause and waits at the zoom gate', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await mockGameFrame(page);
  await page.goto('/time-post-office');
  await captureNarrationCaption(page);
  await recordPhaseStart(page, 'void', '__timePostOfficeVoidStartedAt');
  await page.locator('.letter-card').click();
  const experience = page.locator('.experience');
  await expect(experience).toHaveAttribute('data-phase', 'void', { timeout: 5_000 });
  await expect(experience).toHaveAttribute('data-phase', 'reveal', { timeout: 8_000 });
  expect(await getRecordedDuration(page, '__timePostOfficeVoidStartedAt')).toBeGreaterThanOrEqual(2_900);
  await expect(experience).toHaveAttribute('data-phase', 'zoom', { timeout: 7_000 });
  await expect.poll(() => page.evaluate(() => (window as Window & { __timePostOfficeCaption?: string }).__timePostOfficeCaption))
    .toBe('Nhìn kìa ở phía xa có vật gì đó');
  await expect(page.getByRole('slider', { name: /Khoảng cách đến bức thư/ })).toBeVisible();
  await page.waitForTimeout(450);
  await expect(experience).toHaveAttribute('data-phase', 'zoom');
});

test('a narration failure can be skipped to the zoom gate', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  test.setTimeout(45_000);
  await mockGameFrame(page);
  await page.route('**/audio/time-post-office/letter-001-look-distance.mp3', (route) => route.abort());
  await page.goto('/time-post-office');
  await page.locator('.letter-card').click();
  const experience = page.locator('.experience');
  await expect(experience).toHaveAttribute('data-phase', 'reveal', { timeout: 12_000 });
  await expect(page.getByRole('button', { name: 'Chạm để nghe lời dẫn' })).toBeVisible({ timeout: 5_000 });
  await page.getByRole('button', { name: 'Chuyển sang bước phóng gần' }).click();
  await expect(experience).toHaveAttribute('data-phase', 'zoom');
});

test('a failed letter fetch can be retried', async ({ page }) => {
  let attempts = 0;
  await page.route('**/content/time-post-office-letter-001.md', async (route) => {
    attempts += 1;
    if (attempts === 1) await route.abort();
    else await route.continue();
  });
  await page.goto('/time-post-office');
  await expect(page.getByRole('alert')).toContainText('Chưa tải được bức thư');
  await page.getByRole('button', { name: 'Thử tải lại' }).click();
  await expect(page.locator('.letter-card')).toBeVisible();
  expect(attempts).toBe(2);
});

test('post office fits mobile and desktop widths without horizontal overflow', async ({ page }) => {
  for (const width of [320, 375, 390, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/time-post-office');
    await expect(page.getByRole('heading', { name: 'Bưu điện xuyên thời gian' })).toBeVisible();
    const letterCard = page.locator('.letter-card');
    await expect(letterCard).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    const box = await letterCard.boundingBox();
    expect(box).not.toBeNull();
    expect(Math.min(box!.width, box!.height)).toBeGreaterThanOrEqual(44);
  }
});
