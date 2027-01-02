import * as THREE from 'three';
import { projectPointToSegment } from '../../core/math';
import type { MapConfig, Vec2 } from '../../types';
import type { ThemeLightingPreset } from './MapThemeLighting';

export interface TerrainPbrBundle {
  colorTex: THREE.CanvasTexture;
  normalTex: THREE.CanvasTexture;
  roughnessTex: THREE.CanvasTexture;
  emissiveTex: THREE.CanvasTexture;
  heights: Float32Array;
  segX: number;
  segY: number;
  dispose(): void;
}

export interface TowerPbrBundle {
  colorTex: THREE.CanvasTexture;
  normalTex: THREE.CanvasTexture;
  emissiveTex: THREE.CanvasTexture;
  aspect: number;
}

const TERRAIN_W = 1024;
const TERRAIN_H = 522;
const HEIGHT_SEG_X = 128;
const HEIGHT_SEG_Y = 64;

const towerPbrCache = new Map<string, TowerPbrBundle>();

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0 || 1)));
  return t * t * (3 - 2 * t);
}

function makeFlatFallbackTexture(colorHex: number, isLinear: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 4;
  const ctx = c.getContext('2d')!;
  const hex = `#${colorHex.toString(16).padStart(6, '0')}`;
  ctx.fillStyle = hex;
  ctx.fillRect(0, 0, 4, 4);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = isLinear ? THREE.LinearSRGBColorSpace : THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function computeDistanceToPaths(p: Vec2, map: MapConfig): number {
  let minD = Infinity;
  for (const path of map.paths) {
    for (let i = 0; i < path.waypoints.length - 1; i++) {
      const proj = projectPointToSegment(p, path.waypoints[i], path.waypoints[i + 1]);
      if (proj.distance < minD) minD = proj.distance;
    }
  }
  return minD;
}

function computeDistanceToRivers(p: Vec2, map: MapConfig): { dist: number; width: number } {
  let minD = Infinity;
  let width = 40;
  for (const river of map.rivers) {
    for (let i = 0; i < river.points.length - 1; i++) {
      const proj = projectPointToSegment(p, river.points[i], river.points[i + 1]);
      if (proj.distance < minD) {
        minD = proj.distance;
        width = river.width || 40;
      }
    }
  }
  return { dist: minD, width };
}

function isInsideBridge(p: Vec2, map: MapConfig): boolean {
  for (const br of map.bridges) {
    const dx = p.x - br.position.x;
    const dy = p.y - br.position.y;
    const c = Math.cos(-br.angleRad);
    const s = Math.sin(-br.angleRad);
    const lx = dx * c - dy * s;
    const ly = dx * s + dy * c;
    if (Math.abs(lx) <= br.length * 0.56 && Math.abs(ly) <= br.width * 0.68) {
      return true;
    }
  }
  return false;
}

/**
 * Generates PBR maps (Color, Sobel Normal, Roughness, Selective Emissive) and a
 * playable-safe 128x64 heightfield where roads, build nodes, portals, exits, and bridges
 * are strictly flattened to y = 0 for pixel-exact raycasting.
 */
export function generateTerrainPbrMaps(
  sourceImg: HTMLImageElement | HTMLCanvasElement,
  map: MapConfig,
  preset: ThemeLightingPreset,
): TerrainPbrBundle {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = TERRAIN_W;
  colorCanvas.height = TERRAIN_H;
  const colorCtx = colorCanvas.getContext('2d', { willReadFrequently: true })!;
  colorCtx.imageSmoothingEnabled = true;
  colorCtx.imageSmoothingQuality = 'high';
  colorCtx.drawImage(sourceImg, 0, 0, TERRAIN_W, TERRAIN_H);

  const colorTex = new THREE.CanvasTexture(colorCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = 4;
  colorTex.needsUpdate = true;

  let normalTex: THREE.CanvasTexture;
  let roughnessTex: THREE.CanvasTexture;
  let emissiveTex: THREE.CanvasTexture;
  const luma = new Float32Array(TERRAIN_W * TERRAIN_H);

  try {
    const srcData = colorCtx.getImageData(0, 0, TERRAIN_W, TERRAIN_H).data;
    const normalCanvas = document.createElement('canvas');
    normalCanvas.width = TERRAIN_W;
    normalCanvas.height = TERRAIN_H;
    const normalCtx = normalCanvas.getContext('2d')!;
    const normalImgData = normalCtx.createImageData(TERRAIN_W, TERRAIN_H);
    const nOut = normalImgData.data;

    const roughCanvas = document.createElement('canvas');
    roughCanvas.width = TERRAIN_W;
    roughCanvas.height = TERRAIN_H;
    const roughCtx = roughCanvas.getContext('2d')!;
    const roughImgData = roughCtx.createImageData(TERRAIN_W, TERRAIN_H);
    const rOut = roughImgData.data;

    const emCanvas = document.createElement('canvas');
    emCanvas.width = TERRAIN_W;
    emCanvas.height = TERRAIN_H;
    const emCtx = emCanvas.getContext('2d')!;
    const emImgData = emCtx.createImageData(TERRAIN_W, TERRAIN_H);
    const eOut = emImgData.data;

    const [rMin, rMax] = preset.terrainRoughness;
    const mode = preset.emissiveMode;

    for (let i = 0, p = 0; i < luma.length; i++, p += 4) {
      const r = srcData[p] / 255;
      const g = srcData[p + 1] / 255;
      const b = srcData[p + 2] / 255;
      const lum = r * 0.299 + g * 0.587 + b * 0.114;
      luma[i] = lum;

      // Roughness map: darker rough rock vs brighter/bluer reflective water/ice/metal
      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0.001 ? (maxC - minC) / maxC : 0;
      let rough = rMax - (rMax - rMin) * Math.min(1, lum * 0.9);
      if (mode === 'glacial' && b > r + 0.08) {
        rough = rMin + 0.06;
      } else if (mode === 'cyber' && b >= r * 0.95 && lum > 0.28) {
        rough = rMin + 0.08;
      } else if (mode === 'abyssal' && (b > r + 0.08 || g > r + 0.08)) {
        rough = rMin + 0.12;
      } else if (mode === 'lava' && r > g * 1.45 && lum > 0.45) {
        rough = 0.25;
      }
      const rv = Math.round(Math.max(0, Math.min(1, rough)) * 255);
      rOut[p] = rv;
      rOut[p + 1] = rv;
      rOut[p + 2] = rv;
      rOut[p + 3] = 255;

      // Selective Emissive map per map theme
      let er = 0;
      let eg = 0;
      let eb = 0;
      if (mode === 'lava') {
        const hot = Math.max(0, r - 0.55) * Math.max(0, r - b - 0.32) * (0.6 + sat);
        if (hot > 0.08) {
          const k = Math.min(1, (hot - 0.08) * 3.8);
          er = r * k * 1.3;
          eg = Math.max(0, g - 0.08) * k * 1.1;
          eb = b * k * 0.35;
        }
      } else if (mode === 'cyber') {
        const cyan = Math.max(0, b - r - 0.12) * Math.max(0, g - 0.32);
        const amber = Math.max(0, r - 0.62) * Math.max(0, g - 0.46) * Math.max(0, 0.55 - b);
        if (cyan > 0.08) {
          const k = Math.min(1, (cyan - 0.08) * 4.2);
          er = r * k * 0.5;
          eg = g * k * 1.15;
          eb = b * k * 1.35;
        } else if (amber > 0.06) {
          const k = Math.min(1, (amber - 0.06) * 4.5);
          er = r * k * 1.1;
          eg = g * k * 0.9;
          eb = b * k * 0.25;
        }
      } else if (mode === 'necro') {
        const soul = Math.max(0, Math.max(g, b) - r - 0.14) * Math.max(0, lum - 0.32);
        const violet = Math.max(0, b - g - 0.12) * Math.max(0, r - 0.28);
        if (soul > 0.05) {
          const k = Math.min(1, (soul - 0.05) * 4.8);
          er = r * k * 0.5;
          eg = g * k * 1.25;
          eb = b * k * 1.2;
        } else if (violet > 0.06) {
          const k = Math.min(1, (violet - 0.06) * 4.2);
          er = r * k * 1.0;
          eg = g * k * 0.4;
          eb = b * k * 1.25;
        }
      } else if (mode === 'abyssal') {
        const bio = Math.max(0, Math.max(b, g) - r - 0.12) * Math.max(0, lum - 0.38);
        const coral = Math.max(0, r - 0.58) * Math.max(0, b - 0.35) * sat;
        if (bio > 0.06) {
          const k = Math.min(1, (bio - 0.06) * 4.2);
          er = r * k * 0.45;
          eg = g * k * 1.2;
          eb = b * k * 1.35;
        } else if (coral > 0.09) {
          const k = Math.min(1, (coral - 0.09) * 3.8);
          er = r * k * 1.1;
          eg = g * k * 0.45;
          eb = b * k * 0.85;
        }
      } else if (mode === 'glacial') {
        const iceGlow = Math.max(0, b - r - 0.16) * Math.max(0, lum - 0.58);
        if (iceGlow > 0.05) {
          const k = Math.min(1, (iceGlow - 0.05) * 4.4);
          er = r * k * 0.65;
          eg = g * k * 0.95;
          eb = b * k * 1.25;
        }
      } else if (mode === 'sakura') {
        const lantern = Math.max(0, r - 0.68) * Math.max(0, g - 0.48) * sat;
        const blossom = Math.max(0, r - g - 0.16) * Math.max(0, b - 0.36) * Math.max(0, lum - 0.52);
        if (lantern > 0.08) {
          const k = Math.min(1, (lantern - 0.08) * 3.6);
          er = r * k * 1.2;
          eg = g * k * 0.85;
          eb = b * k * 0.3;
        } else if (blossom > 0.05) {
          const k = Math.min(1, (blossom - 0.05) * 3.2);
          er = r * k * 0.72;
          eg = g * k * 0.38;
          eb = b * k * 0.6;
        }
      } else {
        // sunlit themes: gentle highlight bloom only on very bright sunlit gold/water crests
        if (lum > 0.82 && sat > 0.25) {
          const k = (lum - 0.82) * 2.2;
          er = r * k * 0.45;
          eg = g * k * 0.4;
          eb = b * k * 0.28;
        }
      }

      eOut[p] = Math.round(Math.max(0, Math.min(1, er)) * 255);
      eOut[p + 1] = Math.round(Math.max(0, Math.min(1, eg)) * 255);
      eOut[p + 2] = Math.round(Math.max(0, Math.min(1, eb)) * 255);
      eOut[p + 3] = 255;
    }

    // Sobel Normal Map
    const strength = preset.normalStrength;
    for (let y = 0; y < TERRAIN_H; y++) {
      const ym = Math.max(0, y - 1) * TERRAIN_W;
      const yc = y * TERRAIN_W;
      const yp = Math.min(TERRAIN_H - 1, y + 1) * TERRAIN_W;
      for (let x = 0; x < TERRAIN_W; x++) {
        const xm = Math.max(0, x - 1);
        const xp = Math.min(TERRAIN_W - 1, x + 1);

        const tl = luma[ym + xm];
        const tc = luma[ym + x];
        const tr = luma[ym + xp];
        const ml = luma[yc + xm];
        const mr = luma[yc + xp];
        const bl = luma[yp + xm];
        const bc = luma[yp + x];
        const br = luma[yp + xp];

        const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * strength;
        const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * strength;
        const nx = -dx;
        const ny = dy;
        const nz = 1.0;
        const inv = 1 / Math.hypot(nx, ny, nz);

        const p = (yc + x) * 4;
        nOut[p] = Math.round((nx * inv * 0.5 + 0.5) * 255);
        nOut[p + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
        nOut[p + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
        nOut[p + 3] = 255;
      }
    }

    normalCtx.putImageData(normalImgData, 0, 0);
    roughCtx.putImageData(roughImgData, 0, 0);
    emCtx.putImageData(emImgData, 0, 0);

    // Add soft glowing emissive accents on spawn portals & exit points
    emCtx.save();
    emCtx.globalCompositeOperation = 'lighter';
    const portalColor = `#${preset.portalGlowHex.toString(16).padStart(6, '0')}`;
    const exitColor = `#${preset.exitGlowHex.toString(16).padStart(6, '0')}`;
    for (const portal of map.spawnPortals) {
      const px = (portal.position.x / map.width) * TERRAIN_W;
      const py = (portal.position.y / map.height) * TERRAIN_H;
      const g = emCtx.createRadialGradient(px, py, 2, px, py, 44);
      g.addColorStop(0, portalColor);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      emCtx.globalAlpha = 0.6;
      emCtx.fillStyle = g;
      emCtx.beginPath();
      emCtx.arc(px, py, 44, 0, Math.PI * 2);
      emCtx.fill();
    }
    const exits = map.exitPoints && map.exitPoints.length > 0 ? map.exitPoints : [map.exitPoint];
    for (const ex of exits) {
      const px = (ex.x / map.width) * TERRAIN_W;
      const py = (ex.y / map.height) * TERRAIN_H;
      const g = emCtx.createRadialGradient(px, py, 2, px, py, 52);
      g.addColorStop(0, exitColor);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      emCtx.globalAlpha = 0.5;
      emCtx.fillStyle = g;
      emCtx.beginPath();
      emCtx.arc(px, py, 52, 0, Math.PI * 2);
      emCtx.fill();
    }
    emCtx.restore();

    normalTex = new THREE.CanvasTexture(normalCanvas);
    normalTex.colorSpace = THREE.LinearSRGBColorSpace;
    normalTex.anisotropy = 4;
    normalTex.needsUpdate = true;

    roughnessTex = new THREE.CanvasTexture(roughCanvas);
    roughnessTex.colorSpace = THREE.LinearSRGBColorSpace;
    roughnessTex.needsUpdate = true;

    emissiveTex = new THREE.CanvasTexture(emCanvas);
    emissiveTex.colorSpace = THREE.SRGBColorSpace;
    emissiveTex.needsUpdate = true;
  } catch {
    // Fallback if canvas pixel readback is blocked
    normalTex = makeFlatFallbackTexture(0x8080ff, true);
    roughnessTex = makeFlatFallbackTexture(0xc8c8c8, true);
    emissiveTex = makeFlatFallbackTexture(0x000000, false);
  }

  // 128x64 Displacement Heightfield (playable area strictly flattened to y = 0!)
  const cols = HEIGHT_SEG_X + 1;
  const rows = HEIGHT_SEG_Y + 1;
  const heights = new Float32Array(cols * rows);
  const roadSafeHalf = Math.max(44, map.roadWidth * 0.92);
  const exits = map.exitPoints && map.exitPoints.length > 0 ? map.exitPoints : [map.exitPoint];

  for (let row = 0; row < rows; row++) {
    const v = row / HEIGHT_SEG_Y;
    const wy = v * map.height;
    const imgY = Math.min(TERRAIN_H - 1, Math.floor(v * (TERRAIN_H - 1)));
    for (let col = 0; col < cols; col++) {
      const u = col / HEIGHT_SEG_X;
      const wx = u * map.width;
      const imgX = Math.min(TERRAIN_W - 1, Math.floor(u * (TERRAIN_W - 1)));
      const p: Vec2 = { x: wx, y: wy };

      const lumVal = luma[imgY * TERRAIN_W + imgX];

      // Flat mask: 0 = strictly flat playable surface, 1 = full relief allowed
      const dRoad = computeDistanceToPaths(p, map);
      let flatMask = smoothstep(roadSafeHalf, roadSafeHalf + 46, dRoad);

      if (flatMask > 0) {
        for (const node of map.buildNodes) {
          const d = Math.hypot(wx - node.position.x, wy - node.position.y);
          flatMask = Math.min(flatMask, smoothstep(42, 76, d));
        }
        for (const portal of map.spawnPortals) {
          const d = Math.hypot(wx - portal.position.x, wy - portal.position.y);
          flatMask = Math.min(flatMask, smoothstep(64, 118, d));
        }
        for (const ex of exits) {
          const d = Math.hypot(wx - ex.x, wy - ex.y);
          flatMask = Math.min(flatMask, smoothstep(76, 134, d));
        }
        if (isInsideBridge(p, map)) {
          flatMask = 0;
        }
      }

      let h = 0;
      if (flatMask > 0.001) {
        // Obstacle plateaus & cliffs
        for (const obs of map.obstacles) {
          const dx = wx - obs.position.x;
          const dy = wy - obs.position.y;
          const rot = obs.rotation ?? 0;
          const c = Math.cos(-rot);
          const s = Math.sin(-rot);
          const lx = (dx * c - dy * s) / Math.max(18, obs.radiusX);
          const ly = (dx * s + dy * c) / Math.max(18, obs.radiusY);
          const normR = Math.hypot(lx, ly);
          if (normR < 1.35) {
            const mound = 1 - smoothstep(0.25, 1.35, normR);
            const peak = obs.kind === 'cliff' ? 30 : obs.kind === 'ruin' ? 22 : 16;
            h = Math.max(h, mound * peak * (0.7 + lumVal * 0.6));
          }
        }

        // Outer scenic border lift blended smoothly to terrain skirt
        const edgeDist = Math.min(wx, map.width - wx, wy, map.height - wy);
        if (edgeDist < 120) {
          const edgeRamp = 1 - smoothstep(8, 120, edgeDist);
          h = Math.max(h, edgeRamp * (18 + lumVal * 16));
        }

        // Subtle mid-ground micro-relief
        h += (lumVal - 0.42) * preset.displacementScale * 0.35;

        // Carve river channels downward (non-bridge sections only)
        if (!isInsideBridge(p, map)) {
          const rInfo = computeDistanceToRivers(p, map);
          const halfW = rInfo.width * 0.55;
          if (rInfo.dist < halfW + 18) {
            const trench = 1 - smoothstep(halfW * 0.4, halfW + 18, rInfo.dist);
            h = h * (1 - trench) - trench * 12;
          }
        }

        h *= flatMask;
      }

      heights[row * cols + col] = h;
    }
  }

  return {
    colorTex,
    normalTex,
    roughnessTex,
    emissiveTex,
    heights,
    segX: HEIGHT_SEG_X,
    segY: HEIGHT_SEG_Y,
    dispose() {
      colorTex.dispose();
      normalTex.dispose();
      roughnessTex.dispose();
      emissiveTex.dispose();
    },
  };
}

/**
 * Generates a cached PBR bundle (Color, Cylindrical+Sobel Normal, Selective Emissive)
 * for each tower PNG sprite so towers react volumetrically to sun and combat PointLights.
 */
export function generateTowerPbrBundle(key: string, img: HTMLImageElement): TowerPbrBundle {
  const existing = towerPbrCache.get(key);
  if (existing) return existing;

  const w = Math.min(256, img.naturalWidth || 128);
  const h = Math.min(320, img.naturalHeight || 160);
  const aspect = (img.naturalWidth || 1) / Math.max(1, img.naturalHeight || 1);

  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = w;
  colorCanvas.height = h;
  const cCtx = colorCanvas.getContext('2d', { willReadFrequently: true })!;
  cCtx.drawImage(img, 0, 0, w, h);

  const colorTex = new THREE.CanvasTexture(colorCanvas);
  colorTex.colorSpace = THREE.SRGBColorSpace;
  colorTex.anisotropy = 4;
  colorTex.needsUpdate = true;

  let normalTex: THREE.CanvasTexture;
  let emissiveTex: THREE.CanvasTexture;

  try {
    const src = cCtx.getImageData(0, 0, w, h).data;
    const luma = new Float32Array(w * h);
    const alpha = new Float32Array(w * h);

    const emCanvas = document.createElement('canvas');
    emCanvas.width = w;
    emCanvas.height = h;
    const emCtx = emCanvas.getContext('2d')!;
    const emData = emCtx.createImageData(w, h);
    const eOut = emData.data;

    for (let i = 0, p = 0; i < luma.length; i++, p += 4) {
      const r = src[p] / 255;
      const g = src[p + 1] / 255;
      const b = src[p + 2] / 255;
      const a = src[p + 3] / 255;
      luma[i] = r * 0.299 + g * 0.587 + b * 0.114;
      alpha[i] = a;

      const maxC = Math.max(r, g, b);
      const minC = Math.min(r, g, b);
      const sat = maxC > 0.01 ? (maxC - minC) / maxC : 0;
      const lum = luma[i];

      // Extract bright magic crystals, fire braziers, lightning coils, lantern panes
      const magicMask = a > 0.45 && lum > 0.56 && sat > 0.34;
      if (magicMask) {
        const k = Math.min(1, (lum - 0.52) * 2.5 * (0.45 + sat));
        eOut[p] = Math.round(Math.min(1, r * k * 1.35) * 255);
        eOut[p + 1] = Math.round(Math.min(1, g * k * 1.35) * 255);
        eOut[p + 2] = Math.round(Math.min(1, b * k * 1.35) * 255);
        eOut[p + 3] = 255;
      } else {
        eOut[p] = 0;
        eOut[p + 1] = 0;
        eOut[p + 2] = 0;
        eOut[p + 3] = 255;
      }
    }

    const nCanvas = document.createElement('canvas');
    nCanvas.width = w;
    nCanvas.height = h;
    const nCtx = nCanvas.getContext('2d')!;
    const nData = nCtx.createImageData(w, h);
    const nOut = nData.data;

    for (let y = 0; y < h; y++) {
      const ym = Math.max(0, y - 1) * w;
      const yc = y * w;
      const yp = Math.min(h - 1, y + 1) * w;
      const nyBase = (0.45 - y / h) * 0.38;
      for (let x = 0; x < w; x++) {
        const xm = Math.max(0, x - 1);
        const xp = Math.min(w - 1, x + 1);
        const tl = luma[ym + xm];
        const tc = luma[ym + x];
        const tr = luma[ym + xp];
        const ml = luma[yc + xm];
        const mr = luma[yc + xp];
        const bl = luma[yp + xm];
        const bc = luma[yp + x];
        const br = luma[yp + xp];

        const dx = (tr + 2 * mr + br - (tl + 2 * ml + bl)) * 2.1;
        const dy = (bl + 2 * bc + br - (tl + 2 * tc + tr)) * 2.1;
        // Blend cylindrical horizontal curvature so left/right faces react to point lights
        const nxCyl = (x / w - 0.5) * 1.15;
        const nx = nxCyl - dx;
        const ny = nyBase + dy;
        const nz = 1.0;
        const inv = 1 / Math.hypot(nx, ny, nz);

        const p = (yc + x) * 4;
        nOut[p] = Math.round((nx * inv * 0.5 + 0.5) * 255);
        nOut[p + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
        nOut[p + 2] = Math.round((nz * inv * 0.5 + 0.5) * 255);
        nOut[p + 3] = 255;
      }
    }

    nCtx.putImageData(nData, 0, 0);
    emCtx.putImageData(emData, 0, 0);

    normalTex = new THREE.CanvasTexture(nCanvas);
    normalTex.colorSpace = THREE.LinearSRGBColorSpace;
    normalTex.needsUpdate = true;

    emissiveTex = new THREE.CanvasTexture(emCanvas);
    emissiveTex.colorSpace = THREE.SRGBColorSpace;
    emissiveTex.needsUpdate = true;
  } catch {
    normalTex = makeFlatFallbackTexture(0x8080ff, true);
    emissiveTex = makeFlatFallbackTexture(0x000000, false);
  }

  const bundle: TowerPbrBundle = { colorTex, normalTex, emissiveTex, aspect };
  towerPbrCache.set(key, bundle);
  return bundle;
}
