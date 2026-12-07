import { access, readdir, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import path from 'node:path';

const projectRoot = process.cwd();
const artifactRoot = path.join(projectRoot, 'dist', 'our-story');
const manifestPath = path.join(projectRoot, 'src', 'app', 'generated', 'memories.generated.ts');
const expectedBaseHref = '/hung-quynh-our-story/';
const expectedLetterHash = '1752b77b6170143ff4ab77181da28d3a1a2e166d40c9901831f46bca58804186';
const letterRelativePath = path.join('content', 'love-letter-miss-you.md');
const expectedOctoberLetterHash = '7a3d15846f84080398baab89f3744ad15f5fa2a3d6b1811e5093425210285bbb';
const octoberLetterRelativePath = path.join('content', 'october-20-letter.md');
const expectedTimePostOfficeLetterHash = 'fdece7ce19414a25cac31edf84665ec683a464fbdcf6039584a664e59dfc49f9';
const timePostOfficeLetterRelativePath = path.join('content', 'time-post-office-letter-001.md');
const timePostOfficeVoiceRelativePath = path.join('audio', 'time-post-office', 'letter-001-look-distance.mp3');
const timePostOfficeMusicRelativePath = path.join('mp3', 'Hãy-Về-Đây-Bên-Anh.m4a');
const timePostOfficeTextureRelativePath = path.join('time-post-office', 'textures', 'galaxyTexture.jpg');
const aboveTheDeskRelativeRoot = path.join('time-post-office', 'above-the-desk');
const timePostOfficeModelRelativePaths = [
  'antique-book-stack.glb', 'correspondence-set.glb', 'desk-lamp.glb', 'paper-courier-idle-clip.glb',
  'paper-courier-jump-clip.glb', 'paper-courier-run-clip.glb', 'paper-courier.glb', 'typewriter.glb'
].map((model) => path.join('time-post-office', 'models', model));
const timePostOfficeImageRelativePaths = [
  path.join('images', 'time-post-office', 'letter-001', 'Ảnh ChatGPT 17_08_05 6 thg 12, 2026.webp'),
  path.join('images', 'time-post-office', 'letter-001', 'Ảnh ChatGPT 17_08_11 6 thg 12, 2026.webp')
];
const octoberMusicRelativePath = path.join('mp3', 'Music_20_10.m4a');
const octoberMusicFallbackRelativePath = path.join('mp3', 'Music_20_10.mp3');
const octoberRemovedCharacterModels = [
  'male-adult-02.glb', 'male-adult-09.glb', 'male-adult-11.glb', 'male-adult-20.glb',
  'female-adult-05.glb', 'female-adult-08.glb', 'dreadnought-acoustic-guitar.glb'
];
const octoberNatureModels = [
  path.join('october-20', 'models', 'sparrow-microsoft.glb'),
  path.join('october-20', 'models', 'butterfly-rukh3d.gltf'),
  path.join('october-20', 'models', 'quaternius-bamboo.glb')
];
const SOURCE_IMAGE = /\.(?:jpe?g|png|heic)$/i;

async function exists(filePath) {
  try { await access(filePath); return true; } catch { return false; }
}

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => {
    const target = path.join(directory, entry.name);
    return entry.isDirectory() ? listFiles(target) : [target];
  }));
  return nested.flat();
}

for (const required of ['index.html', '404.html', '.nojekyll', 'favicon.svg', 'images/generated/memories/media-manifest.json', letterRelativePath, octoberLetterRelativePath, timePostOfficeLetterRelativePath, timePostOfficeVoiceRelativePath, timePostOfficeMusicRelativePath, timePostOfficeTextureRelativePath, ...timePostOfficeModelRelativePaths, ...timePostOfficeImageRelativePaths, octoberMusicRelativePath, octoberMusicFallbackRelativePath]) {
  if (!(await exists(path.join(artifactRoot, required)))) throw new Error(`Artifact thiếu: dist/our-story/${required}`);
}

