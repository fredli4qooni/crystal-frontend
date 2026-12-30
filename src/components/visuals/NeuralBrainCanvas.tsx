import { useEffect, useRef } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Reflector } from "three/addons/objects/Reflector.js";
import type { ThemeMode } from "../../context/ThemeContext";
import {
  buildAxonPathways,
  sampleSurfaceInstances,
  type AxonSegment,
} from "./brainInstancing";
import { generateBrainPbrTextures, type BrainPbrTextureSet } from "./brainPbrTextures";
import {
  PLANAR_REFLECTION_SHADER,
  getPlanarReflectionConfig,
} from "./planarReflectionShader";
import {
  createVolumetricShaftMaterial,
  getVolumetricLightConfig,
} from "./volumetricLightShader";

interface NeuralBrainCanvasProps {
  theme: ThemeMode;
}

interface PaletteConfig {
  cortexOpacity: number;
  emissiveBase: number;
  emissiveBoost: number;
  envIntensity: number;
  wireColor: number;
  wireOpacity: number;
  pathwayColor: number;
  pathwayOpacity: number;
  nodePrimary: THREE.Color;
  nodeEmber: THREE.Color;
  pulseOpacity: number;
  ambientColor: number;
  ambientIntensity: number;
  keyColor: number;
  keyIntensity: number;
  rimColor: number;
  rimIntensity: number;
}

function createPalette(theme: ThemeMode): PaletteConfig {
  if (theme === "dark") {
    return {
      cortexOpacity: 0.9,
      emissiveBase: 0.72,
      emissiveBoost: 0.95,
      envIntensity: 0.55,
      wireColor: 0x38bdf8,
      wireOpacity: 0.16,
      pathwayColor: 0x38bdf8,
      pathwayOpacity: 0.24,
      nodePrimary: new THREE.Color(0x38bdf8),
      nodeEmber: new THREE.Color(0xfd8925),
      pulseOpacity: 0.9,
      ambientColor: 0x2c2834,
      ambientIntensity: 1.1,
      keyColor: 0x38bdf8,
      keyIntensity: 2.35,
      rimColor: 0xfd8925,
      rimIntensity: 2.05,
    };
  }
  return {
    cortexOpacity: 0.78,
    emissiveBase: 0.32,
    emissiveBoost: 0.55,
    envIntensity: 0.72,
    wireColor: 0x1d4ed8,
    wireOpacity: 0.12,
    pathwayColor: 0x1d4ed8,
    pathwayOpacity: 0.18,
    nodePrimary: new THREE.Color(0x1d4ed8),
    nodeEmber: new THREE.Color(0xc2410c),
    pulseOpacity: 0.84,
    ambientColor: 0xffffff,
    ambientIntensity: 1.25,
    keyColor: 0x1d4ed8,
    keyIntensity: 1.6,
    rimColor: 0xc2410c,
    rimIntensity: 1.4,
  };
}

