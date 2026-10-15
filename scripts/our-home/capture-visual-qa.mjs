import { mkdir } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import sharp from 'sharp';

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const screenshotRoot = join(repoRoot, 'docs/our-home-v2/screenshots');
const renderDirectory = join(screenshotRoot, 'render');
const compareDirectory = join(screenshotRoot, 'compare');
const overviewDirectory = join(screenshotRoot, 'overview');
const lightingDirectory = join(screenshotRoot, 'lighting');
const mobileDirectory = join(screenshotRoot, 'mobile');
const baseUrl = process.env.OUR_HOME_BASE_URL ?? 'http://localhost:4200/our-home/';
const rooms = [
  { id: 'entrance', name: 'Entrance' },
  { id: 'living', name: 'Living' },
  { id: 'kitchen', name: 'Kitchen' },
  { id: 'study', name: 'Study' },
  { id: 'bedroom', name: 'Bedroom' },
  { id: 'balcony', name: 'Balcony' }
];

for (const directory of [renderDirectory, compareDirectory, overviewDirectory, lightingDirectory, mobileDirectory]) {
  await mkdir(directory, { recursive: true });
}

const browser = await chromium.launch({ headless: true });
try {
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 1400 }, deviceScaleFactor: 1 });
  await desktop.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await desktop.locator('.scene-stage[data-render-status="ready"]').waitFor({ timeout: 30_000 });
  const skipWelcome = desktop.getByRole('button', { name: 'Bỏ qua lời chào' });
  if (await skipWelcome.isVisible().catch(() => false)) {
    await skipWelcome.click();
    await desktop.locator('.welcome-card').waitFor({ state: 'hidden' });
  }

  const sizeStyle = await desktop.addStyleTag({ content: `
    .our-home-page { width: 1380px !important; max-width: none !important; }
    .scene-shell, app-house-scene, .house-scene, .scene-stage { width: 1024px !important; max-width: none !important; }
    .scene-stage { aspect-ratio: 1 !important; }
  ` });
  await desktop.waitForTimeout(350);

  const cleanStyle = await desktop.addStyleTag({ content: `
    .scene-stage .view-controls, .scene-stage .scene-hotspots, .scene-stage .scene-wash, .scene-stage .scene-hint { display: none !important; }
  ` });
  await desktop.mouse.move(1380, 1300);

  const pairImages = [];
  for (const room of rooms) {
    await desktop.locator(`[data-room-nav="${room.id}"]`).click();
    await desktop.waitForTimeout(720);
    await desktop.evaluate(() => document.querySelector('.view-button[aria-label="Đưa phòng về góc ảnh gốc"]')?.click());
    await desktop.waitForTimeout(720);
    const renderPath = join(renderDirectory, `our-home-final-${room.id}.png`);
    await desktop.locator('.scene-stage').screenshot({ path: renderPath, animations: 'disabled', scale: 'css' });

    const sourcePath = join(repoRoot, 'public/our-home/rooms', `${room.id}-isometric.webp`);
    const source = await sharp(sourcePath).resize(1024, 1024).png().toBuffer();
    const render = await sharp(renderPath).resize(1024, 1024).png().toBuffer();
    const sideBySidePath = join(compareDirectory, `${room.id}-side-by-side.webp`);
    await sharp({ create: { width: 2048, height: 1024, channels: 3, background: '#f7f0e8' } })
      .composite([{ input: source, left: 0, top: 0 }, { input: render, left: 1024, top: 0 }])
      .webp({ quality: 90 }).toFile(sideBySidePath);
    const transparentRender = await sharp(render).ensureAlpha(.5).png().toBuffer();
    await sharp(source).composite([{ input: transparentRender, left: 0, top: 0 }])
      .webp({ quality: 88 }).toFile(join(compareDirectory, `${room.id}-overlay-50.webp`));
    pairImages.push({ room, path: sideBySidePath });
  }

  const tileWidth = 640;
  const tileHeight = 320;
  const labelHeight = 28;
  const contact = [];
  for (const [index, item] of pairImages.entries()) {
    const tile = await sharp(item.path).resize(tileWidth, tileHeight).png().toBuffer();
    const label = Buffer.from(`<svg width="${tileWidth}" height="${labelHeight}"><rect width="100%" height="100%" fill="#f7f0e8"/><text x="14" y="19" font-family="Arial,sans-serif" font-size="14" font-weight="700" fill="#573a48">${item.room.name.toUpperCase()} · SOURCE / CURRENT 3D</text></svg>`);
    const x = (index % 3) * tileWidth;
    const y = Math.floor(index / 3) * (tileHeight + labelHeight);
    contact.push({ input: label, left: x, top: y }, { input: tile, left: x, top: y + labelHeight });
  }
  await sharp({ create: { width: tileWidth * 3, height: (tileHeight + labelHeight) * 2, channels: 3, background: '#f7f0e8' } })
    .composite(contact).webp({ quality: 88 }).toFile(join(compareDirectory, 'reference-vs-3d-contact-sheet.webp'));

  await desktop.evaluate(() => document.querySelector('.mode-button[data-view-mode="overview"]')?.click());
  await desktop.waitForTimeout(720);
  for (let turn = 0; turn < 8; turn += 1) {
    const degrees = turn * 45;
    await desktop.locator('.scene-stage').screenshot({ path: join(overviewDirectory, `overview-${degrees}deg.png`), animations: 'disabled', scale: 'css' });
    await desktop.evaluate(() => document.querySelector('.view-button[aria-label="Xoay ngôi nhà sang phải 45 độ"]')?.click());
    await desktop.waitForTimeout(90);
  }

  for (const roomId of ['study', 'bedroom']) {
    await desktop.locator(`[data-room-nav="${roomId}"]`).click();
    await desktop.waitForTimeout(720);
    await desktop.evaluate(() => document.querySelector('.view-button[aria-label="Đưa phòng về góc ảnh gốc"]')?.click());
    await desktop.waitForTimeout(720);
    await desktop.locator('.scene-stage').screenshot({ path: join(lightingDirectory, `${roomId}-lamp-on.png`), animations: 'disabled', scale: 'css' });
    const lampId = roomId === 'study' ? 'desk-lamp' : 'night-lamp';
    await desktop.locator(`[data-hotspot-id="${lampId}"]`).click();
    await desktop.waitForTimeout(100);
    await desktop.locator('.scene-stage').screenshot({ path: join(lightingDirectory, `${roomId}-lamp-off.png`), animations: 'disabled', scale: 'css' });
    await desktop.keyboard.press('Escape');
  }
  await cleanStyle.evaluate((style) => style.remove());
  await sizeStyle.evaluate((style) => style.remove());
  await desktop.close();

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await mobile.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await mobile.locator('.scene-stage[data-render-status="ready"]').waitFor({ timeout: 30_000 });
  const mobileSkip = mobile.getByRole('button', { name: 'Bỏ qua lời chào' });
  if (await mobileSkip.isVisible().catch(() => false)) {
    await mobileSkip.click();
    await mobile.locator('.welcome-card').waitFor({ state: 'hidden' });
  }
  await mobile.locator('[data-room-nav="living"]').click();
  await mobile.waitForTimeout(750);
  await mobile.locator('.scene-stage').screenshot({ path: join(mobileDirectory, 'mobile-390x844-living.png'), animations: 'disabled' });
  await mobile.setViewportSize({ width: 320, height: 780 });
  await mobile.waitForTimeout(350);
  await mobile.locator('.scene-stage').screenshot({ path: join(mobileDirectory, 'mobile-320x780-living.png'), animations: 'disabled' });
  await mobile.close();

  process.stdout.write(`Captured 6 room comparisons, 8 overview angles, 4 lamp states and 2 mobile views under ${screenshotRoot}\n`);
} finally {
  await browser.close();
}
