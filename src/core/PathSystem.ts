import type { MapConfig, PathBranchId, PathDefinition, PathProjection, Vec2 } from '../types';
import { dist, projectPointToSegment } from './math';

interface CompiledPath {
  def: PathDefinition;
  segmentLengths: number[];
  cumulativeLengths: number[];
  totalLength: number;
}

export class PathSystem {
  private readonly paths: Map<PathBranchId, CompiledPath> = new Map();
  private readonly roadWidth: number;

  constructor(map: MapConfig) {
    this.roadWidth = map.roadWidth;
    for (const def of map.paths) {
      const segmentLengths: number[] = [];
      const cumulativeLengths: number[] = [0];
      let total = 0;
      for (let i = 0; i < def.waypoints.length - 1; i++) {
        const len = dist(def.waypoints[i], def.waypoints[i + 1]);
        segmentLengths.push(len);
        total += len;
        cumulativeLengths.push(total);
      }
      this.paths.set(def.id, {
        def,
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

    const { waypoints } = compiled.def;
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
