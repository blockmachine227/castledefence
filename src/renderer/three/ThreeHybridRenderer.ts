import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { CONSUMABLE_MAP, ENEMY_MAP, HERO_MAP, getTowerStats } from '../../config';
import type { PathSystem } from '../../core/PathSystem';
import type { GameState, Vec2 } from '../../types';
import type { AnimationController } from '../AnimationController';
import type { CanvasRenderer } from '../CanvasRenderer';
import type { VFXSystem } from '../VFXSystem';
import { DynamicUnitAtlas, MAX_TOTAL_ATLAS_SLOTS } from './DynamicUnitAtlas';
import { getThemeLightingPreset, type ThemeLightingPreset } from './MapThemeLighting';
import {
  generateTerrainPbrMaps,
  generateTowerPbrBundle,
  type TerrainPbrBundle,
} from './PbrTextureSynth';
import { ThreeVfxLayer } from './ThreeVfxLayer';
import { createInstancedUnitMaterials, type InstancedUnitMaterials } from './UnitLitMaterial';

const TOWER_SPRITE_PATHS: Record<string, string> = {
  barracks: 'assets/towers/tower_barracks.png',
  archer: 'assets/towers/tower_archer.png',
  mage: 'assets/towers/tower_mage.png',
  artillery: 'assets/towers/tower_artillery.png',
  paladins: 'assets/towers/tower_paladins.png',
  barbarians: 'assets/towers/tower_barbarians.png',
  magic_school: 'assets/towers/tower_magic_school.png',
  rangers: 'assets/towers/tower_rangers.png',
  musketeers: 'assets/towers/tower_musketeers.png',
  catapult: 'assets/towers/tower_catapult.png',
  arcane_wizard: 'assets/towers/tower_arcane.png',
  sorcerer: 'assets/towers/tower_sorcerer.png',
  chronomancer: 'assets/towers/tower_chronomancer.png',
  big_bertha: 'assets/towers/tower_big_bertha.png',
  tesla: 'assets/towers/tower_tesla.png',
  inferno_tower: 'assets/towers/tower_inferno_tower.png',
};

interface TowerVisualEntry {
  group: THREE.Group;
  cardMesh: THREE.Mesh;
  plinthMesh: THREE.Mesh;
  spriteKey: string;
}

interface ProjectedHudUnit {
  x: number;
  z: number;
  yOffset: number;
  topOffset: number;
}

/**
 * 2.5D GPU Hybrid Renderer (Three.js WebGL2) tuned for MacBook Air M1 (16GB, fanless):
 * - Displaced 3D terrain with synthesized PBR Normal/Roughness/Emissive maps
 * - Single 2048x2048 directional shadow map + 12 shadowless combat PointLights
 * - Single instanced draw call for all articulated hero, boss, enemy, and soldier rigs
 * - Real-time GPU Sobel normal perturbation + silhouette alpha-tested shadows
 * - Half-res HDR UnrealBloomPass + ACESFilmic tone mapping + FogExp2
 * - Separate Retina 2D HUD overlay canvas for razor-sharp, bloom-free bars & damage numbers
 * - ZERO screen shake
 */
export class ThreeHybridRenderer {
  private readonly canvas3d: HTMLCanvasElement;
  private readonly canvasHud: HTMLCanvasElement;
  private readonly hudCtx: CanvasRenderingContext2D;
  private readonly canvasRenderer2d: CanvasRenderer;
  private readonly pathSystem: PathSystem;
  private readonly anim: AnimationController;
  private readonly vfx: VFXSystem;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly composer: EffectComposer;
  private readonly bloomPass: UnrealBloomPass;
  private readonly renderTarget: THREE.WebGLRenderTarget;

  private readonly sunLight: THREE.DirectionalLight;
  private readonly hemiLight: THREE.HemisphereLight;
  private readonly rimLight: THREE.DirectionalLight;
  private readonly ambientLight: THREE.AmbientLight;

  private readonly terrainGroup = new THREE.Group();
  private readonly overlay3dGroup = new THREE.Group();
  private readonly towerGroup = new THREE.Group();
  private readonly auraGroup = new THREE.Group();

  private terrainMesh: THREE.Mesh | null = null;
  private terrainMat: THREE.MeshStandardMaterial | null = null;
  private skirtMesh: THREE.Mesh | null = null;
  private terrainPbr: TerrainPbrBundle | null = null;
  private builtMapId: string | null = null;
  private builtSourceReady = false;
  private activePreset: ThemeLightingPreset = getThemeLightingPreset('highland');

  private readonly unitAtlas: DynamicUnitAtlas;
  private readonly unitMaterials: InstancedUnitMaterials;
  private readonly unitInstancedMesh: THREE.InstancedMesh;
  private readonly uvRectAttr: THREE.InstancedBufferAttribute;
  private readonly unitFxAttr: THREE.InstancedBufferAttribute;
  private readonly uvRectArray = new Float32Array(MAX_TOTAL_ATLAS_SLOTS * 4);
  private readonly unitFxArray = new Float32Array(MAX_TOTAL_ATLAS_SLOTS * 4);

  private readonly vfxLayer: ThreeVfxLayer;

  private readonly towerSpriteImages = new Map<string, HTMLImageElement>();
  private readonly towerEntries = new Map<string, TowerVisualEntry>();
  private readonly plinthGeo = new THREE.CylinderGeometry(22, 26, 1.6, 8);
  private readonly towerCardGeo = new THREE.PlaneGeometry(1, 1);
  private readonly ringGeo = new THREE.RingGeometry(0.9, 1.0, 48);
  private readonly discGeo = new THREE.CircleGeometry(1, 36);

  private readonly groundPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly raycaster = new THREE.Raycaster();
  private readonly tmpNdc = new THREE.Vector2();
  private readonly tmpHit = new THREE.Vector3();
  private readonly tmpProj = new THREE.Vector3();
  private readonly dummy = new THREE.Object3D();

  private mapWidth = 1572;
  private mapHeight = 800;
  private dpr = 1;
  private hudDpr = 1;
  private smoothFps = 60;
  private cardTiltRad = -0.44;
  private onContextLostCb: (() => void) | null = null;

  constructor(
    canvas3d: HTMLCanvasElement,
    canvasHud: HTMLCanvasElement,
    canvasRenderer2d: CanvasRenderer,
    pathSystem: PathSystem,
    anim: AnimationController,
    vfx: VFXSystem,
    onContextLost?: () => void,
  ) {
    this.canvas3d = canvas3d;
    this.canvasHud = canvasHud;
    const hCtx = canvasHud.getContext('2d');
    if (!hCtx) throw new Error('2D HUD canvas context unavailable');
    this.hudCtx = hCtx;
    this.canvasRenderer2d = canvasRenderer2d;
    this.pathSystem = pathSystem;
    this.anim = anim;
    this.vfx = vfx;
    this.onContextLostCb = onContextLost ?? null;

    this.towerCardGeo.translate(0, 0.5, 0);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.discGeo.rotateX(-Math.PI / 2);

    this.renderer = new THREE.WebGLRenderer({
      canvas: this.canvas3d,
      antialias: true,
      powerPreference: 'high-performance',
      alpha: false,
    });
    // M1 Air thermal budget: cap 3D canvas at 1.5x while Retina HTML/HUD stays up to 2.0x
    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.hudDpr = Math.min(window.devicePixelRatio || 1, 2.0);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x161f14);
    this.scene.fog = new THREE.FogExp2(0x2a3622, 0.00042);

    this.camera = new THREE.PerspectiveCamera(14, this.mapWidth / this.mapHeight, 300, 9000);