const [publicTimePostOfficeLetter, artifactTimePostOfficeLetter] = await Promise.all([
  readFile(path.join(projectRoot, 'public', timePostOfficeLetterRelativePath)),
  readFile(path.join(artifactRoot, timePostOfficeLetterRelativePath))
]);
for (const [label, bytes] of [['public bưu điện', publicTimePostOfficeLetter], ['Pages bưu điện', artifactTimePostOfficeLetter]]) {
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (hash !== expectedTimePostOfficeLetterHash) throw new Error(`${label} sai SHA-256 nội dung đã duyệt: ${hash}`);
}
if (!publicTimePostOfficeLetter.equals(artifactTimePostOfficeLetter)) {
  throw new Error('Bức thư số 1 trong Pages phải khớp byte-for-byte với public/content/time-post-office-letter-001.md.');
}
if (publicTimePostOfficeLetter.byteLength !== 8_543 || publicTimePostOfficeLetter.toString('utf8').split('\n').length - 1 !== 63) {
  throw new Error('Bức thư số 1 phải giữ nguyên 63 dòng và 8,543 bytes UTF-8.');
}

const [publicTimePostOfficeVoice, artifactTimePostOfficeVoice] = await Promise.all([
  readFile(path.join(projectRoot, 'public', timePostOfficeVoiceRelativePath)),
  readFile(path.join(artifactRoot, timePostOfficeVoiceRelativePath))
]);
if (publicTimePostOfficeVoice.byteLength < 10_000 || !publicTimePostOfficeVoice.equals(artifactTimePostOfficeVoice)) {
  throw new Error('Giọng dẫn bưu điện trong Pages phải tồn tại và khớp byte-for-byte với asset public.');
}
if (publicTimePostOfficeVoice.toString('ascii', 0, 3) !== 'ID3') {
  throw new Error('Giọng dẫn bưu điện phải là file MP3 có ID3 header.');
}

const [publicTimePostOfficeMusic, artifactTimePostOfficeMusic] = await Promise.all([
  readFile(path.join(projectRoot, 'public', timePostOfficeMusicRelativePath)),
  readFile(path.join(artifactRoot, timePostOfficeMusicRelativePath))
]);
if (!publicTimePostOfficeMusic.equals(artifactTimePostOfficeMusic) || publicTimePostOfficeMusic.toString('ascii', 4, 8) !== 'ftyp') {
  throw new Error('Nhạc nền bưu điện trong Pages phải là M4A/ISO media hợp lệ và khớp byte-for-byte với asset public.');
}

const [publicGalaxyTexture, artifactGalaxyTexture] = await Promise.all([
  readFile(path.join(projectRoot, 'public', timePostOfficeTextureRelativePath)),
  readFile(path.join(artifactRoot, timePostOfficeTextureRelativePath))
]);
if (!publicGalaxyTexture.equals(artifactGalaxyTexture) || publicGalaxyTexture.toString('hex', 0, 3) !== 'ffd8ff') {
  throw new Error('Texture thiên hà trong Pages phải là JPEG hợp lệ và khớp byte-for-byte với asset public.');
}

for (const relativePath of timePostOfficeModelRelativePaths) {
  const [publicModel, artifactModel] = await Promise.all([
    readFile(path.join(projectRoot, 'public', relativePath)),
    readFile(path.join(artifactRoot, relativePath))
  ]);
  if (!publicModel.equals(artifactModel)) throw new Error(`Model bưu điện trong Pages phải khớp byte-for-byte với asset public: ${relativePath}`);
  if (artifactModel.toString('ascii', 0, 4) !== 'glTF' || artifactModel.readUInt32LE(4) !== 2 || artifactModel.length !== artifactModel.readUInt32LE(8)) {
    throw new Error(`Model bưu điện phải là GLB glTF 2.0 hợp lệ: ${relativePath}`);
  }
}

for (const relativePath of timePostOfficeImageRelativePaths) {
  const [publicImage, artifactImage] = await Promise.all([
    readFile(path.join(projectRoot, 'public', relativePath)),
    readFile(path.join(artifactRoot, relativePath))
  ]);
  if (!publicImage.equals(artifactImage)) {
    throw new Error(`Ảnh thư bưu điện trong Pages phải khớp byte-for-byte với asset public: ${relativePath}`);
  }
  if (publicImage.toString('ascii', 0, 4) !== 'RIFF' || publicImage.toString('ascii', 8, 12) !== 'WEBP') {
    throw new Error(`Ảnh thư bưu điện phải là WebP hợp lệ: ${relativePath}`);
  }
}

