import { projectPointToSegment } from '../core/math';
import type { MapConfig, Vec2 } from '../types';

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
 * Bakes the static 2.5D ground layer (textured meadow, 3D-beveled dirt/stone roads,
 * river channel, cobblestone bridges, cave mouths, and castle foundation) and
 * extracts all elevated 2.5D props (trees, 3D cliffs, stone ruins) so the renderer
 * can Y-Sort them dynamically with moving units and towers!
 */
export function bakeMapTerrain(map: MapConfig): BakedMapArt {
  const canvas = document.createElement('canvas');
  canvas.width = map.width;
  canvas.height = map.height;
  const ctx = canvas.getContext('2d')!;
  const rand = createSeededRandom(20261122);

  drawMeadowBase(ctx, map, rand);
  drawGrassDetails(ctx, map, rand);
  drawRiverBase(ctx, map);
  draw3DBeveledRoads(ctx, map, rand);
  drawCobblestoneBridges(ctx, map);
  drawCavePortals(ctx, map);

  const props = collectYSerializableProps(map, rand);
  return { groundCanvas: canvas, props };
}

function drawMeadowBase(ctx: CanvasRenderingContext2D, map: MapConfig, rand: () => number): void {
  const { width, height } = map;

  // Lush multi-stop meadow sunlight gradient
  const grad = ctx.createRadialGradient(
    width * 0.48,
    height * 0.44,
    90,
    width * 0.5,
    height * 0.5,
    width * 0.74,
  );
  grad.addColorStop(0, '#8db838');
  grad.addColorStop(0.55, '#6e9727');
  grad.addColorStop(1, '#4c6f18');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Organic painted light/shadow terrain mounds
  for (let i = 0; i < 55; i++) {
    const x = rand() * width;
    const y = rand() * height;
    const rx = 50 + rand() * 120;
    const ry = 30 + rand() * 75;
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(rand() * Math.PI);
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fillStyle =
      i % 2 === 0 ? 'rgba(170, 214, 68, 0.16)' : 'rgba(42, 68, 15, 0.15)';
    ctx.fill();
    ctx.restore();
  }

  // Subtle cross-hatched grass micro-texture strokes
  ctx.save();
  ctx.strokeStyle = 'rgba(255, 255, 220, 0.055)';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 420; i++) {
    const x = rand() * width;
    const y = rand() * height;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + 6 + rand() * 8, y - 3 - rand() * 4);
    ctx.stroke();
  }
  ctx.restore();
}