    // Single primary directional light with crisp 2048x2048 shadow map
    this.sunLight = new THREE.DirectionalLight(0xffe9bf, 2.35);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.radius = 2.5;
    this.sunLight.shadow.bias = -0.0005;
    this.sunLight.shadow.normalBias = 0.04;
    this.sunLight.shadow.camera.near = 100;
    this.sunLight.shadow.camera.far = 2800;
    this.sunLight.shadow.camera.left = -1050;
    this.sunLight.shadow.camera.right = 1050;
    this.sunLight.shadow.camera.top = 720;
    this.sunLight.shadow.camera.bottom = -720;
    this.scene.add(this.sunLight);
    this.scene.add(this.sunLight.target);

    this.hemiLight = new THREE.HemisphereLight(0x99ccff, 0x455a2b, 0.72);
    this.scene.add(this.hemiLight);

    this.rimLight = new THREE.DirectionalLight(0xffe4b5, 0.65);
    this.rimLight.position.set(600, 420, 720);
    this.scene.add(this.rimLight);

    this.ambientLight = new THREE.AmbientLight(0x3b4d2e, 0.25);
    this.scene.add(this.ambientLight);

    this.scene.add(this.terrainGroup);
    this.scene.add(this.auraGroup);
    this.scene.add(this.overlay3dGroup);
    this.scene.add(this.towerGroup);

    // Instanced articulated unit pipeline (single draw call + real-time silhouette shadows)
    this.unitAtlas = new DynamicUnitAtlas();
    this.unitMaterials = createInstancedUnitMaterials(this.unitAtlas.texture);
    this.uvRectAttr = new THREE.InstancedBufferAttribute(this.uvRectArray, 4);
    this.uvRectAttr.setUsage(THREE.DynamicDrawUsage);
    this.unitFxAttr = new THREE.InstancedBufferAttribute(this.unitFxArray, 4);
    this.unitFxAttr.setUsage(THREE.DynamicDrawUsage);
    this.unitMaterials.geometry.setAttribute('aUvRect', this.uvRectAttr);
    this.unitMaterials.geometry.setAttribute('aUnitFx', this.unitFxAttr);

    this.unitInstancedMesh = new THREE.InstancedMesh(
      this.unitMaterials.geometry,
      this.unitMaterials.mainMaterial,
      MAX_TOTAL_ATLAS_SLOTS,
    );
    this.unitInstancedMesh.customDepthMaterial = this.unitMaterials.depthMaterial;
    this.unitInstancedMesh.castShadow = true;
    this.unitInstancedMesh.receiveShadow = false;
    this.unitInstancedMesh.frustumCulled = false;
    this.unitInstancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.unitInstancedMesh.count = 0;
    this.scene.add(this.unitInstancedMesh);

    this.vfxLayer = new ThreeVfxLayer(this.scene);

    // Half-resolution HDR UnrealBloomPass + OutputPass
    const initW = Math.max(320, Math.round(canvas3d.clientWidth || this.mapWidth));
    const initH = Math.max(200, Math.round(canvas3d.clientHeight || this.mapHeight));
    this.renderTarget = new THREE.WebGLRenderTarget(
      Math.round(initW * this.dpr),
      Math.round(initH * this.dpr),
      {
        type: THREE.HalfFloatType,
        samples: 0,
      },
    );
    this.composer = new EffectComposer(this.renderer, this.renderTarget);
    this.composer.addPass(new RenderPass(this.scene, this.camera));
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(Math.max(160, Math.round(initW * 0.5)), Math.max(100, Math.round(initH * 0.5))),
      0.48,
      0.52,
      0.86,
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    this.updateCameraFraming(initW, initH);
    this.resize();

