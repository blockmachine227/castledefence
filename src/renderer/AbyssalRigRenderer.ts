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

export type AbyssalUnitId =
  | 'abyss_murloc'
  | 'abyss_coral_golem'
  | 'abyss_nautilus_archer'
  | 'abyss_piranha'
  | 'abyss_siren_mage'
  | 'abyss_jelly_dasher'
  | 'abyss_manta_ray'
  | 'abyss_kraken'
  | 'abyss_leviathan';

interface AbyssalUnitConfig {
  src: string;
  targetHeight: number;
  attackDur: number;
  walkFreq: number;
  walkBob: number;
  walkTiltDeg: number;
  motion: 'walk' | 'stomp' | 'float' | 'dart' | 'glide' | 'fly' | 'boss_writhe' | 'boss_stomp';
  slashColor?: string;
  glowColor?: string;
  footOffset?: number;
  bones: readonly BoneDef[];
}

const ABYSSAL_CONFIGS: Record<AbyssalUnitId, AbyssalUnitConfig> = {
  abyss_murloc: {
    src: 'assets/abyssal_rig/abyss_murloc.png',
    targetHeight: 64,
    attackDur: 0.30,
    walkFreq: 1.15,
    walkBob: 3.6,
    walkTiltDeg: 4.5,
    motion: 'walk',
    slashColor: '#fb7185',
    bones: [
      { id: 'tail',      role: 'tail',      rect: [0.00, 0.52, 0.28, 0.86], pivot: [0.26, 0.64], z: 1, feather: 0.05 },
      { id: 'leg_back',  role: 'leg_back',  rect: [0.50, 0.62, 0.78, 1.00], pivot: [0.56, 0.64], z: 2, feather: 0.05 },
      { id: 'leg_front', role: 'leg_front', rect: [0.16, 0.62, 0.52, 1.00], pivot: [0.34, 0.64], z: 3, feather: 0.05 },
      { id: 'torso',     role: 'torso',     rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.46, 0.52], z: 4 },
      { id: 'head',      role: 'head',      rect: [0.32, 0.00, 0.74, 0.38], pivot: [0.54, 0.30], z: 5, feather: 0.05, parent: 'torso' },
      {
        id: 'arm_front',
        role: 'arm_front',
        rect: [0.56, 0.24, 1.00, 0.68],
        poly: [[0.56, 0.42], [0.78, 0.34], [1.00, 0.24], [1.00, 0.38], [0.78, 0.56], [0.64, 0.68], [0.56, 0.58]],
        pivot: [0.62, 0.48],
        z: 6,
        feather: 0.04,
        parent: 'torso',
      },
    ],
  },
  abyss_coral_golem: {
    src: 'assets/abyssal_rig/abyss_coral_golem.png',
    targetHeight: 78,
    attackDur: 0.38,
    walkFreq: 0.85,
    walkBob: 3.8,
    walkTiltDeg: 3.5,
    motion: 'stomp',
    slashColor: '#22d3ee',
    bones: [
      { id: 'leg_back',  role: 'leg_back',  rect: [0.50, 0.60, 0.80, 1.00], pivot: [0.62, 0.62], z: 1, feather: 0.05 },
      { id: 'leg_front', role: 'leg_front', rect: [0.16, 0.60, 0.52, 1.00], pivot: [0.36, 0.62], z: 2, feather: 0.05 },
      { id: 'arm_back',  role: 'arm_back',  rect: [0.66, 0.22, 1.00, 0.70], pivot: [0.70, 0.34], z: 3, feather: 0.05, parent: 'torso' },
      { id: 'torso',     role: 'torso',     rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.48, 0.50], z: 4 },
      { id: 'head',      role: 'head',      rect: [0.42, 0.00, 0.74, 0.26], pivot: [0.55, 0.23], z: 5, feather: 0.04, parent: 'torso' },
      { id: 'arm_front', role: 'arm_front', rect: [0.00, 0.20, 0.34, 0.76], pivot: [0.28, 0.34], z: 6, feather: 0.05, parent: 'torso' },
    ],
  },
  abyss_nautilus_archer: {
    src: 'assets/abyssal_rig/abyss_nautilus_archer.png',
    targetHeight: 64,
    attackDur: 0.28,
    walkFreq: 1.0,
    walkBob: 4.2,
    walkTiltDeg: 3.5,
    motion: 'float',
    glowColor: '#67e8f9',
    footOffset: 6,
    bones: [
      { id: 'tentacle',  role: 'tentacle',  rect: [0.04, 0.56, 0.74, 1.00], pivot: [0.42, 0.60], z: 1, feather: 0.05 },
      { id: 'torso',     role: 'torso',     rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.40, 0.44], z: 2 },
      { id: 'arm_front', role: 'arm_front', rect: [0.56, 0.32, 1.00, 0.76], pivot: [0.60, 0.50], z: 3, feather: 0.05, parent: 'torso' },
    ],
  },
  abyss_piranha: {
    src: 'assets/abyssal_rig/abyss_piranha.png',
    targetHeight: 52,
    attackDur: 0.24,
    walkFreq: 2.2,
    walkBob: 4.0,
    walkTiltDeg: 5.5,
    motion: 'dart',
    slashColor: '#f43f5e',
    footOffset: 8,
    bones: [
      { id: 'tail',  role: 'tail',  rect: [0.00, 0.20, 0.28, 0.80], pivot: [0.24, 0.50], z: 1, feather: 0.05 },
      { id: 'torso', role: 'torso', rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.48, 0.50], z: 2 },
      { id: 'head',  role: 'head',  rect: [0.62, 0.18, 1.00, 0.84], pivot: [0.66, 0.48], z: 3, feather: 0.05, parent: 'torso' },
    ],
  },
  abyss_siren_mage: {
    src: 'assets/abyssal_rig/abyss_siren_mage.png',
    targetHeight: 72,
    attackDur: 0.30,
    walkFreq: 1.0,
    walkBob: 5.0,
    walkTiltDeg: 3.0,
    motion: 'float',
    glowColor: '#22d3ee',
    footOffset: 8,
    bones: [
      { id: 'cloak',     role: 'cloak',     rect: [0.00, 0.16, 0.36, 0.72], pivot: [0.34, 0.32], z: 1, feather: 0.05, parent: 'torso' },
      {
        id: 'tail',
        role: 'tail',
        rect: [0.00, 0.62, 0.64, 1.00],
        poly: [[0.32, 0.62], [0.64, 0.64], [0.62, 0.86], [0.38, 1.00], [0.00, 1.00], [0.00, 0.80], [0.22, 0.74]],
        pivot: [0.46, 0.66],
        z: 2,
        feather: 0.045,
      },
      { id: 'torso',     role: 'torso',     rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.48, 0.46], z: 3 },
      { id: 'head',      role: 'head',      rect: [0.34, 0.00, 0.66, 0.28], pivot: [0.50, 0.25], z: 4, feather: 0.04, parent: 'torso' },
      {
        id: 'arm_front',
        role: 'arm_front',
        rect: [0.61, 0.00, 1.00, 0.94],
        poly: [[0.61, 0.30], [0.78, 0.28], [0.78, 0.00], [1.00, 0.00], [1.00, 0.44], [0.70, 0.98], [0.58, 0.98], [0.70, 0.46], [0.61, 0.44]],
        pivot: [0.63, 0.38],
        z: 5,
        feather: 0.04,
        parent: 'torso',
      },
    ],
  },
  abyss_jelly_dasher: {
    src: 'assets/abyssal_rig/abyss_jelly_dasher.png',
    targetHeight: 64,
    attackDur: 0.26,
    walkFreq: 1.6,
    walkBob: 5.2,
    walkTiltDeg: 4.5,
    motion: 'glide',
    glowColor: '#a78bfa',
    footOffset: 8,
    bones: [
      { id: 'tentacle', role: 'tentacle', rect: [0.00, 0.42, 0.86, 1.00], pivot: [0.54, 0.46], z: 1, feather: 0.06, parent: 'torso' },
      { id: 'torso',    role: 'torso',    rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.62, 0.28], z: 2 },
    ],
  },
  abyss_manta_ray: {
    src: 'assets/abyssal_rig/abyss_manta_ray.png',
    targetHeight: 74,
    attackDur: 0.28,
    walkFreq: 1.0,
    walkBob: 6.8,
    walkTiltDeg: 4.5,
    motion: 'fly',
    slashColor: '#38bdf8',
    glowColor: '#67e8f9',
    bones: [
      {
        id: 'wing_back',
        role: 'wing_back',
        rect: [0.68, 0.20, 1.00, 0.54],
        poly: [[0.68, 0.34], [1.00, 0.20], [1.00, 0.38], [0.88, 0.54], [0.68, 0.52]],
        pivot: [0.72, 0.44],
        z: 1,
        feather: 0.045,
        parent: 'torso',
      },
      {
        id: 'tail',
        role: 'tail',
        rect: [0.00, 0.60, 0.46, 1.00],
        poly: [[0.34, 0.60], [0.46, 0.64], [0.28, 0.88], [0.00, 1.00], [0.00, 0.78], [0.18, 0.70]],
        pivot: [0.38, 0.68],
        z: 2,
        feather: 0.04,
      },
      { id: 'torso',      role: 'torso',      rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.54, 0.46], z: 3 },
      {
        id: 'wing_front',
        role: 'wing_front',
        rect: [0.00, 0.00, 0.52, 0.68],
        poly: [[0.00, 0.00], [0.36, 0.02], [0.52, 0.34], [0.42, 0.62], [0.06, 0.68], [0.00, 0.40]],
        pivot: [0.46, 0.40],
        z: 4,
        feather: 0.045,
        parent: 'torso',
      },
    ],
  },
  abyss_kraken: {
    src: 'assets/abyssal_rig/abyss_kraken.png',
    targetHeight: 144,
    attackDur: 0.48,
    walkFreq: 0.75,
    walkBob: 5.5,
    walkTiltDeg: 3.5,
    motion: 'boss_writhe',
    slashColor: '#22d3ee',
    glowColor: '#818cf8',
    footOffset: 6,
    bones: [
      { id: 'tentacle',       role: 'tentacle',       rect: [0.00, 0.44, 0.46, 1.00], pivot: [0.36, 0.50], z: 1, feather: 0.06, parent: 'torso' },
      { id: 'torso',          role: 'torso',          rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.44, 0.44], z: 2 },
      { id: 'tentacle_right', role: 'tentacle_right', rect: [0.56, 0.08, 1.00, 0.94], pivot: [0.62, 0.48], z: 3, feather: 0.06, parent: 'torso' },
    ],
  },
  abyss_leviathan: {
    src: 'assets/abyssal_rig/abyss_leviathan.png',
    targetHeight: 138,
    attackDur: 0.50,
    walkFreq: 0.68,
    walkBob: 4.5,
    walkTiltDeg: 3.5,
    motion: 'boss_stomp',
    slashColor: '#fb7185',
    glowColor: '#22d3ee',
    bones: [
      {
        id: 'tail',
        role: 'tail',
        rect: [0.00, 0.04, 0.32, 0.80],
        poly: [[0.00, 0.04], [0.30, 0.04], [0.30, 0.34], [0.18, 0.44], [0.32, 0.66], [0.24, 0.80], [0.00, 0.72]],
        pivot: [0.24, 0.50],
        z: 1,
        feather: 0.045,
      },
      { id: 'leg_back',  role: 'leg_back',  rect: [0.16, 0.56, 0.48, 0.98], pivot: [0.32, 0.60], z: 2, feather: 0.05 },
      { id: 'leg_front', role: 'leg_front', rect: [0.46, 0.50, 0.94, 1.00], pivot: [0.62, 0.56], z: 3, feather: 0.05 },
      { id: 'torso',     role: 'torso',     rect: [0.00, 0.00, 1.00, 1.00], pivot: [0.48, 0.48], z: 4 },
      { id: 'head',      role: 'head',      rect: [0.64, 0.08, 1.00, 0.58], pivot: [0.68, 0.36], z: 5, feather: 0.05, parent: 'torso' },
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
 * Articulated hierarchical joint-rig renderer for all 9 Abyssal Coral Temple
 * enemies. Each approved painterly PNG sprite is compiled once into cached
 * soft-feathered anatomical bone canvases so walking, swimming, flying,
 * pulsing, writhing, and attacking animate real joints with zero seams.
 */
export class AbyssalRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<AbyssalUnitId, HTMLImageElement>();
  private readonly rigs = new Map<AbyssalUnitId, CompiledBone[]>();
  private readonly readyUnits = new Set<AbyssalUnitId>();

  constructor() {
    for (const unitId of Object.keys(ABYSSAL_CONFIGS) as AbyssalUnitId[]) {
      const cfg = ABYSSAL_CONFIGS[unitId];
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

  isReady(configId: string): configId is AbyssalUnitId {
    return this.readyUnits.has(configId as AbyssalUnitId);
  }

  draw(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    anim: UnitAnimState,
    time: number,
    isFrozen: boolean,
  ): number {
    const unitId = enemy.configId as AbyssalUnitId;
    const cfg = ABYSSAL_CONFIGS[unitId];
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

    let dx = 0;
    let dy = -(cfg.footOffset ?? 0);
    let rotDeg = 0;
    let sx = 1;
    let sy = 1;
    const poses: Record<string, BonePose> = {};

    // 1. Articulated underwater / flying / walking joint choreography
    if (cfg.motion === 'fly') {
      const flap = isFrozen ? 0 : Math.sin(time * 7.6 + phaseSeed);
      dy += flap * cfg.walkBob;
      rotDeg = isFrozen ? 0 : flap * cfg.walkTiltDeg;
      poses.torso = { rotDeg: flap * 3.0, dy: breath * 0.5 };
      poses.wing_front = { rotDeg: flap * 30, sy: 1 - Math.abs(flap) * 0.14 };
      poses.wing_back = { rotDeg: -flap * 24, sy: 1 - Math.abs(flap) * 0.12 };
      poses.tail = { rotDeg: -flap * 14 };
    } else if (cfg.motion === 'float') {
      const hover = isFrozen ? 0 : Math.sin(time * 3.6 + phaseSeed);
      dy += hover * cfg.walkBob;
      rotDeg = isFrozen ? 0 : Math.sin(time * 2.4 + phaseSeed) * cfg.walkTiltDeg;
      poses.torso = { rotDeg: hover * 2.5, dy: breath * 0.6 };
      poses.head = { rotDeg: -hover * 4, dy: hover * 0.8 };
      poses.cloak = { rotDeg: hover * 11 + (isMoving ? -6 : 0) };
      poses.tail = { rotDeg: Math.sin(time * 5.2 + phaseSeed) * 14 };
      poses.tentacle = { rotDeg: Math.sin(time * 6.2 + phaseSeed) * 12 };
      poses.arm_front = { rotDeg: hover * 7 };
    } else if (cfg.motion === 'glide') {
      // Jellyfish bell propulsion pulse + trailing tentacles lag behind
      const bell = isFrozen ? 0 : Math.sin(time * 6.4 + phaseSeed);
      dy += bell * cfg.walkBob;
      rotDeg = isFrozen ? 0 : 6 + Math.sin(time * 3.2 + phaseSeed) * cfg.walkTiltDeg;
      sx = 1 + bell * 0.08;
      sy = 1 - bell * 0.07;
      poses.torso = { rotDeg: bell * 2.2, dy: breath * 0.5 };
      poses.tentacle = { rotDeg: Math.sin(time * 6.4 + phaseSeed - 1.1) * 15 };
    } else if (cfg.motion === 'dart') {
      // Piranha rapid tail swish & head tracking
      const sw = isFrozen ? 0 : Math.sin(time * 16 + phaseSeed);
      dy += isMoving ? Math.sin(wp * 1.4) * cfg.walkBob : breath * 1.5;
      rotDeg = sw * cfg.walkTiltDeg * 0.5;
      poses.torso = { rotDeg: sw * 2.2, dy: breath * 0.5 };
      poses.tail = { rotDeg: sw * 24 };
      poses.head = { rotDeg: -sw * 5 };
    } else if (cfg.motion === 'boss_writhe') {
      // Kraken undulating tentacles independently of heavy mantle
      const w1 = isFrozen ? 0 : Math.sin(time * 4.4 + phaseSeed);
      const w2 = isFrozen ? 0 : Math.sin(time * 4.4 + phaseSeed + 1.8);
      dy += w1 * cfg.walkBob;
      rotDeg = isFrozen ? 0 : Math.sin(time * 2.4 + phaseSeed) * cfg.walkTiltDeg;
      poses.torso = { rotDeg: w1 * 2.4, dy: breath * 0.6 };
      poses.tentacle = { rotDeg: w1 * 18 };
      poses.tentacle_right = { rotDeg: w2 * 22 };
    } else if (cfg.motion === 'stomp' || cfg.motion === 'boss_stomp') {
      dy -= absW * cfg.walkBob;
      rotDeg = sinW * cfg.walkTiltDeg;
      poses.torso = { rotDeg: sinW * 2.8, dy: breath * 0.6 };
      poses.leg_front = { rotDeg: sinW * 18 };
      poses.leg_back = { rotDeg: -sinW * 18 };
      poses.arm_front = { rotDeg: -sinW * 14 };
      poses.arm_back = { rotDeg: sinW * 14 };
      poses.head = { rotDeg: -sinW * 4 + breath * 1.5 };
      poses.tail = { rotDeg: Math.sin(time * 4.6 + phaseSeed) * 14 };
    } else {
      // Murloc bipedal walk + swimming tail wag
      dy -= absW * cfg.walkBob;
      rotDeg = sinW * cfg.walkTiltDeg;
      poses.torso = { rotDeg: sinW * 2.8, dy: breath * 0.6 };
      poses.leg_front = { rotDeg: sinW * 24 };
      poses.leg_back = { rotDeg: -sinW * 24 };
      poses.arm_front = { rotDeg: -sinW * 6, dx: sinW * 1.6 };
      poses.head = { rotDeg: -sinW * 5 + breath * 1.5 };
      poses.tail = { rotDeg: Math.sin(time * 8 + phaseSeed) * 16 };
    }

    // 2. Articulated Attack Joint Choreography (wind-up -> strike -> recover)
    if (isSkillWindup) {
      const pulse = Math.sin(time * 16) * 0.5 + 0.5;
      dy -= 6 + pulse * 4;
      rotDeg -= 8;
      poses.torso = { rotDeg: -4 - pulse * 2, dy: -1.5 * pulse };
      poses.head = { ...(poses.head ?? {}), rotDeg: -10 };
      if (unitId === 'abyss_kraken') {
        poses.tentacle = { rotDeg: -26 };
        poses.tentacle_right = { rotDeg: -36 };
      } else {
        poses.arm_front = { rotDeg: -42 };
        poses.arm_back = { rotDeg: 28 };
      }
    } else if (isAttacking) {
      if (atkP < 0.30) {
        const e = Math.sin((atkP / 0.30) * Math.PI * 0.5);
        dx -= 4 * e;
        rotDeg -= 5 * e;
        poses.torso = { rotDeg: -5 * e, dx: -1.5 * e };
        if (unitId === 'abyss_kraken') {
          poses.tentacle_right = { rotDeg: lerp(0, -40, e) };
          poses.tentacle = { rotDeg: lerp(0, -24, e) };
        } else if (unitId === 'abyss_leviathan') {
          poses.head = { rotDeg: lerp(0, -20, e) };
          poses.leg_front = { rotDeg: lerp(0, -26, e) };
        } else if (unitId === 'abyss_piranha') {
          poses.head = { rotDeg: lerp(0, -16, e) };
          poses.tail = { rotDeg: lerp(0, -30, e) };
        } else if (unitId === 'abyss_manta_ray') {
          poses.wing_front = { rotDeg: lerp(0, -36, e) };
          poses.wing_back = { rotDeg: lerp(0, -28, e) };
        } else if (unitId === 'abyss_jelly_dasher') {
          sx = 1 + 0.14 * e;
          sy = 1 - 0.12 * e;
          poses.tentacle = { rotDeg: lerp(0, -22, e) };
        } else if (unitId === 'abyss_murloc') {
          poses.arm_front = { rotDeg: lerp(0, -8, e), dx: -1.5 * e, dy: 0.6 * e };
          poses.head = { rotDeg: lerp(0, -6, e) };
        } else {
          poses.arm_front = { rotDeg: lerp(0, -46, e) };
          poses.arm_back = { rotDeg: lerp(0, 22, e) };
          poses.head = { rotDeg: lerp(0, -6, e) };
        }
      } else if (atkP < 0.62) {
        const e = Math.sin(((atkP - 0.30) / 0.32) * Math.PI * 0.5);
        dx += (cfg.motion === 'boss_stomp' ? 12 : 9) * e;
        rotDeg += 6 * e;
        poses.torso = { rotDeg: lerp(-5, 7, e), dx: lerp(-1.5, 2.5, e) };
        if (unitId === 'abyss_kraken') {
          poses.tentacle_right = { rotDeg: lerp(-40, 52, e) };
          poses.tentacle = { rotDeg: lerp(-24, 30, e) };
        } else if (unitId === 'abyss_leviathan') {
          poses.head = { rotDeg: lerp(-20, 24, e) };
          poses.leg_front = { rotDeg: lerp(-26, 32, e) };
        } else if (unitId === 'abyss_piranha') {
          poses.head = { rotDeg: lerp(-16, 20, e) };
          poses.tail = { rotDeg: lerp(-30, 32, e) };
        } else if (unitId === 'abyss_manta_ray') {
          poses.wing_front = { rotDeg: lerp(-36, 42, e) };
          poses.wing_back = { rotDeg: lerp(-28, 32, e) };
        } else if (unitId === 'abyss_jelly_dasher') {
          sx = lerp(1.14, 0.92, e);
          sy = lerp(0.88, 1.14, e);
          poses.tentacle = { rotDeg: lerp(-22, 26, e) };
        } else if (unitId === 'abyss_murloc') {
          poses.arm_front = { rotDeg: lerp(-8, 10, e), dx: lerp(-1.5, 2.8, e), dy: lerp(0.6, -1.0, e) };
          poses.head = { rotDeg: lerp(-6, 8, e) };
        } else {
          poses.arm_front = { rotDeg: lerp(-46, 54, e) };
          poses.arm_back = { rotDeg: lerp(22, -16, e) };
          poses.head = { rotDeg: lerp(-6, 8, e) };
        }
      } else {
        const t = (atkP - 0.62) / 0.38;
        const e = t * t * (3 - 2 * t);
        dx += lerp(cfg.motion === 'boss_stomp' ? 12 : 9, 0, e);
        rotDeg += lerp(6, 0, e);
        poses.torso = { rotDeg: lerp(7, 0, e), dx: lerp(2.5, 0, e) };
        if (unitId === 'abyss_kraken') {
          poses.tentacle_right = { rotDeg: lerp(52, 0, e) };
          poses.tentacle = { rotDeg: lerp(30, 0, e) };
        } else if (unitId === 'abyss_leviathan') {
          poses.head = { rotDeg: lerp(24, 0, e) };
          poses.leg_front = { rotDeg: lerp(32, 0, e) };
        } else if (unitId === 'abyss_piranha') {
          poses.head = { rotDeg: lerp(20, 0, e) };
          poses.tail = { rotDeg: lerp(32, 0, e) };
        } else if (unitId === 'abyss_manta_ray') {
          poses.wing_front = { rotDeg: lerp(42, 0, e) };
          poses.wing_back = { rotDeg: lerp(32, 0, e) };
        } else if (unitId === 'abyss_jelly_dasher') {
          poses.tentacle = { rotDeg: lerp(26, 0, e) };
        } else if (unitId === 'abyss_murloc') {
          poses.arm_front = { rotDeg: lerp(10, 0, e), dx: lerp(2.8, 0, e), dy: lerp(-1.0, 0, e) };
          poses.head = { rotDeg: lerp(8, 0, e) };
        } else {
          poses.arm_front = { rotDeg: lerp(54, 0, e) };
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

    // All abyssal sprites face RIGHT natively; flip cleanly when moving left
    ctx.scale(anim.facingLeft ? -1 : 1, 1);

    // Subtle bioluminescent halo behind Siren, Jellyfish, and Kraken
    if (
      (unitId === 'abyss_siren_mage' ||
        unitId === 'abyss_jelly_dasher' ||
        unitId === 'abyss_kraken') &&
      !isFrozen &&
      enemy.hitFlashTimer <= 0
    ) {
      const pulse = 0.72 + Math.sin(time * 4.8 + phaseSeed) * 0.28;
      const haloR = unitId === 'abyss_kraken' ? 62 : 28;
      const haloY = -drawH * (unitId === 'abyss_kraken' ? 0.56 : 0.62) + dy;
      const grad = ctx.createRadialGradient(
        dx,
        haloY,
        4,
        dx,
        haloY,
        haloR * (isSkillWindup ? 1.35 : 1),
      );
      if (unitId === 'abyss_jelly_dasher') {
        grad.addColorStop(0, `rgba(167, 139, 250, ${0.40 * pulse})`);
        grad.addColorStop(0.55, `rgba(34, 211, 238, ${0.18 * pulse})`);
        grad.addColorStop(1, 'rgba(34, 211, 238, 0)');
      } else {
        grad.addColorStop(0, `rgba(103, 232, 249, ${0.38 * pulse})`);
        grad.addColorStop(0.55, `rgba(6, 182, 212, ${0.16 * pulse})`);
        grad.addColorStop(1, 'rgba(6, 182, 212, 0)');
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

    // Attack VFX overlays (coral/aqua slash arcs & bioluminescent pulses)
    if (isAttacking && atkP > 0.34 && atkP < 0.80) {
      const vfxAlpha = Math.sin(((atkP - 0.34) / 0.46) * Math.PI);
      if (cfg.slashColor) {
        this.drawSlashArc(
          ctx,
          drawW * 0.24,
          -drawH * 0.46 + dy,
          unitId === 'abyss_leviathan' || unitId === 'abyss_kraken'
            ? 46
            : unitId === 'abyss_coral_golem'
              ? 34
              : 26,
          cfg.slashColor,
          unitId === 'abyss_leviathan' || unitId === 'abyss_kraken' ? 4.2 : 3.2,
          vfxAlpha,
        );
      } else if (cfg.glowColor) {
        ctx.save();
        ctx.globalAlpha = vfxAlpha * 0.85;
        const gx = drawW * 0.34;
        const gy = -drawH * 0.58 + dy;
        const gr = 20;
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

    // Subtle rising translucent bioluminescent bubbles on Abyssal units
    if (!isFrozen) {
      const isBoss = unitId === 'abyss_kraken' || unitId === 'abyss_leviathan';
      const count = isBoss ? 5 : 2;
      const spreadX = isBoss ? 38 : 16;
      ctx.save();
      for (let i = 0; i < count; i++) {
        const life = (time * (0.42 + (i % 2) * 0.16) + phaseSeed * 0.43 + i * 0.47) % 1;
        const bx = Math.sin(life * Math.PI * 2.5 + i * 2.1 + phaseSeed) * spreadX * 0.65;
        const by = -drawH * 0.12 - life * drawH * 0.92 + dy;
        const r = (isBoss ? 2.4 : 1.6) + (i % 2) * 0.9;
        const alpha = Math.sin(life * Math.PI) * 0.56;
        ctx.strokeStyle = `rgba(103, 232, 249, ${alpha})`;
        ctx.fillStyle = `rgba(207, 250, 254, ${alpha * 0.30})`;
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.arc(bx, by, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }

    // Boss skill windup expanding abyssal ring
    if (isSkillWindup) {
      const ringT = (time * 2.4) % 1;
      const ringR = 26 + ringT * 64;
      ctx.save();
      ctx.globalAlpha = (1 - ringT) * 0.74;
      ctx.strokeStyle = unitId === 'abyss_kraken' ? '#22d3ee' : '#fb7185';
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
    ctx.strokeStyle = '#ecfeff';
    ctx.lineWidth = lineWidth * 0.45;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 1.5, -Math.PI * 0.40, Math.PI * 0.28);
    ctx.stroke();
    ctx.restore();
  }
}
