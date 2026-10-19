import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { HouseRoomId } from '../models/our-home.model';

export interface House3DRoom {
  readonly group: THREE.Group;
  readonly anchors: ReadonlyMap<string, THREE.Vector3>;
  readonly cameraPosition: readonly [number, number, number];
  readonly cameraTarget: readonly [number, number, number];
  readonly lamp?: THREE.PointLight;
}

type XYZ = readonly [number, number, number];
type Size3 = readonly [number, number, number];
type Paint = (context: CanvasRenderingContext2D, size: number) => void;

interface RoomMeshBatch {
  readonly material: THREE.Material;
  readonly hotspotId?: string;
  readonly geometries: THREE.BufferGeometry[];
  readonly sources: THREE.Mesh[];
}

const sharedHouseTextures = new WeakSet<THREE.Texture>();
const sharedHouseTextureCache = new Map<string, THREE.Texture>();

function getSharedHouseTexture(asset: string, colorMap = false): THREE.Texture {
  let texture = sharedHouseTextureCache.get(asset);
  if (texture) return texture;
  const url = new URL(asset, document.baseURI).toString();
  texture = new THREE.TextureLoader().load(url, () => undefined);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.repeat.set(1, 1);
  texture.colorSpace = colorMap ? THREE.SRGBColorSpace : '';
  sharedHouseTextures.add(texture);
  sharedHouseTextureCache.set(asset, texture);
  return texture;
}

function getRoseWeaveBumpTexture(): THREE.Texture {
  return getSharedHouseTexture('our-home/textures/rose-woven-upholstery.webp');
}

export function isSharedHouseTexture(texture: THREE.Texture): boolean {
  return sharedHouseTextures.has(texture);
}

const palette = {
  plum: '#69404d', deepPlum: '#432c3b', rose: '#c9878a', paleRose: '#e8b9ae', peach: '#efc5ad',
  cream: '#f9ecd8', paper: '#fff6e7', wood: '#986951', lightWood: '#bf8d6d', darkWood: '#63463f',
  green: '#718a72', lightGreen: '#a4b883', deepGreen: '#4f6d5c', gold: '#dcb56f', blue: '#87aebb',
  night: '#303953', paleBlue: '#b7d9d9', terracotta: '#c57862', charcoal: '#403d47', white: '#fffaf0'
} as const;

class RoomBuilder {
  readonly group = new THREE.Group();
  private readonly materials = new Map<string, THREE.MeshStandardMaterial>();
  private readonly unlitMaterials = new Map<string, THREE.MeshBasicMaterial>();
  private readonly textures = new Map<string, THREE.CanvasTexture>();
  private readonly leafGeometries = new Map<string, THREE.BufferGeometry>();

  constructor(readonly includeShell = true) {}

  material(color: string, roughness = 0.82, emissive = '#000000', emissiveIntensity = 0): THREE.MeshStandardMaterial {
    const key = `${color}|${roughness}|${emissive}|${emissiveIntensity}`;
    let material = this.materials.get(key);
    if (!material) {
      material = new THREE.MeshStandardMaterial({ color, roughness, emissive, emissiveIntensity });
      this.materials.set(key, material);
    }
    return material;
  }

  ceramicMaterial(color: string, roughness = .24): THREE.MeshPhysicalMaterial {
    const key = `glazed-ceramic:${color}|${roughness}`;
    let material = this.materials.get(key) as THREE.MeshPhysicalMaterial | undefined;
    if (!material) {
      material = new THREE.MeshPhysicalMaterial({ color, roughness, metalness: .015, clearcoat: roughness > .55 ? .025 : .34, clearcoatRoughness: .2 });
      this.materials.set(key, material);
    }
    return material;
  }

  lathe(parent: THREE.Object3D, name: string, position: XYZ, profile: readonly (readonly [number, number])[], color: string, hotspotId?: string, segments = 32, roughness = .24): THREE.Mesh {
    const geometry = new THREE.LatheGeometry(profile.map(([radius, height]) => new THREE.Vector2(radius, height)), segments);
    geometry.computeVertexNormals();
    return this.place(parent, new THREE.Mesh(geometry, this.ceramicMaterial(color, roughness)), name, position, hotspotId);
  }

  woodMaterial(color: string, roughness = 0.84): THREE.MeshStandardMaterial {
    return this.textureMaterial(`wood-grain:${color}`, (context, size) => woodPaint(context, size, color), roughness, .014);
  }

  textureMaterial(key: string, paint: Paint, roughness = 0.9, bumpScale = 0): THREE.MeshStandardMaterial {
    let texture = this.textures.get(key);
    if (!texture) {
      const size = 512;
      const canvas = document.createElement('canvas');
      canvas.width = size;
      canvas.height = size;
      const context = canvas.getContext('2d');
      if (!context) return this.material(palette.cream, roughness);
      paint(context, size);
      texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      this.textures.set(key, texture);
    }
    const materialKey = `texture:${key}|${roughness}|${bumpScale}`;
    let material = this.materials.get(materialKey);
    if (!material) {
      const fabricLike = key.startsWith('woven-fabric:') || key.startsWith('linen-shade:') || key.startsWith('rug-');
      const woodLike = key.startsWith('wood-grain:');
      material = fabricLike
        ? new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: texture, roughness, bumpMap: bumpScale > 0 ? texture : null, bumpScale, sheen: key.startsWith('rug-') ? .24 : .42, sheenRoughness: .93, sheenColor: '#f0d6cc', side: THREE.DoubleSide })
        : woodLike
          ? new THREE.MeshPhysicalMaterial({ color: '#ffffff', map: texture, roughness, bumpMap: bumpScale > 0 ? texture : null, bumpScale, clearcoat: .12, clearcoatRoughness: .46 })
          : new THREE.MeshStandardMaterial({ color: '#ffffff', map: texture, roughness, bumpMap: bumpScale > 0 ? texture : null, bumpScale, side: key.startsWith('leaf-veins:') ? THREE.DoubleSide : undefined });
      this.materials.set(materialKey, material);
    }
    return material;
  }

  unlitTextureMaterial(key: string, paint: Paint): THREE.MeshBasicMaterial {
    let texture = this.textures.get(key);
    if (!texture) {
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const context = canvas.getContext('2d');
      if (context) paint(context, 512);
      texture = new THREE.CanvasTexture(canvas);
      texture.colorSpace = THREE.SRGBColorSpace;
      this.textures.set(key, texture);
    }
    let material = this.unlitMaterials.get(key);
    if (!material) {
      material = new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide, toneMapped: false });
      this.unlitMaterials.set(key, material);
    }
    return material;
  }

  box(parent: THREE.Object3D, name: string, position: XYZ, size: Size3, color: string, hotspotId?: string, roughness = 0.82): THREE.Mesh {
    const smallestSide = Math.min(...size);
    const bevel = Math.min(0.065, smallestSide * 0.22);
    const geometry = smallestSide > 0.035
      ? new RoundedBoxGeometry(...size, 5, bevel)
      : new THREE.BoxGeometry(...size);
    const material = /wood|timber|walnut|oak|plank|veneer|dresser|cabinet|drawer|sideboard|tabletop|table top|shelf|bed frame|bed plinth|sill|door panel/i.test(name)
      ? this.woodMaterial(color, roughness)
      : this.material(color, roughness);
    const mesh = new THREE.Mesh(geometry, material);
    return this.place(parent, mesh, name, position, hotspotId);
  }

  texturedBox(parent: THREE.Object3D, name: string, position: XYZ, size: Size3, material: THREE.MeshStandardMaterial, hotspotId?: string): THREE.Mesh {
    const smallestSide = Math.min(...size);
    const bevel = Math.min(0.065, smallestSide * 0.22);
    const geometry = smallestSide > 0.035
      ? new RoundedBoxGeometry(...size, 5, bevel)
      : new THREE.BoxGeometry(...size);
    const mesh = new THREE.Mesh(geometry, material);
    return this.place(parent, mesh, name, position, hotspotId);
  }

  fabricBox(parent: THREE.Object3D, name: string, position: XYZ, size: Size3, color: string, hotspotId?: string): THREE.Mesh {
    const smallestSide = Math.min(...size);
    const radius = Math.min(0.16, smallestSide * 0.45);
    const geometry = smallestSide > 0.035
      ? new RoundedBoxGeometry(...size, 6, radius)
      : new THREE.BoxGeometry(...size);
    const material = this.textureMaterial(`woven-fabric:${color}`, (context, textureSize) => fabricPaint(context, textureSize, color), 0.97, .012);
    return this.place(parent, new THREE.Mesh(geometry, material), name, position, hotspotId);
  }

  paddedBox(parent: THREE.Object3D, name: string, position: XYZ, size: Size3, color: string, hotspotId?: string): THREE.Mesh {
    const geometry = createPaddedBoxGeometry(size);
    const material = this.textureMaterial(`woven-fabric:${color}`, (context, textureSize) => fabricPaint(context, textureSize, color), 0.97, .016);
    if (isRoseUpholstery(name, color) && material instanceof THREE.MeshPhysicalMaterial) {
      const cloth = material as THREE.MeshPhysicalMaterial & { bumpMap: THREE.Texture | null; bumpScale: number };
      cloth.bumpMap = getRoseWeaveBumpTexture();
      cloth.bumpScale = .009;
    }
    return this.place(parent, new THREE.Mesh(geometry, material), name, position, hotspotId);
  }

  fabricCylinder(parent: THREE.Object3D, name: string, position: XYZ, radiusTop: number, radiusBottom: number, height: number, color: string, hotspotId?: string): THREE.Mesh {
    const geometry = new THREE.CylinderGeometry(radiusTop, radiusBottom, height, 32);
    const material = this.textureMaterial(`woven-fabric:${color}`, (context, textureSize) => fabricPaint(context, textureSize, color), 0.97, .012);
    return this.place(parent, new THREE.Mesh(geometry, material), name, position, hotspotId);
  }

  pleatedShade(parent: THREE.Object3D, name: string, position: XYZ, radiusTop: number, radiusBottom: number, height: number, color: string, hotspotId?: string): THREE.Mesh {
    const geometry = createPleatedShadeGeometry(radiusTop, radiusBottom, height, 48, 24);
    const material = this.textureMaterial(`linen-shade:${color}`, (context, size) => fabricPaint(context, size, color), .94, .012);
    return this.place(parent, new THREE.Mesh(geometry, material), name, position, hotspotId);
  }

  curtainPanel(parent: THREE.Object3D, name: string, position: XYZ, width: number, height: number, color: string): THREE.Mesh {
    const geometry = createCurtainPanelGeometry(width, height, 6);
    const material = this.textureMaterial(`woven-fabric:${color}`, (context, textureSize) => fabricPaint(context, textureSize, color), .97, .01);
    return this.place(parent, new THREE.Mesh(geometry, material), name, position);
  }

  fabricSphere(parent: THREE.Object3D, name: string, position: XYZ, radius: number, color: string, scale: Size3 = [1, 1, 1], hotspotId?: string): THREE.Mesh {
    const geometry = new THREE.SphereGeometry(radius, 28, 20);
    const material = this.textureMaterial(`woven-fabric:${color}`, (context, textureSize) => fabricPaint(context, textureSize, color), 0.97, .012);
    const mesh = new THREE.Mesh(geometry, material);
    mesh.scale.set(...scale);
    return this.place(parent, mesh, name, position, hotspotId);
  }

  drapedFabric(parent: THREE.Object3D, name: string, position: XYZ, size: readonly [number, number], top: number, color: string, hotspotId?: string): THREE.Mesh {
    const geometry = createDrapedFabricGeometry(size[0], size[1], top);
    let material: THREE.MeshStandardMaterial;
    if (name === 'soft rose duvet with loose edge drape') {
      const duvetColor = getSharedHouseTexture('our-home/textures/rose-quilted-duvet.webp', true);
      const duvetHeight = getSharedHouseTexture('our-home/textures/rose-quilted-duvet-height.webp');
      duvetColor.repeat.set(5.2, 4.2);
      duvetHeight.repeat.set(5.2, 4.2);
      material = this.textureMaterial(`woven-fabric:${color}`, (context, textureSize) => fabricPaint(context, textureSize, color), .98, .006);
      material.map = duvetColor;
      material.bumpMap = duvetHeight;
      material.bumpScale = .004;
      material.side = THREE.DoubleSide;
    } else {
      material = this.textureMaterial(`woven-fabric:${color}`, (context, textureSize) => fabricPaint(context, textureSize, color), 0.97, .012);
    }
    return this.place(parent, new THREE.Mesh(geometry, material), name, position, hotspotId);
  }

  drapedThrow(parent: THREE.Object3D, name: string, position: XYZ, width: number, depth: number, drop: number, color: string, hotspotId?: string): THREE.Mesh {
    const geometry = createDrapedThrowGeometry(width, depth, drop);
    const material = this.textureMaterial(`woven-fabric:${color}`, (context, textureSize) => fabricPaint(context, textureSize, color), 0.97, .012);
    return this.place(parent, new THREE.Mesh(geometry, material), name, position, hotspotId);
  }

  sphere(parent: THREE.Object3D, name: string, position: XYZ, radius: number, color: string, scale: Size3 = [1, 1, 1], hotspotId?: string, roughness = 0.76): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 14), this.material(color, roughness));
    mesh.scale.set(...scale);
    return this.place(parent, mesh, name, position, hotspotId);
  }

  leaf(parent: THREE.Object3D, name: string, position: XYZ, length: number, width: number, color: string, rotation: XYZ, hotspotId?: string): THREE.Mesh {
    const geometryKey = `${length.toFixed(2)}|${width.toFixed(2)}`;
    let geometry = this.leafGeometries.get(geometryKey);
    if (!geometry) {
      geometry = createLeafGeometry(length, width);
      this.leafGeometries.set(geometryKey, geometry);
    }
    const materialKey = `leaf:${color}`;
    let material = this.materials.get(materialKey);
    if (!material) {
      material = this.textureMaterial(`leaf-veins:${color}`, (context, textureSize) => leafPaint(context, textureSize, color), .78, .014);
      this.materials.set(materialKey, material);
    }
    const leaf = new THREE.Mesh(geometry, material);
    leaf.rotation.x = rotation[0];
    leaf.rotation.y = rotation[1];
    leaf.rotation.z = rotation[2];
    return this.place(parent, leaf, name, position, hotspotId);
  }

  cylinder(parent: THREE.Object3D, name: string, position: XYZ, topRadius: number, bottomRadius: number, height: number, color: string, hotspotId?: string, radialSegments = 24): THREE.Mesh {
    const material = /wood|timber|walnut|oak|plank|veneer/i.test(name)
      ? this.woodMaterial(color, 0.84)
      : this.material(color, 0.76);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(topRadius, bottomRadius, height, radialSegments), material);
    return this.place(parent, mesh, name, position, hotspotId);
  }

  torus(parent: THREE.Object3D, name: string, position: XYZ, radius: number, tube: number, color: string, hotspotId?: string, ceramic = false): THREE.Mesh {
    const material = ceramic ? this.ceramicMaterial(color) : this.material(color, .34, '#000000', 0);
    return this.place(parent, new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 12, 40), material), name, position, hotspotId);
  }

  softShadow(parent: THREE.Object3D, name: string, x: number, z: number, width: number, depth: number, opacity = 0.64): THREE.Mesh {
    // Shadows must sit above the rug surface; the old floor height hid them beneath rugs.
    return this.softLayer(parent, name, [x, 0.079, z], width, depth, '#392934', [-Math.PI / 2, 0, 0], opacity, 'shadow', true);
  }

  softLightPool(
    parent: THREE.Object3D,
    name: string,
    position: XYZ,
    width: number,
    height: number,
    color: string,
    rotation: XYZ,
    fixtureId: string,
    enabled = true
  ): THREE.Mesh {
    const mesh = this.softLayer(parent, name, position, width, height, color, rotation, 0.86, 'light', enabled);
    mesh.userData['fixtureId'] = fixtureId;
    return mesh;
  }

  private softLayer(
    parent: THREE.Object3D,
    name: string,
    position: XYZ,
    width: number,
    height: number,
    color: string,
    rotation: XYZ,
    opacity: number,
    kind: 'shadow' | 'light',
    visible: boolean
  ): THREE.Mesh {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 256;
    const context = canvas.getContext('2d');
    if (context) paintSoftLayer(context, 256, color, kind);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({ map: texture, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    mesh.name = name;
    mesh.position.set(...position);
    mesh.rotation.x = rotation[0];
    mesh.rotation.y = rotation[1];
    mesh.rotation.z = rotation[2];
    mesh.visible = visible;
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    mesh.userData['shadowLayer'] = true;
    parent.add(mesh);
    return mesh;
  }

  plane(parent: THREE.Object3D, name: string, position: XYZ, width: number, height: number, material: THREE.Material, rotation: XYZ = [0, 0, 0], hotspotId?: string): THREE.Mesh {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), material);
    mesh.rotation.x = rotation[0];
    mesh.rotation.y = rotation[1];
    mesh.rotation.z = rotation[2];
    return this.place(parent, mesh, name, position, hotspotId);
  }

  groupAt(parent: THREE.Object3D, name: string, position: XYZ, hotspotId?: string): THREE.Group {
    const group = new THREE.Group();
    group.name = name;
    group.position.set(...position);
    if (hotspotId) group.userData['hotspotId'] = hotspotId;
    parent.add(group);
    return group;
  }

  private place<T extends THREE.Mesh>(parent: THREE.Object3D, mesh: T, name: string, position: XYZ, hotspotId?: string): T {
    mesh.name = name;
    mesh.position.set(...position);
    if (hotspotId) mesh.userData['hotspotId'] = hotspotId;
    parent.add(mesh);
    return mesh;
  }
}