const publicGameRoot = path.join(projectRoot, 'public', aboveTheDeskRelativeRoot);
const artifactGameRoot = path.join(artifactRoot, aboveTheDeskRelativeRoot);
const [publicGameFiles, artifactGameFiles] = await Promise.all([listFiles(publicGameRoot), listFiles(artifactGameRoot)]);
const toGameRelativePaths = (files, root) => files.map((filePath) => path.relative(root, filePath)).sort();
const publicGameRelativePaths = toGameRelativePaths(publicGameFiles, publicGameRoot);
const artifactGameRelativePaths = toGameRelativePaths(artifactGameFiles, artifactGameRoot);
if (publicGameRelativePaths.length !== artifactGameRelativePaths.length
  || publicGameRelativePaths.some((relativePath, index) => relativePath !== artifactGameRelativePaths[index])) {
  throw new Error('Artifact phải giữ nguyên toàn bộ danh sách file của bản Above the Desk được đóng gói cục bộ.');
}
const gameIndexPath = path.join(artifactGameRoot, 'index.html');
const gameIndex = await readFile(gameIndexPath, 'utf8');
if (!/src="\.\/assets\/index-[^"/]+\.js"/.test(gameIndex)
  || !/href="\.\/assets\/index-[^"/]+\.css"/.test(gameIndex)
  || !gameIndex.includes('./time-post-office-bridge.js')
  || !gameIndex.includes('./time-post-office-dream-copy.js')
  || /(?:src|href)="\/(?!\/)/.test(gameIndex)) {
  throw new Error('Trang Above the Desk phải tải mã, kiểu dáng và cầu nối từ các đường dẫn tương đối trong artifact.');
}
for (const required of ['CREDITS.md', 'README.md', 'time-post-office-bridge.js', 'time-post-office-dream-copy.js', 'assets/models/manifest.json']) {
  if (!publicGameRelativePaths.includes(required)) throw new Error(`Bản Above the Desk thiếu file cần thiết: ${required}`);
}
const copiedGameModelPaths = publicGameRelativePaths.filter((relativePath) => /^assets\/models\/[^/]+\.glb$/.test(relativePath));
if (copiedGameModelPaths.length !== 54) throw new Error(`Bản Above the Desk phải giữ đủ 54 model GLB; hiện có ${copiedGameModelPaths.length}.`);
for (const relativePath of publicGameRelativePaths) {
  const [publicFile, artifactFile] = await Promise.all([
    readFile(path.join(publicGameRoot, relativePath)),
    readFile(path.join(artifactGameRoot, relativePath))
  ]);
  if (!publicFile.equals(artifactFile)) throw new Error(`File Above the Desk trong Pages phải khớp byte-for-byte: ${relativePath}`);
  if (relativePath.endsWith('.glb')
    && (artifactFile.toString('ascii', 0, 4) !== 'glTF'
      || artifactFile.readUInt32LE(4) !== 2
      || artifactFile.length !== artifactFile.readUInt32LE(8))) {
    throw new Error(`Model Above the Desk không phải GLB glTF 2.0 hợp lệ: ${relativePath}`);
  }
}
const gameCredits = await readFile(path.join(publicGameRoot, 'CREDITS.md'), 'utf8');
if (!gameCredits.includes('babd940dbe4234cfa4cba9362dbce2519d730471')
  || !gameCredits.includes('does not grant additional rights')) {
  throw new Error('Bản game phải giữ ghi nguồn và lưu ý giấy phép của upstream.');
}

for (const model of octoberRemovedCharacterModels) {
  if (await exists(path.join(artifactRoot, 'october-20', 'models', model))) {
    throw new Error(`Artifact October 20 không được chứa nhân vật hoặc guitar đã gỡ: ${model}`);
  }
}
for (const relativePath of octoberNatureModels) {
  const modelPath = path.join(artifactRoot, relativePath);
  if (!(await exists(modelPath))) throw new Error(`Artifact thiếu model chim/bướm/tre 20/10: dist/our-story/${relativePath}`);
}
const bambooBytes = await readFile(path.join(artifactRoot, octoberNatureModels[2]));
if (bambooBytes.toString('ascii', 0, 4) !== 'glTF' || bambooBytes.readUInt32LE(4) !== 2 || bambooBytes.length !== bambooBytes.readUInt32LE(8)) {
  throw new Error('Model tre trong Pages phải là GLB glTF 2.0 hợp lệ.');
}
const butterflyModel = JSON.parse(await readFile(path.join(artifactRoot, octoberNatureModels[1]), 'utf8'));
if (!butterflyModel.animations?.length || butterflyModel.buffers?.some((buffer) => !buffer.uri?.startsWith('data:'))) {
  throw new Error('Model bướm trong Pages cần có animation và dữ liệu hình học nhúng.');
}
for (const relativePath of [
  path.join('october-20', 'models', 'LICENSE-MIT.txt'),
  path.join('october-20', 'models', 'ASSET_CREDITS.md')
]) {
  if (!(await exists(path.join(artifactRoot, relativePath)))) throw new Error(`Artifact thiếu giấy phép/ghi nguồn model: dist/our-story/${relativePath}`);
}

