import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { open, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import ts from 'typescript';

const root = resolve(import.meta.dirname, '..');
const expectedLetterHash = '7a3d15846f84080398baab89f3744ad15f5fa2a3d6b1811e5093425210285bbb';
const read = (relative) => readFile(resolve(root, relative), 'utf8');

async function importTypeScript(relativePath) {
  const source = await read(relativePath);
  const { outputText, diagnostics } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    reportDiagnostics: true
  });
  assert.deepEqual(diagnostics ?? [], [], `${relativePath} transpiles without diagnostics`);
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
}

test('20/10 event has one available card, one lazy route, and the exact garden CTA', async () => {
  const [hub, routes, page] = await Promise.all([
    importTypeScript('src/app/core/content/hub.content.ts'),
    read('src/app/app.routes.ts'),
    read('src/app/features/october-20/october-20.page.ts')
  ]);
  const octoberItems = hub.EVENT_ITEMS.filter((item) => item.id === 'october-20-2026' || item.route === '/october-20');
  assert.equal(octoberItems.length, 1, 'event ID and route do not create duplicate cards');
  assert.equal(octoberItems[0].route, '/october-20');
  assert.equal(octoberItems[0].status, 'available');
  assert.equal((routes.match(/path: 'october-20'/g) ?? []).length, 1, 'there is exactly one 20/10 route');
  assert.ok(routes.includes("loadComponent: () => import('./features/october-20/october-20.page')"));
  assert.match(page, /Xem khu vườn của chúng ta/);
  assert.doesNotMatch(page, /Bước vào khu vườn của chúng mình/);
});

test('the original long letter keeps its exact bytes and the Pages base path is relative', async () => {
  const letter = await readFile(resolve(root, 'public/content/october-20-letter.md'));
  assert.equal(createHash('sha256').update(letter).digest('hex'), expectedLetterHash);
  assert.equal(letter.byteLength, 11_004);
  assert.equal(letter.toString('utf8').split('\n').length - 1, 61);
  const source = await read('src/app/features/october-20/october-20.page.ts');
  assert.ok(source.includes("new URL('content/october-20-letter.md', this.document.baseURI)"));
  assert.doesNotMatch(source, /\[innerHTML\]|bypassSecurityTrustHtml/);
});

test('seven Vietnamese garden actions have unique stable IDs and concise messages', async () => {
  const [{ GARDEN_MESSAGES }, interactions] = await Promise.all([
    importTypeScript('src/app/features/october-20/content/garden-messages.ts'),
    read('src/app/features/october-20/scene/garden-interactions.ts')
  ]);
  const expectedIds = ['rose-red', 'rose-pink', 'bench', 'letter-box', 'lantern', 'bridge-water', 'butterfly'];
  const idsSource = interactions.match(/GARDEN_HOTSPOT_IDS\s*=\s*\[([\s\S]*?)\]/)?.[1] ?? '';
  const hotspotIds = [...idsSource.matchAll(/'([^']+)'/g)].map((match) => match[1]);
  assert.deepEqual(GARDEN_MESSAGES.map((message) => message.id), expectedIds);
  assert.deepEqual(hotspotIds, expectedIds);
  assert.equal(new Set(GARDEN_MESSAGES.map((message) => message.id)).size, 7);
  assert.ok(GARDEN_MESSAGES.every((message) => message.buttonLabel.length > 3 && message.message.length > 12));
  assert.equal(GARDEN_MESSAGES.find((message) => message.id === 'bench').message, 'Chiếc ghế nhỏ vẫn ở đây, chờ ngày hai đứa mình lại ngồi cạnh nhau ngắm vườn nhà.');
  assert.equal(GARDEN_MESSAGES.find((message) => message.id === 'bridge-water').message, 'Dù cách nhau ngàn dặm, thương nhớ vẫn tìm về nhau.');
});

