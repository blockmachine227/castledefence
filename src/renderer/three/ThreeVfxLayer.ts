import * as THREE from 'three';
import type { GameState, GroundZone, Projectile, Vec2 } from '../../types';
import type { VFXSystem } from '../VFXSystem';
import type { ThemeLightingPreset } from './MapThemeLighting';

const MAX_POINT_LIGHTS = 12;
const MAX_PARTICLES = 2500;
const MAX_PROJ = 180;

interface LightCandidate {
  priority: number;
  x: number;
  y: number;
  z: number;
  color: number;
  intensity: number;
  distance: number;
}

interface AmbientParticle {
  x: number;
  y: number;
  z: number;
  speedY: number;
  driftX: number;
  phase: number;
  size: number;
  color: THREE.Color;
}

function parseColorSafe(hex: string | undefined, fallback: number): THREE.Color {
  try {
    return new THREE.Color(hex ?? fallback);
  } catch {
    return new THREE.Color(fallback);
  }
}

function createGroundZoneShaderMaterial(kind: GroundZone['kind']): THREE.ShaderMaterial {
  let colorA = new THREE.Color(0xf97316);
  let colorB = new THREE.Color(0xfef08a);
  let style = 0; // 0=lava, 1=arcane/vortex, 2=nature/vines, 3=rain/frost, 4=hellgate
  switch (kind) {
    case 'magma_zone':
    case 'napalm_zone':
      colorA = new THREE.Color(0xdc2626);
      colorB = new THREE.Color(0xfbbf24);
      style = 0;
      break;
    case 'nuke_zone':
      colorA = new THREE.Color(0xef4444);
      colorB = new THREE.Color(0xfff7ed);
      style = 0;
      break;
    case 'hellgate_zone':
      colorA = new THREE.Color(0x7c2d12);
      colorB = new THREE.Color(0xf97316);
      style = 4;
      break;
    case 'alchemy_zone':
      colorA = new THREE.Color(0x65a30d);
      colorB = new THREE.Color(0xd9f99d);
      style = 1;
      break;
    case 'crystal_zone':
      colorA = new THREE.Color(0x0284c7);
      colorB = new THREE.Color(0xbae6fd);
      style = 3;
      break;
    case 'gravity_well_zone':
      colorA = new THREE.Color(0x4c1d95);
      colorB = new THREE.Color(0xc084fc);
      style = 1;
      break;
    case 'shadow_bind_zone':
      colorA = new THREE.Color(0x312e81);
      colorB = new THREE.Color(0x818cf8);
      style = 4;
      break;
    case 'vines':
    case 'bramble_wall':
    case 'carnivorous_bloom':
      colorA = new THREE.Color(0x15803d);
      colorB = new THREE.Color(0x86efac);
      style = 2;
      break;
    case 'terrak_wall_zone':
      colorA = new THREE.Color(0x6b21a8);
      colorB = new THREE.Color(0xf0abfc);
      style = 4;
      break;
    case 'arrow_rain':
      colorA = new THREE.Color(0x16a34a);
      colorB = new THREE.Color(0xfde047);
      style = 3;
      break;
  }

  return new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    blending: kind === 'vines' ? THREE.NormalBlending : THREE.AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uOpacity: { value: 1 },
      uColorA: { value: colorA },
      uColorB: { value: colorB },
      uStyle: { value: style },
    },
    vertexShader: `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uOpacity;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uStyle;
      varying vec2 vUv;

      void main() {
        vec2 p = vUv * 2.0 - 1.0;
        float r = length(p);
        if (r > 1.0) discard;
        float a = atan(p.y, p.x);

        float edgeFade = smoothstep(1.0, 0.72, r);
        float ring = smoothstep(0.08, 0.0, abs(r - 0.86));
        float pattern = 0.0;

        if (uStyle < 0.5) {
          // Swirling lava cracks
          float swirl = sin(a * 5.0 + r * 8.0 - uTime * 3.0) * 0.5 + 0.5;
          float pulse = sin(r * 11.0 - uTime * 4.5) * 0.5 + 0.5;
          pattern = 0.35 + 0.65 * swirl * pulse;
        } else if (uStyle < 1.5) {
          // Vortex spirals
          float spir = sin(a * 4.0 + r * 12.0 - uTime * 5.0) * 0.5 + 0.5;
          pattern = 0.25 + 0.75 * spir * (1.0 - r * 0.5);
        } else if (uStyle < 2.5) {
          // Organic thorny vines
          float vine = sin(a * 7.0 + sin(r * 9.0 + uTime * 2.2) * 1.4) * 0.5 + 0.5;
          pattern = 0.3 + 0.6 * vine;
        } else if (uStyle < 3.5) {
          // Crystalline / rain shimmer
          float glint = sin(p.x * 18.0 + uTime * 6.0) * sin(p.y * 18.0 - uTime * 5.0);
          pattern = 0.28 + 0.55 * max(0.0, glint);
        } else {
          // Arcane rune circle
          float runes = smoothstep(0.55, 0.85, sin(a * 8.0 + uTime * 2.5) * cos(r * 16.0));
          float inner = smoothstep(0.06, 0.0, abs(r - 0.52));
          pattern = 0.25 + 0.7 * max(runes, inner);
        }

        vec3 col = mix(uColorA, uColorB, clamp(pattern * 0.85 + ring * 0.5, 0.0, 1.0));
        float alpha = (edgeFade * (0.28 + pattern * 0.36) + ring * 0.52) * uOpacity;
        gl_FragColor = vec4(col * (1.05 + ring * 0.8), alpha);
      }
    `,
  });
}

function createSoftParticleTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.32, 'rgba(255,255,255,0.85)');
  g.addColorStop(0.7, 'rgba(255,255,255,0.22)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

/**
 * GPU-accelerated 3D VFX pipeline tuned for MacBook Air M1 (fanless, 16GB RAM):
 * - 12 pooled shadowless PointLights for real-time combat illumination
 * - Instanced glowing 3D projectiles + ground danger telegraphs
 * - Animated procedural shader ground zones
 * - 3D shockwave tori, lightning/energy beams, meteors, Tsar Bomba vertical drop & plasma dome
 * - Unified GPU particle buffer capped at 2,500 particles (combat + theme weather)
 * - ZERO screen shake
 */
export class ThreeVfxLayer {
  readonly group = new THREE.Group();

  private readonly lights: THREE.PointLight[] = [];
  private readonly fxGroup = new THREE.Group();
  private readonly zoneMeshes = new Map<string, THREE.Mesh>();
  private readonly zoneMaterials = new Map<GroundZone['kind'], THREE.ShaderMaterial>();
  private readonly decalGroup = new THREE.Group();
  private readonly telegraphGroup = new THREE.Group();

  private readonly projOrbMesh: THREE.InstancedMesh;
  private readonly projStreakMesh: THREE.InstancedMesh;
  private readonly projMat: THREE.MeshBasicMaterial;
  private readonly streakMat: THREE.MeshBasicMaterial;

  private readonly particlePositions = new Float32Array(MAX_PARTICLES * 3);
  private readonly particleColors = new Float32Array(MAX_PARTICLES * 3);
  private readonly particleSizes = new Float32Array(MAX_PARTICLES);
  private readonly particleGeo: THREE.BufferGeometry;
  private readonly particleMat: THREE.ShaderMaterial;
  private readonly particlePoints: THREE.Points;
  private readonly particleTex: THREE.CanvasTexture;

  private readonly tsarImgTex: THREE.Texture;
  private readonly ringGeo = new THREE.RingGeometry(0.84, 1.0, 32);
  private readonly discGeo = new THREE.PlaneGeometry(2, 2);
  private readonly sphereGeo = new THREE.SphereGeometry(1, 14, 10);
  private readonly cylGeo = new THREE.CylinderGeometry(1, 1, 1, 10, 1, true);
  private readonly bombGeo = new THREE.PlaneGeometry(34, 48);

  private ambientParticles: AmbientParticle[] = [];
  private activeThemeKey = '';
  private dummy = new THREE.Object3D();
  private tmpColor = new THREE.Color();
  private tmpVecA = new THREE.Vector3();
  private tmpVecB = new THREE.Vector3();
  private tmpDir = new THREE.Vector3();
  private upAxis = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Scene) {
    scene.add(this.group);
    this.ringGeo.rotateX(-Math.PI / 2);
    this.discGeo.rotateX(-Math.PI / 2);

    // 12 pooled shadowless PointLights for dynamic combat illumination (decay=0 for pixel-scale world units)
    for (let i = 0; i < MAX_POINT_LIGHTS; i++) {
      const pl = new THREE.PointLight(0xffffff, 0, 260, 0);
      pl.castShadow = false;
      this.lights.push(pl);
      this.group.add(pl);
    }

    this.group.add(this.decalGroup);
    this.group.add(this.telegraphGroup);
    this.group.add(this.fxGroup);

    // Instanced glowing projectiles (HDR colors > 1.0 trigger UnrealBloomPass)
    this.projMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
      transparent: true,
      opacity: 0.96,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    this.streakMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      toneMapped: false,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const orbGeo = new THREE.SphereGeometry(1, 8, 6);
    this.projOrbMesh = new THREE.InstancedMesh(orbGeo, this.projMat, MAX_PROJ);
    this.projOrbMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.projOrbMesh.frustumCulled = false;
    this.projOrbMesh.count = 0;
    this.group.add(this.projOrbMesh);

    const streakGeo = new THREE.BoxGeometry(1, 1, 1);
    this.projStreakMesh = new THREE.InstancedMesh(streakGeo, this.streakMat, MAX_PROJ);
    this.projStreakMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.projStreakMesh.frustumCulled = false;
    this.projStreakMesh.count = 0;
    this.group.add(this.projStreakMesh);

    // Unified GPU particle system (combat + ambient theme weather)
    this.particleTex = createSoftParticleTexture();
    this.particleGeo = new THREE.BufferGeometry();
    this.particleGeo.setAttribute(
      'position',
      new THREE.BufferAttribute(this.particlePositions, 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.particleGeo.setAttribute(
      'aColor',
      new THREE.BufferAttribute(this.particleColors, 3).setUsage(THREE.DynamicDrawUsage),
    );
    this.particleGeo.setAttribute(
      'aSize',
      new THREE.BufferAttribute(this.particleSizes, 1).setUsage(THREE.DynamicDrawUsage),
    );
    this.particleMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      toneMapped: false,
      uniforms: {
        uTex: { value: this.particleTex },
        uPixelScale: { value: 420.0 },
      },
      vertexShader: `
        attribute vec3 aColor;
        attribute float aSize;
        varying vec3 vColor;
        uniform float uPixelScale;
        void main() {
          vColor = aColor;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = clamp(aSize * uPixelScale / max(1.0, -mvPos.z), 1.5, 48.0);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform sampler2D uTex;
        varying vec3 vColor;
        void main() {
          vec4 t = texture2D(uTex, gl_PointCoord);
          if (t.a < 0.04) discard;
          gl_FragColor = vec4(vColor * t.a, t.a);
        }
      `,
    });
    this.particlePoints = new THREE.Points(this.particleGeo, this.particleMat);
    this.particlePoints.frustumCulled = false;
    this.group.add(this.particlePoints);

    const loader = new THREE.TextureLoader();
    this.tsarImgTex = loader.load('assets/vfx/tsar_bomba_bomb.png');
    this.tsarImgTex.colorSpace = THREE.SRGBColorSpace;
  }

  private ensureAmbientParticles(mapW: number, mapH: number, themeKey: string, preset: ThemeLightingPreset): void {
    if (this.activeThemeKey === themeKey && this.ambientParticles.length > 0) return;
    this.activeThemeKey = themeKey;
    this.ambientParticles = [];
    const cfg = preset.ambientParticle;
    const cA = new THREE.Color(cfg.colorA);
    const cB = new THREE.Color(cfg.colorB);
    for (let i = 0; i < cfg.count; i++) {
      this.ambientParticles.push({
        x: Math.random() * (mapW + 240) - 120,
        y: 8 + Math.random() * 190,
        z: Math.random() * (mapH + 220) - 110,
        speedY: cfg.speedY * (0.65 + Math.random() * 0.7),
        driftX: cfg.driftX * (0.5 + Math.random() * 1.0),
        phase: Math.random() * Math.PI * 2,
        size: cfg.size * (0.65 + Math.random() * 0.75),
        color: i % 2 === 0 ? cA.clone() : cB.clone(),
      });
    }
  }

  private clearTempGroup(g: THREE.Group): void {
    while (g.children.length > 0) {
      const child = g.children.pop()!;
      const mesh = child as THREE.Mesh | THREE.Line;
      if (mesh.material && !Array.isArray(mesh.material)) {
        const mat = mesh.material as THREE.Material;
        if (mat.userData?.temp) mat.dispose();
      }
      if (mesh.geometry && mesh.geometry.userData?.temp) {
        mesh.geometry.dispose();
      }
    }
  }

  private getProjectileHeight(p: Projectile): number {
    if (p.kind === 'missile') {
      // Match Big Bertha vertical rise-then-dive anti-air trajectory in 3D space
      const t = Math.max(0, Math.min(1, p.progress));
      return t < 0.35 ? 18 + (t / 0.35) * 140 : 158 - ((t - 0.35) / 0.65) * 114;
    }
    if (p.kind === 'nuke_missile') {
      const t = Math.max(0, Math.min(1, p.progress));
      return 18 + Math.sin(t * Math.PI) * 240;
    }
    if (p.kind === 'beam' || p.kind === 'lightning') {
      return 28;
    }
    const baseArc = Math.max(10, p.arcHeight || 0);
    return 14 + Math.sin(Math.max(0, Math.min(1, p.progress)) * Math.PI) * baseArc * 1.15;
  }

  update(
    state: GameState,
    vfx: VFXSystem,
    preset: ThemeLightingPreset,
    realDt: number,
  ): void {
    const tNow = state.elapsedTime;
    const dt = Math.min(0.05, Math.max(0.001, realDt));
    const lightCandidates: LightCandidate[] = [];

    // 1. Sync ambient portal & exit lights (low priority baseline)
    for (const portal of state.map.spawnPortals) {
      lightCandidates.push({
        priority: 12,
        x: portal.position.x,
        y: 36,
        z: portal.position.y,
        color: preset.portalGlowHex,
        intensity: 1.5 + Math.sin(tNow * 3.5) * 0.4,
        distance: 240,
      });
    }
    const exits =
      state.map.exitPoints && state.map.exitPoints.length > 0
        ? state.map.exitPoints
        : [state.map.exitPoint];
    for (const ex of exits) {
      lightCandidates.push({
        priority: 15,
        x: ex.x,
        y: 44,
        z: ex.y,
        color: preset.exitGlowHex,
        intensity: 1.8 + Math.sin(tNow * 2.8) * 0.35,
        distance: 260,
      });
    }

    // Hero warm/arcane aura light
    if (state.hero && state.hero.isAlive) {
      lightCandidates.push({
        priority: 30,
        x: state.hero.position.x,
        y: 38,
        z: state.hero.position.y,
        color:
          state.hero.configId === 'ignis'
            ? 0xc084fc
            : state.hero.configId === 'vulcan'
              ? 0xf97316
              : state.hero.configId === 'thor'
                ? 0x38bdf8
                : state.hero.configId === 'mordred'
                  ? 0xf43f5e
                  : 0xfde047,
        intensity: state.hero.bladeDanceTimer > 0 ? 3.2 : 1.7,
        distance: 220,
      });
    }

    // 2. Ground Zones (procedural shader discs / walls)
    const activeZoneIds = new Set<string>();
    for (const zone of state.zones) {
      activeZoneIds.add(zone.id);
      let mesh = this.zoneMeshes.get(zone.id);
      if (!mesh) {
        let mat = this.zoneMaterials.get(zone.kind);
        if (!mat) {
          mat = createGroundZoneShaderMaterial(zone.kind);
          this.zoneMaterials.set(zone.kind, mat);
        }
        mesh = new THREE.Mesh(this.discGeo, mat.clone());
        mesh.position.y = 0.9;
        this.zoneMeshes.set(zone.id, mesh);
        this.group.add(mesh);
      }

      const zMat = mesh.material as THREE.ShaderMaterial;
      zMat.uniforms.uTime.value = tNow;
      const lifeRatio = Math.max(0, Math.min(1, zone.remaining / Math.max(0.1, zone.duration)));
      zMat.uniforms.uOpacity.value = Math.min(1, lifeRatio * 2.5);

      if (zone.wallStart && zone.wallEnd) {
        const mx = (zone.wallStart.x + zone.wallEnd.x) * 0.5;
        const my = (zone.wallStart.y + zone.wallEnd.y) * 0.5;
        const len = Math.hypot(zone.wallEnd.x - zone.wallStart.x, zone.wallEnd.y - zone.wallStart.y);
        const thick = (zone.wallHalfThickness ?? 18) * 2;
        const ang = Math.atan2(zone.wallEnd.y - zone.wallStart.y, zone.wallEnd.x - zone.wallStart.x);
        mesh.position.set(mx, 1.0, my);
        mesh.rotation.set(0, -ang, 0);
        mesh.scale.set(Math.max(12, len * 0.5), 1, Math.max(10, thick * 0.5));
      } else {
        const r =
          zone.startRadius !== undefined && zone.endRadius !== undefined
            ? zone.endRadius + (zone.startRadius - zone.endRadius) * lifeRatio
            : zone.radius;
        mesh.position.set(zone.position.x, 0.9, zone.position.y);
        mesh.rotation.set(0, 0, 0);
        mesh.scale.set(Math.max(8, r), 1, Math.max(8, r));
      }

      if (
        zone.kind === 'magma_zone' ||
        zone.kind === 'napalm_zone' ||
        zone.kind === 'nuke_zone' ||
        zone.kind === 'hellgate_zone' ||
        zone.kind === 'gravity_well_zone' ||
        zone.kind === 'crystal_zone'
      ) {
        lightCandidates.push({
          priority: 52,
          x: zone.position.x,
          y: 26,
          z: zone.position.y,
          color:
            zone.kind === 'crystal_zone'
              ? 0x38bdf8
              : zone.kind === 'gravity_well_zone'
                ? 0xa855f7
                : zone.kind === 'nuke_zone'
                  ? 0xfef08a
                  : 0xf97316,
          intensity: zone.kind === 'nuke_zone' ? 4.2 : 2.6,
          distance: Math.max(200, zone.radius * 2.4),
        });
      }
    }
    for (const [id, mesh] of this.zoneMeshes) {
      if (!activeZoneIds.has(id)) {
        this.group.remove(mesh);
        (mesh.material as THREE.Material).dispose();
        this.zoneMeshes.delete(id);
      }
    }

    // 3. Persistent Scorch Decals (craters / battle marks)
    this.clearTempGroup(this.decalGroup);
    const decals = vfx.getDecals();
    for (let i = Math.max(0, decals.length - 28); i < decals.length; i++) {
      const d = decals[i];
      const alpha = Math.max(0, 1 - d.elapsed / Math.max(0.1, d.duration)) * 0.45;
      const mat = new THREE.MeshBasicMaterial({
        color: d.kind === 'battle_mark' ? parseColorSafe(d.color, 0x1c1917) : 0x140d0a,
        transparent: true,
        opacity: alpha,
        depthWrite: false,
      });
      mat.userData.temp = true;
      const m = new THREE.Mesh(this.discGeo, mat);
      m.position.set(d.position.x, 0.45, d.position.y);
      m.scale.set(d.radius * 0.55, 1, d.radius * 0.55);
      this.decalGroup.add(m);
    }

    // 4. Instanced Projectiles & Artillery Ground Danger Telegraphs
    this.clearTempGroup(this.telegraphGroup);
    let pCount = 0;
    let sCount = 0;
    const projList = state.projectiles;
    for (let i = 0; i < projList.length && pCount < MAX_PROJ; i++) {
      const p = projList[i];
      const pos = p.visualPosition ?? p.position;
      const py = this.getProjectileHeight(p);
      const col = parseColorSafe(p.color, 0xfef08a);

      // Boost HDR brightness (>1.0) so projectiles glow with authentic bloom
      const boost =
        p.kind === 'shell' ||
        p.kind === 'nuke_missile' ||
        p.kind === 'inferno_shot' ||
        p.kind === 'chrono_orb' ||
        p.kind === 'lightning' ||
        p.kind === 'beam' ||
        p.kind === 'hero_shot'
          ? 2.1
          : 1.45;
      this.tmpColor.copy(col).multiplyScalar(boost);

      const scaleBase = (p.sizeScale ?? 1) * (
        p.kind === 'nuke_missile'
          ? 9.5
          : p.kind === 'boulder'
            ? 8.5
            : p.kind === 'shell'
              ? 6.2
              : p.kind === 'missile' || p.kind === 'inferno_shot' || p.kind === 'chrono_orb'
                ? 5.6
                : p.kind === 'hero_shot'
                  ? 4.8
                  : 3.6
      );

      this.dummy.position.set(pos.x, py, pos.y);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(scaleBase);
      this.dummy.updateMatrix();
      this.projOrbMesh.setMatrixAt(pCount, this.dummy.matrix);
      this.projOrbMesh.setColorAt(pCount, this.tmpColor);
      pCount++;

      // Glowing streak tail aligned along velocity/trail
      const prev = p.trail.length >= 2 ? p.trail[p.trail.length - 2] : p.origin;
      const dx = pos.x - prev.x;
      const dz = pos.y - prev.y;
      const len = Math.hypot(dx, dz);
      if (len > 1 && sCount < MAX_PROJ) {
        const ang = Math.atan2(dz, dx);
        const streakLen = Math.min(48, Math.max(10, len * 1.5));
        this.dummy.position.set(pos.x - (dx / len) * streakLen * 0.45, py, pos.y - (dz / len) * streakLen * 0.45);
        this.dummy.rotation.set(0, -ang, 0);
        this.dummy.scale.set(streakLen, scaleBase * 0.48, scaleBase * 0.48);
        this.dummy.updateMatrix();
        this.projStreakMesh.setMatrixAt(sCount, this.dummy.matrix);
        this.projStreakMesh.setColorAt(sCount, this.tmpColor);
        sCount++;
      }

      // Artillery landing danger telegraph ring
      if ((p.kind === 'shell' || p.kind === 'nuke_missile') && p.splashRadius > 0) {
        const ringMat = new THREE.MeshBasicMaterial({
          color: 0xff4444,
          transparent: true,
          opacity: 0.45 + Math.sin(tNow * 18) * 0.2,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        });
        ringMat.userData.temp = true;
        const rMesh = new THREE.Mesh(this.ringGeo, ringMat);
        rMesh.position.set(p.targetPos.x, 0.8, p.targetPos.y);
        rMesh.scale.setScalar(p.splashRadius);
        this.telegraphGroup.add(rMesh);

        const innerR = Math.max(4, p.splashRadius * (1 - p.progress));
        const innerMat = new THREE.MeshBasicMaterial({
          color: 0xfecaca,
          transparent: true,
          opacity: 0.65,
          side: THREE.DoubleSide,
          depthWrite: false,
          toneMapped: false,
        });
        innerMat.userData.temp = true;
        const iMesh = new THREE.Mesh(this.ringGeo, innerMat);
        iMesh.position.set(p.targetPos.x, 0.85, p.targetPos.y);
        iMesh.scale.setScalar(innerR);
        this.telegraphGroup.add(iMesh);
      }

      // High-value projectile dynamic illumination
      if (
        p.kind === 'nuke_missile' ||
        p.kind === 'inferno_shot' ||
        p.kind === 'shell' ||
        p.kind === 'missile' ||
        p.kind === 'chrono_orb' ||
        p.kind === 'lightning' ||
        p.kind === 'hero_shot'
      ) {
        lightCandidates.push({
          priority: p.kind === 'nuke_missile' ? 95 : 44,
          x: pos.x,
          y: Math.max(20, py),
          z: pos.y,
          color: col.getHex(),
          intensity: p.kind === 'nuke_missile' ? 4.8 : p.kind === 'inferno_shot' ? 2.6 : 1.9,
          distance: p.kind === 'nuke_missile' ? 360 : 200,
        });
      }
    }
    this.projOrbMesh.count = pCount;
    this.projOrbMesh.instanceMatrix.needsUpdate = true;
    if (this.projOrbMesh.instanceColor) this.projOrbMesh.instanceColor.needsUpdate = true;
    this.projStreakMesh.count = sCount;
    this.projStreakMesh.instanceMatrix.needsUpdate = true;
    if (this.projStreakMesh.instanceColor) this.projStreakMesh.instanceColor.needsUpdate = true;

    // 5. 3D Visual Effects (state.effects + VFXSystem slash arcs & meteors)
    this.clearTempGroup(this.fxGroup);
    for (const fx of state.effects) {
      const p = Math.max(0, Math.min(1, fx.elapsed / Math.max(0.01, fx.duration)));
      const inv = 1 - p;
      const baseCol = parseColorSafe(fx.color, 0xfef08a);
      const hdrCol = baseCol.clone().multiplyScalar(2.0);

      if (
        fx.kind === 'tsar_bomba_blast' ||
        fx.kind === 'nuke_explosion' ||
        fx.kind === 'supernova_meteor'
      ) {
        const isTsar = fx.kind === 'tsar_bomba_blast';
        // Vertical bomb drop phase for Tsar Bomba
        if (isTsar && p < 0.22) {
          const dropT = p / 0.22;
          const by = (1 - dropT * dropT) * 320 + 24;
          const bMat = new THREE.MeshBasicMaterial({
            map: this.tsarImgTex,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
          });
          bMat.userData.temp = true;
          const bMesh = new THREE.Mesh(this.bombGeo, bMat);
          bMesh.position.set(fx.position.x, by, fx.position.y);
          bMesh.rotation.x = -0.35;
          this.fxGroup.add(bMesh);
        } else {
          const bp = isTsar ? (p - 0.22) / 0.78 : p;
          const domeR = Math.max(24, fx.radius * (0.28 + Math.pow(bp, 0.45) * 0.92));
          const fade = Math.max(0, 1 - Math.pow(bp, 1.35));
          const domeMat = new THREE.MeshBasicMaterial({
            color: new THREE.Color(isTsar ? 0xffaa44 : 0xff7722).multiplyScalar(2.4),
            transparent: true,
            opacity: fade * 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          });
          domeMat.userData.temp = true;
          const dome = new THREE.Mesh(this.sphereGeo, domeMat);
          dome.position.set(fx.position.x, domeR * 0.42, fx.position.y);
          dome.scale.set(domeR * 0.85, domeR * (isTsar ? 1.15 : 0.72), domeR * 0.85);
          this.fxGroup.add(dome);

          // Expanding shockwave ring
          const rMat = new THREE.MeshBasicMaterial({
            color: new THREE.Color(0xfff3c4).multiplyScalar(2.6),
            transparent: true,
            opacity: fade * 0.9,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            depthWrite: false,
            toneMapped: false,
          });
          rMat.userData.temp = true;
          const ring = new THREE.Mesh(this.ringGeo, rMat);
          ring.position.set(fx.position.x, 2.2, fx.position.y);
          ring.scale.setScalar(fx.radius * (0.25 + bp * 1.15));
          this.fxGroup.add(ring);

          lightCandidates.push({
            priority: 100,
            x: fx.position.x,
            y: 95,
            z: fx.position.y,
            color: 0xffd27a,
            intensity: 6.5 * fade,
            distance: Math.max(480, fx.radius * 3.2),
          });
        }
        continue;
      }

      if (
        fx.kind === 'lightning_chain' ||
        fx.kind === 'line_beam' ||
        fx.kind === 'kamehameha_beam' ||
        fx.kind === 'sky_lightning'
      ) {
        const pts: Vec2[] =
          fx.points && fx.points.length >= 2
            ? fx.points
            : fx.sourcePos && fx.endPosition
              ? [fx.sourcePos, fx.endPosition]
              : fx.endPosition
                ? [fx.position, fx.endPosition]
                : fx.kind === 'sky_lightning'
                  ? [
                      { x: fx.position.x, y: fx.position.y },
                      { x: fx.position.x, y: fx.position.y },
                    ]
                  : [];

        if (fx.kind === 'sky_lightning') {
          const beamMat = new THREE.MeshBasicMaterial({
            color: hdrCol,
            transparent: true,
            opacity: inv,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            toneMapped: false,
          });
          beamMat.userData.temp = true;
          const bMesh = new THREE.Mesh(this.cylGeo, beamMat);
          bMesh.position.set(fx.position.x, 145, fx.position.y);
          bMesh.scale.set(6.5 * inv + 1.5, 290, 6.5 * inv + 1.5);
          this.fxGroup.add(bMesh);
          lightCandidates.push({
            priority: 85,
            x: fx.position.x,
            y: 60,
            z: fx.position.y,
            color: baseCol.getHex(),
            intensity: 4.5 * inv,
            distance: 320,
          });
        } else {
          for (let j = 0; j < pts.length - 1; j++) {
            this.tmpVecA.set(pts[j].x, 26, pts[j].y);
            this.tmpVecB.set(pts[j + 1].x, 26, pts[j + 1].y);
            this.tmpDir.subVectors(this.tmpVecB, this.tmpVecA);
            const dist = this.tmpDir.length();
            if (dist < 2) continue;
            const beamMat = new THREE.MeshBasicMaterial({
              color: hdrCol,
              transparent: true,
              opacity: inv * 0.95,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
              toneMapped: false,
            });
            beamMat.userData.temp = true;
            const bMesh = new THREE.Mesh(this.cylGeo, beamMat);
            bMesh.position.copy(this.tmpVecA).addScaledVector(this.tmpDir, 0.5);
            bMesh.quaternion.setFromUnitVectors(this.upAxis, this.tmpDir.normalize());
            const thick = fx.kind === 'kamehameha_beam' ? 16 * inv + 4 : 3.6 * inv + 1.2;
            bMesh.scale.set(thick, dist, thick);
            this.fxGroup.add(bMesh);
          }
          if (pts.length > 0) {
            const last = pts[pts.length - 1];
            lightCandidates.push({
              priority: 72,
              x: last.x,
              y: 42,
              z: last.y,
              color: baseCol.getHex(),
              intensity: 3.5 * inv,
              distance: 280,
            });
          }
        }
        continue;
      }

      if (
        fx.kind === 'meteor' ||
        fx.kind === 'spirit_bomb_orb' ||
        fx.kind === 'dark_magic_orb' ||
        fx.kind === 'void_portal' ||
        fx.kind === 'hellgate_portal'
      ) {
        const isMeteor = fx.kind === 'meteor';
        const my = isMeteor ? (1 - p) * 260 + 18 : 34;
        const r = isMeteor ? 20 * (1 - p * 0.25) : Math.max(12, fx.radius * 0.45 * (0.65 + p * 0.45));
        const mat = new THREE.MeshBasicMaterial({
          color: hdrCol,
          transparent: true,
          opacity: (isMeteor ? 0.95 : 0.72) * inv,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        mat.userData.temp = true;
        const orb = new THREE.Mesh(this.sphereGeo, mat);
        orb.position.set(fx.position.x, my, fx.position.y);
        orb.scale.setScalar(r);
        this.fxGroup.add(orb);
        lightCandidates.push({
          priority: 80,
          x: fx.position.x,
          y: my,
          z: fx.position.y,
          color: baseCol.getHex(),
          intensity: 3.8 * inv,
          distance: 300,
        });
        continue;
      }

      // Default expanding HDR shockwave ring / burst dome
      const ringR = Math.max(12, fx.radius * (0.24 + Math.pow(p, 0.55) * 0.9));
      const rMat = new THREE.MeshBasicMaterial({
        color: hdrCol,
        transparent: true,
        opacity: inv * 0.85,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      rMat.userData.temp = true;
      const ring = new THREE.Mesh(this.ringGeo, rMat);
      ring.position.set(fx.position.x, 2.0, fx.position.y);
      ring.scale.setScalar(ringR);
      this.fxGroup.add(ring);

      if (
        fx.kind === 'explosion' ||
        fx.kind === 'lava_eruption' ||
        fx.kind === 'ignis_aoe_burst' ||
        fx.kind === 'quake_slam' ||
        fx.kind === 'thunder_slam' ||
        fx.kind === 'emp_pulse'
      ) {
        const dMat = new THREE.MeshBasicMaterial({
          color: hdrCol,
          transparent: true,
          opacity: inv * 0.42,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
          toneMapped: false,
        });
        dMat.userData.temp = true;
        const dome = new THREE.Mesh(this.sphereGeo, dMat);
        dome.position.set(fx.position.x, ringR * 0.18, fx.position.y);
        dome.scale.set(ringR * 0.72, ringR * 0.48, ringR * 0.72);
        this.fxGroup.add(dome);
        lightCandidates.push({
          priority: 76,
          x: fx.position.x,
          y: 44,
          z: fx.position.y,
          color: baseCol.getHex(),
          intensity: 4.2 * inv,
          distance: Math.max(280, fx.radius * 2.5),
        });
      }
    }

    // VFXSystem slash arcs & falling meteors
    for (const s of vfx.getSlashArcs()) {
      const p = Math.max(0, Math.min(1, s.elapsed / Math.max(0.01, s.duration)));
      const inv = 1 - p;
      const mat = new THREE.MeshBasicMaterial({
        color: parseColorSafe(s.color, 0xffffff).multiplyScalar(1.9),
        transparent: true,
        opacity: inv * 0.9,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        depthWrite: false,
        toneMapped: false,
      });
      mat.userData.temp = true;
      const arc = new THREE.Mesh(this.ringGeo, mat);
      arc.position.set(s.position.x, 18, s.position.y);
      arc.rotation.y = -s.angle;
      arc.scale.set(s.radius * (0.85 + p * 0.45), 1, s.radius * 0.65);
      this.fxGroup.add(arc);
    }

    for (const m of vfx.getMeteors()) {
      const p = Math.max(0, Math.min(1, m.elapsed / Math.max(0.01, m.duration)));
      const inv = 1 - p;
      const mx = m.startPos.x + (m.targetPos.x - m.startPos.x) * p;
      const mz = m.startPos.y + (m.targetPos.y - m.startPos.y) * p;
      const my = (1 - p) * 280 + 18;
      const mat = new THREE.MeshBasicMaterial({
        color: new THREE.Color(0xff9933).multiplyScalar(2.4),
        transparent: true,
        opacity: inv * 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
      });
      mat.userData.temp = true;
      const orb = new THREE.Mesh(this.sphereGeo, mat);
      orb.position.set(mx, my, mz);
      orb.scale.setScalar(18 * (1 - p * 0.28));
      this.fxGroup.add(orb);
      lightCandidates.push({
        priority: 86,
        x: mx,
        y: my,
        z: mz,
        color: 0xff8833,
        intensity: 4.6 * inv,
        distance: 320,
      });
    }

    // 6. Assign top 12 dynamic PointLights smoothly
    lightCandidates.sort((a, b) => b.priority - a.priority || b.intensity - a.intensity);
    for (let i = 0; i < MAX_POINT_LIGHTS; i++) {
      const pl = this.lights[i];
      const cand = lightCandidates[i];
      if (cand) {
        pl.color.setHex(cand.color);
        pl.position.set(cand.x, cand.y, cand.z);
        pl.distance = cand.distance;
        pl.intensity += (cand.intensity - pl.intensity) * 0.45;
      } else {
        pl.intensity *= 0.72;
        if (pl.intensity < 0.02) pl.intensity = 0;
      }
    }

    // 7. Unified GPU Particle Buffer (capped at 2,500)
    this.ensureAmbientParticles(state.map.width, state.map.height, state.map.id, preset);
    let idx = 0;

    // 7a. Theme ambient particles (embers, snow, sakura petals, wisps, bubbles)
    const ambCfg = preset.ambientParticle;
    for (let i = 0; i < this.ambientParticles.length && idx < MAX_PARTICLES; i++) {
      const ap = this.ambientParticles[i];
      ap.y += ap.speedY * dt;
      ap.x += (ap.driftX + Math.sin(tNow * 1.4 + ap.phase) * 14) * dt;
      if (ap.y > 220) ap.y = 6;
      if (ap.y < 4) ap.y = 200;
      if (ap.x > state.map.width + 140) ap.x = -120;
      if (ap.x < -140) ap.x = state.map.width + 120;

      const fade = Math.sin((ap.y / 220) * Math.PI) * ambCfg.opacity;
      this.particlePositions[idx * 3] = ap.x;
      this.particlePositions[idx * 3 + 1] = ap.y;
      this.particlePositions[idx * 3 + 2] = ap.z;
      this.particleColors[idx * 3] = ap.color.r * fade * 1.35;
      this.particleColors[idx * 3 + 1] = ap.color.g * fade * 1.35;
      this.particleColors[idx * 3 + 2] = ap.color.b * fade * 1.35;
      this.particleSizes[idx] = ap.size;
      idx++;
    }

    // 7b. Simulation particles
    for (let i = 0; i < state.particles.length && idx < MAX_PARTICLES; i++) {
      const p = state.particles[i];
      const life = Math.max(0, 1 - p.elapsed / Math.max(0.01, p.duration));
      const c = parseColorSafe(p.color, 0xfef08a);
      this.particlePositions[idx * 3] = p.position.x;
      this.particlePositions[idx * 3 + 1] = 16 + (1 - life) * 28;
      this.particlePositions[idx * 3 + 2] = p.position.y;
      this.particleColors[idx * 3] = c.r * life * 1.9;
      this.particleColors[idx * 3 + 1] = c.g * life * 1.9;
      this.particleColors[idx * 3 + 2] = c.b * life * 1.9;
      this.particleSizes[idx] = Math.max(3, p.size * 2.4 * life);
      idx++;
    }

    // 7c. VFXSystem sparks/smoke/shards
    const vfxParts = vfx.getParticles();
    for (let i = 0; i < vfxParts.length && idx < MAX_PARTICLES; i++) {
      const p = vfxParts[i];
      const life = Math.max(0, 1 - p.elapsed / Math.max(0.01, p.duration));
      const c = parseColorSafe(p.color, 0xffffff);
      const boost = p.kind === 'smoke' ? 0.5 : 2.0;
      this.particlePositions[idx * 3] = p.x;
      this.particlePositions[idx * 3 + 1] = 14 + (1 - life) * 32;
      this.particlePositions[idx * 3 + 2] = p.y;
      this.particleColors[idx * 3] = c.r * life * boost;
      this.particleColors[idx * 3 + 1] = c.g * life * boost;
      this.particleColors[idx * 3 + 2] = c.b * life * boost;
      this.particleSizes[idx] = p.kind === 'smoke' ? p.size * 3.8 * (1 + (1 - life) * 0.6) : p.size * 2.6 * life;
      idx++;
    }

    this.particleGeo.setDrawRange(0, idx);
    this.particleGeo.attributes.position.needsUpdate = true;
    this.particleGeo.attributes.aColor.needsUpdate = true;
    this.particleGeo.attributes.aSize.needsUpdate = true;
  }

  dispose(): void {
    this.clearTempGroup(this.decalGroup);
    this.clearTempGroup(this.telegraphGroup);
    this.clearTempGroup(this.fxGroup);
    for (const [, mesh] of this.zoneMeshes) {
      this.group.remove(mesh);
      (mesh.material as THREE.Material).dispose();
    }
    this.zoneMeshes.clear();
    for (const [, mat] of this.zoneMaterials) {
      mat.dispose();
    }
    this.zoneMaterials.clear();
    this.projOrbMesh.geometry.dispose();
    this.projStreakMesh.geometry.dispose();
    this.projMat.dispose();
    this.streakMat.dispose();
    this.particleGeo.dispose();
    this.particleMat.dispose();
    this.particleTex.dispose();
    this.tsarImgTex.dispose();
    this.ringGeo.dispose();
    this.discGeo.dispose();
    this.sphereGeo.dispose();
    this.cylGeo.dispose();
    this.bombGeo.dispose();
  }
}
