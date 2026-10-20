import {
  Mesh,
  MeshBasicMaterial,
  Shape,
  ShapeGeometry,
  Vector3,
  type Object3D,
  type Scene
} from 'three';
import type { GardenHotspotSelection } from './garden-interactions';
import type { RoseGardenWorldResult } from './rose-garden-world';

interface PetalParticle {
  readonly mesh: Mesh;
  age: number;
  readonly velocity: Vector3;
  spin: number;
}

export interface GardenAnimationController {
  readonly update: (deltaSeconds: number, elapsedSeconds: number) => void;
  readonly reactToHotspot: (selection: GardenHotspotSelection) => void;
  readonly setReducedMotion: (reduced: boolean) => void;
  readonly dispose: () => void;
}

function makeFloatingPetalGeometry(): ShapeGeometry {
  const shape = new Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(-0.18, 0.08, -0.19, 0.42, 0, 0.55);
  shape.bezierCurveTo(0.19, 0.42, 0.18, 0.08, 0, 0);
  return new ShapeGeometry(shape);
}

function createPetalPool(scene: Scene): PetalParticle[] {
  const geometry = makeFloatingPetalGeometry();
  const colors = [0xe6577b, 0xf29bb0, 0xffe4d1];
  const materials = colors.map((color) => new MeshBasicMaterial({ color, side: 2, transparent: true, opacity: 0.92, depthWrite: false, toneMapped: false }));
  return Array.from({ length: 18 }, (_, index) => {
    const mesh = new Mesh(geometry, materials[index % materials.length]);
    mesh.name = `tap-petal-${index + 1}`;
    mesh.visible = false;
    mesh.scale.setScalar(0.09 + (index % 3) * 0.015);
    scene.add(mesh);
    return { mesh, age: 5, velocity: new Vector3(), spin: 0 };
  });
}

export function createGardenAnimations(scene: Scene, world: RoseGardenWorldResult): GardenAnimationController {
  const particles = createPetalPool(scene);
  let reducedMotion = false;
  let burstIndex = 0;
  let rippleAge = 5;

  const reactToHotspot = (selection: GardenHotspotSelection): void => {
    if (selection.id === 'bridge-water') {
      rippleAge = 0;
      world.ripple.visible = !reducedMotion;
      world.ripple.position.set(selection.point[0], 0.13, selection.point[2]);
      return;
    }
    if (reducedMotion || !['rose-red', 'rose-pink', 'butterfly'].includes(selection.id)) return;
    const [x, y, z] = selection.point;
    for (let index = 0; index < 7; index += 1) {
      const particle = particles[burstIndex % particles.length];
      burstIndex += 1;
      particle.age = 0;
      particle.mesh.visible = true;
      particle.mesh.position.set(x + (Math.random() - 0.5) * 0.18, y + (Math.random() - 0.5) * 0.12, z + (Math.random() - 0.5) * 0.18);
      particle.velocity.set((Math.random() - 0.5) * 0.65, 0.35 + Math.random() * 0.52, (Math.random() - 0.5) * 0.5);
      particle.spin = (Math.random() - 0.5) * 4.4;
      particle.mesh.rotation.set(Math.random() * 0.8, Math.random() * Math.PI, Math.random() * Math.PI);
    }
  };

  return {
    update(deltaSeconds, elapsedSeconds) {
      if (reducedMotion) return;
      const delta = Math.min(deltaSeconds, 0.05);
      world.fauna.update(delta, elapsedSeconds);

      for (const particle of particles) {
        if (!particle.mesh.visible) continue;
        particle.age += delta;
        if (particle.age >= 1.75) {
          particle.mesh.visible = false;
          continue;
        }
        particle.velocity.y -= delta * 0.44;
        particle.mesh.position.addScaledVector(particle.velocity, delta);
        particle.mesh.rotation.z += particle.spin * delta;
        const material = particle.mesh.material as MeshBasicMaterial;
        material.opacity = Math.max(0, 0.92 * (1 - particle.age / 1.75));
      }

      if (world.ripple.visible) {
        rippleAge += delta;
        if (rippleAge >= 2.2) {
          world.ripple.visible = false;
          (world.ripple.material as MeshBasicMaterial).opacity = 0.38;
        } else {
          const progress = rippleAge / 2.2;
          world.ripple.scale.setScalar(0.75 + progress * 3.2);
          (world.ripple.material as MeshBasicMaterial).opacity = 0.38 * (1 - progress);
        }
      }
    },
    reactToHotspot,
    setReducedMotion(reduced) {
      reducedMotion = reduced;
      if (reduced) {
        world.fauna.update(0, 0);
        particles.forEach(({ mesh }) => { mesh.visible = false; });
        world.ripple.visible = false;
      }
    },
    dispose() {
      particles.forEach(({ mesh }) => { mesh.visible = false; });
      world.fauna.dispose();
    }
  };
}
