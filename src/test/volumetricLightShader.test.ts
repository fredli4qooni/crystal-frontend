import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  createVolumetricShaftMaterial,
  getVolumetricLightConfig,
} from "../components/visuals/volumetricLightShader";

describe("volumetricLightShader", () => {
  it("membuat ShaderMaterial transparan dengan uniform dan mode blending sesuai konfigurasi", () => {
    const additiveMat = createVolumetricShaftMaterial({
      color: 0x38bdf8,
      intensity: 0.17,
      useAdditive: true,
      rayCount: 5,
      phaseOffset: 0.5,
    });

    expect(additiveMat.transparent).toBe(true);
    expect(additiveMat.depthWrite).toBe(false);
    expect(additiveMat.side).toBe(THREE.FrontSide);
    expect(additiveMat.blending).toBe(THREE.AdditiveBlending);
    expect(additiveMat.uniforms).toHaveProperty("uColor");
    expect(additiveMat.uniforms).toHaveProperty("uIntensity");
    expect(additiveMat.uniforms).toHaveProperty("uTime");
    expect(additiveMat.uniforms).toHaveProperty("uPulseBoost");
    expect(additiveMat.uniforms).toHaveProperty("uRayCount");
    expect(additiveMat.uniforms).toHaveProperty("uPhaseOffset");

    const normalMat = createVolumetricShaftMaterial({
      color: 0x1d4ed8,
      intensity: 0.07,
      useAdditive: false,
    });
    expect(normalMat.blending).toBe(THREE.NormalBlending);

    additiveMat.dispose();
    normalMat.dispose();
  });

  it("menyertakan Fresnel edge fade, fade vertikal, tone mapping, dan konversi warna", () => {
    const mat = createVolumetricShaftMaterial({
      color: 0xfd8925,
      intensity: 0.13,
      useAdditive: true,
    });

    expect(mat.vertexShader).toContain("vViewNormal");
    expect(mat.vertexShader).toContain("vViewDir");
    expect(mat.fragmentShader).toContain("smoothstep");
    expect(mat.fragmentShader).toContain("tonemapping_fragment");
    expect(mat.fragmentShader).toContain("colorspace_fragment");

    mat.dispose();
  });

  it("menghasilkan konfigurasi intensitas terbatas dan blending adaptif untuk Dark dan Light", () => {
    const dark = getVolumetricLightConfig("dark");
    const light = getVolumetricLightConfig("light");

    expect(dark.useAdditive).toBe(true);
    expect(light.useAdditive).toBe(false);
    expect(dark.keyIntensity).toBeGreaterThan(0);
    expect(dark.keyIntensity).toBeLessThan(0.5);
    expect(dark.rimIntensity).toBeGreaterThan(0);
    expect(dark.rimIntensity).toBeLessThan(0.5);
    expect(light.keyIntensity).toBeGreaterThan(0);
    expect(light.keyIntensity).toBeLessThan(dark.keyIntensity);
    expect(light.rimIntensity).toBeGreaterThan(0);
    expect(light.rimIntensity).toBeLessThan(dark.rimIntensity);
    expect(dark.keyColor).not.toBe(light.keyColor);
    expect(dark.rimColor).not.toBe(light.rimColor);
  });
});