const houseRooms = ['entrance', 'living', 'kitchen', 'study', 'bedroom', 'balcony'];
for (const room of houseRooms) {
  const assets = room === 'entrance' ? [`${room}.svg`] : [`${room}-isometric.webp`, `${room}.svg`];
  for (const asset of assets) {
    const relativePath = path.join('our-home', 'rooms', asset);
    if (!(await exists(path.join(artifactRoot, relativePath)))) throw new Error(`Artifact thiếu artwork Our Home: dist/our-story/${relativePath}`);
  }
}
for (const texture of [
  'rose-woven-upholstery.webp',
  'rose-floral-rug.webp',
  'rose-floral-rug-height.webp',
  'rose-quilted-duvet.webp',
  'rose-quilted-duvet-height.webp'
]) {
  const relativePath = path.join('our-home', 'textures', texture);
  if (!(await exists(path.join(artifactRoot, relativePath)))) {
    throw new Error(`Artifact thiếu vật liệu 3D Our Home: dist/our-story/${relativePath}`);
  }
}

const connectedHouse = path.join('our-home', 'models', 'connected-house.glb');
const connectedHousePath = path.join(artifactRoot, connectedHouse);
if (!(await exists(connectedHousePath))) throw new Error(`Artifact thiếu model Blender Our Home: dist/our-story/${connectedHouse}`);
const connectedHouseBytes = await readFile(connectedHousePath);
if (connectedHouseBytes.toString('ascii', 0, 4) !== 'glTF' || connectedHouseBytes.readUInt32LE(4) !== 2) {
  throw new Error('Artifact model Our Home phải là GLB nhị phân glTF 2.0.');
}
if (connectedHouseBytes.length !== connectedHouseBytes.readUInt32LE(8)) throw new Error('Artifact model Our Home có header length không khớp.');
for (const decoder of ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js']) {
  const relativePath = path.join('our-home', 'draco', decoder);
  if (!(await exists(path.join(artifactRoot, relativePath)))) throw new Error(`Artifact thiếu decoder Draco local cho GLB: dist/our-story/${relativePath}`);
}
const dracoWasm = await readFile(path.join(artifactRoot, 'our-home', 'draco', 'draco_decoder.wasm'));
if (dracoWasm.toString('hex', 0, 4) !== '0061736d') throw new Error('Artifact Draco decoder không phải WebAssembly nhị phân hợp lệ.');