test('seeded rose beds are repeatable, layered and leave the path and structures clear', async () => {
  const { createRoseLayout } = await importTypeScript('src/app/features/october-20/scene/rose-layout.ts');
  const desktop = createRoseLayout(452, 20_102_026);
  const repeated = createRoseLayout(452, 20_102_026);
  const alternate = createRoseLayout(452, 20_102_027);
  const mobile = createRoseLayout(166, 20_102_026);
  assert.equal(desktop.length, 452);
  assert.equal(mobile.length, 166);
  assert.deepEqual(desktop, repeated);
  assert.notDeepEqual(desktop, alternate);
  assert.equal(new Set(desktop.map(({ x, z }) => `${x.toFixed(5)}:${z.toFixed(5)}`)).size, desktop.length);
  assert.ok(desktop.every((plant) => plant.variant >= 0 && plant.variant <= 4 && plant.scale >= 0.76 && plant.scale < 1.14));
  assert.ok(desktop.every((plant) => !((plant.x - 3.65) ** 2 / 4 + (plant.z + 3.55) ** 2 / 2.4025 < 1)), 'pond stays free of rose plants');
  assert.ok(desktop.every((plant) => !(Math.abs(plant.x) < 0.84 && plant.z > 0.8)), 'the stone approach stays clear');
  for (let index = 0; index < desktop.length; index += 1) {
    for (let next = index + 1; next < desktop.length; next += 1) {
      const distance = Math.hypot(desktop[index].x - desktop[next].x, desktop[index].z - desktop[next].z);
      assert.ok(distance > 0.205, `rose bed spacing remains readable at ${index}/${next}`);
    }
  }
});

