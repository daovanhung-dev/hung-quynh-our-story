#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join, relative, resolve } from 'node:path';
import sharp from 'sharp';

const root = process.cwd();
const options = parseArgs(process.argv.slice(2));
const inputDirectory = resolve(root, options.input ?? 'public/our-home/rooms');
const regionsPath = resolve(root, options.regions ?? 'docs/our-home-v2/reference-regions.json');
const outputDirectory = resolve(root, options.output ?? 'docs/our-home-v2/screenshots/crops');
const manifestPath = resolve(root, options.manifest ?? 'docs/our-home-v2/object-manifest.json');
const lightsPath = resolve(root, options.lights ?? 'docs/our-home-v2/light-manifest.json');
const metadataPath = resolve(root, options.metadata ?? 'docs/our-home-v2/source-image-metadata.json');
const sheetsDirectory = resolve(dirname(outputDirectory), 'contact-sheets');
const config = JSON.parse(await readFile(regionsPath, 'utf8'));
const padding = clampInteger(config.cropPaddingPx ?? 32, 24, 48);

const sourceMetadata = [];
const assets = [];
const lightEvidence = [];
const regionsByRoom = new Map();
const hotspotByAssetId = new Map(config.hotspotContract.map((hotspot) => [hotspot.assetId, hotspot]));
const roomById = new Map(config.rooms.map((room) => [room.id, room]));

function sourcePathFor(room) {
  return room.sourcePath ? resolve(root, room.sourcePath) : join(inputDirectory, room.referenceFile);
}

for (const room of config.rooms) {
  const referencePath = sourcePathFor(room);
  const sourceBuffer = await readFile(referencePath);
  const metadata = await sharp(sourceBuffer).metadata();
  if (metadata.width !== config.sourceImageContract.width || metadata.height !== config.sourceImageContract.height) {
    throw new Error(`${room.id}: expected ${config.sourceImageContract.width}x${config.sourceImageContract.height}, got ${metadata.width}x${metadata.height}`);
  }
  if (metadata.format !== config.sourceImageContract.format || metadata.space !== config.sourceImageContract.colorSpace) {
    throw new Error(`${room.id}: expected ${config.sourceImageContract.format}/${config.sourceImageContract.colorSpace}, got ${metadata.format}/${metadata.space}`);
  }
  const sha256 = createHash('sha256').update(sourceBuffer).digest('hex');
  sourceMetadata.push({
    room: room.id,
    referenceFile: relative(root, referencePath),
    width: metadata.width,
    height: metadata.height,
    format: metadata.format,
    colorSpace: metadata.space,
    channels: metadata.channels,
    hasAlpha: metadata.hasAlpha,
    bytes: sourceBuffer.byteLength,
    sha256
  });

  const roomOutput = join(outputDirectory, room.id);
  await mkdir(roomOutput, { recursive: true });
  const roomRegions = [];

  for (const row of room.inventory) {
    const [id, label, bbox, assetType, visibleCount, quantityConfidence, material, detailRequirements, hotspotId = null, lightId = null] = row;
    validateBbox(bbox, metadata.width, metadata.height, `${room.id}.${id}`);
    const cropPath = join(roomOutput, `${slug(id)}.webp`);
    await cropRegion(referencePath, bbox, padding, cropPath);
    const asset = {
      id,
      room: room.id,
      referenceFile: relative(root, referencePath),
      referenceBbox: bbox,
      visibleCount,
      quantityConfidence,
      assetType,
      materialLayers: material.split(' and ').map((value) => value.trim()),
      baseColor: inferBaseColor(material),
      sizeEstimate: {
        basis: 'source-pixel-proportion-only',
        bboxWidthPx: bbox[2] - bbox[0],
        bboxHeightPx: bbox[3] - bbox[1],
        physicalScale: null
      },
      worldTransform: {
        status: 'to_calibrate',
        note: 'A single 2.5D reference does not determine physical dimensions or hidden geometry.'
      },
      detailRequirements,
      lightingInteraction: {
        sourceId: lightId,
        evidence: lightId ? 'source-region-recorded' : 'reference-lighting-is-baked-into-source',
        note: 'Do not treat the reference image as a physically measured lightmap.'
      },
      interactiveHotspot: hotspotId ? (hotspotByAssetId.get(id) ?? { id: hotspotId }) : (hotspotByAssetId.get(id) ?? null),
      referenceCameraVisible: true,
      occludedGeometry: 'inferred',
      evidence: quantityConfidence,
      qaStatus: 'source-reviewed',
      regionId: id,
      qaCrop: relative(root, cropPath).replaceAll('\\', '/')
    };
    assets.push(asset);
    roomRegions.push({ id, label, bbox, cropPath, kind: 'asset', caption: `${id} · ${label} · count ${visibleCount} (${quantityConfidence})` });
  }

  regionsByRoom.set(room.id, roomRegions);
}

