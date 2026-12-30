import * as THREE from "three";
import type { ThemeMode } from "../../context/ThemeContext";

export interface VolumetricLightThemeConfig {
  keyColor: number;
  keyIntensity: number;
  rimColor: number;
  rimIntensity: number;
  pulseBoost: number;
  useAdditive: boolean;
}

export interface VolumetricShaftOptions {
  color: number;
  intensity: number;
  useAdditive: boolean;
  rayCount?: number;
  phaseOffset?: number;
}

export function getVolumetricLightConfig(theme: ThemeMode): VolumetricLightThemeConfig {
  if (theme === "dark") {
    return {
      keyColor: 0x38bdf8,
      keyIntensity: 0.17,
      rimColor: 0xfd8925,
      rimIntensity: 0.13,
      pulseBoost: 0.12,
      useAdditive: true,
    };
  }
  return {
    keyColor: 0x1d4ed8,
    keyIntensity: 0.07,
    rimColor: 0xc2410c,
    rimIntensity: 0.055,
    pulseBoost: 0.05,
    useAdditive: false,
  };
}

const VOLUMETRIC_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;

  void main() {
    vUv = uv;
    vec4 mvPosition = modelViewMatrix * vec4( position, 1.0 );
    vViewNormal = normalize( normalMatrix * normal );
    vViewDir = normalize( -mvPosition.xyz );
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const VOLUMETRIC_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 uColor;
  uniform float uIntensity;
  uniform float uTime;
  uniform float uPulseBoost;
  uniform float uRayCount;
  uniform float uPhaseOffset;

  varying vec2 vUv;
  varying vec3 vViewNormal;
  varying vec3 vViewDir;

  void main() {
    float ndv = clamp( dot( normalize( vViewNormal ), normalize( vViewDir ) ), 0.0, 1.0 );
    float edgeFade = pow( ndv, 2.2 );
    float verticalFade = smoothstep( 0.0, 0.30, vUv.y ) * smoothstep( 1.0, 0.16, vUv.y );

    float angle = vUv.x * 6.2831853;
    float rayA = 0.5 + 0.5 * sin( angle * uRayCount + uTime * 0.22 + uPhaseOffset );
    float rayB = 0.5 + 0.5 * sin( angle * ( uRayCount + 3.0 ) - uTime * 0.14 + uPhaseOffset * 1.7 );
    float rays = 0.58 + 0.42 * ( rayA * 0.62 + rayB * 0.38 );

    float alpha = clamp( edgeFade * verticalFade * rays * ( uIntensity + uPulseBoost ), 0.0, 0.55 );
    if ( alpha <= 0.002 ) {
      discard;
    }

    vec3 col = uColor * ( 0.92 + 0.3 * rays );
    gl_FragColor = vec4( col, alpha );

    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`;

/**
 * Create an analytical volumetric light-shaft ShaderMaterial for open-ended
 * truncated cone geometry with soft Fresnel edge falloff and drifting rays.
 */
export function createVolumetricShaftMaterial(
  options: VolumetricShaftOptions,
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: "CrystalVolumetricShaftShader",
    uniforms: {
      uColor: { value: new THREE.Color(options.color) },
      uIntensity: { value: options.intensity },
      uTime: { value: 0 },
      uPulseBoost: { value: 0 },
      uRayCount: { value: options.rayCount ?? 5 },
      uPhaseOffset: { value: options.phaseOffset ?? 0 },
    },
    vertexShader: VOLUMETRIC_VERTEX_SHADER,
    fragmentShader: VOLUMETRIC_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.FrontSide,
    blending: options.useAdditive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
}