export function NeuralBrainCanvas({ theme }: NeuralBrainCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const themeRef = useRef<ThemeMode>(theme);
  const applyThemeFnRef = useRef<((nextTheme: ThemeMode) => void) | null>(null);

  useEffect(() => {
    themeRef.current = theme;
    applyThemeFnRef.current?.(theme);
  }, [theme]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const canvas = document.createElement("canvas");
    let gl: WebGLRenderingContext | WebGL2RenderingContext | null = null;
    try {
      gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    } catch {
      return;
    }
    if (!gl) {
      return;
    }

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        canvas,
        antialias: true,
        alpha: true,
        powerPreference: "low-power",
      });
    } catch {
      return;
    }

    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;

    canvas.setAttribute("aria-hidden", "true");
    canvas.style.display = "block";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.cursor = "grab";
    container.appendChild(canvas);

    const prefersReducedMotion =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(36, 1, 0.1, 30);

    // Lightweight Image-Based Lighting (IBL) via RoomEnvironment + PMREMGenerator
    const roomEnv = new RoomEnvironment();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    const envRenderTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envRenderTarget.texture;
    roomEnv.dispose();
    pmremGenerator.dispose();

    const maxAniso = Math.min(4, renderer.capabilities.getMaxAnisotropy());
    let pbrSet: BrainPbrTextureSet = generateBrainPbrTextures(themeRef.current, 256, maxAniso);
    let currentPbrTheme: ThemeMode = themeRef.current;

    const ambientLight = new THREE.AmbientLight(0x2c2834, 1.1);
    scene.add(ambientLight);

    const keyLight = new THREE.DirectionalLight(0x38bdf8, 2.35);
    keyLight.position.set(3.5, 2.8, 3.2);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xfd8925, 2.05);
    rimLight.position.set(-3.2, -1.6, -2.6);
    scene.add(rimLight);

    const brainGroup = new THREE.Group();
    const baseYaw = Math.PI * 0.32;
    const basePitch = 0.14;
    brainGroup.rotation.set(basePitch, baseYaw, 0);
    scene.add(brainGroup);

    // Real-time planar reflection floor centered horizontally beneath the floating brain
    const initialRefl = getPlanarReflectionConfig(themeRef.current);
    const reflectorGeo = new THREE.CircleGeometry(3.15, 48);
    const reflector = new Reflector(reflectorGeo, {
      clipBias: 0.003,
      textureWidth: 512,
      textureHeight: 512,
      color: initialRefl.tintColor,
      multisample: 0,
      shader: PLANAR_REFLECTION_SHADER,
    });
    reflector.rotation.x = -Math.PI / 2;
    reflector.position.set(0, -1.06, 0);

    const reflectorMat = reflector.material as THREE.ShaderMaterial;
    reflectorMat.transparent = true;
    reflectorMat.depthWrite = false;
    reflectorMat.uniforms.uFloorColor.value.setHex(initialRefl.floorColor);
    reflectorMat.uniforms.uReflectivity.value = initialRefl.reflectivity;
    reflectorMat.uniforms.uFloorOpacity.value = initialRefl.floorOpacity;
    reflectorMat.uniforms.uBlurSpread.value = initialRefl.blurSpread;
    scene.add(reflector);

    // Analytical volumetric light shafts anchored in studio space and reflected on the floor
    let volCfg = getVolumetricLightConfig(themeRef.current);
    const volumetricGroup = new THREE.Group();
    const keyShaftGeo = new THREE.CylinderGeometry(0.32, 1.65, 5.2, 32, 1, true);
    const keyShaftMat = createVolumetricShaftMaterial({
      color: volCfg.keyColor,
      intensity: volCfg.keyIntensity,
      useAdditive: volCfg.useAdditive,
      rayCount: 5,
      phaseOffset: 0.0,
    });
    const keyShaft = new THREE.Mesh(keyShaftGeo, keyShaftMat);
    keyShaft.position.set(0.52, 1.05, -0.35);
    keyShaft.rotation.set(0.16, 0, 0.32);
    keyShaft.renderOrder = 2;
    volumetricGroup.add(keyShaft);

    const rimShaftGeo = new THREE.CylinderGeometry(0.28, 1.45, 4.6, 32, 1, true);
    const rimShaftMat = createVolumetricShaftMaterial({
      color: volCfg.rimColor,
      intensity: volCfg.rimIntensity,
      useAdditive: volCfg.useAdditive,
      rayCount: 4,
      phaseOffset: 1.9,
    });
    const rimShaft = new THREE.Mesh(rimShaftGeo, rimShaftMat);
    rimShaft.position.set(-0.68, 0.88, -0.55);
    rimShaft.rotation.set(-0.14, 0, -0.36);
    rimShaft.renderOrder = 2;
    volumetricGroup.add(rimShaft);
    scene.add(volumetricGroup);

    let palette = createPalette(themeRef.current);
    scene.environmentIntensity = palette.envIntensity;

    // Rich solid-sculptural PBR obsidian cortex material
    const cortexMaterial = new THREE.MeshPhysicalMaterial({
      color: 0xffffff,
      map: pbrSet.albedoMap,
      normalMap: pbrSet.normalMap,
      normalScale: new THREE.Vector2(1.15, 1.15),
      roughnessMap: pbrSet.roughnessMap,
      roughness: 1.0,
      metalness: 0.22,
      clearcoat: 0.42,
      clearcoatRoughness: 0.28,
      emissive: 0xffffff,
      emissiveMap: pbrSet.emissiveMap,
      emissiveIntensity: palette.emissiveBase,
      transparent: true,
      opacity: palette.cortexOpacity,
      depthWrite: true,
      envMapIntensity: 0.9,
    });

    const wireMaterial = new THREE.LineBasicMaterial({
      color: palette.wireColor,
      transparent: true,
      opacity: palette.wireOpacity,
    });

    const pathwayMaterial = new THREE.LineBasicMaterial({
      color: palette.pathwayColor,
      transparent: true,
      opacity: palette.pathwayOpacity,
    });

    // Base color MUST stay white (0xffffff) so per-instance setColorAt renders true colors.
    const pulseMaterial = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: palette.pulseOpacity,
    });

    let pulseMesh: THREE.InstancedMesh | null = null;
    let pulseSegments: AxonSegment[] = [];

    // Pre-allocated scratch objects for zero allocations inside animation loop.
    const scratchPos = new THREE.Vector3();
    const scratchScale = new THREE.Vector3();
    const scratchQuat = new THREE.Quaternion();
    const scratchMatrix = new THREE.Matrix4();
    const scratchColor = new THREE.Color();
    const waveOrigin = new THREE.Vector3(0.35, 0.2, 0.45);
    let waveStartTime = -10;
    let elapsedTime = 0;

    const updateSceneDynamic = (timeSec: number) => {
      const waveAge = timeSec - waveStartTime;
      const waveActive = waveAge >= 0 && waveAge < 2.2;
      const waveRadius = waveAge * 1.45;
      const waveFade = waveActive ? Math.max(0, 1 - waveAge / 2.2) : 0;
      const ox = waveOrigin.x;
      const oy = waveOrigin.y;
      const oz = waveOrigin.z;

      const breathGlow = prefersReducedMotion ? 0 : Math.sin(timeSec * 0.9) * 0.08;
      cortexMaterial.emissiveIntensity =
        palette.emissiveBase + breathGlow + waveFade * palette.emissiveBoost;

      const shaftTime = prefersReducedMotion ? 0 : timeSec;
      keyShaftMat.uniforms.uTime.value = shaftTime;
      rimShaftMat.uniforms.uTime.value = shaftTime;
      keyShaftMat.uniforms.uPulseBoost.value = waveFade * volCfg.pulseBoost * 0.55;
      rimShaftMat.uniforms.uPulseBoost.value = waveFade * volCfg.pulseBoost;

      // Tiny smooth spherical light-beads gliding along surface cortex pathways (no spikes)
      if (pulseMesh && pulseSegments.length > 0) {
        const count = pulseSegments.length;
        for (let i = 0; i < count; i++) {
          const seg = pulseSegments[i];
          const u = prefersReducedMotion
            ? 0.5
            : (timeSec * seg.speed + seg.phaseOffset) % 1;
          const px = seg.ax + (seg.bx - seg.ax) * u;
          const py = seg.ay + (seg.by - seg.ay) * u;
          const pz = seg.az + (seg.bz - seg.az) * u;

          const envelope = Math.sin(u * Math.PI);
          let waveBoost = 0;
          if (waveActive) {
            const dx = px - ox;
            const dy = py - oy;
            const dz = pz - oz;
            const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
            const band = Math.exp(-((dist - waveRadius) * (dist - waveRadius)) / 0.14);
            waveBoost = band * waveFade;
          }

          const s = (0.35 + envelope * 0.85) * (1 + waveBoost * 0.7);
          scratchPos.set(px, py, pz);
          scratchScale.set(s, s, s);
          scratchMatrix.compose(scratchPos, scratchQuat, scratchScale);
          pulseMesh.setMatrixAt(i, scratchMatrix);

          scratchColor
            .copy(palette.nodePrimary)
            .lerp(palette.nodeEmber, Math.min(1, 0.25 + waveBoost * 0.85));
          pulseMesh.setColorAt(i, scratchColor);
        }
        pulseMesh.instanceMatrix.needsUpdate = true;
        if (pulseMesh.instanceColor) {
          pulseMesh.instanceColor.needsUpdate = true;
        }
      }
    };

    const updateLayout = () => {
      const width = Math.max(1, container.clientWidth);
      const height = Math.max(1, container.clientHeight);
      camera.aspect = width / height;
      const isDesktop = width >= 1024;
      if (isDesktop) {
        camera.position.set(0, 0.65, 5.45);
        brainGroup.position.set(0, 0.22, 0);
      } else if (width < 640) {
        camera.position.set(0, 0.74, 6.6);
        brainGroup.position.set(0, 0.24, 0);
      } else {
        camera.position.set(0, 0.7, 5.95);
        brainGroup.position.set(0, 0.24, 0);
      }
      reflector.position.set(0, -1.06, 0);
      volumetricGroup.position.set(0, 0, 0);
      camera.lookAt(0, -0.2, 0);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
      renderer.setSize(width, height, false);
    };

    const renderFrame = () => {
      renderer.render(scene, camera);
    };

    const applyTheme = (nextTheme: ThemeMode) => {
      palette = createPalette(nextTheme);
      if (nextTheme !== currentPbrTheme) {
        const nextPbr = generateBrainPbrTextures(nextTheme, 256, maxAniso);
        cortexMaterial.map = nextPbr.albedoMap;
        cortexMaterial.normalMap = nextPbr.normalMap;
        cortexMaterial.roughnessMap = nextPbr.roughnessMap;
        cortexMaterial.emissiveMap = nextPbr.emissiveMap;
        cortexMaterial.needsUpdate = true;
        pbrSet.dispose();
        pbrSet = nextPbr;
        currentPbrTheme = nextTheme;
      }

      scene.environmentIntensity = palette.envIntensity;

      const reflCfg = getPlanarReflectionConfig(nextTheme);
      (reflectorMat.uniforms.color.value as THREE.Color).setHex(reflCfg.tintColor);
      (reflectorMat.uniforms.uFloorColor.value as THREE.Color).setHex(reflCfg.floorColor);
      reflectorMat.uniforms.uReflectivity.value = reflCfg.reflectivity;
      reflectorMat.uniforms.uFloorOpacity.value = reflCfg.floorOpacity;
      reflectorMat.uniforms.uBlurSpread.value = reflCfg.blurSpread;

      volCfg = getVolumetricLightConfig(nextTheme);
      const shaftBlend = volCfg.useAdditive ? THREE.AdditiveBlending : THREE.NormalBlending;
      (keyShaftMat.uniforms.uColor.value as THREE.Color).setHex(volCfg.keyColor);
      keyShaftMat.uniforms.uIntensity.value = volCfg.keyIntensity;
      keyShaftMat.blending = shaftBlend;
      keyShaftMat.needsUpdate = true;

      (rimShaftMat.uniforms.uColor.value as THREE.Color).setHex(volCfg.rimColor);
      rimShaftMat.uniforms.uIntensity.value = volCfg.rimIntensity;
      rimShaftMat.blending = shaftBlend;
      rimShaftMat.needsUpdate = true;

      cortexMaterial.opacity = palette.cortexOpacity;
      cortexMaterial.emissiveIntensity = palette.emissiveBase;
      wireMaterial.color.setHex(palette.wireColor);
      wireMaterial.opacity = palette.wireOpacity;
      pathwayMaterial.color.setHex(palette.pathwayColor);
      pathwayMaterial.opacity = palette.pathwayOpacity;
      pulseMaterial.opacity = palette.pulseOpacity;

      ambientLight.color.setHex(palette.ambientColor);
      ambientLight.intensity = palette.ambientIntensity;
      keyLight.color.setHex(palette.keyColor);
      keyLight.intensity = palette.keyIntensity;
      rimLight.color.setHex(palette.rimColor);
      rimLight.intensity = palette.rimIntensity;

      updateSceneDynamic(elapsedTime);
      renderFrame();
    };
    applyThemeFnRef.current = applyTheme;

    updateLayout();
    applyTheme(themeRef.current);

    let disposed = false;
    const loader = new GLTFLoader();
    let loadedRoot: THREE.Object3D | null = null;
    const extraGeometries: THREE.BufferGeometry[] = [];

    loader.load(
      "/models/neural-brain.glb",
      (gltf) => {
        if (disposed) {
          gltf.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) {
              const mesh = obj as THREE.Mesh;
              mesh.geometry.dispose();
              const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
              for (const mat of mats) mat.dispose();
            }
          });
          return;
        }

        loadedRoot = gltf.scene;
        const sourceMeshes: THREE.Mesh[] = [];

        loadedRoot.traverse((obj) => {
          if (!(obj as THREE.Mesh).isMesh) return;
          const mesh = obj as THREE.Mesh;
          const origMats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of origMats) mat.dispose();
          mesh.material = cortexMaterial;

          if (mesh.name.includes("Cortex") || mesh.name.includes("Cerebellum")) {
            const wireGeo = new THREE.WireframeGeometry(mesh.geometry);
            extraGeometries.push(wireGeo);
            const wire = new THREE.LineSegments(wireGeo, wireMaterial);
            mesh.add(wire);
            sourceMeshes.push(mesh);
          }
        });

        brainGroup.add(loadedRoot);

        // Subtle surface neural pathways + tiny smooth round travelling light-beads (zero spikes)
        const sampled = sampleSurfaceInstances(sourceMeshes, 220, 0.024);
        if (sampled.count > 0) {
          const pathways = buildAxonPathways(sampled.positions, sampled.count, 180);
          if (pathways.linePositions.length > 0) {
            const pathwayGeo = new THREE.BufferGeometry();
            pathwayGeo.setAttribute(
              "position",
              new THREE.BufferAttribute(pathways.linePositions, 3),
            );
            extraGeometries.push(pathwayGeo);
            const lines = new THREE.LineSegments(pathwayGeo, pathwayMaterial);
            brainGroup.add(lines);
          }

          if (pathways.segments.length > 0) {
            pulseSegments = pathways.segments.slice(0, 72);
            const pulseGeo = new THREE.SphereGeometry(0.011, 8, 6);
            extraGeometries.push(pulseGeo);
            pulseMesh = new THREE.InstancedMesh(pulseGeo, pulseMaterial, pulseSegments.length);
            pulseMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            brainGroup.add(pulseMesh);
          }
        }

        updateSceneDynamic(elapsedTime);
        renderFrame();
      },
      undefined,
      () => {
        // Kegagalan memuat model 3D tidak mengganggu fungsi login utama.
      },
    );

    // Interaction state: gentle parallax + drag-to-orbit + click synaptic wave
    let targetParallaxX = 0;
    let targetParallaxY = 0;
    let currentParallaxX = 0;
    let currentParallaxY = 0;

    let isDragging = false;
    let dragMoved = 0;
    let lastPointerX = 0;
    let lastPointerY = 0;
    let orbitYaw = 0;
    let orbitPitch = 0;

    const raycaster = new THREE.Raycaster();
    const ndcPointer = new THREE.Vector2();
    const inverseGroupMatrix = new THREE.Matrix4();

    const triggerWaveAtClient = (clientX: number, clientY: number) => {
      if (prefersReducedMotion || !loadedRoot) return;
      const rect = canvas.getBoundingClientRect();
      ndcPointer.x = ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      ndcPointer.y = -((clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
      raycaster.setFromCamera(ndcPointer, camera);

      const hits = raycaster.intersectObject(loadedRoot, true);
      if (hits.length > 0) {
        inverseGroupMatrix.copy(brainGroup.matrixWorld).invert();
        waveOrigin.copy(hits[0].point).applyMatrix4(inverseGroupMatrix);
      } else {
        waveOrigin.set(ndcPointer.x * 0.75, ndcPointer.y * 0.55, 0.35);
      }
      waveStartTime = elapsedTime;
    };

    const onWindowPointerMove = (e: PointerEvent) => {
      const w = Math.max(1, window.innerWidth);
      const h = Math.max(1, window.innerHeight);
      targetParallaxX = (e.clientX / w - 0.5) * 0.42;
      targetParallaxY = (e.clientY / h - 0.5) * 0.24;

      if (isDragging) {
        const dx = e.clientX - lastPointerX;
        const dy = e.clientY - lastPointerY;
        dragMoved += Math.abs(dx) + Math.abs(dy);
        orbitYaw += dx * 0.0085;
        orbitPitch = Math.max(-0.85, Math.min(0.85, orbitPitch + dy * 0.0065));
        lastPointerX = e.clientX;
        lastPointerY = e.clientY;
        if (prefersReducedMotion) {
          brainGroup.rotation.y = baseYaw + orbitYaw;
          brainGroup.rotation.x = basePitch + orbitPitch;
          renderFrame();
        }
      }
    };

    const onPointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      isDragging = true;
      dragMoved = 0;
      lastPointerX = e.clientX;
      lastPointerY = e.clientY;
      canvas.style.cursor = "grabbing";
    };

    const onPointerUp = (e: PointerEvent) => {
      if (!isDragging) return;
      isDragging = false;
      canvas.style.cursor = "grab";
      if (dragMoved < 6) {
        triggerWaveAtClient(e.clientX, e.clientY);
      }
    };

    const resizeObserver = new ResizeObserver(() => {
      updateLayout();
      renderFrame();
    });
    resizeObserver.observe(container);

    window.addEventListener("pointermove", onWindowPointerMove, { passive: true });
    canvas.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("pointerup", onPointerUp);

    let rafId = 0;
    let lastTimestamp = performance.now();
    let isRunning = false;

    const animate = (now: number) => {
      if (!isRunning) return;
      const dt = Math.min(0.05, (now - lastTimestamp) / 1000);
      lastTimestamp = now;
      elapsedTime += dt;

      currentParallaxX += (targetParallaxX - currentParallaxX) * Math.min(1, dt * 4);
      currentParallaxY += (targetParallaxY - currentParallaxY) * Math.min(1, dt * 4);

      const idleSpin = isDragging ? 0 : elapsedTime * 0.11;
      brainGroup.rotation.y = baseYaw + orbitYaw + idleSpin + currentParallaxX;
      brainGroup.rotation.x = basePitch + orbitPitch + currentParallaxY * 0.65;

      updateSceneDynamic(elapsedTime);
      renderFrame();
      rafId = window.requestAnimationFrame(animate);
    };

    const startLoop = () => {
      if (prefersReducedMotion || isRunning || document.hidden || disposed) return;
      isRunning = true;
      lastTimestamp = performance.now();
      rafId = window.requestAnimationFrame(animate);
    };

    const stopLoop = () => {
      isRunning = false;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        stopLoop();
      } else {
        startLoop();
      }
    };
    document.addEventListener("visibilitychange", onVisibilityChange);

    startLoop();

    return () => {
      disposed = true;
      applyThemeFnRef.current = null;
      stopLoop();
      document.removeEventListener("visibilitychange", onVisibilityChange);
      resizeObserver.disconnect();
      window.removeEventListener("pointermove", onWindowPointerMove);
      canvas.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("pointerup", onPointerUp);

      if (pulseMesh) pulseMesh.dispose();
      reflector.dispose();
      reflectorGeo.dispose();
      keyShaftGeo.dispose();
      keyShaftMat.dispose();
      rimShaftGeo.dispose();
      rimShaftMat.dispose();

      if (loadedRoot) {
        const textures = new Set<THREE.Texture>();
        loadedRoot.traverse((obj) => {
          if (!(obj as THREE.Mesh).isMesh) return;
          const mesh = obj as THREE.Mesh;
          mesh.geometry.dispose();
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            for (const value of Object.values(mat)) {
              if (value && (value as THREE.Texture).isTexture) {
                textures.add(value as THREE.Texture);
              }
            }
            mat.dispose();
          }
        });
        for (const texture of textures) texture.dispose();
      }

      for (const geo of extraGeometries) geo.dispose();
      pbrSet.dispose();
      envRenderTarget.dispose();
      cortexMaterial.dispose();
      wireMaterial.dispose();
      pathwayMaterial.dispose();
      pulseMaterial.dispose();
      renderer.dispose();

      if (canvas.parentElement === container) {
        container.removeChild(canvas);
      }
    };
  }, []);

  return (
    <div
      ref={containerRef}
      aria-hidden="true"
      className="absolute inset-0 z-0 overflow-hidden select-none touch-none"
    />
  );
}