for (const light of config.lightRegions) {
  const sourceRoom = roomById.get(light.room);
  if (!sourceRoom) throw new Error(`${light.id}: room ${light.room} is missing from reference regions.`);
  const referencePath = sourcePathFor(sourceRoom);
  const metadata = await sharp(referencePath).metadata();
  validateBbox(light.roi, metadata.width, metadata.height, `${light.id}.roi`);
  validateBbox(light.emissiveBbox, metadata.width, metadata.height, `${light.id}.emissiveBbox`);
  validateBbox(light.falloffBbox, metadata.width, metadata.height, `${light.id}.falloffBbox`);
  for (const [index, bbox] of (light.emissiveBboxes ?? []).entries()) validateBbox(bbox, metadata.width, metadata.height, `${light.id}.emissiveBboxes[${index}]`);
  const roomOutput = join(outputDirectory, light.room);
  const lightOutput = join(roomOutput, 'lights', slug(light.id));
  await mkdir(lightOutput, { recursive: true });

  const fixturePath = join(lightOutput, 'fixture-crop.webp');
  const regionPath = join(lightOutput, 'light-region-crop.webp');
  const fixtureBounds = await cropRegion(referencePath, light.emissiveBbox, padding, fixturePath);
  const regionBounds = await cropRegion(referencePath, light.roi, padding, regionPath);
  const maskPath = join(lightOutput, 'emissive-mask.png');
  const falloffPath = join(lightOutput, 'falloff-guide.png');
  const overlayPath = join(lightOutput, 'mask-overlay.webp');
  await renderApproximateMask(light, regionBounds, maskPath, false);
  await renderApproximateMask(light, regionBounds, falloffPath, true);
  await composeMaskOverlay(regionPath, maskPath, overlayPath);

  const palette = await measurePalette(referencePath, light, metadata);
  const palettePath = join(lightOutput, 'palette.json');
  const specPath = join(lightOutput, 'light-spec.json');
  const sourceType = light.kind === 'fixture' ? 'electric-fixture' : light.kind === 'environment' ? 'environmental-source' : 'decorative-emitter';
  const spec = {
    id: light.id,
    room: light.room,
    label: light.label,
    sourceType,
    referenceEvidence: light.confidence,
    localTransform: null,
    localTransformStatus: 'to_calibrate_after_unified_house_approval',
    suggestedEmitter: light.kind === 'environment' ? 'environment-or-emissive-mesh' : light.kind === 'decorative-cluster' ? 'emissive-instances-plus-one-or-two-cluster-lights' : 'point-or-small-area-light',
    sourceColorRgb: palette.sourceRGB,
    colorTemperatureEstimateKelvin: light.approxKelvin,
    intensity: null,
    attenuation: 'not measured from the baked reference; tune with reference-camera comparison',
    castShadows: light.mainFixture,
    meshEmissive: true,
    enabledByDefault: true,
    performanceTier: light.mainFixture ? 'hero' : light.kind === 'environment' ? 'environment' : 'decorative',
    sourcePixelCenter: light.center,
    confidenceNotes: light.notes
  };
  await writeFile(palettePath, `${JSON.stringify({
    id: light.id,
    sourceRGB: palette.sourceRGB,
    receiverRGB: palette.receiverRGB,
    sourceApproxKelvin: light.approxKelvin,
    warmthNotes: light.sourceEstimate,
    confidence: light.confidence,
    samplingMethod: palette.samplingMethod,
    physicalKelvinClaim: false
  }, null, 2)}\n`);
  await writeFile(specPath, `${JSON.stringify(spec, null, 2)}\n`);
  const artifacts = {
    fixtureCrop: relative(root, fixturePath).replaceAll('\\', '/'),
    lightRegionCrop: relative(root, regionPath).replaceAll('\\', '/'),
    emissiveMask: relative(root, maskPath).replaceAll('\\', '/'),
    falloffGuide: relative(root, falloffPath).replaceAll('\\', '/'),
    maskOverlay: relative(root, overlayPath).replaceAll('\\', '/'),
    palette: relative(root, palettePath).replaceAll('\\', '/'),
    lightSpec: relative(root, specPath).replaceAll('\\', '/')
  };
  lightEvidence.push({
    ...light,
    referenceFile: relative(root, referencePath),
    roiPixelBbox: light.roi,
    emissivePixelBbox: light.emissiveBbox,
    falloffPixelBbox: light.falloffBbox,
    sourceRGB: palette.sourceRGB,
    receiverRGB: palette.receiverRGB,
    paletteSampling: palette.samplingMethod,
    approxKelvinIsArtDirectionEstimate: true,
    maskMethod: light.maskMethod,
    maskCoordinateSpace: 'padded-light-region-crop',
    manualQA: 'approximate mask overlay is included in the room contact sheet; never interpret it as a physically extracted light pass',
    artifacts,
    lightSpec: spec
  });
  const roomRegions = regionsByRoom.get(light.room) ?? [];
  roomRegions.push({
    id: light.id,
    label: `LIGHT · ${light.id} · ${light.label}`,
    bbox: light.roi,
    cropPath: overlayPath,
    kind: 'light',
    caption: `${light.id} · ${light.label} · ${light.kind}; ${light.confidence}`
  });
  regionsByRoom.set(light.room, roomRegions);
  await writeFile(join(lightOutput, 'crop-metadata.json'), `${JSON.stringify({ source: relative(root, referencePath), roi: light.roi, fixtureBounds, regionBounds, paddingPx: padding }, null, 2)}\n`);
}