function drawGrassDetails(
  ctx: CanvasRenderingContext2D,
  map: MapConfig,
  rand: () => number,
): void {
  const { width, height } = map;

  for (let i = 0; i < 290; i++) {
    const x = 18 + rand() * (width - 36);
    const y = 18 + rand() * (height - 36);
    const pt = { x, y };
    if (minDistToRoads(pt, map) < map.roadWidth * 0.78) continue;
    if (minDistToRivers(pt, map) < 38) continue;

    ctx.save();
    ctx.strokeStyle = rand() > 0.42 ? '#3f6012' : '#9cc83e';
    ctx.lineWidth = 1.7;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(x - 4, y + 2);
    ctx.lineTo(x - 6, y - 4.5);
    ctx.moveTo(x, y + 2);
    ctx.lineTo(x, y - 6.5);
    ctx.moveTo(x + 4, y + 2);
    ctx.lineTo(x + 6, y - 3.5);
    ctx.stroke();

    if (rand() < 0.24) {
      ctx.fillStyle = rand() < 0.55 ? '#fef08a' : rand() < 0.85 ? '#f8fafc' : '#f9a8d4';
      ctx.beginPath();
      ctx.arc(x + 2, y - 4, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Roadside gravel & mossy stones
  for (let i = 0; i < 64; i++) {
    const x = 35 + rand() * (width - 70);
    const y = 26 + rand() * (height - 52);
    const pt = { x, y };
    if (minDistToRoads(pt, map) < map.roadWidth * 0.82) continue;
    if (minDistToRivers(pt, map) < 42) continue;
    if (minDistToNodesAndLandmarks(pt, map) < 40) continue;

    ctx.save();
    ctx.fillStyle = 'rgba(20, 34, 10, 0.3)';
    ctx.beginPath();
    ctx.ellipse(x + 2, y + 2.5, 5 + rand() * 4, 3 + rand() * 2, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#8b857b';
    ctx.strokeStyle = '#292524';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(x, y, 4 + rand() * 4.5, 2.8 + rand() * 2.5, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}

function drawRiverBase(ctx: CanvasRenderingContext2D, map: MapConfig): void {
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

    // Deep recessed riverbank cliff bevel
    trace(-3, 0);
    ctx.strokeStyle = '#1f330d';
    ctx.lineWidth = river.width + 22;
    ctx.stroke();

    trace(0, 0);
    ctx.strokeStyle = '#4e741c';
    ctx.lineWidth = river.width + 16;
    ctx.stroke();

    // Wet muddy bank step (3D recessed height!)
    trace(-2, 0);
    ctx.strokeStyle = '#6b5535';
    ctx.lineWidth = river.width + 8;
    ctx.stroke();

    // Rich deep river water
    trace(0, 0);
    ctx.strokeStyle = '#146d99';
    ctx.lineWidth = river.width;
    ctx.stroke();

    // Bright turquoise sunlit stream center
    trace(2, 0);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = river.width * 0.56;
    ctx.stroke();

    ctx.restore();
  }
}

function draw3DBeveledRoads(
  ctx: CanvasRenderingContext2D,
  map: MapConfig,
  rand: () => number,
): void {
  const { paths, roadWidth } = map;

  const traceAll = (ox = 0, oy = 0) => {
    for (const path of paths) {
      ctx.beginPath();
      path.waypoints.forEach((wp, idx) => {
        if (idx === 0) ctx.moveTo(wp.x + ox, wp.y + oy);
        else ctx.lineTo(wp.x + ox, wp.y + oy);
      });
      ctx.stroke();
    }
  };

  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // 1. Deep grass embankment shadow around recessed road
  ctx.strokeStyle = '#29420e';
  ctx.lineWidth = roadWidth + 18;
  traceAll(0, 2);

  // 2. Elevated sunlit grass ridge rim
  ctx.strokeStyle = '#55801e';
  ctx.lineWidth = roadWidth + 12;
  traceAll(0, 0);

  // 3. 3D recessed north-edge dirt shadow lip (shifted slightly down to show road depth!)
  ctx.strokeStyle = '#5c411e';
  ctx.lineWidth = roadWidth + 6;
  traceAll(0, -1);

  // 4. Warm sunlit south-edge sandstone bevel
  ctx.strokeStyle = '#e7cf93';
  ctx.lineWidth = roadWidth + 3;
  traceAll(0, 2);

  // 5. Outer packed ochre dirt road
  ctx.strokeStyle = '#c49d52';
  ctx.lineWidth = roadWidth;
  traceAll(0, 0);

  // 6. Sunlit sandy center bed
  ctx.strokeStyle = '#dbbf7a';
  ctx.lineWidth = roadWidth - 10;
  traceAll(0, 0);

  // 7. Soft inner cart ruts
  ctx.strokeStyle = 'rgba(248, 234, 192, 0.45)';
  ctx.lineWidth = roadWidth - 24;
  traceAll(0, 0);
  ctx.restore();

  // Cobblestone inlays at both tactical Choke Points for 3D architectural punch!
  for (const cp of map.chokePoints) {
    ctx.save();
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2 + rand() * 0.4;
      const distR = 8 + rand() * (cp.radius * 0.55);
      const sx = cp.position.x + Math.cos(a) * distR;
      const sy = cp.position.y + Math.sin(a) * distR;
      ctx.fillStyle = i % 2 === 0 ? '#a89f91' : '#b8afa2';
      ctx.strokeStyle = '#574e44';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.ellipse(sx, sy, 6 + rand() * 4, 4 + rand() * 2.5, rand() * Math.PI, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();
  }

  // Scalloped overhanging grass tufts & gravel speckles along road borders
  const drawnSegs = new Set<string>();
  for (const path of paths) {
    for (let i = 0; i < path.waypoints.length - 1; i++) {
      const a = path.waypoints[i];
      const b = path.waypoints[i + 1];
      const key = `${a.x},${a.y}->${b.x},${b.y}`;
      if (drawnSegs.has(key)) continue;
      drawnSegs.add(key);

      const len = Math.hypot(b.x - a.x, b.y - a.y);
      const nx = -(b.y - a.y) / (len || 1);
      const ny = (b.x - a.x) / (len || 1);
      const steps = Math.max(2, Math.floor(len / 20));

      for (let s = 1; s < steps; s++) {
        const t = s / steps;
        const bx = a.x + (b.x - a.x) * t;
        const by = a.y + (b.y - a.y) * t;

        if (rand() < 0.78) {
          const off = (rand() - 0.5) * (roadWidth - 12);
          ctx.fillStyle = rand() > 0.45 ? '#ad873d' : '#eee0ad';
          ctx.beginPath();
          ctx.arc(bx + nx * off, by + ny * off, 1.4 + rand() * 2.1, 0, Math.PI * 2);
          ctx.fill();
        }

        for (const side of [-1, 1]) {
          const ex = bx + nx * side * (roadWidth * 0.5 + 4.5);
          const ey = by + ny * side * (roadWidth * 0.5 + 4.5);
          if (minDistToRoads({ x: ex, y: ey }, map) < roadWidth * 0.48) continue;
          if (minDistToRivers({ x: ex, y: ey }, map) < 34) continue;
          ctx.fillStyle = '#3f6212';
          ctx.beginPath();
          ctx.arc(ex, ey, 4.4, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#7eb22d';
          ctx.beginPath();
          ctx.arc(ex - 0.8, ey - 1.1, 2.8, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }
}

function drawCobblestoneBridges(ctx: CanvasRenderingContext2D, map: MapConfig): void {
  for (const bridge of map.bridges) {
    ctx.save();
    ctx.translate(bridge.position.x, bridge.position.y);
    ctx.rotate(bridge.angleRad);

    const halfL = bridge.length / 2;
    const halfW = bridge.width / 2;

    // Deep drop shadow onto river water below
    ctx.fillStyle = 'rgba(10, 32, 52, 0.52)';
    ctx.fillRect(-halfL + 5, -halfW + 8, bridge.length, bridge.width + 7);

    // 3D vertical stone side thickness visible on south face
    ctx.fillStyle = '#57534e';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 2.2;
    ctx.fillRect(-halfL, halfW - 2, bridge.length, 10);
    ctx.strokeRect(-halfL, halfW - 2, bridge.length, 10);

    // Cobblestone deck
    ctx.fillStyle = '#b0a89b';
    ctx.fillRect(-halfL, -halfW, bridge.length, bridge.width);
    ctx.strokeRect(-halfL, -halfW, bridge.length, bridge.width);

    // Stone slab joints
    ctx.strokeStyle = '#6b645c';
    ctx.lineWidth = 1.6;
    for (let x = -halfL + 10; x < halfL - 2; x += 13) {
      ctx.beginPath();
      ctx.moveTo(x, -halfW + 3);
      ctx.lineTo(x, halfW - 3);
      ctx.stroke();
    }

    // Thick 3D beveled stone parapets
    for (const py of [-halfW - 7, halfW - 2]) {
      ctx.fillStyle = '#877f75';
      ctx.strokeStyle = '#1c1917';
      ctx.lineWidth = 2.2;
      ctx.fillRect(-halfL - 4, py, bridge.length + 8, 8);
      ctx.strokeRect(-halfL - 4, py, bridge.length + 8, 8);
      ctx.fillStyle = '#d6d0c6';
      ctx.fillRect(-halfL - 2, py + 1, bridge.length + 4, 2.5);
    }

    // 4 Corner stone bollards
    for (const px of [-halfL - 4, halfL - 5]) {
      for (const py of [-halfW - 10, halfW - 3]) {
        ctx.fillStyle = '#c4bdb2';
        ctx.strokeStyle = '#1c1917';
        ctx.lineWidth = 2;
        ctx.fillRect(px, py, 9, 11);
        ctx.strokeRect(px, py, 9, 11);
      }
    }

    ctx.restore();
  }
}

function drawCavePortals(ctx: CanvasRenderingContext2D, map: MapConfig): void {
  for (const portal of map.spawnPortals) {
    const { x, y } = portal.position;
    ctx.save();
    ctx.translate(x, y);

    // 3D layered cliff wall
    ctx.fillStyle = '#6b4022';
    ctx.strokeStyle = '#241409';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-6, 2, 36, -Math.PI * 0.55, Math.PI * 0.55);
    ctx.lineTo(-42, 36);
    ctx.lineTo(-42, -34);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Sunlit cliff bevel
    ctx.fillStyle = '#8d5730';
    ctx.beginPath();
    ctx.arc(-8, -4, 30, -Math.PI * 0.5, Math.PI * 0.2);
    ctx.lineTo(-40, 12);
    ctx.lineTo(-40, -32);
    ctx.closePath();
    ctx.fill();

    // Dark cavern mouth
    ctx.fillStyle = '#1a120e';
    ctx.strokeStyle = '#3d2515';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.ellipse(2, 3, 18, 22, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#090605';
    ctx.beginPath();
    ctx.ellipse(-2, 5, 12, 16, 0, 0, Math.PI * 2);
    ctx.fill();

    // Lush mossy grass cap overhanging cavern
    ctx.fillStyle = '#629a24';
    ctx.strokeStyle = '#233b0c';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(-8, -27, 29, 12, -0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Skull marker
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(9, -22, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.arc(7, -22, 1.5, 0, Math.PI * 2);
    ctx.arc(11, -22, 1.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }
}

function collectYSerializableProps(map: MapConfig, rand: () => number): BakedMapProp[] {
  const props: BakedMapProp[] = [];
  const { width, height } = map;

  // Obstacle cliffs, ruins, and tree groves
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
          scale: 0.95 + rand() * 0.25,
          radiusX: 18,
          radiusY: 18,
          rotation: 0,
          variant: i % 2,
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

  // Perimeter forest trees
  for (let x = 20; x <= width - 20; x += 38) {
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
        scale: 0.88 + rand() * 0.32,
        radiusX: 18,
        radiusY: 18,
        rotation: 0,
        variant: rand() > 0.5 ? 0 : 1,
        swayPhase: rand() * Math.PI * 2,
      });
    }
  }

  for (let y = 160; y <= height - 160; y += 38) {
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
        scale: 0.9 + rand() * 0.3,
        radiusX: 18,
        radiusY: 18,
        rotation: 0,
        variant: rand() > 0.5 ? 0 : 1,
        swayPhase: rand() * Math.PI * 2,
      });
    }
  }

  return props;
}

/**
 * Draws an elevated 2.5D prop (swaying cartoon tree, 3D-faced mossy cliff, or stone ruin)
 * during the unified Y-Sorted render pass!
 */
export function drawBakedProp25D(
  ctx: CanvasRenderingContext2D,
  prop: BakedMapProp,
  time: number,
): void {
  if (prop.kind === 'tree') {
    const s = prop.scale;
    const sway = Math.sin(time * 2.2 + prop.swayPhase) * 2.2 * s;
    ctx.save();
    ctx.translate(prop.x, prop.y);

    // Soft ground drop shadow
    ctx.fillStyle = 'rgba(18, 34, 8, 0.38)';
    ctx.beginPath();
    ctx.ellipse(5 * s, 11 * s, 19 * s, 9 * s, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3D shaded trunk
    ctx.fillStyle = '#6b4423';
    ctx.strokeStyle = '#24170c';
    ctx.lineWidth = 2;
    ctx.fillRect(-4 * s, 0, 8 * s, 12 * s);
    ctx.strokeRect(-4 * s, 0, 8 * s, 12 * s);

    // Wind-swaying canopy
    ctx.translate(sway, 0);
    const puffs = [
      { ox: -10 * s, oy: -4 * s, r: 13 * s },
      { ox: 10 * s, oy: -3 * s, r: 12.5 * s },
      { ox: 0, oy: -12 * s, r: 15 * s },
    ];
    ctx.fillStyle = '#182b0a';
    for (const p of puffs) {
      ctx.beginPath();
      ctx.arc(p.ox, p.oy, p.r + 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = prop.variant === 0 ? '#2b5913' : '#244d11';
    for (const p of puffs) {
      ctx.beginPath();
      ctx.arc(p.ox, p.oy, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = prop.variant === 0 ? '#509220' : '#407e19';
    for (const p of puffs) {
      ctx.beginPath();
      ctx.arc(p.ox - 1.5 * s, p.oy - 2 * s, p.r * 0.84, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = prop.variant === 0 ? '#89cc38' : '#70b92b';
    ctx.beginPath();
    ctx.arc(-2 * s, -15 * s, 9.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(-11 * s, -7 * s, 6.5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (prop.kind === 'cliff') {
    // 3D Extruded Vertical Cliff Rock with Grassy Plateau Top!
    ctx.save();
    ctx.translate(prop.x, prop.y);
    const rx = prop.radiusX * 0.88;
    const ry = prop.radiusY * 0.72;

    // Ground cast shadow
    ctx.fillStyle = 'rgba(18, 32, 10, 0.42)';
    ctx.beginPath();
    ctx.ellipse(6, 13, rx * 1.02, ry * 0.85, 0, 0, Math.PI * 2);
    ctx.fill();

    // Vertical 3D cliff wall extrusion
    ctx.fillStyle = '#57534e';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.ellipse(0, 6, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Sunlit stone rim facet
    ctx.fillStyle = '#858077';
    ctx.beginPath();
    ctx.ellipse(-2, -4, rx * 0.92, ry * 0.78, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Mossy green top plateau
    ctx.fillStyle = '#6da42a';
    ctx.beginPath();
    ctx.ellipse(-3, -7, rx * 0.74, ry * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  // 3D Stone Ruins
  ctx.save();
  ctx.translate(prop.x, prop.y);
  ctx.fillStyle = 'rgba(18, 32, 10, 0.36)';
  ctx.beginPath();
  ctx.ellipse(5, 10, prop.radiusX, prop.radiusY * 0.72, 0, 0, Math.PI * 2);
  ctx.fill();

  for (const px of [-16, 8]) {
    ctx.fillStyle = '#78716c';
    ctx.strokeStyle = '#1c1917';
    ctx.lineWidth = 2.4;
    ctx.fillRect(px, -20, 16, 28);
    ctx.strokeRect(px, -20, 16, 28);
    ctx.fillStyle = '#a8a29e';
    ctx.fillRect(px + 2, -18, 6, 24);
    ctx.fillStyle = '#d6d3d1';
    ctx.fillRect(px - 2, -24, 20, 6);
    ctx.strokeRect(px - 2, -24, 20, 6);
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

  // Wooden palisade stakes
  ctx.fillStyle = '#8b5a2b';
  ctx.strokeStyle = '#241409';
  ctx.lineWidth = 2;
  for (const sy of [-54, -44, 44, 54]) {
    ctx.beginPath();
    ctx.moveTo(-26, sy - 6);
    ctx.lineTo(-10, sy - 6);
    ctx.lineTo(-4, sy);
    ctx.lineTo(-10, sy + 6);
    ctx.lineTo(-26, sy + 6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Deep drop shadow
  ctx.fillStyle = 'rgba(16, 30, 8, 0.48)';
  ctx.beginPath();
  ctx.ellipse(5, 16, 46, 50, 0, 0, Math.PI * 2);
  ctx.fill();

  // Main stone castle curtain wall with 3D beveled stone lighting
  ctx.fillStyle = '#9ca3af';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 3;
  ctx.fillRect(-30, -44, 62, 88);
  ctx.strokeRect(-30, -44, 62, 88);

  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(-27, -41, 14, 82);

  // Twin corner turrets
  for (const ty of [-46, 22]) {
    ctx.fillStyle = '#64748b';
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2.6;
    ctx.fillRect(-34, ty, 30, 24);
    ctx.strokeRect(-34, ty, 30, 24);

    ctx.fillStyle = '#2563eb';
    ctx.beginPath();
    ctx.moveTo(-36, ty);
    ctx.lineTo(-19, ty - 15);
    ctx.lineTo(-2, ty);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Arched heavy wooden gate + iron bars
  ctx.fillStyle = '#5c3317';
  ctx.strokeStyle = '#1c1917';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(-28, 0, 16, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(-30, 16);
  ctx.lineTo(-30, -16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-29, -8);
  ctx.lineTo(-14, -8);
  ctx.moveTo(-29, 0);
  ctx.lineTo(-12, 0);
  ctx.moveTo(-29, 8);
  ctx.lineTo(-14, 8);
  ctx.stroke();

  // Crenellations
  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 2;
  for (const cy of [-20, -4, 12]) {
    ctx.fillRect(14, cy, 12, 10);
    ctx.strokeRect(14, cy, 12, 10);
  }

  // Flickering gate torches
  const flicker = Math.sin(time * 16) * 1.6;
  for (const ty of [-22, 22]) {
    ctx.fillStyle = 'rgba(251, 146, 60, 0.38)';
    ctx.beginPath();
    ctx.arc(-31, ty, 10 + flicker, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(-31, ty, 4.8 + flicker * 0.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(-31, ty - 1, 2.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Wind-fluttering royal blue fortress banners
  const wave = Math.sin(time * 7.5) * 3;
  for (const by of [-60, 8]) {
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-19, by);
    ctx.lineTo(-19, by - 16);
    ctx.stroke();
    ctx.fillStyle = '#3b82f6';
    ctx.beginPath();
    ctx.moveTo(-19, by - 16);
    ctx.lineTo(-3, by - 11 + wave);
    ctx.lineTo(-19, by - 6);
    ctx.closePath();
    ctx.fill();
  }

  // Lives counter emblem
  ctx.fillStyle = 'rgba(24, 18, 14, 0.88)';
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 2;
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
