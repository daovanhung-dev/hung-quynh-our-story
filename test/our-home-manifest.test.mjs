import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const readJson = async (path) => JSON.parse(await readFile(resolve(root, path), 'utf8'));

test('Our Home reference manifest covers six unchanged 1024px WebP sources, including the archived entrance source', async () => {
  const [regions, manifest, metadata] = await Promise.all([
    readJson('docs/our-home-v2/reference-regions.json'),
    readJson('docs/our-home-v2/object-manifest.json'),
    readJson('docs/our-home-v2/source-image-metadata.json')
  ]);
  const rooms = ['entrance', 'living', 'kitchen', 'study', 'bedroom', 'balcony'];
  assert.deepEqual(regions.rooms.map((room) => room.id), rooms);
  assert.deepEqual(metadata.sourceImages.map((source) => source.room), rooms);
  assert.deepEqual(manifest.sourceImages.map((source) => source.room), rooms);
  assert.equal(regions.rooms.find((room) => room.id === 'entrance')?.sourcePath, 'assets/our-home/reference-images/entrance-isometric.webp');
  assert.equal(metadata.sourceImages.find((source) => source.room === 'entrance')?.referenceFile, 'assets/our-home/reference-images/entrance-isometric.webp');
  assert.equal(manifest.sourceImages.find((source) => source.room === 'entrance')?.referenceFile, 'assets/our-home/reference-images/entrance-isometric.webp');
  for (const source of metadata.sourceImages) {
    assert.equal(source.width, 1024);
    assert.equal(source.height, 1024);
    assert.equal(source.format, 'webp');
    assert.equal(source.colorSpace, 'srgb');
    assert.match(source.sha256, /^[a-f0-9]{64}$/);
  }
  assert.equal(new Set(manifest.assets.map((asset) => asset.id)).size, manifest.assets.length);
  assert.equal(manifest.assets.length, regions.rooms.reduce((sum, room) => sum + room.inventory.length, 0));
});

test('hero objects have reviewed source bboxes and all 18 room actions map to assets', async () => {
  const manifest = await readJson('docs/our-home-v2/object-manifest.json');
  const assets = new Map(manifest.assets.map((asset) => [asset.id, asset]));
  const heroIds = [
    'entrance.front-door', 'entrance.roof', 'entrance.mailbox', 'living.sofa', 'living.record-player', 'living.wall-art-05',
    'kitchen.sink', 'kitchen.stove', 'kitchen.fridge', 'study.desk', 'study.open-notebook', 'study.corkboard',
    'bedroom.bed-frame', 'bedroom.memory-box', 'bedroom.night-lamp', 'balcony.chair', 'balcony.clock-vietnam', 'balcony.clock-japan'
  ];
  for (const id of heroIds) {
    const asset = assets.get(id);
    assert.ok(asset, `${id} should be in the object manifest`);
    assert.equal(asset.referenceCameraVisible, true);
    assert.equal(asset.qaStatus, 'source-reviewed');
    assert.equal(asset.referenceBbox.length, 4);
    assert.ok(asset.referenceBbox[0] >= 0 && asset.referenceBbox[1] >= 0);
    assert.ok(asset.referenceBbox[2] <= 1024 && asset.referenceBbox[3] <= 1024);
  }
  assert.equal(manifest.hotspotContract.length, 18);
  assert.equal(new Set(manifest.hotspotContract.map((item) => item.hotspotId)).size, 18);
  for (const hotspot of manifest.hotspotContract) assert.equal(assets.get(hotspot.assetId)?.interactiveHotspot?.hotspotId, hotspot.hotspotId);
});

test('lighting evidence separates nine house fixtures from decorative and environmental sources', async () => {
  const manifest = await readJson('docs/our-home-v2/light-manifest.json');
  assert.equal(manifest.mainFixtureCount, 9);
  assert.equal(manifest.sources.filter((source) => source.mainFixture).length, 9);
  assert.ok(manifest.sources.some((source) => source.kind === 'decorative'));
  assert.ok(manifest.sources.some((source) => source.kind === 'environment'));
  assert.ok(manifest.sources.every((source) => source.approxKelvinIsArtDirectionEstimate));
  assert.ok(manifest.sources.every((source) => source.artifacts.emissiveMask && source.artifacts.falloffGuide && source.artifacts.maskOverlay));
  assert.ok(manifest.evidenceLimit.includes('baked'));
});
