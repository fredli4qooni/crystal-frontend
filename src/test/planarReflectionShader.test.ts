import { describe, expect, it } from "vitest";
import {
  PLANAR_REFLECTION_SHADER,
  getPlanarReflectionConfig,
} from "../components/visuals/planarReflectionShader";

describe("planarReflectionShader", () => {
  it("mendefinisikan uniform wajib Reflector dan uniform kustom pantulan lantai", () => {
    const uniforms = PLANAR_REFLECTION_SHADER.uniforms;
    expect(uniforms).toHaveProperty("color");
    expect(uniforms).toHaveProperty("tDiffuse");
    expect(uniforms).toHaveProperty("textureMatrix");
    expect(uniforms).toHaveProperty("uFloorColor");
    expect(uniforms).toHaveProperty("uReflectivity");
    expect(uniforms).toHaveProperty("uFloorOpacity");
    expect(uniforms).toHaveProperty("uBlurSpread");
  });

  it("menyertakan proyeksi tekstur, fade radial, tone mapping, dan konversi warna", () => {
    expect(PLANAR_REFLECTION_SHADER.vertexShader).toContain("textureMatrix");
    expect(PLANAR_REFLECTION_SHADER.vertexShader).toContain("vLocalUv");
    expect(PLANAR_REFLECTION_SHADER.fragmentShader).toContain("tDiffuse");
    expect(PLANAR_REFLECTION_SHADER.fragmentShader).toContain("vLocalUv");
    expect(PLANAR_REFLECTION_SHADER.fragmentShader).toContain("smoothstep");
    expect(PLANAR_REFLECTION_SHADER.fragmentShader).toContain("tonemapping_fragment");
    expect(PLANAR_REFLECTION_SHADER.fragmentShader).toContain("colorspace_fragment");
  });

  it("menghasilkan konfigurasi refleksi tema gelap dan terang yang valid serta berbeda", () => {
    const dark = getPlanarReflectionConfig("dark");
    const light = getPlanarReflectionConfig("light");

    for (const cfg of [dark, light]) {
      expect(cfg.reflectivity).toBeGreaterThan(0);
      expect(cfg.reflectivity).toBeLessThanOrEqual(1);
      expect(cfg.floorOpacity).toBeGreaterThan(0);
      expect(cfg.floorOpacity).toBeLessThanOrEqual(1);
      expect(cfg.blurSpread).toBeGreaterThan(0);
    }

    expect(dark.floorColor).not.toBe(light.floorColor);
    expect(dark.tintColor).not.toBe(light.tintColor);
  });
});
