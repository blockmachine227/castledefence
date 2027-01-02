import * as THREE from 'three';

export interface InstancedUnitMaterials {
  mainMaterial: THREE.MeshStandardMaterial;
  depthMaterial: THREE.MeshDepthMaterial;
  geometry: THREE.PlaneGeometry;
  dispose(): void;
}

/**
 * Builds an instanced HD-2D sprite material with real-time GPU Sobel + cylindrical
 * normal perturbation (so dynamic PointLights & sunlight wrap smoothly around 2D
 * articulated characters), Fresnel rim lighting, hit flash, freeze tint, selective
 * emissive bloom, and an exact alpha-tested silhouette shadow depth material.
 */
export function createInstancedUnitMaterials(atlasTex: THREE.Texture): InstancedUnitMaterials {
  const geometry = new THREE.PlaneGeometry(1, 1);
  // Shift origin to bottom-center so (0, 0, 0) rests cleanly at the unit's feet
  geometry.translate(0, 0.5, 0);

  const mainMaterial = new THREE.MeshStandardMaterial({
    map: atlasTex,
    side: THREE.DoubleSide,
    roughness: 0.68,
    metalness: 0.14,
    alphaTest: 0.32,
  });

  mainMaterial.customProgramCacheKey = () => 'hd2d-unit-lit-v1';
  mainMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aUvRect;
attribute vec4 aUnitFx;
varying vec2 vLocalUv;
varying vec4 vAtlasRect;
varying vec4 vUnitFx;`,
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
vLocalUv = uv;
vAtlasRect = aUvRect;
vUnitFx = aUnitFx;
#ifdef USE_MAP
  vMapUv = aUvRect.xy + uv * aUvRect.zw;
#endif`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec2 vLocalUv;
varying vec4 vAtlasRect;
varying vec4 vUnitFx;`,
      )
      .replace(
        '#include <normal_fragment_maps>',
        `#include <normal_fragment_maps>
#ifdef USE_MAP
  {
    vec2 pxStep = vec2(1.5 / 2048.0);
    vec2 minUv = vAtlasRect.xy + pxStep;
    vec2 maxUv = vAtlasRect.xy + vAtlasRect.zw - pxStep;
    vec2 uvL = clamp(vMapUv + vec2(-pxStep.x, 0.0), minUv, maxUv);
    vec2 uvR = clamp(vMapUv + vec2( pxStep.x, 0.0), minUv, maxUv);
    vec2 uvD = clamp(vMapUv + vec2(0.0, -pxStep.y), minUv, maxUv);
    vec2 uvU = clamp(vMapUv + vec2(0.0,  pxStep.y), minUv, maxUv);
    vec3 lumaW = vec3(0.299, 0.587, 0.114);
    float gx = dot(texture2D(map, uvR).rgb, lumaW) - dot(texture2D(map, uvL).rgb, lumaW);
    float gy = dot(texture2D(map, uvU).rgb, lumaW) - dot(texture2D(map, uvD).rgb, lumaW);
    vec2 cyl = vec2((vLocalUv.x - 0.5) * 0.78, (vLocalUv.y - 0.40) * 0.42);
    vec3 nPerturb = normalize(vec3(cyl.x - gx * 1.45, cyl.y - gy * 1.45, 1.0));
    normal = normalize(vec3(
      normal.x + nPerturb.x * 0.65,
      normal.y + nPerturb.y * 0.65,
      max(0.25, normal.z * nPerturb.z)
    ));
  }
#endif`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
{
  vec3 viewDirN = normalize(vViewPosition);
  float rim = pow(clamp(1.0 - abs(dot(normal, viewDirN)), 0.0, 1.0), 2.6);
  vec3 baseCol = diffuseColor.rgb;
  float maxC = max(baseCol.r, max(baseCol.g, baseCol.b));
  float minC = min(baseCol.r, min(baseCol.g, baseCol.b));
  float sat = maxC > 0.01 ? (maxC - minC) / maxC : 0.0;
  float lum = dot(baseCol, vec3(0.299, 0.587, 0.114));

  // Subtle ambient rim separation & boss/hero emissive lift
  totalEmissiveRadiance += baseCol * (0.14 + vUnitFx.x * 0.22) + vec3(0.75, 0.85, 1.0) * rim * (0.12 + vUnitFx.x * 0.28);

  // Selective HDR glow on vivid magic/fire pixels
  float magicGlow = smoothstep(0.56, 0.9, lum) * smoothstep(0.32, 0.78, sat);
  totalEmissiveRadiance += baseCol * magicGlow * (0.75 + vUnitFx.x * 0.55);

  // Hit flash (pure crisp white-gold punch)
  if (vUnitFx.y > 0.01) {
    totalEmissiveRadiance += vec3(1.15, 0.98, 0.82) * vUnitFx.y * 0.85;
  }

  // Freeze frost crystalline rim
  if (vUnitFx.z > 0.01) {
    totalEmissiveRadiance += vec3(0.28, 0.75, 1.05) * (0.28 + rim * 0.72) * vUnitFx.z;
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.58, 0.84, 1.0), 0.48 * vUnitFx.z);
  }
}`,
      );
  };

  const depthMaterial = new THREE.MeshDepthMaterial({
    depthPacking: THREE.RGBADepthPacking,
    map: atlasTex,
    alphaTest: 0.32,
  });
  depthMaterial.customProgramCacheKey = () => 'hd2d-unit-depth-v1';
  depthMaterial.onBeforeCompile = (shader) => {
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
attribute vec4 aUvRect;`,
      )
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
#ifdef USE_MAP
  vMapUv = aUvRect.xy + uv * aUvRect.zw;
#endif`,
      );
  };

  return {
    mainMaterial,
    depthMaterial,
    geometry,
    dispose() {
      geometry.dispose();
      mainMaterial.dispose();
      depthMaterial.dispose();
    },
  };
}
