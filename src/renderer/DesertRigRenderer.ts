import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import {
  compileArticulatedBones,
  drawArticulatedBones,
  type BoneDef,
  type BonePose,
  type CompiledBone,
} from './ArticulatedSpriteRig';
import type { SpriteFilterMode } from './SpriteFilterCache';

export type DesertUnitId =
  | 'egypt_mummy'
  | 'egypt_anubis_guard'
  | 'egypt_sand_archer'
  | 'egypt_scarab'
  | 'egypt_thoth_priest'
  | 'egypt_bastet_runner'
  | 'egypt_horus_falcon'
  | 'egypt_pharaoh'
  | 'egypt_sphinx';

interface DesertUnitConfig {
  src: string;
  targetHeight: number;
  attackDur: number;
  walkFreq: number;
  walkBob: number;
  walkTiltDeg: number;
  motion: 'walk' | 'scuttle' | 'sprint' | 'float' | 'fly' | 'boss_float' | 'boss_stomp';
  slashColor?: string;
  glowColor?: string;
  footOffset?: number;
  bones: readonly BoneDef[];
}

const DESERT_CONFIGS: Record<DesertUnitId, DesertUnitConfig> = {
  egypt_mummy: {
    src: 'assets/desert_rig/egypt_mummy.png',
    targetHeight: 68,
    attackDur: 0.32,
    walkFreq: 1.0,
    walkBob: 3.4,
    walkTiltDeg: 4.5,
    motion: 'walk',
    slashColor: '#2dd4bf',
    bones: [
      { id: 'arm_back',  role: 'arm_back',  rect: [0.06, 0.24, 0.36, 0.62], pivot: [0.30, 0.29], z: 1, feather: 0.05, parent: 'torso' },
      { id: 'leg_back',  role: 'leg_back',  rect: [0.50, 0.54, 0.78, 1.00], pivot: [0.56, 0.56], z: 2, feather: 0.05 },
      { id: 'leg_front', role: 'leg_front', rect: [0.12, 0.54, 0.50, 1.00], pivot: [0.36, 0.56], z: 3, feather: 0.05 },
      { id: 'torso',     role: 'torso',     rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.46, 0.52], z: 4 },
      { id: 'head',      role: 'head',      rect: [0.28, 0.00, 0.66, 0.24], pivot: [0.48, 0.21], z: 5, feather: 0.04, parent: 'torso' },
      {
        id: 'arm_front',
        role: 'arm_front',
        rect: [0.55, 0.08, 1.00, 0.56],
        poly: [[0.55, 0.25], [0.78, 0.28], [1.00, 0.08], [1.00, 0.38], [0.74, 0.54], [0.56, 0.48]],
        pivot: [0.59, 0.29],
        z: 6,
        feather: 0.045,
        parent: 'torso',
      },
    ],
  },
  egypt_anubis_guard: {
    src: 'assets/desert_rig/egypt_anubis_guard.png',
    targetHeight: 84,
    attackDur: 0.36,
    walkFreq: 0.9,
    walkBob: 3.6,
    walkTiltDeg: 3.5,
    motion: 'walk',
    slashColor: '#fbbf24',
    bones: [
      { id: 'leg_back',  role: 'leg_back',  rect: [0.51, 0.57, 0.69, 1.00], pivot: [0.58, 0.59], z: 1, feather: 0.045 },
      { id: 'leg_front', role: 'leg_front', rect: [0.20, 0.57, 0.50, 1.00], pivot: [0.40, 0.59], z: 2, feather: 0.045 },
      { id: 'torso',     role: 'torso',     rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.49, 0.52], z: 3 },
      { id: 'head',      role: 'head',      rect: [0.32, 0.00, 0.68, 0.28], pivot: [0.49, 0.25], z: 4, feather: 0.04, parent: 'torso' },
      {
        id: 'arm_back',
        role: 'arm_back',
        rect: [0.00, 0.26, 0.34, 0.84],
        poly: [[0.14, 0.26], [0.34, 0.28], [0.34, 0.64], [0.12, 0.84], [0.00, 0.72], [0.00, 0.36]],
        pivot: [0.30, 0.33],
        z: 5,
        feather: 0.045,
        parent: 'torso',
      },
      {
        id: 'arm_front',
        role: 'arm_front',
        rect: [0.58, 0.00, 1.00, 0.90],
        poly: [[0.58, 0.27], [0.71, 0.21], [0.78, 0.00], [1.00, 0.00], [1.00, 0.90], [0.72, 0.90], [0.70, 0.46], [0.58, 0.46]],
        pivot: [0.62, 0.32],
        z: 6,
        feather: 0.04,
        parent: 'torso',
      },
    ],
  },
  egypt_sand_archer: {
    src: 'assets/desert_rig/egypt_sand_archer.png',
    targetHeight: 68,
    attackDur: 0.28,
    walkFreq: 1.1,
    walkBob: 3.0,
    walkTiltDeg: 3.5,
    motion: 'walk',
    glowColor: '#fef08a',
    bones: [
      { id: 'cloak',     role: 'cloak',     rect: [0.00, 0.22, 0.38, 0.72], pivot: [0.36, 0.30], z: 1, feather: 0.05, parent: 'torso' },
      { id: 'leg_back',  role: 'leg_back',  rect: [0.50, 0.56, 0.84, 1.00], pivot: [0.56, 0.58], z: 2, feather: 0.05 },
      { id: 'leg_front', role: 'leg_front', rect: [0.18, 0.56, 0.52, 1.00], pivot: [0.38, 0.58], z: 3, feather: 0.05 },
      { id: 'torso',     role: 'torso',     rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.46, 0.52], z: 4 },
      { id: 'head',      role: 'head',      rect: [0.32, 0.08, 0.58, 0.30], pivot: [0.47, 0.26], z: 5, feather: 0.04, parent: 'torso' },
      { id: 'arm_front', role: 'arm_front', rect: [0.52, 0.00, 1.00, 0.68], pivot: [0.55, 0.31], z: 6, feather: 0.05, parent: 'torso' },
    ],
  },
  egypt_scarab: {
    src: 'assets/desert_rig/egypt_scarab.png',
    targetHeight: 52,
    attackDur: 0.24,
    walkFreq: 2.4,
    walkBob: 2.6,
    walkTiltDeg: 4.5,
    motion: 'scuttle',
    glowColor: '#fbbf24',
    bones: [
      { id: 'leg_back',  role: 'leg_back',  rect: [0.00, 0.54, 0.46, 1.00], pivot: [0.34, 0.56], z: 1, feather: 0.04 },
      { id: 'leg_front', role: 'leg_front', rect: [0.44, 0.54, 0.94, 1.00], pivot: [0.62, 0.56], z: 2, feather: 0.04 },
      { id: 'torso',     role: 'torso',     rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.44, 0.46], z: 3 },
      { id: 'head',      role: 'head',      rect: [0.56, 0.22, 0.92, 0.60], pivot: [0.60, 0.44], z: 4, feather: 0.05, parent: 'torso' },
      { id: 'orb',       role: 'orb',       rect: [0.68, 0.02, 1.00, 0.44], pivot: [0.83, 0.23], z: 5, feather: 0.04, parent: 'torso' },
    ],
  },
  egypt_thoth_priest: {
    src: 'assets/desert_rig/egypt_thoth_priest.png',
    targetHeight: 74,
    attackDur: 0.32,
    walkFreq: 1.0,
    walkBob: 4.5,
    walkTiltDeg: 3.0,
    motion: 'float',
    glowColor: '#38bdf8',
    footOffset: 6,
    bones: [
      { id: 'cloak',     role: 'cloak',     rect: [0.00, 0.30, 0.42, 0.86], pivot: [0.40, 0.34], z: 1, feather: 0.05, parent: 'torso' },
      { id: 'arm_back',  role: 'arm_back',  rect: [0.02, 0.22, 0.32, 0.56], pivot: [0.30, 0.34], z: 2, feather: 0.05, parent: 'torso' },
      { id: 'torso',     role: 'torso',     rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.46, 0.52], z: 3 },
      { id: 'head',      role: 'head',      rect: [0.26, 0.00, 0.68, 0.28], pivot: [0.46, 0.26], z: 4, feather: 0.04, parent: 'torso' },
      { id: 'arm_front', role: 'arm_front', rect: [0.56, 0.02, 1.00, 0.94], pivot: [0.59, 0.34], z: 5, feather: 0.05, parent: 'torso' },
    ],
  },
  egypt_bastet_runner: {
    src: 'assets/desert_rig/egypt_bastet_runner.png',
    targetHeight: 68,
    attackDur: 0.26,
    walkFreq: 1.65,
    walkBob: 5.0,
    walkTiltDeg: 6.0,
    motion: 'sprint',
    slashColor: '#facc15',
    bones: [
      { id: 'tail',      role: 'tail',      rect: [0.00, 0.54, 0.28, 0.82], pivot: [0.26, 0.62], z: 1, feather: 0.04 },
      { id: 'leg_back',  role: 'leg_back',  rect: [0.46, 0.58, 0.78, 0.94], pivot: [0.52, 0.60], z: 2, feather: 0.045 },
      { id: 'leg_front', role: 'leg_front', rect: [0.10, 0.58, 0.46, 1.00], pivot: [0.36, 0.60], z: 3, feather: 0.045 },
      {
        id: 'arm_back',
        role: 'arm_back',
        rect: [0.11, 0.22, 0.52, 0.60],
        poly: [[0.11, 0.30], [0.40, 0.22], [0.42, 0.36], [0.31, 0.42], [0.52, 0.52], [0.44, 0.60], [0.18, 0.48]],
        pivot: [0.40, 0.29],
        z: 4,
        feather: 0.04,
        parent: 'torso',
      },
      { id: 'torso',     role: 'torso',     rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.52, 0.48], z: 5 },
      { id: 'head',      role: 'head',      rect: [0.56, 0.00, 0.80, 0.28], pivot: [0.65, 0.25], z: 6, feather: 0.04, parent: 'torso' },
      {
        id: 'arm_front',
        role: 'arm_front',
        rect: [0.67, 0.27, 1.00, 0.66],
        poly: [[0.67, 0.27], [0.87, 0.28], [1.00, 0.52], [1.00, 0.66], [0.86, 0.56], [0.69, 0.42]],
        pivot: [0.70, 0.34],
        z: 7,
        feather: 0.04,
        parent: 'torso',
      },
    ],
  },
  egypt_horus_falcon: {
    src: 'assets/desert_rig/egypt_horus_falcon.png',
    targetHeight: 78,
    attackDur: 0.28,
    walkFreq: 1.0,
    walkBob: 6.5,
    walkTiltDeg: 5.0,
    motion: 'fly',
    slashColor: '#38bdf8',
    glowColor: '#fef08a',
    bones: [
      {
        id: 'wing_back',
        role: 'wing_back',
        rect: [0.72, 0.04, 1.00, 0.54],
        poly: [[0.76, 0.36], [0.78, 0.24], [0.96, 0.04], [1.00, 0.16], [0.90, 0.54], [0.72, 0.54]],
        pivot: [0.74, 0.42],
        z: 1,
        feather: 0.045,
        parent: 'torso',
      },
      { id: 'tail',       role: 'tail',       rect: [0.10, 0.64, 0.46, 1.00], pivot: [0.40, 0.66], z: 2, feather: 0.05 },
      { id: 'torso',      role: 'torso',      rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.52, 0.54], z: 3 },
      { id: 'head',       role: 'head',       rect: [0.50, 0.30, 0.76, 0.58], pivot: [0.58, 0.44], z: 4, feather: 0.04, parent: 'torso' },
      { id: 'orb',        role: 'orb',        rect: [0.44, 0.00, 0.76, 0.36], pivot: [0.60, 0.20], z: 5, feather: 0.03, parent: 'torso' },
      {
        id: 'wing_front',
        role: 'wing_front',
        rect: [0.00, 0.00, 0.50, 0.70],
        poly: [[0.00, 0.00], [0.36, 0.06], [0.50, 0.36], [0.44, 0.56], [0.22, 0.70], [0.00, 0.70]],
        pivot: [0.44, 0.44],
        z: 6,
        feather: 0.045,
        parent: 'torso',
      },
    ],
  },
  egypt_pharaoh: {
    src: 'assets/desert_rig/egypt_pharaoh.png',
    targetHeight: 148,
    attackDur: 0.48,
    walkFreq: 0.7,
    walkBob: 5.5,
    walkTiltDeg: 3.0,
    motion: 'boss_float',
    glowColor: '#fbbf24',
    footOffset: 10,
    bones: [
      { id: 'arm_back',  role: 'arm_back',  rect: [0.56, 0.28, 0.98, 0.68], pivot: [0.58, 0.35], z: 1, feather: 0.05, parent: 'torso' },
      { id: 'torso',     role: 'torso',     rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.48, 0.52], z: 2 },
      { id: 'head',      role: 'head',      rect: [0.30, 0.02, 0.66, 0.30], pivot: [0.48, 0.27], z: 3, feather: 0.04, parent: 'torso' },
      { id: 'arm_front', role: 'arm_front', rect: [0.00, 0.00, 0.35, 0.68], pivot: [0.34, 0.33], z: 4, feather: 0.045, parent: 'torso' },
    ],
  },
  egypt_sphinx: {
    src: 'assets/desert_rig/egypt_sphinx.png',
    targetHeight: 138,
    attackDur: 0.50,
    walkFreq: 0.65,
    walkBob: 4.0,
    walkTiltDeg: 3.0,
    motion: 'boss_stomp',
    slashColor: '#f59e0b',
    glowColor: '#fef08a',
    bones: [
      { id: 'tail',      role: 'tail',      rect: [0.00, 0.40, 0.22, 0.84], pivot: [0.20, 0.54], z: 1, feather: 0.05 },
      { id: 'leg_back',  role: 'leg_back',  rect: [0.10, 0.58, 0.46, 1.00], pivot: [0.28, 0.62], z: 2, feather: 0.05 },
      { id: 'leg_front', role: 'leg_front', rect: [0.44, 0.54, 1.00, 1.00], pivot: [0.60, 0.58], z: 3, feather: 0.05 },
      { id: 'torso',     role: 'torso',     rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.48, 0.52], z: 4 },
      { id: 'head',      role: 'head',      rect: [0.46, 0.00, 0.86, 0.46], pivot: [0.64, 0.38], z: 5, feather: 0.05, parent: 'torso' },
    ],
  },
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Articulated hierarchical joint-rig renderer for all 9 Ancient Egyptian
 * Desert Oasis enemies. Each approved painterly PNG sprite is compiled once
 * into cached soft-feathered bone parts (head, torso, legs, arms/weapons,
 * wings, tail, cloak, orb) so walking, flying, scuttling, and attacking
 * animate real joints with zero seams or ghost limbs.
 */
