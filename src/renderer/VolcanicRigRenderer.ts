import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

export type VolcanicRigId =
  | 'magma_slime'
  | 'obsidian_golem'
  | 'flame_acolyte'
  | 'pyro_bomber';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

interface UnitRigConfig {
  targetHeightPx: number;
  sourceCharHeight: number;
  groundY: number;
  bodyOx: number;
  bodyOy: number;
  bodyKey: string;
  bones: Record<string, BoneSpec>;
}

const VOLCANIC_CONFIGS: Record<VolcanicRigId, UnitRigConfig> = {
  magma_slime: {
    targetHeightPx: 60,
    sourceCharHeight: 330,
    groundY: 465,
    bodyOx: 235,
    bodyOy: 310,
    bodyKey: 'body',
    bones: {
      arm_back:  { src: 'assets/volcanic_rig/magma_slime/arm_back.png',  px: 38, py: 43, ox: 375, oy: 295 },
      body:      { src: 'assets/volcanic_rig/magma_slime/body.png',      px: 213, py: 187, ox: 235, oy: 310 },
      arm_front: { src: 'assets/volcanic_rig/magma_slime/arm_front.png', px: 123, py: 43, ox: 210, oy: 295 },
      head:      { src: 'assets/volcanic_rig/magma_slime/head.png',      px: 68, py: 98, ox: 310, oy: 265 },
    },
  },
  obsidian_golem: {
    targetHeightPx: 76,
    sourceCharHeight: 440,
    groundY: 490,
    bodyOx: 265,
    bodyOy: 245,
    bodyKey: 'torso',
    bones: {
      leg_back:  { src: 'assets/volcanic_rig/obsidian_golem/leg_back.png',  px: 58, py: 28, ox: 325, oy: 315 },
      leg_front: { src: 'assets/volcanic_rig/obsidian_golem/leg_front.png', px: 103, py: 28, ox: 220, oy: 305 },
      arm_back:  { src: 'assets/volcanic_rig/obsidian_golem/arm_back.png',  px: 33, py: 53, ox: 370, oy: 165 },
      torso:     { src: 'assets/volcanic_rig/obsidian_golem/torso.png',     px: 118, py: 138, ox: 265, oy: 245 },
      head:      { src: 'assets/volcanic_rig/obsidian_golem/head.png',      px: 78, py: 118, ox: 295, oy: 140 },
      arm_front: { src: 'assets/volcanic_rig/obsidian_golem/arm_front.png', px: 102, py: 58, ox: 155, oy: 165 },
    },
  },
  flame_acolyte: {
    targetHeightPx: 66,
    sourceCharHeight: 440,
    groundY: 490,
    bodyOx: 245,
    bodyOy: 245,
    bodyKey: 'torso',
    bones: {
      leg_back:  { src: 'assets/volcanic_rig/flame_acolyte/leg_back.png',  px: 38, py: 28, ox: 295, oy: 315 },
      leg_front: { src: 'assets/volcanic_rig/flame_acolyte/leg_front.png', px: 108, py: 28, ox: 225, oy: 315 },
      arm_back:  { src: 'assets/volcanic_rig/flame_acolyte/arm_back.png',  px: 101, py: 77, ox: 165, oy: 185 },
      torso:     { src: 'assets/volcanic_rig/flame_acolyte/torso.png',     px: 138, py: 108, ox: 245, oy: 245 },
      head:      { src: 'assets/volcanic_rig/flame_acolyte/head.png',      px: 68, py: 92, ox: 250, oy: 165 },
      arm_front: { src: 'assets/volcanic_rig/flame_acolyte/arm_front.png', px: 28, py: 163, ox: 315, oy: 185 },
    },
  },
  pyro_bomber: {
    targetHeightPx: 62,
    sourceCharHeight: 380,
    groundY: 490,
    bodyOx: 245,
    bodyOy: 290,
    bodyKey: 'torso',
    bones: {
      tail:      { src: 'assets/volcanic_rig/pyro_bomber/tail.png',      px: 141, py: 115, ox: 175, oy: 330 },
      leg_back:  { src: 'assets/volcanic_rig/pyro_bomber/leg_back.png',  px: 163, py: 28, ox: 230, oy: 355 },
      leg_front: { src: 'assets/volcanic_rig/pyro_bomber/leg_front.png', px: 53, py: 28, ox: 285, oy: 355 },
      torso:     { src: 'assets/volcanic_rig/pyro_bomber/torso.png',     px: 108, py: 93, ox: 245, oy: 290 },
      head:      { src: 'assets/volcanic_rig/pyro_bomber/head.png',      px: 61, py: 138, ox: 265, oy: 225 },
      arms_bomb: { src: 'assets/volcanic_rig/pyro_bomber/arms_bomb.png', px: 48, py: 113, ox: 265, oy: 250 },
    },
  },
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Multi-unit Hierarchical Forward-Kinematics skeletal rig renderer for the
 * 4 Volcanic Caldera ground units (`magma_slime`, `obsidian_golem`,
 * `flame_acolyte`, `pyro_bomber`), all facing right (+X) with volcanic
 * ember/lava crack details and tailored walk & attack animations.
 */
export class VolcanicRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<VolcanicRigId, Map<string, HTMLImageElement>>();
  private readonly readyUnits = new Set<VolcanicRigId>();

  constructor() {
    for (const unitId of Object.keys(VOLCANIC_CONFIGS) as VolcanicRigId[]) {
      const cfg = VOLCANIC_CONFIGS[unitId];
      const boneMap = new Map<string, HTMLImageElement>();
      this.images.set(unitId, boneMap);
      const total = Object.keys(cfg.bones).length;

      for (const boneKey of Object.keys(cfg.bones)) {
        const img = new Image();
        img.onload = () => {
          if (img.naturalWidth > 0) {
            boneMap.set(boneKey, img);
            if (boneMap.size === total) {
              this.readyUnits.add(unitId);
            }
          }
        };
        img.src = cfg.bones[boneKey].src;
      }
    }
  }

  isReady(configId: string): configId is VolcanicRigId {
    return this.readyUnits.has(configId as VolcanicRigId);
  }

  private drawBoneAt(
    ctx: CanvasRenderingContext2D,
    unitId: VolcanicRigId,
    boneKey: string,
    wx: number,
    wy: number,
    scale: number,
    rotDeg = 0,
    sx = 1,
    sy = 1,
  ): void {
    const img = this.images.get(unitId)?.get(boneKey);
    if (!img) return;
    const spec = VOLCANIC_CONFIGS[unitId].bones[boneKey];

    ctx.save();
    ctx.translate(wx, wy);
    if (rotDeg !== 0) ctx.rotate((rotDeg * Math.PI) / 180);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    ctx.drawImage(
      getFilteredSprite(img, this.filterMode),
      -spec.px * scale,
      -spec.py * scale,
      img.naturalWidth * scale,
      img.naturalHeight * scale,
    );
    ctx.restore();
  }

  private fkFromBody(
    cfg: UnitRigConfig,
    scale: number,
    bWx: number,
    bWy: number,
    bodyRotDeg: number,
    ox: number,
    oy: number,
  ): [number, number] {
    const rad = (bodyRotDeg * Math.PI) / 180;
    const cosB = Math.cos(rad);
    const sinB = Math.sin(rad);
    const rx = (ox - cfg.bodyOx) * scale;
    const ry = (oy - cfg.bodyOy) * scale;
    return [bWx + rx * cosB - ry * sinB, bWy + rx * sinB + ry * cosB];
  }

  private drawMagmaSlime(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    anim: UnitAnimState,
    time: number,
    isFrozen: boolean,
  ): number {
    const cfg = VOLCANIC_CONFIGS.magma_slime;
    const scale = cfg.targetHeightPx / cfg.sourceCharHeight;
    const phase = isFrozen ? 0 : enemy.distanceTraveled * 0.14;
    const s = Math.sin(phase);
    const bob = isFrozen ? 0 : Math.abs(Math.cos(phase)) * -3.5;

    let bodyRot = isFrozen ? 0 : s * 3.5;
    let headRot = isFrozen ? 0 : -s * 4.5;
    let armFRot = isFrozen ? 0 : s * 22;
    let armBRot = isFrozen ? 0 : -s * 22;
    let lungeX = 0;

    const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
    const isAttacking = activeSwing > 0;
    const atkP = isAttacking ? clamp01(1 - activeSwing / 0.28) : 0;

    if (isAttacking) {
      if (atkP < 0.35) {
        const e = Math.sin((atkP / 0.35) * Math.PI * 0.5);
        bodyRot -= 10 * e;
        headRot -= 14 * e;
        armFRot -= 24 * e;
        armBRot -= 24 * e;
        lungeX = -4 * e;
      } else if (atkP < 0.70) {
        const e = Math.sin(((atkP - 0.35) / 0.35) * Math.PI * 0.5);
        bodyRot += lerp(-10, 14, e);
        headRot += lerp(-14, 18, e);
        armFRot += lerp(-24, 28, e);
        armBRot += lerp(-24, 28, e);
        lungeX = lerp(-4, 9, e);
      } else {
        const e = (atkP - 0.70) / 0.30;
        bodyRot += lerp(14, 0, e);
        headRot += lerp(18, 0, e);
        armFRot += lerp(28, 0, e);
        armBRot += lerp(28, 0, e);
        lungeX = lerp(9, 0, e);
      }
    }

    const bWx = lungeX;
    const bWy = (cfg.bodyOy - cfg.groundY) * scale + bob;
    const fk = (k: string) =>
      this.fkFromBody(cfg, scale, bWx, bWy, bodyRot, cfg.bones[k].ox, cfg.bones[k].oy);

    const [abX, abY] = fk('arm_back');
    const [afX, afY] = fk('arm_front');
    const [hdX, hdY] = fk('head');

    this.drawBoneAt(ctx, 'magma_slime', 'arm_back', abX, abY, scale, bodyRot + armBRot);
    this.drawBoneAt(ctx, 'magma_slime', 'body', bWx, bWy, scale, bodyRot);
    this.drawBoneAt(ctx, 'magma_slime', 'arm_front', afX, afY, scale, bodyRot + armFRot);
    this.drawBoneAt(ctx, 'magma_slime', 'head', hdX, hdY, scale, bodyRot + headRot);

    if (isAttacking && atkP > 0.38 && atkP < 0.85) {
      const alpha = clamp01(1 - Math.abs(atkP - 0.60) / 0.24);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(hdX + 20, hdY + 4, 8 * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(hdX + 18, hdY + 4, 4 * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    this.drawEmbers(ctx, time, isFrozen, 5, 16, 46);
    return cfg.targetHeightPx - bob;
  }

  private drawObsidianGolem(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    anim: UnitAnimState,
    time: number,
    isFrozen: boolean,
  ): number {
    const cfg = VOLCANIC_CONFIGS.obsidian_golem;
    const scale = cfg.targetHeightPx / cfg.sourceCharHeight;
    const phase = isFrozen ? 0 : enemy.distanceTraveled * 0.11;
    const s = Math.sin(phase);
    const bob = isFrozen ? 0 : Math.abs(Math.cos(phase)) * -2.8;

    let bodyRot = isFrozen ? 0 : s * 2.5;
    let headRot = isFrozen ? 0 : -s * 3.5;
    let legFrontRot = isFrozen ? 0 : s * 20;
    let legBackRot = isFrozen ? 0 : -s * 20;
    let armFrontRot = isFrozen ? 0 : -s * 18;
    let armBackRot = isFrozen ? 0 : s * 18;

    const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
    const isAttacking = activeSwing > 0;
    const atkP = isAttacking ? clamp01(1 - activeSwing / 0.28) : 0;

    if (isAttacking) {
      if (atkP < 0.36) {
        const e = Math.sin((atkP / 0.36) * Math.PI * 0.5);
        bodyRot -= 10 * e;
        armFrontRot -= 52 * e;
        armBackRot -= 32 * e;
      } else if (atkP < 0.72) {
        const e = Math.sin(((atkP - 0.36) / 0.36) * Math.PI * 0.5);
        bodyRot += lerp(-10, 14, e);
        armFrontRot += lerp(-52, 46, e);
        armBackRot += lerp(-32, 30, e);
      } else {
        const e = (atkP - 0.72) / 0.28;
        bodyRot += lerp(14, 0, e);
        armFrontRot += lerp(46, 0, e);
        armBackRot += lerp(30, 0, e);
      }
    }

    const bWx = 0;
    const bWy = (cfg.bodyOy - cfg.groundY) * scale + bob;
    const fk = (k: string) =>
      this.fkFromBody(cfg, scale, bWx, bWy, bodyRot, cfg.bones[k].ox, cfg.bones[k].oy);

    const [lbX, lbY] = fk('leg_back');
    const [lfX, lfY] = fk('leg_front');
    const [abX, abY] = fk('arm_back');
    const [hdX, hdY] = fk('head');
    const [afX, afY] = fk('arm_front');

    this.drawBoneAt(ctx, 'obsidian_golem', 'leg_back', lbX, lbY, scale, bodyRot + legBackRot);
    this.drawBoneAt(ctx, 'obsidian_golem', 'leg_front', lfX, lfY, scale, bodyRot + legFrontRot);
    this.drawBoneAt(ctx, 'obsidian_golem', 'arm_back', abX, abY, scale, bodyRot + armBackRot);
    this.drawBoneAt(ctx, 'obsidian_golem', 'torso', bWx, bWy, scale, bodyRot);
    this.drawBoneAt(ctx, 'obsidian_golem', 'head', hdX, hdY, scale, bodyRot + headRot);
    this.drawBoneAt(ctx, 'obsidian_golem', 'arm_front', afX, afY, scale, bodyRot + armFrontRot);

    if (isAttacking && atkP > 0.42 && atkP < 0.85) {
      const alpha = clamp01(1 - Math.abs(atkP - 0.62) / 0.22);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(abX + 14, abY + 18, 20, -Math.PI * 0.45, Math.PI * 0.25);
      ctx.stroke();
      ctx.restore();
    }

    this.drawEmbers(ctx, time, isFrozen, 6, 20, 56);
    return cfg.targetHeightPx - bob;
  }

  private drawFlameAcolyte(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    anim: UnitAnimState,
    time: number,
    isFrozen: boolean,
  ): number {
    const cfg = VOLCANIC_CONFIGS.flame_acolyte;
    const scale = cfg.targetHeightPx / cfg.sourceCharHeight;
    const phase = isFrozen ? 0 : enemy.distanceTraveled * 0.13;
    const s = Math.sin(phase);
    const bob = isFrozen ? 0 : Math.abs(Math.cos(phase)) * -2.2;

    let torsoRot = isFrozen ? 0 : s * 3.0;
    let headRot = isFrozen ? 0 : -torsoRot * 0.7;
    let legFrontRot = isFrozen ? 0 : s * 18;
    let legBackRot = isFrozen ? 0 : -s * 18;
    let armBackRot = isFrozen ? 0 : s * 10;
    let armFrontRot = isFrozen ? 0 : -s * 8;

    const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
    const isAttacking = activeSwing > 0;
    const atkP = isAttacking ? clamp01(1 - activeSwing / 0.28) : 0;

    if (isAttacking) {
      if (atkP < 0.35) {
        const e = Math.sin((atkP / 0.35) * Math.PI * 0.5);
        torsoRot -= 8 * e;
        armFrontRot -= 34 * e;
        armBackRot += 18 * e;
      } else if (atkP < 0.70) {
        const e = Math.sin(((atkP - 0.35) / 0.35) * Math.PI * 0.5);
        torsoRot += lerp(-8, 10, e);
        armFrontRot += lerp(-34, 24, e);
        armBackRot += lerp(18, -14, e);
      } else {
        const e = (atkP - 0.70) / 0.30;
        torsoRot += lerp(10, 0, e);
        armFrontRot += lerp(24, 0, e);
        armBackRot += lerp(-14, 0, e);
      }
    }

    const bWx = 0;
    const bWy = (cfg.bodyOy - cfg.groundY) * scale + bob;
    const fk = (k: string) =>
      this.fkFromBody(cfg, scale, bWx, bWy, torsoRot, cfg.bones[k].ox, cfg.bones[k].oy);

    const [lbX, lbY] = fk('leg_back');
    const [lfX, lfY] = fk('leg_front');
    const [abX, abY] = fk('arm_back');
    const [hdX, hdY] = fk('head');
    const [afX, afY] = fk('arm_front');

    this.drawBoneAt(ctx, 'flame_acolyte', 'leg_back', lbX, lbY, scale, torsoRot + legBackRot);
    this.drawBoneAt(ctx, 'flame_acolyte', 'leg_front', lfX, lfY, scale, torsoRot + legFrontRot);
    this.drawBoneAt(ctx, 'flame_acolyte', 'arm_back', abX, abY, scale, torsoRot + armBackRot);
    this.drawBoneAt(ctx, 'flame_acolyte', 'torso', bWx, bWy, scale, torsoRot);
    this.drawBoneAt(ctx, 'flame_acolyte', 'head', hdX, hdY, scale, torsoRot + headRot);
    this.drawBoneAt(ctx, 'flame_acolyte', 'arm_front', afX, afY, scale, torsoRot + armFrontRot);

    if (isAttacking && atkP > 0.38 && atkP < 0.85) {
      const alpha = clamp01(1 - Math.abs(atkP - 0.60) / 0.24);
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(afX + 18, afY - 18, 8 * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    this.drawEmbers(ctx, time, isFrozen, 6, 15, 62);
    return cfg.targetHeightPx - bob;
  }

  private drawPyroBomber(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    anim: UnitAnimState,
    time: number,
    isFrozen: boolean,
  ): number {
    const cfg = VOLCANIC_CONFIGS.pyro_bomber;
    const scale = cfg.targetHeightPx / cfg.sourceCharHeight;
    const phase = isFrozen ? 0 : enemy.distanceTraveled * 0.17;
    const s = Math.sin(phase);
    const bob = isFrozen ? 0 : Math.abs(Math.cos(phase)) * -3.5;

    let bodyRot = isFrozen ? 0 : s * 4.5 + 4;
    let tailRot = isFrozen ? 0 : Math.sin(phase - 1.1) * 14;
    let legFrontRot = isFrozen ? 0 : s * 28;
    let legBackRot = isFrozen ? 0 : -s * 28;
    let headRot = isFrozen ? 0 : Math.sin(phase + 0.9) * 5.0;
    let armsBombRot = isFrozen ? 0 : Math.cos(phase) * 8;

    const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
    const isAttacking = activeSwing > 0;
    const atkP = isAttacking ? clamp01(1 - activeSwing / 0.28) : 0;

    if (isAttacking) {
      if (atkP < 0.34) {
        const e = Math.sin((atkP / 0.34) * Math.PI * 0.5);
        bodyRot -= 14 * e;
        armsBombRot -= 32 * e;
      } else if (atkP < 0.68) {
        const e = Math.sin(((atkP - 0.34) / 0.34) * Math.PI * 0.5);
        bodyRot += lerp(-14, 16, e);
        armsBombRot += lerp(-32, 34, e);
      } else {
        const e = (atkP - 0.68) / 0.32;
        bodyRot += lerp(16, 0, e);
        armsBombRot += lerp(34, 0, e);
      }
    }

    const bWx = 0;
    const bWy = (cfg.bodyOy - cfg.groundY) * scale + bob;
    const fk = (k: string) =>
      this.fkFromBody(cfg, scale, bWx, bWy, bodyRot, cfg.bones[k].ox, cfg.bones[k].oy);

    const [tlX, tlY] = fk('tail');
    const [lbX, lbY] = fk('leg_back');
    const [lfX, lfY] = fk('leg_front');
    const [hdX, hdY] = fk('head');
    const [abX, abY] = fk('arms_bomb');

    this.drawBoneAt(ctx, 'pyro_bomber', 'tail', tlX, tlY, scale, bodyRot + tailRot);
    this.drawBoneAt(ctx, 'pyro_bomber', 'leg_back', lbX, lbY, scale, bodyRot + legBackRot);
    this.drawBoneAt(ctx, 'pyro_bomber', 'leg_front', lfX, lfY, scale, bodyRot + legFrontRot);
    this.drawBoneAt(ctx, 'pyro_bomber', 'torso', bWx, bWy, scale, bodyRot);
    this.drawBoneAt(ctx, 'pyro_bomber', 'head', hdX, hdY, scale, bodyRot + headRot);
    this.drawBoneAt(ctx, 'pyro_bomber', 'arms_bomb', abX, abY, scale, bodyRot + armsBombRot);

    if (isAttacking && atkP > 0.38 && atkP < 0.82) {
      const alpha = clamp01(1 - Math.abs(atkP - 0.58) / 0.22);
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(abX + 20, abY, 8 * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    this.drawEmbers(ctx, time, isFrozen, 5, 18, 48);
    return cfg.targetHeightPx - bob;
  }

  private drawEmbers(
    ctx: CanvasRenderingContext2D,
    time: number,
    isFrozen: boolean,
    count: number,
    spreadX: number,
    riseY: number,
  ): void {
    if (isFrozen) return;
    for (let i = 0; i < count; i++) {
      const life = (time * (0.75 + (i % 3) * 0.2) + i * 0.37) % 1;
      const ex = Math.sin(i * 2.5 + time * 3.2) * spreadX;
      const ey = -6 - life * riseY;
      const alpha = Math.sin(life * Math.PI) * 0.85;
      ctx.fillStyle = i % 2 === 0 ? `rgba(254, 240, 138, ${alpha})` : `rgba(249, 115, 22, ${alpha})`;
      ctx.beginPath();
      ctx.arc(ex, ey, 1.3 + (1 - life) * 1.2, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  draw(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    anim: UnitAnimState,
    time: number,
    isFrozen: boolean,
  ): number {
    if (!this.isReady(enemy.configId)) return 64;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    // Flipped artwork faces RIGHT (+X); mirror only when facingLeft.
    ctx.scale(anim.facingLeft ? -1 : 1, 1);

    let topOffset = 64;
    switch (enemy.configId) {
      case 'magma_slime':
        topOffset = this.drawMagmaSlime(ctx, enemy, anim, time, isFrozen);
        break;
      case 'obsidian_golem':
        topOffset = this.drawObsidianGolem(ctx, enemy, anim, time, isFrozen);
        break;
      case 'flame_acolyte':
        topOffset = this.drawFlameAcolyte(ctx, enemy, anim, time, isFrozen);
        break;
      case 'pyro_bomber':
        topOffset = this.drawPyroBomber(ctx, enemy, anim, time, isFrozen);
        break;
    }

    ctx.restore();
    return topOffset;
  }
}