const indexHtml = await readFile(path.join(artifactRoot, 'index.html'), 'utf8');
if (!indexHtml.includes(`<base href="${expectedBaseHref}">`)) throw new Error(`Artifact có base href sai, cần ${expectedBaseHref}`);
if (/url\(\s*["']?\/fonts\//.test(indexHtml)) throw new Error('Artifact HTML còn tham chiếu font từ root path, không tương thích GitHub Pages project base path.');
const styleFiles = (await readdir(artifactRoot)).filter((file) => /^styles(?:[-.][a-z0-9]+)?\.css$/i.test(file));
for (const styleFile of styleFiles) {
  const styles = await readFile(path.join(artifactRoot, styleFile), 'utf8');
  if (/url\(\s*["']?\/fonts\//.test(styles)) throw new Error(`Artifact ${styleFile} còn tham chiếu font từ root path, không tương thích GitHub Pages project base path.`);
}

const [sourceLetter, publicLetter, artifactLetter] = await Promise.all([
  readFile(path.join(projectRoot, 'LOVE_LETTER_ORIGINAL.md')),
  readFile(path.join(projectRoot, 'public', letterRelativePath)),
  readFile(path.join(artifactRoot, letterRelativePath))
]);
for (const [label, bytes] of [['LOVE_LETTER_ORIGINAL.md', sourceLetter], ['public copy', publicLetter], ['Pages artifact', artifactLetter]]) {
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (hash !== expectedLetterHash) throw new Error(`${label} sai SHA-256 thư gốc: ${hash}`);
}
if (!sourceLetter.equals(publicLetter) || !publicLetter.equals(artifactLetter)) throw new Error('Các bản thư không khớp byte-for-byte.');
if (sourceLetter.byteLength !== 10_220 || sourceLetter.toString('utf8').split('\n').length - 1 !== 30) {
  throw new Error('Thư nguồn phải giữ nguyên 30 dòng và 10,220 bytes UTF-8.');
}

const [publicOctoberLetter, artifactOctoberLetter] = await Promise.all([
  readFile(path.join(projectRoot, 'public', octoberLetterRelativePath)),
  readFile(path.join(artifactRoot, octoberLetterRelativePath))
]);
for (const [label, bytes] of [['public 20/10 letter', publicOctoberLetter], ['Pages 20/10 letter', artifactOctoberLetter]]) {
  const hash = createHash('sha256').update(bytes).digest('hex');
  if (hash !== expectedOctoberLetterHash) throw new Error(`${label} sai SHA-256 thư đã duyệt: ${hash}`);
}
if (!publicOctoberLetter.equals(artifactOctoberLetter)) {
  throw new Error('Thư 20/10 trong Pages phải khớp byte-for-byte với public/content/october-20-letter.md.');
}
if (publicOctoberLetter.byteLength !== 11_004 || publicOctoberLetter.toString('utf8').split('\n').length - 1 !== 61) {
  throw new Error('Thư 20/10 phải giữ nguyên 61 dòng và 11,004 bytes UTF-8.');
}

const manifest = await readFile(manifestPath, 'utf8');
const assets = [...manifest.matchAll(/"(?:src|thumbnailSrc|displaySrc|mediumSrc|posterSrc|originalSrc)": "([^"]+)"/g)].map((match) => match[1]);
const invalid = assets.filter((asset) => asset.startsWith('/') || asset.startsWith('public/'));
if (invalid.length > 0) throw new Error(`Manifest có asset path không hợp lệ: ${invalid.slice(0, 5).join(', ')}`);

const sourceReferences = assets.filter((asset) => asset.startsWith('images/memories/') && SOURCE_IMAGE.test(asset));
if (sourceReferences.length > 0) throw new Error(`Manifest còn tham chiếu ảnh gốc: ${sourceReferences.slice(0, 5).join(', ')}`);

const missing = [];
for (const asset of assets) if (!(await exists(path.join(artifactRoot, asset)))) missing.push(asset);
if (missing.length > 0) throw new Error(`Artifact thiếu ${missing.length} asset manifest, ví dụ: ${missing.slice(0, 5).join(', ')}`);

const artifactFiles = await listFiles(artifactRoot);
const leakedBlenderFiles = artifactFiles.filter((filePath) => filePath.toLowerCase().endsWith('.blend'));
if (leakedBlenderFiles.length > 0) throw new Error(`Artifact Pages không được chứa file Blender nguồn: ${leakedBlenderFiles.slice(0, 3).join(', ')}`);
const leakedOriginals = artifactFiles.filter((filePath) => {
  const relative = path.relative(artifactRoot, filePath).replaceAll(path.sep, '/');
  return relative.startsWith('images/memories/') && SOURCE_IMAGE.test(relative);
});
if (leakedOriginals.length > 0) throw new Error(`Artifact vẫn chứa ${leakedOriginals.length} ảnh gốc, ví dụ: ${leakedOriginals.slice(0, 5).join(', ')}`);

console.log(`Static artifact OK: ${assets.length} asset references verified; connected-house GLB and local Draco decoder verified; the complete Above the Desk build and 54 GLB models match public sources byte-for-byte; all eight Time Post Office models, its music, voice, texture, and letter photos verified; October 20 bench is empty and fauna/bamboo assets are included; removed character and guitar models are absent; all three letters verified byte-for-byte; October M4A and MP3 fallback included; no Blender source or original memory photos deployed.`);
