import * as THREE from "three";

export interface SurfaceInstanceData {
  positions: Float32Array;
  normals: Float32Array;
  phases: Float32Array;
  baseScales: Float32Array;
  count: number;
}

export interface AxonSegment {
  ax: number;
  ay: number;
  az: number;
  bx: number;
  by: number;
  bz: number;
  dx: number;
  dy: number;
  dz: number;
  length: number;
  speed: number;
  phaseOffset: number;
}

export interface AxonPathwayData {
  linePositions: Float32Array;
  segments: AxonSegment[];
}

export interface HaloInstanceData {
  basePositions: Float32Array;
  normals: Float32Array;
  phases: Float32Array;
  scales: Float32Array;
  count: number;
}

const GOLDEN_RATIO = 0.61803398875;

function fract(x: number): number {
  return x - Math.floor(x);
}

/**
 * Sample evenly distributed positions and unit normals across mesh surfaces
 * using deterministic golden-ratio phases and minimum spacing checks.
 */
export function sampleSurfaceInstances(
  meshes: THREE.Mesh[],
  maxCount = 420,
  minDistSq = 0.016,
): SurfaceInstanceData {
  const candidatesPos: THREE.Vector3[] = [];
  const candidatesNorm: THREE.Vector3[] = [];
  const normalMatrix = new THREE.Matrix3();

  for (const mesh of meshes) {
    mesh.updateMatrixWorld(true);
    normalMatrix.getNormalMatrix(mesh.matrixWorld);

    const posAttr = mesh.geometry.getAttribute("position");
    if (!posAttr || posAttr.count === 0) continue;
    const normAttr = mesh.geometry.getAttribute("normal");

    // Stride keeps candidate pool bounded while still covering the full mesh.
    const step = Math.max(1, Math.floor(posAttr.count / Math.max(maxCount * 2, 1)));
    for (let i = 0; i < posAttr.count; i += step) {
      const p = new THREE.Vector3().fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
      const n = new THREE.Vector3();
      if (normAttr) {
        n.fromBufferAttribute(normAttr, i).applyMatrix3(normalMatrix);
      } else {
        n.copy(p);
      }
      if (n.lengthSq() > 1e-6) {
        n.normalize();
      } else {
        n.set(0, 1, 0);
      }
      candidatesPos.push(p);
      candidatesNorm.push(n);
    }
  }

  const selectedPos: THREE.Vector3[] = [];
  const selectedNorm: THREE.Vector3[] = [];

  for (let i = 0; i < candidatesPos.length; i++) {
    const candidate = candidatesPos[i];
    let tooClose = false;
    for (let j = 0; j < selectedPos.length; j++) {
      if (candidate.distanceToSquared(selectedPos[j]) < minDistSq) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) {
      selectedPos.push(candidate);
      selectedNorm.push(candidatesNorm[i]);
      if (selectedPos.length >= maxCount) break;
    }
  }

  const count = selectedPos.length;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const baseScales = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const p = selectedPos[i];
    const n = selectedNorm[i];
    const ix = i * 3;
    positions[ix] = p.x;
    positions[ix + 1] = p.y;
    positions[ix + 2] = p.z;
    normals[ix] = n.x;
    normals[ix + 1] = n.y;
    normals[ix + 2] = n.z;

    const phase = fract(i * GOLDEN_RATIO);
    phases[i] = phase;
    baseScales[i] = 0.72 + fract(i * 0.381966 + 0.17) * 0.66;
  }

  return { positions, normals, phases, baseScales, count };
}

/**
 * Connect nearby surface nodes into axon segments with normalized travel vectors
 * for both the static LineSegments lattice and instanced travelling pulses.
 */
