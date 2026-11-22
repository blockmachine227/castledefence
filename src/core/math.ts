import type { Vec2 } from '../types';

export function distSq(a: Vec2, b: Vec2): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

export function dist(a: Vec2, b: Vec2): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function moveTowards(current: Vec2, target: Vec2, maxDelta: number): Vec2 {
  const d = dist(current, target);
  if (d <= maxDelta || d === 0) {
    return { x: target.x, y: target.y };
  }
  const ratio = maxDelta / d;
  return {
    x: current.x + (target.x - current.x) * ratio,
    y: current.y + (target.y - current.y) * ratio,
  };
}

export interface SegmentProjection {
  point: Vec2;
  t: number; // 0..1 along segment
  distance: number;
}

export function projectPointToSegment(p: Vec2, a: Vec2, b: Vec2): SegmentProjection {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const lenSq = abx * abx + aby * aby;
  if (lenSq === 0) {
    return {
      point: { x: a.x, y: a.y },
      t: 0,
      distance: dist(p, a),
    };
  }
  const apx = p.x - a.x;
  const apy = p.y - a.y;
  const t = clamp((apx * abx + apy * aby) / lenSq, 0, 1);
  const point = {
    x: a.x + abx * t,
    y: a.y + aby * t,
  };
  return {
    point,
    t,
    distance: dist(p, point),
  };
}
