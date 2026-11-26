import type { MapConfig, PathBranchId, PathDefinition, PathProjection, Vec2 } from '../types';
import { dist, projectPointToSegment } from './math';

interface CompiledPath {
  def: PathDefinition;
  waypoints: Vec2[];
  segmentLengths: number[];
  cumulativeLengths: number[];
  totalLength: number;
}

/**
 * Converts sharp polyline corners into smooth quadratic-Bezier curves so roads
 * and enemy movement follow natural sweeping bends instead of 90-degree turns.
 */
export function smoothPathWaypoints(
  waypoints: readonly Vec2[],
  cornerRadius = 42,
  stepsPerCorner = 6,
): Vec2[] {
  if (waypoints.length < 3) return waypoints.map((p) => ({ ...p }));
  const out: Vec2[] = [{ ...waypoints[0] }];
  for (let i = 1; i < waypoints.length - 1; i++) {
    const prev = waypoints[i - 1];
    const curr = waypoints[i];
    const next = waypoints[i + 1];
    const d1 = dist(prev, curr);
    const d2 = dist(curr, next);
    if (d1 < 2 || d2 < 2) {
      out.push({ ...curr });
      continue;
    }
    const r = Math.min(cornerRadius, d1 * 0.42, d2 * 0.42);
    const pIn: Vec2 = {
      x: curr.x + ((prev.x - curr.x) / d1) * r,
      y: curr.y + ((prev.y - curr.y) / d1) * r,
    };
    const pOut: Vec2 = {
      x: curr.x + ((next.x - curr.x) / d2) * r,
      y: curr.y + ((next.y - curr.y) / d2) * r,
    };
    out.push(pIn);
    for (let s = 1; s < stepsPerCorner; s++) {
      const t = s / stepsPerCorner;
      const omt = 1 - t;
      out.push({
        x: omt * omt * pIn.x + 2 * omt * t * curr.x + t * t * pOut.x,
        y: omt * omt * pIn.y + 2 * omt * t * curr.y + t * t * pOut.y,
      });
    }
    out.push(pOut);
  }
  out.push({ ...waypoints[waypoints.length - 1] });
  return out;
}

export class PathSystem {
  private readonly paths: Map<PathBranchId, CompiledPath> = new Map();
  private readonly roadWidth: number;

  constructor(map: MapConfig) {
    this.roadWidth = map.roadWidth;
    for (const def of map.paths) {
      const waypoints = smoothPathWaypoints(def.waypoints);
      const segmentLengths: number[] = [];
      const cumulativeLengths: number[] = [0];
      let total = 0;
      for (let i = 0; i < waypoints.length - 1; i++) {
        const len = dist(waypoints[i], waypoints[i + 1]);
        segmentLengths.push(len);
        total += len;
        cumulativeLengths.push(total);
      }
      this.paths.set(def.id, {
        def,
        waypoints,
        segmentLengths,
        cumulativeLengths,
        totalLength: total,
      });
    }
  }

  getTotalLength(pathId: PathBranchId): number {
    return this.paths.get(pathId)?.totalLength ?? 0;
  }

  samplePosition(pathId: PathBranchId, distanceAlongPath: number): Vec2 {
    const compiled = this.paths.get(pathId);
    if (!compiled) return { x: 0, y: 0 };

    const { waypoints } = compiled;
    if (distanceAlongPath <= 0) {
      return { ...waypoints[0] };
    }
    if (distanceAlongPath >= compiled.totalLength) {
      return { ...waypoints[waypoints.length - 1] };
    }

    for (let i = 0; i < compiled.segmentLengths.length; i++) {
      const segStart = compiled.cumulativeLengths[i];
      const segEnd = compiled.cumulativeLengths[i + 1];
      if (distanceAlongPath <= segEnd) {
        const segLen = compiled.segmentLengths[i];
        const t = segLen > 0 ? (distanceAlongPath - segStart) / segLen : 0;
        const a = waypoints[i];
        const b = waypoints[i + 1];
        return {
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
        };
      }
    }

    return { ...waypoints[waypoints.length - 1] };
  }

