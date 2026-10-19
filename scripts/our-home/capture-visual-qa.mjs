import { mkdir, readFile } from 'node:fs/promises';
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
const lightManifest = JSON.parse(await readFile(join(repoRoot, 'docs/our-home-v2/light-manifest.json'), 'utf8'));
const mainFixtures = lightManifest.sources.filter((source) => source.kind === 'fixture');
if (mainFixtures.length !== lightManifest.mainFixtureCount) {
  throw new Error(`Expected ${lightManifest.mainFixtureCount} audited main fixtures, found ${mainFixtures.length}.`);
}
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
  await desktop.getByRole('heading', { name: /Ngôi nhà nhỏ/i }).waitFor({ state: 'visible', timeout: 15_000 });
  const skipWelcome = desktop.getByRole('button', { name: 'Bỏ qua lời chào' });
  if (await skipWelcome.isVisible().catch(() => false)) {
    await skipWelcome.click();
    await desktop.locator('.welcome-card').waitFor({ state: 'hidden' });
  }
  await desktop.locator('.scene-stage[data-render-status="ready"]').waitFor({ timeout: 30_000 });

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
    await desktop.locator('.scene-stage[data-render-status="ready"]').waitFor({ timeout: 30_000 });
    await desktop.evaluate(() => document.querySelector('.view-button[aria-label="Đưa phòng về góc ảnh gốc"]')?.click());
    await desktop.waitForTimeout(720);
    if (room.id === 'living' || room.id === 'bedroom') {
      await desktop.waitForFunction((roomId) => {
        const component = window.ng?.getComponent(document.querySelector('app-house-scene'));
        let textureLoaded = false;
        component?.house?.root?.traverse((object) => {
          if (!object.isMesh) return;
          const materials = Array.isArray(object.material) ? object.material : [object.material];
          for (const material of materials) {
            const colorImage = material.map?.image;
            const heightImage = material.bumpMap?.image;
            if (roomId === 'living' && object.name.includes('woven patterned rug') && colorImage?.complete && colorImage.naturalWidth > 0 && colorImage.src.includes('rose-floral-rug.webp')) textureLoaded = true;
            if (roomId === 'bedroom' && object.name.includes('soft rose duvet')
              && colorImage?.complete && colorImage.naturalWidth > 0 && colorImage.src.includes('rose-quilted-duvet.webp')
              && heightImage?.complete && heightImage.naturalWidth > 0 && heightImage.src.includes('rose-quilted-duvet-height.webp')) textureLoaded = true;
          }
        });
        return textureLoaded;
      }, room.id, { timeout: 15_000 });
    }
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

  const registeredFixtures = await desktop.evaluate(() => {
    const component = window.ng?.getComponent(document.querySelector('app-house-scene'));
    return component?.house?.lights?.getFixtureIds() ?? [];
  });
  const auditedFixtureIds = mainFixtures.map((fixture) => fixture.id).sort();
  if (JSON.stringify([...registeredFixtures].sort()) !== JSON.stringify(auditedFixtureIds)) {
    throw new Error(`Runtime fixture registry mismatch. Audited: ${auditedFixtureIds.join(', ')}; runtime: ${registeredFixtures.join(', ')}.`);
  }

  const fixtureEffects = [];
  for (const room of rooms) {
    const roomFixtures = mainFixtures.filter((fixture) => fixture.room === room.id);
    if (!roomFixtures.length) continue;
    await desktop.locator(`[data-room-nav="${room.id}"]`).click();
    await desktop.waitForTimeout(720);
    await desktop.evaluate(() => document.querySelector('.view-button[aria-label="Đưa phòng về góc ảnh gốc"]')?.click());
    await desktop.waitForTimeout(720);
    for (const fixture of roomFixtures) {
      const setFixture = async (enabled) => desktop.evaluate(([fixtureId, nextState]) => {
        const component = window.ng?.getComponent(document.querySelector('app-house-scene'));
        const changed = component?.house?.lights?.setFixtureEnabled(fixtureId, nextState) ?? false;
        if (!changed) throw new Error(`Fixture ${fixtureId} could not be toggled.`);
        component.renderScene();
        return component.house.lights.isFixtureEnabled(fixtureId);
      }, [fixture.id, enabled]);
      if (await setFixture(true) !== true) throw new Error(`Fixture ${fixture.id} did not turn on.`);
      const onBuffer = await desktop.locator('.house-canvas').screenshot();
      if (await setFixture(false) !== false) throw new Error(`Fixture ${fixture.id} did not turn off.`);
      const offBuffer = await desktop.locator('.house-canvas').screenshot();
      const onRaw = await sharp(onBuffer).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const offRaw = await sharp(offBuffer).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      let changedPixels = 0;
      for (let index = 0; index < onRaw.data.length; index += onRaw.info.channels) {
        const difference = Math.abs(onRaw.data[index] - offRaw.data[index])
          + Math.abs(onRaw.data[index + 1] - offRaw.data[index + 1])
          + Math.abs(onRaw.data[index + 2] - offRaw.data[index + 2]);
        if (difference > 24) changedPixels += 1;
      }
      const changedRatio = changedPixels / (onRaw.info.width * onRaw.info.height);
      if (changedRatio < .0002) throw new Error(`Fixture ${fixture.id} changed only ${(changedRatio * 100).toFixed(3)}% of pixels.`);
      const fixtureName = fixture.id.toLowerCase();
      await sharp(onBuffer).webp({ quality: 86 }).toFile(join(lightingDirectory, `fixture-${fixtureName}-on.webp`));
      await sharp(offBuffer).webp({ quality: 86 }).toFile(join(lightingDirectory, `fixture-${fixtureName}-off.webp`));
      fixtureEffects.push({ id: fixture.id, changedPixelPercent: Number((changedRatio * 100).toFixed(3)) });
      if (await setFixture(true) !== true) throw new Error(`Fixture ${fixture.id} could not be restored after capture.`);
    }
  }
  const fixtureTileWidth = 320;
  const fixtureTileHeight = 320;
  const fixtureLabelHeight = 30;
  const fixtureContact = [];
  for (const [index, fixture] of mainFixtures.entries()) {
    const fixtureName = fixture.id.toLowerCase();
    const x = (index % 3) * fixtureTileWidth * 2;
    const y = Math.floor(index / 3) * (fixtureTileHeight + fixtureLabelHeight);
    const ratio = fixtureEffects.find((effect) => effect.id === fixture.id)?.changedPixelPercent ?? 0;
    for (const [side, offsetX] of [['on', 0], ['off', fixtureTileWidth]]) {
      const image = await sharp(join(lightingDirectory, `fixture-${fixtureName}-${side}.webp`))
        .resize(fixtureTileWidth, fixtureTileHeight).png().toBuffer();
      fixtureContact.push({ input: image, left: x + offsetX, top: y + fixtureLabelHeight });
    }
    const label = Buffer.from(`<svg width="${fixtureTileWidth * 2}" height="${fixtureLabelHeight}"><rect width="100%" height="100%" fill="#fff9ef"/><text x="12" y="21" font-family="Arial,sans-serif" font-size="16" font-weight="700" fill="#573a48">${fixture.id} · ON / OFF · ${ratio}% pixels changed</text></svg>`);
    fixtureContact.push({ input: label, left: x, top: y });
  }
  await sharp({
    create: {
      width: fixtureTileWidth * 6,
      height: (fixtureTileHeight + fixtureLabelHeight) * 3,
      channels: 3,
      background: '#fff9ef'
    }
  }).composite(fixtureContact).webp({ quality: 88 }).toFile(join(lightingDirectory, 'fixtures-on-off-contact-sheet.webp'));
  await cleanStyle.evaluate((style) => style.remove());
  await sizeStyle.evaluate((style) => style.remove());
  await desktop.close();

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  await mobile.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await mobile.getByRole('heading', { name: /Ngôi nhà nhỏ/i }).waitFor({ state: 'visible', timeout: 15_000 });
  const mobileSkip = mobile.getByRole('button', { name: 'Bỏ qua lời chào' });
  if (await mobileSkip.isVisible().catch(() => false)) {
    await mobileSkip.click();
    await mobile.locator('.welcome-card').waitFor({ state: 'hidden' });
  }
  await mobile.locator('.scene-stage[data-render-status="ready"]').waitFor({ timeout: 30_000 });
  await mobile.locator('[data-room-nav="living"]').click();
  await mobile.locator('.scene-stage[data-render-status="ready"]').waitFor({ timeout: 30_000 });
  await mobile.waitForTimeout(750);
  await mobile.locator('.scene-stage').screenshot({ path: join(mobileDirectory, 'mobile-390x844-living.png'), animations: 'disabled' });
  await mobile.setViewportSize({ width: 320, height: 780 });
  await mobile.waitForTimeout(350);
  await mobile.locator('.scene-stage').screenshot({ path: join(mobileDirectory, 'mobile-320x780-living.png'), animations: 'disabled' });
  await mobile.close();

  process.stdout.write(`Captured 6 room comparisons, 8 overview angles, 4 interaction lamp states, ${fixtureEffects.length} main-fixture on/off pairs and 2 mobile views under ${screenshotRoot}\n`);
  process.stdout.write(`Fixture changed-pixel ratios: ${fixtureEffects.map(({ id, changedPixelPercent }) => `${id}=${changedPixelPercent}%`).join(', ')}\n`);
} finally {
  await browser.close();
}
