import * as THREE from "three";
import type { ThemeMode } from "../../context/ThemeContext";

export interface BrainPbrTextureSet {
  albedoMap: THREE.DataTexture;
  normalMap: THREE.DataTexture;
  roughnessMap: THREE.DataTexture;
  emissiveMap: THREE.DataTexture;
  dispose: () => void;
}

const TAU = Math.PI * 2;

function clamp01(value: number): number {
  return value < 0 ? 0 : value > 1 ? 1 : value;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function hash2DPeriodic(ix: number, iy: number, period: number, seed: number): number {
  const wx = ((ix % period) + period) % period;
  const wy = ((iy % period) + period) % period;
  let h = (wx * 374761393 + wy * 668265263 + seed * 1442695041) | 0;
  h = ((h ^ (h >>> 13)) * 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

function valueNoisePeriodic(u: number, v: number, period: number, seed: number): number {
  const x = u * period;
  const y = v * period;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const fx = x - x0;
  const fy = y - y0;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);

  const n00 = hash2DPeriodic(x0, y0, period, seed);
  const n10 = hash2DPeriodic(x0 + 1, y0, period, seed);
  const n01 = hash2DPeriodic(x0, y0 + 1, period, seed);
  const n11 = hash2DPeriodic(x0 + 1, y0 + 1, period, seed);

  const nx0 = lerp(n00, n10, sx);
  const nx1 = lerp(n01, n11, sx);
  return lerp(nx0, nx1, sy);
}

function buildCorticalHeightField(size: number): Float32Array {
  const raw = new Float32Array(size * size);
  let minVal = Infinity;
  let maxVal = -Infinity;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;

      const fbm =
        valueNoisePeriodic(u, v, 8, 11) * 0.56 +
        valueNoisePeriodic(u, v, 16, 29) * 0.3 +
        valueNoisePeriodic(u, v, 32, 47) * 0.14;

      const warp = valueNoisePeriodic(u + 0.17, v + 0.31, 8, 73) * 1.35;
      const ridgeA = Math.abs(Math.sin(TAU * (u * 4 + v * 1 + warp)));
      const ridgeB = Math.abs(Math.sin(TAU * (v * 3 - u * 2 + warp * 0.72)));
      const gyri = Math.pow(ridgeA * 0.62 + ridgeB * 0.38, 0.78);

      const val = gyri * 0.68 + fbm * 0.32;
      raw[y * size + x] = val;
      if (val < minVal) minVal = val;
      if (val > maxVal) maxVal = val;
    }
  }

  const invSpan = maxVal - minVal > 1e-6 ? 1 / (maxVal - minVal) : 1;
  for (let i = 0; i < raw.length; i++) {
    raw[i] = (raw[i] - minVal) * invSpan;
  }
  return raw;
}

