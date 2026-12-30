import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { generateBrainPbrTextures } from "../components/visuals/brainPbrTextures";

describe("brainPbrTextures", () => {
  it("menghasilkan 4 peta PBR dengan ukuran, wrapping, dan ruang warna yang tepat", () => {
    const size = 64;
    const set = generateBrainPbrTextures("dark", size, 2);

    const maps = [
      { tex: set.albedoMap, colorSpace: THREE.SRGBColorSpace },
      { tex: set.normalMap, colorSpace: THREE.NoColorSpace },
      { tex: set.roughnessMap, colorSpace: THREE.NoColorSpace },
      { tex: set.emissiveMap, colorSpace: THREE.SRGBColorSpace },
    ];

    for (const { tex, colorSpace } of maps) {
      const data = tex.image.data as Uint8Array;
      expect(data.length).toBe(size * size * 4);
      expect(tex.wrapS).toBe(THREE.RepeatWrapping);
      expect(tex.wrapT).toBe(THREE.RepeatWrapping);
      expect(tex.colorSpace).toBe(colorSpace);
    }

    set.dispose();
  });

  it("menghasilkan peta normal tangent-space valid dengan relief tidak datar", () => {
    const set = generateBrainPbrTextures("dark", 64);
    const data = set.normalMap.image.data as Uint8Array;

    let minR = 255;
    let maxR = 0;
    let minG = 255;
    let maxG = 0;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      expect(b).toBeGreaterThan(128);
      if (r < minR) minR = r;
      if (r > maxR) maxR = r;
      if (g < minG) minG = g;
      if (g > maxG) maxG = g;
    }

    expect(maxR - minR).toBeGreaterThan(20);
    expect(maxG - minG).toBeGreaterThan(20);
    set.dispose();
  });

  it("menghasilkan kontras kekasaran fisik antara sulkus matte dan puncak gyri halus", () => {
    const set = generateBrainPbrTextures("dark", 64);
    const data = set.roughnessMap.image.data as Uint8Array;

    let minRough = 255;
    let maxRough = 0;
    for (let i = 0; i < data.length; i += 4) {
      const green = data[i + 1];
      if (green < minRough) minRough = green;
      if (green > maxRough) maxRough = green;
    }

    expect(minRough).toBeLessThan(120);
    expect(maxRough).toBeGreaterThan(180);
    set.dispose();
  });

  it("menyesuaikan luminansi albedo antara tema gelap dan terang", () => {
    const dark = generateBrainPbrTextures("dark", 64);
    const light = generateBrainPbrTextures("light", 64);

    const meanLuma = (data: Uint8Array) => {
      let sum = 0;
      const count = data.length / 4;
      for (let i = 0; i < data.length; i += 4) {
        sum += 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
      }
      return sum / count;
    };

    const darkLuma = meanLuma(dark.albedoMap.image.data as Uint8Array);
    const lightLuma = meanLuma(light.albedoMap.image.data as Uint8Array);
    expect(darkLuma).toBeLessThan(lightLuma - 100);

    dark.dispose();
    light.dispose();
  });
});
