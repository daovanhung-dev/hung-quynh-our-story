import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readdir, readFile, stat } from 'node:fs/promises';
import { resolve } from 'node:path';
import vm from 'node:vm';
import test from 'node:test';
import ts from 'typescript';
import {
  createCourierWalkClip,
  findCourierBone,
  measureCourierRootTravel,
  normalizeCourierAnimationRootMotion
} from '../src/app/features/time-post-office/courier-animation-root-motion.mjs';
import {
  COURIER_FIXED_STEP_SECONDS,
  COURIER_DECELERATION,
  COURIER_MAILBOX_COLLISION,
  COURIER_MAX_CATCH_UP_STEPS,
  COURIER_MAX_FRAME_DELTA_SECONDS,
  COURIER_PLAYABLE_BOUNDS,
  createCourierMotionState,
  getCourierJumpFlightDuration,
  getCourierGroundHeight,
  selectCourierLocomotionState,
  stepCourierJump,
  stepCourierMotion
} from '../src/app/features/time-post-office/courier-motion.mjs';
import {
  AnimationClip,
  AnimationMixer,
  Object3D,
  PropertyBinding,
  QuaternionKeyframeTrack,
  VectorKeyframeTrack
} from 'three';

const root = resolve(import.meta.dirname, '..');
const letterPath = 'public/content/time-post-office-letter-001.md';
const expectedLetterHash = 'fdece7ce19414a25cac31edf84665ec683a464fbdcf6039584a664e59dfc49f9';
const read = (relative) => readFile(resolve(root, relative), 'utf8');

async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true });
  const nested = await Promise.all(entries.map((entry) => {
    const target = resolve(directory, entry.name);
    return entry.isDirectory() ? listFiles(target) : [target];
  }));
  return nested.flat();
}

function readGlb(buffer) {
  const jsonLength = buffer.readUInt32LE(12);
  return {
    document: JSON.parse(buffer.subarray(20, 20 + jsonLength).toString('utf8')),
    binaryOffset: 20 + jsonLength + 8
  };
}

async function importTypeScript(relativePath) {
  const source = await read(relativePath);
  const { outputText, diagnostics } = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
    reportDiagnostics: true
  });
  assert.deepEqual(diagnostics ?? [], [], `${relativePath} transpiles without diagnostics`);
  return import(`data:text/javascript;base64,${Buffer.from(outputText).toString('base64')}`);
}

test('time post office has one hub entry and one lazy route', async () => {
  const [hub, routes] = await Promise.all([
    importTypeScript('src/app/core/content/hub.content.ts'),
    read('src/app/app.routes.ts')
  ]);
  const entries = hub.UTILITY_ITEMS.filter((item) => item.id === 'time-post-office' || item.route === '/time-post-office');
  assert.equal(entries.length, 1);
  assert.deepEqual(entries[0], {
    id: 'time-post-office',
    category: 'utility',
    title: 'Bưu điện xuyên thời gian',
    description: 'Những tâm tư chồng gửi lại cho vợ qua từng năm tháng.',
    dateLabel: 'MỘT LÁ THƯ DÀNH CHO VỢ',
    route: '/time-post-office',
    status: 'available'
  });
  assert.equal((routes.match(/path: 'time-post-office'/g) ?? []).length, 1);
  assert.ok(routes.includes("import('./features/time-post-office/time-post-office.page')"));
});

