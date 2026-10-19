import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const sourcePath = new URL('../src/app/features/our-home/content/house-layout.content.ts', import.meta.url);
const source = await readFile(sourcePath, 'utf8');
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.ESNext,
    target: ts.ScriptTarget.ES2022
  }
}).outputText;
const layoutUrl = `data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`;
const layout = await import(layoutUrl);

test('the six zones use the planned shared coordinate system and room dimensions', () => {
  assert.deepEqual(layout.HOUSE_ZONES.map((zone) => zone.id), [
    'entrance', 'study', 'living', 'kitchen', 'bedroom', 'balcony'
  ]);
  for (const zone of layout.HOUSE_ZONES.filter((entry) => entry.id !== 'entrance')) {
    assert.deepEqual(zone.size, [layout.HOUSE_CELL_WIDTH, layout.HOUSE_CELL_DEPTH]);
  }
  assert.deepEqual(layout.HOUSE_ZONES.find((zone) => zone.id === 'living').center, [0, 0, 2.5]);
  assert.deepEqual(layout.HOUSE_ZONES.find((zone) => zone.id === 'bedroom').center, [-6.4, 0, -2.5]);
  assert.deepEqual(layout.HOUSE_ZONES.find((zone) => zone.id === 'balcony').center, [0, 0, -2.5]);
});

test('all six traversable portals have one canonical wall owner and connect the full home', () => {
  const expected = ['entrance-living', 'study-living', 'living-kitchen', 'study-bedroom', 'bedroom-balcony', 'living-balcony'];
  assert.deepEqual(layout.HOUSE_PORTALS.map((portal) => portal.id), expected);
  const wallIds = layout.HOUSE_WALLS.map((wall) => wall.id);
  assert.equal(new Set(wallIds).size, wallIds.length);
  for (const portal of layout.HOUSE_PORTALS) {
    assert.ok(wallIds.includes(portal.wallId), `${portal.id} refers to a declared shared wall`);
    assert.equal(portal.traversable, true);
    assert.ok(portal.center - portal.width / 2 >= portal.wallRange[0]);
    assert.ok(portal.center + portal.width / 2 <= portal.wallRange[1]);
  }

  const rooms = layout.HOUSE_ZONES.map((zone) => zone.id);
  for (const roomId of rooms) {
    const path = layout.getHousePath('entrance', roomId);
    assert.ok(path, `entrance reaches ${roomId}`);
    assert.equal(path[0], 'entrance');
    assert.equal(path.at(-1), roomId);
  }
  assert.deepEqual(layout.getHousePath('entrance', 'kitchen'), ['entrance', 'living', 'kitchen']);
});

test('reference camera hides interior portal frames while preserving the cottage front door', () => {
  const frontDoor = layout.HOUSE_PORTALS.find((portal) => portal.id === 'entrance-living');
  const livingStudy = layout.HOUSE_PORTALS.find((portal) => portal.id === 'study-living');
  const livingBalcony = layout.HOUSE_PORTALS.find((portal) => portal.id === 'living-balcony');
  assert.ok(frontDoor && livingStudy && livingBalcony);
  assert.equal(layout.shouldShowPortalInHouseView('reference', 'living', livingStudy), true);
  assert.equal(layout.shouldShowPortalInHouseView('reference', 'living', livingBalcony), true);
  assert.equal(layout.shouldShowPortalInHouseView('reference', 'entrance', frontDoor), true);
  assert.equal(layout.shouldShowPortalInHouseView('focus', 'living', livingStudy), true);
  assert.equal(layout.shouldShowPortalInHouseView('overview', 'living', livingBalcony), true);
});

test('window openings refer to declared walls and stay inside the wall height', () => {
  const wallIds = new Set(layout.HOUSE_WALLS.map((wall) => wall.id));
  for (const opening of layout.HOUSE_WINDOW_OPENINGS) {
    const wall = layout.HOUSE_WALLS.find((entry) => entry.id === opening.wallId);
    assert.ok(wall, `${opening.id} has a wall owner`);
    assert.equal(opening.axis, wall.axis);
    assert.equal(opening.plane, wall.plane);
    assert.ok(opening.bottom >= 0 && opening.top <= layout.HOUSE_WALL_HEIGHT);
    assert.ok(opening.width > 0 && opening.top > opening.bottom);
  }
  assert.equal(wallIds.size, layout.HOUSE_WALLS.length);
});
