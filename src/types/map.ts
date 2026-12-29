import type { Vec2 } from './common';

export type PathBranchId =
  | 'north_upper'
  | 'north_mid'
  | 'north_lower'
  | 'south_upper'
  | 'south_mid'
  | 'south_lower';

export interface PathDefinition {
  id: PathBranchId;
  name: string;
  color: string;
  waypoints: Vec2[];
}

export interface SpawnPortalConfig {
  id: string;
  name: string;
  position: Vec2;
}

export interface BuildNodeConfig {
  id: string;
  label: string;
  position: Vec2;
  /** Preferred initial rally road point for Barracks built on this node */
  defaultRallyHint?: Vec2;
}

export interface ChokePointConfig {
  id: string;
  label: string;
  position: Vec2;
  radius: number;
}

export interface RiverConfig {
  id: string;
  name: string;
  width: number;
  points: Vec2[];
}

export interface BridgeConfig {
  id: string;
  label: string;
  position: Vec2;
  width: number;
  length: number;
  angleRad: number;
}

export interface TerrainObstacleConfig {
  id: string;
  kind: 'cliff' | 'ruin' | 'trees';
  position: Vec2;
  radiusX: number;
  radiusY: number;
  rotation?: number;
}

export interface MapConfig {
  id: string;
  name: string;
  theme?:
    | 'highland'
    | 'mechanic'
    | 'volcanic'
    | 'glacial'
    | 'necropolis'
    | 'desert'
    | 'abyssal'
    | 'sky'
    | 'sakura';
  isCastleDefense?: boolean;
  maxWaves?: number;
  width: number;
  height: number;
  roadWidth: number;
  startingGold: number;
  startingLives: number;
  heroSpawnPoint: Vec2;
  exitPoint: Vec2;
  exitPoints?: Vec2[];
  spawnPortals: SpawnPortalConfig[];
  chokePoint: ChokePointConfig;
  chokePoints: ChokePointConfig[];
  rivers: RiverConfig[];
  bridges: BridgeConfig[];
  obstacles: TerrainObstacleConfig[];
  paths: PathDefinition[];
  buildNodes: BuildNodeConfig[];
}

export interface PathProjection {
  pathId: PathBranchId;
  point: Vec2;
  distanceFromQuery: number;
  distanceAlongPath: number;
  progress: number; // 0..1
}