    this.canvas3d.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      this.onContextLostCb?.();
    });
  }

  getFps(): number {
    return Math.round(this.smoothFps);
  }

  resize(): void {
    const rect = this.canvas3d.getBoundingClientRect();
    const cssW = Math.max(1, Math.round(rect.width || this.canvas3d.clientWidth || this.mapWidth));
    const cssH = Math.max(1, Math.round(rect.height || this.canvas3d.clientHeight || this.mapHeight));

    this.dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    this.hudDpr = Math.min(window.devicePixelRatio || 1, 2.0);
    this.renderer.setPixelRatio(this.dpr);
    this.renderer.setSize(cssW, cssH, false);
    this.composer.setPixelRatio(this.dpr);
    this.composer.setSize(cssW, cssH);
    this.bloomPass.setSize(Math.max(160, Math.round(cssW * 0.5)), Math.max(100, Math.round(cssH * 0.5)));

    const hudW = Math.round(cssW * this.hudDpr);
    const hudH = Math.round(cssH * this.hudDpr);
    if (this.canvasHud.width !== hudW || this.canvasHud.height !== hudH) {
      this.canvasHud.width = hudW;
      this.canvasHud.height = hudH;
    }

    this.updateCameraFraming(cssW, cssH);
  }

  private updateCameraFraming(cssW: number, cssH: number): void {
    const aspect = Math.max(0.5, cssW / Math.max(1, cssH));
    this.camera.aspect = aspect;
    const pitchRad = THREE.MathUtils.degToRad(68);
    this.cardTiltRad = -(Math.PI / 2 - pitchRad) * 0.95;

    const vFov = THREE.MathUtils.degToRad(this.camera.fov);
    const hFov = 2 * Math.atan(Math.tan(vFov * 0.5) * aspect);
    const halfW = this.mapWidth * 0.495;
    const halfH = this.mapHeight * 0.495;
    const distV = (halfH * Math.sin(pitchRad)) / Math.tan(vFov * 0.5);
    const distH = halfW / Math.tan(hFov * 0.5);
    const dist = Math.max(distV, distH);

    const cx = this.mapWidth * 0.5;
    const cz = this.mapHeight * 0.5;
    this.camera.position.set(cx, dist * Math.sin(pitchRad), cz + dist * Math.cos(pitchRad));
    this.camera.lookAt(cx, 0, cz);
    this.camera.updateProjectionMatrix();
    this.camera.updateMatrixWorld();
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = dist * 1.15;
      this.scene.fog.far = dist * 2.1;
    }
  }

  private ensureTerrain(state: GameState): void {
    const map = state.map;
    const baked = this.canvasRenderer2d.getBakedArt(state);
    const sourceReady = baked.groundImage.complete && baked.groundImage.naturalWidth > 0;
    const needsRebuild =
      this.builtMapId !== map.id || (sourceReady && !this.builtSourceReady);

    if (!needsRebuild) return;

    this.mapWidth = map.width;
    this.mapHeight = map.height;
    this.builtMapId = map.id;
    this.builtSourceReady = sourceReady;

    const preset = getThemeLightingPreset(map.theme);
    this.activePreset = preset;

    // Update scene mood, crisp far-field fog, lights, and bloom
    this.scene.background = new THREE.Color(preset.bgHex);
    this.scene.fog = new THREE.Fog(preset.fogHex, 3600, 6800);
    this.sunLight.color.setHex(preset.sunHex);
    this.sunLight.intensity = preset.sunIntensity;
    this.sunLight.position.set(
      map.width * 0.5 + preset.sunPos[0],
      preset.sunPos[1],
      map.height * 0.5 + preset.sunPos[2],
    );
    this.sunLight.target.position.set(map.width * 0.5, 0, map.height * 0.5);
    this.hemiLight.color.setHex(preset.hemiSkyHex);
    this.hemiLight.groundColor.setHex(preset.hemiGroundHex);
    this.hemiLight.intensity = preset.hemiIntensity;
    this.rimLight.color.setHex(preset.rimHex);
    this.rimLight.intensity = preset.rimIntensity;
    this.ambientLight.color.setHex(preset.ambientHex);
    this.ambientLight.intensity = preset.ambientIntensity;
    this.bloomPass.strength = preset.bloomStrength;
    this.bloomPass.threshold = preset.bloomThreshold;
    this.bloomPass.radius = preset.bloomRadius;
    this.renderer.toneMappingExposure = preset.exposure;

    // Dispose previous terrain
    if (this.terrainMesh) {
      this.terrainGroup.remove(this.terrainMesh);
      this.terrainMesh.geometry.dispose();
      this.terrainMesh = null;
    }
    if (this.terrainMat) {
      this.terrainMat.dispose();
      this.terrainMat = null;
    }
    if (this.terrainPbr) {
      this.terrainPbr.dispose();
      this.terrainPbr = null;
    }
    if (this.skirtMesh) {
      this.terrainGroup.remove(this.skirtMesh);
      this.skirtMesh.geometry.dispose();
      (this.skirtMesh.material as THREE.Material).dispose();
      this.skirtMesh = null;
    }

    // Build PBR terrain maps & flat-road heightfield
    const src = sourceReady ? baked.groundImage : baked.groundCanvas;
    const pbr = generateTerrainPbrMaps(src, map, preset);
    this.terrainPbr = pbr;

    const geo = new THREE.PlaneGeometry(map.width, map.height, pbr.segX, pbr.segY);
    geo.rotateX(-Math.PI / 2);
    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < posAttr.count; i++) {
      posAttr.setY(i, pbr.heights[i] ?? 0);
    }
    posAttr.needsUpdate = true;
    geo.computeVertexNormals();

    this.terrainMat = new THREE.MeshStandardMaterial({
      map: pbr.colorTex,
      normalMap: pbr.normalTex,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: pbr.roughnessTex,
      roughness: 1.0,
      metalness: preset.terrainMetalness,
      emissive: new THREE.Color(0xffffff),
      emissiveMap: pbr.emissiveTex,
      emissiveIntensity: preset.emissiveIntensity,
    });
    this.terrainMesh = new THREE.Mesh(geo, this.terrainMat);
    this.terrainMesh.position.set(map.width * 0.5, 0, map.height * 0.5);
    this.terrainMesh.receiveShadow = true;
    this.terrainGroup.add(this.terrainMesh);

    // Wide dark scenic skirt around the map blended into FogExp2
    const skirtGeo = new THREE.PlaneGeometry(map.width * 2.5, map.height * 2.8);
    skirtGeo.rotateX(-Math.PI / 2);
    const skirtMat = new THREE.MeshStandardMaterial({
      color: preset.skirtHex,
      roughness: 0.96,
      metalness: 0.05,
    });
    this.skirtMesh = new THREE.Mesh(skirtGeo, skirtMat);
    this.skirtMesh.position.set(map.width * 0.5, -24, map.height * 0.5);
    this.skirtMesh.receiveShadow = true;
    this.terrainGroup.add(this.skirtMesh);

    const rect = this.canvas3d.getBoundingClientRect();
    this.updateCameraFraming(rect.width || map.width, rect.height || map.height);
  }

  private getTowerImage(key: string): HTMLImageElement | null {
    const path = TOWER_SPRITE_PATHS[key];
    if (!path) return null;
    let img = this.towerSpriteImages.get(key);
    if (!img) {
      img = new Image();
      img.src = path;
      this.towerSpriteImages.set(key, img);
    }
    return img.complete && img.naturalWidth > 0 ? img : null;
  }

  private syncTowers(state: GameState): void {
    const activeIds = new Set<string>();
    const time = state.elapsedTime;

    for (const tower of state.towers) {
      activeIds.add(tower.id);
      const spriteKey = tower.specializationId ?? tower.type;
      const img = this.getTowerImage(spriteKey);

      let entry = this.towerEntries.get(tower.id);
      if (!entry || (entry.spriteKey !== spriteKey && img)) {
        if (entry) {
          this.towerGroup.remove(entry.group);
          (entry.cardMesh.material as THREE.Material).dispose();
          if (entry.cardMesh.customDepthMaterial) {
            (entry.cardMesh.customDepthMaterial as THREE.Material).dispose();
          }
          (entry.plinthMesh.material as THREE.Material).dispose();
          this.towerEntries.delete(tower.id);
        }

        const group = new THREE.Group();
        const plinthMat = new THREE.MeshStandardMaterial({
          color: 0x3b4048,
          roughness: 0.78,
          metalness: 0.25,
        });
        const plinthMesh = new THREE.Mesh(this.plinthGeo, plinthMat);
        plinthMesh.position.y = 0.8;
        plinthMesh.castShadow = true;
        plinthMesh.receiveShadow = true;
        plinthMesh.visible = !img;
        group.add(plinthMesh);

        let cardMat: THREE.MeshStandardMaterial;
        let depthMat: THREE.MeshDepthMaterial | undefined;
        if (img) {
          const pbr = generateTowerPbrBundle(spriteKey, img);
          cardMat = new THREE.MeshStandardMaterial({
            map: pbr.colorTex,
            normalMap: pbr.normalTex,
            normalScale: new THREE.Vector2(0.75, 0.75),
            emissive: new THREE.Color(0xffffff),
            emissiveMap: pbr.emissiveTex,
            emissiveIntensity: 1.35 + Math.sin(time * 3) * 0.1,
            roughness: 0.72,
            metalness: 0.12,
            alphaTest: 0.35,
            side: THREE.DoubleSide,
          });
          depthMat = new THREE.MeshDepthMaterial({
            depthPacking: THREE.RGBADepthPacking,
            map: pbr.colorTex,
            alphaTest: 0.35,
          });
        } else {
          cardMat = new THREE.MeshStandardMaterial({
            color: 0x64748b,
            roughness: 0.7,
            metalness: 0.2,
          });
        }
        const cardMesh = new THREE.Mesh(this.towerCardGeo, cardMat);
        cardMesh.castShadow = true;
        cardMesh.receiveShadow = false;
        if (depthMat) cardMesh.customDepthMaterial = depthMat;
        group.add(cardMesh);

        this.towerGroup.add(group);
        entry = { group, cardMesh, plinthMesh, spriteKey: img ? spriteKey : '__pending__' };
        this.towerEntries.set(tower.id, entry);
      }

      const tAnim = this.anim.getTowerAnim(tower.id);
      const tierScale = Math.pow(0.9, Math.max(0, 4 - tower.tier));
      const baseScale = 1.62 * 0.7 * 1.1;
      let drawW = ((130 * tierScale) / 1.62) * baseScale;
      let drawH = ((160 * tierScale) / 1.62) * baseScale;
      if (tower.specializationId === 'sorcerer') drawH *= 1.1;
      if (
        img &&
        (tower.specializationId === 'musketeers' ||
          tower.specializationId === 'catapult' ||
          tower.specializationId === 'chronomancer' ||
          tower.specializationId === 'inferno_tower')
      ) {
        if (tower.specializationId === 'chronomancer') drawH *= 1.15;
        drawW = drawH * (img.naturalWidth / Math.max(1, img.naturalHeight));
      }

      const recoilBounce = 1 - Math.min(0.1, tAnim.recoil * 0.08);
      const flipX =
        (tower.specializationId === 'big_bertha' || tower.specializationId === 'catapult') &&
        tAnim.aimAngle !== 0 &&
        Math.cos(tAnim.aimAngle) > 0.05
          ? -1
          : 1;

      entry.plinthMesh.visible = !img;
      entry.group.position.set(tower.position.x, 0, tower.position.y);
      entry.cardMesh.position.set(0, 0.5, 16);
      entry.cardMesh.rotation.set(this.cardTiltRad, 0, 0);
      entry.cardMesh.scale.set(drawW * flipX * (2 - recoilBounce), drawH * recoilBounce, 1);

      // Subtle glowing pulse for magic/energy towers
      const mat = entry.cardMesh.material as THREE.MeshStandardMaterial;
      if (mat.emissiveMap) {
        mat.emissiveIntensity =
          (tower.type === 'mage' ||
          tower.specializationId === 'tesla' ||
          tower.specializationId === 'inferno_tower'
            ? 1.55
            : 1.05) +
          Math.sin(time * 4.2 + tower.position.x * 0.05) * 0.25 +
          (tAnim.muzzleFlashTimer > 0 ? 1.4 : 0);
      }

      // Keep selected tower plinth subtle (crisp hollow selection ring is drawn in renderOverlays3d)
      const isSelected = state.selection.kind === 'tower' && state.selection.towerId === tower.id;
      const pMat = entry.plinthMesh.material as THREE.MeshStandardMaterial;
      pMat.emissive.setHex(isSelected ? 0xfacc15 : 0x000000);
      pMat.emissiveIntensity = isSelected ? 0.08 : 0;
    }

    for (const [id, entry] of this.towerEntries) {
      if (!activeIds.has(id)) {
        this.towerGroup.remove(entry.group);
        (entry.cardMesh.material as THREE.Material).dispose();
        if (entry.cardMesh.customDepthMaterial) {
          (entry.cardMesh.customDepthMaterial as THREE.Material).dispose();
        }
        (entry.plinthMesh.material as THREE.Material).dispose();
        this.towerEntries.delete(id);
      }
    }
  }

  private clearTempGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      const child = g.children.pop()!;
      const mesh = child as THREE.Mesh | THREE.Line;
      if (mesh.material && !Array.isArray(mesh.material)) {
        (mesh.material as THREE.Material).dispose();
      }
      if (mesh.geometry && mesh.geometry.userData?.temp) {
        mesh.geometry.dispose();
      }
    }
  }

  private addGroundRing(
    group: THREE.Group,
    x: number,
    z: number,
    radius: number,
    colorHex: number,
    opacity: number,
    y = 0.75,
    filled = false,
    alwaysOnTop = false,
  ): void {
    const mat = new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity,
      side: THREE.DoubleSide,
      depthWrite: false,
      depthTest: !alwaysOnTop,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
    });
    const m = new THREE.Mesh(filled ? this.discGeo : this.ringGeo, mat);
    m.position.set(x, y, z);
    m.scale.setScalar(Math.max(4, radius));
    const onTop = alwaysOnTop || group === this.overlay3dGroup;
    if (onTop) { mat.depthTest = false; m.renderOrder = 6; }
    group.add(m);
  }

  private renderOverlays3d(state: GameState): void {
    this.clearTempGroup(this.overlay3dGroup);

    // Build nodes hover / selection highlight
    const occupied = new Set(state.towers.map((t) => t.nodeId));
    for (const node of state.map.buildNodes) {
      if (occupied.has(node.id)) continue;
      const isSelected = state.selection.kind === 'node' && state.selection.nodeId === node.id;
      const isHovered = state.hoveredNodeId === node.id;
      if (!isSelected && !isHovered) continue;
      this.addGroundRing(
        this.overlay3dGroup,
        node.position.x,
        node.position.y,
        isSelected ? 30 : 26,
        0xfacc15,
        isSelected ? 0.25 : 0.14,
        0.65,
        true,
      );
      this.addGroundRing(
        this.overlay3dGroup,
        node.position.x,
        node.position.y,
        isSelected ? 31 : 27,
        0xfde047,
        isSelected ? 0.92 : 0.72,
        0.78,
        false,
      );
    }

    // Selected tower range & rally flag marker
    if (state.selection.kind === 'tower') {
      const selId = state.selection.towerId;
      const tower = state.towers.find((t) => t.id === selId);
      if (tower) {
        const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
        const r =
          (stats.rallyRange ?? stats.range) *
          (tower.type === 'archer' ? state.modifiers.archerRangeMult : 1);
        this.addGroundRing(
          this.overlay3dGroup,
          tower.position.x,
          tower.position.y,
          30,
          0xfde047,
          0.92,
          0.8,
          false,
          true,
        );
        this.addGroundRing(
          this.overlay3dGroup,
          tower.position.x,
          tower.position.y,
          r,
          0xfde047,
          0.45,
          0.7,
          false,
          true,
        );
        this.addGroundRing(
          this.overlay3dGroup,
          tower.position.x,
          tower.position.y,
          r,
          0x38bdf8,
          0.05,
          0.6,
          true,
        );
      }
    }

    // Selected enemy ring
    if (state.selection.kind === 'enemy') {
      const selEnemyId = state.selection.enemyId;
      const e = state.enemies.find((en) => en.id === selEnemyId && en.hp > 0);
      if (e) {
        this.addGroundRing(
          this.overlay3dGroup,
          e.position.x,
          e.position.y,
          Math.max(20, e.radius + 9),
          0xfb7185,
          0.9,
          0.8,
          false,
        );
      }
    }

    // Rally placement preview
    if (state.interactionMode.type === 'set_rally' && state.hoveredWorldPos) {
      const rTowerId = state.interactionMode.towerId;
      const tower = state.towers.find((t) => t.id === rTowerId);
      if (tower) {
        const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
        const resolved = this.pathSystem.resolveRallyPoint(
          tower.position,
          stats.rallyRange ?? stats.range,
          state.hoveredWorldPos,
        );
        const col = resolved.valid ? 0x22c55e : 0xef4444;
        this.addGroundRing(this.overlay3dGroup, resolved.point.x, resolved.point.y, 18, col, 0.35, 0.85, true);
        this.addGroundRing(this.overlay3dGroup, resolved.point.x, resolved.point.y, 20, col, 0.9, 0.9, false);
      }
    }

    // Consumable targeting preview
    if (state.interactionMode.type === 'use_consumable' && state.hoveredWorldPos) {
      const slot = state.inventory.quickSlots[state.interactionMode.slotIndex];
      if (slot?.itemId) {
        const cfg = CONSUMABLE_MAP[slot.itemId];
        const radius = cfg.radius ?? 100;
        let pos = state.hoveredWorldPos;
        if (slot.itemId === 'guardian_barricade') {
          const proj = this.pathSystem.projectToNearestPath(pos);
          if (proj.distanceFromQuery <= 75) pos = proj.point;
        }
        const col = new THREE.Color(cfg.color).getHex();
        this.addGroundRing(this.overlay3dGroup, pos.x, pos.y, radius, col, 0.16, 0.72, true);
        this.addGroundRing(this.overlay3dGroup, pos.x, pos.y, radius, col, 0.85, 0.82, false);
      }
    }

    // Skill targeting preview
    if (
      state.interactionMode.type === 'cast_skill' &&
      state.hoveredWorldPos &&
      state.hero &&
      state.hero.isAlive
    ) {
      const cfg = HERO_MAP[state.hero.configId];
      const skill = cfg.skills[state.interactionMode.skillSlot - 1];
      this.addGroundRing(
        this.overlay3dGroup,
        state.hero.position.x,
        state.hero.position.y,
        skill.range,
        0xfacc15,
        0.55,
        0.72,
        false,
      );
      const dx = state.hoveredWorldPos.x - state.hero.position.x;
      const dy = state.hoveredWorldPos.y - state.hero.position.y;
      const d = Math.hypot(dx, dy) || 1;
      const tx = d <= skill.range ? state.hoveredWorldPos.x : state.hero.position.x + (dx / d) * skill.range;
      const ty = d <= skill.range ? state.hoveredWorldPos.y : state.hero.position.y + (dy / d) * skill.range;
      this.addGroundRing(
        this.overlay3dGroup,
        tx,
        ty,
        skill.radius ?? 48,
        0x38bdf8,
        0.22,
        0.78,
        true,
      );
      this.addGroundRing(
        this.overlay3dGroup,
        tx,
        ty,
        skill.radius ?? 48,
        0x7dd3fc,
        0.9,
        0.86,
        false,
      );
    }

    // Hero move waypoint
    if (state.hero && state.hero.isAlive && state.hero.moveTarget) {
      this.addGroundRing(
        this.overlay3dGroup,
        state.hero.moveTarget.x,
        state.hero.moveTarget.y,
        10,
        0xfde047,
        0.85,
        0.88,
        false,
      );
    }

    // Rally flags for Barracks & Sorcerer towers
    for (const tower of state.towers) {
      if (tower.rallyPoint && (tower.type === 'barracks' || tower.specializationId === 'sorcerer')) {
        this.addGroundRing(
          this.overlay3dGroup,
          tower.rallyPoint.x,
          tower.rallyPoint.y,
          12,
          tower.specializationId === 'sorcerer' ? 0xfb923c : 0x38bdf8,
          0.65,
          0.72,
          false,
        );
      }
    }
  }

  private packAndUpdateUnits(
    state: GameState,
  ): {
    heroHud: ProjectedHudUnit | null;
    enemiesHud: Array<{ enemy: GameState['enemies'][number]; proj: ProjectedHudUnit; isBoss: boolean }>;
    soldiersHud: Array<{ soldier: GameState['soldiers'][number]; proj: ProjectedHudUnit }>;
  } {
    this.clearTempGroup(this.auraGroup);
    this.unitAtlas.beginFrame();

    let count = 0;
    let heroHud: ProjectedHudUnit | null = null;
    const enemiesHud: Array<{
      enemy: GameState['enemies'][number];
      proj: ProjectedHudUnit;
      isBoss: boolean;
    }> = [];
    const soldiersHud: Array<{
      soldier: GameState['soldiers'][number];
      proj: ProjectedHudUnit;
    }> = [];

    const pushInstance = (
      uv: NonNullable<ReturnType<DynamicUnitAtlas['allocateSlot']>>,
      worldX: number,
      worldZ: number,
      worldY: number,
      emissiveBoost: number,
      hitFlash: number,
      freezeAmt: number,
    ): void => {
      if (count >= MAX_TOTAL_ATLAS_SLOTS) return;
      this.dummy.position.set(worldX, Math.max(0.5, worldY), worldZ);
      this.dummy.rotation.set(this.cardTiltRad, 0, 0);
      this.dummy.scale.set(uv.worldSize, uv.worldSize, 1);
      this.dummy.updateMatrix();
      this.unitInstancedMesh.setMatrixAt(count, this.dummy.matrix);

      this.uvRectArray[count * 4] = uv.u0;
      this.uvRectArray[count * 4 + 1] = uv.v0;
      this.uvRectArray[count * 4 + 2] = uv.uw;
      this.uvRectArray[count * 4 + 3] = uv.vh;

      this.unitFxArray[count * 4] = emissiveBoost;
      this.unitFxArray[count * 4 + 1] = hitFlash;
      this.unitFxArray[count * 4 + 2] = freezeAmt;
      this.unitFxArray[count * 4 + 3] = 1.0;
      count++;
    };

    const time = state.elapsedTime;
    const pulse = 0.72 + Math.sin(time * 4.5) * 0.28;

    // 1. Hero (large 256x256 slot)
    if (state.hero && state.hero.isAlive) {
      const hero = state.hero;
      const isSelected = state.selection.kind === 'hero';
      const isTerrakWall = hero.configId === 'terrak' && hero.terrakWallTimer > 0;
      const hAnim = this.anim.getUnitAnim('hero', hero.position);
      const hx = isTerrakWall || hAnim.skillCastTimer <= 0 ? hero.position.x : hero.position.x + hAnim.lungeX;
      const hz = isTerrakWall || hAnim.skillCastTimer <= 0 ? hero.position.y : hero.position.y + hAnim.lungeY;

      let heroTop = 70;
      const slot = this.unitAtlas.allocateSlot(
        true,
        isTerrakWall ? 168 : 132,
        0.10,
        (ctx, ox, oy, scale) => {
          heroTop = this.canvasRenderer2d.drawHeroSpriteToAtlas(ctx, hero, state, ox, oy, scale).topOffset;
        },
      );
      if (slot) {
        pushInstance(slot, hx, hz, 0, isSelected ? 0.5 : 0.22, 0, 0);
        heroHud = { x: hx, z: hz, yOffset: 0, topOffset: heroTop };
      }

      // Real 3D ground aura ring under hero
      this.addGroundRing(
        this.auraGroup,
        hx,
        hz,
        isTerrakWall ? 125 : isSelected ? 34 : 26,
        isTerrakWall ? 0xe879f9 : isSelected ? 0xfde047 : 0x60a5fa,
        isSelected ? 0.8 : 0.36 * pulse,
        0.62,
        false,
      );
      if (isTerrakWall) {
        this.addGroundRing(this.auraGroup, hx, hz, 125, 0xa855f7, 0.1 * pulse, 0.56, true);
      }
      if (hero.bladeDanceTimer > 0) {
        this.addGroundRing(this.auraGroup, hx, hz, 34, 0xf97316, 0.38, 0.66, true);
      }
    }

    // 2. Soldiers / Barricades / Hero Clones
    for (const soldier of state.soldiers) {
      if (!soldier.isAlive) continue;
      const sAnim = this.anim.getUnitAnim(soldier.id, soldier.position);
      const sx = soldier.position.x + sAnim.lungeX;
      const sz = soldier.position.y + sAnim.lungeY;
      const isLarge = Boolean(soldier.heroCloneId);
      const worldSize = soldier.heroCloneId ? 132 : soldier.isBarricade ? 92 : soldier.isGolem ? 92 : 76;
      let sTop = 44;

      const slot = this.unitAtlas.allocateSlot(
        isLarge,
        worldSize,
        0.08,
        (ctx, ox, oy, scale) => {
          sTop = this.canvasRenderer2d.drawSoldierSpriteToAtlas(ctx, soldier, state, ox, oy, scale).topOffset;
        },
      );
      if (slot) {
        pushInstance(slot, sx, sz, 0, soldier.heroCloneId ? 0.25 : 0.08, 0, 0);
        soldiersHud.push({ soldier, proj: { x: sx, z: sz, yOffset: 0, topOffset: sTop } });
      }
      if (soldier.isBarricade) {
        this.addGroundRing(
          this.auraGroup,
          soldier.position.x,
          soldier.position.y,
          soldier.auraRadius ?? 110,
          0x60a5fa,
          0.14 * pulse,
          0.55,
          true,
        );
      }
    }

    // 3. Enemies (Bosses get large 256x256 slots; flying enemies physically elevated to y=44)
    for (const enemy of state.enemies) {
      const cfg = ENEMY_MAP[enemy.configId];
      if (!cfg) continue;
      const eAnim = this.anim.getUnitAnim(enemy.id, enemy.position);
      const isBoss = enemy.archetype === 'boss';
      const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
      const hitAmt = enemy.hitFlashTimer > 0 ? Math.min(1, enemy.hitFlashTimer / 0.12) : 0;

      const ex = enemy.position.x + eAnim.knockX + eAnim.lungeX;
      const ez = enemy.position.y + eAnim.knockY + eAnim.lungeY;
      const flyY = enemy.isFlying ? 44 + Math.sin(time * 6.5 + enemy.distanceTraveled * 0.04) * 4 : 0;
      const worldSize = isBoss ? 220 : Math.max(88, enemy.radius * 5.2);

      let eTop = isBoss ? 120 : 48;
      let resolvedBoss = isBoss;
      let auraColor: string | null = null;

      const slot = this.unitAtlas.allocateSlot(
        isBoss,
        worldSize,
        enemy.isFlying ? 0.25 : 0.06,
        (ctx, ox, oy, scale) => {
          const res = this.canvasRenderer2d.drawEnemySpriteToAtlas(ctx, enemy, time, ox, oy, scale);
          eTop = res.topOffset;
          resolvedBoss = res.isBoss;
          auraColor = res.auraColor;
        },
      );
      if (slot) {
        pushInstance(
          slot,
          ex,
          ez,
          flyY,
          resolvedBoss ? 0.32 : 0.05,
          hitAmt,
          isFrozen ? 1 : 0,
        );
        enemiesHud.push({
          enemy,
          proj: { x: ex, z: ez, yOffset: flyY, topOffset: eTop },
          isBoss: resolvedBoss,
        });
      }

      if (resolvedBoss) {
        const auraHex = auraColor ? new THREE.Color(auraColor).getHex() : 0x22d3ee;
        this.addGroundRing(this.auraGroup, ex, ez, 66, auraHex, 0.24 * pulse, 0.58, true);
        this.addGroundRing(this.auraGroup, ex, ez, 68, auraHex, 0.58 * pulse, 0.65, false);
      }
    }

    this.unitAtlas.endFrame();
    this.unitInstancedMesh.count = count;
    this.unitInstancedMesh.instanceMatrix.needsUpdate = true;
    this.uvRectAttr.needsUpdate = true;
    this.unitFxAttr.needsUpdate = true;

    return { heroHud, enemiesHud, soldiersHud };
  }

  private renderHudOverlay(
    state: GameState,
    heroHud: ProjectedHudUnit | null,
    enemiesHud: Array<{ enemy: GameState['enemies'][number]; proj: ProjectedHudUnit; isBoss: boolean }>,
    soldiersHud: Array<{ soldier: GameState['soldiers'][number]; proj: ProjectedHudUnit }>,
  ): void {
    const ctx = this.hudCtx;
    const w = this.canvasHud.width / this.hudDpr;
    const h = this.canvasHud.height / this.hudDpr;
    ctx.setTransform(this.hudDpr, 0, 0, this.hudDpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const project = (wx: number, wy: number, wz: number): { x: number; y: number } => {
      const n = this.projectWorldToNormalized(wx, wz, wy);
      return { x: n.nx * w, y: n.ny * h };
    };

    const drawBar = (cx: number, y: number, bw: number, bh: number, ratio: number, fill: string): void => {
      const clamped = Math.max(0, Math.min(1, ratio));
      ctx.fillStyle = 'rgba(15, 12, 10, 0.92)';
      ctx.fillRect(cx - bw / 2 - 1, y - 1, bw + 2, bh + 2);
      ctx.fillStyle = '#3f3f46';
      ctx.fillRect(cx - bw / 2, y, bw, bh);
      ctx.fillStyle = fill;
      ctx.fillRect(cx - bw / 2, y, bw * clamped, bh);
    };

    // Portal labels & wave warning medallions
    const wave = state.wave;
    const waitingForStart = !wave.battleStarted;
    const pulse = 1 + Math.sin(state.elapsedTime * 8) * 0.06;

    for (const portal of state.map.spawnPortals) {
      const pPos = project(portal.position.x + 18, 28, portal.position.y - 26);
      ctx.save();
      ctx.font = 'bold 11px system-ui, sans-serif';
      ctx.textAlign = 'left';
      ctx.strokeStyle = 'rgba(12, 10, 8, 0.94)';
      ctx.lineWidth = 3;
      ctx.strokeText(portal.name, pPos.x, pPos.y);
      ctx.fillStyle = '#fef3c7';
      ctx.fillText(portal.name, pPos.x, pPos.y);
      ctx.restore();

      if (state.phase === 'playing' || state.phase === 'paused') {
        const isNorth = portal.id.includes('north');
        const lane = isNorth ? wave.lanes.north : wave.lanes.south;
        if (!waitingForStart && (!lane.warningActive || !lane.preview)) continue;

        const mPos = project(portal.position.x + 54, 16, portal.position.y);
        const ratio = waitingForStart
          ? 1
          : Math.max(0, Math.min(1, lane.countdown / Math.max(1, wave.warningDuration)));
        const secs = Math.ceil(Math.max(0.1, lane.countdown));

        ctx.save();
        ctx.translate(mPos.x, mPos.y);
        ctx.scale(pulse, pulse);
        ctx.beginPath();
        ctx.arc(0, 0, 24, 0, Math.PI * 2);
        ctx.fillStyle = waitingForStart ? 'rgba(250, 204, 21, 0.34)' : 'rgba(234, 88, 12, 0.32)';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(0, 0, 19, 0, Math.PI * 2);
        ctx.fillStyle = waitingForStart ? '#991b1b' : lane.preview?.hasBoss ? '#881337' : '#7c2d12';
        ctx.fill();
        ctx.lineWidth = 2.4;
        ctx.strokeStyle = '#1c1917';
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, 0, 19, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * ratio);
        ctx.strokeStyle = waitingForStart ? '#fde047' : lane.preview?.hasBoss ? '#fb7185' : '#facc15';
        ctx.lineWidth = 3.6;
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.font = 'bold 13px system-ui, sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(!waitingForStart && lane.preview?.hasBoss ? '👑' : '💀', 0, -1);
        ctx.font = '900 9.5px system-ui, sans-serif';
        ctx.fillStyle = '#fef08a';
        ctx.fillText(waitingForStart ? 'START' : `${secs}s`, 0, 12);
        ctx.restore();

        if (waitingForStart) {
          const boxX = mPos.x + 26;
          const boxY = mPos.y - 13;
          const sideLabel = isNorth ? '북부' : '남부';
          const title = `💀 [${sideLabel}] 해골 클릭 시 전투 시작!`;
          ctx.save();
          ctx.font = 'bold 11px system-ui, sans-serif';
          const bw = Math.max(165, ctx.measureText(title).width + 18);
          ctx.fillStyle = 'rgba(20, 16, 12, 0.9)';
          ctx.strokeStyle = '#fde047';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.roundRect(boxX, boxY, bw, 26, 7);
          ctx.fill();
          ctx.stroke();
          ctx.textAlign = 'left';
          ctx.fillStyle = '#fef08a';
          ctx.fillText(title, boxX + 9, boxY + 17);
          ctx.restore();
        }
      }
    }

    // Castle HP / Lives plaque
    const exits =
      state.map.exitPoints && state.map.exitPoints.length > 0
        ? state.map.exitPoints
        : [state.map.exitPoint];
    for (const ex of exits) {
      const cx = Math.min(ex.x, state.map.width - (state.map.isCastleDefense ? 70 : 30));
      const p = project(cx, 6, ex.y + 34);
      ctx.save();
      if (state.map.isCastleDefense) {
        const hpRatio = Math.max(0, Math.min(1, state.lives / Math.max(1, state.maxLives)));
        ctx.fillStyle = 'rgba(15, 23, 42, 0.94)';
        ctx.strokeStyle = '#f472b6';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(p.x - 62, p.y - 14, 124, 28, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(p.x - 54, p.y + 4, 108, 5.5);
        ctx.fillStyle = hpRatio > 0.5 ? '#4ade80' : hpRatio > 0.25 ? '#facc15' : '#ef4444';
        ctx.fillRect(p.x - 54, p.y + 4, Math.round(108 * hpRatio), 5.5);
        ctx.fillStyle = '#fce7f3';
        ctx.font = 'bold 10.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`🏰 ${state.lives.toLocaleString()}`, p.x, p.y);
      } else {
        ctx.fillStyle = 'rgba(18, 16, 20, 0.92)';
        ctx.strokeStyle = state.map.theme === 'mechanic' ? '#38bdf8' : '#eab308';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.roundRect(p.x - 24, p.y - 10, 48, 20, 5);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#fca5a5';
        ctx.font = 'bold 11.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`♥ ${state.lives}`, p.x, p.y + 4);
      }
      ctx.restore();
    }

    // Tower badges & stun indicator
    for (const tower of state.towers) {
      const stats = getTowerStats(tower.type, tower.tier, tower.specializationId);
      const topY = tower.tier === 4 ? 105 : 80 + tower.tier * 6;
      const p = project(tower.position.x, topY, tower.position.y);
      ctx.save();
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.94)';
      ctx.lineWidth = 3.2;
      if (tower.tier < 4) {
        const stars = '★'.repeat(tower.tier);
        ctx.font = 'bold 10.5px system-ui, sans-serif';
        ctx.strokeText(stars, p.x, p.y);
        ctx.fillStyle = '#fde047';
        ctx.fillText(stars, p.x, p.y);
      } else {
        const txt = `★T4${tower.overclockLevel > 0 ? ` +${tower.overclockLevel}` : ''}`;
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.strokeText(txt, p.x, p.y);
        ctx.fillStyle = stats.accentColor;
        ctx.fillText(txt, p.x, p.y);
      }
      if (tower.stunTimer > 0) {
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.strokeText('💫기절', p.x, p.y - 13);
        ctx.fillStyle = '#fef08a';
        ctx.fillText('💫기절', p.x, p.y - 13);
      }
      ctx.restore();
    }

    // Soldier HP & lifetime bars
    for (const { soldier, proj } of soldiersHud) {
      const top = project(proj.x, proj.topOffset + 12, proj.z);
      const bw = soldier.heroCloneId ? 38 : soldier.isBarricade ? 44 : soldier.isGolem ? 34 : 26;
      const col = soldier.heroCloneId
        ? '#facc15'
        : soldier.isBarricade
          ? '#38bdf8'
          : soldier.isGolem
            ? '#fb923c'
            : soldier.isPaladin
              ? '#facc15'
              : soldier.isBarbarian
                ? '#f87171'
                : soldier.isMagicStudent
                  ? '#a78bfa'
                  : soldier.isArcherUnit
                    ? '#4ade80'
                    : '#60a5fa';
      drawBar(top.x, top.y - 8, bw, 4, soldier.hp / soldier.maxHp, col);
      if (soldier.heroCloneId && soldier.heroCloneName) {
        ctx.save();
        ctx.font = 'bold 9.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0,0,0,0.9)';
        ctx.lineWidth = 2.8;
        const tag = `Lv.${soldier.heroCloneLevel ?? 1} ${soldier.heroCloneName}`;
        ctx.strokeText(tag, top.x, top.y - 13);
        ctx.fillStyle = '#fef08a';
        ctx.fillText(tag, top.x, top.y - 13);
        ctx.restore();
      }
      if (soldier.isTemporary && soldier.remainingLifetime !== undefined && soldier.maxLifetime) {
        const foot = project(proj.x, 2, proj.z + 10);
        drawBar(foot.x, foot.y, bw, 2.5, soldier.remainingLifetime / soldier.maxLifetime, '#c4b5fd');
      }
    }

    // Enemy HP bars, Boss shields, Boss tags & status icons
    for (const { enemy, proj, isBoss } of enemiesHud) {
      const top = project(proj.x, proj.yOffset + proj.topOffset + 12, proj.z);
      const foot = project(proj.x, proj.yOffset, proj.z + 12);
      const bw = isBoss ? 98 : 28;
      const barCol =
        enemy.configId === 'abyssal_archmage' ? '#c026d3' : isBoss ? '#14b8a6' : '#ef4444';
      drawBar(top.x, top.y - 9, bw, isBoss ? 8 : 4.2, enemy.hp / enemy.maxHp, barCol);

      if ((enemy.shieldHp ?? 0) > 0) {
        drawBar(top.x, top.y - 14, bw, 3.2, Math.min(1, (enemy.shieldHp ?? 0) / (enemy.maxHp * 0.25)), '#bae6fd');
      }

      const icons: string[] = [];
      if (enemy.statusEffects.some((s) => s.type === 'freeze')) icons.push('❄️');
      if (enemy.statusEffects.some((s) => s.type === 'burn')) icons.push('🔥');
      if (enemy.statusEffects.some((s) => s.type === 'poison')) icons.push('☠️');
      if (enemy.statusEffects.some((s) => s.type === 'stun')) icons.push('💫');
      if (icons.length > 0) {
        ctx.font = '10px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(icons.join(''), top.x, top.y - (isBoss ? 18 : 13));
      }

      if (isBoss) {
        const cfg = ENEMY_MAP[enemy.configId];
        ctx.save();
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0,0,0,0.94)';
        ctx.lineWidth = 3.2;
        const bossLabel = `👑 ${cfg?.shortLabel || cfg?.name || '보스'}`;
        ctx.strokeText(bossLabel, foot.x, foot.y + 8);
        ctx.fillStyle = enemy.configId === 'abyssal_archmage' ? '#f0abfc' : '#fde047';
        ctx.fillText(bossLabel, foot.x, foot.y + 8);
        ctx.restore();
      }
    }

    // Hero HP/MP bars & level tag (or respawn timer)
    if (state.hero) {
      const hero = state.hero;
      const cfg = HERO_MAP[hero.configId];
      if (!hero.isAlive) {
        const sp = project(state.map.heroSpawnPoint.x, 8, state.map.heroSpawnPoint.y);
        ctx.save();
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 20, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(20, 16, 14, 0.82)';
        ctx.fill();
        ctx.strokeStyle = '#f87171';
        ctx.lineWidth = 2.4;
        ctx.stroke();
        ctx.fillStyle = '#fca5a5';
        ctx.font = 'bold 11px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(`부활 ${Math.ceil(hero.respawnTimer)}s`, sp.x, sp.y + 4);
        ctx.restore();
      } else if (heroHud) {
        const top = project(heroHud.x, heroHud.topOffset + 22, heroHud.z);
        const foot = project(heroHud.x, 2, heroHud.z + 18);
        drawBar(top.x, top.y - 14, 46, 4.6, hero.hp / hero.maxHp, '#facc15');
        drawBar(top.x, top.y - 8, 46, 3.2, hero.maxMp > 0 ? hero.mp / hero.maxMp : 0, '#a855f7');
        ctx.save();
        ctx.font = 'bold 10.5px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.strokeStyle = 'rgba(0,0,0,0.9)';
        ctx.lineWidth = 3;
        const shortName = cfg.name.split(' ')[0];
        const tag = hero.level >= 10 ? `★Lv.${hero.level} ${shortName}` : `Lv.${hero.level} ${shortName}`;
        ctx.strokeText(tag, foot.x, foot.y + 4);
        ctx.fillStyle = hero.level >= 10 ? '#fde047' : '#fef3c7';
        ctx.fillText(tag, foot.x, foot.y + 4);
        ctx.restore();
      }
    }

    // Floating damage numbers (projected cleanly, zero bloom blur!)
    for (const ft of state.floatingTexts) {
      const t = ft.elapsed / Math.max(0.01, ft.duration);
      const alpha = Math.max(0, 1 - Math.pow(t, 1.5));
      const baseSize = ft.fontSize ?? 12;
      const pop = ft.scalePop && t < 0.2 ? 1 + (1 - t / 0.2) * 0.35 : 1;
      const finalSize = Math.round(baseSize * pop);
      const p = project(ft.position.x, 36 + t * 24, ft.position.y);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `900 ${finalSize}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(18, 14, 10, 0.94)';
      ctx.lineWidth = finalSize >= 15 ? 4.2 : 3.0;
      ctx.strokeText(ft.text, p.x, p.y);
      ctx.fillStyle = ft.color;
      ctx.fillText(ft.text, p.x, p.y);
      ctx.restore();
    }

    // Boss Spawn Vignette (unshaken)
    if (state.bossAlertTimer > 0) {
      const t = state.bossAlertTimer / 2.6;
      const fade = t > 0.82 ? (1 - t) / 0.18 : Math.min(1, t / 0.35);
      const vPulse = 0.72 + Math.sin(state.elapsedTime * 11) * 0.28;
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.5, h * 0.25, w * 0.5, h * 0.5, w * 0.62);
      grad.addColorStop(0, `rgba(10, 4, 8, ${0.12 * fade})`);
      grad.addColorStop(0.65, `rgba(127, 29, 29, ${0.24 * fade * vPulse})`);
      grad.addColorStop(1, `rgba(153, 27, 27, ${0.58 * fade * vPulse})`);
      ctx.save();
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);
      if (state.bossAlertName) {
        ctx.globalAlpha = fade;
        const barW = Math.min(480, w - 40);
        const bx = (w - barW) * 0.5;
        ctx.fillStyle = 'rgba(24, 8, 12, 0.88)';
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.roundRect(bx, 64, barW, 50, 10);
        ctx.fill();
        ctx.stroke();
        ctx.textAlign = 'center';
        ctx.fillStyle = '#fca5a5';
        ctx.font = '800 11.5px system-ui, sans-serif';
        ctx.fillText('⚠️ WARNING — GIANT BOSS APPROACHING ⚠️', w * 0.5, 83);
        ctx.fillStyle = '#fef08a';
        ctx.font = '900 18px system-ui, sans-serif';
        ctx.fillText(state.bossAlertName, w * 0.5, 106);
      }
      ctx.restore();
    }

    // Active targeting / rally mode banner
    let banner: string | null = null;
    if (state.interactionMode.type === 'set_rally') {
      banner = '🚩 집결지 설정 모드 — 사거리 안의 길목을 좌클릭하세요 (우클릭 취소)';
    } else if (state.interactionMode.type === 'cast_skill' && state.hero) {
      const sk = HERO_MAP[state.hero.configId].skills[state.interactionMode.skillSlot - 1];
      banner = `⚡ 영웅 스킬 [${sk.name}] 조준 중 — 목표 지점을 좌클릭하세요 (우클릭 / ESC 취소)`;
    } else if (state.interactionMode.type === 'use_consumable') {
      const slot = state.inventory.quickSlots[state.interactionMode.slotIndex];
      const itemName = slot?.itemId ? CONSUMABLE_MAP[slot.itemId].name : '소모품';
      banner = `🎯 [${itemName}] 위치 지정 모드 — 목표 지점을 좌클릭하세요 (우클릭 / ESC 취소)`;
    } else if (state.interactionMode.type === 'move_hero') {
      banner = '🧭 영웅 선택됨 — 도로(길) 위를 좌클릭 또는 우클릭하여 영웅 이동';
    }
    if (banner) {
      const bw = Math.min(540, w - 32);
      const bx = (w - bw) * 0.5;
      ctx.save();
      ctx.fillStyle = 'rgba(30, 22, 16, 0.9)';
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(bx, 56, bw, 32, 9);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#fef3c7';
      ctx.font = 'bold 12px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(banner, w * 0.5, 76);
      ctx.restore();
    }
  }

  render(state: GameState, realDt: number): void {
    const safeDt = Math.max(0.001, Math.min(0.1, realDt));
    const instFps = 1 / safeDt;
    this.smoothFps += (instFps - this.smoothFps) * 0.08;

    this.ensureTerrain(state);

    // Subtle living pulse on lava / cyber / necro / abyssal emissive veins
    if (this.terrainMat) {
      const p = this.activePreset;
      this.terrainMat.emissiveIntensity =
        p.emissiveIntensity * (0.85 + Math.sin(state.elapsedTime * p.emissivePulseSpeed) * 0.22);
    }

    this.syncTowers(state);
    this.renderOverlays3d(state);
    const hudUnits = this.packAndUpdateUnits(state);
    this.vfxLayer.update(state, this.vfx, this.activePreset, safeDt);

    this.composer.render();
    this.renderHudOverlay(state, hudUnits.heroHud, hudUnits.enemiesHud, hudUnits.soldiersHud);
  }

  /**
   * Exact raycast intersection with the flat y = 0 ground plane.
   */
  screenToWorld(
    clientX: number,
    clientY: number,
    cachedRect?: { left: number; top: number; width: number; height: number } | null,
  ): Vec2 {
    const rect =
      cachedRect && cachedRect.width > 0 && cachedRect.height > 0
        ? cachedRect
        : this.canvas3d.getBoundingClientRect();
    this.tmpNdc.set(
      ((clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1,
      -(((clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1),
    );
    this.raycaster.setFromCamera(this.tmpNdc, this.camera);
    const hit = this.raycaster.ray.intersectPlane(this.groundPlane, this.tmpHit);
    if (!hit) {
      return { x: this.mapWidth * 0.5, y: this.mapHeight * 0.5 };
    }
    return {
      x: Math.max(0, Math.min(this.mapWidth, hit.x)),
      y: Math.max(0, Math.min(this.mapHeight, hit.z)),
    };
  }

  projectWorldToNormalized(
    worldX: number,
    worldZ: number,
    heightY = 0,
  ): { nx: number; ny: number } {
    this.tmpProj.set(worldX, heightY, worldZ).project(this.camera);
    return {
      nx: (this.tmpProj.x + 1) * 0.5,
      ny: (1 - this.tmpProj.y) * 0.5,
    };
  }

  dispose(): void {
    this.vfxLayer.dispose();
    this.unitAtlas.dispose();
    this.unitMaterials.dispose();
    this.terrainPbr?.dispose();
    this.terrainMesh?.geometry.dispose();
    this.terrainMat?.dispose();
    this.skirtMesh?.geometry.dispose();
    (this.skirtMesh?.material as THREE.Material | undefined)?.dispose();
    this.plinthGeo.dispose();
    this.towerCardGeo.dispose();
    this.ringGeo.dispose();
    this.discGeo.dispose();
    this.renderTarget.dispose();
    this.composer.dispose();
    this.renderer.dispose();
  }
}