export function buildAxonPathways(
  positions: Float32Array,
  nodeCount: number,
  maxSegments = 260,
): AxonPathwayData {
  const segments: AxonSegment[] = [];
  const lineValues: number[] = [];
  const minDistSq = 0.022;
  const maxDistSq = 0.24;

  for (let i = 0; i < nodeCount && segments.length < maxSegments; i++) {
    const ax = positions[i * 3];
    const ay = positions[i * 3 + 1];
    const az = positions[i * 3 + 2];
    let links = 0;

    for (let j = i + 1; j < nodeCount && links < 3 && segments.length < maxSegments; j++) {
      const bx = positions[j * 3];
      const by = positions[j * 3 + 1];
      const bz = positions[j * 3 + 2];
      const rx = bx - ax;
      const ry = by - ay;
      const rz = bz - az;
      const dSq = rx * rx + ry * ry + rz * rz;

      if (dSq >= minDistSq && dSq <= maxDistSq) {
        const length = Math.sqrt(dSq);
        const invLen = 1 / length;
        const idx = segments.length;
        segments.push({
          ax,
          ay,
          az,
          bx,
          by,
          bz,
          dx: rx * invLen,
          dy: ry * invLen,
          dz: rz * invLen,
          length,
          speed: 0.28 + fract(idx * GOLDEN_RATIO) * 0.42,
          phaseOffset: fract(idx * 0.7548776662),
        });
        lineValues.push(ax, ay, az, bx, by, bz);
        links += 1;
      }
    }
  }

  return {
    linePositions: new Float32Array(lineValues),
    segments,
  };
}

/**
 * Procedurally spawn ambient micro-crystal positions offset outward along
 * cortical surface normals with deterministic phases and scales.
 */
export function buildHaloInstances(
  positions: Float32Array,
  normals: Float32Array,
  sourceCount: number,
  maxHalo = 160,
): HaloInstanceData {
  if (sourceCount <= 0 || maxHalo <= 0) {
    return {
      basePositions: new Float32Array(0),
      normals: new Float32Array(0),
      phases: new Float32Array(0),
      scales: new Float32Array(0),
      count: 0,
    };
  }

  const count = Math.min(sourceCount, maxHalo);
  const step = sourceCount / count;
  const basePositions = new Float32Array(count * 3);
  const haloNormals = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const scales = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const srcIdx = Math.min(sourceCount - 1, Math.floor(i * step));
    const sx = srcIdx * 3;
    const dx = i * 3;

    const nx = normals[sx];
    const ny = normals[sx + 1];
    const nz = normals[sx + 2];
    const offset = 0.16 + fract(i * GOLDEN_RATIO + 0.11) * 0.4;

    basePositions[dx] = positions[sx] + nx * offset;
    basePositions[dx + 1] = positions[sx + 1] + ny * offset;
    basePositions[dx + 2] = positions[sx + 2] + nz * offset;

    haloNormals[dx] = nx;
    haloNormals[dx + 1] = ny;
    haloNormals[dx + 2] = nz;

    phases[i] = fract(i * 0.7548776662);
    scales[i] = 0.6 + fract(i * 0.381966 + 0.29) * 0.65;
  }

  return {
    basePositions,
    normals: haloNormals,
    phases,
    scales,
    count,
  };
}

export interface InternalNodeData {
  positions: Float32Array;
  phases: Float32Array;
  baseScales: Float32Array;
  count: number;
}

export interface InternalNeuralNetworkData {
  nodes: InternalNodeData;
  segments: AxonSegment[];
  linePositions: Float32Array;
  lineMidpoints: Float32Array;
  linePhases: Float32Array;
}

export interface InternalNetworkOptions {
  maxCortexNodes?: number;
  bridgeCount?: number;
  maxSegments?: number;
  maxLinksPerNode?: number;
  minNodeDistSq?: number;
}

/**
 * Build a deterministic glowing internal neural network suspended strictly
 * inside the brain volume, including corpus callosum bridge fibers linking
 * left and right hemispheres (zero exterior spiky geometry).
 */
