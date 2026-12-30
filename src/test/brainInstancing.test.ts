import * as THREE from "three";
import { describe, expect, it } from "vitest";
import {
  buildAxonPathways,
  buildHaloInstances,
  buildInternalNeuralNetwork,
  sampleSurfaceInstances,
} from "../components/visuals/brainInstancing";

describe("brainInstancing", () => {
  it("mengambil sampel permukaan secara deterministik dengan jarak minimum dan normal satuan", () => {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const mat = new THREE.MeshBasicMaterial();
    const mesh = new THREE.Mesh(geo, mat);

    const minDistSq = 0.08;
    const first = sampleSurfaceInstances([mesh], 40, minDistSq);
    const second = sampleSurfaceInstances([mesh], 40, minDistSq);

    expect(first.count).toBeGreaterThan(0);
    expect(first.count).toBeLessThanOrEqual(40);
    expect(first.positions).toEqual(second.positions);
    expect(first.normals).toEqual(second.normals);
    expect(first.phases).toEqual(second.phases);
    expect(first.baseScales).toEqual(second.baseScales);

    for (let i = 0; i < first.count; i++) {
      const ix = i * 3;
      const nx = first.normals[ix];
      const ny = first.normals[ix + 1];
      const nz = first.normals[ix + 2];
      const len = Math.sqrt(nx * nx + ny * ny + nz * nz);
      expect(Number.isFinite(len)).toBe(true);
      expect(len).toBeCloseTo(1, 4);

      for (let j = i + 1; j < first.count; j++) {
        const jx = j * 3;
        const dx = first.positions[ix] - first.positions[jx];
        const dy = first.positions[ix + 1] - first.positions[jx + 1];
        const dz = first.positions[ix + 2] - first.positions[jx + 2];
        expect(dx * dx + dy * dy + dz * dz).toBeGreaterThanOrEqual(minDistSq - 1e-6);
      }
    }

    geo.dispose();
    mat.dispose();
  });

  it("membentuk segmen akson valid dengan vektor arah satuan dan panjang linePositions cocok", () => {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const mat = new THREE.MeshBasicMaterial();
    const mesh = new THREE.Mesh(geo, mat);

    const sampled = sampleSurfaceInstances([mesh], 80, 0.016);
    const pathways = buildAxonPathways(sampled.positions, sampled.count, 50);

    expect(pathways.segments.length).toBeGreaterThan(0);
    expect(pathways.segments.length).toBeLessThanOrEqual(50);
    expect(pathways.linePositions.length).toBe(pathways.segments.length * 6);

    for (const seg of pathways.segments) {
      const dirLen = Math.sqrt(seg.dx * seg.dx + seg.dy * seg.dy + seg.dz * seg.dz);
      expect(dirLen).toBeCloseTo(1, 4);
      expect(seg.length).toBeGreaterThan(0);
      expect(seg.speed).toBeGreaterThan(0);
    }

    geo.dispose();
    mat.dispose();
  });

  it("menghasilkan instans halo di luar permukaan korteks dengan skala positif", () => {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const mat = new THREE.MeshBasicMaterial();
    const mesh = new THREE.Mesh(geo, mat);

    const sampled = sampleSurfaceInstances([mesh], 60, 0.016);
    const halo = buildHaloInstances(sampled.positions, sampled.normals, sampled.count, 25);

    expect(halo.count).toBe(25);
    expect(halo.basePositions.length).toBe(75);
    expect(halo.normals.length).toBe(75);
    expect(halo.phases.length).toBe(25);
    expect(halo.scales.length).toBe(25);

    for (let i = 0; i < halo.count; i++) {
      const ix = i * 3;
      const dist = Math.sqrt(
        halo.basePositions[ix] ** 2 +
          halo.basePositions[ix + 1] ** 2 +
          halo.basePositions[ix + 2] ** 2,
      );
      expect(dist).toBeGreaterThan(1.05);
      expect(halo.scales[i]).toBeGreaterThan(0);
    }

    geo.dispose();
    mat.dispose();
  });

  it("membangun jaringan neural internal deterministik di dalam volume mesh", () => {
    const geo = new THREE.IcosahedronGeometry(1, 2);
    const mat = new THREE.MeshBasicMaterial();
    const mesh = new THREE.Mesh(geo, mat);

    const opts = {
      maxCortexNodes: 60,
      bridgeCount: 12,
      maxSegments: 160,
      maxLinksPerNode: 5,
      minNodeDistSq: 0.02,
    };
    const first = buildInternalNeuralNetwork([mesh], opts);
    const second = buildInternalNeuralNetwork([mesh], opts);

    expect(first.nodes.count).toBeGreaterThan(12);
    expect(first.nodes.positions).toEqual(second.nodes.positions);
    expect(first.linePositions).toEqual(second.linePositions);
    expect(first.segments.length).toBeGreaterThan(0);
    expect(first.linePositions.length).toBe(first.segments.length * 6);
    expect(first.lineMidpoints.length).toBe(first.segments.length * 3);
    expect(first.linePhases.length).toBe(first.segments.length);

    for (let i = 0; i < first.nodes.count; i++) {
      const ix = i * 3;
      const dist = Math.sqrt(
        first.nodes.positions[ix] ** 2 +
          first.nodes.positions[ix + 1] ** 2 +
          first.nodes.positions[ix + 2] ** 2,
      );
      expect(dist).toBeLessThanOrEqual(1.02);
    }

    for (const seg of first.segments) {
      const dirLen = Math.sqrt(seg.dx * seg.dx + seg.dy * seg.dy + seg.dz * seg.dz);
      expect(dirLen).toBeCloseTo(1, 4);
      expect(seg.length).toBeGreaterThan(0);
    }

    geo.dispose();
    mat.dispose();
  });
});