await mkdir(dirname(manifestPath), { recursive: true });
await mkdir(dirname(lightsPath), { recursive: true });
await mkdir(dirname(metadataPath), { recursive: true });
await mkdir(sheetsDirectory, { recursive: true });
await writeFile(manifestPath, `${JSON.stringify({
  schemaVersion: 1,
  generatedBy: relative(root, resolve(root, 'scripts/our-home/extract-reference-details.mjs')),
  coordinateConvention: config.coordinateConvention,
  evidenceModel: 'visible source pixels are observed; hidden geometry and physical dimensions remain inferred or to calibrate',
  sourceImages: sourceMetadata,
  hotspotContract: config.hotspotContract,
  assets
}, null, 2)}\n`);
await writeFile(lightsPath, `${JSON.stringify({
  schemaVersion: 1,
  generatedBy: relative(root, resolve(root, 'scripts/our-home/extract-reference-details.mjs')),
  mainFixtureCount: lightEvidence.filter((entry) => entry.mainFixture).length,
  evidenceLimit: 'Light appearance is baked into the WebP. Masks and falloff guides are approximate visual aids, not source light passes or physical measurements.',
  sources: lightEvidence
}, null, 2)}\n`);
await writeFile(metadataPath, `${JSON.stringify({ schemaVersion: 1, sourceImages: sourceMetadata }, null, 2)}\n`);

for (const room of config.rooms) {
  const regions = regionsByRoom.get(room.id) ?? [];
  const sheetPath = join(sheetsDirectory, `${room.id}-reference-contact-sheet.webp`);
  await buildContactSheet(room, regions, sourceMetadata.find((entry) => entry.room === room.id), sheetPath);
  console.log(`${room.id}: ${regions.length} reviewed crops → ${relative(root, sheetPath)}`);
}

console.log(`Wrote ${assets.length} object records, ${lightEvidence.length} light/environment records, and metadata for ${sourceMetadata.length} source images.`);

async function cropRegion(sourcePath, bbox, pad, outputPath) {
  const metadata = await sharp(sourcePath).metadata();
  const bounds = {
    left: Math.max(0, Math.floor(bbox[0] - pad)),
    top: Math.max(0, Math.floor(bbox[1] - pad)),
    right: Math.min(metadata.width, Math.ceil(bbox[2] + pad)),
    bottom: Math.min(metadata.height, Math.ceil(bbox[3] + pad))
  };
  bounds.width = bounds.right - bounds.left;
  bounds.height = bounds.bottom - bounds.top;
  await sharp(sourcePath).extract({ left: bounds.left, top: bounds.top, width: bounds.width, height: bounds.height }).webp({ quality: 96, effort: 6 }).toFile(outputPath);
  return bounds;
}

