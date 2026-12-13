import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

export type MechanicUnitId =
  | 'mecha_scout'
  | 'mecha_tank'
  | 'mecha_sniper'
  | 'mecha_striker'
  | 'mecha_drone'
  | 'mecha_overlord';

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
  bones: Record<string, BoneSpec>;
}

const RIG_CONFIGS: Record<MechanicUnitId, UnitRigConfig> = {
  mecha_scout: {
    targetHeight: 76,
    sourceHeight: 290,
    groundY: 290,
    attackDur: 0.26,
    rootBone: 'torso',
    bones: {
      leg_right: { src: 'assets/mecha_rig/mecha_scout/leg_right.svg', px: 38, py: 16,  ox: 100, oy: 170 },
      leg_left:  { src: 'assets/mecha_rig/mecha_scout/leg_left.svg',  px: 22, py: 16,  ox: 134, oy: 170 },
      torso:     { src: 'assets/mecha_rig/mecha_scout/torso.svg',     px: 60, py: 146, ox: 118, oy: 166 },
      head:      { src: 'assets/mecha_rig/mecha_scout/head.svg',      px: 40, py: 68,  ox: 118, oy: 74 },
      arm_right: { src: 'assets/mecha_rig/mecha_scout/arm_right.svg', px: 64, py: 34,  ox: 84,  oy: 88 },
      arm_left:  { src: 'assets/mecha_rig/mecha_scout/arm_left.svg',  px: 26, py: 46,  ox: 148, oy: 88 },
    },
  },
  mecha_tank: {
    targetHeight: 90,
    sourceHeight: 290,
    groundY: 290,
    attackDur: 0.30,
    rootBone: 'torso',
    bones: {
      leg_right:  { src: 'assets/mecha_rig/mecha_tank/leg_right.svg',  px: 46, py: 16,  ox: 106, oy: 170 },
      leg_left:   { src: 'assets/mecha_rig/mecha_tank/leg_left.svg',   px: 26, py: 16,  ox: 152, oy: 170 },
      torso:      { src: 'assets/mecha_rig/mecha_tank/torso.svg',      px: 70, py: 146, ox: 134, oy: 166 },
      head:       { src: 'assets/mecha_rig/mecha_tank/head.svg',       px: 40, py: 66,  ox: 134, oy: 80 },
      arm_shield: { src: 'assets/mecha_rig/mecha_tank/arm_shield.svg', px: 84, py: 52,  ox: 88,  oy: 90 },
      arm_drill:  { src: 'assets/mecha_rig/mecha_tank/arm_drill.svg',  px: 26, py: 48,  ox: 178, oy: 92 },
    },
  },
  mecha_sniper: {
    targetHeight: 78,
    sourceHeight: 280,
    groundY: 280,
    attackDur: 0.28,
    rootBone: 'torso',
    bones: {
      leg_left:  { src: 'assets/mecha_rig/mecha_sniper/leg_left.svg',  px: 38, py: 16,  ox: 100, oy: 162 },
      leg_right: { src: 'assets/mecha_rig/mecha_sniper/leg_right.svg', px: 30, py: 16,  ox: 122, oy: 162 },
      torso:     { src: 'assets/mecha_rig/mecha_sniper/torso.svg',     px: 72, py: 136, ox: 112, oy: 158 },
      head:      { src: 'assets/mecha_rig/mecha_sniper/head.svg',      px: 38, py: 66,  ox: 112, oy: 76 },
      railgun:   { src: 'assets/mecha_rig/mecha_sniper/railgun.svg',   px: 26, py: 36,  ox: 126, oy: 96 },
    },
  },
  mecha_striker: {
    targetHeight: 82,
    sourceHeight: 256,
    groundY: 256,
    attackDur: 0.28,
    rootBone: 'torso',
    bones: {
      leg_right: { src: 'assets/mecha_rig/mecha_striker/leg_right.svg', px: 50,  py: 14,  ox: 98,  oy: 156 },
      leg_left:  { src: 'assets/mecha_rig/mecha_striker/leg_left.svg',  px: 26,  py: 14,  ox: 158, oy: 156 },
      torso:     { src: 'assets/mecha_rig/mecha_striker/torso.svg',     px: 105, py: 146, ox: 128, oy: 154 },
      head:      { src: 'assets/mecha_rig/mecha_striker/head.svg',      px: 35,  py: 50,  ox: 128, oy: 74 },
      arm_right: { src: 'assets/mecha_rig/mecha_striker/arm_right.svg', px: 54,  py: 34,  ox: 74,  oy: 82 },
      arm_left:  { src: 'assets/mecha_rig/mecha_striker/arm_left.svg',  px: 26,  py: 34,  ox: 182, oy: 82 },
    },
  },
  mecha_drone: {
    targetHeight: 76,
    sourceHeight: 190,
    groundY: 190,
    attackDur: 0.26,
    rootBone: 'chassis',
    bones: {
      wing_back:  { src: 'assets/mecha_rig/mecha_drone/wing_back.svg',  px: 98, py: 28, ox: 102, oy: 98 },
      wing_front: { src: 'assets/mecha_rig/mecha_drone/wing_front.svg', px: 12, py: 28, ox: 154, oy: 98 },
      chassis:    { src: 'assets/mecha_rig/mecha_drone/chassis.svg',    px: 60, py: 82, ox: 128, oy: 102 },
      minigun:    { src: 'assets/mecha_rig/mecha_drone/minigun.svg',    px: 20, py: 8,  ox: 108, oy: 132 },
      claw:       { src: 'assets/mecha_rig/mecha_drone/claw.svg',       px: 25, py: 8,  ox: 146, oy: 132 },
    },
  },
  mecha_overlord: {
    targetHeight: 166,
    sourceHeight: 280,
    groundY: 280,
    attackDur: 0.48,
    rootBone: 'torso',
    bones: {
      treads:      { src: 'assets/mecha_rig/mecha_overlord/treads.svg',      px: 110, py: 26,  ox: 140, oy: 204 },
      torso:       { src: 'assets/mecha_rig/mecha_overlord/torso.svg',       px: 115, py: 184, ox: 140, oy: 188 },
      head:        { src: 'assets/mecha_rig/mecha_overlord/head.svg',        px: 40,  py: 50,  ox: 140, oy: 82 },
      arm_minigun: { src: 'assets/mecha_rig/mecha_overlord/arm_minigun.svg', px: 54,  py: 32,  ox: 64,  oy: 92 },
      arm_cannon:  { src: 'assets/mecha_rig/mecha_overlord/arm_cannon.svg',  px: 26,  py: 32,  ox: 216, oy: 92 },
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
 * Unified Hierarchical Forward-Kinematics skeletal rig renderer for all 6
 * Mechanic City enemy units (`mecha_scout`, `mecha_tank`, `mecha_sniper`,
 * `mecha_striker`, `mecha_drone`, `mecha_overlord`).
 */
export class MechanicRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly readyUnits = new Set<MechanicUnitId>();

  constructor() {
    for (const unitId of Object.keys(RIG_CONFIGS) as MechanicUnitId[]) {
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

  isReady(configId: string): configId is MechanicUnitId {
    return this.readyUnits.has(configId as MechanicUnitId);
  }

  private drawBoneAt(
    ctx: CanvasRenderingContext2D,
    unitId: MechanicUnitId,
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
    const unitId = enemy.configId as MechanicUnitId;
    const cfg = RIG_CONFIGS[unitId];
    const scale = cfg.targetHeight / cfg.sourceHeight;
    const isMoving = !isFrozen && !enemy.blockedById && enemy.bossSkillWindup <= 0;
    const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
    const isAttacking = activeSwing > 0;
    const atkP = isAttacking ? clamp01(1 - activeSwing / cfg.attackDur) : 0;
    const isSkillWindup = enemy.bossSkillWindup > 0;

    const phaseSeed = enemy.distanceTraveled * 0.05;
    const breath = Math.sin(time * 3.5 + phaseSeed);
    const rootSpec = cfg.bones[cfg.rootBone];
    const toLocal = (bone: string) => ({
      dx: (cfg.bones[bone].ox - rootSpec.ox) * scale,
      dy: (cfg.bones[bone].oy - rootSpec.oy) * scale,
    });

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    ctx.scale(anim.facingLeft ? -1 : 1, 1);

    // 1. Aerial Combat Drone
    if (unitId === 'mecha_drone') {
      const hover = isFrozen ? 0 : Math.sin(time * 7.5 + phaseSeed) * 6.0;
      const bodyTilt = isFrozen ? 0 : Math.sin(time * 5.2 + phaseSeed) * 5.0;
      const wingTilt = isFrozen ? 0 : Math.sin(time * 14 + phaseSeed) * 6.0;
      let clawRot = 0;
      let gunRot = 0;
      if (isAttacking) {
        if (atkP < 0.32) {
          const e = Math.sin((atkP / 0.32) * Math.PI * 0.5);
          clawRot = -42 * e;
          gunRot = -18 * e;
        } else if (atkP < 0.65) {
          const e = Math.sin(((atkP - 0.32) / 0.33) * Math.PI * 0.5);
          clawRot = lerp(-42, 58, e);
          gunRot = lerp(-18, 20, e);
        } else {
          const e = (atkP - 0.65) / 0.35;
          clawRot = lerp(58, 0, e);
          gunRot = lerp(20, 0, e);
        }
      }
      const rx = 0;
      const ry = (rootSpec.oy - cfg.groundY) * scale + hover;
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate((bodyTilt * Math.PI) / 180);
      const wB = toLocal('wing_back');
      this.drawBoneAt(ctx, unitId, 'wing_back', scale, wB.dx, wB.dy, wingTilt);
      const mg = toLocal('minigun');
      this.drawBoneAt(ctx, unitId, 'minigun', scale, mg.dx, mg.dy, gunRot);
      const cl = toLocal('claw');
      this.drawBoneAt(ctx, unitId, 'claw', scale, cl.dx, cl.dy, clawRot);
      this.drawBoneAt(ctx, unitId, 'chassis', scale, 0, 0);
      const wF = toLocal('wing_front');
      this.drawBoneAt(ctx, unitId, 'wing_front', scale, wF.dx, wF.dy, -wingTilt);
      ctx.restore();
      if (isAttacking && atkP > 0.42 && atkP < 0.85) {
        const imp = 1 - Math.abs(atkP - 0.62) / 0.23;
        ctx.save();
        ctx.globalAlpha = clamp01(imp);
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(16, -24, 10 * clamp01(imp), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      return cfg.targetHeight - hover;
    }

    // 2. Tracked Boss: mecha_overlord
    if (unitId === 'mecha_overlord') {
      const rumble = isMoving ? Math.sin(time * 22 + phaseSeed) * 1.6 : 0;
      let bodyRot = isMoving ? Math.sin(time * 16 + phaseSeed) * 2.0 : 0;
      let headRot = breath * 1.5;
      let armMiniRot = breath * 2.0;
      let armCanRot = -breath * 2.0;
      let rootDx = 0;

      if (isSkillWindup) {
        const wp = clamp01(1 - enemy.bossSkillWindup / Math.max(0.1, enemy.bossSkillMaxWindup));
        bodyRot = -10 * wp;
        armMiniRot = -44 * wp;
        armCanRot = -44 * wp;
      } else if (isAttacking) {
        if (atkP < 0.32) {
          const e = Math.sin((atkP / 0.32) * Math.PI * 0.5);
          rootDx = -5 * e;
          bodyRot = -12 * e;
          armMiniRot = lerp(0, -52, e);
          armCanRot = lerp(0, -48, e);
        } else if (atkP < 0.64) {
          const e = Math.sin(((atkP - 0.32) / 0.32) * Math.PI * 0.5);
          rootDx = lerp(-5, 8, e);
          bodyRot = lerp(-12, 18, e);
          armMiniRot = lerp(-52, 74, e);
          armCanRot = lerp(-48, 70, e);
        } else {
          const e = (atkP - 0.64) / 0.36;
          rootDx = lerp(8, 0, e);
          bodyRot = lerp(18, 0, e);
          armMiniRot = lerp(74, 0, e);
          armCanRot = lerp(70, 0, e);
        }
      }

      const rx = rootDx;
      const ry = (rootSpec.oy - cfg.groundY) * scale + rumble;
      const tr = toLocal('treads');
      this.drawBoneAt(ctx, unitId, 'treads', scale, rx + tr.dx, ry + tr.dy, 0);

      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate((bodyRot * Math.PI) / 180);
      this.drawBoneAt(ctx, unitId, 'torso', scale, 0, 0);
      const hd = toLocal('head');
      this.drawBoneAt(ctx, unitId, 'head', scale, hd.dx, hd.dy, headRot);
      const aM = toLocal('arm_minigun');
      this.drawBoneAt(ctx, unitId, 'arm_minigun', scale, aM.dx, aM.dy, armMiniRot);
      const aC = toLocal('arm_cannon');
      this.drawBoneAt(ctx, unitId, 'arm_cannon', scale, aC.dx, aC.dy, armCanRot);
      ctx.restore();

      if (isAttacking && atkP > 0.42 && atkP < 0.85) {
        const imp = 1 - Math.abs(atkP - 0.62) / 0.23;
        ctx.save();
        ctx.globalAlpha = clamp01(imp) * 0.9;
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.arc(32, -48, 22 * clamp01(imp), 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(32, -48, 11 * clamp01(imp), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      return cfg.targetHeight - rumble;
    }

    // 3. Sniper with Coil Railgun: mecha_sniper
    if (unitId === 'mecha_sniper') {
      let rootDy = breath * 0.8;
      let bodyRot = 0;
      let legRRot = 0;
      let legLRot = 0;
      let gunRot = 0;
      let gunDx = 0;
      if (isAttacking) {
        if (atkP < 0.30) {
          const e = Math.sin((atkP / 0.30) * Math.PI * 0.5);
          bodyRot = -8 * e;
          gunRot = -24 * e;
          gunDx = -2 * e;
        } else if (atkP < 0.62) {
          const e = Math.sin(((atkP - 0.30) / 0.32) * Math.PI * 0.5);
          bodyRot = lerp(-8, 12, e);
          gunRot = lerp(-24, 34, e);
          gunDx = lerp(-2, 4, e);
        } else {
          const e = (atkP - 0.62) / 0.38;
          bodyRot = lerp(12, 0, e);
          gunRot = lerp(34, 0, e);
          gunDx = lerp(4, 0, e);
        }
      } else if (isMoving) {
        const stride = Math.sin(anim.walkPhase * 1.25);
        rootDy = -Math.abs(stride) * 2.8;
        bodyRot = 3 + Math.cos(anim.walkPhase * 1.25) * 3.5;
        legRRot = stride * 22;
        legLRot = -stride * 22;
        gunRot = Math.sin(anim.walkPhase * 1.25) * 4;
      }
      const rx = 0;
      const ry = (rootSpec.oy - cfg.groundY) * scale + rootDy;
      const lL = toLocal('leg_left');
      this.drawBoneAt(ctx, unitId, 'leg_left', scale, rx + lL.dx, ry + lL.dy, legLRot);
      const lR = toLocal('leg_right');
      this.drawBoneAt(ctx, unitId, 'leg_right', scale, rx + lR.dx, ry + lR.dy, legRRot);
      ctx.save();
      ctx.translate(rx, ry);
      ctx.rotate((bodyRot * Math.PI) / 180);
      this.drawBoneAt(ctx, unitId, 'torso', scale, 0, 0);
      const hd = toLocal('head');
      this.drawBoneAt(ctx, unitId, 'head', scale, hd.dx, hd.dy, -bodyRot * 0.3);
      const rg = toLocal('railgun');
      this.drawBoneAt(ctx, unitId, 'railgun', scale, rg.dx + gunDx, rg.dy, gunRot);
      ctx.restore();
      if (isAttacking && atkP > 0.40 && atkP < 0.85) {
        const imp = 1 - Math.abs(atkP - 0.60) / 0.24;
        ctx.save();
        ctx.globalAlpha = clamp01(imp);
        ctx.strokeStyle = '#ef4444';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(18, -28);
        ctx.lineTo(52, -28);
        ctx.stroke();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(20, -28, 5 * clamp01(imp), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();
      return cfg.targetHeight - rootDy;
    }

    // 4. Bipedal Armed Mechs: mecha_scout, mecha_tank, mecha_striker
    const leftArmBone = unitId === 'mecha_tank' ? 'arm_shield' : 'arm_left';
    const rightArmBone = unitId === 'mecha_tank' ? 'arm_drill' : 'arm_right';

    let rootDx = 0;
    let rootDy = breath * 0.9;
    let bodyRot = 0;
    let headRot = breath * 1.8;
    let legRRot = 0;
    let legLRot = 0;
    let armRRot = breath * 2.5;
    let armLRot = -breath * 2.5;

    if (isAttacking) {
      if (atkP < 0.32) {
        const e = Math.sin((atkP / 0.32) * Math.PI * 0.5);
        rootDx = -3 * e;
        bodyRot = -14 * e;
        headRot = -6 * e;
        legRRot = -8 * e;
        legLRot = 10 * e;
        armLRot = lerp(0, 26, e);
        armRRot = lerp(0, -56, e);
      } else if (atkP < 0.64) {
        const e = Math.sin(((atkP - 0.32) / 0.32) * Math.PI * 0.5);
        rootDx = lerp(-3, 5, e);
        bodyRot = lerp(-14, 20, e);
        headRot = lerp(-6, 10, e);
        legRRot = lerp(-8, 12, e);
        legLRot = lerp(10, -14, e);
        armLRot = lerp(26, -34, e);
        armRRot = lerp(-56, 78, e);
      } else {
        const k = (atkP - 0.64) / 0.36;
        const e = k * k * (3 - 2 * k);
        rootDx = lerp(5, 0, e);
        bodyRot = lerp(20, 0, e);
        headRot = lerp(10, 0, e);
        legRRot = lerp(12, 0, e);
        legLRot = lerp(-14, 0, e);
        armLRot = lerp(-34, 0, e);
        armRRot = lerp(78, 0, e);
      }
    } else if (isMoving) {
      const speedMul = unitId === 'mecha_scout' ? 1.6 : unitId === 'mecha_tank' ? 0.95 : 1.25;
      const stride = Math.sin(anim.walkPhase * speedMul);
      rootDy = -Math.abs(stride) * 3.2;
      bodyRot = 3 + Math.cos(anim.walkPhase * speedMul) * 4.2;
      headRot = -2 + Math.sin(anim.walkPhase * speedMul * 2) * 2.0;
      legRRot = stride * 24;
      legLRot = -stride * 24;
      armLRot = -stride * 18;
      armRRot = stride * 18;
    }

    const rx = rootDx;
    const ry = (rootSpec.oy - cfg.groundY) * scale + rootDy;

    const lR = toLocal('leg_right');
    this.drawBoneAt(ctx, unitId, 'leg_right', scale, rx + lR.dx, ry + lR.dy, legRRot);
    const lL = toLocal('leg_left');
    this.drawBoneAt(ctx, unitId, 'leg_left', scale, rx + lL.dx, ry + lL.dy, legLRot);

    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate((bodyRot * Math.PI) / 180);

    const aR = toLocal(rightArmBone);
    this.drawBoneAt(ctx, unitId, rightArmBone, scale, aR.dx, aR.dy, armRRot);

    this.drawBoneAt(ctx, unitId, 'torso', scale, 0, 0);

    const hd = toLocal('head');
    this.drawBoneAt(ctx, unitId, 'head', scale, hd.dx, hd.dy, headRot);

    const aL = toLocal(leftArmBone);
    this.drawBoneAt(ctx, unitId, leftArmBone, scale, aL.dx, aL.dy, armLRot);

    ctx.restore();

    if (isAttacking && atkP > 0.42 && atkP < 0.85) {
      const imp = 1 - Math.abs(atkP - 0.62) / 0.23;
      ctx.save();
      ctx.globalAlpha = clamp01(imp) * 0.9;
      ctx.strokeStyle =
        unitId === 'mecha_scout' ? '#38bdf8' : unitId === 'mecha_tank' ? '#eab308' : '#f97316';
      ctx.lineWidth = 3.4;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(12, -24, 28, -1.0, 0.78);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore();
    return cfg.targetHeight - rootDy;
  }
}