export class DesertRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<DesertUnitId, HTMLImageElement>();
  private readonly rigs = new Map<DesertUnitId, CompiledBone[]>();
  private readonly readyUnits = new Set<DesertUnitId>();

  constructor() {
    for (const unitId of Object.keys(DESERT_CONFIGS) as DesertUnitId[]) {
      const cfg = DESERT_CONFIGS[unitId];
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0) {
          this.images.set(unitId, img);
          this.rigs.set(unitId, compileArticulatedBones(img, cfg.bones));
          this.readyUnits.add(unitId);
        }
      };
      img.src = cfg.src;
    }
  }

  isReady(configId: string): configId is DesertUnitId {
    return this.readyUnits.has(configId as DesertUnitId);
  }

  draw(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    anim: UnitAnimState,
    time: number,
    isFrozen: boolean,
  ): number {
    const unitId = enemy.configId as DesertUnitId;
    const cfg = DESERT_CONFIGS[unitId];
    const img = this.images.get(unitId);
    const bones = this.rigs.get(unitId);
    if (!img || !bones || img.naturalHeight <= 0) return cfg.targetHeight;

    const isMoving = !isFrozen && !enemy.blockedById && enemy.bossSkillWindup <= 0;
    const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
    const isAttacking = activeSwing > 0;
    const atkP = isAttacking ? clamp01(1 - activeSwing / cfg.attackDur) : 0;
    const isSkillWindup = enemy.bossSkillWindup > 0;

    const phaseSeed = enemy.distanceTraveled * 0.05;
    const breath = isFrozen ? 0 : Math.sin(time * 3.2 + phaseSeed);
    const wp = anim.walkPhase * cfg.walkFreq;
    const sinW = isMoving ? Math.sin(wp) : 0;
    const absW = isMoving ? Math.abs(sinW) : 0;

    // Root body transform
    let dx = 0;
    let dy = -(cfg.footOffset ?? 0);
    let rotDeg = 0;
    let sx = 1;
    let sy = 1;

    // Per-bone joint poses
    const poses: Record<string, BonePose> = {};

    // 1. Articulated walking / flying / scuttling / floating joint choreography
    if (cfg.motion === 'fly') {
      const flap = isFrozen ? 0 : Math.sin(time * 8.4 + phaseSeed);
      dy += flap * cfg.walkBob;
      rotDeg = isFrozen ? 0 : flap * cfg.walkTiltDeg;
      poses.torso = { rotDeg: flap * 3.0, dy: breath * 0.5 };
      poses.wing_front = { rotDeg: flap * 32, sy: 1 - Math.abs(flap) * 0.14 };
      poses.wing_back = { rotDeg: -flap * 26, sy: 1 - Math.abs(flap) * 0.12 };
      poses.tail = { rotDeg: -flap * 10 };
      poses.head = { rotDeg: -flap * 5 };
      poses.orb = { dy: Math.sin(time * 5 + phaseSeed) * 2.2 };
    } else if (cfg.motion === 'float' || cfg.motion === 'boss_float') {
      const hover = isFrozen ? 0 : Math.sin(time * 3.6 + phaseSeed);
      dy += hover * cfg.walkBob;
      rotDeg = isFrozen ? 0 : Math.sin(time * 2.2 + phaseSeed) * cfg.walkTiltDeg;
      poses.torso = { rotDeg: hover * 2.5, dy: breath * 0.6 };
      poses.head = { rotDeg: -hover * 4, dy: hover * 0.8 };
      poses.cloak = { rotDeg: hover * 10 + (isMoving ? -6 : 0) };
      poses.arm_back = { rotDeg: -hover * 9 };
      poses.arm_front = { rotDeg: hover * 8 };
    } else if (cfg.motion === 'scuttle') {
      const sc = isMoving ? Math.sin(wp * 2.0) : 0;
      dy -= absW * cfg.walkBob;
      rotDeg = sc * cfg.walkTiltDeg;
      poses.torso = { rotDeg: sc * 2.4, dy: breath * 0.5 };
      poses.leg_front = { rotDeg: sc * 18, dy: Math.abs(sc) * 1.2 };
      poses.leg_back = { rotDeg: -sc * 18, dy: (1 - Math.abs(sc)) * 1.2 };
      poses.head = { rotDeg: sc * 6 };
      poses.orb = { dy: Math.sin(time * 7 + phaseSeed) * 3.0 };
    } else if (cfg.motion === 'sprint') {
      dy -= absW * cfg.walkBob;
      rotDeg = isMoving ? 5 + sinW * cfg.walkTiltDeg : breath * 1.5;
      poses.torso = { rotDeg: sinW * 2.8, dy: breath * 0.6 };
      poses.leg_front = { rotDeg: sinW * 28 };
      poses.leg_back = { rotDeg: -sinW * 28 };
      poses.arm_front = { rotDeg: -sinW * 20 };
      poses.arm_back = { rotDeg: sinW * 22 };
      poses.head = { rotDeg: -sinW * 5 };
      poses.tail = { rotDeg: Math.sin(time * 10 + phaseSeed) * 16 + (isMoving ? -10 : 0) };
    } else if (cfg.motion === 'boss_stomp') {
      dy -= absW * cfg.walkBob;
      rotDeg = sinW * cfg.walkTiltDeg;
      poses.torso = { rotDeg: sinW * 2.8, dy: breath * 0.6 };
      poses.leg_front = { rotDeg: sinW * 16 };
      poses.leg_back = { rotDeg: -sinW * 16 };
      poses.head = { rotDeg: -sinW * 4, dy: breath * 1.2 };
      poses.tail = { rotDeg: Math.sin(time * 4.5 + phaseSeed) * 12 };
    } else {
      // Standard bipedal walk: legs & arms swing in crisp opposite phase!
      dy -= absW * cfg.walkBob;
      rotDeg = sinW * cfg.walkTiltDeg;
      poses.torso = { rotDeg: sinW * 2.8, dy: breath * 0.6 };
      poses.leg_front = { rotDeg: sinW * 22 };
      poses.leg_back = { rotDeg: -sinW * 22 };
      poses.arm_front = { rotDeg: -sinW * 14 };
      poses.arm_back = { rotDeg: sinW * 16 };
      poses.head = { rotDeg: -sinW * 4 + breath * 1.6 };
      poses.cloak = { rotDeg: (isMoving ? -9 : 0) + Math.sin(time * 6 + phaseSeed) * 7 };
    }

    // 2. Articulated Attack Joint Choreography (wind-up -> joint snap slash/thrust -> recover)
    if (isSkillWindup) {
      const pulse = Math.sin(time * 16) * 0.5 + 0.5;
      dy -= 6 + pulse * 4;
      rotDeg -= 8;
      poses.torso = { rotDeg: -4 - pulse * 2, dy: -1.5 * pulse };
      poses.head = { ...(poses.head ?? {}), rotDeg: -10 };
      poses.arm_front = { rotDeg: unitId === 'egypt_pharaoh' ? -28 : -44 };
      poses.arm_back = { rotDeg: 26 };
    } else if (isAttacking) {
      if (atkP < 0.30) {
        const e = Math.sin((atkP / 0.30) * Math.PI * 0.5);
        dx -= 4 * e;
        rotDeg -= 5 * e;
        poses.torso = { rotDeg: -5 * e, dx: -1.5 * e };
        if (unitId === 'egypt_pharaoh') {
          poses.arm_front = { rotDeg: lerp(0, -34, e) };
          poses.arm_back = { rotDeg: lerp(0, 28, e) };
        } else if (unitId === 'egypt_sphinx') {
          poses.head = { rotDeg: lerp(0, -16, e) };
          poses.leg_front = { rotDeg: lerp(0, -28, e) };
        } else if (unitId === 'egypt_horus_falcon') {
          poses.wing_front = { rotDeg: lerp(0, -38, e) };
          poses.wing_back = { rotDeg: lerp(0, -30, e) };
          poses.head = { rotDeg: lerp(0, -10, e) };
        } else if (unitId === 'egypt_scarab') {
          poses.head = { rotDeg: lerp(0, -18, e) };
          poses.orb = { dy: -4 * e, dx: -3 * e };
        } else if (unitId === 'egypt_sand_archer') {
          poses.arm_front = { rotDeg: lerp(0, -14, e) };
          poses.head = { rotDeg: lerp(0, -4, e) };
        } else if (unitId === 'egypt_anubis_guard') {
          poses.arm_front = { rotDeg: lerp(0, -24, e) };
          poses.arm_back = { rotDeg: lerp(0, 14, e) };
          poses.head = { rotDeg: lerp(0, -5, e) };
        } else {
          poses.arm_front = { rotDeg: lerp(0, -48, e) };
          poses.arm_back = { rotDeg: lerp(0, 22, e) };
          poses.head = { rotDeg: lerp(0, -6, e) };
        }
      } else if (atkP < 0.62) {
        const e = Math.sin(((atkP - 0.30) / 0.32) * Math.PI * 0.5);
        dx += (cfg.motion === 'boss_stomp' ? 12 : 9) * e;
        rotDeg += 6 * e;
        poses.torso = { rotDeg: lerp(-5, 7, e), dx: lerp(-1.5, 2.5, e) };
        if (unitId === 'egypt_pharaoh') {
          poses.arm_front = { rotDeg: lerp(-34, 42, e) };
          poses.arm_back = { rotDeg: lerp(28, -22, e) };
        } else if (unitId === 'egypt_sphinx') {
          poses.head = { rotDeg: lerp(-16, 18, e) };
          poses.leg_front = { rotDeg: lerp(-28, 34, e) };
        } else if (unitId === 'egypt_horus_falcon') {
          poses.wing_front = { rotDeg: lerp(-38, 44, e) };
          poses.wing_back = { rotDeg: lerp(-30, 34, e) };
          poses.head = { rotDeg: lerp(-10, 14, e) };
        } else if (unitId === 'egypt_scarab') {
          poses.head = { rotDeg: lerp(-18, 22, e) };
          poses.orb = { dy: 2 * e, dx: 8 * e };
        } else if (unitId === 'egypt_sand_archer') {
          poses.arm_front = { rotDeg: lerp(-14, 16, e) };
          poses.head = { rotDeg: lerp(-4, 4, e) };
        } else if (unitId === 'egypt_anubis_guard') {
          poses.arm_front = { rotDeg: lerp(-24, 28, e) };
          poses.arm_back = { rotDeg: lerp(14, -12, e) };
          poses.head = { rotDeg: lerp(-5, 6, e) };
        } else {
          poses.arm_front = { rotDeg: lerp(-48, 56, e) };
          poses.arm_back = { rotDeg: lerp(22, -16, e) };
          poses.head = { rotDeg: lerp(-6, 8, e) };
        }
      } else {
        const t = (atkP - 0.62) / 0.38;
        const e = t * t * (3 - 2 * t);
        dx += lerp(cfg.motion === 'boss_stomp' ? 12 : 9, 0, e);
        rotDeg += lerp(6, 0, e);
        poses.torso = { rotDeg: lerp(7, 0, e), dx: lerp(2.5, 0, e) };
        if (unitId === 'egypt_pharaoh') {
          poses.arm_front = { rotDeg: lerp(42, 0, e) };
          poses.arm_back = { rotDeg: lerp(-22, 0, e) };
        } else if (unitId === 'egypt_sphinx') {
          poses.head = { rotDeg: lerp(18, 0, e) };
          poses.leg_front = { rotDeg: lerp(34, 0, e) };
        } else if (unitId === 'egypt_horus_falcon') {
          poses.wing_front = { rotDeg: lerp(44, 0, e) };
          poses.wing_back = { rotDeg: lerp(34, 0, e) };
          poses.head = { rotDeg: lerp(14, 0, e) };
        } else if (unitId === 'egypt_scarab') {
          poses.head = { rotDeg: lerp(22, 0, e) };
          poses.orb = { dx: lerp(8, 0, e), dy: lerp(2, 0, e) };
        } else if (unitId === 'egypt_sand_archer') {
          poses.arm_front = { rotDeg: lerp(16, 0, e) };
          poses.head = { rotDeg: lerp(4, 0, e) };
        } else if (unitId === 'egypt_anubis_guard') {
          poses.arm_front = { rotDeg: lerp(28, 0, e) };
          poses.arm_back = { rotDeg: lerp(-12, 0, e) };
          poses.head = { rotDeg: lerp(6, 0, e) };
        } else {
          poses.arm_front = { rotDeg: lerp(56, 0, e) };
          poses.arm_back = { rotDeg: lerp(-16, 0, e) };
          poses.head = { rotDeg: lerp(8, 0, e) };
        }
      }
    }

    const drawH = cfg.targetHeight;
    const drawW = (img.naturalWidth / img.naturalHeight) * drawH;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    // All desert sprites face RIGHT natively; flip cleanly when moving left
    ctx.scale(anim.facingLeft ? -1 : 1, 1);

    // Subtle radiant solar halo behind Pharaoh & Thoth Priest
    if (
      (unitId === 'egypt_pharaoh' || unitId === 'egypt_thoth_priest') &&
      !isFrozen &&
      enemy.hitFlashTimer <= 0
    ) {
      const pulse = 0.72 + Math.sin(time * 4.8 + phaseSeed) * 0.28;
      const haloR = unitId === 'egypt_pharaoh' ? 58 : 26;
      const haloY = -drawH * (unitId === 'egypt_pharaoh' ? 0.58 : 0.66) + dy;
      const grad = ctx.createRadialGradient(
        dx,
        haloY,
        4,
        dx,
        haloY,
        haloR * (isSkillWindup ? 1.35 : 1),
      );
      if (unitId === 'egypt_pharaoh') {
        grad.addColorStop(0, `rgba(254, 240, 138, ${0.42 * pulse})`);
        grad.addColorStop(0.55, `rgba(245, 158, 11, ${0.18 * pulse})`);
        grad.addColorStop(1, 'rgba(245, 158, 11, 0)');
      } else {
        grad.addColorStop(0, `rgba(103, 232, 249, ${0.36 * pulse})`);
        grad.addColorStop(0.6, `rgba(56, 189, 248, ${0.14 * pulse})`);
        grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      }
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(dx, haloY, haloR * (isSkillWindup ? 1.35 : 1), 0, Math.PI * 2);
      ctx.fill();
    }

    drawArticulatedBones(
      ctx,
      bones,
      img.naturalWidth,
      img.naturalHeight,
      drawH,
      this.filterMode,
      poses,
      {
        dx,
        dy,
        rotDeg,
        sx: sx * anim.scaleX,
        sy: sy * anim.scaleY,
      },
    );

    // Attack VFX overlays (golden slash arcs / solar cast pulses)
    if (isAttacking && atkP > 0.34 && atkP < 0.80) {
      const vfxAlpha = Math.sin(((atkP - 0.34) / 0.46) * Math.PI);
      if (cfg.slashColor) {
        this.drawSlashArc(
          ctx,
          drawW * 0.24,
          -drawH * 0.46 + dy,
          unitId === 'egypt_sphinx' ? 46 : unitId === 'egypt_anubis_guard' ? 34 : 26,
          cfg.slashColor,
          unitId === 'egypt_sphinx' ? 4.2 : 3.2,
          vfxAlpha,
        );
      } else if (cfg.glowColor) {
        ctx.save();
        ctx.globalAlpha = vfxAlpha * 0.85;
        const gx = drawW * 0.34;
        const gy = -drawH * (unitId === 'egypt_scarab' ? 0.55 : 0.62) + dy;
        const gr = unitId === 'egypt_pharaoh' ? 34 : 18;
        const g = ctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
        g.addColorStop(0, '#ffffff');
        g.addColorStop(0.5, cfg.glowColor);
        g.addColorStop(1, 'rgba(255, 255, 255, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(gx, gy, gr, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }

    // Subtle ambient golden sand motes on Desert casters, guardians & bosses
    if (
      !isFrozen &&
      (unitId === 'egypt_pharaoh' ||
        unitId === 'egypt_sphinx' ||
        unitId === 'egypt_thoth_priest' ||
        unitId === 'egypt_anubis_guard')
    ) {
      const count = unitId === 'egypt_pharaoh' || unitId === 'egypt_sphinx' ? 6 : 3;
      const spreadX = unitId === 'egypt_pharaoh' || unitId === 'egypt_sphinx' ? 40 : 20;
      ctx.save();
      for (let i = 0; i < count; i++) {
        const life = (time * (0.45 + (i % 3) * 0.12) + phaseSeed * 0.37 + i * 0.31) % 1;
        const mx = Math.sin(life * Math.PI * 2 + i * 1.7 + phaseSeed) * spreadX * 0.72 + (i - count / 2) * 5;
        const my = -life * drawH * 0.85 + dy;
        const alpha = Math.sin(life * Math.PI) * 0.58;
        ctx.fillStyle = i % 2 === 0 ? `rgba(253, 224, 71, ${alpha})` : `rgba(251, 191, 36, ${alpha * 0.85})`;
        ctx.beginPath();
        ctx.arc(mx, my, 1.3 + (i % 2) * 0.9, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Boss skill windup expanding solar ring
    if (isSkillWindup) {
      const ringT = (time * 2.4) % 1;
      const ringR = 26 + ringT * 62;
      ctx.save();
      ctx.globalAlpha = (1 - ringT) * 0.72;
      ctx.strokeStyle = unitId === 'egypt_pharaoh' ? '#fef08a' : '#f59e0b';
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(0, -drawH * 0.42 + dy, ringR, ringR * 0.48, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
    return cfg.targetHeight - dy;
  }

  private drawSlashArc(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    color: string,
    lineWidth: number,
    alpha: number,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = clamp01(alpha) * 0.9;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, radius, -Math.PI * 0.48, Math.PI * 0.36);
    ctx.stroke();
    ctx.strokeStyle = '#fefce8';
    ctx.lineWidth = lineWidth * 0.45;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 1.5, -Math.PI * 0.40, Math.PI * 0.28);
    ctx.stroke();
    ctx.restore();
  }
}
