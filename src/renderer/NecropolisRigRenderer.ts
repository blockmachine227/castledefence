import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

export type NecroUnitId =
  | 'skeleton_warrior'
  | 'zombie_brute'
  | 'skeleton_mage'
  | 'zombie_runner'
  | 'gargoyle_fiend'
  | 'necrolord'
  | 'banshee';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

interface UnitRigConfig {
  targetHeight: number;
  sourceHeight: number;
  groundY: number;
  attackDur: number;
  rootBone: string;
  flipX?: boolean;
  bones: Record<string, BoneSpec>;
}

const RIG_CONFIGS: Record<NecroUnitId, UnitRigConfig> = {
  skeleton_warrior: {
    targetHeight: 68,
    sourceHeight: 450,
    groundY: 482,
    attackDur: 0.26,
    rootBone: 'torso',
    flipX: true,
    bones: {
      leg_right:  { src: 'assets/necro_rig/skeleton_warrior/leg_right.png',  px: 58, py: 23, ox: 155, oy: 310 },
      leg_left:   { src: 'assets/necro_rig/skeleton_warrior/leg_left.png',   px: 33, py: 23, ox: 245, oy: 310 },
      torso:      { src: 'assets/necro_rig/skeleton_warrior/torso.png',      px: 63, py: 143, ox: 195, oy: 250 },
      head:       { src: 'assets/necro_rig/skeleton_warrior/head.png',       px: 42, py: 85, ox: 195, oy: 105 },
      arm_shield: { src: 'assets/necro_rig/skeleton_warrior/arm_shield.png', px: 18, py: 21, ox: 255, oy: 138 },
      arm_sword:  { src: 'assets/necro_rig/skeleton_warrior/arm_sword.png',  px: 51, py: 15, ox: 148, oy: 135 },
      sword:      { src: 'assets/necro_rig/skeleton_warrior/sword.png',      px: 92, py: 33, ox: 115, oy: 275 },
    },
  },
  zombie_brute: {
    targetHeight: 148,
    sourceHeight: 350,
    groundY: 435,
    attackDur: 0.48,
    rootBone: 'torso',
    bones: {
      leg_right: { src: 'assets/necro_rig/zombie_brute/leg_right.png', px: 68, py: 23, ox: 135, oy: 310 },
      leg_left:  { src: 'assets/necro_rig/zombie_brute/leg_left.png',  px: 33, py: 23, ox: 265, oy: 310 },
      torso:     { src: 'assets/necro_rig/zombie_brute/torso.png',     px: 103, py: 178, ox: 200, oy: 275 },
      head:      { src: 'assets/necro_rig/zombie_brute/head.png',      px: 46, py: 68, ox: 208, oy: 165 },
      arm_left:  { src: 'assets/necro_rig/zombie_brute/arm_left.png',  px: 28, py: 33, ox: 285, oy: 185 },
      arm_right: { src: 'assets/necro_rig/zombie_brute/arm_right.png', px: 91, py: 43, ox: 115, oy: 185 },
      cleaver:   { src: 'assets/necro_rig/zombie_brute/cleaver.png',   px: 46, py: 23, ox: 75, oy: 315 },
    },
  },
  skeleton_mage: {
    targetHeight: 72,
    sourceHeight: 455,
    groundY: 495,
    attackDur: 0.28,
    rootBone: 'torso',
    bones: {
      cloak:     { src: 'assets/necro_rig/skeleton_mage/cloak.png',     px: 116, py: 63, ox: 185, oy: 155 },
      leg_right: { src: 'assets/necro_rig/skeleton_mage/leg_right.png', px: 43, py: 23, ox: 145, oy: 435 },
      leg_left:  { src: 'assets/necro_rig/skeleton_mage/leg_left.png',  px: 23, py: 23, ox: 220, oy: 435 },
      torso:     { src: 'assets/necro_rig/skeleton_mage/torso.png',     px: 87, py: 138, ox: 185, oy: 240 },
      head:      { src: 'assets/necro_rig/skeleton_mage/head.png',      px: 48, py: 82, ox: 190, oy: 115 },
      arm_left:  { src: 'assets/necro_rig/skeleton_mage/arm_left.png',  px: 23, py: 33, ox: 265, oy: 175 },
      arm_right: { src: 'assets/necro_rig/skeleton_mage/arm_right.png', px: 32, py: 33, ox: 135, oy: 175 },
      staff:     { src: 'assets/necro_rig/skeleton_mage/staff.png',     px: 43, py: 152, ox: 295, oy: 190 },
    },
  },
  zombie_runner: {
    targetHeight: 66,
    sourceHeight: 470,
    groundY: 495,
    attackDur: 0.24,
    rootBone: 'torso',
    bones: {
      leg_back:  { src: 'assets/necro_rig/zombie_runner/leg_back.png',  px: 58, py: 23, ox: 155, oy: 310 },
      leg_front: { src: 'assets/necro_rig/zombie_runner/leg_front.png', px: 28, py: 23, ox: 220, oy: 310 },
      torso:     { src: 'assets/necro_rig/zombie_runner/torso.png',     px: 73, py: 138, ox: 190, oy: 235 },
      head:      { src: 'assets/necro_rig/zombie_runner/head.png',      px: 48, py: 89, ox: 210, oy: 105 },
      arm_back:  { src: 'assets/necro_rig/zombie_runner/arm_back.png',  px: 58, py: 23, ox: 135, oy: 135 },
      arm_front: { src: 'assets/necro_rig/zombie_runner/arm_front.png', px: 18, py: 28, ox: 245, oy: 145 },
    },
  },
  gargoyle_fiend: {
    targetHeight: 82,
    sourceHeight: 435,
    groundY: 475,
    attackDur: 0.26,
    rootBone: 'body',
    flipX: true,
    bones: {
      wing_back:  { src: 'assets/necro_rig/gargoyle_fiend/wing_back.png',  px: 43, py: 94, ox: 245, oy: 135 },
      body:       { src: 'assets/necro_rig/gargoyle_fiend/body.png',       px: 103, py: 93, ox: 185, oy: 240 },
      head:       { src: 'assets/necro_rig/gargoyle_fiend/head.png',       px: 68, py: 93, ox: 160, oy: 175 },
      wing_front: { src: 'assets/necro_rig/gargoyle_fiend/wing_front.png', px: 111, py: 102, ox: 125, oy: 155 },
      arm_left:   { src: 'assets/necro_rig/gargoyle_fiend/arm_left.png',   px: 38, py: 23, ox: 225, oy: 205 },
      arm_right:  { src: 'assets/necro_rig/gargoyle_fiend/arm_right.png',  px: 68, py: 23, ox: 115, oy: 215 },
    },
  },
  necrolord: {
    targetHeight: 152,
    sourceHeight: 430,
    groundY: 465,
    attackDur: 0.48,
    rootBone: 'torso',
    bones: {
      cloak:     { src: 'assets/necro_rig/necrolord/cloak.png',     px: 153, py: 78, ox: 195, oy: 155 },
      leg_right: { src: 'assets/necro_rig/necrolord/leg_right.png', px: 43, py: 23, ox: 165, oy: 375 },
      leg_left:  { src: 'assets/necro_rig/necrolord/leg_left.png',  px: 28, py: 23, ox: 230, oy: 375 },
      torso:     { src: 'assets/necro_rig/necrolord/torso.png',     px: 103, py: 168, ox: 200, oy: 260 },
      head:      { src: 'assets/necro_rig/necrolord/head.png',      px: 43, py: 69, ox: 215, oy: 105 },
      arm_left:  { src: 'assets/necro_rig/necrolord/arm_left.png',  px: 23, py: 33, ox: 275, oy: 165 },
      arm_right: { src: 'assets/necro_rig/necrolord/arm_right.png', px: 78, py: 28, ox: 145, oy: 170 },
      scythe:    { src: 'assets/necro_rig/necrolord/scythe.png',    px: 91, py: 28, ox: 110, oy: 235 },
    },
  },
  banshee: {
    targetHeight: 72,
    sourceHeight: 440,
    groundY: 475,
    attackDur: 0.28,
    rootBone: 'torso',
    flipX: true,
    bones: {
      veil:      { src: 'assets/necro_rig/banshee/veil.png',      px: 93, py: 76, ox: 185, oy: 105 },
      gown:      { src: 'assets/necro_rig/banshee/gown.png',      px: 103, py: 23, ox: 195, oy: 260 },
      torso:     { src: 'assets/necro_rig/banshee/torso.png',     px: 83, py: 123, ox: 185, oy: 225 },
      head:      { src: 'assets/necro_rig/banshee/head.png',      px: 48, py: 80, ox: 180, oy: 110 },
      arm_left:  { src: 'assets/necro_rig/banshee/arm_left.png',  px: 23, py: 53, ox: 255, oy: 155 },
      arm_right: { src: 'assets/necro_rig/banshee/arm_right.png', px: 84, py: 28, ox: 115, oy: 170 },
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
 * Unified Hierarchical Forward-Kinematics skeletal rig renderer for all 7
 * Necropolis enemy units (`skeleton_warrior`, `zombie_brute`, `skeleton_mage`,
 * `zombie_runner`, `gargoyle_fiend`, `necrolord`, `banshee`).
 */
export class NecropolisRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly readyUnits = new Set<NecroUnitId>();

  constructor() {
    for (const unitId of Object.keys(RIG_CONFIGS) as NecroUnitId[]) {
      const cfg = RIG_CONFIGS[unitId];
      const boneNames = Object.keys(cfg.bones);
      let loaded = 0;
      for (const bone of boneNames) {
        const key = `${unitId}:${bone}`;
        const img = new Image();
        img.onload = () => {
          if (img.naturalWidth > 0) {
            this.images.set(key, img);
            loaded++;
            if (loaded === boneNames.length) {
              this.readyUnits.add(unitId);
            }
          }
        };
        img.src = cfg.bones[bone].src;
      }
    }
  }

  isReady(configId: string): configId is NecroUnitId {
    return this.readyUnits.has(configId as NecroUnitId);
  }

  private drawBoneAt(
    ctx: CanvasRenderingContext2D,
    unitId: NecroUnitId,
    bone: string,
    scale: number,
    wx: number,
    wy: number,
    rotDeg = 0,
    sx = 1,
    sy = 1,
  ): void {
    const img = this.images.get(`${unitId}:${bone}`);
    if (!img) return;
    const spec = RIG_CONFIGS[unitId].bones[bone];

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

  draw(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    anim: UnitAnimState,
    time: number,
    isFrozen: boolean,
  ): number {
    const unitId = enemy.configId as NecroUnitId;
    const cfg = RIG_CONFIGS[unitId];
    const scale = cfg.targetHeight / cfg.sourceHeight;
    const isMoving = !isFrozen && !enemy.blockedById && enemy.bossSkillWindup <= 0;
    const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
    const isAttacking = activeSwing > 0;
    const atkP = isAttacking ? clamp01(1 - activeSwing / cfg.attackDur) : 0;
    const isSkillWindup = enemy.bossSkillWindup > 0;

    const phaseSeed = enemy.distanceTraveled * 0.05;
    const breath = Math.sin(time * 3.0 + phaseSeed);

    const rootSpec = cfg.bones[cfg.rootBone];
    const toLocal = (bone: string) => ({
      dx: (cfg.bones[bone].ox - rootSpec.ox) * scale,
      dy: (cfg.bones[bone].oy - rootSpec.oy) * scale,
    });

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    ctx.scale(anim.facingLeft !== !!cfg.flipX ? -1 : 1, 1);

    let rootDx = 0;
    let rootDy = breath * 1.1;
    let bodyRot = 0;

    if (unitId === 'gargoyle_fiend') {
      const flap = isFrozen ? 0 : Math.sin(time * 8.5 + phaseSeed);
      rootDy = isFrozen ? 0 : flap * 7.0;
      bodyRot = isFrozen ? 0 : flap * 5.0;
      const wingFrontRot = isFrozen ? -10 : -14 + flap * 36;
      const wingBackRot = isFrozen ? 8 : 12 - flap * 30;
      let armRRot = -12;
      let armLRot = 12;
      let headRot = flap * 3;
      if (isAttacking) {
        if (atkP < 0.32) {
          const e = Math.sin((atkP / 0.32) * Math.PI * 0.5);
          bodyRot -= 12 * e;
          armRRot = lerp(-12, -56, e);
          armLRot = lerp(12, -48, e);
        } else if (atkP < 0.65) {
          const e = Math.sin(((atkP - 0.32) / 0.33) * Math.PI * 0.5);
          bodyRot += 18 * e;
          armRRot = lerp(-56, 64, e);
          armLRot = lerp(-48, 58, e);
        } else {
          const e = (atkP - 0.65) / 0.35;
          armRRot = lerp(64, -12, e);
          armLRot = lerp(58, 12, e);
        }
      }
      const rx = rootDx;
      const ry = (rootSpec.oy - cfg.groundY) * scale + rootDy;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate((bodyRot * Math.PI) / 180);
      const wB = toLocal('wing_back');
      this.drawBoneAt(ctx, unitId, 'wing_back', scale, wB.dx, wB.dy, wingBackRot, 1, 1 - flap * 0.12);
      const aL = toLocal('arm_left');
      this.drawBoneAt(ctx, unitId, 'arm_left', scale, aL.dx, aL.dy, armLRot);
      this.drawBoneAt(ctx, unitId, 'body', scale, 0, 0);
      const hd = toLocal('head');
      this.drawBoneAt(ctx, unitId, 'head', scale, hd.dx, hd.dy, headRot);
      const aR = toLocal('arm_right');
      this.drawBoneAt(ctx, unitId, 'arm_right', scale, aR.dx, aR.dy, armRRot);
      const wF = toLocal('wing_front');
      this.drawBoneAt(ctx, unitId, 'wing_front', scale, wF.dx, wF.dy, wingFrontRot, 1, 1 - flap * 0.14);
      ctx.restore();
      if (isAttacking && atkP > 0.42 && atkP < 0.82) {
        this.drawSlashArc(ctx, 14, -22, 24, '#fbbf24', 3.0, atkP);
      }
      ctx.restore();
      return cfg.targetHeight - rootDy;
    }

    if (unitId === 'banshee') {
      const floatWave = isFrozen ? 0 : Math.sin(time * 4.2 + phaseSeed);
      rootDy = isFrozen ? 0 : -4 + floatWave * 5.0;
      bodyRot = isFrozen ? 0 : 4 + Math.sin(time * 3.0 + phaseSeed) * 4.5;
      let veilRot = floatWave * 9;
      let gownRot = -floatWave * 7;
      let armLRot = floatWave * 6;
      let armRRot = -floatWave * 6;
      if (isAttacking) {
        if (atkP < 0.32) {
          const e = Math.sin((atkP / 0.32) * Math.PI * 0.5);
          bodyRot -= 14 * e;
          armRRot = lerp(0, -54, e);
          armLRot = lerp(0, -44, e);
        } else if (atkP < 0.65) {
          const e = Math.sin(((atkP - 0.32) / 0.33) * Math.PI * 0.5);
          bodyRot += 16 * e;
          armRRot = lerp(-54, 62, e);
          armLRot = lerp(-44, 52, e);
        } else {
          const e = (atkP - 0.65) / 0.35;
          armRRot = lerp(62, 0, e);
          armLRot = lerp(52, 0, e);
        }
      }
      const rx = rootDx;
      const ry = (rootSpec.oy - cfg.groundY) * scale + rootDy;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate((bodyRot * Math.PI) / 180);
      const vl = toLocal('veil');
      this.drawBoneAt(ctx, unitId, 'veil', scale, vl.dx, vl.dy, veilRot);
      const gw = toLocal('gown');
      this.drawBoneAt(ctx, unitId, 'gown', scale, gw.dx, gw.dy, gownRot);
      const aL = toLocal('arm_left');
      this.drawBoneAt(ctx, unitId, 'arm_left', scale, aL.dx, aL.dy, armLRot);
      this.drawBoneAt(ctx, unitId, 'torso', scale, 0, 0);
      const hd = toLocal('head');
      this.drawBoneAt(ctx, unitId, 'head', scale, hd.dx, hd.dy, -bodyRot * 0.4);
      const aR = toLocal('arm_right');
      this.drawBoneAt(ctx, unitId, 'arm_right', scale, aR.dx, aR.dy, armRRot);
      ctx.restore();
      if (isAttacking && atkP > 0.42 && atkP < 0.85) {
        this.drawSlashArc(ctx, 14, -22, 24, '#67e8f9', 2.8, atkP);
      }
      ctx.restore();
      return cfg.targetHeight - rootDy;
    }

    if (unitId === 'zombie_runner') {
      let legBRot = 0;
      let legFRot = 0;
      let armBRot = 8;
      let armFRot = -10;
      let headRot = breath * 3;
      if (isAttacking) {
        if (atkP < 0.30) {
          const e = Math.sin((atkP / 0.30) * Math.PI * 0.5);
          bodyRot = -14 * e;
          armFRot = lerp(-10, -68, e);
          armBRot = lerp(8, 30, e);
        } else if (atkP < 0.65) {
          const e = Math.sin(((atkP - 0.30) / 0.35) * Math.PI * 0.5);
          rootDx = 4 * e;
          bodyRot = lerp(-14, 22, e);
          armFRot = lerp(-68, 70, e);
          armBRot = lerp(30, -45, e);
        } else {
          const e = (atkP - 0.65) / 0.35;
          bodyRot = lerp(22, 0, e);
          armFRot = lerp(70, -10, e);
          armBRot = lerp(-45, 8, e);
        }
      } else if (isMoving) {
        const stride = Math.sin(anim.walkPhase * 1.8);
        rootDy = -Math.abs(stride) * 3.8;
        bodyRot = 8 + Math.cos(anim.walkPhase * 1.8) * 6;
        legFRot = stride * 30;
        legBRot = -stride * 30;
        armFRot = -10 - stride * 28;
        armBRot = 8 + stride * 28;
      }
      const rx = rootDx;
      const ry = (rootSpec.oy - cfg.groundY) * scale + rootDy;
      const lB = toLocal('leg_back');
      this.drawBoneAt(ctx, unitId, 'leg_back', scale, rx + lB.dx, ry + lB.dy, legBRot);
      const lF = toLocal('leg_front');
      this.drawBoneAt(ctx, unitId, 'leg_front', scale, rx + lF.dx, ry + lF.dy, legFRot);
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate((bodyRot * Math.PI) / 180);
      const aB = toLocal('arm_back');
      this.drawBoneAt(ctx, unitId, 'arm_back', scale, aB.dx, aB.dy, armBRot);
      this.drawBoneAt(ctx, unitId, 'torso', scale, 0, 0);
      const hd = toLocal('head');
      this.drawBoneAt(ctx, unitId, 'head', scale, hd.dx, hd.dy, headRot);
      const aF = toLocal('arm_front');
      this.drawBoneAt(ctx, unitId, 'arm_front', scale, aF.dx, aF.dy, armFRot);
      ctx.restore();
      if (isAttacking && atkP > 0.40 && atkP < 0.84) {
        this.drawSlashArc(ctx, 14, -22, 24, '#a3e635', 3.0, atkP);
      }
      ctx.restore();
      return cfg.targetHeight - rootDy;
    }

    // Bipedal armed units: skeleton_warrior, zombie_brute, skeleton_mage, necrolord
    const hasCloak = unitId === 'skeleton_mage' || unitId === 'necrolord';
    const leftArmBone = unitId === 'skeleton_warrior' ? 'arm_shield' : 'arm_left';
    const rightArmBone = unitId === 'skeleton_warrior' ? 'arm_sword' : 'arm_right';
    const weaponBone =
      unitId === 'skeleton_warrior'
        ? 'sword'
        : unitId === 'zombie_brute'
          ? 'cleaver'
          : unitId === 'skeleton_mage'
            ? 'staff'
            : 'scythe';

    let legRRot = 0;
    let legLRot = 0;
    let armLRot = breath * 2.5;
    let armRRot = -breath * 2.5;
    let weaponRot = breath * 2.0;
    let headRot = breath * 2.0;
    let cloakRot = Math.sin(time * 4.0 + phaseSeed) * 4.0;

    if (isSkillWindup) {
      const wp = clamp01(1 - enemy.bossSkillWindup / Math.max(0.1, enemy.bossSkillMaxWindup));
      rootDy = -5 * wp;
      bodyRot = -12 * wp;
      headRot = -14 * wp;
      armRRot = -52 * wp;
      weaponRot = -24 * wp;
      cloakRot = -14 * wp;
    } else if (isAttacking) {
      if (atkP < 0.32) {
        const e = Math.sin((atkP / 0.32) * Math.PI * 0.5);
        rootDx = (unitId === 'zombie_brute' || unitId === 'necrolord' ? -5 : -2.5) * e;
        bodyRot = -14 * e;
        headRot = -6 * e;
        legRRot = -8 * e;
        legLRot = 10 * e;
        armLRot = lerp(0, 24, e);
        armRRot = lerp(0, -56, e);
        weaponRot = lerp(0, -28, e);
        cloakRot = -12 * e;
      } else if (atkP < 0.64) {
        const e = Math.sin(((atkP - 0.32) / 0.32) * Math.PI * 0.5);
        rootDx = lerp(-3, unitId === 'zombie_brute' || unitId === 'necrolord' ? 8 : 4.5, e);
        bodyRot = lerp(-14, 22, e);
        headRot = lerp(-6, 10, e);
        legRRot = lerp(-8, 12, e);
        legLRot = lerp(10, -14, e);
        armLRot = lerp(24, -28, e);
        armRRot = lerp(-56, 82, e);
        weaponRot = lerp(-28, 46, e);
        cloakRot = lerp(-12, 16, e);
      } else {
        const k = (atkP - 0.64) / 0.36;
        const e = k * k * (3 - 2 * k);
        rootDx = lerp(5, 0, e);
        bodyRot = lerp(22, 0, e);
        headRot = lerp(10, 0, e);
        legRRot = lerp(12, 0, e);
        legLRot = lerp(-14, 0, e);
        armLRot = lerp(-28, 0, e);
        armRRot = lerp(82, 0, e);
        weaponRot = lerp(46, 0, e);
        cloakRot = lerp(16, 0, e);
      }
    } else if (isMoving) {
      const speedMul =
        unitId === 'zombie_brute' ? 0.9 : unitId === 'necrolord' ? 1.05 : 1.35;
      const stride = Math.sin(anim.walkPhase * speedMul);
      const bounce = Math.abs(stride);
      rootDy = -bounce * (unitId === 'zombie_brute' || unitId === 'necrolord' ? 4.2 : 2.8);
      bodyRot = 3 + Math.cos(anim.walkPhase * speedMul) * 4.0;
      headRot = -2 + Math.sin(anim.walkPhase * speedMul * 2) * 2.2;
      legRRot = stride * 24;
      legLRot = -stride * 24;
      armLRot = -stride * 18;
      armRRot = stride * 15;
      weaponRot = Math.sin(anim.walkPhase * speedMul - 0.4) * 7;
      cloakRot = 6 + stride * 9;
    }

    const rx = rootDx;
    const ry = (rootSpec.oy - cfg.groundY) * scale + rootDy;

    if (hasCloak) {
      const cl = toLocal('cloak');
      this.drawBoneAt(ctx, unitId, 'cloak', scale, rx + cl.dx, ry + cl.dy, cloakRot);
    }

    const lR = toLocal('leg_right');
    this.drawBoneAt(ctx, unitId, 'leg_right', scale, rx + lR.dx, ry + lR.dy, legRRot);
    const lL = toLocal('leg_left');
    this.drawBoneAt(ctx, unitId, 'leg_left', scale, rx + lL.dx, ry + lL.dy, legLRot);

    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate((bodyRot * Math.PI) / 180);

    // Weapon Arm + Weapon (drawn behind/side of torso for clean swing)
    const aR = toLocal(rightArmBone);
    const wDx = (cfg.bones[weaponBone].ox - cfg.bones[rightArmBone].ox) * scale;
    const wDy = (cfg.bones[weaponBone].oy - cfg.bones[rightArmBone].oy) * scale;
    ctx.save();
    ctx.translate(aR.dx, aR.dy);
    ctx.rotate((armRRot * Math.PI) / 180);
    this.drawBoneAt(ctx, unitId, rightArmBone, scale, 0, 0);
    this.drawBoneAt(ctx, unitId, weaponBone, scale, wDx, wDy, weaponRot);
    ctx.restore();

    this.drawBoneAt(ctx, unitId, 'torso', scale, 0, 0);

    const hd = toLocal('head');
    this.drawBoneAt(ctx, unitId, 'head', scale, hd.dx, hd.dy, headRot);

    const aL = toLocal(leftArmBone);
    this.drawBoneAt(ctx, unitId, leftArmBone, scale, aL.dx, aL.dy, armLRot);

    ctx.restore();

    if (isAttacking && atkP > 0.42 && atkP < 0.86) {
      const col =
        unitId === 'necrolord'
          ? '#22d3ee'
          : unitId === 'zombie_brute'
            ? '#a3e635'
            : unitId === 'skeleton_mage'
              ? '#4ade80'
              : '#e2e8f0';
      const isBoss = unitId === 'zombie_brute' || unitId === 'necrolord';
      this.drawSlashArc(ctx, isBoss ? 20 : 12, isBoss ? -44 : -22, isBoss ? 52 : 26, col, isBoss ? 5.0 : 3.2, atkP);
    }

    ctx.restore();
    return cfg.targetHeight - rootDy;
  }

  private drawSlashArc(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    color: string,
    lineWidth: number,
    atkP: number,
  ): void {
    const imp = 1 - Math.abs(atkP - 0.62) / 0.24;
    ctx.save();
    ctx.globalAlpha = clamp01(imp) * 0.9;
    ctx.strokeStyle = color;
    ctx.lineWidth = lineWidth;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(x, y, r, -1.0, 0.78);
    ctx.stroke();
    ctx.restore();
  }
}
