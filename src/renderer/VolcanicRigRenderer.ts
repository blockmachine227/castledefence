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
    targetHeightPx: 64,
    sourceCharHeight: 205,
    groundY: 295,
    bodyOx: 195,
    bodyOy: 215,
    bodyKey: 'body',
    bones: {
      leg_back_hind:  { src: 'assets/volcanic_rig/magma_slime/leg_back_hind.png',  px: 43, py: 18, ox: 190, oy: 225 },
      leg_back_fore:  { src: 'assets/volcanic_rig/magma_slime/leg_back_fore.png',  px: 23, py: 18, ox: 315, oy: 225 },
      body:           { src: 'assets/volcanic_rig/magma_slime/body.png',           px: 156, py: 112, ox: 195, oy: 215 },
      leg_front_hind: { src: 'assets/volcanic_rig/magma_slime/leg_front_hind.png', px: 63, py: 23, ox: 125, oy: 220 },
      leg_front_fore: { src: 'assets/volcanic_rig/magma_slime/leg_front_fore.png', px: 53, py: 28, ox: 215, oy: 220 },
      head:           { src: 'assets/volcanic_rig/magma_slime/head.png',           px: 33, py: 67, ox: 245, oy: 195 },
    },
  },
  obsidian_golem: {
    targetHeightPx: 80,
    sourceCharHeight: 205,
    groundY: 300,
    bodyOx: 185,
    bodyOy: 215,
    bodyKey: 'body',
    bones: {
      leg_back:  { src: 'assets/volcanic_rig/obsidian_golem/leg_back.png',  px: 76, py: 16, ox: 140, oy: 238 },
      leg_mid:   { src: 'assets/volcanic_rig/obsidian_golem/leg_mid.png',   px: 28, py: 18, ox: 295, oy: 220 },
      body:      { src: 'assets/volcanic_rig/obsidian_golem/body.png',      px: 122, py: 102, ox: 185, oy: 215 },
      leg_front: { src: 'assets/volcanic_rig/obsidian_golem/leg_front.png', px: 38, py: 23, ox: 185, oy: 210 },
      mandible:  { src: 'assets/volcanic_rig/obsidian_golem/mandible.png',  px: 28, py: 18, ox: 255, oy: 235 },
      head_horn: { src: 'assets/volcanic_rig/obsidian_golem/head_horn.png', px: 33, py: 82, ox: 240, oy: 200 },
    },
  },
  flame_acolyte: {
    targetHeightPx: 76,
    sourceCharHeight: 205,
    groundY: 310,
    bodyOx: 195,
    bodyOy: 215,
    bodyKey: 'torso',
    bones: {
      tail:     { src: 'assets/volcanic_rig/flame_acolyte/tail.png',     px: 80, py: 23, ox: 200, oy: 225 },
      arm_back: { src: 'assets/volcanic_rig/flame_acolyte/arm_back.png', px: 50, py: 23, ox: 175, oy: 175 },
      torso:    { src: 'assets/volcanic_rig/flame_acolyte/torso.png',    px: 66, py: 88, ox: 195, oy: 215 },
      head:     { src: 'assets/volcanic_rig/flame_acolyte/head.png',     px: 43, py: 46, ox: 205, oy: 155 },
      arm_orb:  { src: 'assets/volcanic_rig/flame_acolyte/arm_orb.png',  px: 18, py: 53, ox: 230, oy: 185 },
    },
  },
  pyro_bomber: {
    targetHeightPx: 68,
    sourceCharHeight: 190,
    groundY: 295,
    bodyOx: 205,
    bodyOy: 215,
    bodyKey: 'mid_seg',
    bones: {
      tail_seg:   { src: 'assets/volcanic_rig/pyro_bomber/tail_seg.png',   px: 106, py: 82, ox: 140, oy: 225 },
      mid_seg:    { src: 'assets/volcanic_rig/pyro_bomber/mid_seg.png',    px: 88, py: 102, ox: 205, oy: 215 },
      legs_front: { src: 'assets/volcanic_rig/pyro_bomber/legs_front.png', px: 58, py: 23, ox: 195, oy: 235 },
      head:       { src: 'assets/volcanic_rig/pyro_bomber/head.png',       px: 33, py: 68, ox: 275, oy: 200 },
      mandibles:  { src: 'assets/volcanic_rig/pyro_bomber/mandibles.png',  px: 43, py: 18, ox: 305, oy: 230 },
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
    let legFHRot = isFrozen ? 0 : s * 22;
    let legFFRot = isFrozen ? 0 : -s * 22;
    let legBHRot = isFrozen ? 0 : -s * 22;
    let legBFRot = isFrozen ? 0 : s * 22;
    let lungeX = 0;

    const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
    const isAttacking = activeSwing > 0;
    const atkP = isAttacking ? clamp01(1 - activeSwing / 0.28) : 0;

    if (isAttacking) {
      if (atkP < 0.35) {
        const e = Math.sin((atkP / 0.35) * Math.PI * 0.5);
        bodyRot -= 10 * e;
        headRot -= 14 * e;
        lungeX = -4 * e;
      } else if (atkP < 0.70) {
        const e = Math.sin(((atkP - 0.35) / 0.35) * Math.PI * 0.5);
        bodyRot += lerp(-10, 14, e);
        headRot += lerp(-14, 18, e);
        lungeX = lerp(-4, 9, e);
      } else {
        const e = (atkP - 0.70) / 0.30;
        bodyRot += lerp(14, 0, e);
        headRot += lerp(18, 0, e);
        lungeX = lerp(9, 0, e);
      }
    }

    const bWx = lungeX;
    const bWy = (cfg.bodyOy - cfg.groundY) * scale + bob;
    const fk = (k: string) =>
      this.fkFromBody(cfg, scale, bWx, bWy, bodyRot, cfg.bones[k].ox, cfg.bones[k].oy);

    const [lbhX, lbhY] = fk('leg_back_hind');
    const [lbfX, lbfY] = fk('leg_back_fore');
    const [lfhX, lfhY] = fk('leg_front_hind');
    const [lffX, lffY] = fk('leg_front_fore');
    const [hdX, hdY] = fk('head');

    this.drawBoneAt(ctx, 'magma_slime', 'leg_back_hind', lbhX, lbhY, scale, bodyRot + legBHRot);
    this.drawBoneAt(ctx, 'magma_slime', 'leg_back_fore', lbfX, lbfY, scale, bodyRot + legBFRot);
    this.drawBoneAt(ctx, 'magma_slime', 'body', bWx, bWy, scale, bodyRot);
    this.drawBoneAt(ctx, 'magma_slime', 'leg_front_hind', lfhX, lfhY, scale, bodyRot + legFHRot);
    this.drawBoneAt(ctx, 'magma_slime', 'leg_front_fore', lffX, lffY, scale, bodyRot + legFFRot);
    this.drawBoneAt(ctx, 'magma_slime', 'head', hdX, hdY, scale, bodyRot + headRot);

    if (isAttacking && atkP > 0.38 && atkP < 0.85) {
      const alpha = clamp01(1 - Math.abs(atkP - 0.60) / 0.24);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(hdX + 24, hdY + 4, 8 * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(hdX + 22, hdY + 4, 4 * alpha, 0, Math.PI * 2);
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
    let hornRot = isFrozen ? 0 : -s * 4.0;
    let mandibleRot = isFrozen ? 0 : Math.sin(time * 7.5) * 6;
    let legFrontRot = isFrozen ? 0 : s * 20;
    let legMidRot = isFrozen ? 0 : -s * 20;
    let legBackRot = isFrozen ? 0 : s * 20;

    const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
    const isAttacking = activeSwing > 0;
    const atkP = isAttacking ? clamp01(1 - activeSwing / 0.28) : 0;

    if (isAttacking) {
      if (atkP < 0.36) {
        const e = Math.sin((atkP / 0.36) * Math.PI * 0.5);
        bodyRot += 10 * e;
        hornRot += 22 * e; // lower horn before gore
        mandibleRot += 16 * e;
      } else if (atkP < 0.72) {
        const e = Math.sin(((atkP - 0.36) / 0.36) * Math.PI * 0.5);
        bodyRot += lerp(10, -14, e);
        hornRot += lerp(22, -38, e); // violent upward horn smash
        mandibleRot += lerp(16, -18, e);
      } else {
        const e = (atkP - 0.72) / 0.28;
        bodyRot += lerp(-14, 0, e);
        hornRot += lerp(-38, 0, e);
        mandibleRot += lerp(-18, 0, e);
      }
    }

    const bWx = 0;
    const bWy = (cfg.bodyOy - cfg.groundY) * scale + bob;
    const fk = (k: string) =>
      this.fkFromBody(cfg, scale, bWx, bWy, bodyRot, cfg.bones[k].ox, cfg.bones[k].oy);

    const [lbX, lbY] = fk('leg_back');
    const [lmX, lmY] = fk('leg_mid');
    const [lfX, lfY] = fk('leg_front');
    const [mdX, mdY] = fk('mandible');
    const [hhX, hhY] = fk('head_horn');

    this.drawBoneAt(ctx, 'obsidian_golem', 'leg_back', lbX, lbY, scale, bodyRot + legBackRot);
    this.drawBoneAt(ctx, 'obsidian_golem', 'leg_mid', lmX, lmY, scale, bodyRot + legMidRot);
    this.drawBoneAt(ctx, 'obsidian_golem', 'body', bWx, bWy, scale, bodyRot);
    this.drawBoneAt(ctx, 'obsidian_golem', 'leg_front', lfX, lfY, scale, bodyRot + legFrontRot);
    this.drawBoneAt(ctx, 'obsidian_golem', 'mandible', mdX, mdY, scale, bodyRot + mandibleRot);
    this.drawBoneAt(ctx, 'obsidian_golem', 'head_horn', hhX, hhY, scale, bodyRot + hornRot);

    if (isAttacking && atkP > 0.42 && atkP < 0.85) {
      const alpha = clamp01(1 - Math.abs(atkP - 0.62) / 0.22);
      ctx.save();
      ctx.globalAlpha = alpha * 0.85;
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(hhX + 18, hhY - 12, 20, -Math.PI * 0.45, Math.PI * 0.15);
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
    const phaseSeed = enemy.distanceTraveled * 0.06;
    const hover = isFrozen ? 0 : Math.sin(time * 4.2 + phaseSeed) * 4.5 - 4;

    let torsoRot = isFrozen ? 0 : Math.sin(time * 3.1 + phaseSeed) * 3.5;
    let tailRot = isFrozen ? 0 : Math.sin(time * 5.2 + phaseSeed) * 9.0;
    let headRot = isFrozen ? 0 : -torsoRot * 0.7;
    let armBackRot = isFrozen ? 0 : Math.sin(time * 4.2 + phaseSeed + 1.0) * 8;
    let armOrbRot = isFrozen ? 0 : Math.sin(time * 4.2 + phaseSeed) * 6 - 4;

    const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
    const isAttacking = activeSwing > 0;
    const atkP = isAttacking ? clamp01(1 - activeSwing / 0.28) : 0;

    if (isAttacking) {
      if (atkP < 0.35) {
        const e = Math.sin((atkP / 0.35) * Math.PI * 0.5);
        torsoRot -= 10 * e;
        armOrbRot -= 38 * e;
        armBackRot += 16 * e;
      } else if (atkP < 0.70) {
        const e = Math.sin(((atkP - 0.35) / 0.35) * Math.PI * 0.5);
        torsoRot += lerp(-10, 12, e);
        armOrbRot += lerp(-38, 28, e);
        armBackRot += lerp(16, -12, e);
      } else {
        const e = (atkP - 0.70) / 0.30;
        torsoRot += lerp(12, 0, e);
        armOrbRot += lerp(28, 0, e);
        armBackRot += lerp(-12, 0, e);
      }
    }

    const bWx = 0;
    const bWy = (cfg.bodyOy - cfg.groundY) * scale + hover;
    const fk = (k: string) =>
      this.fkFromBody(cfg, scale, bWx, bWy, torsoRot, cfg.bones[k].ox, cfg.bones[k].oy);

    const [tlX, tlY] = fk('tail');
    const [abX, abY] = fk('arm_back');
    const [hdX, hdY] = fk('head');
    const [aoX, aoY] = fk('arm_orb');

    this.drawBoneAt(ctx, 'flame_acolyte', 'tail', tlX, tlY, scale, torsoRot + tailRot);
    this.drawBoneAt(ctx, 'flame_acolyte', 'arm_back', abX, abY, scale, torsoRot + armBackRot);
    this.drawBoneAt(ctx, 'flame_acolyte', 'torso', bWx, bWy, scale, torsoRot);
    this.drawBoneAt(ctx, 'flame_acolyte', 'head', hdX, hdY, scale, torsoRot + headRot);
    this.drawBoneAt(ctx, 'flame_acolyte', 'arm_orb', aoX, aoY, scale, torsoRot + armOrbRot);

    if (isAttacking && atkP > 0.38 && atkP < 0.85) {
      const alpha = clamp01(1 - Math.abs(atkP - 0.60) / 0.24);
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(aoX + 26, aoY - 4, 8 * alpha, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    this.drawEmbers(ctx, time, isFrozen, 6, 15, 62);
    return cfg.targetHeightPx - hover;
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
    const phase = isFrozen ? 0 : enemy.distanceTraveled * 0.16;
    const s = Math.sin(phase);
    const bob = isFrozen ? 0 : Math.abs(Math.cos(phase)) * -3.0;

    let bodyRot = isFrozen ? 0 : s * 4.5;
    let tailRot = isFrozen ? 0 : Math.sin(phase - 1.1) * 9.5;
    let legsRot = isFrozen ? 0 : Math.sin(phase * 1.5) * 14;
    let headRot = isFrozen ? 0 : Math.sin(phase + 0.9) * 6.0;
    let mandibleRot = isFrozen ? 0 : Math.sin(time * 11) * 10;

    const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
    const isAttacking = activeSwing > 0;
    const atkP = isAttacking ? clamp01(1 - activeSwing / 0.28) : 0;

    if (isAttacking) {
      if (atkP < 0.34) {
        const e = Math.sin((atkP / 0.34) * Math.PI * 0.5);
        bodyRot -= 14 * e;
        headRot -= 16 * e;
        mandibleRot += 22 * e;
      } else if (atkP < 0.68) {
        const e = Math.sin(((atkP - 0.34) / 0.34) * Math.PI * 0.5);
        bodyRot += lerp(-14, 16, e);
        headRot += lerp(-16, 18, e);
        mandibleRot += lerp(22, -26, e);
      } else {
        const e = (atkP - 0.68) / 0.32;
        bodyRot += lerp(16, 0, e);
        headRot += lerp(18, 0, e);
        mandibleRot += lerp(-26, 0, e);
      }
    }

    const bWx = 0;
    const bWy = (cfg.bodyOy - cfg.groundY) * scale + bob;
    const fk = (k: string) =>
      this.fkFromBody(cfg, scale, bWx, bWy, bodyRot, cfg.bones[k].ox, cfg.bones[k].oy);

    const [tlX, tlY] = fk('tail_seg');
    const [lgX, lgY] = fk('legs_front');
    const [hdX, hdY] = fk('head');

    // Mandibles follow head pivot hierarchically
    const headSpec = cfg.bones.head;
    const mandSpec = cfg.bones.mandibles;
    const hRad = ((bodyRot + headRot) * Math.PI) / 180;
    const mRx = (mandSpec.ox - headSpec.ox) * scale;
    const mRy = (mandSpec.oy - headSpec.oy) * scale;
    const mdX = hdX + mRx * Math.cos(hRad) - mRy * Math.sin(hRad);
    const mdY = hdY + mRx * Math.sin(hRad) + mRy * Math.cos(hRad);

    this.drawBoneAt(ctx, 'pyro_bomber', 'tail_seg', tlX, tlY, scale, bodyRot + tailRot);
    this.drawBoneAt(ctx, 'pyro_bomber', 'legs_front', lgX, lgY, scale, bodyRot + legsRot);
    this.drawBoneAt(ctx, 'pyro_bomber', 'mid_seg', bWx, bWy, scale, bodyRot);
    this.drawBoneAt(ctx, 'pyro_bomber', 'head', hdX, hdY, scale, bodyRot + headRot);
    this.drawBoneAt(ctx, 'pyro_bomber', 'mandibles', mdX, mdY, scale, bodyRot + headRot + mandibleRot);

    if (isAttacking && atkP > 0.38 && atkP < 0.82) {
      const alpha = clamp01(1 - Math.abs(atkP - 0.58) / 0.22);
      ctx.save();
      ctx.globalAlpha = alpha * 0.9;
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(mdX + 10, mdY, 7 * alpha, 0, Math.PI * 2);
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
