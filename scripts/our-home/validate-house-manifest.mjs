#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const expectedRooms = ['entrance', 'living', 'kitchen', 'study', 'bedroom', 'balcony'];
const requiredMainLights = ['ENT-L01', 'ENT-L02', 'ENT-L03', 'LIV-L01', 'LIV-L02', 'KIT-L01', 'STU-L01', 'BED-L01', 'BAL-L01'];
const requiredHeroIds = [
  'entrance.roof', 'entrance.chimney', 'entrance.front-door', 'entrance.left-window', 'entrance.right-window', 'entrance.porch-sconce', 'entrance.nameplate', 'entrance.mailbox', 'entrance.porch', 'entrance.front-steps',
  'living.sofa', 'living.armchair', 'living.coffee-table', 'living.record-player', 'living.wall-art-01', 'living.wall-art-02', 'living.wall-art-03', 'living.wall-art-04', 'living.wall-art-05', 'living.floor-lamp', 'living.console-lamp', 'living.rug',
  'kitchen.window', 'kitchen.sink', 'kitchen.faucet', 'kitchen.counter-left', 'kitchen.stove', 'kitchen.range-hood', 'kitchen.fridge', 'kitchen.pendant', 'kitchen.table', 'kitchen.chair-01', 'kitchen.chair-02', 'kitchen.striped-rug',
  'study.window', 'study.desk', 'study.desk-chair', 'study.open-notebook', 'study.corkboard', 'study.corkboard-note-01', 'study.corkboard-note-02', 'study.corkboard-note-03', 'study.corkboard-note-04', 'study.corkboard-note-05', 'study.desk-lamp', 'study.left-art', 'study.right-art', 'study.pouf',
  'bedroom.bed-frame', 'bedroom.mattress', 'bedroom.pillow-01', 'bedroom.pillow-02', 'bedroom.pillow-03', 'bedroom.pillow-04', 'bedroom.pillow-flower', 'bedroom.dresser', 'bedroom.memory-box', 'bedroom.nightstand', 'bedroom.night-lamp', 'bedroom.window', 'bedroom.macrame', 'bedroom.pouf',
  'balcony.left-wall', 'balcony.rail-front', 'balcony.rail-right', 'balcony.chair', 'balcony.table', 'balcony.clock-vietnam', 'balcony.clock-japan', 'balcony.lantern', 'balcony.fairy-bulb-01', 'balcony.fairy-bulb-02', 'balcony.fairy-bulb-03', 'balcony.fairy-bulb-04', 'balcony.fairy-bulb-05', 'balcony.rail-planter', 'balcony.rug', 'balcony.crescent'
];

const failures = [];
const check = (condition, message) => { if (!condition) failures.push(message); };
const json = async (path) => JSON.parse(await readFile(resolve(root, path), 'utf8'));
const exists = async (path) => stat(resolve(root, path)).then(() => true, () => false);

const regions = await json('docs/our-home-v2/reference-regions.json');
const manifest = await json('docs/our-home-v2/object-manifest.json');
const lights = await json('docs/our-home-v2/light-manifest.json');
const imageMetadata = await json('docs/our-home-v2/source-image-metadata.json');

check(regions.rooms.map((room) => room.id).join(',') === expectedRooms.join(','), `reference regions must contain exactly ${expectedRooms.join(', ')}`);
check(imageMetadata.sourceImages.length === 6, 'source metadata must contain six reference images');
check(manifest.sourceImages.length === 6, 'object manifest must contain six source image hashes');
check(manifest.assets.length === regions.rooms.reduce((sum, room) => sum + room.inventory.length, 0), 'generated asset count must match the full reference inventory');