test('real roses use reusable petal, stem, leaf, LOD, and instanced picking geometry', async () => {
  const source = await read('src/app/features/october-20/scene/rose-model.ts');
  assert.match(source, /makePetalGeometry/);
  assert.match(source, /makeLeafGeometry/);
  assert.match(source, /new InstancedMesh\(outerPetal/);
  assert.match(source, /rose-stems-instanced/);
  assert.match(source, /rose-leaves-instanced/);
  assert.match(source, /petals-lod-/);
  assert.match(source, /rose-red|rose-pink/);
  assert.match(await read('src/app/features/october-20/scene/garden-interactions.ts'), /setFromCamera\(this\.pointer, this\.camera\)/);
});

test('the garden has no heart frame or character models and keeps an accessible empty-bench hotspot', async () => {
  const [page, world, scene, controls, animations, messages] = await Promise.all([
    read('src/app/features/october-20/october-20.page.ts'),
    read('src/app/features/october-20/scene/rose-garden-world.ts'),
    read('src/app/features/october-20/components/rose-garden-scene.component.ts'),
    read('src/app/features/october-20/components/garden-controls.component.ts'),
    read('src/app/features/october-20/scene/garden-animations.ts'),
    read('src/app/features/october-20/content/garden-messages.ts')
  ]);
  assert.doesNotMatch(page + world + scene + controls, /heart-photo|heart-rose-gate|photoFallbackTexture|photoUrl|setPhoto|selectOurHomePhotos|Đổi ảnh kỷ niệm/);
  assert.doesNotMatch(controls, /dialog-memory-photo|nextPhoto|photosAvailable|photoSrc|photoAlt/);
  assert.doesNotMatch(page + world + scene + animations, /garden-couple|createGardenCouple|seated-guitarist|seated-singer|male-adult-\d+|female-adult-\d+|dreadnought-acoustic-guitar|guitarist|singer/);
  assert.match(world, /double-bench-picking-target/);
  assert.match(world, /addBench\(scene,/);
  assert.match(controls, /@for \(message of gardenMessages; track message\.id\)/);
  assert.match(controls, /class="hotspot-button"/);
  assert.match(messages, /buttonLabel: 'Chiếc ghế đôi'/);
  assert.match(messages, /title: 'Nơi mình ngồi cạnh nhau'/);
  assert.match(messages, /Chiếc ghế nhỏ vẫn ở đây/);
  assert.match(world, /textTexture\(\['Khu vườn tình yêu', 'của Hùng và Quỳnh'\]/);
  assert.match(animations, /world\.fauna\.update\(delta, elapsedSeconds\)/);
  assert.match(animations, /if \(reducedMotion\) return/);
  assert.match(world, /\[0\.25, 0\.6, 0\.11\]/);
  assert.match(world, /1\.18, -0\.015/);
  assert.match(scene, /this\.world\.fauna\.ready\.then/);
  assert.match(scene, /if \(!this\.ready\(\) \|\| this\.paused\(\)/);
  assert.match(scene, /setReducedMotion\(reduced\)/);
  assert.match(scene, /this\.paused\(\)/);
});

test('the garden bundles fauna but excludes character and guitar models', async () => {
  const models = [
    'public/october-20/models/sparrow-microsoft.glb',
    'public/october-20/models/quaternius-bamboo.glb'
  ];
  for (const path of models) {
    const bytes = await readFile(resolve(root, path));
    assert.equal(bytes.toString('ascii', 0, 4), 'glTF', `${path} is a valid local GLB`);
    assert.equal(bytes.readUInt32LE(4), 2, `${path} is glTF 2.0`);
    assert.equal(bytes.byteLength, bytes.readUInt32LE(8), `${path} has a complete GLB header`);
  }
  for (const name of ['male-adult-02.glb', 'male-adult-09.glb', 'male-adult-11.glb', 'male-adult-20.glb', 'female-adult-05.glb', 'female-adult-08.glb', 'dreadnought-acoustic-guitar.glb']) {
    await assert.rejects(readFile(resolve(root, 'public/october-20/models', name)), { code: 'ENOENT' });
  }
  const license = await read('public/october-20/models/LICENSE-MIT.txt');
  const credits = await read('public/october-20/models/ASSET_CREDITS.md');
  assert.match(license, /Copyright \(c\) 2020 Microsoft/);
  assert.match(license, /Permission is hereby granted, free of charge/);
  assert.doesNotMatch(credits, /male-adult|female-adult|dreadnought-acoustic-guitar/);
  assert.match(credits, /sparrow-microsoft\.glb/);
  assert.match(credits, /butterfly-rukh3d\.gltf/);
  assert.match(credits, /CC BY 4\.0/);
  assert.match(credits, /CC0/);
  assert.match(credits, /quaternius-bamboo\.glb/);
  assert.match(credits, /Buildings Pack/);
  assert.match(credits, /Rose model by jeremy/);
  assert.doesNotMatch(credits, /https:\/\/models\.codelove\.in\/models.*runtime/i);
  const butterfly = JSON.parse(await read('public/october-20/models/butterfly-rukh3d.gltf'));
  assert.ok(butterfly.animations.some((animation) => animation.name === 'metarig|3'));
});

test('licensed garden fauna load into visible reduced-motion starting positions', async () => {
  const fauna = await read('src/app/features/october-20/scene/garden-fauna.ts');
  assert.match(fauna, /GARDEN_BUTTERFLY_STARTS/);
  assert.match(fauna, /GARDEN_SPARROW_STARTS/);
  assert.match(fauna, /root\.position\.set\(start\[0\], start\[1\], start\[2\]\)/);
  assert.match(fauna, /positionModel\(model, 0\.28\)/);
  assert.match(fauna, /positionModel\(model, 0\.4\)/);
  assert.match(fauna, /butterflyFlightPosition/);
  assert.match(fauna, /sparrowFlightPosition/);
  assert.match(fauna, /wingPower/);
  assert.match(fauna, /root\.name = `rukh3d-butterfly-/);
  assert.match(fauna, /root\.name = `microsoft-sparrow-/);
  assert.match(fauna, /quaternius-bamboo\.glb/);
  assert.match(fauna, /addBambooFoliage/);
  assert.match(fauna, /smoothAngle/);
});

test('the short garden message replaces the old exploration list', async () => {
  const controls = await read('src/app/features/october-20/components/garden-controls.component.ts');
  assert.match(controls, /ĐIỀU CHỒNG MONG ƯỚC/);
  assert.match(controls, /Chồng muốn chúng mình mãi bên nhau/);
  assert.match(controls, /xây cho vợ một khu vườn như thế này trong tương lai/);
  assert.doesNotMatch(controls, /Bảy góc nhỏ để khám phá/);
  assert.match(controls, /class="hotspot-menu"/);
  assert.match(controls, /class="hotspot-button"/);
});

test('garden music is packaged as a standalone M4A instead of a fragmented DASH stream', async () => {
  const file = await open(resolve(root, 'public/mp3/Music_20_10.m4a'), 'r');
  const header = Buffer.alloc(12);
  try {
    const { bytesRead } = await file.read(header, 0, header.length, 0);
    assert.equal(bytesRead, 12);
  } finally {
    await file.close();
  }
  assert.equal(header.toString('ascii', 4, 8), 'ftyp');
  assert.equal(header.toString('ascii', 8, 12), 'M4A ');
});

test('garden music includes a browser-compatible MP3 fallback with a complete duration', async () => {
  const file = await open(resolve(root, 'public/mp3/Music_20_10.mp3'), 'r');
  const header = Buffer.alloc(3);
  try {
    const { bytesRead } = await file.read(header, 0, header.length, 0);
    assert.equal(bytesRead, 3);
  } finally {
    await file.close();
  }
  assert.equal(header.toString('ascii'), 'ID3');
});

test('camera limits, reduced motion, focus, teardown, and no-build mode are wired', async () => {
  const [scene, page, controls] = await Promise.all([
    read('src/app/features/october-20/components/rose-garden-scene.component.ts'),
    read('src/app/features/october-20/october-20.page.ts'),
    read('src/app/features/october-20/components/garden-controls.component.ts')
  ]);
  assert.match(scene, /new OrthographicCamera/);
  assert.match(scene, /minPolarAngle = 0\.42/);
  assert.match(scene, /maxPolarAngle = 1\.18/);
  assert.match(scene, /minZoom = 0\.72/);
  assert.match(scene, /maxZoom = 3\.2/);
  assert.match(scene, /this\.initialZoom = 2\.8/);
  assert.match(scene, /initialCameraTarget = \{ x: 0, y: 1\.15, z: 0\.25 \}/);
  assert.match(scene, /ResizeObserver/);
  assert.match(scene, /renderer\?\.dispose\(\)/);
  assert.match(scene, /this\.scene\.clear\(\)/);
  assert.match(scene, /cancelAnimationFrame/);
  assert.match(page, /\[paused\]="letterVisible\(\)"/);
  assert.match(page, /prefers-reduced-motion: reduce/);
  assert.match(controls, /document:keydown/);
  assert.match(controls, /event\.key === 'Escape'/);
  assert.match(controls, /focusReturnTarget/);
  assert.match(scene, /resetView\(\)/);
  assert.match(scene, /showOverview\(\)/);
  assert.match(scene, /toggleLantern\(\)/);
  assert.doesNotMatch(scene + controls, /build-mode|delete-object|place-object/i);
});

test('WebGL fallback stays local and the garden uses the local audio track with playback controls', async () => {
  const [scene, page, controls] = await Promise.all([
    read('src/app/features/october-20/components/rose-garden-scene.component.ts'),
    read('src/app/features/october-20/october-20.page.ts'),
    read('src/app/features/october-20/components/garden-controls.component.ts')
  ]);
  for (const artwork of ['01-sky.svg', '02-village.svg', '03-rice.svg', '04-river.svg', '05-foreground.svg']) assert.ok(scene.includes(`october-20/${artwork}`));
  assert.match(scene, /showFallback\(\)/);
  assert.match(page, /sceneFallback\.set\(true\)/);
  assert.match(page, /new URL\('mp3\/Music_20_10\.m4a', this\.document\.baseURI\)/);
  assert.match(page, /new URL\('mp3\/Music_20_10\.mp3', this\.document\.baseURI\)/);
  assert.match(page, /<audio #gardenAudio preload="none" loop hidden/);
  assert.match(page, /<source \[src\]="musicUrl" type='audio\/mp4; codecs="mp4a\.40\.2"'>/);
  assert.match(page, /<source \[src\]="musicFallbackUrl" type="audio\/mpeg">/);
  assert.match(page, /this\.playGardenMusic\(\)/);
  assert.match(page, /player\.play\(\)/);
  assert.match(page, /\(play\)="onGardenAudioPlay\(\)"/);
  assert.match(page, /\(playing\)="onGardenAudioPlaying\(\)"/);
  assert.match(page, /\(error\)="onGardenAudioError\(\)"/);
  assert.match(page, /NotAllowedError/);
  assert.match(page, /mediaErrorCode/);
  assert.match(page, /currentSrc/);
  assert.match(page, /player\.pause\(\)/);
  assert.match(page, /player\.removeAttribute\('src'\)/);
  assert.match(controls, /musicToggle\.emit\(\)/);
  assert.match(controls, /Đang phát nhạc khu vườn/);
  assert.match(controls, /Nhạc chưa phát được/);
  assert.doesNotMatch(page + controls, /youtube|<iframe/i);
});