test('public letter asset matches the attached source and parses its metadata and formatting', async () => {
  const [bytes, { parseTimePostOfficeLetter }] = await Promise.all([
    readFile(resolve(root, letterPath)),
    importTypeScript('src/app/features/time-post-office/time-post-office.content.ts')
  ]);
  assert.equal(bytes.byteLength, 8_543);
  assert.equal(bytes.toString('utf8').split('\n').length - 1, 63);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), expectedLetterHash);

  const source = bytes.toString('utf8');
  const letter = parseTimePostOfficeLetter(source);
  const lines = source.replace(/\r\n?/g, '\n').split('\n');
  const titleLine = lines.find((line) => /^\s*Tiêu đề\s*:/i.test(line));
  const dateLine = lines.find((line) => /^\s*Ngày viết(?: thư)?\s*:/i.test(line));
  assert.ok(titleLine);
  assert.ok(dateLine);
  assert.equal(letter.title, titleLine.replace(/^\s*Tiêu đề\s*:\s*/i, '').trim());
  assert.equal(letter.writtenDateText, dateLine.replace(/^\s*Ngày viết(?: thư)?\s*:\s*/i, '').trim());
  assert.equal(letter.writtenDateIso, '2026-12-06');
  assert.equal(letter.writtenDateLabel, '06.12.2026');
  assert.deepEqual(letter.postmark, { day: '06', month: 'DEC', year: '2026' });
  assert.doesNotMatch(letter.plainText, /^Bức thư có nội dung như sau:/);
  const paragraphs = letter.blocks.filter((block) => block.type === 'paragraph');
  assert.ok(paragraphs.flatMap((block) => block.segments).some((segment) => segment.style === 'bold'));
  assert.ok(paragraphs.flatMap((block) => block.segments).some((segment) => segment.style === 'italic'));
  const galleries = letter.blocks.filter((block) => block.type === 'image-gallery');
  assert.equal(galleries.length, 1);
  assert.deepEqual(galleries[0].images.map((image) => image.src), [
    'images/time-post-office/letter-001/Ảnh ChatGPT 17_08_05 6 thg 12, 2026.webp',
    'images/time-post-office/letter-001/Ảnh ChatGPT 17_08_11 6 thg 12, 2026.webp'
  ]);
  assert.ok(galleries[0].images.every((image) => image.alt.length > 0));
  assert.deepEqual(galleries[0].images.map((image) => image.caption), [
    '17:08:05 · 06.12.2026',
    '17:08:11 · 06.12.2026'
  ]);

  const dateIndex = lines.indexOf(dateLine);
  const bodyLines = lines.slice(dateIndex + 1);
  while (bodyLines.length && !bodyLines[0].trim()) bodyLines.shift();
  const body = bodyLines.join('\n').replace(/\\\n/g, '\n').replace(/\n+$/, '');
  const expectedPlainText = body.split(/\n[\t ]*\n+/)
    .filter((paragraph) => !/^!\[[^\]\n]+\]\(<[^>\n]+>\)$/.test(paragraph))
    .map((paragraph) => paragraph.replace(/\*\*([\s\S]+?)\*\*/g, '$1').replace(/\*([^*\n]+)\*/g, '$1'))
    .join('\n\n');
  assert.equal(letter.plainText, expectedPlainText);
});

test('letter parser exposes safe text segments for bold and italic markup', async () => {
  const { parseTimePostOfficeLetter } = await importTypeScript('src/app/features/time-post-office/time-post-office.content.ts');
  const letter = parseTimePostOfficeLetter([
    'Bức thư có nội dung như sau:',
    'Tiêu đề: Thư thử nghiệm',
    'Ngày viết thư: 06 tháng 12 năm 2026',
    '',
    '<img src=x onerror=alert(1)> **đậm** và *nghiêng*'
  ].join('\n'));

  assert.deepEqual(letter.blocks[0], {
    type: 'paragraph',
    segments: [
    { text: '<img src=x onerror=alert(1)> ', style: 'plain' },
    { text: 'đậm', style: 'bold' },
    { text: ' và ', style: 'plain' },
    { text: 'nghiêng', style: 'italic' }
    ]
  });

  assert.throws(() => parseTimePostOfficeLetter([
    'Bức thư có nội dung như sau:',
    'Tiêu đề: Thư thử nghiệm',
    'Ngày viết thư: 06 tháng 12 năm 2026',
    '',
    '![ảnh ngoài thư](<https://example.com/image.webp>)'
  ].join('\n')), /Đường dẫn hoặc mô tả ảnh trong thư không hợp lệ/);

  const page = await read('src/app/features/time-post-office/time-post-office.page.ts');
  const gallery = await read('src/app/features/time-post-office/time-post-office-photo-gallery.component.ts');
  assert.match(page, /new URL\(TIME_POST_OFFICE_LETTER_URL, this\.document\.baseURI\)/);
  assert.match(gallery, /new URL\(relativePath, this\.document\.baseURI\)/);
  assert.doesNotMatch(page, /\[innerHTML\]|bypassSecurityTrustHtml/);
});