export function buildInternalNeuralNetwork(
  meshes: THREE.Mesh[],
  options: InternalNetworkOptions = {},
): InternalNeuralNetworkData {
  const maxCortexNodes = options.maxCortexNodes ?? 192;
  const bridgeCount = options.bridgeCount ?? 28;
  const maxSegments = options.maxSegments ?? 640;
  const maxLinksPerNode = options.maxLinksPerNode ?? 6;
  const minNodeDistSq = options.minNodeDistSq ?? 0.018;

  const candidates: THREE.Vector3[] = [];
  const temp = new THREE.Vector3();

  for (const mesh of meshes) {
    mesh.updateMatrixWorld(true);
    const posAttr = mesh.geometry.getAttribute("position");
    if (!posAttr || posAttr.count === 0) continue;

    const step = Math.max(1, Math.floor(posAttr.count / Math.max(maxCortexNodes * 3, 1)));
    let idx = 0;
    for (let i = 0; i < posAttr.count; i += step) {
      temp.fromBufferAttribute(posAttr, i).applyMatrix4(mesh.matrixWorld);
      const side = temp.x >= 0 ? 1 : -1;
      const lobeCx = side * 0.22;
      const pull = 0.42 + fract(idx * GOLDEN_RATIO + 0.13) * 0.4;
      candidates.push(
        new THREE.Vector3(
          lobeCx + (temp.x - lobeCx) * pull,
          temp.y * (0.48 + fract(idx * 0.381966 + 0.29) * 0.34),
          temp.z * pull,
        ),
      );
      idx += 1;
    }
  }

  const selected: THREE.Vector3[] = [];
  for (let i = 0; i < candidates.length && selected.length < maxCortexNodes; i++) {
    const c = candidates[i];
    let tooClose = false;
    for (let j = 0; j < selected.length; j++) {
      if (c.distanceToSquared(selected[j]) < minNodeDistSq) {
        tooClose = true;
        break;
      }
    }
    if (!tooClose) {
      selected.push(c);
    }
  }

  // Add corpus callosum midline bridge nodes connecting left and right lobes.
  if (selected.length > 0 && bridgeCount > 0) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of selected) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.y > maxY) maxY = p.y;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    const spanX = Math.max(0.2, maxX - minX);
    const spanY = Math.max(0.2, maxY - minY);
    const spanZ = Math.max(0.2, maxZ - minZ);
    const cy = (minY + maxY) * 0.5;
    const cz = (minZ + maxZ) * 0.5;

    for (let i = 0; i < bridgeCount; i++) {
      const tx = (fract(i * GOLDEN_RATIO) - 0.5) * 0.34 * spanX;
      const ty = cy + (fract(i * 0.381966 + 0.19) - 0.42) * 0.34 * spanY;
      const tz = cz + (fract(i * 0.7548776662 + 0.07) - 0.5) * 0.56 * spanZ;
      selected.push(new THREE.Vector3(tx, ty, tz));
    }
  }

  const count = selected.length;
  const positions = new Float32Array(count * 3);
  const phases = new Float32Array(count);
  const baseScales = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const p = selected[i];
    const ix = i * 3;
    positions[ix] = p.x;
    positions[ix + 1] = p.y;
    positions[ix + 2] = p.z;
    phases[i] = fract(i * GOLDEN_RATIO);
    baseScales[i] = 0.75 + fract(i * 0.381966 + 0.21) * 0.65;
  }

  const segments: AxonSegment[] = [];
  const lineValues: number[] = [];
  const midValues: number[] = [];
  const phaseValues: number[] = [];
  const minSegDistSq = 0.014;
  const maxSegDistSq = 0.34;
  const linkCounts = new Uint8Array(count);

  for (let i = 0; i < count && segments.length < maxSegments; i++) {
    if (linkCounts[i] >= maxLinksPerNode) continue;
    const ax = positions[i * 3];
    const ay = positions[i * 3 + 1];
    const az = positions[i * 3 + 2];

    for (
      let j = i + 1;
      j < count && linkCounts[i] < maxLinksPerNode && segments.length < maxSegments;
      j++
    ) {
      if (linkCounts[j] >= maxLinksPerNode) continue;
      const bx = positions[j * 3];
      const by = positions[j * 3 + 1];
      const bz = positions[j * 3 + 2];
      const rx = bx - ax;
      const ry = by - ay;
      const rz = bz - az;
      const dSq = rx * rx + ry * ry + rz * rz;

      if (dSq >= minSegDistSq && dSq <= maxSegDistSq) {
        const length = Math.sqrt(dSq);
        const invLen = 1 / length;
        const segIdx = segments.length;
        segments.push({
          ax,
          ay,
          az,
          bx,
          by,
          bz,
          dx: rx * invLen,
          dy: ry * invLen,
          dz: rz * invLen,
          length,
          speed: 0.26 + fract(segIdx * GOLDEN_RATIO) * 0.44,
          phaseOffset: fract(segIdx * 0.7548776662),
        });
        lineValues.push(ax, ay, az, bx, by, bz);
        midValues.push((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
        phaseValues.push(fract(segIdx * GOLDEN_RATIO + 0.17));
        linkCounts[i] += 1;
        linkCounts[j] += 1;
      }
    }
  }

  return {
    nodes: { positions, phases, baseScales, count },
    segments,
    linePositions: new Float32Array(lineValues),
    lineMidpoints: new Float32Array(midValues),
    linePhases: new Float32Array(phaseValues),
  };
}