async function renderApproximateMask(light, bounds, outputPath, blurred) {
  const width = bounds.width;
  const height = bounds.height;
  const cropX = bounds.left;
  const cropY = bounds.top;
  const boxes = blurred ? [light.falloffBbox] : (light.emissiveBboxes ?? [light.emissiveBbox]);
  const shapes = boxes.map((box) => {
    const [x1, y1, x2, y2] = box;
    const cx = ((x1 + x2) / 2) - cropX;
    const cy = ((y1 + y2) / 2) - cropY;
    const rx = Math.max(2, (x2 - x1) * (blurred ? 0.52 : 0.38));
    const ry = Math.max(2, (y2 - y1) * (blurred ? 0.52 : 0.38));
    if (!blurred && light.id === 'BAL-SKY01') return `<ellipse cx="${cx + rx * 0.08}" cy="${cy}" rx="${rx * 0.7}" ry="${ry}" fill="white"/><ellipse cx="${cx + rx * 0.48}" cy="${cy - ry * 0.12}" rx="${rx * 0.67}" ry="${ry * 0.94}" fill="black"/>`;
    return `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="white" opacity="${blurred ? 0.82 : 1}"/>`;
  }).join('');
  const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="black"/>${shapes}</svg>`);
  const pipeline = sharp(svg).greyscale();
  if (blurred) await pipeline.blur(Math.max(3, Math.min(width, height) * 0.12)).png({ compressionLevel: 9 }).toFile(outputPath);
  else await pipeline.png({ compressionLevel: 9 }).toFile(outputPath);
}

async function composeMaskOverlay(sourceCropPath, maskPath, outputPath) {
  const { data, info } = await sharp(maskPath).greyscale().raw().toBuffer({ resolveWithObject: true });
  const rgba = Buffer.alloc(info.width * info.height * 4);
  for (let pixel = 0; pixel < data.length; pixel += 1) {
    const offset = pixel * 4;
    rgba[offset] = 255;
    rgba[offset + 1] = 56;
    rgba[offset + 2] = 125;
    rgba[offset + 3] = Math.round(data[pixel] * 0.52);
  }
  const colorMask = await sharp(rgba, { raw: { width: info.width, height: info.height, channels: 4 } }).png().toBuffer();
  await sharp(sourceCropPath).composite([{ input: colorMask }]).webp({ quality: 96, effort: 6 }).toFile(outputPath);
}

async function measurePalette(sourcePath, light, metadata) {
  const sourcePatch = squareAround(light.center, 5, metadata.width, metadata.height);
  const [sourceRGB, receiverRGB] = await Promise.all([
    averagePatch(sourcePath, sourcePatch),
    averageOutsideBox(sourcePath, light.roi, light.emissiveBbox)
  ]);
  return {
    sourceRGB,
    receiverRGB,
    samplingMethod: {
      source: `mean sRGB of 11x11 pixel patch centered at ${light.center.join(',')}`,
      receiver: 'mean sRGB of the complete light ROI excluding the approximate emissive bbox; includes multiple surfaces and is only a comparative hint'
    }
  };
}

function squareAround(center, radius, width, height) {
  const left = Math.max(0, Math.round(center[0] - radius));
  const top = Math.max(0, Math.round(center[1] - radius));
  const right = Math.min(width, Math.round(center[0] + radius + 1));
  const bottom = Math.min(height, Math.round(center[1] + radius + 1));
  return { left, top, width: right - left, height: bottom - top };
}

async function averagePatch(sourcePath, patch) {
  const { data, info } = await sharp(sourcePath).extract(patch).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const sums = [0, 0, 0];
  for (let index = 0; index < data.length; index += info.channels) {
    for (let channel = 0; channel < 3; channel += 1) sums[channel] += data[index + channel];
  }
  const pixels = data.length / info.channels;
  return sums.map((sum) => Math.round(sum / pixels));
}

async function averageOutsideBox(sourcePath, roi, exclusion) {
  const bounds = { left: roi[0], top: roi[1], width: roi[2] - roi[0], height: roi[3] - roi[1] };
  const { data, info } = await sharp(sourcePath).extract(bounds).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const sums = [0, 0, 0];
  let pixels = 0;
  for (let y = 0; y < info.height; y += 1) {
    for (let x = 0; x < info.width; x += 1) {
      const sourceX = x + bounds.left;
      const sourceY = y + bounds.top;
      if (sourceX >= exclusion[0] && sourceX < exclusion[2] && sourceY >= exclusion[1] && sourceY < exclusion[3]) continue;
      const index = (y * info.width + x) * info.channels;
      for (let channel = 0; channel < 3; channel += 1) sums[channel] += data[index + channel];
      pixels += 1;
    }
  }
  return sums.map((sum) => Math.round(sum / pixels));
}

async function buildContactSheet(room, regions, metadata, outputPath) {
  const pageWidth = 1540;
  const leftRail = 336;
  const tileWidth = 296;
  const tileHeight = 226;
  const columns = 4;
  const rows = Math.ceil(regions.length / columns);
  const headerHeight = 112;
  const pageHeight = Math.max(470, headerHeight + rows * tileHeight + 24);
  const baseSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${pageWidth}" height="${pageHeight}"><rect width="100%" height="100%" fill="#201a20"/><rect x="0" y="0" width="${pageWidth}" height="96" fill="#382730"/><text x="22" y="40" fill="#fff4e7" font-family="Arial,sans-serif" font-size="28" font-weight="700">${xml(room.id.toUpperCase())} · REFERENCE REGIONS</text><text x="22" y="72" fill="#e5c7bb" font-family="Arial,sans-serif" font-size="14">${regions.length} crops · source ${metadata.width}×${metadata.height} ${metadata.format} · SHA-256 ${metadata.sha256.slice(0, 16)}…</text><text x="22" y="101" fill="#c9aaa1" font-family="Arial,sans-serif" font-size="12">Asset crops are padded ${padding}px and clamped to source bounds. Bboxes are manual visual estimates.</text></svg>`);
  const composites = [{ input: baseSvg, left: 0, top: 0 }];
  const sourceRoom = config.rooms.find((candidate) => candidate.id === room.id);
  const sourcePath = sourcePathFor(sourceRoom);
  const sourceThumb = await sharp(sourcePath).resize(292, 292, { fit: 'contain', background: '#352933' }).png().toBuffer();
  composites.push({ input: sourceThumb, left: 22, top: 154 });
  const sourceLabel = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="300" height="54"><text x="0" y="18" fill="#fff4e7" font-family="Arial,sans-serif" font-size="14" font-weight="700">FULL SOURCE</text><text x="0" y="41" fill="#d4bab0" font-family="Arial,sans-serif" font-size="12">Visual overview · not a crop</text></svg>`);
  composites.push({ input: sourceLabel, left: 22, top: 116 });

  for (let index = 0; index < regions.length; index += 1) {
    const region = regions[index];
    const x = leftRail + (index % columns) * tileWidth;
    const y = headerHeight + Math.floor(index / columns) * tileHeight;
    const box = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="282" height="216"><rect width="100%" height="100%" rx="8" fill="#342b31" stroke="#79636b"/><text x="10" y="184" fill="#fff4e7" font-family="Arial,sans-serif" font-size="12" font-weight="700">${xml(region.id.slice(0, 38))}</text><text x="10" y="202" fill="#dfc9bf" font-family="Arial,sans-serif" font-size="11">${xml(region.label.slice(0, 38))}</text></svg>`);
    const crop = await sharp(region.cropPath).resize(260, 164, { fit: 'contain', background: '#251e25' }).png().toBuffer();
    const tile = await sharp(box).composite([{ input: crop, left: 11, top: 9 }]).png().toBuffer();
    composites.push({ input: tile, left: x + 6, top: y + 3 });
  }
  await sharp({ create: { width: pageWidth, height: pageHeight, channels: 3, background: '#201a20' } }).composite(composites).webp({ quality: 92, effort: 6 }).toFile(outputPath);
}

