import { projectPointToSegment } from '../core/math';
import type { MapConfig, Vec2 } from '../types';
import { smoothPathWaypoints } from '../core/PathSystem';
import { drawForestFloorUndergrowth, drawHighResForestTree } from './ForestArtLibrary';

const INK = '#151210';

export interface BakedMapProp {
  kind: 'tree' | 'cliff' | 'ruin';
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

  drawHighlandBase(ctx, map, rand);
  drawInkedGrassAndStones(ctx, map, rand);
  drawGorgeRiverBase(ctx, map, rand);
  drawMedievalFlagstoneRoads(ctx, map, rand);
  drawGothicBridges(ctx, map);
  drawAbyssalCavePortals(ctx, map);
  drawForestFloorUndergrowth(ctx, map, rand);
  drawAtmosphericOverlay(ctx, map);

  const props = collectYSerializableProps(map, rand);

  // Snapshot the baked offscreen canvas into an immutable PNG HTMLImageElement so Chromium/ANGLE
  // GPU eviction or sleep/wake cycles can NEVER blank out the terrain layer!
  const groundImage = new Image();
  try {
    groundImage.src = canvas.toDataURL('image/png');
  } catch {
    // Fallback to groundCanvas if data URL export is unavailable
  }

  return { groundCanvas: canvas, groundImage, props };
}

