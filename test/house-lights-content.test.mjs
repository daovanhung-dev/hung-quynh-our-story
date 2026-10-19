import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import ts from 'typescript';

const contentPath = new URL('../src/app/features/our-home/content/house-lights.content.ts', import.meta.url);
const contentSource = await readFile(contentPath, 'utf8');
const compiledContent = ts.transpileModule(contentSource, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 }
}).outputText;
const content = await import(`data:text/javascript;base64,${Buffer.from(compiledContent).toString('base64')}`);
const manifest = JSON.parse(await readFile(new URL('../docs/our-home-v2/light-manifest.json', import.meta.url), 'utf8'));

test('runtime main fixture roster matches the audited reference light manifest', () => {
  const audited = manifest.sources
    .filter((source) => source.kind === 'fixture')
    .map((source) => ({ id: source.id, room: source.room }))
    .sort((first, second) => first.id.localeCompare(second.id));
  const runtime = content.HOUSE_MAIN_FIXTURES
    .map(({ id, room }) => ({ id, room }))
    .sort((first, second) => first.id.localeCompare(second.id));

  assert.equal(manifest.mainFixtureCount, 9);
  assert.deepEqual(runtime, audited);
});

test('only the two user-facing room lamp actions target individual main fixtures', () => {
  assert.deepEqual(content.INTERACTIVE_FIXTURE_BY_ROOM, {
    study: 'STU-L01',
    bedroom: 'BED-L01'
  });
  for (const fixtureId of Object.values(content.INTERACTIVE_FIXTURE_BY_ROOM)) {
    assert.ok(content.HOUSE_MAIN_FIXTURES.some((fixture) => fixture.id === fixtureId));
  }
});
