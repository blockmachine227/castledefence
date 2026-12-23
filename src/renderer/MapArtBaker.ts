import { projectPointToSegment } from '../core/math';
import type { MapConfig, Vec2 } from '../types';
import { smoothPathWaypoints } from '../core/PathSystem';
import { drawForestFloorUndergrowth, drawHighResForestTree } from './ForestArtLibrary';

const INK = '#151210';

export interface BakedMapProp {
  kind: 'tree' | 'cliff' | 'ruin';
  theme?: MapConfig['theme'];
  x: number;
  y: number;
  sortY: number;
  scale: number;
  radiusX: number;
  radiusY: number;
  rotation: number;
  variant: number;
  swayPhase: number;
}

export interface BakedMapArt {
  groundCanvas: HTMLCanvasElement;
  groundImage: HTMLImageElement;
  props: BakedMapProp[];
}

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function minDistToRoads(p: Vec2, map: MapConfig): number {
  let minD = Infinity;
  for (const path of map.paths) {
    for (let i = 0; i < path.waypoints.length - 1; i++) {
      const proj = projectPointToSegment(p, path.waypoints[i], path.waypoints[i + 1]);
      if (proj.distance < minD) minD = proj.distance;
    }
  }
  return minD;
}

function minDistToRivers(p: Vec2, map: MapConfig): number {
  let minD = Infinity;
  for (const river of map.rivers) {
    for (let i = 0; i < river.points.length - 1; i++) {
      const proj = projectPointToSegment(p, river.points[i], river.points[i + 1]);
      if (proj.distance < minD) minD = proj.distance;
    }
  }
  return minD;
}

function minDistToNodesAndLandmarks(p: Vec2, map: MapConfig): number {
  let minD = Infinity;
  for (const n of map.buildNodes) {
    const d = Math.hypot(p.x - n.position.x, p.y - n.position.y);
    if (d < minD) minD = d;
  }
  for (const portal of map.spawnPortals) {
    const d = Math.hypot(p.x - portal.position.x, p.y - portal.position.y);
    if (d < minD) minD = d;
  }
  const dExit = Math.hypot(p.x - map.exitPoint.x, p.y - map.exitPoint.y);
  if (dExit < minD) minD = dExit;
  return minD;
}

/**
 * Bakes a hand-painted, bold-inked dark-fantasy highland citadel ground layer
 * harmonized with our cel-shaded heroic character illustrations, and extracts
 * Y-sorted 2.5D props (inked pines, chiseled basalt cliffs, gothic stone ruins).
 */
export function bakeMapTerrain(map: MapConfig): BakedMapArt {
  // Bake terrain at 2x supersampled HiDPI resolution so forest undergrowth, grass, rocks & roads are razor-sharp!
  const BAKE_SCALE = 2;
  const canvas = document.createElement('canvas');
  canvas.width = map.width * BAKE_SCALE;
  canvas.height = map.height * BAKE_SCALE;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(BAKE_SCALE, BAKE_SCALE);
  const rand = createSeededRandom(20261124);

  if (map.theme === 'mechanic') {
    drawMechanicCityBase(ctx, map, rand);
    drawMechanicCoolantCanal(ctx, map);
    drawMechanicRoadways(ctx, map);
    drawMechanicBridges(ctx, map);
    drawMechanicSpawnGates(ctx, map);
  } else if (
    map.theme === 'volcanic' ||
    map.theme === 'glacial' ||
    map.theme === 'necropolis'
  ) {
    drawThemedTerrain(ctx, map, rand, map.theme);
    drawGothicBridges(ctx, map);
    drawAbyssalCavePortals(ctx, map);
  } else {
    drawHighlandBase(ctx, map, rand);
    drawInkedGrassAndStones(ctx, map, rand);
    drawGorgeRiverBase(ctx, map, rand);
    drawMedievalFlagstoneRoads(ctx, map, rand);
    drawGothicBridges(ctx, map);
    drawAbyssalCavePortals(ctx, map);
    drawForestFloorUndergrowth(ctx, map, rand);
    drawAtmosphericOverlay(ctx, map);
  }

  const props: BakedMapProp[] = [];
  void collectYSerializableProps;

  // Snapshot the baked offscreen canvas into an immutable HTMLImageElement so Chromium/ANGLE
  // GPU eviction or sleep/wake cycles can NEVER blank out the terrain layer!
  const groundImage = new Image();
  if (map.theme === 'mechanic') {
    groundImage.src = 'assets/mechanic_city_map.jpg';
  } else if (map.theme === 'volcanic') {
    groundImage.src = 'assets/volcanic_caldera_map.jpg';
  } else if (map.theme === 'glacial') {
    groundImage.src = 'assets/glacial_fortress_map.jpg';
  } else if (map.theme === 'necropolis') {
    groundImage.src = 'assets/necropolis_map.jpg';
  } else if (map.theme === 'desert') {
    groundImage.src = 'assets/desert_oasis_map.jpg';
  } else if (map.theme === 'abyssal') {
    groundImage.src = 'assets/abyssal_temple_map.jpg';
  } else if (map.theme === 'sky') {
    groundImage.src = 'assets/sky_citadel_map.jpg';
  } else if (map.theme === 'sakura') {
    groundImage.src = 'assets/sakura_citadel_map.jpg';
  } else {
    groundImage.src = 'assets/highland_canyon_map.jpg';
  }

  return { groundCanvas: canvas, groundImage, props };
}

function drawHighlandBase(
  ctx: CanvasRenderingContext2D,
  map: MapConfig,
  rand: () => number,
): void {
  const { width, height } = map;

  // Lush, painterly 2.5D olive-lime meadow base matching the reference style
  const grad = ctx.createRadialGradient(
    width * 0.48,
    height * 0.45,
    60,
    width * 0.5,
    height * 0.5,
    width * 0.85,
  );
  grad.addColorStop(0, '#84ba39');
  grad.addColorStop(0.45, '#6ca126');
  grad.addColorStop(0.82, '#53851a');
  grad.addColorStop(1, '#3c6612');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Soft painterly sunlit lime & deep olive-moss relief patches
  for (let i = 0; i < 72; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const rx = 65 + rand() * 165;
    const ry = 36 + rand() * 92;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rand() - 0.5) * 1.1);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    if (i % 3 === 0) {
      ctx.fillStyle = 'rgba(164, 218, 72, 0.22)';
    } else if (i % 3 === 1) {
      ctx.fillStyle = 'rgba(42, 78, 14, 0.16)';
    } else {
      ctx.fillStyle = 'rgba(128, 186, 48, 0.18)';
    }
    ctx.fill();
    ctx.restore();
  }

  // Subtle elevated grassy meadow terraces around corners & groves
  const meadows: Array<{ x: number; y: number; rx: number; ry: number; rot: number }> = [
    { x: 115, y: 85, rx: 145, ry: 92, rot: -0.15 },
    { x: 95, y: 690, rx: 160, ry: 120, rot: 0.18 },
    { x: 465, y: 40, rx: 135, ry: 68, rot: 0.08 },
    { x: 920, y: 42, rx: 170, ry: 64, rot: -0.05 },
    { x: 1150, y: 705, rx: 200, ry: 115, rot: -0.12 },
    { x: 1260, y: 110, rx: 120, ry: 85, rot: 0.2 },
    { x: 640, y: 470, rx: 95, ry: 62, rot: -0.22 },
  ];
  for (const obs of map.obstacles) {
    if (obs.kind === 'trees') {
      meadows.push({
        x: obs.position.x,
        y: obs.position.y,
        rx: obs.radiusX * 1.65,
        ry: obs.radiusY * 1.75,
        rot: obs.rotation ?? 0,
      });
    }
  }
  for (const m of meadows) {
    ctx.save();
    ctx.translate(m.x, m.y);
    ctx.rotate(m.rot);

    // Soft 2.5D ambient occlusion under raised meadow mound
    ctx.fillStyle = 'rgba(24, 48, 8, 0.22)';
    ctx.beginPath();
    ctx.ellipse(3, 8, m.rx * 0.96, m.ry * 0.96, 0, 0, Math.PI * 2);
    ctx.fill();

    const mg = ctx.createRadialGradient(-m.rx * 0.18, -m.ry * 0.2, 8, 0, 0, Math.max(m.rx, m.ry));
    mg.addColorStop(0, 'rgba(146, 206, 62, 0.85)');
    mg.addColorStop(0.58, 'rgba(104, 166, 36, 0.72)');
    mg.addColorStop(0.84, 'rgba(72, 124, 24, 0.42)');
    mg.addColorStop(1, 'rgba(72, 124, 24, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.ellipse(0, 0, m.rx, m.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Soft painterly grass-blade strokes across the meadow
  ctx.save();
  ctx.lineWidth = 1.4;
  ctx.lineCap = 'round';
  for (let i = 0; i < 340; i++) {
    const x = rand() * width;
    const y = rand() * height;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(176, 228, 84, 0.24)' : 'rgba(40, 74, 14, 0.18)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * 4, y - 5 - rand() * 5);
    ctx.stroke();
  }
  ctx.restore();
}