  /**
   * Projects any arbitrary map coordinate onto a specific road branch.
   * Used for Gravity Singularity pull so enemies stay on their assigned path.
   */
  projectPointOntoPath(pathId: PathBranchId, query: Vec2): PathProjection {
    const compiled = this.paths.get(pathId);
    if (!compiled) {
      return this.projectToNearestPath(query);
    }

    const { waypoints } = compiled;
    let best: PathProjection | null = null;
    for (let i = 0; i < waypoints.length - 1; i++) {
      const proj = projectPointToSegment(query, waypoints[i], waypoints[i + 1]);
      if (!best || proj.distance < best.distanceFromQuery) {
        const distAlong =
          compiled.cumulativeLengths[i] + compiled.segmentLengths[i] * proj.t;
        best = {
          pathId,
          point: proj.point,
          distanceFromQuery: proj.distance,
          distanceAlongPath: distAlong,
          progress: compiled.totalLength > 0 ? distAlong / compiled.totalLength : 0,
        };
      }
    }

    return (
      best ?? {
        pathId,
        point: { ...query },
        distanceFromQuery: 0,
        distanceAlongPath: 0,
        progress: 0,
      }
    );
  }

  /**
   * Projects any arbitrary map coordinate onto the closest point on any road segment.
   * Used for Barracks rally placement and choke-point interception calculations.
   */
  projectToNearestPath(query: Vec2): PathProjection {
    let best: PathProjection | null = null;

    for (const [pathId, compiled] of this.paths.entries()) {
      const { waypoints } = compiled.def;
      for (let i = 0; i < waypoints.length - 1; i++) {
        const proj = projectPointToSegment(query, waypoints[i], waypoints[i + 1]);
        if (!best || proj.distance < best.distanceFromQuery) {
          const distAlong =
            compiled.cumulativeLengths[i] + compiled.segmentLengths[i] * proj.t;
          best = {
            pathId,
            point: proj.point,
            distanceFromQuery: proj.distance,
            distanceAlongPath: distAlong,
            progress: compiled.totalLength > 0 ? distAlong / compiled.totalLength : 0,
          };
        }
      }
    }

    if (!best) {
      return {
        pathId: 'north_upper',
        point: { ...query },
        distanceFromQuery: 0,
        distanceAlongPath: 0,
        progress: 0,
      };
    }
    return best;
  }

  /**
   * Computes a valid road rally point for a Barracks tower within its rallyRange.
   * If desiredPoint is provided, snaps to road and validates distance <= rallyRange.
   */
  resolveRallyPoint(
    towerPos: Vec2,
    rallyRange: number,
    desiredPoint?: Vec2,
  ): { valid: boolean; point: Vec2 } {
    if (!desiredPoint) {
      const nearest = this.projectToNearestPath(towerPos);
      return { valid: true, point: nearest.point };
    }

    const projected = this.projectToNearestPath(desiredPoint);
    const maxRoadClickTolerance = this.roadWidth * 1.15;
    const isNearRoad = projected.distanceFromQuery <= maxRoadClickTolerance;
    const isWithinRange = dist(towerPos, projected.point) <= rallyRange;

    if (isNearRoad && isWithinRange) {
      return { valid: true, point: projected.point };
    }

    // Also allow clicking inside rallyRange near road even if slightly off-center, snapping to road
    if (isWithinRange && projected.distanceFromQuery <= maxRoadClickTolerance * 1.6) {
      return { valid: true, point: projected.point };
    }

    return { valid: false, point: projected.point };
  }

  /**
   * Returns formation offsets for 3 soldiers guarding a road choke point.
   */
  getSoldierFormationOffsets(): Vec2[] {
    return [
      { x: 0, y: -15 },
      { x: -16, y: 12 },
      { x: 16, y: 12 },
    ];
  }
}