function artPaint(kind: string, colors: readonly string[]): Paint {
  return (ctx, size) => {
    ctx.fillStyle = colors[0];
    ctx.fillRect(0, 0, size, size);
    if (kind === 'night') {
      const gradient = ctx.createLinearGradient(0, 0, 0, size);
      gradient.addColorStop(0, '#283650'); gradient.addColorStop(1, '#65778c');
      ctx.fillStyle = gradient; ctx.fillRect(0, 0, size, size);
      ctx.fillStyle = '#f7dfae'; ctx.beginPath(); ctx.arc(size * .72, size * .25, size * .09, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#283650'; ctx.beginPath(); ctx.arc(size * .76, size * .22, size * .085, 0, Math.PI * 2); ctx.fill();
      for (const [x, y, r] of [[.18,.2,3],[.38,.12,2],[.54,.32,2],[.87,.44,3],[.27,.42,2]] as const) {
        ctx.fillStyle = '#fff0c8'; ctx.beginPath(); ctx.arc(x * size, y * size, r, 0, Math.PI * 2); ctx.fill();
      }
      return;
    }
    if (kind === 'landscape' || kind === 'balcony') {
      ctx.fillStyle = colors[1]; ctx.fillRect(0, size * .55, size, size * .45);
      ctx.fillStyle = colors[2]; ctx.beginPath(); ctx.moveTo(0, size * .68); ctx.lineTo(size * .28, size * .35); ctx.lineTo(size * .54, size * .68); ctx.fill();
      ctx.fillStyle = colors[3] ?? '#7f9c82'; ctx.beginPath(); ctx.moveTo(size * .34, size * .7); ctx.lineTo(size * .68, size * .28); ctx.lineTo(size, size * .7); ctx.fill();
      ctx.fillStyle = '#f5d7a0'; ctx.beginPath(); ctx.arc(size * .76, size * .22, size * .09, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff3d8'; ctx.fillRect(0, size * .82, size, size * .06);
      return;
    }
    ctx.fillStyle = colors[1];
    ctx.beginPath(); ctx.ellipse(size * .5, size * .58, size * .18, size * .24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = colors[2]; ctx.lineWidth = size * .035; ctx.beginPath(); ctx.moveTo(size * .5, size * .83); ctx.lineTo(size * .5, size * .68); ctx.stroke();
    for (const [x, y] of [[.34,.39],[.63,.42],[.42,.54],[.59,.59],[.5,.31]] as const) {
      ctx.fillStyle = colors[3] ?? '#f4d7b7'; ctx.beginPath(); ctx.arc(x * size, y * size, size * .07, 0, Math.PI * 2); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(size * .12, size * .12); ctx.lineTo(size * .88, size * .12); ctx.stroke();
  };
}

function rugPaint(colors: readonly string[], pattern: 'floral' | 'stripe' | 'diamond' = 'floral'): Paint {
  return (ctx, size) => {
    ctx.fillStyle = colors[0]; ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = colors[1]; ctx.lineWidth = 12; ctx.strokeRect(18, 18, size - 36, size - 36);
    ctx.strokeStyle = colors[2]; ctx.lineWidth = 3; ctx.strokeRect(34, 34, size - 68, size - 68);
    if (pattern === 'stripe') {
      for (let x = 54; x < size; x += 54) { ctx.fillStyle = x % 108 ? colors[1] : colors[2]; ctx.globalAlpha = .55; ctx.fillRect(x, 55, 18, size - 110); }
    } else if (pattern === 'diamond') {
      ctx.strokeStyle = colors[2]; ctx.lineWidth = 3;
      for (let x = 70; x < size - 50; x += 58) for (let y = 70; y < size - 50; y += 58) {
        ctx.beginPath(); ctx.moveTo(x, y - 16); ctx.lineTo(x + 16, y); ctx.lineTo(x, y + 16); ctx.lineTo(x - 16, y); ctx.closePath(); ctx.stroke();
      }
    } else {
      for (let x = 70; x < size - 50; x += 75) for (let y = 70; y < size - 50; y += 75) {
        ctx.fillStyle = colors[2]; ctx.beginPath(); ctx.arc(x, y, 8, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = colors[1]; for (let angle = 0; angle < 6; angle += 1) {
          const a = angle * Math.PI / 3; ctx.beginPath(); ctx.arc(x + Math.cos(a) * 12, y + Math.sin(a) * 12, 6, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
    ctx.globalAlpha = 1;
  };
}

function fabricPaint(context: CanvasRenderingContext2D, size: number, baseColor: string): void {
  context.fillStyle = baseColor;
  context.fillRect(0, 0, size, size);
  // Slightly larger, irregular yarn lines keep woven cloth legible at the diorama's camera distance.
  for (let offset = 0; offset < size; offset += 8) {
    context.strokeStyle = offset % 16 === 0 ? 'rgba(255,245,231,.16)' : 'rgba(84,53,62,.075)';
    context.lineWidth = offset % 3 === 0 ? 1.5 : 1;
    context.beginPath(); context.moveTo(offset, 0); context.lineTo(offset, size); context.stroke();
    context.strokeStyle = offset % 16 === 0 ? 'rgba(255,245,231,.12)' : 'rgba(84,53,62,.065)';
    context.beginPath(); context.moveTo(0, offset + Math.sin(offset * .13) * 1.2); context.lineTo(size, offset - Math.sin(offset * .13) * 1.2); context.stroke();
  }
  for (let index = 0; index < 420; index += 1) {
    const x = (index * 73) % size;
    const y = (index * 139) % size;
    context.fillStyle = index % 2 ? 'rgba(255,255,255,.15)' : 'rgba(88,58,64,.11)';
    context.fillRect(x, y, 1 + index % 3, 1 + (index % 4 === 0 ? 1 : 0));
  }
}

function createPaddedBoxGeometry(size: Size3): THREE.BufferGeometry {
  const [width, height, depth] = size;
  const minSide = Math.min(...size);
  const geometry = new RoundedBoxGeometry(width, height, depth, 10, Math.min(.2, minSide * .48));
  const positions = geometry.attributes['position'].array as Float32Array;
  const puff = Math.min(.095, height * .2);
  for (let index = 0; index < positions.length; index += 3) {
    const x = positions[index];
    const y = positions[index + 1];
    const z = positions[index + 2];
    const xDistance = Math.min(1, Math.abs(x) / Math.max(.001, width * .5));
    const zDistance = Math.min(1, Math.abs(z) / Math.max(.001, depth * .5));
    const face = Math.max(0, 1 - Math.max(xDistance, zDistance));
    const smoothFace = face * face * (3 - 2 * face);
    const topWeight = Math.max(0, Math.min(1, (Math.abs(y) / Math.max(.001, height * .5) - .28) / .72));
    const edgeSeam = Math.exp(-Math.pow((Math.max(xDistance, zDistance) - .82) / .055, 2)) * puff * .18;
    const softWrinkle = Math.sin((x + z) * 18) * .0035 * smoothFace;
    positions[index + 1] = y + Math.sign(y || 1) * (puff * smoothFace - edgeSeam) * topWeight + softWrinkle * topWeight;
  }
  geometry.computeVertexNormals();
  return geometry;
}

function isRoseUpholstery(name: string, color: string): boolean {
  if (!/sofa|pillow|upholstered|mattress|duvet|throw/i.test(name) || !/^#[\da-f]{6}$/i.test(color)) return false;
  const red = Number.parseInt(color.slice(1, 3), 16);
  const green = Number.parseInt(color.slice(3, 5), 16);
  const blue = Number.parseInt(color.slice(5, 7), 16);
  return red >= 155 && red <= 225 && green < 185 && red > green * 1.18 && red > blue * 1.08;
}

function plasterPaint(context: CanvasRenderingContext2D, size: number, baseColor: string): void {
  context.fillStyle = baseColor;
  context.fillRect(0, 0, size, size);
  const washes = [
    { x: .18, y: .22, radius: .28, color: 'rgba(255,244,224,.2)' },
    { x: .77, y: .31, radius: .32, color: 'rgba(190,116,103,.08)' },
    { x: .4, y: .8, radius: .34, color: 'rgba(255,220,191,.13)' },
    { x: .91, y: .84, radius: .24, color: 'rgba(121,77,75,.055)' }
  ];
  for (const wash of washes) {
    const gradient = context.createRadialGradient(size * wash.x, size * wash.y, 2, size * wash.x, size * wash.y, size * wash.radius);
    gradient.addColorStop(0, wash.color);
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, size, size);
  }
  for (let index = 0; index < 900; index += 1) {
    const x = (index * 71) % size;
    const y = (index * 137) % size;
    context.fillStyle = index % 4 ? 'rgba(255,246,232,.11)' : 'rgba(119,75,70,.065)';
    context.fillRect(x, y, index % 7 === 0 ? 3 : 1.5, index % 5 === 0 ? 2 : 1);
  }
  for (let row = 0; row < 36; row += 1) {
    const y = row * size / 36;
    context.beginPath();
    context.moveTo(0, y);
    for (let x = 0; x <= size; x += 28) context.lineTo(x, y + Math.sin(x * .019 + row * .7) * 1.8);
    context.strokeStyle = row % 3 ? 'rgba(255,249,239,.055)' : 'rgba(125,79,72,.035)';
    context.lineWidth = 1;
    context.stroke();
  }
}

function woodPaint(context: CanvasRenderingContext2D, size: number, baseColor: string): void {
  context.fillStyle = baseColor;
  context.fillRect(0, 0, size, size);
  const grain = context.createLinearGradient(0, 0, 0, size);
  grain.addColorStop(0, 'rgba(255,244,224,.10)');
  grain.addColorStop(.5, 'rgba(255,238,214,.015)');
  grain.addColorStop(1, 'rgba(54,31,25,.12)');
  context.fillStyle = grain;
  context.fillRect(0, 0, size, size);
  for (let band = 0; band < 22; band += 1) {
    const y = band * size / 22;
    context.beginPath();
    context.moveTo(0, y);
    for (let x = 0; x <= size; x += 24) {
      const wave = Math.sin(x * .035 + band * 1.7) * 2.3 + Math.sin(x * .012 - band) * 1.4;
      context.lineTo(x, y + wave);
    }
    context.strokeStyle = band % 4 === 0 ? 'rgba(75,43,31,.13)' : 'rgba(255,236,207,.07)';
    context.lineWidth = band % 4 === 0 ? 1.2 : .65;
    context.stroke();
  }
  for (const [x, y, rx, ry] of [[.21,.3,18,5],[.73,.68,13,4],[.54,.12,10,3]] as const) {
    context.beginPath();
    context.ellipse(x * size, y * size, rx, ry, -.05, 0, Math.PI * 2);
    context.strokeStyle = 'rgba(68,38,30,.13)';
    context.lineWidth = 1;
    context.stroke();
  }
}

function shiftColor(color: string, amount: number): string {
  const value = color.slice(1);
  const channels = [0, 2, 4].map((offset) => Number.parseInt(value.slice(offset, offset + 2), 16));
  const shifted = channels.map((channel) => Math.round(amount >= 0 ? channel + (255 - channel) * amount : channel * (1 + amount)));
  return `#${shifted.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
}

function leafPaint(context: CanvasRenderingContext2D, size: number, color: string): void {
  const gradient = context.createLinearGradient(0, 0, size, 0);
  gradient.addColorStop(0, shiftColor(color, -.28));
  gradient.addColorStop(.3, shiftColor(color, -.06));
  gradient.addColorStop(.52, shiftColor(color, .22));
  gradient.addColorStop(.76, shiftColor(color, .03));
  gradient.addColorStop(1, shiftColor(color, -.24));
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);

  context.strokeStyle = 'rgba(230,235,190,.58)';
  context.lineWidth = Math.max(1.5, size * .008);
  context.beginPath();
  context.moveTo(size * .5, size * .02);
  context.lineTo(size * .5, size * .98);
  context.stroke();

  for (let vein = 1; vein <= 8; vein += 1) {
    const y = size * (vein / 9);
    const reach = size * (.08 + (vein % 3) * .018);
    context.strokeStyle = vein % 2 ? 'rgba(232,238,196,.36)' : 'rgba(47,80,55,.28)';
    context.lineWidth = Math.max(1, size * .0045);
    for (const side of [-1, 1]) {
      context.beginPath();
      context.moveTo(size * .5, y);
      context.lineTo(size * .5 + side * reach, y + size * .045);
      context.stroke();
    }
  }

  for (let fleck = 0; fleck < 52; fleck += 1) {
    const x = (fleck * 83) % size;
    const y = (fleck * 137) % size;
    context.fillStyle = fleck % 2 ? 'rgba(239,234,183,.12)' : 'rgba(32,67,47,.1)';
    context.fillRect(x, y, Math.max(1, size * .006), Math.max(1, size * .009));
  }
}

function paintSoftLayer(context: CanvasRenderingContext2D, size: number, color: string, kind: 'shadow' | 'light'): void {
  const normalized = color.startsWith('#') ? color.slice(1) : color;
  const hex = normalized.length === 3 ? normalized.split('').map((channel) => channel + channel).join('') : normalized;
  const red = Number.parseInt(hex.slice(0, 2), 16);
  const green = Number.parseInt(hex.slice(2, 4), 16);
  const blue = Number.parseInt(hex.slice(4, 6), 16);
  const centerAlpha = kind === 'light' ? .68 : .56;
  const middleAlpha = kind === 'light' ? .4 : .27;
  const gradient = context.createRadialGradient(size * .5, size * .49, size * .015, size * .5, size * .5, size * .49);
  gradient.addColorStop(0, `rgba(${red},${green},${blue},${centerAlpha})`);
  gradient.addColorStop(.35, `rgba(${red},${green},${blue},${middleAlpha})`);
  gradient.addColorStop(.72, `rgba(${red},${green},${blue},${kind === 'light' ? .045 : .03})`);
  gradient.addColorStop(1, `rgba(${red},${green},${blue},0)`);
  context.fillStyle = gradient;
  context.fillRect(0, 0, size, size);
}

function createDrapedFabricGeometry(width: number, depth: number, top: number): THREE.BufferGeometry {
  const columns = 72;
  const rows = 52;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row += 1) {
    const v = row / rows;
    for (let column = 0; column <= columns; column += 1) {
      const u = column / columns;
      const edge = Math.max(0, 1 - Math.min(u, 1 - u, v, 1 - v) / 0.1);
      const drapeT = THREE.MathUtils.clamp((v - .76) / .24, 0, 1);
      const frontDrape = drapeT * drapeT * (3 - 2 * drapeT);
      const broadFold = Math.sin(u * Math.PI * 4 + Math.sin(v * Math.PI * 2) * .35) * .01
        + Math.sin(u * Math.PI * 9 + v * Math.PI * 1.6) * .004
        + Math.sin(v * Math.PI * 4 - u * Math.PI * 2) * .005;
      const gatheredEdge = Math.sin(u * Math.PI * 8 + .4) * .004 * frontDrape;
      const edgeSoftness = edge * edge * .016;
      const y = top + broadFold - edgeSoftness - frontDrape * (.27 + gatheredEdge);
      const frontZ = Math.max(0, v - .76) / .24 * .25;
      positions.push((u - 0.5) * width, y, (v - 0.5) * depth + frontZ);
      uvs.push(u, v);
    }
  }
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const a = row * (columns + 1) + column;
      const b = a + 1;
      const c = a + columns + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createDrapedThrowGeometry(width: number, depth: number, drop: number): THREE.BufferGeometry {
  const columns = 16;
  const rows = 28;
  const foldStart = .6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row += 1) {
    const t = row / rows;
    for (let column = 0; column <= columns; column += 1) {
      const u = column / columns;
      const sideFold = Math.sin(u * Math.PI * 7) * .024 + Math.sin(u * Math.PI * 13) * .01;
      const softFold = Math.sin(t * Math.PI * 8 + u * Math.PI * 2) * .022;
      const x = (u - .5) * width;
      const z = t <= foldStart
        ? -depth * .46 + (t / foldStart) * depth * .6 + sideFold
        : depth * .14 + sideFold;
      const y = t <= foldStart
        ? .015 + softFold - Math.sin(u * Math.PI) * .045
        : -((t - foldStart) / (1 - foldStart)) * drop + softFold;
      positions.push(x, y, z);
      uvs.push(u, t);
    }
  }
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const a = row * (columns + 1) + column;
      const b = a + 1;
      const c = a + columns + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createPleatedShadeGeometry(radiusTop: number, radiusBottom: number, height: number, segments: number, pleats: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= 3; row += 1) {
    const t = row / 3;
    const radius = radiusBottom + (radiusTop - radiusBottom) * t;
    for (let segment = 0; segment <= segments; segment += 1) {
      const angle = segment / segments * Math.PI * 2;
      const pleatedRadius = radius * (1 + Math.cos(angle * pleats) * .014);
      positions.push(Math.cos(angle) * pleatedRadius, (t - .5) * height, Math.sin(angle) * pleatedRadius);
      uvs.push(segment / segments, t);
    }
  }
  for (let row = 0; row < 3; row += 1) {
    for (let segment = 0; segment < segments; segment += 1) {
      const a = row * (segments + 1) + segment;
      const b = a + 1;
      const c = a + segments + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const topCenter = positions.length / 3;
  positions.push(0, height / 2, 0);
  uvs.push(.5, .5);
  const topRing = 3 * (segments + 1);
  for (let segment = 0; segment < segments; segment += 1) {
    indices.push(topCenter, topRing + segment + 1, topRing + segment);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function createCurtainPanelGeometry(width: number, height: number, folds: number): THREE.BufferGeometry {
  const columns = 36;
  const rows = 20;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row += 1) {
    const v = row / rows;
    for (let column = 0; column <= columns; column += 1) {
      const u = column / columns;
      const depth = Math.cos(u * Math.PI * folds * 2) * .035 + Math.sin(u * Math.PI * 4 + v) * .008;
      const hemWave = Math.sin(u * Math.PI * folds * 2) * .022 * Math.pow(v, 5);
      positions.push((u - .5) * width, (.5 - v) * height + hemWave, depth * (.88 + .12 * Math.cos(v * Math.PI)));
      uvs.push(u, v);
    }
  }
  for (let row = 0; row < rows; row += 1) for (let column = 0; column < columns; column += 1) {
    const a = row * (columns + 1) + column;
    const b = a + 1;
    const c = a + columns + 1;
    const d = c + 1;
    indices.push(a, c, b, b, c, d);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addShell(b: RoomBuilder, floor = '#d9b7a1'): void {
  if (!b.includeShell) return;
  const shell = new THREE.Group();
  shell.name = 'room-focus-shell';
  b.group.add(shell);
  b.box(shell, 'deep plum display base', [0, -.36, 0], [6.64, .32, 5.2], palette.deepPlum);
  b.box(shell, 'thin brass base inlay', [0, -.17, 0], [6.58, .055, 5.14], palette.gold, undefined, .5);
  b.box(shell, 'painted room floor', [0, -.055, 0], [6.42, .2, 4.98], floor);
  for (let z = -1.95; z <= 1.8; z += .53) b.box(shell, `floorboard seam ${z.toFixed(1)}`, [0, .052, z], [6.15, .008, .018], '#a87867');
  const plaster = (color: string): THREE.MeshStandardMaterial => b.textureMaterial(`warm-plaster:${color}`, (context, size) => plasterPaint(context, size, color), .97, .014);
  b.texturedBox(shell, 'back plaster wall', [0, 1.72, -2.4], [6.24, 3.48, .18], plaster('#f0d3bf'));
  b.texturedBox(shell, 'left painted wall', [-3.12, 1.28, -.03], [.18, 2.62, 4.7], plaster('#dfb8a9'));
  b.box(shell, 'back wall wooden cap', [0, 3.5, -2.36], [6.32, .13, .26], palette.wood);
  b.box(shell, 'left wall wooden cap', [-3.12, 2.62, -.02], [.25, .13, 4.78], palette.wood);
}

function addRug(b: RoomBuilder, name: string, x: number, z: number, width: number, depth: number, colors: readonly string[], pattern: 'floral' | 'stripe' | 'diamond' = 'floral'): void {
  const roseFloral = name === 'living room' || name === 'bedroom rose and cream';
  const mat = roseFloral
    ? new THREE.MeshPhysicalMaterial({
      color: '#ffffff',
      map: getSharedHouseTexture('our-home/textures/rose-floral-rug.webp', true),
      bumpMap: getSharedHouseTexture('our-home/textures/rose-floral-rug-height.webp'),
      bumpScale: .009,
      roughness: .97,
      sheen: .2,
      sheenRoughness: .94,
      sheenColor: '#f0d6cc',
      side: THREE.DoubleSide
    })
    : b.textureMaterial(`rug-${colors.join('-')}-${pattern}`, rugPaint(colors, pattern), .96, .009);
  b.plane(b.group, `${name} woven patterned rug`, [x, .062, z], width, depth, mat, [-Math.PI / 2, 0, 0]);
  b.box(b.group, `${name} rug fringe front`, [x, .064, z + depth / 2 - .035], [width * .86, .014, .13], colors[2]);
  b.box(b.group, `${name} rug fringe back`, [x, .064, z - depth / 2 + .035], [width * .86, .014, .13], colors[2]);
}

function addArt(b: RoomBuilder, x: number, y: number, z: number, width: number, height: number, id: string, kind: string, colors: readonly string[], hotspotId?: string): THREE.Group {
  const frame = b.groupAt(b.group, `${id} complete picture frame`, [x, y, z], hotspotId);
  b.box(frame, `${id} gilt frame`, [0, 0, 0], [width, height, .11], palette.gold, hotspotId, .55);
  b.box(frame, `${id} warm cream mount`, [0, 0, .067], [width - .16, height - .16, .035], palette.paper, hotspotId);
  const art = b.textureMaterial(`art-${kind}-${colors.join('-')}`, artPaint(kind, colors));
  b.plane(frame, `${id} hand-painted art`, [0, 0, .09], width - .25, height - .25, art, [0, 0, 0], hotspotId);
  return frame;
}

function addSideWallArt(b: RoomBuilder, z: number, y: number, width: number, height: number, id: string, kind: string, colors: readonly string[]): void {
  const frame = addArt(b, 0, 0, 0, width, height, id, kind, colors, 'photo-wall');
  frame.position.set(-3.0, y, z);
  frame.rotation.y = Math.PI / 2;
}

function addWindow(b: RoomBuilder, x: number, y: number, z: number, width: number, height: number, id?: string, night = false): void {
  const hot = id;
  const glassMat = b.textureMaterial(night ? 'night-window' : 'day-window', (ctx, size) => {
    const gradient = ctx.createLinearGradient(0, 0, 0, size);
    gradient.addColorStop(0, night ? '#27334e' : '#80b8c4'); gradient.addColorStop(1, night ? '#737991' : '#d7e5d1');
    ctx.fillStyle = gradient; ctx.fillRect(0, 0, size, size);
    if (night) {
      ctx.fillStyle = '#fae4bd'; ctx.beginPath(); ctx.arc(size * .68, size * .27, size * .085, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#27334e'; ctx.beginPath(); ctx.arc(size * .73, size * .24, size * .08, 0, Math.PI * 2); ctx.fill();
      for (const [sx, sy] of [[.2,.2],[.48,.14],[.83,.42],[.28,.54],[.8,.68]] as const) { ctx.fillStyle = '#fff1cf'; ctx.fillRect(size * sx, size * sy, 5, 5); }
    } else {
      ctx.fillStyle = '#d8e8cb'; ctx.fillRect(0, size * .66, size, size * .34);
      ctx.fillStyle = '#82a982'; for (const [tx, th] of [[.17,.27],[.32,.39],[.76,.31],[.9,.22]] as const) ctx.fillRect(size * tx, size * (.66 - th), size * .12, size * th);
      ctx.fillStyle = '#fae1a8'; ctx.beginPath(); ctx.arc(size * .75, size * .24, size * .09, 0, Math.PI * 2); ctx.fill();
    }
  }, .5);
  const depth = .22;
  b.box(b.group, `${id ?? 'window'} deep timber surround`, [x, y, z], [width + .28, height + .28, depth], palette.darkWood, hot);
  b.box(b.group, `${id ?? 'window'} linen inner reveal`, [x, y, z + .12], [width + .07, height + .07, .045], palette.cream, hot);
  b.plane(b.group, `${id ?? 'window'} glass with view`, [x, y, z + .15], width, height, glassMat, [0, 0, 0], hot);
  b.box(b.group, `${id ?? 'window'} center mullion`, [x, y, z + .17], [.055, height, .04], palette.paper, hot);
  b.box(b.group, `${id ?? 'window'} cross rail`, [x, y, z + .17], [width, .055, .04], palette.paper, hot);
  b.box(b.group, `${id ?? 'window'} broad sill`, [x, y - height / 2 - .13, z + .22], [width + .46, .12, .37], palette.lightWood, hot);
}

function addCurtains(b: RoomBuilder, x: number, y: number, z: number, width: number, height: number, colors: readonly [string, string] = ['#ad7480', '#bc7c85']): void {
  b.cylinder(b.group, 'brass curtain rod', [x, y + height / 2 + .14, z + .2], .035, .035, width + .56, palette.gold, undefined, 10).rotation.z = Math.PI / 2;
  for (const side of [-1, 1]) {
    const panelX = x + side * width * .39;
    b.curtainPanel(b.group, `soft linen curtain panel ${side}`, [panelX, y, z + .19], width * .28, height + .22, side < 0 ? colors[0] : colors[1]);
    b.fabricBox(b.group, `curtain tie ${side}`, [panelX, y - .04, z + .3], [width * .25, .045, .14], '#d4b070');
  }
}

function createLeafGeometry(length: number, width: number): THREE.BufferGeometry {
  const rows = 14;
  const columns = 6;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row += 1) {
    const t = row / rows;
    const halfWidth = Math.sin(t * Math.PI) * width * (.72 + .28 * (1 - t));
    for (let column = 0; column <= columns; column += 1) {
      const across = column / columns * 2 - 1;
      const ridge = (1 - across * across) * Math.sin(t * Math.PI) * .065;
      positions.push(across * halfWidth, t * length, ridge);
      uvs.push(column / columns, t);
    }
  }
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const a = row * (columns + 1) + column;
      const b = a + 1;
      const c = a + columns + 1;
      const d = c + 1;
      indices.push(a, c, b, b, c, d);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

function addPlant(b: RoomBuilder, x: number, z: number, kind: 'broad' | 'flowers' | 'tall' = 'broad', hotspotId?: string, baseY = 0): void {
  const plant = b.groupAt(b.group, `${kind} potted plant`, [x, baseY, z], hotspotId);
  if (baseY > 0) plant.scale.setScalar(.52);
  b.lathe(plant, 'hand-thrown tapered terracotta planter', [0, 0, 0], [
    [0, .045], [.14, .045], [.18, .075], [.2, .14], [.27, .43], [.29, .47], [.31, .48],
    [.31, .52], [.245, .52], [.235, .47], [.18, .13], [.14, .095], [0, .095]
  ], '#bd765e', hotspotId, 32, .82);
  b.cylinder(plant, 'dark potting soil', [0, .5, 0], .235, .235, .035, '#51403a', hotspotId, 24);
  if (kind === 'flowers') {
    const bloomColors = ['#e7a0a5', '#f1d79a', '#f5c6ad', '#f2e8cc', '#d98996'];
    for (let i = 0; i < 5; i += 1) {
      const a = i * 2.399, fx = Math.cos(a) * (.12 + (i % 2) * .09), fz = Math.sin(a) * (.12 + (i % 2) * .09), fy = 1.01 + (i % 3) * .11;
      b.cylinder(plant, `flower green stem ${i}`, [fx * .55, .79, fz * .55], .012, .014, .5 + (i % 2) * .08, palette.deepGreen, hotspotId, 6);
      b.leaf(plant, `flower stem leaf ${i}-a`, [fx - .09, .83, fz], .23, .09, palette.lightGreen, [.04, a, -.48], hotspotId);
      b.leaf(plant, `flower stem leaf ${i}-b`, [fx + .02, .91, fz - .04], .2, .075, palette.green, [-.04, a + 1.1, .38], hotspotId);
      for (let petal = 0; petal < 6; petal += 1) {
        const angle = petal * Math.PI / 3;
        const bloom = b.sphere(plant, `flower petal ${i}-${petal}`, [fx + Math.cos(angle) * .073, fy, fz + Math.sin(angle) * .073], .075, bloomColors[i % bloomColors.length], [.96, .5, .72], hotspotId);
        bloom.rotation.y = -angle;
      }
      b.sphere(plant, `flower center ${i}`, [fx, fy + .015, fz], .04, '#e3b95f', [.9, .65, .9], hotspotId);
    }
  } else {
    const tall = kind === 'tall';
    const height = tall ? 2.05 : 1.12;
    b.cylinder(plant, 'woody plant stem', [0, .58 + height * .42, 0], .035, .045, height * .84, palette.darkWood, hotspotId, 7);
    const count = tall ? 32 : 28;
    for (let i = 0; i < count; i += 1) {
      const angle = i * 2.399;
      const level = .64 + (i % (tall ? 9 : 7)) * (tall ? .18 : .095);
      const length = (tall ? .59 : .43) + (i % 4) * .065;
      const lean = .34 + (i % 5) * .13;
      const spread = .12 + (i % 4) * .045;
      const color = i % 5 === 0 ? '#9dae79' : i % 4 === 0 ? '#829a70' : i % 3 === 0 ? '#91a17a' : palette.green;
      b.leaf(
        plant,
        `pointed veined foliage ${i}`,
        [Math.cos(angle) * spread, level, Math.sin(angle) * spread],
        length,
        tall ? .24 : .29,
        color,
        [Math.sin(angle) * .12, angle, -lean],
        hotspotId
      );
    }
  }
}

function addTrailingVine(b: RoomBuilder, name: string, origin: XYZ, length: number, direction: -1 | 1): void {
  const vine = b.groupAt(b.group, `${name} trailing vine`, origin);
  const points = [
    new THREE.Vector3(0, .04, 0),
    new THREE.Vector3(direction * .12, -length * .18, .015),
    new THREE.Vector3(direction * .29, -length * .42, .03),
    new THREE.Vector3(direction * .35, -length * .65, .045),
    new THREE.Vector3(direction * .2, -length * .83, .06),
    new THREE.Vector3(-direction * .02, -length, .075)
  ];
  for (let index = 0; index < points.length - 1; index += 1) {
    const start = points[index];
    const end = points[index + 1];
    const segment = end.clone().sub(start);
    const segmentLength = Math.sqrt(segment.lengthSq());
    const stem = b.cylinder(vine, `${name} fine stem segment ${index + 1}`, [
      (start.x + end.x) / 2,
      (start.y + end.y) / 2,
      (start.z + end.z) / 2
    ], .012, .012, segmentLength, '#526e51', undefined, 6);
    stem.rotation.x = Math.asin(segment.z / segmentLength);
    stem.rotation.z = Math.atan2(-segment.x, segment.y);
  }
  const leafColors = ['#607f5f', '#77946b', '#8aa276', '#6f8b61'];
  for (let index = 0; index < 16; index += 1) {
    const t = .05 + index * .06;
    const segmentPosition = t * (points.length - 1);
    const point = new THREE.Vector3().lerpVectors(
      points[Math.floor(segmentPosition)],
      points[Math.min(points.length - 1, Math.floor(segmentPosition) + 1)],
      segmentPosition % 1
    );
    const side = index % 2 ? 1 : -1;
    const leaf = b.leaf(
      vine,
      `${name} soft ivy leaf ${index + 1}`,
      [point.x + side * (.12 + (index % 3) * .025), point.y, point.z + .015 + (index % 2) * .025],
      .27 + (index % 3) * .035,
      .14 + (index % 2) * .02,
      leafColors[index % leafColors.length],
      [.08 * side, side * .18, side * .72],
    );
    leaf.rotation.y = side * .12 + (index % 3 - 1) * .05;
  }
}

function addBooks(b: RoomBuilder, x: number, y: number, z: number, count = 4, horizontal = false): void {
  const colors = ['#a85f68', '#557d79', '#d1a568', '#72647f', '#dfb3a5'];
  for (let i = 0; i < count; i += 1) {
    const color = colors[i % colors.length];
    if (horizontal) {
      b.box(b.group, `stacked book cover ${i}`, [x, y + i * .09, z], [.55, .075, .36], color, undefined, .9);
      b.box(b.group, `stacked book pages ${i}`, [x, y + .045 + i * .09, z + .01], [.49, .02, .31], palette.paper);
    } else {
      const h = .42 + (i % 3) * .08;
      b.box(b.group, `upright book spine ${i}`, [x + i * .15, y + h / 2, z], [.13, h, .32], color, undefined, .9);
      b.box(b.group, `book title inset ${i}`, [x + i * .15, y + h * .63, z + .165], [.085, .1, .012], palette.gold, undefined, .55);
    }
  }
}

function addShelf(b: RoomBuilder, x: number, y: number, z: number, width: number, levels: number): void {
  b.box(b.group, 'floating shelf plank', [x, y, z], [width, .12, .42], palette.wood);
  b.box(b.group, 'floating shelf underside trim', [x, y - .07, z + .02], [width, .045, .44], palette.darkWood);
  addBooks(b, x - width * .34, y + .07, z - .03, 4);
  addPlant(b, x + width * .33, z, 'broad', undefined, y + .06);
  if (levels > 1) addShelf(b, x, y + .77, z, width, levels - 1);
}

function addLamp(
  b: RoomBuilder,
  x: number,
  z: number,
  hotspotId: string,
  on: boolean,
  kind: 'table' | 'floor' = 'table',
  fixtureId?: string
): THREE.PointLight {
  let shade: THREE.Mesh;
  if (kind === 'floor') {
    b.cylinder(b.group, `${hotspotId} heavy lamp foot`, [x, .17, z], .33, .35, .12, palette.darkWood, hotspotId);
    b.cylinder(b.group, `${hotspotId} tall brass stem`, [x, 1.04, z], .035, .035, 1.72, palette.gold, hotspotId, 8);
    shade = b.pleatedShade(b.group, `${hotspotId} broad linen shade`, [x, 1.92, z], .25, .48, .48, '#f1e5d1', hotspotId);
  } else {
    b.cylinder(b.group, `${hotspotId} lamp base`, [x, 1.2, z], .15, .19, .1, palette.gold, hotspotId);
    b.cylinder(b.group, `${hotspotId} lamp stem`, [x, 1.4, z], .027, .032, .32, palette.darkWood, hotspotId, 8);
    shade = b.pleatedShade(b.group, `${hotspotId} pleated linen shade`, [x, 1.62, z], .17, .29, .31, '#f1e5d1', hotspotId);
  }
  const shadeY = kind === 'floor' ? 1.92 : 1.62;
  const shadeHeight = kind === 'floor' ? .48 : .31;
  const bottomRadius = kind === 'floor' ? .48 : .29;
  const topRadius = kind === 'floor' ? .25 : .17;
  const trim = b.material('#d5b979', .48, '#6e4d23', .08);
  const lowerRim = new THREE.Mesh(new THREE.TorusGeometry(bottomRadius, .018, 6, 48), trim);
  lowerRim.name = `${hotspotId} brass shade lower rim`;
  lowerRim.position.set(x, shadeY - shadeHeight / 2, z);
  lowerRim.rotation.x = Math.PI / 2;
  b.group.add(lowerRim);
  const upperRim = new THREE.Mesh(new THREE.TorusGeometry(topRadius, .012, 5, 40), trim);
  upperRim.name = `${hotspotId} brass shade upper rim`;
  upperRim.position.set(x, shadeY + shadeHeight / 2, z);
  upperRim.rotation.x = Math.PI / 2;
  b.group.add(upperRim);
  const bulb = b.sphere(b.group, `${hotspotId} glowing bulb inside linen shade`, [x, kind === 'floor' ? 1.78 : 1.58, z], .085, '#ffe5b3', [.82, 1.14, .82], hotspotId, .36);
  const bulbMaterial = (bulb.material as THREE.MeshStandardMaterial).clone();
  bulbMaterial.emissive.set('#ffb64f');
  bulbMaterial.emissiveIntensity = on ? .8 : .03;
  bulb.material = bulbMaterial;
  const shadeMaterial = (shade.material as THREE.MeshStandardMaterial).clone();
  shadeMaterial.emissive.set('#ffbf68');
  shadeMaterial.emissiveIntensity = on ? .2 : .015;
  shadeMaterial.color.set(on ? '#f1e5d1' : '#8a745d');
  shade.material = shadeMaterial;
  const point = new THREE.PointLight('#ffd596', on ? (kind === 'floor' ? 4.2 : 2.4) : .08, kind === 'floor' ? 5.5 : 3.2, 2);
  point.name = hotspotId;
  point.position.set(x, kind === 'floor' ? 1.72 : 1.62, z);
  point.userData['emissiveObject'] = shadeMaterial;
  point.userData['bulbMaterial'] = bulbMaterial;
  point.userData['bulbOnEmissiveIntensity'] = .8;
  point.userData['bulbOffEmissiveIntensity'] = .03;
  point.userData['onEmissiveIntensity'] = .2;
  point.userData['offEmissiveIntensity'] = .015;
  point.userData['onColor'] = '#f1e5d1';
  point.userData['offColor'] = '#8a745d';
  if (fixtureId) {
    point.userData['fixtureId'] = fixtureId;
    point.userData['defaultOn'] = on;
    point.userData['onIntensity'] = kind === 'floor' ? 4.2 : 2.4;
    point.userData['offIntensity'] = .08;
  }
  b.group.add(point);
  return point;
}

function addTable(b: RoomBuilder, x: number, z: number, width: number, depth: number, y = .78, color: string = palette.lightWood, round = false): void {
  if (round) {
    b.cylinder(b.group, 'round table pedestal', [x, y / 2, z], .11, .16, y - .12, palette.darkWood, undefined, 12);
    b.cylinder(b.group, 'round table foot', [x, .09, z], .43, .43, .1, palette.darkWood, undefined, 16);
    b.cylinder(b.group, 'round polished tabletop', [x, y, z], width / 2, width / 2, .13, color, undefined, 20);
  } else {
    b.box(b.group, 'table top', [x, y, z], [width, .14, depth], color);
    for (const dx of [-1, 1]) for (const dz of [-1, 1]) b.box(b.group, 'turned table leg', [x + dx * (width / 2 - .16), y / 2, z + dz * (depth / 2 - .14)], [.12, y, .12], palette.darkWood);
    b.box(b.group, 'table apron', [x, y - .13, z], [width * .82, .19, depth * .82], palette.wood);
  }
}

function cupProfile(radius: number, height: number): readonly (readonly [number, number])[] {
  return [
    [0, .008], [radius * .66, .008], [radius * .84, height * .08], [radius * .94, height * .22],
    [radius, height * .86], [radius * 1.06, height], [radius * .88, height], [radius * .83, height * .82],
    [radius * .72, height * .16], [radius * .58, height * .11], [0, height * .11]
  ];
}

function plateProfile(radius: number): readonly (readonly [number, number])[] {
  return [[0, .006], [radius * .7, .006], [radius * .84, .012], [radius * .97, .027], [radius, .041], [radius * .91, .046], [radius * .78, .036], [radius * .68, .018], [0, .016]];
}

function vaseProfile(radius: number, height: number): readonly (readonly [number, number])[] {
  return [
    [0, .01], [radius * .48, .01], [radius * .82, height * .06], [radius, height * .28],
    [radius * .91, height * .52], [radius * .65, height * .7], [radius * .44, height * .82],
    [radius * .48, height * .96], [radius * .6, height], [radius * .49, height],
    [radius * .38, height * .88], [radius * .58, height * .68], [radius * .78, height * .48],
    [radius * .8, height * .28], [radius * .6, height * .1], [0, height * .1]
  ];
}

function addCeramicCup(b: RoomBuilder, name: string, x: number, bottom: number, z: number, radius: number, height: number, color: string, hotspotId?: string): void {
  b.lathe(b.group, name, [x, bottom, z], cupProfile(radius, height), color, hotspotId, 32);
  b.torus(b.group, `${name} rounded handle`, [x + radius * .96, bottom + height * .54, z], radius * .42, Math.max(.012, radius * .13), color, hotspotId, true);
}

function addCeramicPlate(b: RoomBuilder, name: string, x: number, bottom: number, z: number, radius: number, color: string, hotspotId?: string): void {
  b.lathe(b.group, name, [x, bottom, z], plateProfile(radius), color, hotspotId, 40);
}

function addChair(b: RoomBuilder, x: number, z: number, upholstery: string, hotspotId?: string, wicker = false): void {
  const backZ = z - .37;
  b.box(b.group, 'chair seat frame', [x, .68, z], [.82, .2, .82], palette.darkWood, hotspotId);
  b.paddedBox(b.group, 'upholstered chair cushion', [x, .81, z + .02], [.74, .16, .72], upholstery, hotspotId);
  if (wicker) b.box(b.group, 'chair back cushion', [x, 1.31, backZ], [.78, 1.04, .19], '#a87954', hotspotId);
  else b.paddedBox(b.group, 'chair back cushion', [x, 1.31, backZ], [.78, 1.04, .19], upholstery, hotspotId);
  if (wicker) for (let i = -3; i <= 3; i += 1) b.box(b.group, `woven back strand ${i}`, [x + i * .1, 1.31, backZ + .11], [.025, .95, .025], '#d0a77d', hotspotId);
  for (const dx of [-.34, .34]) {
    b.box(b.group, 'chair wooden front leg', [x + dx, .36, z + .32], [.09, .66, .09], palette.darkWood, hotspotId);
    b.box(b.group, 'chair wooden back post', [x + dx, .91, backZ], [.09, 1.55, .1], palette.darkWood, hotspotId);
    b.box(b.group, 'chair curved arm', [x + dx * 1.13, 1.02, z], [.13, .12, .62], palette.lightWood, hotspotId);
  }
  if (!wicker) b.paddedBox(b.group, 'chair decorative lumbar pillow', [x, 1.24, z - .24], [.46, .36, .13], palette.paleRose, hotspotId);
}

function addPillow(b: RoomBuilder, x: number, y: number, z: number, color: string, hotspotId?: string, heart = false, parent: THREE.Object3D = b.group): void {
  b.paddedBox(parent, heart ? 'flower-shaped accent cushion' : 'soft woven pillow', [x, y, z], [.74, .23, .56], color, hotspotId);
  const seam = '#d9b2a4';
  b.box(parent, 'pillow seam front piping', [x, y + .115, z + .22], [.54, .007, .008], seam, hotspotId);
  b.box(parent, 'pillow seam back piping', [x, y + .115, z - .22], [.54, .007, .008], seam, hotspotId);
  b.box(parent, 'pillow seam left piping', [x - .32, y + .115, z], [.008, .007, .4], seam, hotspotId);
  b.box(parent, 'pillow seam right piping', [x + .32, y + .115, z], [.008, .007, .4], seam, hotspotId);
  if (heart) {
    for (let petal = 0; petal < 6; petal += 1) {
      const angle = petal * Math.PI / 3;
      const flower = b.sphere(parent, `flower pillow petal ${petal + 1}`, [x + Math.cos(angle) * .13, y + .18, z + .05 + Math.sin(angle) * .13], .11, '#d98f97', [.92, .42, .72], hotspotId);
      flower.rotation.y = -angle;
    }
    b.sphere(parent, 'flower pillow golden center', [x, y + .205, z + .05], .07, '#e7c08a', [.9, .48, .9], hotspotId);
  }
}

function addFlowerPillow(b: RoomBuilder, x: number, y: number, z: number, hotspotId: string): void {
  b.paddedBox(b.group, 'cream flower pillow cushion', [x, y, z], [.56, .2, .5], '#f4e6d7', hotspotId);
  for (let petal = 0; petal < 7; petal += 1) {
    const angle = petal * Math.PI * 2 / 7;
    const bloom = b.sphere(b.group, `rose flower pillow petal ${petal + 1}`, [x + Math.cos(angle) * .12, y + .14, z + Math.sin(angle) * .12], .09, '#d88d97', [.9, .4, .72], hotspotId);
    bloom.rotation.y = -angle;
  }
  b.sphere(b.group, 'flower pillow warm center', [x, y + .17, z], .06, '#e4bd79', [.9, .5, .9], hotspotId);
}

function addClockOnTable(b: RoomBuilder, x: number, z: number, radius: number, id: string, color: string): void {
  const clock = b.groupAt(b.group, `${id} analog tabletop clock`, [x, .91, z], 'two-clocks');
  b.cylinder(clock, `${id} dark clock back`, [0, 0, 0], radius, radius, .1, palette.darkWood, 'two-clocks', 20);
  b.cylinder(clock, `${id} ivory clock dial`, [0, .056, 0], radius * .84, radius * .84, .025, palette.paper, 'two-clocks', 20);
  for (let mark = 0; mark < 12; mark += 1) {
    const angle = mark * Math.PI / 6;
    b.box(clock, `${id} clock numeral mark ${mark}`, [Math.sin(angle) * radius * .65, .076, Math.cos(angle) * radius * .65], [.025, .012, mark % 3 === 0 ? .09 : .045], color, 'two-clocks');
  }
  b.box(clock, `${id} minute hand`, [0, .09, -.075], [.025, .016, radius * .55], palette.plum, 'two-clocks').rotation.y = -.2;
  b.box(clock, `${id} hour hand`, [.08, .095, .03], [radius * .4, .018, .035], palette.rose, 'two-clocks').rotation.y = .65;
  b.sphere(clock, `${id} clock pin`, [0, .106, 0], .045, palette.gold, [.8, .4, .8], 'two-clocks');
}

function addEntrance(b: RoomBuilder, anchors: Map<string, THREE.Vector3>): void {
  b.box(b.group, 'garden island foundation', [0, -.23, 0], [6.72, .42, 5.28], '#66594f');
  b.box(b.group, 'soft moss lawn', [0, -.005, .5], [6.5, .12, 4.85], '#80916f');
  b.box(b.group, 'cottage warm plaster facade', [0, 1.53, -1.49], [4.52, 3.08, .28], '#e9c6a7');
  b.box(b.group, 'left timber corner beam', [-2.19, 1.58, -1.3], [.18, 3.18, .32], palette.darkWood);
  b.box(b.group, 'right timber corner beam', [2.19, 1.58, -1.3], [.18, 3.18, .32], palette.darkWood);
  b.box(b.group, 'front porch deck', [0, .12, -.1], [4.75, .2, 1.15], palette.lightWood);
  b.box(b.group, 'porch step one', [0, -.005, .59], [2.25, .16, .38], palette.darkWood);
  b.box(b.group, 'porch step two', [0, -.065, .88], [2.05, .11, .33], palette.lightWood);

  // Two sloping roof planes, with individually raised clay tiles to preserve the cottage silhouette.
  const tiledRoof = b.textureMaterial('hand laid terracotta roof tiles', (ctx, size) => {
    ctx.fillStyle = '#783c3b'; ctx.fillRect(0, 0, size, size);
    const tileW = 48, tileH = 38;
    for (let row = 0; row < 12; row += 1) {
      const offset = row % 2 ? -tileW / 2 : 0;
      for (let col = -1; col < 9; col += 1) {
        const x = col * tileW + offset, y = row * tileH;
        ctx.fillStyle = (row + col) % 3 ? '#ad554b' : '#c36955';
        ctx.fillRect(x + 2, y + 2, tileW - 4, tileH - 5);
        ctx.strokeStyle = '#df8064'; ctx.lineWidth = 2;
        ctx.beginPath(); ctx.moveTo(x + 5, y + 4); ctx.lineTo(x + tileW - 5, y + 4); ctx.stroke();
        ctx.strokeStyle = '#82423e'; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(x + tileW - 3, y + 4); ctx.lineTo(x + tileW - 3, y + tileH - 4); ctx.stroke();
      }
    }
  }, .92);
  const roofLeft = b.texturedBox(b.group, 'left tiled red clay pitched roof', [-1.16, 3.49, -1.42], [2.76, .18, 3.35], tiledRoof);
  roofLeft.rotation.z = .47;
  const roofRight = b.texturedBox(b.group, 'right tiled red clay pitched roof', [1.16, 3.49, -1.42], [2.76, .18, 3.35], tiledRoof);
  roofRight.rotation.z = -.47;
  for (let row = 0; row < 6; row += 1) {
    const x = -2.08 + row * .36;
    const side = x < 0 ? -1 : 1;
    const y = 4.24 - Math.abs(x) * .47;
    for (let col = 0; col < 7; col += 1) {
      const z = -2.76 + col * .46;
      const tile = b.box(b.group, `hand-set roof tile ${row}-${col}`, [x, y, z], [.39, .11, .49], (row + col) % 3 ? '#b95e52' : '#c36d59');
      tile.rotation.z = side < 0 ? .47 : -.47;
    }
  }
  b.box(b.group, 'dark timber front roof gable', [0, 3.25, -1.68], [3.6, .14, .22], palette.darkWood);
  b.box(b.group, 'roof ridge finial', [0, 4.15, -1.43], [.24, .22, 3.7], '#7b403e');
  b.box(b.group, 'chimney masonry', [-1.42, 4.02, -2.18], [.55, 1.12, .58], '#a85b4c');
  b.box(b.group, 'chimney cap', [-1.42, 4.59, -2.18], [.72, .14, .72], '#713e3d');

  // Timber front door, carved panels, brass handle, and welcome plaque.
  b.box(b.group, 'door stone surround', [0, 1.44, -1.29], [1.35, 2.72, .22], '#f9e7ce', 'door');
  b.box(b.group, 'solid stained oak front door', [0, 1.43, -1.13], [1.12, 2.53, .13], '#704944', 'door');
  b.box(b.group, 'upper carved door panel', [0, 2.02, -1.04], [.78, .93, .055], '#94614e', 'door');
  b.box(b.group, 'lower carved door panel', [0, .88, -1.04], [.78, .74, .055], '#875746', 'door');
  b.sphere(b.group, 'polished brass door knob', [.39, 1.36, -.97], .09, palette.gold, [1, 1, .7], 'door');
  b.box(b.group, 'doorstep woven mat', [0, .235, .47], [1.35, .045, .52], '#a96168');
  b.box(b.group, 'woven mat border', [0, .264, .47], [1.21, .018, .39], palette.gold);

  for (const x of [-1.44, 1.44]) {
    b.box(b.group, `window recessed casing ${x}`, [x, 2.03, -1.28], [1.02, 1.35, .22], palette.darkWood);
    b.box(b.group, `window warm glass ${x}`, [x, 2.03, -1.13], [.81, 1.13, .045], '#9fc7c5');
    b.box(b.group, `window center bar ${x}`, [x, 2.03, -1.09], [.06, 1.1, .035], palette.paper);
    b.box(b.group, `window cross bar ${x}`, [x, 2.03, -1.09], [.82, .06, .035], palette.paper);
    b.box(b.group, `window sill ${x}`, [x, 1.34, -1.04], [1.2, .12, .38], palette.lightWood);
    addCurtains(b, x, 2.03, -1.19, .8, 1.07);
    b.box(b.group, `window flower trough ${x}`, [x, 1.35, -.96], [.94, .19, .34], palette.terracotta);
    for (let flower = 0; flower < 3; flower += 1) addFlowerCluster(b, [x - .28 + flower * .28, 1.4, -.8], flower);
  }
  b.box(b.group, 'house plaque carved wood', [0, 2.87, -1.16], [1.08, .36, .13], palette.darkWood, 'nameplate');
  b.box(b.group, 'house plaque brass face', [0, 2.87, -1.08], [.92, .24, .035], palette.gold, 'nameplate');
  const plaqueText = b.textureMaterial('house-plaque-lettering', (ctx, size) => {
    ctx.fillStyle = '#d7b87c'; ctx.fillRect(0, 0, size, size);
    ctx.fillStyle = '#56383d'; ctx.font = 'bold 120px Georgia, serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText('H  ♡  Q', size / 2, size / 2 + 4);
  }, .7);
  b.plane(b.group, 'H heart Q painted house name', [0, 2.87, -1.04], .78, .2, plaqueText, [0, 0, 0], 'nameplate');

  // Lanterns, post box, stepping stones, flowers, climbing ivy, and low garden fencing.
  for (const x of [-2.02, 2.02]) {
    b.box(b.group, `black iron lantern bracket ${x}`, [x, 2.42, -1.02], [.12, .35, .24], '#413a3a');
    b.box(b.group, `glowing porch lantern glass ${x}`, [x, 2.24, -.93], [.27, .32, .2], '#f7d897', undefined, .5);
    b.box(b.group, `lantern cap ${x}`, [x, 2.43, -.93], [.35, .08, .25], palette.darkWood);
    const lamp = new THREE.PointLight('#ffd38f', .34, 2.8, 2); lamp.position.set(x, 2.21, -.84); b.group.add(lamp);
  }
  b.box(b.group, 'mailbox wooden post', [2.45, .48, -.3], [.12, .9, .12], palette.darkWood, 'mailbox');
  b.box(b.group, 'letterbox red body', [2.45, 1.02, -.3], [.7, .52, .48], '#a7505c', 'mailbox');
  b.box(b.group, 'letterbox rounded lid', [2.45, 1.31, -.3], [.78, .1, .56], palette.gold, 'mailbox');
  b.box(b.group, 'letterbox mail slot', [2.45, 1.06, -.03], [.34, .045, .025], palette.deepPlum, 'mailbox');
  b.box(b.group, 'postbox flag', [2.83, 1.18, -.26], [.12, .36, .045], '#e4c57d', 'mailbox');
  for (let i = 0; i < 5; i += 1) {
    const z = .6 + i * .47;
    b.box(b.group, `garden path stepping stone ${i}`, [.1 + Math.sin(i * .9) * .12, .075, z], [.63, .08, .39], i % 2 ? '#cbbba2' : '#dbceb8');
  }
  for (const side of [-1, 1]) {
    const x = side * 2.47;
    b.box(b.group, `low garden fence rail ${side}`, [x, .45, .9], [.12, .12, 2.25], '#9b7158');
    for (let i = 0; i < 6; i += 1) b.box(b.group, `white picket ${side}-${i}`, [x, .31, -.04 + i * .38], [.1, .64, .09], '#ead8ba');
    addPlant(b, side * 2.7, 1.42, 'tall');
    b.box(b.group, `long flower bed ${side}`, [side * 1.9, .16, 1.15], [.58, .25, 2.48], '#77594d');
    for (let i = 0; i < 3; i += 1) addFlowerCluster(b, [side * (1.9 + (i % 2) * .2), .29, .4 + i * .69], i + (side + 1) * 3);
  }
  for (let i = 0; i < 6; i += 1) {
    const vine = b.sphere(b.group, `climbing ivy leaf ${i}`, [-2.22 + (i % 2) * .24, .98 + i * .38, -1.04], .18, i % 2 ? palette.green : palette.lightGreen, [.6, 1.2, .35]);
    vine.rotation.z = -.45;
  }
  anchors.set('door', new THREE.Vector3(0, 1.38, -.82));
  anchors.set('nameplate', new THREE.Vector3(0, 2.87, -.9));
  anchors.set('mailbox', new THREE.Vector3(2.45, 1.08, .03));
}

function addFlowerCluster(b: RoomBuilder, base: XYZ, seed: number): void {
  const [x, y, z] = base;
  const colors = ['#e5a09d', '#f3d58d', '#f3c1ad', '#e9debb'];
  for (let i = 0; i < 3; i += 1) {
    const dx = (i - 1) * .12, dz = i === 1 ? .04 : -.05;
    const height = .42 + ((seed + i) % 2) * .1;
    b.cylinder(b.group, `flower stem ${seed}-${i}`, [x + dx, y + height / 2, z + dz], .012, .012, height, palette.deepGreen, undefined, 6);
    b.sphere(b.group, `flower leaf ${seed}-${i}`, [x + dx + .065, y + .25, z + dz], .09, palette.lightGreen, [.65, .45, 1.1]);
    b.sphere(b.group, `garden bloom ${seed}-${i}`, [x + dx, y + height + .08, z + dz], .105, colors[(seed + i) % colors.length], [.9, .78, .9]);
    b.sphere(b.group, `garden flower center ${seed}-${i}`, [x + dx, y + height + .085, z + dz], .031, palette.gold, [.9, .8, .9]);
  }
}

function addSofa(b: RoomBuilder, x: number, z: number): void {
  const sofa = b.groupAt(b.group, 'living sofa with rounded upholstery', [x, 0, z], 'sofa');
  sofa.rotation.y = Math.PI / 2;
  b.box(sofa, 'sofa dark wooden underframe', [0, .37, 0], [2.72, .37, .98], palette.darkWood, 'sofa');
  b.paddedBox(sofa, 'plum upholstered sofa base', [0, .64, 0], [2.65, .46, .98], '#a56673', 'sofa');
  b.paddedBox(sofa, 'overstuffed sofa back support', [0, 1.15, -.43], [2.68, 1.05, .3], '#aa6d79', 'sofa');
  for (let i = 0; i < 3; i += 1) {
    b.paddedBox(sofa, `plump segmented sofa back cushion ${i}`, [-.82 + i * .82, 1.23, -.23], [.79, .82, .34], i === 1 ? '#c4888c' : '#b87883', 'sofa');
  }
  for (const side of [-1, 1]) b.paddedBox(sofa, `rolled sofa arm ${side}`, [side * 1.24, .89, 0], [.3, .82, 1.03], '#b77b83', 'sofa');
  for (let i = 0; i < 3; i += 1) {
    b.paddedBox(sofa, `separate sofa seat cushion ${i}`, [-.83 + i * .83, .91, .02], [.78, .17, .7], i % 2 ? '#e4b6a4' : '#d29a97', 'sofa');
    addPillow(b, -.88 + i * .82, 1.39, -.18, i === 1 ? '#ecd6bb' : '#c98c91', 'sofa', i === 1, sofa);
  }
  b.drapedThrow(sofa, 'cream knitted sofa throw draped over the arm', [.87, 1.35, .06], .64, 1.1, .78, '#dcc08e', 'sofa');
}

function addLiving(b: RoomBuilder, anchors: Map<string, THREE.Vector3>): void {
  addShell(b, '#d5b69c');
  addRug(b, 'living room', -.3, .1, 4.9, 4.3, ['#b57473', '#e8c5a5', '#f3dfbd']);
  b.softShadow(b.group, 'living sofa contact shadow', -2.45, -1.2, 1.48, 3.25);
  b.softShadow(b.group, 'living coffee-table contact shadow', -.72, -.3, 2.22, 1.62, .42);
  b.softShadow(b.group, 'living chair contact shadow', 2.12, .68, 1.42, 1.5, .4);
  b.softShadow(b.group, 'living pouf contact shadow', -1.18, 1.57, 1.38, 1.18, .42);
  b.softShadow(b.group, 'living console contact shadow', 2.42, -.99, 1.5, 1.08, .38);
  addSideWallArt(b, -2.04, 2.66, .48, .68, 'small pressed flower picture', 'botanical', ['#d7c9a9', '#536d5e', '#d08876', '#e5c382']);
  addSideWallArt(b, -1.46, 2.66, .58, .84, 'small sunset hills picture', 'landscape', ['#edd5b7', '#d99977', '#647987', '#879b79']);
  addSideWallArt(b, -.82, 2.68, .84, 1.1, 'large pale rose flower picture', 'botanical', ['#e3d2c5', '#607f6a', '#c87e87', '#e8b86b']);
  addSideWallArt(b, .28, 2.92, .54, .76, 'right landscape picture', 'landscape', ['#e9d9c1', '#d6a582', '#5e7280', '#7b9278']);
  addSideWallArt(b, 1.12, 2.72, .46, .64, 'right botanical picture', 'botanical', ['#e7d8c6', '#5b7766', '#c78981', '#e4bd7a']);
  const balconyView = b.unlitTextureMaterial('living-balcony-city-view', citySkyPaint);
  b.plane(b.group, 'dusk skyline through living-room balcony doors', [1.65, 1.38, -2.62], 1.72, 2.34, balconyView);
  addSofa(b, -2.45, -1.2);
  addTable(b, -.72, -.3, 2.05, 1.16, .66, palette.lightWood);
  b.box(b.group, 'record player walnut plinth on coffee table', [-.7, .82, -.38], [1.06, .16, .77], palette.wood, 'record-player');
  b.box(b.group, 'record player cream control panel', [-.7, .91, -.38], [.94, .025, .64], '#dec8aa', 'record-player');
  b.cylinder(b.group, 'black vinyl record on coffee table', [-.83, .94, -.4], .31, .31, .022, '#242632', 'record-player', 28);
  b.cylinder(b.group, 'record center label', [-.83, .956, -.4], .09, .09, .018, '#d59b85', 'record-player', 18);
  b.cylinder(b.group, 'turntable spindle', [-.83, .972, -.4], .025, .025, .035, palette.gold, 'record-player', 10);
  b.box(b.group, 'turntable tonearm', [-.51, .98, -.54], [.4, .025, .025], palette.gold, 'record-player').rotation.y = -.52;
  b.sphere(b.group, 'turntable stylus', [-.65, .99, -.5], .04, palette.cream, [.8, .5, .8], 'record-player');
  b.box(b.group, 'open record player lid', [-.7, 1.18, -.85], [1.08, .025, .58], '#b77d72', 'record-player').rotation.x = -.72;
  addCeramicCup(b, 'porcelain teacup beside player', -.12, .78, -.05, .13, .18, palette.paper);
  b.cylinder(b.group, 'tea inside coffee-table cup', [-.12, .969, -.05], .1, .1, .012, '#8a5b4a', undefined, 14);
  addBooks(b, -1.34, .75, -.05, 2, true);
  const coffeeCandle = b.cylinder(b.group, 'coffee-table candle glass', [-1.34, .86, -.64], .11, .13, .19, '#efe2cc', undefined, 14);
  const coffeeCandleMaterial = coffeeCandle.material as THREE.MeshStandardMaterial;
  coffeeCandleMaterial.emissive.set('#d77935'); coffeeCandleMaterial.emissiveIntensity = .32;
  const coffeeFlame = new THREE.PointLight('#ffc47d', .16, 1.35, 2); coffeeFlame.name = 'LIV-C02-coffee-candle'; coffeeFlame.position.set(-1.34, .99, -.64); b.group.add(coffeeFlame);
  b.lathe(b.group, 'coffee-table blush ceramic vase', [.1, .73, -.67], vaseProfile(.145, .24), '#ba8fa0', undefined, 32);
  b.torus(b.group, 'coffee-table vase gold rim', [.1, .97, -.67], .071, .009, palette.gold);
  for (let flower = 0; flower < 5; flower += 1) {
    const angle = flower * Math.PI * .4;
    const fx = .1 + Math.cos(angle) * .1;
    const fz = -.67 + Math.sin(angle) * .1;
    const topY = 1.38 + (flower % 2) * .06;
    b.cylinder(b.group, `coffee-table flower stem ${flower}`, [fx, 1.17, fz], .009, .011, .39, palette.deepGreen, undefined, 6);
    b.leaf(b.group, `coffee-table flower leaf ${flower}`, [fx + .055, 1.12, fz], .18, .065, palette.lightGreen, [.06, angle, -.45]);
    for (let petal = 0; petal < 5; petal += 1) {
      const petalAngle = petal * Math.PI * 2 / 5;
      b.sphere(b.group, `coffee-table flower petal ${flower}-${petal}`, [fx + Math.cos(petalAngle) * .065, topY, fz + Math.sin(petalAngle) * .065], .07, ['#e9a5a8', '#efd18d', '#f1d6c4'][flower % 3], [.88, .55, .72]);
    }
    b.sphere(b.group, `coffee-table flower center ${flower}`, [fx, topY + .01, fz], .035, '#d9ad5d', [.9, .7, .9]);
  }
  addTable(b, -2.05, .18, .62, .58, .66, palette.lightWood, true);
  const sideCandle = b.cylinder(b.group, 'side-table candle glass', [-1.92, .9, .18], .12, .14, .22, '#f0e4d0', undefined, 14);
  const sideCandleMaterial = sideCandle.material as THREE.MeshStandardMaterial;
  sideCandleMaterial.emissive.set('#d77935'); sideCandleMaterial.emissiveIntensity = .3;
  const sideFlame = new THREE.PointLight('#ffc47d', .13, 1.2, 2); sideFlame.name = 'LIV-C01-side-candle'; sideFlame.position.set(-1.92, 1.04, .18); b.group.add(sideFlame);
  for (let y of [.4, .85]) b.box(b.group, `console shelf at ${y}`, [2.15, y, -.55], [1.2, .075, .56], palette.darkWood);
  addBooks(b, 1.7, .34, -.52, 4);
  addPlant(b, 2.65, -1.28, 'broad');
  addPlant(b, -2.58, .96, 'broad');
  addChair(b, 2.12, .68, '#c0ac93', undefined, false);
  addPillow(b, 2.12, 1.52, .33, '#e6c19f');
  const floorLamp = addLamp(b, 2.58, -.25, 'living-floor-lamp', true, 'floor', 'LIV-L01');
  floorLamp.userData['glowObjects'] = [
    b.softLightPool(b.group, 'LIV-L01 warm wall wash', [2.2, 2.0, -2.36], 2.2, 2.35, '#f4ad68', [0, 0, 0], 'LIV-L01'),
    b.softLightPool(b.group, 'LIV-L01 warm floor pool', [2.34, .079, -.26], 2.2, 1.72, '#f4ad68', [-Math.PI / 2, 0, 0], 'LIV-L01')
  ];
  b.fabricBox(b.group, 'rose throw over the reading chair arm', [2.47, 1.25, .88], [.35, .68, .44], '#c9878a');
  for (let i = 0; i < 4; i += 1) b.box(b.group, `chair throw fringe ${i}`, [2.35 + i * .08, .9, 1.08], [.025, .18, .025], '#edc2b5');
  b.fabricCylinder(b.group, 'round rose knitted floor pouf', [-1.18, .32, 1.57], .46, .5, .46, '#c77c83');
  b.fabricSphere(b.group, 'pouf soft woven domed top', [-1.18, .53, 1.57], .43, '#d18b8d', [1, .3, 1]);
  b.box(b.group, 'right-side console with framed snapshot', [2.42, .65, -.99], [1.16, .92, .58], palette.wood);
  b.box(b.group, 'right-side console top', [2.42, 1.13, -.99], [1.28, .12, .68], palette.lightWood);
  addArt(b, 2.12, 1.54, -1.14, .38, .46, 'small portrait on console', 'botanical', ['#f2ddc5', '#829984', '#d18380', '#e3bf72']);
  const consoleLamp = addLamp(b, 2.62, -1.12, 'living-console-lamp', true, 'table', 'LIV-L02');
  consoleLamp.userData['glowObjects'] = [
    b.softLightPool(b.group, 'LIV-L02 console wall glow', [2.35, 1.72, -2.36], 1.5, 1.7, '#ffc57b', [0, 0, 0], 'LIV-L02'),
    b.softLightPool(b.group, 'LIV-L02 console floor glow', [2.42, .079, -1.0], 1.55, 1.28, '#ffc57b', [-Math.PI / 2, 0, 0], 'LIV-L02')
  ];
  addShelf(b, 1.18, 2.2, -2.11, 1.72, 2);
  addTrailingVine(b, 'living upper shelf left ivy', [.43, 2.97, -1.9], .78, -1);
  addTrailingVine(b, 'living lower shelf right ivy', [1.97, 2.2, -1.9], .72, 1);
  const shelfOrb = b.sphere(b.group, 'LIV-E01 warm glowing shelf orb', [1.25, 3.14, -1.96], .13, '#ffe5ae', [1, 1, .92], undefined, .32);
  const shelfOrbMaterial = (shelfOrb.material as THREE.MeshStandardMaterial).clone();
  shelfOrbMaterial.emissive.set('#ffc05b');
  shelfOrbMaterial.emissiveIntensity = .85;
  shelfOrb.material = shelfOrbMaterial;
  const orbGlow = new THREE.PointLight('#ffd087', .42, 1.6, 2);
  orbGlow.name = 'LIV-E01 shelf orb glow';
  orbGlow.position.set(1.25, 3.14, -1.96);
  b.group.add(orbGlow);
  anchors.set('photo-wall', new THREE.Vector3(-2.9, 2.68, -.82));
  anchors.set('sofa', new THREE.Vector3(-2.45, 1.34, -1.2));
  anchors.set('record-player', new THREE.Vector3(-.7, 1.04, -.38));
}

function addKitchen(b: RoomBuilder, anchors: Map<string, THREE.Vector3>): void {
  addShell(b, '#d7c29d');
  b.softShadow(b.group, 'kitchen table contact shadow', .92, 1.23, 2.28, 1.62, .4);
  b.softShadow(b.group, 'kitchen cabinet contact shadow', .05, -1.72, 4.9, 1.14, .34);
  // Long rear run and a shorter return make a proper L-shaped kitchen.
  b.box(b.group, 'rear oak lower cabinets', [.05, .68, -1.78], [4.82, .92, .86], '#c58f6e');
  b.box(b.group, 'rear stone countertop', [.05, 1.2, -1.64], [4.95, .14, 1.02], '#f1e1c9');
  b.box(b.group, 'left return lower cabinets', [-2.56, .68, -.77], [.83, .92, 1.95], '#b97d65');
  b.box(b.group, 'left return countertop', [-2.51, 1.2, -.77], [1.03, .14, 2.03], '#f1e1c9');
  for (const x of [-1.94, -1.02, -.1, .82, 1.74]) {
    b.box(b.group, `lower cabinet door ${x}`, [x, .67, -1.31], [.83, .71, .055], x % 2 ? '#e1ba94' : '#d5a985');
    b.box(b.group, `cabinet inset panel ${x}`, [x, .67, -1.27], [.67, .54, .025], '#edcba9');
    b.sphere(b.group, `brass cabinet knob ${x}`, [x + .27, .68, -1.22], .044, palette.gold, [.7, .7, .65]);
  }
  for (const z of [-1.22, -.54, .14]) b.box(b.group, `return cabinet front ${z}`, [-2.08, .68, z], [.055, .72, .62], '#d2a680');
  addWindow(b, -1.6, 2.28, -2.27, 1.32, 1.28, undefined, false);
  addCurtains(b, -1.6, 2.28, -2.36, 1.32, 1.25);
  addPlant(b, -2.05, -1.47, 'flowers');
  addPlant(b, -2.48, -2.02, 'flowers', undefined, 1.5);
  addPlant(b, -.82, -2.02, 'broad', undefined, 1.5);
  const sunCanvas = document.createElement('canvas');
  sunCanvas.width = 256;
  sunCanvas.height = 256;
  const sunContext = sunCanvas.getContext('2d');
  if (sunContext) {
    const glow = sunContext.createRadialGradient(128, 112, 18, 128, 128, 142);
    glow.addColorStop(0, 'rgba(255,221,155,.55)');
    glow.addColorStop(.58, 'rgba(255,220,155,.32)');
    glow.addColorStop(1, 'rgba(255,220,155,0)');
    sunContext.fillStyle = glow;
    sunContext.fillRect(0, 0, 256, 256);
    sunContext.fillStyle = 'rgba(255,223,163,.42)';
    for (const [x, y] of [[46, 42], [137, 42], [46, 136], [137, 136]] as const) sunContext.fillRect(x, y, 73, 76);
    sunContext.strokeStyle = 'rgba(110,78,55,.2)';
    sunContext.lineWidth = 7;
    sunContext.beginPath();
    sunContext.moveTo(128, 30); sunContext.lineTo(128, 224);
    sunContext.moveTo(34, 128); sunContext.lineTo(224, 128);
    sunContext.stroke();
  }
  const sunTexture = new THREE.CanvasTexture(sunCanvas);
  sunTexture.colorSpace = THREE.SRGBColorSpace;
  const sunMaterial = new THREE.MeshBasicMaterial({ map: sunTexture, transparent: true, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  const sunPatch = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 1.25), sunMaterial);
  sunPatch.name = 'KIT-SUN01 warm four-pane sunlight on the floor';
  sunPatch.rotation.x = -Math.PI / 2;
  sunPatch.position.set(-2.0, .073, .35);
  b.group.add(sunPatch);
  const morningKey = new THREE.DirectionalLight('#ffe1ae', .32);
  morningKey.name = 'KIT-SUN01 soft window daylight';
  morningKey.position.set(-3, 4, -2);
  b.group.add(morningKey);
  // Deep enamel sink with visible basin and curved swan-neck faucet.
  b.box(b.group, 'white porcelain sink rim', [-1.54, 1.29, -1.46], [1.06, .08, .69], palette.white);
  b.box(b.group, 'sink dark basin', [-1.54, 1.32, -1.45], [.77, .035, .45], '#b7c9c2');
  b.cylinder(b.group, 'sink faucet riser', [-1.54, 1.52, -1.78], .035, .035, .38, palette.gold, undefined, 10);
  b.box(b.group, 'sink faucet curved spout', [-1.54, 1.69, -1.64], [.36, .045, .045], palette.gold).rotation.x = -.45;
  b.cylinder(b.group, 'sink faucet tap handle', [-1.83, 1.52, -1.72], .03, .03, .18, palette.gold, undefined, 8);
  // Tile backsplash and wood ledges with everyday dishes and jars.
  b.box(b.group, 'warm cream tiled backsplash', [.29, 1.86, -2.24], [3.43, 1.12, .08], '#f8e9d3');
  for (let x = -1.3; x <= 1.8; x += .34) for (let y = 1.38; y <= 2.36; y += .32) b.box(b.group, `hand painted backsplash grout ${x.toFixed(1)}-${y.toFixed(1)}`, [x, y, -2.18], [.012, .95, .012], '#d7c9b6');
  for (const x of [-.25, 1.06]) {
    b.box(b.group, `spice shelf ${x}`, [x, 2.55, -2.05], [1.24, .1, .38], palette.lightWood);
    addBooks(b, x - .36, 2.62, -2.08, 3);
    b.cylinder(b.group, `ceramic jar ${x}`, [x + .4, 2.78, -2.02], .1, .12, .31, '#e0ad91', undefined, 10);
  }
  // A freestanding range with four burners, enamel oven, dials, hood and utensils.
  b.box(b.group, 'ivory gas range body', [.15, .91, -1.47], [1.05, .78, .77], '#f5ebd9');
  b.box(b.group, 'black oven glass', [.15, .88, -1.065], [.71, .43, .06], '#393d43');
  b.box(b.group, 'oven brass handle', [.15, 1.17, -1.01], [.7, .055, .07], palette.gold);
  for (const dx of [-.33, -.11, .11, .33]) b.sphere(b.group, `oven dial ${dx}`, [.15 + dx, 1.35, -1.04], .055, palette.darkWood, [1, 1, .52]);
  for (const x of [-.15, .44]) for (const z of [-1.75, -1.34]) {
    b.cylinder(b.group, `black enamel burner ${x}-${z}`, [x, 1.31, z], .2, .2, .045, palette.charcoal, undefined, 18);
    b.cylinder(b.group, `burner cap ${x}-${z}`, [x, 1.34, z], .085, .085, .04, '#88817a', undefined, 14);
  }
  b.box(b.group, 'cream extractor hood canopy', [.15, 2.69, -2.12], [1.56, .22, .7], '#e8ddcd');
  b.box(b.group, 'extractor vent chimney', [.15, 3.02, -2.25], [.54, .52, .32], '#d7c9b6');
  // Rose pendant is a distinct main fixture above the breakfast table.
  b.cylinder(b.group, 'rose pendant ceiling canopy', [.92, 3.08, .58], .12, .14, .08, palette.gold, undefined, 12);
  b.cylinder(b.group, 'rose pendant fabric cord', [.92, 2.91, .58], .014, .014, .27, '#9a795e', undefined, 8);
  const pendantShade = b.pleatedShade(b.group, 'rose pleated linen pendant shade', [.92, 2.66, .58], .18, .42, .48, '#d98c91');
  const pendantShadeMaterial = (pendantShade.material as THREE.MeshStandardMaterial).clone();
  pendantShadeMaterial.emissive.set('#f5a968');
  pendantShadeMaterial.emissiveIntensity = .15;
  pendantShade.material = pendantShadeMaterial;
  const pendantLight = new THREE.PointLight('#ffd79c', 3.2, 5, 2);
  const pendantBulb = b.sphere(b.group, 'KIT-L01-rose-pendant-glowing-bulb', [.92, 2.38, .58], .085, '#ffe0a4', [.9, .9, .9], undefined, .4);
  const pendantBulbMaterial = (pendantBulb.material as THREE.MeshStandardMaterial).clone();
  pendantBulbMaterial.emissive.set('#ffc05d');
  pendantBulbMaterial.emissiveIntensity = .92;
  pendantBulbMaterial.color.set('#ffe0a4');
  pendantBulb.material = pendantBulbMaterial;
  pendantLight.name = 'KIT-L01-rose-pendant'; pendantLight.position.set(.92, 2.34, .58);
  pendantLight.userData['fixtureId'] = 'KIT-L01';
  pendantLight.userData['emissiveObject'] = pendantBulbMaterial;
  pendantLight.userData['secondaryEmissiveObject'] = pendantShadeMaterial;
  pendantLight.userData['secondaryOnEmissiveIntensity'] = .15;
  pendantLight.userData['secondaryOffEmissiveIntensity'] = .01;
  pendantLight.userData['onIntensity'] = 3.2;
  pendantLight.userData['offIntensity'] = .025;
  pendantLight.userData['onEmissiveIntensity'] = .92;
  pendantLight.userData['offEmissiveIntensity'] = .035;
  pendantLight.userData['onColor'] = '#ffe0a4';
  pendantLight.userData['offColor'] = '#87714d';
  pendantLight.userData['glowObjects'] = [
    b.softLightPool(b.group, 'KIT-L01 warm dining floor pool', [.92, .079, .68], 2.2, 1.86, '#f6c274', [-Math.PI / 2, 0, 0], 'KIT-L01'),
    b.softLightPool(b.group, 'KIT-L01 warm backsplash glow', [.82, 1.9, -2.17], 1.75, 1.36, '#f5c77e', [0, 0, 0], 'KIT-L01')
  ];
  b.group.add(pendantLight);
  b.box(b.group, 'hanging utensil rail', [1.34, 2.04, -2.06], [1.12, .07, .08], palette.darkWood);
  for (let i = 0; i < 4; i += 1) {
    const x = .95 + i * .27;
    b.box(b.group, `utensil hook ${i}`, [x, 1.93, -2.06], [.025, .2, .025], palette.gold);
    b.box(b.group, `hanging kitchen tool ${i}`, [x, 1.76, -2.02], [.12, .3, .04], i % 2 ? palette.darkWood : '#89959a');
  }
  // Two hanging pans, matching the two silhouettes visible in the source image.
  for (const [i, x, radius] of [[0, 1.78, .19], [1, 2.2, .15]] as const) {
    const pan = b.cylinder(b.group, `hanging pan ${i + 1} dark enamel bowl`, [x, 2.34, -2.03], radius, radius, .07, '#45424a', undefined, 18);
    pan.rotation.x = Math.PI / 2;
    b.box(b.group, `hanging pan ${i + 1} handle`, [x + radius + .13, 2.34, -2.025], [.3, .045, .045], palette.darkWood).rotation.z = -.08;
  }
  // Tall pale-cream fridge with freezer split, handle and hand pinned note.
  b.box(b.group, 'tall pale cream refrigerator cabinet', [2.53, 1.61, -1.65], [.98, 3.08, 1.02], '#e9e2d4', 'fridge-note');
  b.box(b.group, 'refrigerator freezer door', [2.53, 2.53, -1.08], [.84, .95, .08], '#f5efe3', 'fridge-note');
  b.box(b.group, 'refrigerator lower door', [2.53, 1.34, -1.08], [.84, 1.36, .08], '#f2ecdf', 'fridge-note');
  b.box(b.group, 'refrigerator brass handle', [2.17, 1.75, -.99], [.055, .73, .07], palette.gold, 'fridge-note');
  b.box(b.group, 'pinned square fridge message', [2.74, 2.0, -.99], [.43, .46, .045], palette.paper, 'fridge-note');
  b.box(b.group, 'fridge note pink ribbon', [2.74, 2.0, -.96], [.035, .39, .025], palette.rose, 'fridge-note');
  b.sphere(b.group, 'magnet holding fridge note', [2.74, 2.25, -.95], .09, palette.rose, [.8, .55, .5], 'fridge-note');
  // Front breakfast table with two place settings and chairs.
  addTable(b, .92, 1.23, 1.72, 1.18, .76, '#b98766');
  for (const x of [.44, 1.39]) {
    addCeramicPlate(b, 'white ceramic dinner plate', x, .84, 1.23, .25, palette.white, 'two-plates');
    b.torus(b.group, 'plate inner groove', [x, .867, 1.23], .18, .004, '#d9cab2', 'two-plates', true);
    b.cylinder(b.group, 'linen napkin roll', [x + .24, .91, 1.23], .045, .045, .21, '#e7b49e', 'two-plates', 10).rotation.z = Math.PI / 2;
    addCeramicCup(b, 'matching white breakfast cup', x - .25, .88, 1.23, .083, .18, palette.white, 'two-plates');
    b.cylinder(b.group, 'tea inside breakfast cup', [x - .25, 1.064, 1.23], .063, .063, .012, '#8a5947', 'two-plates', 14);
  }
  addChair(b, -.08, 1.34, '#cf9980');
  addChair(b, 1.93, 1.34, '#879c88');
  addRug(b, 'kitchen striped', .15, .42, 2.9, 1.02, ['#c98576', '#eed9bb', '#9a5660'], 'stripe');
  // Tea set sits where the tea hotspot points, on the clear counter beside the range.
  b.lathe(b.group, 'rose glazed tea pot body', [-.63, 1.29, -1.45], vaseProfile(.29, .36), '#c66d75', 'tea', 36);
  b.cylinder(b.group, 'tea pot lid', [-.63, 1.68, -1.45], .12, .17, .1, palette.gold, 'tea', 12);
  b.sphere(b.group, 'tea pot lid knob', [-.63, 1.75, -1.45], .055, palette.gold, [.85, .85, .85], 'tea');
  const teaSpoutCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-.4, 1.48, -1.45), new THREE.Vector3(-.28, 1.5, -1.45),
    new THREE.Vector3(-.21, 1.64, -1.45), new THREE.Vector3(-.14, 1.75, -1.45)
  ]);
  const teaSpout = new THREE.Mesh(new THREE.TubeGeometry(teaSpoutCurve, 20, .045, 10, false), b.ceramicMaterial('#c66d75'));
  teaSpout.name = 'curved rose teapot spout'; teaSpout.userData['hotspotId'] = 'tea'; b.group.add(teaSpout);
  b.torus(b.group, 'tea pot rounded handle side', [-.9, 1.51, -1.45], .14, .028, '#c66d75', 'tea', true);
  addCeramicCup(b, 'one porcelain tea cup', -.43, 1.245, -1.0, .145, .19, palette.white, 'tea');
  b.cylinder(b.group, 'tea in cup', [-.43, 1.445, -1.0], .11, .11, .012, '#8a5947', 'tea', 12);
  anchors.set('tea', new THREE.Vector3(-.43, 1.49, -.98));
  anchors.set('fridge-note', new THREE.Vector3(2.74, 2.02, -.8));
  anchors.set('two-plates', new THREE.Vector3(.92, .93, 1.15));
}

function addDeskLamp(b: RoomBuilder, x: number, z: number, id: string, on: boolean): THREE.PointLight {
  b.cylinder(b.group, 'brass desk lamp weighted foot', [x, 1.18, z], .2, .28, .08, palette.gold, id, 16);
  const lower = b.cylinder(b.group, 'desk lamp articulated lower arm', [x - .06, 1.38, z], .035, .035, .42, palette.gold, id, 8); lower.rotation.z = -.42;
  const upper = b.cylinder(b.group, 'desk lamp upper arm', [x - .25, 1.68, z], .03, .03, .4, palette.darkWood, id, 8); upper.rotation.z = .66;
  const shade = b.pleatedShade(b.group, 'enamel desk lamp shade', [x - .37, 1.88, z], .19, .29, .26, '#e4bd78', id);
  shade.rotation.z = .5;
  const bulb = b.sphere(b.group, 'STU-L01 glowing bulb inside shade', [x - .32, 1.76, z + .04], .07, '#ffe3aa', [.9, 1.2, .9], id, .36);
  const bulbMaterial = (bulb.material as THREE.MeshStandardMaterial).clone();
  bulbMaterial.emissive.set('#ffb550');
  bulbMaterial.emissiveIntensity = on ? .8 : .03;
  bulb.material = bulbMaterial;
  const shadeMaterial = (shade.material as THREE.MeshStandardMaterial).clone();
  shadeMaterial.emissive.set('#ffd596');
  shadeMaterial.emissiveIntensity = on ? .2 : .015;
  shadeMaterial.color.set(on ? '#e4bd78' : '#87704b');
  shade.material = shadeMaterial;
  const light = new THREE.PointLight('#ffe0a7', on ? 6.2 : .06, 4.2, 2);
  light.name = 'desk-lamp'; light.position.set(x - .34, 1.76, z + .04); b.group.add(light);
  light.userData['fixtureId'] = 'STU-L01';
  light.userData['defaultOn'] = on;
  light.userData['onIntensity'] = 6.2;
  light.userData['offIntensity'] = .06;
  light.userData['emissiveObject'] = shadeMaterial;
  light.userData['bulbMaterial'] = bulbMaterial;
  light.userData['bulbOnEmissiveIntensity'] = .8;
  light.userData['bulbOffEmissiveIntensity'] = .03;
  light.userData['onEmissiveIntensity'] = .2;
  light.userData['offEmissiveIntensity'] = .015;
  light.userData['onColor'] = '#e4bd78';
  light.userData['offColor'] = '#87704b';
  return light;
}

function addStudy(b: RoomBuilder, anchors: Map<string, THREE.Vector3>, lampOn: boolean): THREE.PointLight {
  addShell(b, '#bfae91');
  b.softShadow(b.group, 'study desk contact shadow', .66, -.62, 3.18, 1.42, .42);
  b.softShadow(b.group, 'study reading chair contact shadow', -2.12, .94, 1.34, 1.42, .38);
  addRug(b, 'study', -.25, .55, 3.6, 2.35, ['#788c7b', '#ddc9a6', '#f1e0c7'], 'diamond');
  addWindow(b, -1.92, 2.3, -2.26, 1.4, 1.32, 'window', true);
  addCurtains(b, -1.92, 2.3, -2.36, 1.4, 1.3, ['#e9dfcd', '#f2e8d8']);
  // Deep desk, three drawers on its right pedestal, brass pulls, paper stack and open notebook.
  b.box(b.group, 'solid writing desk pedestal', [.66, .65, -.62], [2.74, .92, .95], '#956851');
  b.box(b.group, 'writing desk polished oak top', [.66, 1.2, -.62], [3.02, .15, 1.18], '#c39470');
  b.box(b.group, 'left desk drawer', [-.11, .78, -.1], [.55, .28, .08], '#b78362');
  b.sphere(b.group, 'left drawer brass pull', [-.11, .79, -.04], .045, palette.gold, [.8, .8, .5]);
  for (const [i, y] of [.43, .71, .99].entries()) {
    b.box(b.group, `right desk drawer ${i + 1}`, [1.32, y, -.1], [.7, .23, .08], '#b78362');
    b.box(b.group, `right drawer inset ${i + 1}`, [1.32, y, -.052], [.58, .15, .02], '#c99975');
    b.sphere(b.group, `right drawer brass pull ${i + 1}`, [1.32, y, -.035], .04, palette.gold, [.8, .8, .5]);
  }
  b.box(b.group, 'opened journal cover', [-.12, 1.31, -.43], [.88, .065, .64], '#7e5663', 'notebook');
  b.box(b.group, 'cream open journal pages', [-.12, 1.35, -.41], [.78, .018, .55], palette.paper, 'notebook');
  b.box(b.group, 'journal center binding', [-.12, 1.37, -.41], [.025, .018, .54], palette.rose, 'notebook');
  for (let line = 0; line < 5; line += 1) b.box(b.group, `journal handwritten line ${line}`, [-.12, 1.365, -.61 + line * .09], [.58, .008, .009], '#a7a7a2', 'notebook');
  b.box(b.group, 'little paper pile on desk', [.55, 1.31, -.45], [.48, .045, .38], '#eddfc7');
  const pen = b.cylinder(b.group, 'wooden pencil on desk', [.7, 1.36, -.45], .018, .018, .55, palette.deepPlum, undefined, 6); pen.rotation.z = Math.PI / 2;
  const deskLamp = addDeskLamp(b, 1.78, -.54, 'desk-lamp', lampOn);
  deskLamp.userData['glowObjects'] = [
    b.softLightPool(b.group, 'STU-L01 warm study wall glow', [1.45, 2.05, -2.36], 1.85, 1.72, '#f5bd70', [0, 0, 0], 'STU-L01', lampOn),
    b.softLightPool(b.group, 'STU-L01 warm desk pool', [1.18, 1.224, -.62], 1.9, 1.32, '#f5bd70', [-Math.PI / 2, 0, 0], 'STU-L01', lampOn)
  ];
  b.cylinder(b.group, 'painted pencil cup', [.82, 1.48, -.92], .13, .16, .28, '#748f7c', undefined, 12);
  for (let i = 0; i < 5; i += 1) {
    const pencil = b.cylinder(b.group, `pencil set ${i}`, [.72 + i * .05, 1.73 + (i % 2) * .04, -.92], .014, .014, .48, ['#d4a565','#795f7a','#b86361'][i % 3], undefined, 6);
    pencil.rotation.z = (i - 2) * .05;
  }
  // Corkboard with pinned notes, pressed flower, string and a small clip rail.
  b.box(b.group, 'wood framed cork notice board', [.15, 2.55, -2.23], [1.68, 1.24, .13], '#a77552');
  b.box(b.group, 'warm cork insert', [.15, 2.55, -2.14], [1.5, 1.06, .035], '#bd8a61');
  for (let i = 0; i < 4; i += 1) {
    const x = -.36 + (i % 2) * .95, y = 2.78 - Math.floor(i / 2) * .45;
    b.box(b.group, `pinned paper ${i}`, [x, y, -2.1], [.48, .34, .045], i % 2 ? '#f6e8cf' : '#efe0c7');
    b.box(b.group, `pinned note ink ${i}`, [x, y, -2.07], [.3, .015, .012], '#aa8c7a');
    b.sphere(b.group, `colored board pin ${i}`, [x, y + .12, -2.045], .04, i % 2 ? '#bc6970' : palette.gold, [.8, .8, .55]);
  }
  b.box(b.group, 'notice board hanging string', [.16, 2.42, -2.05], [1.1, .018, .018], palette.rose).rotation.z = -.12;
  addShelf(b, 2.53, 2.18, -2.09, .85, 2);
  addTrailingVine(b, 'study shelf ivy', [2.9, 2.96, -1.88], .92, 1);
  addArt(b, 2.53, 2.98, -2.19, .58, .62, 'little landscape by desk', 'landscape', ['#e4d3b9','#c4a081','#5d7180','#819071']);
  // Reading chair and small lounge corner with throw, mug and open book.
  addChair(b, .66, .6, '#7b7d70');
  addChair(b, -2.12, .94, '#7c6473');
  b.box(b.group, 'reading chair knitted throw', [-2.37, 1.42, .73], [.32, .74, .62], '#d7ad9c');
  for (let i = 0; i < 4; i += 1) b.box(b.group, `knit throw tassel ${i}`, [-2.35 + i * .12, 1.01, 1.08], [.025, .2, .025], '#f0d6c2');
  addTable(b, -2.48, 1.15, .62, .58, .56, palette.lightWood);
  b.cylinder(b.group, 'lounge corner tea mug', [-2.48, .68, 1.15], .13, .16, .24, palette.white, undefined, 12);
  addBooks(b, -2.48, .66, 1.42, 2, true);
  addPlant(b, 2.54, 1.4, 'broad');
  anchors.set('desk-lamp', new THREE.Vector3(1.42, 1.9, -.48));
  anchors.set('notebook', new THREE.Vector3(-.12, 1.43, -.3));
  anchors.set('window', new THREE.Vector3(-1.92, 2.3, -2.03));
  return deskLamp;
}

function addBedroom(b: RoomBuilder, anchors: Map<string, THREE.Vector3>, lampOn: boolean): THREE.PointLight {
  addShell(b, '#c9a3a3');
  b.softShadow(b.group, 'bedroom bed contact shadow', -.72, .44, 3.72, 2.76, .46);
  b.softShadow(b.group, 'bedroom dresser contact shadow', 1.45, -1.98, 2.15, 1.18, .36);
  addRug(b, 'bedroom rose and cream', -.08, .78, 3.65, 2.18, ['#b97883', '#f0d9c9', '#f5e4cf'], 'floral');
  addWindow(b, -2.03, 2.34, -2.27, 1.2, 1.45, undefined, true);
  addCurtains(b, -2.03, 2.34, -2.27, 1.2, 1.45, ['#f0dcc6', '#f7e7d3']);
  addPlant(b, -2.42, -2.02, 'flowers', undefined, 1.49);
  addPlant(b, -1.64, -2.02, 'broad', undefined, 1.49);
  // Large bed with carved headboard, layered bedding, five visible pillows and quilted folded throw.
  b.box(b.group, 'oak bedroom bed plinth', [-.72, .38, .44], [3.34, .56, 2.48], '#93694f');
  b.paddedBox(b.group, 'cream mattress', [-.72, .77, .39], [3.22, .3, 2.4], '#f8e8d7');
  b.paddedBox(b.group, 'tall upholstered headboard', [-.72, 1.26, -.83], [3.36, 1.08, .18], '#a66e77');
  b.box(b.group, 'headboard inset panel', [-.72, 1.33, -.72], [2.96, .92, .055], '#bd8790');
  b.drapedFabric(b.group, 'soft rose duvet with loose edge drape', [-.72, 0, .72], [3.12, 1.7], .99, '#d98e9a', 'pillow');
  b.paddedBox(b.group, 'duvet cream top fold', [-.72, 1.035, -.06], [3.04, .09, .42], '#f0d4ca');
  b.drapedThrow(b.group, 'knitted blush throw draped across the foot of the bed', [-.72, 1.02, 1.54], 3.05, .72, .42, '#d58b91', 'pillow');
  const bedPillows = [
    { x: -1.57, y: 1.13, z: -.38, color: '#eab6b8', size: [1.02, .25, .63] as const, name: 'left rose sleeping pillow' },
    { x: .13, y: 1.13, z: -.38, color: '#efc3c2', size: [1.02, .25, .63] as const, name: 'right rose sleeping pillow' },
    { x: -.78, y: 1.18, z: -.22, color: '#f6eadc', size: [.88, .25, .57] as const, name: 'partly tucked ivory pillow' }
  ] as const;
  for (const pillow of bedPillows) {
    const mesh = b.paddedBox(b.group, pillow.name, [pillow.x, pillow.y, pillow.z], pillow.size, pillow.color, 'pillow');
    mesh.rotation.z = pillow.x < -.8 ? -.035 : .025;
  }
  b.paddedBox(b.group, 'cream textured accent pillow', [-1.17, 1.26, -.02], [.72, .24, .5], '#f5e8d8', 'pillow');
  addFlowerPillow(b, -.47, 1.28, -.005, 'pillow');
  // Matching bedside cabinet with drawer, keepsake box and shaded night light.
  b.box(b.group, 'bedside cabinet carcass', [2.47, .67, -.19], [.82, .91, .79], palette.wood);
  b.box(b.group, 'bedside cabinet drawer front', [2.47, .77, .23], [.68, .3, .055], '#bb8b6d');
  b.sphere(b.group, 'bedside brass drawer pull', [2.47, .78, .275], .055, palette.gold, [.8, .8, .5]);
  const lamp = addLamp(b, 2.47, -.22, 'night-lamp', lampOn, 'table', 'BED-L01');
  lamp.userData['glowObjects'] = [
    b.softLightPool(b.group, 'BED-L01 warm bedside wall glow', [2.1, 1.85, -2.36], 1.7, 2.05, '#f4b36e', [0, 0, 0], 'BED-L01', lampOn),
    b.softLightPool(b.group, 'BED-L01 warm bedside floor pool', [2.45, .079, -.22], 1.7, 1.45, '#f4b36e', [-Math.PI / 2, 0, 0], 'BED-L01', lampOn)
  ];
  b.box(b.group, 'stacked bedside bedtime books', [2.25, 1.0, .1], [.42, .07, .3], '#718078');
  b.box(b.group, 'book pages', [2.25, 1.045, .1], [.37, .015, .26], palette.paper);
  // Wide dresser, small jewelry case and a pair of floating shelves.
  b.box(b.group, 'bedroom dresser body', [1.45, .74, -1.98], [1.84, 1.0, .7], '#a87963');
  b.box(b.group, 'dresser top slab', [1.45, 1.28, -1.91], [2.0, .12, .82], '#c39a77');
  for (const y of [.52, .86]) for (const x of [.89, 1.83]) {
    b.box(b.group, `dresser drawer ${x}-${y}`, [x, y, -1.59], [.75, .25, .055], '#c39172');
    b.sphere(b.group, `dresser drawer pull ${x}-${y}`, [x, y, -1.54], .04, palette.gold, [.8, .8, .5]);
  }
  b.box(b.group, 'pink keepsake letters box lower half', [.97, 1.48, -1.82], [.64, .26, .45], '#9d5666', 'letter-box');
  b.box(b.group, 'pink keepsake box lid', [.97, 1.65, -1.82], [.7, .07, .5], '#d18b91', 'letter-box');
  b.sphere(b.group, 'keepsake heart clasp', [.97, 1.6, -1.55], .065, palette.gold, [1, .8, .55], 'letter-box');
  b.box(b.group, 'pink jewelry case', [1.73, 1.48, -1.82], [.42, .3, .36], '#bd7180');
  b.box(b.group, 'jewelry case lid', [1.73, 1.65, -1.82], [.47, .07, .4], palette.gold);
  addPlant(b, 2.08, -1.83, 'flowers');
  addShelf(b, -.18, 2.27, -2.11, .86, 2);
  addTrailingVine(b, 'bedroom shelf ivy', [-.58, 3.04, -1.9], .92, -1);
  addArt(b, 1.67, 2.62, -2.24, .58, .72, 'quiet moon print', 'night', ['#303953','#e6bd8e','#5e788b','#95a3a3']);
  addArt(b, -.94, 2.7, -2.23, .58, .7, 'small pressed leaf print', 'botanical', ['#e5d4c4','#617969','#bb7a77','#d9b36f']);
  // Woven wall textile with tassels and a round foot pouf.
  b.box(b.group, 'woven rose wall hanging', [.58, 2.52, -2.15], [.86, 1.05, .08], '#aa7972');
  for (let i = 0; i < 6; i += 1) b.box(b.group, `wall hanging woven stripe ${i}`, [.58, 2.52, -2.09], [.06, .94, .025], i % 2 ? '#d9b393' : '#efd7bd');
  for (let i = -2; i <= 2; i += 1) b.box(b.group, `wall hanging fringe ${i}`, [.58 + i * .13, 1.92, -2.12], [.025, .2, .03], '#e2c29d');
  b.cylinder(b.group, 'round knitted foot pouf', [1.96, .34, 1.36], .52, .52, .48, '#a47978', undefined, 16);
  for (let i = 0; i < 7; i += 1) b.box(b.group, `pouf stitched seam ${i}`, [1.96, .35, 1.36], [.02, .36, .92], '#d3aaa0').rotation.y = i * Math.PI / 7;
  addPlant(b, -2.62, 1.1, 'broad');
  anchors.set('letter-box', new THREE.Vector3(.97, 1.66, -1.55));
  anchors.set('pillow', new THREE.Vector3(-.77, 1.33, -.1));
  anchors.set('night-lamp', new THREE.Vector3(2.47, 1.98, -.22));
  return lamp;
}

function citySkyPaint(ctx: CanvasRenderingContext2D, size: number): void {
  const gradient = ctx.createLinearGradient(0, 0, 0, size);
  gradient.addColorStop(0, '#35415f'); gradient.addColorStop(.54, '#69738a'); gradient.addColorStop(.82, '#ad818b'); gradient.addColorStop(1, '#dda17f');
  ctx.fillStyle = gradient; ctx.fillRect(0, 0, size, size);
  for (const [x, y, w, h] of [[0,.52,.18,.48],[.15,.42,.16,.58],[.3,.59,.17,.41],[.47,.35,.17,.65],[.63,.52,.15,.48],[.77,.45,.13,.55],[.88,.58,.12,.42]] as const) {
    ctx.fillStyle = ['#303a53','#45445a','#343c55'][Math.round(x * 10) % 3]; ctx.fillRect(x * size, y * size, w * size, h * size);
    ctx.fillStyle = '#f4ca8b';
    for (let wx = x * size + 9; wx < (x + w) * size - 5; wx += 18) for (let wy = y * size + 12; wy < size - 8; wy += 23) if ((Math.floor(wx + wy) % 3) !== 0) ctx.fillRect(wx, wy, 6, 9);
  }
}

function addBalcony(b: RoomBuilder, anchors: Map<string, THREE.Vector3>): void {
  b.softShadow(b.group, 'balcony table contact shadow', .15, .42, 1.95, 1.8, .4);
  b.softShadow(b.group, 'balcony lounge chair contact shadow', -1.78, .86, 1.62, 1.6, .38);
  b.box(b.group, 'balcony floating stone plinth', [0, -.24, .1], [6.62, .38, 5.08], '#55485e');
  b.box(b.group, 'balcony sandstone floor', [0, -.005, .1], [6.42, .14, 4.96], '#867780');
  for (let x = -2.8; x <= 2.7; x += .48) b.box(b.group, `balcony deck board joint ${x}`, [x, .075, .15], [.018, .012, 4.65], '#635b66');
  const sky = b.unlitTextureMaterial('balcony-city-skyline', citySkyPaint);
  b.plane(b.group, 'procedural Japanese city at dusk', [0, 2.52, -2.48], 6.32, 4.75, sky);
  const coolSkyFill = new THREE.DirectionalLight('#9aaed0', .82);
  coolSkyFill.name = 'BAL-SKY01 cool city fill';
  coolSkyFill.position.set(-1, 5, 3);
  b.group.add(coolSkyFill);
  // Several real depth planes create natural parallax as the camera moves around the balcony.
  const skylineLayers = [
    { z: -2.34, baseY: .6, color: '#46516b', width: .72, heights: [1.45, 2.05, 1.25, 2.35, 1.55, 1.9, 1.3] },
    { z: -2.02, baseY: .47, color: '#3d4863', width: .58, heights: [1.0, 1.6, .92, 1.85, 1.2, 1.52, 1.05] },
    { z: -1.72, baseY: .38, color: '#333e59', width: .43, heights: [.72, 1.12, .64, 1.35, .82, 1.0, .7] }
  ] as const;
  for (const [layerIndex, layer] of skylineLayers.entries()) {
    for (let i = 0; i < layer.heights.length; i += 1) {
      const x = -2.85 + i * .9 + (layerIndex % 2 ? .16 : 0);
      const height = layer.heights[i];
      const building = b.box(b.group, `city skyline layer ${layerIndex + 1} building ${i + 1}`, [x, layer.baseY + height / 2, layer.z], [layer.width, height, .13], layer.color);
      const floors = Math.max(1, Math.floor(height / .34));
      for (let floor = 0; floor < floors; floor += 1) {
        if ((i + floor + layerIndex) % 3 === 0) continue;
        const window = b.box(b.group, `city layer ${layerIndex + 1} lit window ${i + 1}-${floor}`, [x, layer.baseY + .2 + floor * .31, layer.z + .075], [.045, .075, .018], floor % 2 ? '#d8b889' : '#eac98f', undefined, .58);
        const windowMaterial = window.material as THREE.MeshStandardMaterial;
        windowMaterial.emissive.set('#ffd18b'); windowMaterial.emissiveIntensity = .42;
      }
    }
  }
  // A small lantern and trailing ivy frame the open view without turning the balcony into an indoor room.
  b.box(b.group, 'balcony wall lantern backplate', [-2.96, 2.58, -.86], [.12, .4, .32], palette.darkWood);
  const lanternBulb = b.box(b.group, 'balcony amber lantern', [-2.78, 2.44, -.86], [.25, .34, .24], '#f5d391');
  const lanternBulbMaterial = (lanternBulb.material as THREE.MeshStandardMaterial).clone();
  lanternBulbMaterial.emissive.set('#ffc86e');
  lanternBulbMaterial.emissiveIntensity = .9;
  lanternBulbMaterial.color.set('#f5d391');
  lanternBulb.material = lanternBulbMaterial;
  b.box(b.group, 'balcony lantern roof', [-2.78, 2.63, -.86], [.34, .09, .31], palette.darkWood);
  const wallLamp = new THREE.PointLight('#ffd39a', 2.4, 3, 2);
  wallLamp.name = 'BAL-L01';
  wallLamp.position.set(-2.65, 2.38, -.85);
  wallLamp.userData['fixtureId'] = 'BAL-L01';
  wallLamp.userData['emissiveObject'] = lanternBulbMaterial;
  wallLamp.userData['onIntensity'] = 2.4;
  wallLamp.userData['offIntensity'] = .025;
  wallLamp.userData['onEmissiveIntensity'] = .9;
  wallLamp.userData['offEmissiveIntensity'] = .035;
  wallLamp.userData['onColor'] = '#f5d391';
  wallLamp.userData['offColor'] = '#7a6848';
  wallLamp.userData['glowObjects'] = [
    b.softLightPool(b.group, 'BAL-L01 lantern wall wash', [-3.095, 2.34, -.84], 1.65, 1.8, '#f5b76e', [0, -Math.PI / 2, 0], 'BAL-L01'),
    b.softLightPool(b.group, 'BAL-L01 lantern floor pool', [-2.62, .079, -.5], 1.8, 1.48, '#f5b76e', [-Math.PI / 2, 0, 0], 'BAL-L01')
  ];
  b.group.add(wallLamp);
  for (let i = 0; i < 8; i += 1) {
    const leaf = b.sphere(b.group, `balcony wall ivy ${i}`, [-2.78 + Math.sin(i) * .2, 1.22 + i * .24, -.58 + Math.cos(i * 2) * .1], .15, i % 2 ? palette.green : palette.lightGreen, [.55, 1.2, .48]);
    leaf.rotation.z = -.4;
  }
  // Front and right handrail remain open above their thin rails to reveal the city.
  b.box(b.group, 'balcony front stone curb', [0, .55, 2.38], [5.9, .16, .19], '#c3a695');
  b.box(b.group, 'balcony front brass top rail', [0, .88, 2.38], [6.02, .12, .18], palette.darkWood);
  b.box(b.group, 'balcony right stone curb', [2.93, .55, .04], [.18, .16, 3.88], '#c3a695');
  b.box(b.group, 'balcony right top rail', [2.93, .96, .04], [.18, .12, 3.96], palette.darkWood);
  for (let x = -2.8; x <= 2.8; x += .47) b.box(b.group, `front iron baluster ${x.toFixed(1)}`, [x, .72, 2.38], [.055, .3, .07], '#dbcfb9');
  for (let z = -1.7; z <= 1.5; z += .48) b.box(b.group, `right iron baluster ${z.toFixed(1)}`, [2.93, .75, z], [.07, .42, .055], '#dbcfb9');
  // Crescent and stars have depth against the painted urban sky.
  b.sphere(b.group, 'warm ivory crescent moon', [2.16, 3.1, -2.24], .49, '#f5dfb5', [1, 1, .22], 'moon', .45);
  b.sphere(b.group, 'shadow carving the moon crescent', [2.39, 3.18, -2.16], .45, '#4e546b', [1, 1, .22]);
  for (const [i, x, y] of [[0,-.94,3.12],[1,-.18,3.32],[2,.62,2.95],[3,1.26,3.5],[4,2.75,2.64]] as const) b.sphere(b.group, `small star ${i}`, [x, y, -2.18], .045, '#fff0cc', [.8, .8, .35]);
  // Wicker lounge chair, stitched cushion and a warm throw on the left.
  addChair(b, -1.78, .78, '#9a826d', 'empty-chair', true);
  b.box(b.group, 'empty chair soft seat cushion', [-1.78, .91, .8], [.72, .16, .68], '#d6bfa6', 'empty-chair');
  b.box(b.group, 'folded rose throw over wicker arm', [-2.12, 1.52, .42], [.3, .78, .58], '#c78387', 'empty-chair');
  for (let i = 0; i < 5; i += 1) b.box(b.group, `chair throw crochet stripe ${i}`, [-2.25 + i * .055, 1.52, .73], [.018, .7, .025], '#ebc5b3', 'empty-chair');
  // Round table with two working looking clocks and a little flower vase.
  addTable(b, .42, .69, 1.5, 1.5, .86, '#9c705d', true);
  addClockOnTable(b, .12, .62, .34, 'Vietnam', '#b75f67');
  addClockOnTable(b, .82, .62, .34, 'Japan', '#58807b');
  b.cylinder(b.group, 'round lilac flower vase', [.42, 1.14, .99], .13, .19, .27, '#a88a9c', undefined, 12);
  b.cylinder(b.group, 'vase mouth', [.42, 1.29, .99], .12, .12, .035, palette.gold, undefined, 12);
  for (let i = 0; i < 5; i += 1) {
    const angle = i * Math.PI * .4;
    b.cylinder(b.group, `vase flower stem ${i}`, [.42 + Math.cos(angle) * .12, 1.56, .99 + Math.sin(angle) * .12], .012, .012, .55, palette.deepGreen, undefined, 6);
    b.sphere(b.group, `vase flower head ${i}`, [.42 + Math.cos(angle) * .18, 1.84 + (i % 2) * .08, .99 + Math.sin(angle) * .18], .12, i % 2 ? '#e6a2a1' : '#efd18c', [.9, .75, .9]);
  }
  // Tall fairy-lit shrub and rail-side flower troughs.
  addPlant(b, 2.35, -1.44, 'tall');
  for (let i = 0; i < 5; i += 1) {
    const angle = i * (Math.PI * 2 / 5), y = 1.18 + (i % 2) * .35;
    const bulb = b.sphere(b.group, `warm fairy bulb in shrub ${i + 1}`, [2.35 + Math.cos(angle) * .44, y, -1.44 + Math.sin(angle) * .38], .055, '#f8d88e', [.9, .9, .9], undefined, .35);
    const bulbMaterial = bulb.material as THREE.MeshStandardMaterial;
    bulbMaterial.emissive.set('#ffc55f');
    bulbMaterial.emissiveIntensity = 1.1;
  }
  const fairyLightFill = new THREE.PointLight('#ffc985', .5, 2.8, 2);
  fairyLightFill.name = 'BAL-L02 warm fairy-light cluster';
  fairyLightFill.position.set(2.3, 1.62, -1.35);
  b.group.add(fairyLightFill);
  b.box(b.group, 'front balcony flower trough', [-.15, .67, 1.77], [2.2, .32, .38], '#8a6156');
  for (let i = 0; i < 8; i += 1) {
    const x = -.95 + i * .23;
    b.cylinder(b.group, `front rail flower stem ${i}`, [x, .9, 1.68], .012, .012, .42, palette.deepGreen, undefined, 6);
    b.sphere(b.group, `front rail flower ${i}`, [x, 1.13 + (i % 2) * .04, 1.68], .09, i % 2 ? '#e5a29e' : '#f2d28c', [.9, .8, .8]);
    b.sphere(b.group, `front rail flower center ${i}`, [x, 1.14 + (i % 2) * .04, 1.68], .03, palette.gold, [.8, .8, .8]);
  }
  addRug(b, 'balcony midnight', -.25, .8, 2.68, 2.08, ['#5a576d', '#d7b48e', '#e8d4bc'], 'diamond');
  anchors.set('moon', new THREE.Vector3(2.16, 3.1, -1.98));
  anchors.set('two-clocks', new THREE.Vector3(.42, 1.18, .62));
  anchors.set('empty-chair', new THREE.Vector3(-1.78, 1.49, .86));
}

export function createHouse3DRoom(roomId: HouseRoomId, lampOn: boolean, options: { readonly includeShell?: boolean } = {}): House3DRoom {
  const b = new RoomBuilder(options.includeShell ?? true);
  b.group.name = `our-home-room-${roomId}`;
  const anchors = new Map<string, THREE.Vector3>();
  let lamp: THREE.PointLight | undefined;
  let cameraPosition: readonly [number, number, number] = [0, 4.6, 9.8];
  let cameraTarget: readonly [number, number, number] = [0, 1.2, 0];

  switch (roomId) {
    case 'entrance':
      if (b.includeShell) addEntrance(b, anchors);
      cameraPosition = [0, 5.55, 11.2]; cameraTarget = [0, 1.65, .12]; break;
    case 'living': addLiving(b, anchors); break;
    case 'kitchen': addKitchen(b, anchors); break;
    case 'study': lamp = addStudy(b, anchors, lampOn); break;
    case 'bedroom': lamp = addBedroom(b, anchors, lampOn); break;
    case 'balcony': addBalcony(b, anchors); cameraPosition = [0, 4.55, 10.2]; cameraTarget = [0, 1.3, 0]; break;
  }

  const focusShell = b.group.getObjectByName('room-focus-shell');
  if (focusShell instanceof THREE.Group && focusShell.parent) {
    focusShell.parent.remove(focusShell);
    batchRoomMeshes(b.group);
    b.group.add(focusShell);
    batchRoomMeshes(focusShell);
  } else {
    batchRoomMeshes(b.group);
  }

  return { group: b.group, anchors, cameraPosition, cameraTarget, lamp };
}

export function batchRoomMeshes(root: THREE.Group, exclude: (mesh: THREE.Mesh) => boolean = () => false): void {
  root.updateMatrixWorld(true);
  const rootInverse = root.matrixWorld.clone().invert();
  const batches = new Map<THREE.Material, Map<string, RoomMeshBatch>>();
  const sourcesToRemove: THREE.Mesh[] = [];
  root.traverse((object) => {
    if (!(object instanceof THREE.Mesh) || object instanceof THREE.InstancedMesh || object.userData['shadowLayer'] || exclude(object)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    if (materials.length !== 1 || materials[0].transparent || object.userData['fixtureId']) return;
    const material = materials[0];
    let hotspotId = typeof object.userData['hotspotId'] === 'string' ? object.userData['hotspotId'] as string : undefined;
    let ancestor = object.parent;
    while (!hotspotId && ancestor && ancestor !== root) {
      hotspotId = typeof ancestor.userData['hotspotId'] === 'string' ? ancestor.userData['hotspotId'] as string : undefined;
      ancestor = ancestor.parent;
    }
    let byHotspot = batches.get(material);
    if (!byHotspot) {
      byHotspot = new Map();
      batches.set(material, byHotspot);
    }
    const batchKey = `${hotspotId ?? ''}\u001f${geometrySignature(object.geometry)}`;
    let batch = byHotspot.get(batchKey);
    if (!batch) {
      batch = { material, hotspotId, geometries: [], sources: [] };
      byHotspot.set(batchKey, batch);
    }
    batch.geometries.push(object.geometry.clone().applyMatrix4(rootInverse.clone().multiply(object.matrixWorld)));
    batch.sources.push(object);
  });

  const interactionGroups = new Map<string, THREE.Group>();
  let batchIndex = 0;
  for (const byHotspot of batches.values()) {
    for (const batch of byHotspot.values()) {
      if (batch.geometries.length < 2) {
        for (const geometry of batch.geometries) geometry.dispose();
        continue;
      }
      const geometry = mergeGeometries(batch.geometries, false);
      for (const sourceGeometry of batch.geometries) sourceGeometry.dispose();
      if (!geometry) continue;
      sourcesToRemove.push(...batch.sources);
      const mesh = new THREE.Mesh(geometry, batch.material);
      mesh.name = batch.hotspotId ? `batched-hotspot:${batch.hotspotId}` : `batched-room-meshes:${batchIndex++}`;
      mesh.castShadow = batch.sources.some((source) => source.castShadow);
      mesh.receiveShadow = batch.sources.some((source) => source.receiveShadow);
      if (batch.hotspotId) {
        mesh.userData['hotspotId'] = batch.hotspotId;
        let interactionGroup = interactionGroups.get(batch.hotspotId);
        if (!interactionGroup) {
          interactionGroup = new THREE.Group();
          interactionGroup.name = `interaction:${batch.hotspotId}`;
          interactionGroup.userData['hotspotId'] = batch.hotspotId;
          interactionGroups.set(batch.hotspotId, interactionGroup);
          root.add(interactionGroup);
        }
        interactionGroup.add(mesh);
      } else {
        root.add(mesh);
      }
    }
  }
  for (const source of sourcesToRemove) source.parent?.remove(source);
  root.updateMatrixWorld(true);
}

function geometrySignature(geometry: THREE.BufferGeometry): string {
  const attributes = Object.entries(geometry.attributes)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([name, attribute]) => `${name}:${attribute.itemSize}:${attribute.normalized}:${attribute.array.constructor.name}`);
  return `${geometry.index ? 'indexed' : 'non-indexed'}|${attributes.join('|')}`;
}