function drawInkedGrassAndStones(
  ctx: CanvasRenderingContext2D,
  map: MapConfig,
  rand: () => number,
): void {
  const { width, height } = map;

  // Dense multi-blade 2.5D meadow grass tufts carpeting the green ground
  for (let i = 0; i < 2200; i++) {
    const x = 10 + rand() * (width - 20);
    const y = 10 + rand() * (height - 20);
    const pt = { x, y };
    if (minDistToRoads(pt, map) < map.roadWidth * 0.72) continue;
    if (minDistToRivers(pt, map) < 40) continue;

    ctx.save();
    ctx.lineCap = 'round';
    const scale = 0.72 + rand() * 0.58;
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Subtle ground contact shadow beneath grass tuft
    ctx.fillStyle = 'rgba(24, 50, 8, 0.22)';
    ctx.beginPath();
    ctx.ellipse(0.4, 2.0, 5.8, 2.1, 0, 0, Math.PI * 2);
    ctx.fill();

    // 4 curved tapered grass blades (dark shadow pass + sunlit lime-olive pass)
    const blades = [
      [-4.2, 1.5, -6.4, -4.8],
      [-1.4, 1.8, -2.1, -7.0],
      [1.4, 1.8, 2.3, -6.6],
      [4.2, 1.5, 6.2, -4.3],
    ];
    ctx.strokeStyle = 'rgba(24, 54, 10, 0.62)';
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    for (const [sx, sy, ex, ey] of blades) {
      ctx.moveTo(sx, sy);
      ctx.quadraticCurveTo((sx + ex) * 0.45, ey * 0.45, ex, ey);
    }
    ctx.stroke();

    const tone = rand();
    ctx.strokeStyle = tone > 0.55 ? '#9ae044' : tone > 0.22 ? '#72ba28' : '#589c1c';
    ctx.lineWidth = 1.25;
    ctx.stroke();

    // Occasional clover leaf or tiny wildflower
    if (rand() < 0.06) {
      ctx.fillStyle = rand() > 0.45 ? '#fef08a' : '#ffffff';
      ctx.beginPath();
      ctx.arc((rand() - 0.5) * 6, -4 - rand() * 3, 1.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Soft layered clover & lush grass cushions across the meadow
  for (let i = 0; i < 420; i++) {
    const x = 14 + rand() * (width - 28);
    const y = 14 + rand() * (height - 28);
    const pt = { x, y };
    if (minDistToRoads(pt, map) < map.roadWidth * 0.78) continue;
    if (minDistToRivers(pt, map) < 42) continue;

    const r = 4.2 + rand() * 4.0;
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = 'rgba(38, 72, 14, 0.36)';
    ctx.beginPath();
    ctx.ellipse(0.5, 1.2, r * 1.15, r * 0.68, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = rand() > 0.5 ? '#6db324' : '#86cc36';
    ctx.beginPath();
    ctx.ellipse(-0.6, -0.4, r * 0.85, r * 0.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Crisp 2.5D faceted slate-gray stones embedded in the meadow
  for (let i = 0; i < 52; i++) {
    const x = 35 + rand() * (width - 70);
    const y = 26 + rand() * (height - 52);
    const pt = { x, y };
    if (minDistToRoads(pt, map) < map.roadWidth * 0.95) continue;
    if (minDistToRivers(pt, map) < 48) continue;
    if (minDistToNodesAndLandmarks(pt, map) < 44) continue;

    const rx = 5 + rand() * 5.5;
    const ry = 3.2 + rand() * 3.0;
    const rot = (rand() - 0.5) * 0.6;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);

    // Soft ground contact shadow
    ctx.fillStyle = 'rgba(20, 38, 10, 0.36)';
    ctx.beginPath();
    ctx.ellipse(2.2, 2.8, rx * 1.12, ry * 0.92, 0, 0, Math.PI * 2);
    ctx.fill();

    // Faceted slate-gray rock body
    ctx.fillStyle = '#6d7885';
    ctx.strokeStyle = '#242a30';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-rx, 1);
    ctx.lineTo(-rx * 0.45, -ry);
    ctx.lineTo(rx * 0.5, -ry * 0.85);
    ctx.lineTo(rx, 0.5);
    ctx.lineTo(rx * 0.4, ry);
    ctx.lineTo(-rx * 0.6, ry * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sunlit upper-left bevel facet
    ctx.fillStyle = '#9aa5b1';
    ctx.beginPath();
    ctx.moveTo(-rx, 1);
    ctx.lineTo(-rx * 0.45, -ry);
    ctx.lineTo(rx * 0.3, -ry * 0.75);
    ctx.lineTo(-rx * 0.1, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawGorgeRiverBase(
  ctx: CanvasRenderingContext2D,
  map: MapConfig,
  rand: () => number,
): void {
  for (const river of map.rivers) {
    if (river.points.length < 2) continue;
    const trace = (ox = 0, oy = 0) => {
      ctx.beginPath();
      river.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x + ox, pt.y + oy);
        else ctx.lineTo(pt.x + ox, pt.y + oy);
      });
    };

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    // 1. Sunlit olive-lime grassy plateau edge lip
    trace(0, -1);
    ctx.strokeStyle = '#7bb332';
    ctx.lineWidth = river.width + 24;
    ctx.stroke();

    // 2. Shaded mossy-green & slate-rock bank shoulder
    trace(0, 1);
    ctx.strokeStyle = '#3b5c1a';
    ctx.lineWidth = river.width + 18;
    ctx.stroke();

    // 3. Recessed 2.5D dark slate-rock cliff wall drop-off
    trace(0, 3);
    ctx.strokeStyle = '#2d3740';
    ctx.lineWidth = river.width + 12;
    ctx.stroke();

    // 4. Deep dark-teal shoreline shadow
    trace(0, 1);
    ctx.strokeStyle = '#064754';
    ctx.lineWidth = river.width + 4;
    ctx.stroke();

    // 5. Vibrant turquoise-teal water base
    trace(0, 0);
    ctx.strokeStyle = '#0c7f94';
    ctx.lineWidth = river.width;
    ctx.stroke();

    // 6. Luminous cyan-turquoise mid-channel
    trace(0, 0);
    ctx.strokeStyle = '#14b2c4';
    ctx.lineWidth = river.width * 0.72;
    ctx.stroke();

    // 7. Bright sunlit shallow aqua center ribbon
    trace(1, -1);
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.58)';
    ctx.lineWidth = river.width * 0.34;
    ctx.stroke();

    // 2.5D Gorge Cliff-Wall Strata Cracks & Protruding River Boulders
    for (let i = 0; i < river.points.length - 1; i++) {
      const a = river.points[i];
      const b = river.points[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const nx = -(b.y - a.y) / (len || 1);
      const ny = (b.x - a.x) / (len || 1);
      const steps = Math.max(2, Math.floor(len / 30));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const cx = a.x + (b.x - a.x) * t;
        const cy = a.y + (b.y - a.y) * t;

        // Vertical chiseled rock-strata fissures on canyon walls
        for (const side of [-1, 1]) {
          const wx = cx + nx * side * (river.width * 0.5 + 7);
          const wy = cy + ny * side * (river.width * 0.5 + 7);
          ctx.strokeStyle = 'rgba(42, 22, 8, 0.58)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(wx, wy - 3);
          ctx.lineTo(wx + (rand() - 0.5) * 4, wy + 5);
          ctx.stroke();
        }

        // Occasional 2.5D river boulder with white foam wake
        if (rand() < 0.24) {
          const side = rand() > 0.5 ? 1 : -1;
          const bx = cx + nx * side * (river.width * 0.34);
          const by = cy + ny * side * (river.width * 0.34);
          ctx.strokeStyle = 'rgba(224, 255, 253, 0.72)';
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.ellipse(bx, by + 2, 7.5, 4.2, 0, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#64748b';
          ctx.strokeStyle = INK;
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.ellipse(bx, by, 5.5, 4.0, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#94a3b8';
          ctx.beginPath();
          ctx.ellipse(bx - 1.4, by - 1.2, 2.8, 1.8, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        // Shimmering white-aqua water arcs
        const rx = cx + (rand() - 0.5) * (river.width * 0.4);
        const ry = cy + (rand() - 0.5) * (river.width * 0.32);
        ctx.strokeStyle = 'rgba(220, 255, 253, 0.55)';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(rx, ry, 4 + rand() * 5, 0.2, Math.PI * 0.9);
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}

function drawMedievalFlagstoneRoads(
  ctx: CanvasRenderingContext2D,
  map: MapConfig,
  rand: () => number,
): void {
  const { paths, roadWidth } = map;
  const curvedPaths = paths.map((p) => smoothPathWaypoints(p.waypoints));

  const traceAll = (ox = 0, oy = 0) => {
    for (const pts of curvedPaths) {
      ctx.beginPath();
      pts.forEach((wp, idx) => {
        if (idx === 0) ctx.moveTo(wp.x + ox, wp.y + oy);
        else ctx.lineTo(wp.x + ox, wp.y + oy);
      });
      ctx.stroke();
    }
  };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 2.5D Recessed Warm Sandy-Tan Dirt Roadway (detailed earthen cut-wall, wheel ruts, flagstones & lush grass overhang)
  // 1. Soft dark-olive grass ambient occlusion bordering the recessed road
  ctx.strokeStyle = 'rgba(32, 58, 12, 0.46)';
  ctx.lineWidth = roadWidth + 22;
  traceAll(0, 0);

  // 2. Crisp 2.5D upper/north grassy embankment overhang shadow
  ctx.strokeStyle = '#335412';
  ctx.lineWidth = roadWidth + 14;
  traceAll(0, -2.8);

  // 3. 2.5D lower/south sunlit grassy bank bevel
  ctx.strokeStyle = '#92cc40';
  ctx.lineWidth = roadWidth + 12;
  traceAll(0, 3.0);

  // 4. Exposed earthen soil cut-rim beneath the grass edge
  ctx.strokeStyle = '#7c5c32';
  ctx.lineWidth = roadWidth + 6.5;
  traceAll(0, -0.6);

  // 5. Warm golden-earth road shoulder rim
  ctx.strokeStyle = '#bfa064';
  ctx.lineWidth = roadWidth + 4.5;
  traceAll(0, 0.6);

  // 6. Smooth warm sandy-beige dirt roadbed
  ctx.strokeStyle = '#d8be85';
  ctx.lineWidth = roadWidth;
  traceAll(0, 0);

  // 7. 2.5D Embankment cast shadow falling onto the upper edge of the roadbed
  ctx.strokeStyle = 'rgba(92, 68, 30, 0.3)';
  ctx.lineWidth = roadWidth - 5;
  traceAll(0, -3.5);

  // 8. Sunlit warm cream-tan center lane
  ctx.strokeStyle = '#e4cfa0';
  ctx.lineWidth = roadWidth - 9;
  traceAll(0, 1.0);

  // 9. Twin worn caravan wagon-wheel ruts along the road
  ctx.strokeStyle = 'rgba(148, 114, 62, 0.28)';
  ctx.lineWidth = 3.2;
  traceAll(-5.0, -1.2);
  traceAll(5.0, 2.4);

  // 10. Soft worn sunlit footpath highlight down the middle
  ctx.strokeStyle = 'rgba(248, 236, 198, 0.52)';
  ctx.lineWidth = roadWidth - 24;
  traceAll(0, 0.8);
  ctx.restore();

  // Hand-crafted beveled sandstone & weathered slate flagstones at tactical Choke Points
  for (const cp of map.chokePoints) {
    ctx.save();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + rand() * 0.35;
      const distR = 4 + rand() * (cp.radius * 0.54);
      const sx = cp.position.x + Math.cos(a) * distR;
      const sy = cp.position.y + Math.sin(a) * distR;
      const rw = 5.5 + rand() * 4.5;
      const rh = 3.4 + rand() * 2.4;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rand() * Math.PI);
      ctx.fillStyle = i % 3 === 0 ? '#c4af84' : i % 3 === 1 ? '#b29c70' : '#9c8f7a';
      ctx.strokeStyle = 'rgba(72, 52, 24, 0.55)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.roundRect(-rw / 2, -rh / 2, rw, rh, 1.8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(255, 248, 224, 0.45)';
      ctx.fillRect(-rw / 2 + 1, -rh / 2 + 0.7, rw * 0.62, rh * 0.32);
      ctx.restore();
    }
    ctx.restore();
  }

  // Fine sandy road surface paved with abundant beveled bricks, flagstones & gravel
  const drawnSegs = new Set<string>();
  for (const pts of curvedPaths) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const key = `${Math.round(a.x)},${Math.round(a.y)}->${Math.round(b.x)},${Math.round(b.y)}`;
      if (drawnSegs.has(key)) continue;
      drawnSegs.add(key);

      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const nx = -(b.y - a.y) / (len || 1);
      const ny = (b.x - a.x) / (len || 1);
      const segAngle = Math.atan2(b.y - a.y, b.x - a.x);
      const steps = Math.max(2, Math.floor(len / 8));

      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        const bx = a.x + (b.x - a.x) * t;
        const by = a.y + (b.y - a.y) * t;

        // 1. Staggered 2.5D beveled bricks & flagstones across the roadbed
        const brickCount = rand() < 0.72 ? 2 : 1;
        for (let bc = 0; bc < brickCount; bc++) {
          const laneFrac = brickCount === 2 ? (bc === 0 ? -0.26 : 0.26) : 0;
          const off = (laneFrac + (rand() - 0.5) * 0.24) * (roadWidth - 10);
          const fx = bx + nx * off;
          const fy = by + ny * off;
          const sw = 6.2 + rand() * 4.4;
          const sh = 3.6 + rand() * 2.4;
          ctx.save();
          ctx.translate(fx, fy);
          ctx.rotate(segAngle + (rand() - 0.5) * 0.28);

          // Recessed mortar shadow
          ctx.fillStyle = 'rgba(72, 50, 20, 0.34)';
          ctx.beginPath();
          ctx.roundRect(-sw / 2 + 0.8, -sh / 2 + 1.0, sw, sh, 1.5);
          ctx.fill();

          // Warm sandstone / terracotta / weathered slate brick face
          const tone = rand();
          ctx.fillStyle =
            tone > 0.65
              ? '#cbb282'
              : tone > 0.32
                ? '#b89b6a'
                : tone > 0.12
                  ? '#a38d74'
                  : '#d4be92';
          ctx.strokeStyle = 'rgba(64, 44, 18, 0.64)';
          ctx.lineWidth = 1.05;
          ctx.beginPath();
          ctx.roundRect(-sw / 2, -sh / 2, sw, sh, 1.5);
          ctx.fill();
          ctx.stroke();

          // Sunlit top-left brick bevel highlight
          ctx.fillStyle = 'rgba(255, 248, 222, 0.48)';
          ctx.fillRect(-sw / 2 + 1.0, -sh / 2 + 0.7, sw * 0.62, sh * 0.3);
          ctx.restore();
        }

        // 2. Abundant multi-toned gravel & small pebbles packed between bricks
        const gravelCount = 3 + Math.floor(rand() * 3);
        for (let g = 0; g < gravelCount; g++) {
          const off = (rand() - 0.5) * (roadWidth - 6);
          const gx = bx + nx * off + (rand() - 0.5) * 3;
          const gy = by + ny * off + (rand() - 0.5) * 3;
          const gr = 1.1 + rand() * 1.7;
          const gTone = rand();
          ctx.fillStyle =
            gTone > 0.66
              ? '#9a8052'
              : gTone > 0.35
                ? '#7e8690'
                : gTone > 0.15
                  ? '#b89c6a'
                  : '#efe0b8';
          ctx.strokeStyle = 'rgba(42, 30, 14, 0.45)';
          ctx.lineWidth = 0.65;
          ctx.beginPath();
          ctx.ellipse(gx, gy, gr * 1.2, gr * 0.85, rand() * Math.PI, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }

        // Detailed 2.5D overhanging grass blades, clover cushions, wildflowers & curb pebbles along both roadbanks
        for (const side of [-1, 1]) {
          const distFromCenter = roadWidth * 0.5 + 3.2 + rand() * 5.0;
          const ex = bx + nx * side * distFromCenter;
          const ey = by + ny * side * distFromCenter;
          if (minDistToRoads({ x: ex, y: ey }, map) < roadWidth * 0.47) continue;
          if (minDistToRivers({ x: ex, y: ey }, map) < 38) continue;

          const roll = rand();
          if (roll < 0.12) {
            // Faceted slate curb pebble tucked into the grass-road seam
            ctx.save();
            ctx.translate(ex, ey);
            ctx.rotate(segAngle + (rand() - 0.5) * 0.4);
            ctx.fillStyle = 'rgba(24, 44, 10, 0.36)';
            ctx.beginPath();
            ctx.ellipse(1.2, 1.6, 4.0, 2.5, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = rand() > 0.5 ? '#828d99' : '#656f7a';
            ctx.strokeStyle = '#242a30';
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.ellipse(0, 0, 3.6, 2.2, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = '#aeb9c4';
            ctx.beginPath();
            ctx.ellipse(-0.9, -0.6, 1.6, 0.9, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          } else if (roll < 0.72) {
            // Detailed multi-blade overhanging grass tuft sitting on the embankment lip
            ctx.save();
            ctx.translate(ex, ey);
            ctx.lineCap = 'round';
            const sScale = 0.8 + rand() * 0.45;
            ctx.scale(sScale, sScale);

            ctx.fillStyle = 'rgba(30, 58, 12, 0.35)';
            ctx.beginPath();
            ctx.ellipse(0, 1.8, 5.2, 2.0, 0, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = '#284a0e';
            ctx.lineWidth = 2.1;
            ctx.beginPath();
            ctx.moveTo(-3.2, 1.0);
            ctx.quadraticCurveTo(-4.2, -2.5, -5.2, -4.6);
            ctx.moveTo(0, 1.2);
            ctx.quadraticCurveTo(-0.3, -3.2, 0.2, -6.2);
            ctx.moveTo(3.0, 1.0);
            ctx.quadraticCurveTo(4.0, -2.2, 5.0, -4.2);
            ctx.stroke();

            ctx.strokeStyle = rand() > 0.45 ? '#96db42' : '#6eb826';
            ctx.lineWidth = 1.25;
            ctx.stroke();

            if (rand() < 0.16) {
              ctx.fillStyle = rand() > 0.45 ? '#fef08a' : '#ffffff';
              ctx.beginPath();
              ctx.arc((rand() - 0.5) * 4, -3.5 - rand() * 2, 1.25, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          } else if (roll < 0.92) {
            // Soft layered clover/moss cushion along road shoulder
            ctx.save();
            ctx.translate(ex, ey);
            ctx.fillStyle = '#3b6816';
            ctx.beginPath();
            ctx.ellipse(0, 0.6, 4.4, 2.8, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#7ac230';
            ctx.beginPath();
            ctx.ellipse(-0.7, -0.5, 3.0, 1.9, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
          }
        }
      }
    }
  }
}

function drawGothicBridges(ctx: CanvasRenderingContext2D, map: MapConfig): void {
  for (const bridge of map.bridges) {
    ctx.save();
    ctx.translate(bridge.position.x, bridge.position.y);
    ctx.rotate(bridge.angleRad);

    const halfL = bridge.length / 2;
    const halfW = bridge.width / 2;

    // Deep cast shadow over river gorge
    ctx.fillStyle = 'rgba(6, 16, 28, 0.62)';
    ctx.fillRect(-halfL + 5, -halfW + 8, bridge.length, bridge.width + 8);

    // 3D warm timber-and-sandstone bridge underside face
    ctx.fillStyle = '#6b421a';
    ctx.strokeStyle = '#2e1808';
    ctx.lineWidth = 2.4;
    ctx.fillRect(-halfL, halfW - 2, bridge.length, 11);
    ctx.strokeRect(-halfL, halfW - 2, bridge.length, 11);

    // Sunlit honey-oak timber deck planks
    ctx.fillStyle = '#c4863c';
    ctx.fillRect(-halfL, -halfW, bridge.length, bridge.width);
    ctx.strokeRect(-halfL, -halfW, bridge.length, bridge.width);

    // Bright sunlit center timber strip
    ctx.fillStyle = '#e2ab5c';
    ctx.fillRect(-halfL + 3, -halfW + 4, bridge.length - 6, bridge.width - 8);

    // Crisp plank seam lines
    ctx.strokeStyle = '#5c3714';
    ctx.lineWidth = 1.6;
    for (let x = -halfL + 10; x < halfL - 2; x += 11) {
      ctx.beginPath();
      ctx.moveTo(x, -halfW + 3);
      ctx.lineTo(x, halfW - 3);
      ctx.stroke();
    }

    // Thick carved oak railings with gold trim
    for (const py of [-halfW - 7, halfW - 2]) {
      ctx.fillStyle = '#7c4c20';
      ctx.strokeStyle = '#2e1808';
      ctx.lineWidth = 2.2;
      ctx.fillRect(-halfL - 4, py, bridge.length + 8, 8);
      ctx.strokeRect(-halfL - 4, py, bridge.length + 8, 8);
      ctx.fillStyle = '#f2c879';
      ctx.fillRect(-halfL - 2, py + 1.2, bridge.length + 4, 2.2);
    }

    // 4 Corner gothic bollards crowned with antique-brass warm lanterns!
    for (const px of [-halfL - 5, halfL - 5]) {
      for (const py of [-halfW - 10, halfW - 3]) {
        ctx.fillStyle = '#6c717d';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 2;
        ctx.fillRect(px, py, 10, 12);
        ctx.strokeRect(px, py, 10, 12);

        // Warm golden lantern glow halo
        const lx = px + 5;
        const ly = py + 5;
        const lGlow = ctx.createRadialGradient(lx, ly, 1, lx, ly, 14);
        lGlow.addColorStop(0, 'rgba(254, 240, 138, 0.78)');
        lGlow.addColorStop(0.45, 'rgba(245, 158, 11, 0.34)');
        lGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
        ctx.fillStyle = lGlow;
        ctx.beginPath();
        ctx.arc(lx, ly, 14, 0, Math.PI * 2);
        ctx.fill();

        // Brass cap & amber flame core
        ctx.fillStyle = '#eab308';
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(lx, ly, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    ctx.restore();
  }
}

function drawAbyssalCavePortals(ctx: CanvasRenderingContext2D, map: MapConfig): void {
  for (const portal of map.spawnPortals) {
    const { x, y } = portal.position;
    ctx.save();
    ctx.translate(x, y);

    // Jagged dark-basalt cliff face
    ctx.fillStyle = '#3b3736';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(-6, 2, 38, -Math.PI * 0.55, Math.PI * 0.55);
    ctx.lineTo(-44, 38);
    ctx.lineTo(-44, -36);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Faceted cel-shaded stone bevel
    ctx.fillStyle = '#5c5856';
    ctx.beginPath();
    ctx.arc(-8, -4, 31, -Math.PI * 0.5, Math.PI * 0.22);
    ctx.lineTo(-42, 12);
    ctx.lineTo(-42, -33);
    ctx.closePath();
    ctx.fill();

    // Carved gothic stone archway with individual radial voussoir blocks
    ctx.fillStyle = '#18141a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(2, 3, 19, 23, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    for (let v = 0; v < 9; v++) {
      const va = -Math.PI * 0.95 + (v / 8) * Math.PI * 1.1;
      const vx = 2 + Math.cos(va) * 20.5;
      const vy = 3 + Math.sin(va) * 24;
      ctx.save();
      ctx.translate(vx, vy);
      ctx.rotate(va + Math.PI * 0.5);
      ctx.fillStyle = v % 2 === 0 ? '#78716c' : '#57534e';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.fillRect(-4.5, -3.5, 9, 7);
      ctx.strokeRect(-4.5, -3.5, 9, 7);
      ctx.restore();
    }

    // Eerie deep abyssal violet-emerald glow inside cavern mouth
    const portalGlow = ctx.createRadialGradient(-1, 4, 2, 0, 4, 17);
    portalGlow.addColorStop(0, 'rgba(168, 85, 247, 0.62)');
    portalGlow.addColorStop(0.55, 'rgba(15, 23, 42, 0.88)');
    portalGlow.addColorStop(1, '#07060a');
    ctx.fillStyle = portalGlow;
    ctx.beginPath();
    ctx.ellipse(-1, 5, 13, 17, 0, 0, Math.PI * 2);
    ctx.fill();

    // Warm iron wall torch beside portal mouth
    for (const ty of [-12, 16]) {
      const tGlow = ctx.createRadialGradient(24, ty, 1, 24, ty, 11);
      tGlow.addColorStop(0, 'rgba(253, 224, 71, 0.85)');
      tGlow.addColorStop(0.5, 'rgba(249, 115, 22, 0.4)');
      tGlow.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = tGlow;
      ctx.beginPath();
      ctx.arc(24, ty, 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(24, ty, 2.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Deep mossy highland overhang cap
    ctx.fillStyle = '#384c24';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(-8, -28, 30, 12, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#627d39';
    ctx.beginPath();
    ctx.ellipse(-10, -30, 22, 6, -0.08, 0, Math.PI * 2);
    ctx.fill();

    // Iron-rimmed skull keystone
    ctx.fillStyle = '#e7e0d0';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(10, -23, 7.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#151210';
    ctx.beginPath();
    ctx.arc(8, -23, 1.8, 0, Math.PI * 2);
    ctx.arc(12.2, -23, 1.8, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function drawAtmosphericOverlay(ctx: CanvasRenderingContext2D, map: MapConfig): void {
  const { width, height } = map;

  // Bright warm sunlit coastal bloom on east & upper-left (just like the sunlit island reference!)
  const sunEast = ctx.createRadialGradient(
    width * 0.88,
    height * 0.42,
    18,
    width * 0.88,
    height * 0.42,
    width * 0.34,
  );
  sunEast.addColorStop(0, 'rgba(255, 250, 210, 0.36)');
  sunEast.addColorStop(0.45, 'rgba(255, 226, 130, 0.14)');
  sunEast.addColorStop(1, 'rgba(255, 226, 130, 0)');
  ctx.fillStyle = sunEast;
  ctx.fillRect(0, 0, width, height);

  const sunTop = ctx.createRadialGradient(
    width * 0.3,
    height * 0.12,
    15,
    width * 0.3,
    height * 0.12,
    width * 0.42,
  );
  sunTop.addColorStop(0, 'rgba(255, 248, 200, 0.22)');
  sunTop.addColorStop(1, 'rgba(255, 248, 200, 0)');
  ctx.fillStyle = sunTop;
  ctx.fillRect(0, 0, width, height);
}

function collectYSerializableProps(map: MapConfig, rand: () => number): BakedMapProp[] {
  const props: BakedMapProp[] = [];
  const { width, height } = map;

  const propTheme = map.theme ?? 'highland';

  for (const obs of map.obstacles) {
    if (obs.kind === 'trees') {
      for (let i = 0; i < 4; i++) {
        const ox = (i - 1.5) * (obs.radiusX * 0.55);
        const oy = ((i % 2) - 0.5) * (obs.radiusY * 0.55);
        const tx = obs.position.x + ox;
        const ty = obs.position.y + oy;
        props.push({
          kind: 'tree',
          theme: propTheme,
          x: tx,
          y: ty,
          sortY: ty + 10,
          scale: 0.94 + rand() * 0.28,
          radiusX: 18,
          radiusY: 18,
          rotation: rand() > 0.5 ? 1 : -1,
          variant: Math.floor(rand() * 4),
          swayPhase: rand() * Math.PI * 2,
        });
      }
    } else {
      props.push({
        kind: obs.kind,
        theme: propTheme,
        x: obs.position.x,
        y: obs.position.y,
        sortY: obs.position.y + obs.radiusY * 0.45,
        scale: 1,
        radiusX: obs.radiusX,
        radiusY: obs.radiusY,
        rotation: obs.rotation ?? 0,
        variant: 0,
        swayPhase: 0,
      });
    }
  }

  for (let x = 20; x <= width - 20; x += 36) {
    for (const yBase of [18, 44, height - 42, height - 16]) {
      const tx = x + (rand() - 0.5) * 18;
      const ty = yBase + (rand() - 0.5) * 12;
      const pt = { x: tx, y: ty };
      if (minDistToRoads(pt, map) < map.roadWidth * 0.95 + 16) continue;
      if (minDistToRivers(pt, map) < 52) continue;
      if (minDistToNodesAndLandmarks(pt, map) < 58) continue;
      props.push({
        kind: 'tree',
        theme: propTheme,
        x: tx,
        y: ty,
        sortY: ty + 10,
        scale: 0.9 + rand() * 0.34,
        radiusX: 18,
        radiusY: 18,
        rotation: rand() > 0.5 ? 1 : -1,
        variant: Math.floor(rand() * 4),
        swayPhase: rand() * Math.PI * 2,
      });
    }
  }

  for (let y = 160; y <= height - 160; y += 36) {
    for (const xBase of [22, 54]) {
      const tx = xBase + (rand() - 0.5) * 14;
      const ty = y + (rand() - 0.5) * 16;
      const pt = { x: tx, y: ty };
      if (minDistToRoads(pt, map) < map.roadWidth * 0.95 + 16) continue;
      if (minDistToRivers(pt, map) < 52) continue;
      if (minDistToNodesAndLandmarks(pt, map) < 58) continue;
      props.push({
        kind: 'tree',
        theme: propTheme,
        x: tx,
        y: ty,
        sortY: ty + 10,
        scale: 0.92 + rand() * 0.32,
        radiusX: 18,
        radiusY: 18,
        rotation: rand() > 0.5 ? 1 : -1,
        variant: Math.floor(rand() * 4),
        swayPhase: rand() * Math.PI * 2,
      });
    }
  }

  return props;
}

/**
 * Draws an elevated 2.5D hand-inked dark-fantasy prop (moody cel-shaded pines/oaks,
 * chiseled basalt cliffs, or gothic rune-carved temple ruins) during Y-Sort pass!
 */
function drawGlacialTerrain(
  ctx: CanvasRenderingContext2D,
  map: MapConfig,
  rand: () => number,
): void {
  const { width, height } = map;

  // 1. Crisp arctic snowfield & deep glacier base gradient
  const grad = ctx.createRadialGradient(
    width * 0.45,
    height * 0.42,
    80,
    width * 0.5,
    height * 0.5,
    width * 0.85,
  );
  grad.addColorStop(0, '#5a94bc');
  grad.addColorStop(0.42, '#3d749c');
  grad.addColorStop(0.78, '#234f73');
  grad.addColorStop(1, '#13314c');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // 2. Wind-swept snowfield drifts (layered powder snow banks with sunlit crests)
  for (let i = 0; i < 68; i++) {
    const sx = rand() * width;
    const sy = rand() * height;
    const rx = 55 + rand() * 140;
    const ry = 22 + rand() * 58;
    const rot = (rand() - 0.5) * 0.45;
    ctx.save();
    ctx.translate(sx, sy);
    ctx.rotate(rot);

    // Subtle cool glacier shadow under drift
    ctx.fillStyle = 'rgba(12, 42, 72, 0.22)';
    ctx.beginPath();
    ctx.ellipse(4, 6, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Powder snow drift body
    const driftGrad = ctx.createLinearGradient(0, -ry, 0, ry);
    driftGrad.addColorStop(0, i % 3 === 0 ? 'rgba(240, 249, 255, 0.42)' : 'rgba(214, 240, 255, 0.32)');
    driftGrad.addColorStop(0.65, 'rgba(153, 210, 242, 0.18)');
    driftGrad.addColorStop(1, 'rgba(56, 132, 184, 0.08)');
    ctx.fillStyle = driftGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp sunlit snow-crest rim
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.26)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.14, rx * 0.85, ry * 0.72, 0, Math.PI * 1.12, Math.PI * 1.88);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Exposed glacial blue-ice sheets & crystalline fracture lines
  for (let i = 0; i < 32; i++) {
    const ix = rand() * width;
    const iy = rand() * height;
    const ir = 26 + rand() * 52;
    ctx.save();
    ctx.translate(ix, iy);
    ctx.rotate(rand() * Math.PI);

    ctx.fillStyle = i % 2 === 0 ? 'rgba(56, 189, 248, 0.22)' : 'rgba(14, 165, 233, 0.18)';
    ctx.beginPath();
    const sides = 5 + Math.floor(rand() * 3);
    for (let s = 0; s < sides; s++) {
      const ang = (s / sides) * Math.PI * 2;
      const rad = ir * (0.72 + rand() * 0.35);
      const px = Math.cos(ang) * rad;
      const py = Math.sin(ang) * rad * 0.62;
      if (s === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();

    // Glacial ice fracture / crevasse hairline
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.48)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(-ir * 0.55, -ir * 0.1);
    ctx.lineTo(-ir * 0.1, ir * 0.12);
    ctx.lineTo(ir * 0.45, -ir * 0.08);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Scattered frost sparkles & snow-dusted ice pebbles
  for (let i = 0; i < 180; i++) {
    const fx = rand() * width;
    const fy = rand() * height;
    const fr = 1.2 + rand() * 2.4;
    ctx.fillStyle = i % 4 === 0 ? 'rgba(255, 255, 255, 0.72)' : 'rgba(186, 230, 253, 0.45)';
    ctx.beginPath();
    ctx.arc(fx, fy, fr, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Packed-snow & frosted-slate roads (high contrast for path readability)
  for (const path of map.paths) {
    const smoothed = smoothPathWaypoints(path.waypoints, 4);
    if (smoothed.length < 2) continue;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const traceRoad = () => {
      ctx.beginPath();
      ctx.moveTo(smoothed[0].x, smoothed[0].y);
      for (let i = 1; i < smoothed.length; i++) {
        ctx.lineTo(smoothed[i].x, smoothed[i].y);
      }
    };

    // Deep icy shadow border
    traceRoad();
    ctx.strokeStyle = '#0c2238';
    ctx.lineWidth = map.roadWidth + 14;
    ctx.stroke();

    // Snow-bank outer rim
    traceRoad();
    ctx.strokeStyle = '#bae6fd';
    ctx.lineWidth = map.roadWidth + 6;
    ctx.stroke();

    // Frosted slate-stone roadbed
    traceRoad();
    ctx.strokeStyle = '#4b6580';
    ctx.lineWidth = map.roadWidth;
    ctx.stroke();

    // Packed snow-ice center track
    traceRoad();
    ctx.strokeStyle = '#7ea0bd';
    ctx.lineWidth = map.roadWidth * 0.68;
    ctx.stroke();

    // Subtle icy cobble joints & center track dashes
    traceRoad();
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.55)';
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 14]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}

function drawThemedTerrain(
  ctx: CanvasRenderingContext2D,
  map: MapConfig,
  rand: () => number,
  theme: 'volcanic' | 'glacial' | 'necropolis',
): void {
  if (theme === 'glacial') {
    drawGlacialTerrain(ctx, map, rand);
    return;
  }
  const { width, height } = map;

  const palettes = {
    volcanic: {
      bgTop: '#1f120e',
      bgMid: '#2b1610',
      bgBot: '#160b08',
      speck1: 'rgba(249, 115, 22, 0.16)',
      speck2: 'rgba(120, 53, 15, 0.25)',
      riverOuter: '#7c2d12',
      riverMid: '#ea580c',
      riverCore: '#fde047',
      roadBorder: '#1c100c',
      roadFill: '#44261c',
      roadInner: '#6b3623',
      roadTrim: 'rgba(251, 146, 60, 0.35)',
    },
    glacial: {
      bgTop: '#0f2537',
      bgMid: '#1a3a52',
      bgBot: '#0b1c2c',
      speck1: 'rgba(186, 230, 253, 0.2)',
      speck2: 'rgba(56, 189, 248, 0.15)',
      riverOuter: '#0c4a6e',
      riverMid: '#0284c7',
      riverCore: '#bae6fd',
      roadBorder: '#0f172a',
      roadFill: '#475569',
      roadInner: '#94a3b8',
      roadTrim: 'rgba(186, 230, 253, 0.45)',
    },
    necropolis: {
      bgTop: '#140f1d',
      bgMid: '#1f162b',
      bgBot: '#0d0914',
      speck1: 'rgba(74, 222, 128, 0.14)',
      speck2: 'rgba(168, 85, 247, 0.16)',
      riverOuter: '#064e3b',
      riverMid: '#10b981',
      riverCore: '#86efac',
      roadBorder: '#0f0a16',
      roadFill: '#332940',
      roadInner: '#4c3f5e',
      roadTrim: 'rgba(192, 132, 252, 0.35)',
    },
  }[theme];

  // 1. Base ground gradient
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, palettes.bgTop);
  grad.addColorStop(0.5, palettes.bgMid);
  grad.addColorStop(1, palettes.bgBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // 2. Surface patches & cracks
  for (let i = 0; i < 160; i++) {
    const px = rand() * width;
    const py = rand() * height;
    const rx = 18 + rand() * 44;
    const ry = 10 + rand() * 24;
    ctx.fillStyle = i % 2 === 0 ? palettes.speck1 : palettes.speck2;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Themed River (lava / ice / styx)
  for (const river of map.rivers) {
    if (river.points.length < 2) continue;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const traceRiver = () => {
      ctx.beginPath();
      ctx.moveTo(river.points[0].x, river.points[0].y);
      for (let i = 1; i < river.points.length; i++) {
        ctx.lineTo(river.points[i].x, river.points[i].y);
      }
    };

    traceRiver();
    ctx.strokeStyle = palettes.riverOuter;
    ctx.lineWidth = river.width + 14;
    ctx.stroke();

    traceRiver();
    ctx.strokeStyle = palettes.riverMid;
    ctx.lineWidth = river.width;
    ctx.stroke();

    traceRiver();
    ctx.strokeStyle = palettes.riverCore;
    ctx.lineWidth = river.width * 0.36;
    ctx.stroke();
    ctx.restore();
  }

  // 4. Themed Roads
  for (const path of map.paths) {
    const smoothed = smoothPathWaypoints(path.waypoints, 4);
    if (smoothed.length < 2) continue;
    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    const traceRoad = () => {
      ctx.beginPath();
      ctx.moveTo(smoothed[0].x, smoothed[0].y);
      for (let i = 1; i < smoothed.length; i++) {
        ctx.lineTo(smoothed[i].x, smoothed[i].y);
      }
    };

    traceRoad();
    ctx.strokeStyle = palettes.roadBorder;
    ctx.lineWidth = map.roadWidth + 12;
    ctx.stroke();

    traceRoad();
    ctx.strokeStyle = palettes.roadFill;
    ctx.lineWidth = map.roadWidth;
    ctx.stroke();

    traceRoad();
    ctx.strokeStyle = palettes.roadInner;
    ctx.lineWidth = map.roadWidth * 0.68;
    ctx.stroke();

    traceRoad();
    ctx.strokeStyle = palettes.roadTrim;
    ctx.lineWidth = 2;
    ctx.setLineDash([10, 14]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();
  }
}

export function drawBakedProp25D(
  ctx: CanvasRenderingContext2D,
  prop: BakedMapProp,
  time: number,
): void {
  if (prop.theme === 'mechanic') {
    drawMechanicProp25D(ctx, prop, time);
    return;
  }
  if (prop.kind === 'tree') {
    if (prop.theme === 'volcanic') {
      ctx.save();
      ctx.translate(prop.x, prop.y);
      const s = prop.scale;
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.beginPath();
      ctx.ellipse(3, 6, 16 * s, 8 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#292524';
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-10 * s, 4);
      ctx.lineTo(-3 * s, -34 * s);
      ctx.lineTo(5 * s, -26 * s);
      ctx.lineTo(11 * s, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
      return;
    }
    if (prop.theme === 'glacial') {
      ctx.save();
      ctx.translate(prop.x, prop.y);
      const s = prop.scale;
      const sway = Math.sin(time * 1.4 + prop.swayPhase) * 1.1;

      // Grounded snow-shadow
      ctx.fillStyle = 'rgba(10, 32, 56, 0.42)';
      ctx.beginPath();
      ctx.ellipse(3, 6, 17 * s, 8 * s, 0, 0, Math.PI * 2);
      ctx.fill();

      if (prop.variant === 3) {
        // Crystalline glacial ice spire
        ctx.fillStyle = '#0284c7';
        ctx.strokeStyle = '#0c2d48';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-12 * s, 4);
        ctx.lineTo(-4 * s + sway * 0.4, -34 * s);
        ctx.lineTo(2 * s + sway * 0.4, -38 * s);
        ctx.lineTo(12 * s, 4);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Sunlit left ice facet
        ctx.fillStyle = '#7dd3fc';
        ctx.beginPath();
        ctx.moveTo(-10 * s, 3);
        ctx.lineTo(-4 * s + sway * 0.4, -33 * s);
        ctx.lineTo(1 * s + sway * 0.4, -36 * s);
        ctx.lineTo(-1 * s, 3);
        ctx.closePath();
        ctx.fill();

        // Crisp specular highlight
        ctx.strokeStyle = '#f0f9ff';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(-4 * s + sway * 0.4, -31 * s);
        ctx.lineTo(-1 * s, -6 * s);
        ctx.stroke();
      } else {
        // 2.5D Snow-Draped Arctic Pine
        ctx.fillStyle = '#3f2e21';
        ctx.fillRect(-3 * s, -4 * s, 6 * s, 9 * s);

        const tiers = [
          { y: -4 * s, w: 15 * s, h: 16 * s },
          { y: -14 * s, w: 12 * s, h: 15 * s },
          { y: -23 * s, w: 9 * s, h: 14 * s },
        ];
        for (let t = 0; t < tiers.length; t++) {
          const tier = tiers[t];
          const sx = sway * (0.35 + t * 0.3);
          // Deep frosted pine bough
          ctx.fillStyle = '#164e63';
          ctx.strokeStyle = '#0c2d48';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(-tier.w + sx * 0.4, tier.y);
          ctx.lineTo(sx, tier.y - tier.h);
          ctx.lineTo(tier.w + sx * 0.4, tier.y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // Thick powder-snow cap on bough
          ctx.fillStyle = '#e0f2fe';
          ctx.beginPath();
          ctx.moveTo(-tier.w * 0.72 + sx * 0.5, tier.y - tier.h * 0.32);
          ctx.lineTo(sx, tier.y - tier.h);
          ctx.lineTo(tier.w * 0.72 + sx * 0.5, tier.y - tier.h * 0.32);
          ctx.quadraticCurveTo(sx, tier.y - tier.h * 0.14, -tier.w * 0.72 + sx * 0.5, tier.y - tier.h * 0.32);
          ctx.fill();
        }
      }
      ctx.restore();
      return;
    }
    if (prop.theme === 'necropolis') {
      ctx.save();
      ctx.translate(prop.x, prop.y);
      const s = prop.scale;
      ctx.fillStyle = 'rgba(8,4,16,0.48)';
      ctx.beginPath();
      ctx.ellipse(3, 6, 15 * s, 7 * s, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#4c1d95';
      ctx.lineWidth = 4 * s;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(0, 4);
      ctx.lineTo(-2 * s, -28 * s);
      ctx.moveTo(-1 * s, -16 * s);
      ctx.lineTo(-12 * s, -26 * s);
      ctx.moveTo(-1 * s, -20 * s);
      ctx.lineTo(11 * s, -29 * s);
      ctx.stroke();
      ctx.fillStyle = '#4ade80';
      ctx.beginPath();
      ctx.arc(-12 * s, -26 * s, 2.5, 0, Math.PI * 2);
      ctx.arc(11 * s, -29 * s, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }
    drawHighResForestTree(ctx, prop, time);
    return;
  }

  if (prop.kind === 'cliff') {
    if (prop.theme === 'glacial') {
      // 2.5D Faceted Glacial Iceberg with Snow-Draped Cap
      ctx.save();
      ctx.translate(prop.x, prop.y);
      const rx = prop.radiusX * 0.94;
      const ry = prop.radiusY * 0.85;

      // Grounded icy shadow
      ctx.fillStyle = 'rgba(8, 28, 48, 0.45)';
      ctx.beginPath();
      ctx.ellipse(7, 14, rx * 1.06, ry * 0.88, 0, 0, Math.PI * 2);
      ctx.fill();

      const drawIcePoly = (pts: Array<[number, number]>, fill: string, strokeCol = '#0c2d48', lw = 2) => {
        ctx.fillStyle = fill;
        ctx.strokeStyle = strokeCol;
        ctx.lineWidth = lw;
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      };

      // Left sunlit cyan ice wall
      drawIcePoly(
        [
          [-rx, 2],
          [-rx * 0.56, ry * 0.86],
          [-rx * 0.06, ry * 0.96],
          [-rx * 0.12, -ry * 0.25],
          [-rx * 0.86, -ry * 0.36],
        ],
        '#7dd3fc',
      );
      // Center deep glacier blue facet
      drawIcePoly(
        [
          [-rx * 0.12, -ry * 0.25],
          [-rx * 0.06, ry * 0.96],
          [rx * 0.54, ry * 0.84],
          [rx * 0.5, -ry * 0.28],
        ],
        '#0284c7',
      );
      // Right shadow sapphire facet
      drawIcePoly(
        [
          [rx * 0.5, -ry * 0.28],
          [rx * 0.54, ry * 0.84],
          [rx, 4],
          [rx * 0.88, -ry * 0.42],
        ],
        '#0c4a6e',
      );

      // Crystalline ice-crack highlights
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-rx * 0.48, -ry * 0.12);
      ctx.lineTo(-rx * 0.38, ry * 0.45);
      ctx.moveTo(rx * 0.2, -ry * 0.08);
      ctx.lineTo(rx * 0.28, ry * 0.52);
      ctx.stroke();

      // Thick powder-snow plateau cap
      ctx.fillStyle = '#e0f2fe';
      ctx.strokeStyle = '#0369a1';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(-1, -ry * 0.46, rx * 0.86, ry * 0.52, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.ellipse(-rx * 0.12, -ry * 0.52, rx * 0.56, ry * 0.3, -0.08, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return;
    }

    // High-Precision 2.5D Faceted Isometric Rock Mesa with Chiseled Strata, Moss Vines & Grassy Cap
    ctx.save();
    ctx.translate(prop.x, prop.y);
    const rx = prop.radiusX * 0.94;
    const ry = prop.radiusY * 0.82;

    // Deep grounded cast shadow
    ctx.fillStyle = 'rgba(10, 14, 10, 0.5)';
    ctx.beginPath();
    ctx.ellipse(8, 15, rx * 1.06, ry * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();

    // Faceted 2.5D Cliff Body (Left sunlit plane, center mid-tone plane, right shadow plane)
    const drawPoly = (pts: Array<[number, number]>, fill: string, strokeCol = INK, lw = 2.2) => {
      ctx.fillStyle = fill;
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = lw;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(pts[0][0], pts[0][1]);
      for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    };

    // Lower rock skirt & chiseled vertical slate-gray facets (matching 2.5D reference rocks!)
    drawPoly(
      [
        [-rx, 2],
        [-rx * 0.55, ry * 0.85],
        [-rx * 0.08, ry * 0.95],
        [-rx * 0.14, -ry * 0.18],
        [-rx * 0.88, -ry * 0.35],
      ],
      '#9aa5b1',
    );
    drawPoly(
      [
        [-rx * 0.14, -ry * 0.18],
        [-rx * 0.08, ry * 0.95],
        [rx * 0.55, ry * 0.82],
        [rx * 0.52, -ry * 0.25],
      ],
      '#6d7885',
    );
    drawPoly(
      [
        [rx * 0.52, -ry * 0.25],
        [rx * 0.55, ry * 0.82],
        [rx, 4],
        [rx * 0.88, -ry * 0.4],
      ],
      '#454e59',
    );

    // Sunlit chamfer highlight on left rock ridge
    drawPoly(
      [
        [-rx * 0.88, -ry * 0.35],
        [-rx * 0.14, -ry * 0.18],
        [-rx * 0.28, ry * 0.36],
        [-rx * 0.82, ry * 0.15],
      ],
      '#b8c2ce',
      'rgba(36, 42, 48, 0.65)',
      1.4,
    );

    // Sharp vertical rock fracture cracks
    ctx.strokeStyle = '#242a30';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.5, -ry * 0.1);
    ctx.lineTo(-rx * 0.42, ry * 0.42);
    ctx.lineTo(-rx * 0.48, ry * 0.72);
    ctx.moveTo(rx * 0.22, -ry * 0.05);
    ctx.lineTo(rx * 0.28, ry * 0.52);
    ctx.stroke();

    // Lush 2.5D Olive-Lime Grassy Plateau Cap
    ctx.fillStyle = '#5f9622';
    ctx.strokeStyle = '#25420d';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(-1, -ry * 0.46, rx * 0.86, ry * 0.52, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#92c940';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.18, -ry * 0.54, rx * 0.54, ry * 0.3, -0.1, 0, Math.PI * 2);
    ctx.fill();

    // Hanging olive-emerald moss tendrils & inked grass tufts on rim
    for (const mx of [-rx * 0.48, rx * 0.12, rx * 0.56]) {
      ctx.fillStyle = '#4e801b';
      ctx.strokeStyle = '#25420d';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(mx - 5, -ry * 0.12);
      ctx.quadraticCurveTo(mx, ry * 0.28, mx + 5, -ry * 0.08);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
    return;
  }

  // High-Precision 2.5D Broken Gothic Temple Ruins (Stepped Plinth, Fluted Columns, Rubble & Ivy!)
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.fillStyle = 'rgba(30, 20, 10, 0.44)';
  ctx.beginPath();
  ctx.ellipse(6, 12, prop.radiusX * 1.02, prop.radiusY * 0.75, 0, 0, Math.PI * 2);
  ctx.fill();

  // Stepped isometric stone temple plinth
  ctx.fillStyle = '#786b5c';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-26, 2, 52, 11, 3);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#a89984';
  ctx.beginPath();
  ctx.roundRect(-22, -3, 44, 7, 2);
  ctx.fill();
  ctx.stroke();

  // Left tall fluted gothic column with carved capital & glowing rune
  ctx.fillStyle = '#9c8c76';
  ctx.fillRect(-19, -29, 15, 28);
  ctx.strokeRect(-19, -29, 15, 28);
  ctx.fillStyle = '#d6c7b2';
  ctx.fillRect(-17, -27, 5, 24);
  // Fluting lines
  ctx.strokeStyle = 'rgba(42, 32, 20, 0.55)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-11, -26);
  ctx.lineTo(-11, -4);
  ctx.stroke();
  // Carved stepped capital
  ctx.fillStyle = '#e7d8c3';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.fillRect(-22, -34, 21, 6);
  ctx.strokeRect(-22, -34, 21, 6);
  // Glowing golden rune on column
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.85)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-11.5, -21);
  ctx.lineTo(-11.5, -10);
  ctx.moveTo(-15, -16);
  ctx.lineTo(-8, -16);
  ctx.stroke();

  // Right diagonally shattered column stump
  ctx.fillStyle = '#8f7f6a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(6, -1);
  ctx.lineTo(6, -18);
  ctx.lineTo(13, -13);
  ctx.lineTo(20, -21);
  ctx.lineTo(20, -1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#cbbba4';
  ctx.fillRect(8, -14, 4, 12);

  // Fallen beveled rubble stones & creeping emerald ivy
  for (const [rx, ry, rw, rh] of [
    [-2, 5, 9, 6],
    [16, 7, 8, 5],
  ] as Array<[number, number, number, number]>) {
    ctx.fillStyle = '#a89984';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.fillRect(rx, ry, rw, rh);
    ctx.strokeRect(rx, ry, rw, rh);
  }
  ctx.strokeStyle = '#15803d';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-19, -2);
  ctx.quadraticCurveTo(-10, -10, -17, -22);
  ctx.stroke();
  ctx.fillStyle = '#4ade80';
  ctx.beginPath();
  ctx.arc(-16, -21, 2.5, 0, Math.PI * 2);
  ctx.arc(-12, -10, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

export function drawFortress25D(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  lives: number,
  time: number,
): void {
  ctx.save();
  ctx.translate(x, y);

  // Iron-tipped dark timber palisade stakes
  ctx.fillStyle = '#573a22';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  for (const sy of [-54, -44, 44, 54]) {
    ctx.beginPath();
    ctx.moveTo(-26, sy - 6);
    ctx.lineTo(-10, sy - 6);
    ctx.lineTo(-3, sy);
    ctx.lineTo(-10, sy + 6);
    ctx.lineTo(-26, sy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Deep fortress drop shadow
  ctx.fillStyle = 'rgba(8, 12, 10, 0.58)';
  ctx.beginPath();
  ctx.ellipse(5, 16, 48, 52, 0, 0, Math.PI * 2);
  ctx.fill();

  // Main Gothic Slate Citadel Keep with bold ink block masonry
  const wallGrad = ctx.createLinearGradient(-30, -44, 32, 44);
  wallGrad.addColorStop(0, '#8b93a1');
  wallGrad.addColorStop(0.5, '#5b6370');
  wallGrad.addColorStop(1, '#373d47');
  ctx.fillStyle = wallGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.fillRect(-30, -44, 62, 88);
  ctx.strokeRect(-30, -44, 62, 88);

  // Sunlit front stone bevel
  ctx.fillStyle = 'rgba(226, 232, 240, 0.25)';
  ctx.fillRect(-27, -41, 13, 82);

  // Subtle horizontal masonry lines
  ctx.strokeStyle = 'rgba(21, 18, 16, 0.45)';
  ctx.lineWidth = 1.4;
  for (const my of [-26, -8, 10, 28]) {
    ctx.beginPath();
    ctx.moveTo(-29, my);
    ctx.lineTo(31, my);
    ctx.stroke();
  }

  // Twin Gothic Corner Turrets with Royal Cobalt Roofs & Antique Gold Spires
  for (const ty of [-46, 22]) {
    ctx.fillStyle = '#474e5c';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.8;
    ctx.fillRect(-34, ty, 30, 24);
    ctx.strokeRect(-34, ty, 30, 24);
    // Gold cornice trim
    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(-34, ty, 30, 3.2);

    const roofGrad = ctx.createLinearGradient(-36, ty - 16, -2, ty);
    roofGrad.addColorStop(0, '#3b82f6');
    roofGrad.addColorStop(0.55, '#1d4ed8');
    roofGrad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = roofGrad;
    ctx.beginPath();
    ctx.moveTo(-36, ty);
    ctx.lineTo(-19, ty - 17);
    ctx.lineTo(-2, ty);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Antique gold turret finial
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(-19, ty - 17, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Heavy Iron-Bound Oak Portcullis Gate
  ctx.fillStyle = '#422512';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.8;
  ctx.beginPath();
  ctx.arc(-28, 0, 16.5, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(-30, 16.5);
  ctx.lineTo(-30, -16.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gold-rimmed iron portcullis bars
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-29, -8);
  ctx.lineTo(-14, -8);
  ctx.moveTo(-29, 0);
  ctx.lineTo(-12, 0);
  ctx.moveTo(-29, 8);
  ctx.lineTo(-14, 8);
  ctx.stroke();

  // Battlement Crenellations
  ctx.fillStyle = '#94a3b8';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  for (const cy of [-20, -4, 12]) {
    ctx.fillRect(14, cy, 12, 10);
    ctx.strokeRect(14, cy, 12, 10);
  }

  // Flickering Warm Iron Gate Braziers
  const flicker = Math.sin(time * 16) * 1.6;
  for (const ty of [-22, 22]) {
    const glow = ctx.createRadialGradient(-31, ty, 2, -31, ty, 17 + flicker);
    glow.addColorStop(0, 'rgba(254, 240, 138, 0.72)');
    glow.addColorStop(0.45, 'rgba(249, 115, 22, 0.42)');
    glow.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(-31, ty, 17 + flicker, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(-31, ty, 4.8 + flicker * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(-31, ty - 1, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wind-fluttering Royal Blue & Gold War Banners
  const wave = Math.sin(time * 7.5) * 3;
  for (const by of [-62, 6]) {
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-19, by);
    ctx.lineTo(-19, by - 16);
    ctx.stroke();
    ctx.fillStyle = '#1d4ed8';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-19, by - 16);
    ctx.lineTo(-2, by - 11 + wave);
    ctx.lineTo(-19, by - 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Lives counter gothic plaque
  ctx.fillStyle = 'rgba(18, 16, 20, 0.92)';
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(-24, 42, 48, 22, 6);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fca5a5';
  ctx.font = 'bold 12px system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`♥ ${lives}`, 0, 57);

  ctx.restore();
}


// ==================== 2.5D MECHANIC CITY RENDERING ====================

function drawMechanicCityBase(
  ctx: CanvasRenderingContext2D,
  map: MapConfig,
  rand: () => number,
): void {
  const { width, height } = map;

  // Brushed titanium & gunmetal steel city deck
  const bg = ctx.createRadialGradient(
    width * 0.5,
    height * 0.45,
    60,
    width * 0.5,
    height * 0.5,
    width * 0.85,
  );
  bg.addColorStop(0, '#2a3444');
  bg.addColorStop(0.55, '#1e2633');
  bg.addColorStop(1, '#121822');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  // Interlocking steel floor plates with beveled seams & corner rivets
  const tile = 78;
  ctx.save();
  for (let x = 0; x < width; x += tile) {
    for (let y = 0; y < height; y += tile) {
      const shade = rand() > 0.5 ? 'rgba(148, 163, 184, 0.05)' : 'rgba(15, 23, 42, 0.16)';
      ctx.fillStyle = shade;
      ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);

      ctx.strokeStyle = 'rgba(15, 23, 42, 0.65)';
      ctx.lineWidth = 1.6;
      ctx.strokeRect(x + 1, y + 1, tile - 2, tile - 2);

      ctx.strokeStyle = 'rgba(148, 163, 184, 0.12)';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(x + 2, y + tile - 2);
      ctx.lineTo(x + 2, y + 2);
      ctx.lineTo(x + tile - 2, y + 2);
      ctx.stroke();

      // Corner bolts
      ctx.fillStyle = '#475569';
      for (const [bx, by] of [
        [x + 6, y + 6],
        [x + tile - 6, y + 6],
        [x + 6, y + tile - 6],
        [x + tile - 6, y + tile - 6],
      ]) {
        ctx.beginPath();
        ctx.arc(bx, by, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // Subtle glowing cyan & amber circuit conduit lines across deck
  ctx.lineWidth = 2.0;
  for (let i = 0; i < 24; i++) {
    const cx = Math.floor(rand() * (width / tile)) * tile + tile * 0.5;
    const cy = Math.floor(rand() * (height / tile)) * tile + tile * 0.5;
    if (minDistToRoads({ x: cx, y: cy }, map) < map.roadWidth * 0.9) continue;
    ctx.strokeStyle = i % 3 === 0 ? 'rgba(245, 158, 11, 0.25)' : 'rgba(56, 189, 248, 0.28)';
    ctx.beginPath();
    ctx.moveTo(cx - 26, cy);
    ctx.lineTo(cx + 26, cy);
    ctx.moveTo(cx, cy - 18);
    ctx.lineTo(cx, cy + 18);
    ctx.stroke();
  }
  ctx.restore();
}

function drawMechanicCoolantCanal(ctx: CanvasRenderingContext2D, map: MapConfig): void {
  for (const river of map.rivers) {
    if (river.points.length < 2) continue;
    const trace = (ox = 0, oy = 0) => {
      ctx.beginPath();
      river.points.forEach((pt, idx) => {
        if (idx === 0) ctx.moveTo(pt.x + ox, pt.y + oy);
        else ctx.lineTo(pt.x + ox, pt.y + oy);
      });
    };
    ctx.save();
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';

    trace(0, 0);
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = river.width + 16;
    ctx.stroke();

    trace(0, 0);
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = river.width + 10;
    ctx.stroke();

    trace(0, 0);
    ctx.strokeStyle = '#083344';
    ctx.lineWidth = river.width + 2;
    ctx.stroke();

    trace(0, 0);
    ctx.strokeStyle = '#0891b2';
    ctx.lineWidth = river.width - 4;
    ctx.stroke();

    trace(0, 0);
    ctx.strokeStyle = 'rgba(103, 232, 249, 0.72)';
    ctx.lineWidth = river.width * 0.34;
    ctx.stroke();
    ctx.restore();
  }
}

function drawMechanicRoadways(ctx: CanvasRenderingContext2D, map: MapConfig): void {
  const { paths, roadWidth } = map;
  const curvedPaths = paths.map((p) => smoothPathWaypoints(p.waypoints, 28, 6));

  const traceAll = (ox = 0, oy = 0) => {
    for (const pts of curvedPaths) {
      ctx.beginPath();
      pts.forEach((wp, idx) => {
        if (idx === 0) ctx.moveTo(wp.x + ox, wp.y + oy);
        else ctx.lineTo(wp.x + ox, wp.y + oy);
      });
      ctx.stroke();
    }
  };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Recessed armored steel trench
  ctx.strokeStyle = '#090d14';
  ctx.lineWidth = roadWidth + 14;
  traceAll(0, 0);

  // Steel curb rails with glowing cyan neon edge
  ctx.strokeStyle = '#0284c7';
  ctx.lineWidth = roadWidth + 8;
  traceAll(0, 0);

  ctx.strokeStyle = '#38bdf8';
  ctx.lineWidth = roadWidth + 4;
  traceAll(0, 0);

  // Heavy dark-steel conveyor roadbed
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = roadWidth;
  traceAll(0, 0);

  // Sunlit brushed-steel center lane
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = roadWidth - 10;
  traceAll(0, 0);

  // Dashed amber-gold center guidance line
  ctx.setLineDash([12, 10]);
  ctx.strokeStyle = 'rgba(250, 204, 21, 0.65)';
  ctx.lineWidth = 2.4;
  traceAll(0, 0);
  ctx.setLineDash([]);
  ctx.restore();
}

function drawMechanicBridges(ctx: CanvasRenderingContext2D, map: MapConfig): void {
  for (const bridge of map.bridges) {
    ctx.save();
    ctx.translate(bridge.position.x, bridge.position.y);
    ctx.rotate(bridge.angleRad);
    const hw = bridge.length / 2;
    const hh = bridge.width / 2;

    ctx.fillStyle = 'rgba(2, 6, 23, 0.65)';
    ctx.fillRect(-hw + 4, -hh + 6, bridge.length, bridge.width + 6);

    ctx.fillStyle = '#475569';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.2;
    ctx.fillRect(-hw, -hh, bridge.length, bridge.width);
    ctx.strokeRect(-hw, -hh, bridge.length, bridge.width);

    // Hazard-yellow safety rails
    for (const ry of [-hh - 5, hh - 1]) {
      ctx.fillStyle = '#eab308';
      ctx.fillRect(-hw - 2, ry, bridge.length + 4, 6);
      ctx.strokeRect(-hw - 2, ry, bridge.length + 4, 6);
    }
    ctx.restore();
  }
}

function drawMechanicSpawnGates(ctx: CanvasRenderingContext2D, map: MapConfig): void {
  for (const portal of map.spawnPortals) {
    const { x, y } = portal.position;
    ctx.save();
    ctx.translate(x, y);

    // Armored steel bunker gate
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.roundRect(-38, -32, 58, 64, 8);
    ctx.fill();
    ctx.stroke();

    // Glowing crimson hangar aperture
    const g = ctx.createRadialGradient(2, 0, 2, 2, 0, 22);
    g.addColorStop(0, 'rgba(252, 165, 165, 0.92)');
    g.addColorStop(0.55, 'rgba(220, 38, 38, 0.72)');
    g.addColorStop(1, 'rgba(15, 23, 42, 0.95)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(4, 0, 14, 22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Warning beacons
    for (const by of [-24, 24]) {
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(16, by, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawMechanicProp25D(
  ctx: CanvasRenderingContext2D,
  prop: BakedMapProp,
  time: number,
): void {
  ctx.save();
  ctx.translate(prop.x, prop.y);
  const pulse = 0.68 + Math.sin(time * 3.8 + prop.x * 0.05) * 0.32;

  if (prop.kind === 'tree') {
    // 2.5D Cyber Conduit Pylon
    const s = prop.scale;
    ctx.scale(s, s);
    ctx.fillStyle = 'rgba(2, 6, 23, 0.48)';
    ctx.beginPath();
    ctx.ellipse(2, 8, 16, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#334155';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.roundRect(-9, -28, 18, 36, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = `rgba(56, 189, 248, ${0.85 * pulse})`;
    ctx.beginPath();
    ctx.arc(0, -24, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // 2.5D Steel Reactor Silo / Turbine Generator
  const rx = prop.radiusX * 0.9;
  const ry = prop.radiusY * 0.85;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.52)';
  ctx.beginPath();
  ctx.ellipse(4, 12, rx * 1.05, ry * 0.85, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#475569';
  ctx.strokeStyle = '#0f172a';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(-rx, -ry, rx * 2, ry * 1.65, 8);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#64748b';
  ctx.beginPath();
  ctx.ellipse(0, -ry * 0.72, rx * 0.82, ry * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = prop.kind === 'cliff' ? `rgba(56, 189, 248, ${pulse})` : `rgba(250, 204, 21, ${pulse})`;
  ctx.beginPath();
  ctx.ellipse(0, -ry * 0.72, rx * 0.42, ry * 0.24, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}