function validateBbox(bbox, width, height, id) {
  if (!Array.isArray(bbox) || bbox.length !== 4 || !bbox.every(Number.isFinite)) throw new Error(`${id}: bbox must be four finite numbers`);
  const [left, top, right, bottom] = bbox;
  if (left < 0 || top < 0 || right > width || bottom > height || left >= right || top >= bottom) throw new Error(`${id}: bbox [${bbox}] is outside ${width}x${height}`);
}

function parseArgs(args) {
  const parsed = {};
  for (let index = 0; index < args.length; index += 1) {
    const argument = args[index];
    if (argument === '--help' || argument === '-h') {
      console.log('Usage: node scripts/our-home/extract-reference-details.mjs [--input DIR] [--regions FILE] [--output DIR] [--manifest FILE] [--lights FILE]');
      process.exit(0);
    }
    if (!argument.startsWith('--')) throw new Error(`Unexpected argument: ${argument}`);
    parsed[argument.slice(2)] = args[index + 1];
    index += 1;
  }
  return parsed;
}

function clampInteger(value, minimum, maximum) {
  return Math.min(maximum, Math.max(minimum, Math.round(Number(value))));
}

function slug(value) {
  return value.toLowerCase().replaceAll(/[^a-z0-9-]+/g, '-').replaceAll(/^-+|-+$/g, '');
}

function inferBaseColor(material) {
  const value = String(material).toLowerCase();
  if (/rose|pink/.test(value)) return 'rose pink';
  if (/cream|ivory|white/.test(value)) return 'warm ivory';
  if (/terracotta|copper/.test(value)) return 'terracotta and copper';
  if (/green|foliage|leaves/.test(value)) return 'leaf green';
  if (/oak|wood|timber|basket/.test(value)) return 'warm natural wood';
  if (/blue|violet|moon|sky/.test(value)) return 'blue violet';
  return String(material);
}

function xml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&apos;');
}
