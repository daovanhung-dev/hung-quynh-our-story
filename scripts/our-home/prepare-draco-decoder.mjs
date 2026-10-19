import { mkdir, copyFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const decoderSource = resolve(root, 'node_modules/three/examples/jsm/libs/draco/gltf');
const decoderDestination = resolve(root, 'public/our-home/draco');
const decoderFiles = ['draco_decoder.js', 'draco_decoder.wasm', 'draco_wasm_wrapper.js'];

await mkdir(decoderDestination, { recursive: true });
for (const filename of decoderFiles) {
  await copyFile(resolve(decoderSource, filename), resolve(decoderDestination, filename));
}
console.log(`Prepared local Draco decoder (${decoderFiles.join(', ')}) for the connected house GLB.`);