test('cinematic narration assets and timed experience match the requested copy', async () => {
  const content = await importTypeScript('src/app/features/time-post-office/time-post-office.content.ts');
  const voice = await readFile(resolve(root, 'public/audio/time-post-office/letter-001-look-distance.mp3'));
  const page = await read('src/app/features/time-post-office/time-post-office.page.ts');
  const scene = await read('src/app/features/time-post-office/time-post-office-scene.component.ts');
  const galaxyTexture = await readFile(resolve(root, 'public/time-post-office/textures/galaxyTexture.jpg'));
  const modelFiles = ['desk-lamp.glb', 'antique-book-stack.glb', 'correspondence-set.glb', 'typewriter.glb'];

  assert.equal(content.TIME_POST_OFFICE_SPOKEN_LINE, 'Look, there’s something in the distance.');
  assert.equal(content.TIME_POST_OFFICE_SUBTITLE, 'Nhìn kìa ở phía xa có vật gì đó');
  assert.equal(content.TIME_POST_OFFICE_MUSIC_URL, 'mp3/Hãy-Về-Đây-Bên-Anh.m4a');
  assert.equal(content.TIME_POST_OFFICE_WARP_DURATION_MS, 6000);
  assert.ok(galaxyTexture.byteLength > 50_000);
  for (const modelFile of modelFiles) {
    const model = await readFile(resolve(root, `public/time-post-office/models/${modelFile}`));
    assert.ok(model.byteLength > 100_000, `${modelFile} is included for the reading scene`);
  }
  assert.ok(voice.byteLength > 10_000);
  assert.match(page, /setTimeout\(\(\) => this\.enterReveal\(\), 3000\)/);
  assert.match(page, /setTimeout\(\(\) => this\.enterBlackVoid\(\), TIME_POST_OFFICE_WARP_DURATION_MS\)/);
  assert.match(page, /TIME_POST_OFFICE_VOICE_DURATION_SECONDS \+ \.8/);
  assert.match(page, /TIME_POST_OFFICE_OPENING_DURATION_MS/);
  assert.match(page, /TIME_POST_OFFICE_HANDOFF_DURATION_MS/);
  assert.match(page, /phase\.set\('handoff'\)/);
  assert.match(page, /phase\.set\('zoom'\)/);
  assert.match(page, /onVoiceEnded\(\): void \{\s*if \(this\.phase\(\) === 'reveal'\) this\.enterZoom\(\)/);
  assert.match(page, /protected completeZoom\(\)/);
  assert.doesNotMatch(page, /InfiniteTubes|above-the-desk|scene-credit/);
  assert.match(page, /prefers-reduced-motion: reduce/);
  assert.match(scene, /private readonly onKeyDown/);
  assert.match(scene, /this\.keyboardDirections\.add\(direction\)/);
  assert.match(scene, /this\.pointerDirections\.set\(event\.pointerId, direction\)/);
  assert.match(scene, /protected interactWithMailbox\(\)/);
  assert.match(scene, /private buildMailbox\(\)/);
  assert.match(scene, /private buildCourierWorld\(\)/);
  assert.match(scene, /stepCourierMotion\(this\.courierMotion, moveX, moveZ, delta\)/);
  assert.match(scene, /COURIER_FIXED_STEP_SECONDS/);
  assert.match(scene, /COURIER_MAX_CATCH_UP_STEPS/);
  assert.match(scene, /current\.slerp\(this\.courierTargetOrientation/);
  assert.match(scene, /new THREE\.AnimationMixer\(model\)/);
  assert.match(scene, /visualRoot\.add\(model\)/);
  assert.match(scene, /findCourierBone\(model, 'mixamorig:Hips'\)/);
  assert.doesNotMatch(scene, /courier\.add\(model\)/);
  assert.match(scene, /courierMixer\?\.update\(delta\)/);
  assert.match(scene, /normalizeCourierAnimationRootMotion\(clip, hips, name !== 'jump'\)/);
  assert.match(scene, /from '\.\/courier-animation-root-motion\.mjs'/);
  assert.match(scene, /courier\.position\.y = getCourierGroundHeight\(courier\.position\.x, courier\.position\.z\) \+ this\.courierJumpHeight/);
  assert.match(scene, /stepCourierJump\(this\.courierJumpHeight, this\.courierJumpVelocity, delta\)/);
  assert.match(scene, /const rawDelta = this\.lastFrameTime \? Math\.max\(0, \(time - this\.lastFrameTime\) \/ 1000\) : 0/);
  assert.doesNotMatch(scene, /1000 \/ 30/);
  assert.doesNotMatch(scene, /courierScrollTargetZ|3\.25 \* delta/);
  assert.match(scene, /const flapProgress = phase === 'handoff' \? 1 : THREE\.MathUtils\.smoothstep/);
  assert.match(scene, /const pageProgress = phase === 'handoff' \? 1 : THREE\.MathUtils\.smoothstep/);
  assert.match(scene, /Vợ nhớ ăn uống/);
  assert.match(scene, /Dù hôm nay vui/);
  assert.match(scene, /Chồng thương vợ nhiều lắm ạ\./);
  assert.match(scene, /private buildInkBottle\(x: number, z: number\)/);
  assert.match(scene, /private makePostageTexture\(\)/);
  assert.match(scene, /makeWarpFlowTexture\(\)/);
  assert.match(scene, /flowMap\.offset\.x = tunnelProgress \* 8/);
  assert.match(scene, /TIME_POST_OFFICE_GALAXY_TEXTURE/);
  assert.match(scene, /private loadReadingProps\(\)/);
  assert.doesNotMatch(scene, /this\.approach\(\)/);
  assert.match(scene, /private updateWarpPose\(elapsed: number\)/);
  assert.match(scene, /this\.tunnelCameraPath\?\.getPoint\(easedTunnelProgress\)/);

  const galleryStyles = await read('src/app/features/time-post-office/time-post-office-photo-gallery.component.scss');
  assert.match(galleryStyles, /grid-template-columns: repeat\(2, minmax\(0, 1fr\)\)/);
  assert.match(galleryStyles, /height: auto/);
  assert.doesNotMatch(galleryStyles, /nth-child\(\d\).*transform|margin-top: 1\.05rem/);
});

test('Above the Desk build is local, complete, and connected to the letter reward', async () => {
  const gameRoot = resolve(root, 'public/time-post-office/above-the-desk');
  const [index, bridge, dreamCopySource, credits, gameComponent, page, gameFiles] = await Promise.all([
    read('public/time-post-office/above-the-desk/index.html'),
    read('public/time-post-office/above-the-desk/time-post-office-bridge.js'),
    read('public/time-post-office/above-the-desk/time-post-office-dream-copy.js'),
    read('public/time-post-office/above-the-desk/CREDITS.md'),
    read('src/app/features/time-post-office/time-post-office-game.component.ts'),
    read('src/app/features/time-post-office/time-post-office.page.ts'),
    listFiles(gameRoot)
  ]);
  const dreamContext = { window: {} };
  vm.runInNewContext(dreamCopySource, dreamContext);
  const dreamCopy = dreamContext.window.TIME_POST_OFFICE_DREAM_COPY;
  const appScript = index.match(/src="\.\/assets\/(index-[^"/]+\.js)"/);
  const appStyles = index.match(/href="\.\/assets\/(index-[^"/]+\.css)"/);
  assert.ok(appScript, 'nested game uses its local compiled JavaScript');
  assert.ok(appStyles, 'nested game uses its local stylesheet');
  for (const file of [appScript[1], appStyles[1], 'models/manifest.json']) {
    const assetPath = file.startsWith('models/') ? `assets/${file}` : `assets/${file}`;
    assert.ok((await stat(resolve(gameRoot, assetPath))).size > 0, `${assetPath} exists`);
  }
  assert.match(index, /\.\/fonts\/DeskSerifSC\.woff/);
  assert.match(index, /\.\/time-post-office-bridge\.js/);
  assert.match(index, /\.\/time-post-office-dream-copy\.js/);
  assert.ok(index.indexOf('./time-post-office-dream-copy.js') < index.indexOf('./time-post-office-bridge.js'));
  assert.doesNotMatch(index, /(?:src|href)="\/(?!\/)/, 'nested app has no origin-root asset URL');
  assert.match(credits, /babd940dbe4234cfa4cba9362dbce2519d730471/);
  assert.match(bridge, /time-post-office:game-complete/);
  assert.match(bridge, /time-post-office:read-letter-now/);
  assert.match(bridge, /time-post-office:webgl-unavailable/);
  assert.match(bridge, /time-post-office:game-ready/);
  assert.match(bridge, /time-post-office:bridge-ready/);
  assert.match(bridge, /graphics context/);
  assert.match(bridge, /event\.origin !== ownOrigin/);
  assert.match(bridge, /data-key="KeyW"/);
  assert.match(bridge, /data-key="Space"/);
  assert.match(bridge, /prefers-reduced-motion/);
  assert.match(bridge, /reader-open/);
  assert.match(bridge, /focus-read-now/);
  assert.match(bridge, /#start.*classList\.contains\('visible'\)/s);
  assert.match(bridge, /const objectives = dreamCopy\.objectives/);
  assert.match(bridge, /const prompts = new Map/);
  assert.match(bridge, /const dynamicCopy = dreamCopy\.dynamic/);
  assert.match(bridge, /localizationObserver/);
  assert.match(bridge, /#complete.*classList\.contains\('visible'\)/s);
  assert.match(bridge, /const wideZoom = .*\? \.4 : \.46/);
  assert.match(bridge, /const getIntroDuration = \(\) => motionPreference\.matches \? \.85 : 4\.8/);
  assert.match(bridge, /game\.newGame = function \(\.\.\.args\)/);
  assert.match(bridge, /game\.animate = \(time\) => \{/);
  assert.match(bridge, /if \(!gameLoopActive \|\| document\.hidden\) return/);
  assert.match(bridge, /game\.renderer\.setPixelRatio\(Math\.min\(window\.devicePixelRatio/);
  assert.match(index, /<html lang="vi">/);
  assert.match(index, /Giấc mơ của Hùng/);
  assert.match(index, /Bắt đầu khám phá/);
  assert.match(index, /id="read-letter-now-btn"/);
  assert.match(index, /id="open-walkthrough-btn"/);
  assert.match(index, /id="walkthrough-dialog"/);
  assert.equal([...index.matchAll(/id="guide-zone-\d+"/g)].length, 9, 'walkthrough covers all nine dream zones');
  assert.match(index, /id="guide-secrets"/);
  for (const collectible of ['lá thư thứ nhất', 'lá thư thứ hai', 'lá thư thứ ba', 'mảnh ký ức thứ nhất', 'mảnh ký ức thứ hai', 'mảnh ký ức thứ ba']) {
    assert.ok(index.toLocaleLowerCase('vi').includes(collectible), `${collectible} is included in the full walkthrough`);
  }
  for (const hint of ['quả địa cầu', 'kính lúp', 'kính viễn vọng', 'hộp nhạc', 'tay quay', 'tàu đồ chơi']) {
    assert.ok(index.toLocaleLowerCase('vi').includes(hint), `${hint} is covered as a puzzle hint or secret`);
  }
  assert.match(index, /Khép lời nhắn và tiếp tục/);
  assert.match(index, /Quỳnh đang khám phá/);
  assert.equal(dreamCopy.zoneNames.size, 9);
  assert.ok(dreamCopy.objectives.size >= 9);
  assert.ok(dreamCopy.prompts.size >= 30);
  assert.ok(dreamCopy.letterContent.size >= 30);
  for (const dictionary of [dreamCopy.zoneNames, dreamCopy.objectives, dreamCopy.prompts, dreamCopy.text, dreamCopy.letterContent]) {
    for (const translated of dictionary.values()) assert.doesNotMatch(translated, /[\u3400-\u9fff]/);
  }
  assert.match(page, /this\.gameMounted\.set\(true\)/);
  assert.match(page, /if \(!this\.gameReady\(\)\) \{\s*this\.phase\.set\('gameLoading'\)/);
  assert.match(page, /@if \(gameMounted\(\)\)/);
  assert.ok(page.indexOf('<app-time-post-office-game') < page.indexOf('<app-time-post-office-scene'));
  assert.match(gameComponent, /event\.source !== this\.frame\?\.nativeElement\.contentWindow/);
  assert.match(gameComponent, /event\.origin !== this\.gameOrigin/);
  assert.match(gameComponent, /time-post-office:game-complete/);
  assert.match(gameComponent, /time-post-office:read-letter-now/);
  assert.match(gameComponent, /focusReadNowButton/);
  assert.match(gameComponent, /time-post-office:game-ready/);
  assert.match(gameComponent, /time-post-office:bridge-ready/);
  assert.match(page, /\[inactive\]="phase\(\) !== 'game'"/);
  assert.match(page, /onReadLetterNow\(\)/);
  assert.match(page, /this\.readerReturnFocus = 'gameMenu'/);
  assert.match(gameComponent, /visibility:hidden;opacity:0;pointer-events:none/);

  const models = gameFiles.filter((file) => file.startsWith(resolve(gameRoot, 'assets/models/')) && file.endsWith('.glb'));
  assert.equal(models.length, 54, 'all published 3D models and animation clips are included');
  const requiredModels = ['paper-courier.glb', 'giant-hand-rigged.glb', 'toy-train.glb', 'library-ladder.glb', 'attic-house.glb', 'typewriter.glb'];
  for (const file of requiredModels) {
    const bytes = await readFile(resolve(gameRoot, `assets/models/${file}`));
    assert.equal(bytes.toString('ascii', 0, 4), 'glTF', `${file} is a GLB`);
    assert.equal(bytes.readUInt32LE(4), 2, `${file} uses glTF 2.0`);
    assert.equal(bytes.length, bytes.readUInt32LE(8), `${file} is not truncated`);
  }
  const assetBytes = (await Promise.all(gameFiles.filter((file) => file.includes(`${resolve(gameRoot, 'assets')}/`)).map((file) => stat(file))))
    .reduce((total, file) => total + file.size, 0);
  assert.ok(assetBytes > 75_000_000, 'the complete detail asset set has been copied instead of only the four props');
});

test('courier animation clips keep the hips in place instead of replaying root motion', async () => {
  const rigBuffer = await readFile(resolve(root, 'public/time-post-office/models/paper-courier.glb'));
  const rig = readGlb(rigBuffer).document;
  const hipsNode = rig.nodes.find((node) => node.name === 'mixamorig:Hips');
  assert.ok(hipsNode, 'courier rig includes the expected hips bone');
  const model = new Object3D();
  const runtimeHips = new Object3D();
  runtimeHips.name = PropertyBinding.sanitizeNodeName(hipsNode.name);
  runtimeHips.position.set(...hipsNode.translation);
  model.add(runtimeHips);
  const hips = findCourierBone(model, hipsNode.name);
  assert.equal(hips, runtimeHips, 'bone lookup matches Three.js sanitized runtime names');
  assert.notEqual(hips.name, hipsNode.name, 'the fixture reproduces the colon-stripping behavior');
  const bindPosition = runtimeHips.position.clone();

  for (const name of ['idle', 'run', 'jump']) {
    const clipBuffer = await readFile(resolve(root, `public/time-post-office/models/paper-courier-${name}-clip.glb`));
    const { document, binaryOffset } = readGlb(clipBuffer);
    const animation = document.animations[0];
    const hipsIndex = document.nodes.findIndex((node) => node.name === hipsNode.name);
    const channel = animation.channels.find((candidate) => candidate.target.node === hipsIndex && candidate.target.path === 'translation');
    assert.ok(channel, `${name} clip animates the hips translation`);
    const sampler = animation.samplers[channel.sampler];
    const input = document.accessors[sampler.input];
    const output = document.accessors[sampler.output];
    const inputView = document.bufferViews[input.bufferView];
    const inputOffset = binaryOffset + (inputView.byteOffset ?? 0) + (input.byteOffset ?? 0);
    const bufferView = document.bufferViews[output.bufferView];
    const stride = bufferView.byteStride ?? 12;
    const offset = binaryOffset + (bufferView.byteOffset ?? 0) + (output.byteOffset ?? 0);
    const sourceTimes = new Float32Array(input.count);
    for (let frame = 0; frame < input.count; frame += 1) sourceTimes[frame] = clipBuffer.readFloatLE(inputOffset + frame * 4);
    const sourceValues = new Float32Array(output.count * 3);
    for (let frame = 0; frame < output.count; frame += 1) {
      for (let axis = 0; axis < 3; axis += 1) {
        sourceValues[frame * 3 + axis] = clipBuffer.readFloatLE(offset + frame * stride + axis * 4);
      }
    }
    const originalZ = Array.from({ length: output.count }, (_, frame) => sourceValues[frame * 3 + 2]);
    const originalY = Array.from({ length: output.count }, (_, frame) => sourceValues[frame * 3 + 1]);
    runtimeHips.position.copy(bindPosition);
    const track = new VectorKeyframeTrack(
      `${PropertyBinding.sanitizeNodeName(hipsNode.name)}.position`,
      sourceTimes,
      sourceValues
    );
    const clip = new AnimationClip(name, sourceTimes.at(-1), [track]);
    const sourceTravel = measureCourierRootTravel(clip, hips);
    if (name === 'run') {
      assert.ok(Math.max(...originalZ) - Math.min(...originalZ) > 2.5, 'source run clip contains forward hips root motion');
      assert.ok(sourceTravel.distance > 2.5);
      assert.ok(Math.abs(sourceTravel.duration - 1.25) < 1e-5);
    }

    assert.equal(normalizeCourierAnimationRootMotion(clip, hips, name !== 'jump'), true, `${name} clip is normalized`);
    const normalizedYOrigin = hips.position.y - originalY[0];
    for (let frame = 0; frame < output.count; frame += 1) {
      assert.equal(track.values[frame * 3], hips.position.x);
      const expectedY = name === 'jump' ? hips.position.y : normalizedYOrigin + originalY[frame];
      assert.ok(Math.abs(track.values[frame * 3 + 1] - expectedY) < 1e-6);
      assert.equal(track.values[frame * 3 + 2], hips.position.z);
    }

    const mixer = new AnimationMixer(model);
    mixer.clipAction(clip).play();
    mixer.update(sourceTimes.at(-1) * .7);
    assert.ok(Math.abs(hips.position.x - bindPosition.x) < 1e-6);
    assert.ok(Math.abs(hips.position.z - bindPosition.z) < 1e-6, `${name} mixer keeps the sanitized Hips root in place`);
    mixer.stopAllAction();
  }
});

test('derived walk clip softens the run leg swing while preserving the source clip', () => {
  const model = new Object3D();
  const leg = new Object3D();
  leg.name = PropertyBinding.sanitizeNodeName('mixamorig:LeftUpLeg');
  model.add(leg);
  const sourceTrack = new QuaternionKeyframeTrack(
    `${leg.name}.quaternion`,
    [0, 1],
    [0, 0, 0, 1, 0, 0, 1, 0]
  );
  const runClip = new AnimationClip('run', 1, [sourceTrack]);
  const sourceEnd = Array.from(sourceTrack.values).slice(-4);
  const walkClip = createCourierWalkClip(runClip, model);
  const walkTrack = walkClip.tracks[0];

  assert.equal(walkClip.name, 'walk');
  assert.notEqual(walkClip, runClip);
  assert.ok(Math.abs(walkTrack.values[6]) < Math.abs(sourceEnd[2]));
  assert.ok(Math.abs(walkTrack.values[3]) > Math.abs(sourceEnd[3]));
  assert.deepEqual(Array.from(sourceTrack.values).slice(-4), sourceEnd, 'derived walk leaves the run clip unchanged');
});

test('courier fixed-step movement agrees at 30, 60 and 120 FPS and settles without snapback', () => {
  const simulate = (fps) => {
    const motion = createCourierMotionState(0, 4.35);
    let accumulator = 0;
    const frames = fps * 5;
    for (let frame = 0; frame < frames; frame += 1) {
      const inputZ = frame < fps * 2 ? -1 : 0;
      accumulator = Math.min(accumulator + Math.min(1 / fps, COURIER_MAX_FRAME_DELTA_SECONDS), COURIER_MAX_FRAME_DELTA_SECONDS);
      let steps = 0;
      while (accumulator + 1e-9 >= COURIER_FIXED_STEP_SECONDS && steps < COURIER_MAX_CATCH_UP_STEPS) {
        stepCourierMotion(motion, 0, inputZ, COURIER_FIXED_STEP_SECONDS);
        accumulator -= COURIER_FIXED_STEP_SECONDS;
        steps += 1;
      }
    }
    return motion;
  };

  const at30 = simulate(30);
  const at60 = simulate(60);
  const at120 = simulate(120);
  for (const candidate of [at60, at120]) {
    assert.ok(Math.abs(candidate.x - at30.x) < 1e-8);
    assert.ok(Math.abs(candidate.z - at30.z) < 1e-8);
    assert.ok(Math.abs(candidate.velocityZ - at30.velocityZ) < 1e-8);
  }
  assert.ok(at30.z < 4.35, 'forward input moves the root toward the mailbox');
  assert.ok(at30.velocityZ < 0.001 && at30.velocityZ > -0.001, 'the courier settles to a full stop');
  assert.ok(at30.z >= COURIER_PLAYABLE_BOUNDS.minZ && at30.z <= COURIER_PLAYABLE_BOUNDS.maxZ);
});

test('courier accelerates into motion and decelerates gradually after release', () => {
  const motion = createCourierMotionState(0, 0);
  for (let step = 0; step < 120; step += 1) stepCourierMotion(motion, 0, -1, COURIER_FIXED_STEP_SECONDS);
  assert.ok(Math.abs(motion.velocityZ) > 1.5);
  const releaseZ = motion.z;
  for (let step = 0; step < 24; step += 1) stepCourierMotion(motion, 0, 0, COURIER_FIXED_STEP_SECONDS);
  assert.ok(motion.velocityZ < 0 && Math.abs(motion.velocityZ) > .5 && Math.abs(motion.velocityZ) < 1);
  assert.ok(motion.z < releaseZ, 'inertia carries the courier forward smoothly');
  assert.ok(COURIER_DECELERATION < 5, 'release deceleration stays gentle');
  for (let step = 0; step < 60; step += 1) stepCourierMotion(motion, 0, 0, COURIER_FIXED_STEP_SECONDS);
  assert.equal(motion.velocityZ, 0);
});

test('courier collision blocks the mailbox and table edges while sliding remains possible', () => {
  const mailbox = createCourierMotionState(0, -3.55);
  for (let step = 0; step < 240; step += 1) stepCourierMotion(mailbox, 0, -1, COURIER_FIXED_STEP_SECONDS);
  assert.ok(mailbox.z >= COURIER_MAILBOX_COLLISION.maxZ - 1e-9);
  assert.equal(mailbox.velocityZ, 0);
  stepCourierMotion(mailbox, 1, 0, COURIER_FIXED_STEP_SECONDS);
  assert.ok(mailbox.x > 0, 'the courier can slide around the mailbox footprint');

  const tableEdge = createCourierMotionState(COURIER_PLAYABLE_BOUNDS.maxX - .01, 0);
  for (let step = 0; step < 240; step += 1) stepCourierMotion(tableEdge, 1, 0, COURIER_FIXED_STEP_SECONDS);
  assert.equal(tableEdge.x, COURIER_PLAYABLE_BOUNDS.maxX);
  assert.equal(tableEdge.velocityX, 0);
});

test('courier ground height follows the table and raised book pages, with walk/run hysteresis', () => {
  assert.ok(Math.abs(getCourierGroundHeight(0, 3.5) - (-.22)) < 1e-6);
  assert.ok(Math.abs(getCourierGroundHeight(0, 0) - (-.015)) < 1e-6);
  const beforeBookEdge = getCourierGroundHeight(0, 2.45);
  const afterBookEdge = getCourierGroundHeight(0, 2.46);
  assert.ok(Math.abs(afterBookEdge - beforeBookEdge) < .02, 'the page edge does not cause a vertical position snap');
  assert.equal(selectCourierLocomotionState(.2, 'idle'), 'walk');
  assert.equal(selectCourierLocomotionState(1.2, 'walk'), 'run');
  assert.equal(selectCourierLocomotionState(1.0, 'run'), 'run', 'run state remains stable inside its hysteresis band');
  assert.equal(selectCourierLocomotionState(.9, 'run'), 'walk');
  assert.equal(selectCourierLocomotionState(.02, 'walk'), 'idle');
});

test('courier jump follows a stable ballistic arc and lands on the contact surface', () => {
  const gravity = 11.5;
  const initialVelocity = 4.1;
  const expectedFlight = getCourierJumpFlightDuration(initialVelocity, gravity);
  let height = 0;
  let velocity = initialVelocity;
  let peak = 0;
  let flightTime = 0;
  while (height > 0 || velocity > 0) {
    ({ height, velocity } = stepCourierJump(height, velocity, COURIER_FIXED_STEP_SECONDS, gravity));
    peak = Math.max(peak, height);
    flightTime += COURIER_FIXED_STEP_SECONDS;
    assert.ok(height >= 0, 'the character never passes below the active ground plane');
    assert.ok(flightTime < 1, 'the jump arc always completes');
  }
  assert.ok(Math.abs(flightTime - expectedFlight) <= COURIER_FIXED_STEP_SECONDS * 2);
  assert.ok(peak > .7 && peak < .8, 'jump has a visible but controlled apex');
});