const assetIds = new Set();
const assetsById = new Map();
for (const asset of manifest.assets) {
  check(!assetIds.has(asset.id), `duplicate object ID: ${asset.id}`);
  assetIds.add(asset.id);
  assetsById.set(asset.id, asset);
  check(expectedRooms.includes(asset.room), `${asset.id}: unknown room ${asset.room}`);
  check(['observed', 'estimated', 'uncertain'].includes(asset.quantityConfidence), `${asset.id}: invalid count evidence ${asset.quantityConfidence}`);
  check(Number.isInteger(asset.visibleCount) && asset.visibleCount > 0, `${asset.id}: visibleCount must be a positive integer`);
  check(Array.isArray(asset.referenceBbox) && asset.referenceBbox.length === 4, `${asset.id}: missing reference bbox`);
  if (Array.isArray(asset.referenceBbox) && asset.referenceBbox.length === 4) {
    const [left, top, right, bottom] = asset.referenceBbox;
    check(Number.isFinite(left) && Number.isFinite(top) && Number.isFinite(right) && Number.isFinite(bottom), `${asset.id}: bbox must be numeric`);
    check(left >= 0 && top >= 0 && right <= 1024 && bottom <= 1024 && left < right && top < bottom, `${asset.id}: bbox is outside 0..1024`);
  }
  check(typeof asset.detailRequirements === 'string' && asset.detailRequirements.trim().length >= 12, `${asset.id}: missing detail requirements/evidence note`);
  check(typeof asset.baseColor === 'string' && asset.baseColor.trim().length >= 3, `${asset.id}: missing base-color direction`);
  check(Array.isArray(asset.materialLayers) && asset.materialLayers.length > 0, `${asset.id}: missing material layers`);
  check(asset.referenceCameraVisible === true, `${asset.id}: referenceCameraVisible must be true for this visible-source inventory`);
  check(asset.worldTransform?.status === 'to_calibrate', `${asset.id}: physical transforms must remain to-calibrate before 3D approval`);
  check(asset.qaStatus === 'source-reviewed', `${asset.id}: source review status is missing`);
  check(await exists(asset.qaCrop), `${asset.id}: crop missing at ${asset.qaCrop}`);
}

const configAssetIds = new Set();
for (const room of regions.rooms) {
  const referencePath = room.sourcePath ?? `public/our-home/rooms/${room.referenceFile}`;
  check(await exists(referencePath), `${room.id}: missing reference file ${referencePath}`);
  for (const row of room.inventory) {
    const [id, , bbox] = row;
    configAssetIds.add(id);
    const asset = assetsById.get(id);
    check(Boolean(asset), `${id}: source inventory entry has no generated asset record`);
    if (asset) {
      check(asset.room === room.id, `${id}: room differs between source regions and object manifest`);
      check(asset.referenceFile === referencePath, `${id}: reference path differs from its room source`);
      check(JSON.stringify(asset.referenceBbox) === JSON.stringify(bbox), `${id}: bbox differs from source region config`);
    }
  }
}
check(configAssetIds.size === assetIds.size && [...configAssetIds].every((id) => assetIds.has(id)), 'source region IDs and generated object IDs must match exactly');

for (const id of requiredHeroIds) check(assetIds.has(id), `missing hero object bbox: ${id}`);

const hotspotIds = new Set();
for (const hotspot of manifest.hotspotContract) {
  check(!hotspotIds.has(hotspot.hotspotId), `duplicate hotspot ID in manifest: ${hotspot.hotspotId}`);
  hotspotIds.add(hotspot.hotspotId);
  const asset = assetsById.get(hotspot.assetId);
  check(Boolean(asset), `${hotspot.hotspotId}: mapped asset ${hotspot.assetId} does not exist`);
  check(asset?.interactiveHotspot?.hotspotId === hotspot.hotspotId, `${hotspot.hotspotId}: mapped object does not declare its interaction ID`);
}
check(hotspotIds.size === 18, `expected 18 mapped hotspot actions, got ${hotspotIds.size}`);

const roomMapSource = await readFile(resolve(root, 'src/app/features/our-home/content/room-map.content.ts'), 'utf8');
const sourceHotspots = readRoomHotspots(roomMapSource);
const manifestHotspots = manifest.hotspotContract.map(({ room, hotspotId, action, payloadId = null }) => ({ room, hotspotId, action, payloadId })).sort(compareHotspots);
check(sourceHotspots.length === 18, `room-map source must expose 18 hotspot actions, got ${sourceHotspots.length}`);
check(JSON.stringify(sourceHotspots.sort(compareHotspots)) === JSON.stringify(manifestHotspots), 'manifest hotspot room/action/payload mapping differs from room-map.content.ts');

