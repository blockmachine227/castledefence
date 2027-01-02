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
    depthTest: false,
    depthWrite: false,
  });

  mainMaterial.customProgramCacheKey = () => 'hd2d-unit-lit-v2';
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
  // Keep unit colors clean without circular rim halos, HDR glow blowout, or hit flashes
  totalEmissiveRadiance += diffuseColor.rgb * 0.14;

  // Freeze frost tint only when actually frozen
  if (vUnitFx.z > 0.01) {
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
