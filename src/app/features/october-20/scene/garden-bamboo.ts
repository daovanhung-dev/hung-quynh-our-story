import {
  BufferGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  Mesh,
  MeshStandardMaterial
} from 'three';

export interface BambooLeafMotion {
  readonly mesh: Mesh;
  readonly rest: readonly [number, number, number];
  readonly phase: number;
}

export function createBambooLeafGeometry(): BufferGeometry {
  const rows = 12;
  const columns = 4;
  const positions: number[] = [];
  const indices: number[] = [];
  for (let row = 0; row <= rows; row += 1) {
    const along = row / rows;
    const taper = Math.pow(Math.sin(Math.PI * along), 0.74);
    const width = 0.105 * taper * (0.84 + 0.16 * Math.cos(along * Math.PI));
    const centerLift = Math.sin(Math.PI * along) * 0.075 + along * 0.018;
    for (let column = 0; column <= columns; column += 1) {
      const across = column / columns * 2 - 1;
      const serration = Math.abs(across) > 0.85 ? Math.sin(along * Math.PI * 16) * 0.006 : 0;
      positions.push(
        across * (width + serration),
        centerLift + (1 - Math.abs(across)) * 0.018,
        along * 0.69
      );
    }
  }
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const a = row * (columns + 1) + column;
      const b = a + columns + 1;
      indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function addBambooFoliage(parent: Group, seed = 0): BambooLeafMotion[] {
  const geometry = createBambooLeafGeometry();
  const greens = [0x66884e, 0x779958, 0x5e7c48].map((color) =>
    new MeshStandardMaterial({ color, roughness: 0.78, side: DoubleSide })
  );
  const crowns = [
    { x: -0.28, y: 0.98, z: -0.1 },
    { x: 0.05, y: 1.14, z: 0.02 },
    { x: 0.31, y: 0.88, z: 0.08 }
  ];
  const leaves: BambooLeafMotion[] = [];

  crowns.forEach((crown, crownIndex) => {
    const branch = new Group();
    branch.name = `bamboo-leaf-branch-${seed}-${crownIndex + 1}`;
    branch.position.set(crown.x, crown.y, crown.z);
    parent.add(branch);
    for (let leafIndex = 0; leafIndex < 6; leafIndex += 1) {
      const angle = seed * 0.47 + leafIndex / 6 * Math.PI * 2 + crownIndex * 0.38;
      const mesh = new Mesh(geometry, greens[(leafIndex + crownIndex) % greens.length]);
      mesh.name = 'bamboo-frond';
      mesh.position.set(Math.cos(angle) * 0.045, 0, Math.sin(angle) * 0.045);
      mesh.rotation.set(-0.48 + (leafIndex % 3) * 0.11, angle, Math.sin(angle) * 0.15);
      mesh.scale.setScalar(0.74 + (leafIndex % 3) * 0.14);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      branch.add(mesh);
      leaves.push({ mesh, rest: [mesh.rotation.x, mesh.rotation.y, mesh.rotation.z], phase: angle + seed * 0.73 });
    }
  });

  return leaves;
}