const mainLights = lights.sources.filter((light) => light.mainFixture).map((light) => light.id).sort();
check(lights.mainFixtureCount === 9, `expected exactly 9 main fixtures, got ${lights.mainFixtureCount}`);
check(JSON.stringify(mainLights) === JSON.stringify([...requiredMainLights].sort()), 'main fixture roster differs from required IDs');
const lightIds = new Set();
for (const light of lights.sources) {
  check(!lightIds.has(light.id), `duplicate light/environment ID: ${light.id}`);
  lightIds.add(light.id);
  check(expectedRooms.includes(light.room), `${light.id}: unknown room ${light.room}`);
  check(['observed', 'estimated', 'uncertain'].includes(light.confidence), `${light.id}: invalid evidence confidence`);
  check(light.approxKelvinIsArtDirectionEstimate === true, `${light.id}: Kelvin must be marked as an art-direction estimate`);
  check(light.maskCoordinateSpace === 'padded-light-region-crop', `${light.id}: mask coordinate space is undocumented`);
  for (const [name, path] of Object.entries(light.artifacts ?? {})) check(await exists(path), `${light.id}: missing ${name} artifact at ${path}`);
  check(light.manualQA?.includes('approximate') && light.manualQA.includes('physically extracted light pass'), `${light.id}: approximate mask limitation is not stated`);
  check(manifest.assets.some((asset) => asset.lightingInteraction?.sourceId === light.id), `${light.id}: no object-manifest item references this source`);
  for (const [label, bbox] of [['roi', light.roiPixelBbox], ['emissive', light.emissivePixelBbox], ['falloff', light.falloffPixelBbox]]) {
    check(Array.isArray(bbox) && bbox.length === 4 && bbox[0] >= 0 && bbox[1] >= 0 && bbox[2] <= 1024 && bbox[3] <= 1024 && bbox[0] < bbox[2] && bbox[1] < bbox[3], `${light.id}: invalid ${label} bbox`);
  }
  const maskMetadata = await sharp(resolve(root, light.artifacts.emissiveMask)).metadata();
  const falloffMetadata = await sharp(resolve(root, light.artifacts.falloffGuide)).metadata();
  const overlayMetadata = await sharp(resolve(root, light.artifacts.maskOverlay)).metadata();
  check(maskMetadata.width === falloffMetadata.width && maskMetadata.height === falloffMetadata.height, `${light.id}: mask and falloff guide dimensions differ`);
  check(maskMetadata.width === overlayMetadata.width && maskMetadata.height === overlayMetadata.height, `${light.id}: overlay and mask dimensions differ`);
}
check(lightIds.size === 17, `expected 17 fixture, decorative and environment records, got ${lightIds.size}`);

const connectedHousePath = resolve(root, 'public/our-home/models/connected-house.glb');
const editableHousePath = resolve(root, 'assets/our-home/connected-house.blend');
check(await exists(connectedHousePath), 'runtime connected-house.glb is missing');
check(await exists(editableHousePath), 'editable Blender source connected-house.blend is missing');
for (const filename of ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js']) {
  check(await exists(resolve(root, 'public/our-home/draco', filename)), `local Draco decoder file is missing: ${filename}`);
}
if (await exists(connectedHousePath)) {
  const glb = await readFile(connectedHousePath);
  check(glb.toString('ascii', 0, 4) === 'glTF', 'connected house must be a binary glTF (GLB)');
  check(glb.readUInt32LE(4) === 2, 'connected house GLB must use glTF 2.0');
  check(glb.readUInt32LE(8) === glb.length, 'connected house GLB header length differs from the file');
  const jsonLength = glb.readUInt32LE(12);
  check(glb.readUInt32LE(16) === 0x4e4f534a, 'connected house first GLB chunk must be JSON');
  if (jsonLength > 0 && 20 + jsonLength <= glb.length) {
    let model;
    try { model = JSON.parse(glb.toString('utf8', 20, 20 + jsonLength)); }
    catch { check(false, 'connected house GLB JSON chunk is invalid'); }
    if (model) {
      const names = model.nodes.map((node) => node.name).filter(Boolean);
      const nameSet = new Set(names);
      const expectedNodeNames = [
        'HUNG_QUYNH_CONNECTED_HOUSE', 'house-structure', 'house-roof',
        ...expectedRooms.map((room) => `zone-${room}`),
        ...manifest.assets.map((asset) => `asset:${asset.id}`),
        ...requiredMainLights.map((fixture) => `render-light:${fixture}`),
        ...manifest.hotspotContract.map(({ room, hotspotId }) => `hotspot-anchor:${room}:${hotspotId}`)
      ];
      for (const name of expectedNodeNames) check(nameSet.has(name), `connected house GLB is missing node ${name}`);
      const nodesByName = new Map();
      for (const [index, node] of model.nodes.entries()) {
        if (!node.name) continue;
        const matches = nodesByName.get(node.name) ?? [];
        matches.push(index);
        nodesByName.set(node.name, matches);
      }
      const containsMesh = (nodeIndex, visited = new Set()) => {
        if (visited.has(nodeIndex)) return false;
        visited.add(nodeIndex);
        const node = model.nodes[nodeIndex];
        if (Number.isInteger(node?.mesh)) return true;
        return (node?.children ?? []).some((childIndex) => containsMesh(childIndex, visited));
      };
      for (const asset of manifest.assets) {
        const matches = nodesByName.get(`asset:${asset.id}`) ?? [];
        check(matches.length > 0, `connected house is missing asset node asset:${asset.id}`);
        const represented = matches.some((index) => model.nodes[index].extras?.representedByStructure === true);
        const detailed = matches.some((index) => {
          const node = model.nodes[index];
          return ['bespoke-authored', 'reference-shaped-detail'].includes(node.extras?.modelingTier)
            && containsMesh(index);
        });
        check(represented || detailed, `asset ${asset.id} must have visible mesh geometry or an explicit shared-structure mapping`);
      }
      check(names.filter((name) => name === 'HUNG_QUYNH_CONNECTED_HOUSE').length === 1, 'GLB must contain exactly one connected-house root');
      check(model.scenes?.[model.scene ?? 0]?.nodes?.length === 1, 'GLB scene must have exactly one top-level house root');
      check((model.extensionsUsed ?? []).includes('KHR_lights_punctual'), 'GLB must export interactive room point lights');
      check((model.extensions?.KHR_lights_punctual?.lights ?? []).length === requiredMainLights.length, 'GLB must contain exactly nine exported main lights');
      check((model.extensionsUsed ?? []).includes('KHR_draco_mesh_compression'), 'GLB meshes must use Draco compression');
      check(!model.nodes.some((node) => /^Reference Camera/.test(node.name ?? '')), 'render-only Blender cameras must not be exported');
    }
  }
}