function drawHighlandBase(
  ctx: CanvasRenderingContext2D,
  map: MapConfig,
  rand: () => number,
): void {
  const { width, height } = map;

  // Warm sun-drenched golden-ochre coastal island sand plateau!
  const grad = ctx.createRadialGradient(
    width * 0.52,
    height * 0.44,
    80,
    width * 0.5,
    height * 0.5,
    width * 0.82,
  );
  grad.addColorStop(0, '#f8dc8c');
  grad.addColorStop(0.45, '#ecc162');
  grad.addColorStop(0.82, '#dfaa46');
  grad.addColorStop(1, '#d19432');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Soft sunlit sand dune contours & warm honey-ochre relief patches
  for (let i = 0; i < 64; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const rx = 65 + rand() * 155;
    const ry = 34 + rand() * 88;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate((rand() - 0.5) * 1.1);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    if (i % 3 === 0) {
      ctx.fillStyle = 'rgba(255, 244, 192, 0.24)';
    } else if (i % 3 === 1) {
      ctx.fillStyle = 'rgba(184, 118, 28, 0.14)';
    } else {
      ctx.fillStyle = 'rgba(246, 208, 114, 0.18)';
    }
    ctx.fill();
    ctx.restore();
  }

  // Lush bright sunlit emerald-lime meadow patches in corners & around forest groves (matching reference!)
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
    const mg = ctx.createRadialGradient(-m.rx * 0.18, -m.ry * 0.2, 8, 0, 0, Math.max(m.rx, m.ry));
    mg.addColorStop(0, 'rgba(126, 214, 52, 0.92)');
    mg.addColorStop(0.58, 'rgba(84, 168, 36, 0.84)');
    mg.addColorStop(0.84, 'rgba(92, 166, 40, 0.42)');
    mg.addColorStop(1, 'rgba(92, 166, 40, 0)');
    ctx.fillStyle = mg;
    ctx.beginPath();
    ctx.ellipse(0, 0, m.rx, m.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Subtle sunlit warm sand wind-ripple strokes
  ctx.save();
  ctx.lineWidth = 1.3;
  for (let i = 0; i < 360; i++) {
    const x = rand() * width;
    const y = rand() * height;
    ctx.strokeStyle =
      i % 2 === 0 ? 'rgba(255, 247, 208, 0.2)' : 'rgba(176, 114, 28, 0.12)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 9 + rand() * 12, y - 2 - rand() * 3);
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

  // Bright coastal grass tufts scattered lightly around outer edges
  for (let i = 0; i < 190; i++) {
    const x = 18 + rand() * (width - 36);
    const y = 18 + rand() * (height - 36);
    const pt = { x, y };
    if (minDistToRoads(pt, map) < map.roadWidth * 0.95) continue;
    if (minDistToRivers(pt, map) < 46) continue;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(28, 72, 16, 0.55)';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x - 4, y + 2);
    ctx.lineTo(x - 5.5, y - 4);
    ctx.moveTo(x, y + 2);
    ctx.lineTo(x, y - 6);
    ctx.moveTo(x + 4, y + 2);
    ctx.lineTo(x + 5.5, y - 3.5);
    ctx.stroke();

    ctx.strokeStyle = rand() > 0.45 ? '#7dd432' : '#4fa822';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    ctx.restore();
  }

  // Sun-baked sandstone pebbles embedded on the golden plateau
  for (let i = 0; i < 54; i++) {
    const x = 35 + rand() * (width - 70);
    const y = 26 + rand() * (height - 52);
    const pt = { x, y };
    if (minDistToRoads(pt, map) < map.roadWidth * 0.95) continue;
    if (minDistToRivers(pt, map) < 48) continue;
    if (minDistToNodesAndLandmarks(pt, map) < 44) continue;

    const rx = 4 + rand() * 4.5;
    const ry = 2.6 + rand() * 2.4;
    const rot = (rand() - 0.5) * 0.6;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rot);

    ctx.fillStyle = 'rgba(110, 68, 16, 0.34)';
    ctx.beginPath();
    ctx.ellipse(2, 2.5, rx * 1.1, ry * 0.9, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#c49048';
    ctx.strokeStyle = '#633c12';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f2cf84';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.22, -ry * 0.26, rx * 0.55, ry * 0.42, 0, 0, Math.PI * 2);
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

    // 1. Bright sunlit golden sand plateau edge lip
    trace(0, -1);
    ctx.strokeStyle = '#fbe198';
    ctx.lineWidth = river.width + 24;
    ctx.stroke();

    // 2. Warm caramel sandstone cliff shoulder
    trace(0, 1);
    ctx.strokeStyle = '#b97b28';
    ctx.lineWidth = river.width + 18;
    ctx.stroke();

    // 3. Recessed 3D dark-brown coastal cliff wall drop-off
    trace(0, 3);
    ctx.strokeStyle = '#47290c';
    ctx.lineWidth = river.width + 13;
    ctx.stroke();

    // 4. Deep dark-teal shoreline shadow
    trace(0, 1);
    ctx.strokeStyle = '#085261';
    ctx.lineWidth = river.width + 4;
    ctx.stroke();

    // 5. Vibrant turquoise coastal water base
    trace(0, 0);
    ctx.strokeStyle = '#0f8fa1';
    ctx.lineWidth = river.width;
    ctx.stroke();

    // 6. Luminous aqua-turquoise mid-channel
    trace(0, 0);
    ctx.strokeStyle = '#24c2cb';
    ctx.lineWidth = river.width * 0.72;
    ctx.stroke();

    // 7. Bright sunlit shallow aqua center ribbon
    trace(1, -1);
    ctx.strokeStyle = 'rgba(110, 245, 240, 0.72)';
    ctx.lineWidth = river.width * 0.34;
    ctx.stroke();

    // Shimmering white-aqua water arcs
    for (let i = 0; i < river.points.length - 1; i++) {
      const a = river.points[i];
      const b = river.points[i + 1];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(2, Math.floor(len / 34));
      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const rx = a.x + (b.x - a.x) * t + (rand() - 0.5) * (river.width * 0.4);
        const ry = a.y + (b.y - a.y) * t + (rand() - 0.5) * (river.width * 0.32);
        ctx.strokeStyle = 'rgba(220, 255, 253, 0.5)';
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

  // 2.5D Recessed Earthen Roadway (carved canyon lip + sunlit lower bank + cast embankment shadow)
  // 1. Bright sunlit golden sand outer plateau shoulder
  ctx.strokeStyle = '#fae19c';
  ctx.lineWidth = roadWidth + 24;
  traceAll(0, -2.5);

  // 2. Crisp comic-ink outer rim
  ctx.strokeStyle = '#241408';
  ctx.lineWidth = roadWidth + 17;
  traceAll(0, 0.5);

  // 3. 2.5D Raised Lower/South Sunlit Bank Wall (catches top-down light on lower edge!)
  ctx.strokeStyle = '#e0b065';
  ctx.lineWidth = roadWidth + 13;
  traceAll(0, 3.2);

  // 4. 2.5D Upper/North Carved Cliff Lip (dark recessed slope along upper edge!)
  ctx.strokeStyle = '#4f2d10';
  ctx.lineWidth = roadWidth + 12;
  traceAll(0, -2.2);

  // 5. Rich terracotta-umber roadbank rim
  ctx.strokeStyle = '#8a5524';
  ctx.lineWidth = roadWidth + 6;
  traceAll(0, 0.4);

  // 6. Warm packed-earth dirt roadbed
  ctx.strokeStyle = '#ad783f';
  ctx.lineWidth = roadWidth;
  traceAll(0, 0);

  // 7. 2.5D Embankment cast shadow falling onto the upper half of the roadbed
  ctx.strokeStyle = 'rgba(42, 22, 7, 0.28)';
  ctx.lineWidth = roadWidth - 6;
  traceAll(0, -3.5);

  // 8. Sunlit compacted clay-earth center lane
  ctx.strokeStyle = '#c59053';
  ctx.lineWidth = roadWidth - 11;
  traceAll(0, 1.0);

  // 9. Twin worn wagon-wheel ruts along the curved road
  ctx.strokeStyle = 'rgba(122, 76, 30, 0.32)';
  ctx.lineWidth = 3.0;
  traceAll(-4.5, -1.5);
  traceAll(4.5, 2.5);

  // 10. Worn pale-ochre caravan/boot trail down the middle
  ctx.strokeStyle = 'rgba(235, 198, 140, 0.52)';
  ctx.lineWidth = roadWidth - 26;
  traceAll(0, 0.8);
  ctx.restore();

  // Hand-inked Chiseled Cobblestones at tactical Choke Points
  for (const cp of map.chokePoints) {
    ctx.save();
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + rand() * 0.35;
      const distR = 5 + rand() * (cp.radius * 0.54);
      const sx = cp.position.x + Math.cos(a) * distR;
      const sy = cp.position.y + Math.sin(a) * distR;
      const rw = 6 + rand() * 5;
      const rh = 3.8 + rand() * 2.6;
      ctx.save();
      ctx.translate(sx, sy);
      ctx.rotate(rand() * Math.PI);
      ctx.fillStyle = i % 2 === 0 ? '#9e8d79' : '#857462';
      ctx.strokeStyle = '#2b1d12';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(-rw / 2, -rh / 2, rw, rh, 2.2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = 'rgba(232, 220, 202, 0.48)';
      ctx.beginPath();
      ctx.roundRect(-rw / 2 + 1, -rh / 2 + 0.8, rw * 0.65, rh * 0.38, 1);
      ctx.fill();
      ctx.restore();
    }
    ctx.restore();
  }

  // Chiseled cobblestone curb-stones, embedded flagstones & edge grass tufts along the curved roads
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
      const steps = Math.max(1, Math.floor(len / 20));

      for (let s = 0; s < steps; s++) {
        const t = (s + 0.5) / steps;
        const bx = a.x + (b.x - a.x) * t;
        const by = a.y + (b.y - a.y) * t;

        // Embedded chiseled flagstones inside the curved road
        if (rand() < 0.48) {
          const off = (rand() - 0.5) * (roadWidth - 14);
          const fx = bx + nx * off;
          const fy = by + ny * off;
          const sw = 5.5 + rand() * 4.5;
          const sh = 3.2 + rand() * 2.4;
          ctx.save();
          ctx.translate(fx, fy);
          ctx.rotate(segAngle + (rand() - 0.5) * 0.45);
          ctx.fillStyle = rand() > 0.45 ? '#9c7c58' : '#b89468';
          ctx.strokeStyle = 'rgba(43, 25, 11, 0.62)';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.roundRect(-sw / 2, -sh / 2, sw, sh, 1.8);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = 'rgba(246, 224, 184, 0.38)';
          ctx.fillRect(-sw / 2 + 1, -sh / 2 + 0.7, sw * 0.6, sh * 0.32);
          ctx.restore();
        }

        // Cobblestone curb stones & crisp green grass tufts along road shoulders
        if (rand() < 0.52) {
          for (const side of [-1, 1]) {
            const ex = bx + nx * side * (roadWidth * 0.5 + 5.5);
            const ey = by + ny * side * (roadWidth * 0.5 + 5.5);
            if (minDistToRoads({ x: ex, y: ey }, map) < roadWidth * 0.46) continue;
            if (minDistToRivers({ x: ex, y: ey }, map) < 38) continue;

            if (rand() < 0.55) {
              // Inked curb stone
              ctx.save();
              ctx.translate(ex, ey);
              ctx.rotate(segAngle + (rand() - 0.5) * 0.25);
              ctx.fillStyle = rand() > 0.5 ? '#8f8272' : '#786b5c';
              ctx.strokeStyle = '#24180e';
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.roundRect(-4.2, -2.6, 8.4, 5.2, 2);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = 'rgba(236, 226, 210, 0.45)';
              ctx.fillRect(-3.2, -1.9, 5.6, 1.5);
              ctx.restore();
            } else {
              // Inked grass tuft
              ctx.fillStyle = '#1e5c14';
              ctx.beginPath();
              ctx.arc(ex, ey, 3.8, 0, Math.PI * 2);
              ctx.fill();
              ctx.fillStyle = '#68cc28';
              ctx.beginPath();
              ctx.arc(ex - 0.7, ey - 0.8, 2.4, 0, Math.PI * 2);
              ctx.fill();
            }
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

    // Carved gothic stone archway ring
    ctx.fillStyle = '#18141a';
    ctx.strokeStyle = '#6c6662';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.ellipse(2, 3, 19, 23, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Eerie deep abyssal violet-emerald glow inside cavern mouth
    const portalGlow = ctx.createRadialGradient(-1, 4, 2, 0, 4, 17);
    portalGlow.addColorStop(0, 'rgba(168, 85, 247, 0.45)');
    portalGlow.addColorStop(0.55, 'rgba(15, 23, 42, 0.85)');
    portalGlow.addColorStop(1, '#07060a');
    ctx.fillStyle = portalGlow;
    ctx.beginPath();
    ctx.ellipse(-1, 5, 13, 17, 0, 0, Math.PI * 2);
    ctx.fill();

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

  for (const obs of map.obstacles) {
    if (obs.kind === 'trees') {
      for (let i = 0; i < 4; i++) {
        const ox = (i - 1.5) * (obs.radiusX * 0.55);
        const oy = ((i % 2) - 0.5) * (obs.radiusY * 0.55);
        const tx = obs.position.x + ox;
        const ty = obs.position.y + oy;
        props.push({
          kind: 'tree',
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
export function drawBakedProp25D(
  ctx: CanvasRenderingContext2D,
  prop: BakedMapProp,
  time: number,
): void {
  if (prop.kind === 'tree') {
    drawHighResForestTree(ctx, prop, time);
    return;
  }

  if (prop.kind === 'cliff') {
    // Chiseled dark-slate basalt highland cliff with bold ink fracture lines!
    ctx.save();
    ctx.translate(prop.x, prop.y);
    const rx = prop.radiusX * 0.9;
    const ry = prop.radiusY * 0.74;

    ctx.fillStyle = 'rgba(10, 14, 10, 0.52)';
    ctx.beginPath();
    ctx.ellipse(7, 14, rx * 1.04, ry * 0.86, 0, 0, Math.PI * 2);
    ctx.fill();

    // Base warm sandstone cliff extrusion
    ctx.fillStyle = '#754719';
    ctx.strokeStyle = '#331c08';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(0, 6, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sunlit ochre sandstone plateau face
    ctx.fillStyle = '#b97e34';
    ctx.beginPath();
    ctx.ellipse(-2, -4, rx * 0.92, ry * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Bright golden sandstone ridge
    ctx.fillStyle = '#e9bd67';
    ctx.beginPath();
    ctx.ellipse(-rx * 0.25, -ry * 0.35, rx * 0.52, ry * 0.32, -0.2, 0, Math.PI * 2);
    ctx.fill();

    // Fracture cracks along sandstone face
    ctx.strokeStyle = '#47290c';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-rx * 0.4, 2);
    ctx.lineTo(-rx * 0.2, 12);
    ctx.moveTo(rx * 0.25, 0);
    ctx.lineTo(rx * 0.35, 11);
    ctx.stroke();

    // Vibrant sunlit emerald grass cap
    ctx.fillStyle = '#3d9c1f';
    ctx.strokeStyle = '#184712';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(-3, -7, rx * 0.74, ry * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#85db34';
    ctx.beginPath();
    ctx.ellipse(-6, -9, rx * 0.48, ry * 0.32, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // Sun-bleached Golden Sandstone Temple Pillars
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.fillStyle = 'rgba(72, 44, 10, 0.36)';
  ctx.beginPath();
  ctx.ellipse(5, 11, prop.radiusX, prop.radiusY * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();

  for (const px of [-16, 8]) {
    ctx.fillStyle = '#b07e3c';
    ctx.strokeStyle = '#3d220a';
    ctx.lineWidth = 2.4;
    ctx.fillRect(px, -21, 16, 29);
    ctx.strokeRect(px, -21, 16, 29);
    ctx.fillStyle = '#e5be74';
    ctx.fillRect(px + 2, -19, 5.5, 25);
    ctx.fillStyle = '#f4d694';
    ctx.fillRect(px - 2.5, -25, 21, 6.5);
    ctx.strokeRect(px - 2.5, -25, 21, 6.5);
    // Faint antique-gold carved rune mark
    ctx.strokeStyle = 'rgba(234, 179, 8, 0.55)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(px + 8, -14);
    ctx.lineTo(px + 8, -4);
    ctx.moveTo(px + 5, -10);
    ctx.lineTo(px + 11, -10);
    ctx.stroke();
  }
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
