import * as THREE from "three";
import type { ThemeMode } from "../../context/ThemeContext";

export interface PlanarReflectionThemeConfig {
  tintColor: number;
  floorColor: number;
  reflectivity: number;
  floorOpacity: number;
  blurSpread: number;
}

export function getPlanarReflectionConfig(theme: ThemeMode): PlanarReflectionThemeConfig {
  if (theme === "dark") {
    return {
      tintColor: 0x9cc7f5,
      floorColor: 0x161024,
      reflectivity: 0.58,
      floorOpacity: 0.22,
      blurSpread: 0.0042,
    };
  }
  return {
    tintColor: 0x8c87a8,
    floorColor: 0xdcd7e6,
    reflectivity: 0.38,
    floorOpacity: 0.14,
    blurSpread: 0.0048,
  };
}

/**
 * Custom Reflector shader that projects a 5-tap frosted satin planar reflection
 * with smooth radial edge fade so the mirror plane blends invisibly into the
 * background atmosphere in both Dark and Light modes.
 */
export const PLANAR_REFLECTION_SHADER = {
  name: "CrystalPlanarReflectionShader",
  uniforms: {
    color: { value: null as THREE.Color | null },
    tDiffuse: { value: null as THREE.Texture | null },
    textureMatrix: { value: null as THREE.Matrix4 | null },
    uFloorColor: { value: new THREE.Color(0x161024) },
    uReflectivity: { value: 0.58 },
    uFloorOpacity: { value: 0.22 },
    uBlurSpread: { value: 0.0042 },
  },
  vertexShader: /* glsl */ `
    uniform mat4 textureMatrix;
    varying vec4 vUv;
    varying vec2 vLocalUv;

    #include <common>
    #include <logdepthbuf_pars_vertex>

    void main() {
      vUv = textureMatrix * vec4( position, 1.0 );
      vLocalUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

      #include <logdepthbuf_vertex>
    }
  `,
  fragmentShader: /* glsl */ `
    uniform vec3 color;
    uniform sampler2D tDiffuse;
    uniform vec3 uFloorColor;
    uniform float uReflectivity;
    uniform float uFloorOpacity;
    uniform float uBlurSpread;

    varying vec4 vUv;
    varying vec2 vLocalUv;

    #include <logdepthbuf_pars_fragment>

    void main() {
      #include <logdepthbuf_fragment>

      vec2 centered = vLocalUv - vec2( 0.5 );
      float distFromCenter = length( centered );
      float radialFade = 1.0 - smoothstep( 0.14, 0.49, distFromCenter );
      if ( radialFade <= 0.001 ) {
        discard;
      }

      vec2 projUv = vUv.xy / max( vUv.w, 0.0001 );
      float spread = uBlurSpread * ( 0.75 + distFromCenter * 1.4 );

      vec4 c0 = texture2D( tDiffuse, clamp( projUv, 0.002, 0.998 ) );
      vec4 c1 = texture2D( tDiffuse, clamp( projUv + vec2(  spread,  spread ), 0.002, 0.998 ) );
      vec4 c2 = texture2D( tDiffuse, clamp( projUv + vec2( -spread,  spread ), 0.002, 0.998 ) );
      vec4 c3 = texture2D( tDiffuse, clamp( projUv + vec2(  spread, -spread ), 0.002, 0.998 ) );
      vec4 c4 = texture2D( tDiffuse, clamp( projUv + vec2( -spread, -spread ), 0.002, 0.998 ) );

      vec4 base = c0 * 0.36 + ( c1 + c2 + c3 + c4 ) * 0.16;

      float reflMask = clamp( max( base.a, max( base.r, max( base.g, base.b ) ) ), 0.0, 1.0 );
      float floorSheen = uFloorOpacity * ( 1.0 - smoothstep( 0.0, 0.42, distFromCenter ) );

      vec3 tintedReflection = base.rgb * color;
      vec3 finalRgb = mix( uFloorColor, tintedReflection, clamp( reflMask * 1.15, 0.0, 1.0 ) );
      float finalAlpha = clamp( ( reflMask * uReflectivity + floorSheen ) * radialFade, 0.0, 0.88 );

      gl_FragColor = vec4( finalRgb, finalAlpha );

      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }
  `,
};