function configureTexture(
  data: Uint8Array,
  size: number,
  colorSpace: THREE.ColorSpace,
): THREE.DataTexture {
  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat, THREE.UnsignedByteType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = colorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generate a deterministic set of seamless tileable PBR maps (albedo, normal,
 * roughness, emissive) matching the CRYSTAL.AI palette for the active theme.
 */
export function generateBrainPbrTextures(
  theme: ThemeMode,
  size = 256,
  anisotropy = 4,
): BrainPbrTextureSet {
  const height = buildCorticalHeightField(size);
  const pixelCount = size * size;

  const albedoData = new Uint8Array(pixelCount * 4);
  const normalData = new Uint8Array(pixelCount * 4);
  const roughnessData = new Uint8Array(pixelCount * 4);
  const emissiveData = new Uint8Array(pixelCount * 4);

  const sampleH = (x: number, y: number): number => {
    const wx = ((x % size) + size) % size;
    const wy = ((y % size) + size) % size;
    return height[wy * size + wx];
  };

  // Theme stops per NEW-DESIGN.md
  const isDark = theme === "dark";
  const sulci = isDark ? [10, 6, 20] : [175, 167, 196]; // #0A0614 / #AFA7C4
  const mid = isDark ? [26, 21, 41] : [216, 211, 230]; // #1A1529 / #D8D3E6
  const crest = isDark ? [41, 35, 62] : [240, 236, 248]; // #29233E / #F0ECF8
  const sheen = isDark ? [46, 61, 88] : [206, 214, 232]; // #2E3D58 subtle blue sheen

  const emissivePrimary = isDark ? [56, 189, 248] : [29, 78, 216]; // #38BDF8 / #1D4ED8
  const emissiveEmber = isDark ? [253, 137, 37] : [194, 65, 12]; // #FD8925 / #C2410C

  const normalStrength = 2.4;

  for (let y = 0; y < size; y++) {
    const v = y / size;
    for (let x = 0; x < size; x++) {
      const u = x / size;
      const idx = y * size + x;
      const off = idx * 4;
      const h = height[idx];

      // 1. Normal map via wrapped 3x3 Sobel operator
      const hTL = sampleH(x - 1, y - 1);
      const hT = sampleH(x, y - 1);
      const hTR = sampleH(x + 1, y - 1);
      const hL = sampleH(x - 1, y);
      const hR = sampleH(x + 1, y);
      const hBL = sampleH(x - 1, y + 1);
      const hB = sampleH(x, y + 1);
      const hBR = sampleH(x + 1, y + 1);

      const gx = (hTR + 2 * hR + hBR - (hTL + 2 * hL + hBL)) * normalStrength;
      const gy = (hBL + 2 * hB + hBR - (hTL + 2 * hT + hTR)) * normalStrength;
      const gz = 1.0;
      const invLen = 1 / Math.sqrt(gx * gx + gy * gy + gz * gz);

      normalData[off] = Math.round(clamp01((-gx * invLen) * 0.5 + 0.5) * 255);
      normalData[off + 1] = Math.round(clamp01((-gy * invLen) * 0.5 + 0.5) * 255);
      normalData[off + 2] = Math.round(clamp01((gz * invLen) * 0.5 + 0.5) * 255);
      normalData[off + 3] = 255;

      // 2. Roughness map (matte sulci ~0.90, satin gyri crests ~0.26)
      const rough = clamp01(0.9 - h * 0.64);
      const roughByte = Math.round(rough * 255);
      roughnessData[off] = roughByte;
      roughnessData[off + 1] = roughByte;
      roughnessData[off + 2] = roughByte;
      roughnessData[off + 3] = 255;

      // 3. Albedo map (sulci -> mid cortex -> gyri crest + subtle neural sheen)
      let r: number;
      let g: number;
      let b: number;
      if (h < 0.5) {
        const t = smoothstep(0, 0.5, h);
        r = lerp(sulci[0], mid[0], t);
        g = lerp(sulci[1], mid[1], t);
        b = lerp(sulci[2], mid[2], t);
      } else {
        const t = smoothstep(0.5, 1.0, h);
        r = lerp(mid[0], crest[0], t);
        g = lerp(mid[1], crest[1], t);
        b = lerp(mid[2], crest[2], t);
      }
      const sheenMix = smoothstep(0.65, 1.0, h) * (isDark ? 0.28 : 0.16);
      albedoData[off] = Math.round(lerp(r, sheen[0], sheenMix));
      albedoData[off + 1] = Math.round(lerp(g, sheen[1], sheenMix));
      albedoData[off + 2] = Math.round(lerp(b, sheen[2], sheenMix));
      albedoData[off + 3] = 255;

      // 4. Emissive map (micro-synaptic veins nestled inside deep sulci)
      const veinMask = 1 - smoothstep(0.06, 0.28, h);
      const emberMod = smoothstep(
        0.52,
        0.92,
        valueNoisePeriodic(u, v, 8, 97),
      );
      const strength = veinMask * (isDark ? 0.92 : 0.45);
      emissiveData[off] = Math.round(
        lerp(emissivePrimary[0], emissiveEmber[0], emberMod * 0.7) * strength,
      );
      emissiveData[off + 1] = Math.round(
        lerp(emissivePrimary[1], emissiveEmber[1], emberMod * 0.7) * strength,
      );
      emissiveData[off + 2] = Math.round(
        lerp(emissivePrimary[2], emissiveEmber[2], emberMod * 0.7) * strength,
      );
      emissiveData[off + 3] = 255;
    }
  }

  const albedoMap = configureTexture(albedoData, size, THREE.SRGBColorSpace);
  const normalMap = configureTexture(normalData, size, THREE.NoColorSpace);
  const roughnessMap = configureTexture(roughnessData, size, THREE.NoColorSpace);
  const emissiveMap = configureTexture(emissiveData, size, THREE.SRGBColorSpace);

  const safeAniso = Math.max(1, anisotropy);
  albedoMap.anisotropy = safeAniso;
  normalMap.anisotropy = safeAniso;
  roughnessMap.anisotropy = safeAniso;
  emissiveMap.anisotropy = safeAniso;

  return {
    albedoMap,
    normalMap,
    roughnessMap,
    emissiveMap,
    dispose: () => {
      albedoMap.dispose();
      normalMap.dispose();
      roughnessMap.dispose();
      emissiveMap.dispose();
    },
  };
}