for (const source of imageMetadata.sourceImages) {
  check(expectedRooms.includes(source.room), `${source.room}: unknown room in source metadata`);
  check(source.width === 1024 && source.height === 1024, `${source.room}: source must be 1024x1024`);
  check(source.format === 'webp' && source.colorSpace === 'srgb', `${source.room}: source format/color space differs from the documented contract`);
  const regionRoom = regions.rooms.find((room) => room.id === source.room);
  check(source.referenceFile === (regionRoom?.sourcePath ?? `public/our-home/rooms/${regionRoom?.referenceFile}`), `${source.room}: source metadata path differs from its room source`);
  const buffer = await readFile(resolve(root, source.referenceFile));
  check(createHash('sha256').update(buffer).digest('hex') === source.sha256, `${source.room}: source file hash changed since extraction`);
  const manifestSource = manifest.sourceImages.find((entry) => entry.room === source.room);
  check(manifestSource?.sha256 === source.sha256, `${source.room}: object manifest source hash is stale`);
  check(await exists(`docs/our-home-v2/screenshots/contact-sheets/${source.room}-reference-contact-sheet.webp`), `${source.room}: contact sheet is missing`);
}

check(regions.cropPaddingPx >= 24 && regions.cropPaddingPx <= 48, 'crop padding must stay within 24..48px');
check(Array.isArray(regions.openQuestions) && regions.openQuestions.length >= 5, 'documented uncertainties and grouping rationale are required');
for (const question of regions.openQuestions) check(question.status && question.note?.trim().length >= 20, `${question.id ?? 'open question'}: uncertainty needs a status and evidence note`);
check(!manifest.assets.some((asset) => /unknown/i.test(`${asset.assetType} ${asset.detailRequirements}`)), 'manifest contains unreasoned unknown object descriptions');

if (failures.length) {
  console.error(`House manifest validation failed with ${failures.length} issue(s):`);
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  const counts = Object.fromEntries(expectedRooms.map((room) => [room, manifest.assets.filter((asset) => asset.room === room).length]));
  console.log(`House manifest valid: ${manifest.assets.length} objects across ${expectedRooms.length} rooms (${JSON.stringify(counts)}), ${lights.sources.length} light/environment sources (${lights.mainFixtureCount} main fixtures), ${hotspotIds.size} mapped actions, ${imageMetadata.sourceImages.length} hashed references.`);
}

function readRoomHotspots(source) {
  const result = [];
  let room = null;
  let inHotspots = false;
  for (const line of source.split(/\r?\n/)) {
    const roomMatch = line.match(/^\s{4}id:\s*'([^']+)'/);
    if (roomMatch) room = roomMatch[1];
    if (/^\s{4}hotspots:\s*\[/.test(line)) {
      inHotspots = true;
      continue;
    }
    if (inHotspots && /^ {4}\]/.test(line)) {
      inHotspots = false;
      continue;
    }
    if (!inHotspots) continue;
    const id = line.match(/\bid:\s*'([^']+)'/)?.[1];
    if (!id) continue;
    result.push({
      room,
      hotspotId: id,
      action: line.match(/\baction:\s*'([^']+)'/)?.[1] ?? null,
      payloadId: line.match(/\bpayloadId:\s*'([^']+)'/)?.[1] ?? null
    });
  }
  return result;
}

function compareHotspots(first, second) {
  return `${first.room}.${first.hotspotId}.${first.action}.${first.payloadId ?? ''}`.localeCompare(`${second.room}.${second.hotspotId}.${second.action}.${second.payloadId ?? ''}`);
}
