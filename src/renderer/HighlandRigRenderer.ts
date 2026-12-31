import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

export type HighlandUnitId =
  | 'goblin'
  | 'orc_knight'
  | 'shadow_crossbowman'
  | 'dark_acolyte'
  | 'bomb_goblin'
  | 'harpy'
  | 'wolf_knight';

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

const RIG_CONFIGS: Record<HighlandUnitId, UnitRigConfig> = {
  goblin: {
    targetHeight: 50,
    sourceHeight: 350,
    groundY: 375,
    attackDur: 0.26,
    rootBone: 'torso',
    bones: {
      leg_right: { src: 'assets/highland_rig/goblin/leg_right.png', px: 63, py: 23, ox: 125, oy: 240 },
      leg_left:  { src: 'assets/highland_rig/goblin/leg_left.png',  px: 48, py: 23, ox: 245, oy: 240 },
      torso:     { src: 'assets/highland_rig/goblin/torso.png',     px: 83, py: 118, ox: 195, oy: 225 },
      head:      { src: 'assets/highland_rig/goblin/head.png',      px: 113, py: 111, ox: 205, oy: 115 },
      sword_arm: { src: 'assets/highland_rig/goblin/sword_arm.png', px: 115, py: 73, ox: 115, oy: 125 },
      shield_arm:{ src: 'assets/highland_rig/goblin/shield_arm.png',px: 23, py: 43, ox: 285, oy: 165 },
    },
  },
  orc_knight: {
    targetHeight: 72,
    sourceHeight: 370,
    groundY: 450,
    attackDur: 0.3,
    rootBone: 'torso',
    bones: {
      cape:      { src: 'assets/highland_rig/orc_knight/cape.png',      px: 149, py: 18, ox: 165, oy: 160 },
      leg_right: { src: 'assets/highland_rig/orc_knight/leg_right.png', px: 68, py: 23, ox: 145, oy: 295 },
      leg_left:  { src: 'assets/highland_rig/orc_knight/leg_left.png',  px: 43, py: 23, ox: 235, oy: 295 },
      torso:     { src: 'assets/highland_rig/orc_knight/torso.png',     px: 83, py: 118, ox: 195, oy: 250 },
      head:      { src: 'assets/highland_rig/orc_knight/head.png',      px: 53, py: 78, ox: 215, oy: 145 },
      sword_arm: { src: 'assets/highland_rig/orc_knight/sword_arm.png', px: 93, py: 43, ox: 145, oy: 175 },
      shield_arm:{ src: 'assets/highland_rig/orc_knight/shield_arm.png',px: 23, py: 57, ox: 270, oy: 195 },
    },
  },
  shadow_crossbowman: {
    targetHeight: 62,
    sourceHeight: 405,
    groundY: 470,
    attackDur: 0.28,
    rootBone: 'torso',
    bones: {
      cape:      { src: 'assets/highland_rig/shadow_crossbowman/cape.png',      px: 106, py: 33, ox: 125, oy: 135 },
      leg_right: { src: 'assets/highland_rig/shadow_crossbowman/leg_right.png', px: 93, py: 23, ox: 135, oy: 300 },
      leg_left:  { src: 'assets/highland_rig/shadow_crossbowman/leg_left.png',  px: 38, py: 23, ox: 220, oy: 300 },
      torso:     { src: 'assets/highland_rig/shadow_crossbowman/torso.png',     px: 93, py: 148, ox: 175, oy: 250 },
      head:      { src: 'assets/highland_rig/shadow_crossbowman/head.png',      px: 48, py: 73, ox: 190, oy: 130 },
      crossbow:  { src: 'assets/highland_rig/shadow_crossbowman/crossbow.png',  px: 55, py: 73, ox: 130, oy: 165 },
    },
  },
  dark_acolyte: {
    targetHeight: 64,
    sourceHeight: 405,
    groundY: 465,
    attackDur: 0.3,
    rootBone: 'torso',
    bones: {
      leg_right: { src: 'assets/highland_rig/dark_acolyte/leg_right.png', px: 83, py: 23, ox: 125, oy: 325 },
      leg_left:  { src: 'assets/highland_rig/dark_acolyte/leg_left.png',  px: 38, py: 23, ox: 220, oy: 325 },
      torso:     { src: 'assets/highland_rig/dark_acolyte/torso.png',     px: 142, py: 158, ox: 165, oy: 285 },
      head:      { src: 'assets/highland_rig/dark_acolyte/head.png',      px: 58, py: 86, ox: 165, oy: 155 },
      cast_arm:  { src: 'assets/highland_rig/dark_acolyte/cast_arm.png',  px: 64, py: 44, ox: 95, oy: 185 },
      staff_arm: { src: 'assets/highland_rig/dark_acolyte/staff_arm.png', px: 171, py: 109, ox: 235, oy: 175 },
    },
  },
  bomb_goblin: {
    targetHeight: 54,
    sourceHeight: 415,
    groundY: 465,
    attackDur: 0.26,
    rootBone: 'torso',
    bones: {
      leg_right: { src: 'assets/highland_rig/bomb_goblin/leg_right.png', px: 90, py: 23, ox: 145, oy: 345 },
      leg_left:  { src: 'assets/highland_rig/bomb_goblin/leg_left.png',  px: 43, py: 23, ox: 225, oy: 345 },
      torso:     { src: 'assets/highland_rig/bomb_goblin/torso.png',     px: 74, py: 83, ox: 185, oy: 305 },
      head:      { src: 'assets/highland_rig/bomb_goblin/head.png',      px: 58, py: 78, ox: 220, oy: 250 },
      bomb_arms: { src: 'assets/highland_rig/bomb_goblin/bomb_arms.png', px: 127, py: 182, ox: 185, oy: 215 },
    },
  },
  harpy: {
    targetHeight: 63,
    sourceHeight: 360,
    groundY: 445,
    attackDur: 0.28,
    rootBone: 'body',
    bones: {
      wing_back:  { src: 'assets/highland_rig/harpy/wing_back.png',  px: 38, py: 151, ox: 235, oy: 185 },
      wing_front: { src: 'assets/highland_rig/harpy/wing_front.png', px: 168, py: 163, ox: 185, oy: 200 },
      body:       { src: 'assets/highland_rig/harpy/body.png',       px: 138, py: 98, ox: 210, oy: 260 },
      head:       { src: 'assets/highland_rig/harpy/head.png',       px: 23, py: 63, ox: 275, oy: 225 },
    },
  },
  wolf_knight: {
    targetHeight: 73,
    sourceHeight: 350,
    groundY: 375,
    attackDur: 0.26,
    rootBone: 'wolf_body',
    bones: {
      tail:            { src: 'assets/highland_rig/wolf_knight/tail.png',            px: 88, py: 44, ox: 88, oy: 225 },
      leg_back_rear:   { src: 'assets/highland_rig/wolf_knight/leg_back_rear.png',   px: 38, py: 18, ox: 165, oy: 290 },
      leg_back_front:  { src: 'assets/highland_rig/wolf_knight/leg_back_front.png',  px: 33, py: 23, ox: 305, oy: 275 },
      wolf_body:       { src: 'assets/highland_rig/wolf_knight/wolf_body.png',       px: 138, py: 108, ox: 205, oy: 225 },
      wolf_head:       { src: 'assets/highland_rig/wolf_knight/wolf_head.png',       px: 23, py: 78, ox: 305, oy: 200 },
      leg_front_rear:  { src: 'assets/highland_rig/wolf_knight/leg_front_rear.png',  px: 58, py: 23, ox: 115, oy: 270 },
      leg_front_front: { src: 'assets/highland_rig/wolf_knight/leg_front_front.png', px: 58, py: 33, ox: 240, oy: 235 },
      rider_cape:      { src: 'assets/highland_rig/wolf_knight/rider_cape.png',      px: 123, py: 32, ox: 142, oy: 75 },
      rider_body:      { src: 'assets/highland_rig/wolf_knight/rider_body.png',      px: 68, py: 172, ox: 185, oy: 175 },
      rider_sword_arm: { src: 'assets/highland_rig/wolf_knight/rider_sword_arm.png', px: 38, py: 88, ox: 150, oy: 88 },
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
 * Baldur-tier High-Resolution Articulated PNG Skeletal Rig Renderer
 * for Broken Canyon Fortress (Highland) enemy units.
 */
export class HighlandRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly images = new Map<string, HTMLImageElement>();
  private readonly readyUnits = new Set<HighlandUnitId>();

  constructor() {
    for (const unitId of Object.keys(RIG_CONFIGS) as HighlandUnitId[]) {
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

  isReady(configId: string): configId is HighlandUnitId {
    return this.readyUnits.has(configId as HighlandUnitId);
  }

  private drawBoneAt(
    ctx: CanvasRenderingContext2D,
    unitId: HighlandUnitId,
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
    const unitId = enemy.configId as HighlandUnitId;
    const cfg = RIG_CONFIGS[unitId];
    const scale = cfg.targetHeight / cfg.sourceHeight;
    const isMoving = !isFrozen && !enemy.blockedById;
    const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
    const isAttacking = activeSwing > 0;
    const atkP = isAttacking ? clamp01(1 - activeSwing / cfg.attackDur) : 0;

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

    // 0. Wolf Dark Knight (`wolf_knight`)
    if (unitId === 'wolf_knight') {
      const gallop = anim.walkPhase * 1.7;
      const gWave = isMoving ? Math.sin(gallop) : 0;
      const gCos = isMoving ? Math.cos(gallop) : 0;
      let rootDy = isMoving ? -Math.abs(gWave) * 4.0 : breath * 0.9;
      let bodyPitch = isMoving ? gCos * 5.5 : 0;
      let legBR = isMoving ? gWave * 28 : 0;
      let legBF = isMoving ? -gWave * 28 : 0;
      let legFR = isMoving ? -gCos * 26 : 0;
      let legFF = isMoving ? gCos * 26 : 0;
      let wHeadRot = isMoving ? -gCos * 4 : breath * 2;
      let tailRot = isMoving ? -12 + Math.sin(gallop * 2) * 10 : breath * 5;
      let riderBounce = isMoving ? -Math.abs(gWave) * 2.5 : breath * 0.8;
      let swordRot = isMoving ? gWave * 8 : breath * 2.5;
      let capeRot = isMoving ? -8 - Math.abs(gWave) * 8 : breath * 3;

      if (isAttacking) {
        if (atkP < 0.34) {
          const e = Math.sin((atkP / 0.34) * Math.PI * 0.5);
          bodyPitch = -10 * e;
          wHeadRot = -14 * e;
          swordRot = lerp(0, -52, e);
          capeRot = 12 * e;
        } else if (atkP < 0.66) {
          const e = Math.sin(((atkP - 0.34) / 0.32) * Math.PI * 0.5);
          bodyPitch = lerp(-10, 12, e);
          wHeadRot = lerp(-14, 18, e);
          swordRot = lerp(-52, 68, e);
          capeRot = lerp(12, -16, e);
        } else {
          const t = (atkP - 0.66) / 0.34;
          const e = t * t * (3 - 2 * t);
          bodyPitch = lerp(12, 0, e);
          wHeadRot = lerp(18, 0, e);
          swordRot = lerp(68, 0, e);
          capeRot = lerp(-16, 0, e);
        }
      }

      const ry = (rootSpec.oy - cfg.groundY) * scale + rootDy;
      ctx.save();
      ctx.translate(0, ry);
      ctx.rotate((bodyPitch * Math.PI) / 180);

      const tl = toLocal('tail');
      this.drawBoneAt(ctx, unitId, 'tail', scale, tl.dx, tl.dy, tailRot);
      const lbr = toLocal('leg_back_rear');
      this.drawBoneAt(ctx, unitId, 'leg_back_rear', scale, lbr.dx, lbr.dy, legBR);
      const lbf = toLocal('leg_back_front');
      this.drawBoneAt(ctx, unitId, 'leg_back_front', scale, lbf.dx, lbf.dy, legBF);

      this.drawBoneAt(ctx, unitId, 'wolf_body', scale, 0, 0);

      const wh = toLocal('wolf_head');
      this.drawBoneAt(ctx, unitId, 'wolf_head', scale, wh.dx, wh.dy, wHeadRot);
      const lfr = toLocal('leg_front_rear');
      this.drawBoneAt(ctx, unitId, 'leg_front_rear', scale, lfr.dx, lfr.dy, legFR);
      const lff = toLocal('leg_front_front');
      this.drawBoneAt(ctx, unitId, 'leg_front_front', scale, lff.dx, lff.dy, legFF);

      const rc = toLocal('rider_cape');
      this.drawBoneAt(ctx, unitId, 'rider_cape', scale, rc.dx, rc.dy + riderBounce, capeRot);
      const rb = toLocal('rider_body');
      this.drawBoneAt(ctx, unitId, 'rider_body', scale, rb.dx, rb.dy + riderBounce, -bodyPitch * 0.25);
      const rsa = toLocal('rider_sword_arm');
      this.drawBoneAt(ctx, unitId, 'rider_sword_arm', scale, rsa.dx, rsa.dy + riderBounce, swordRot);

      // Crimson-steel sword cleave arc + lunge flash during strike
      if (isAttacking && atkP > 0.40 && atkP < 0.82 && !isFrozen) {
        const sT = (atkP - 0.40) / 0.42;
        const alpha = Math.sin(sT * Math.PI);
        this.drawSlashArc(ctx, 18, -14 + riderBounce, 34 + sT * 4, '#ef4444', '#f8fafc', 4.0, alpha);
        ctx.save();
        ctx.globalAlpha = alpha * 0.45;
        const lg = ctx.createRadialGradient(26, -6, 2, 26, -6, 20);
        lg.addColorStop(0, '#fee2e2');
        lg.addColorStop(1, 'rgba(239,68,68,0)');
        ctx.fillStyle = lg;
        ctx.beginPath();
        ctx.arc(26, -6, 20, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      ctx.restore();
      ctx.restore();
      return cfg.targetHeight - rootDy;
    }

    // 1. Flying Wyvern (`harpy`)
    if (unitId === 'harpy') {
      const flap = isFrozen ? 0 : Math.sin(time * 10.5 + phaseSeed);
      let hover = isFrozen ? 0 : Math.sin(time * 4.8 + phaseSeed) * 5.0;
      let bodyTilt = isFrozen ? 0 : flap * 3.5;
      let wingFRot = flap * 22;
      let wingBRot = -flap * 18;
      let headRot = breath * 2.5;
      let lungeDx = 0;
      if (isAttacking) {
        // 3-phase wing sweep -> dive-claw strike -> smooth recovery
        if (atkP < 0.34) {
          const e = Math.sin((atkP / 0.34) * Math.PI * 0.5);
          hover -= 6 * e;
          bodyTilt = -14 * e;
          wingFRot = lerp(wingFRot, -34, e);
          wingBRot = lerp(wingBRot, -26, e);
          headRot = -10 * e;
          lungeDx = -4 * e;
        } else if (atkP < 0.68) {
          const e = Math.sin(((atkP - 0.34) / 0.34) * Math.PI * 0.5);
          hover += lerp(-6, 5, e);
          bodyTilt = lerp(-14, 18, e);
          wingFRot = lerp(-34, 42, e);
          wingBRot = lerp(-26, 32, e);
          headRot = lerp(-10, 18, e);
          lungeDx = lerp(-4, 9, e);
        } else {
          const t = (atkP - 0.68) / 0.32;
          const e = t * t * (3 - 2 * t);
          hover += lerp(5, 0, e);
          bodyTilt = lerp(18, 0, e);
          wingFRot = lerp(42, flap * 22, e);
          wingBRot = lerp(32, -flap * 18, e);
          headRot = lerp(18, 0, e);
          lungeDx = lerp(9, 0, e);
        }
      }
      const ry = (rootSpec.oy - cfg.groundY) * scale + hover - 12;
      ctx.save();
      ctx.translate(lungeDx, ry);
      ctx.rotate((bodyTilt * Math.PI) / 180);
      const wB = toLocal('wing_back');
      this.drawBoneAt(ctx, unitId, 'wing_back', scale, wB.dx, wB.dy, wingBRot);
      this.drawBoneAt(ctx, unitId, 'body', scale, 0, 0);
      const hd = toLocal('head');
      this.drawBoneAt(ctx, unitId, 'head', scale, hd.dx, hd.dy, headRot);
      const wF = toLocal('wing_front');
      this.drawBoneAt(ctx, unitId, 'wing_front', scale, wF.dx, wF.dy, wingFRot);

      // Wind-talon slash arc during dive-claw strike
      if (isAttacking && atkP > 0.38 && atkP < 0.80 && !isFrozen) {
        const sT = (atkP - 0.38) / 0.42;
        const alpha = Math.sin(sT * Math.PI);
        this.drawSlashArc(ctx, 18, 4, 24 + sT * 4, '#38bdf8', '#e0f2fe', 2.8, alpha);
        this.drawSlashArc(ctx, 14, 10, 18 + sT * 3, '#cbd5e1', '#f8fafc', 2.0, alpha * 0.85);
      }

      ctx.restore();
      ctx.restore();
      return cfg.targetHeight - hover;
    }

    // 2. Bomb Fanatic (`bomb_goblin`)
    if (unitId === 'bomb_goblin') {
      const stride = isMoving ? Math.sin(anim.walkPhase * 1.9) : 0;
      let rootDx = 0;
      let rootDy = isMoving ? -Math.abs(stride) * 4.2 : breath * 0.8;
      let bodyRot = isMoving ? 6 + Math.cos(anim.walkPhase * 1.9) * 5 : 0;
      let legRRot = isMoving ? stride * 28 : 0;
      let legLRot = isMoving ? -stride * 28 : 0;
      let bombRot = isFrozen ? 0 : Math.sin(time * 18 + phaseSeed) * 4;
      let bombDy = 0;
      if (isAttacking) {
        // 3-phase overhead bomb heave -> slam throw -> smooth recovery
        if (atkP < 0.36) {
          const e = Math.sin((atkP / 0.36) * Math.PI * 0.5);
          rootDx = -3 * e;
          rootDy -= 4 * e;
          bodyRot = -16 * e;
          legRRot = -12 * e;
          legLRot = 12 * e;
          bombRot = -38 * e;
          bombDy = -5 * e;
        } else if (atkP < 0.68) {
          const e = Math.sin(((atkP - 0.36) / 0.32) * Math.PI * 0.5);
          rootDx = lerp(-3, 7, e);
          rootDy += lerp(-4, 2, e);
          bodyRot = lerp(-16, 22, e);
          legRRot = lerp(-12, 16, e);
          legLRot = lerp(12, -16, e);
          bombRot = lerp(-38, 44, e);
          bombDy = lerp(-5, 3, e);
        } else {
          const t = (atkP - 0.68) / 0.32;
          const e = t * t * (3 - 2 * t);
          rootDx = lerp(7, 0, e);
          rootDy += lerp(2, 0, e);
          bodyRot = lerp(22, 0, e);
          legRRot = lerp(16, 0, e);
          legLRot = lerp(-16, 0, e);
          bombRot = lerp(44, 0, e);
          bombDy = lerp(3, 0, e);
        }
      }
      const ry = (rootSpec.oy - cfg.groundY) * scale + rootDy;

      const lR = toLocal('leg_right');
      this.drawBoneAt(ctx, unitId, 'leg_right', scale, rootDx + lR.dx, ry + lR.dy, legRRot);
      const lL = toLocal('leg_left');
      this.drawBoneAt(ctx, unitId, 'leg_left', scale, rootDx + lL.dx, ry + lL.dy, legLRot);

      ctx.save();
      ctx.translate(rootDx, ry);
      ctx.rotate((bodyRot * Math.PI) / 180);
      this.drawBoneAt(ctx, unitId, 'torso', scale, 0, 0);
      const hd = toLocal('head');
      this.drawBoneAt(ctx, unitId, 'head', scale, hd.dx, hd.dy, breath * 3);
      const ba = toLocal('bomb_arms');
      this.drawBoneAt(ctx, unitId, 'bomb_arms', scale, ba.dx, ba.dy + bombDy, bombRot);

      // Orange/yellow fuse ember burst during heave & throw
      if (isAttacking && atkP > 0.38 && atkP < 0.84 && !isFrozen) {
        const bT = (atkP - 0.38) / 0.46;
        const alpha = Math.sin(bT * Math.PI);
        const bx = ba.dx + 14;
        const by = ba.dy - 14 + bombDy;
        ctx.save();
        ctx.globalAlpha = alpha * 0.9;
        const br = 12 + bT * 16;
        const grad = ctx.createRadialGradient(bx, by, 1, bx, by, br);
        grad.addColorStop(0, '#fef9c3');
        grad.addColorStop(0.45, '#f97316');
        grad.addColorStop(1, 'rgba(234,88,12,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(bx, by, br, 0, Math.PI * 2);
        ctx.fill();
        for (let i = 0; i < 4; i++) {
          const ang = -0.9 + i * 0.55 + bT * 0.4;
          const dist = 6 + bT * 18;
          ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#fb923c';
          ctx.beginPath();
          ctx.arc(bx + Math.cos(ang) * dist, by + Math.sin(ang) * dist, 1.8 * (1 - bT * 0.5), 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.restore();
      ctx.restore();
      return cfg.targetHeight - rootDy;
    }

    // 3. Shadow Crossbowman (`shadow_crossbowman`)
    if (unitId === 'shadow_crossbowman') {
      const stride = isMoving ? Math.sin(anim.walkPhase * 1.25) : 0;
      const rootDy = isMoving ? -Math.abs(stride) * 2.8 : breath * 0.8;
      let bodyRot = isMoving ? 3 + Math.cos(anim.walkPhase * 1.25) * 3.5 : 0;
      const legRRot = isMoving ? stride * 22 : 0;
      const legLRot = isMoving ? -stride * 22 : 0;
      let bowRot = isMoving ? stride * 3 : breath * 1.5;
      let bowDx = 0;
      let headRot = -bodyRot * 0.3;
      if (isAttacking) {
        // 3-phase aim steady -> crisp recoil kick -> smooth recovery
        if (atkP < 0.38) {
          const e = Math.sin((atkP / 0.38) * Math.PI * 0.5);
          bodyRot = 3 * e;
          headRot = 4 * e;
          bowRot = -6 * e;
          bowDx = 2 * e;
        } else if (atkP < 0.68) {
          const e = Math.sin(((atkP - 0.38) / 0.30) * Math.PI * 0.5);
          bodyRot = lerp(3, -10, e);
          headRot = lerp(4, -5, e);
          bowRot = lerp(-6, -22, e);
          bowDx = lerp(2, -5.5, e);
        } else {
          const t = (atkP - 0.68) / 0.32;
          const e = t * t * (3 - 2 * t);
          bodyRot = lerp(-10, 0, e);
          headRot = lerp(-5, 0, e);
          bowRot = lerp(-22, 0, e);
          bowDx = lerp(-5.5, 0, e);
        }
      }
      const ry = (rootSpec.oy - cfg.groundY) * scale + rootDy;
      const lR = toLocal('leg_right');
      this.drawBoneAt(ctx, unitId, 'leg_right', scale, lR.dx, ry + lR.dy, legRRot);
      const lL = toLocal('leg_left');
      this.drawBoneAt(ctx, unitId, 'leg_left', scale, lL.dx, ry + lL.dy, legLRot);

      ctx.save();
      ctx.translate(0, ry);
      ctx.rotate((bodyRot * Math.PI) / 180);
      const cp = toLocal('cape');
      this.drawBoneAt(ctx, unitId, 'cape', scale, cp.dx, cp.dy, isMoving ? -Math.abs(stride) * 6 : breath * 2);
      this.drawBoneAt(ctx, unitId, 'torso', scale, 0, 0);
      const hd = toLocal('head');
      this.drawBoneAt(ctx, unitId, 'head', scale, hd.dx, hd.dy, headRot);
      const cb = toLocal('crossbow');
      this.drawBoneAt(ctx, unitId, 'crossbow', scale, cb.dx + bowDx, cb.dy, bowRot);

      // Golden crossbow muzzle flash on bolt release
      if (isAttacking && atkP > 0.38 && atkP < 0.72 && !isFrozen) {
        const mT = (atkP - 0.38) / 0.34;
        const alpha = Math.sin(mT * Math.PI);
        const mx = cb.dx + bowDx + 20;
        const my = cb.dy - 2;
        ctx.save();
        ctx.globalAlpha = alpha * 0.92;
        const mr = 9 + mT * 11;
        const grad = ctx.createRadialGradient(mx, my, 1, mx, my, mr);
        grad.addColorStop(0, '#fefce8');
        grad.addColorStop(0.45, '#facc15');
        grad.addColorStop(1, 'rgba(245,158,11,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(mx, my, mr, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#fef08a';
        ctx.lineWidth = 2.0 * (1 - mT * 0.5);
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx + 12 + mT * 14, my);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
      ctx.restore();
      return cfg.targetHeight - rootDy;
    }

    // 4. Dark Acolyte (`dark_acolyte`)
    if (unitId === 'dark_acolyte') {
      const stride = isMoving ? Math.sin(anim.walkPhase * 1.15) : 0;
      const rootDy = isMoving ? -Math.abs(stride) * 2.4 : breath * 0.9;
      let bodyRot = isMoving ? 2.5 + Math.cos(anim.walkPhase * 1.15) * 3 : 0;
      const legRRot = isMoving ? stride * 18 : 0;
      const legLRot = isMoving ? -stride * 18 : 0;
      let staffRot = breath * 2.5;
      let castRot = -breath * 2.5;
      let staffDx = 0;
      if (isAttacking) {
        // 3-phase staff windup -> arcane thrust -> smooth recovery
        if (atkP < 0.36) {
          const e = Math.sin((atkP / 0.36) * Math.PI * 0.5);
          bodyRot = -10 * e;
          staffRot = -34 * e;
          castRot = -28 * e;
          staffDx = -2.5 * e;
        } else if (atkP < 0.68) {
          const e = Math.sin(((atkP - 0.36) / 0.32) * Math.PI * 0.5);
          bodyRot = lerp(-10, 9, e);
          staffRot = lerp(-34, 24, e);
          castRot = lerp(-28, 16, e);
          staffDx = lerp(-2.5, 5, e);
        } else {
          const t = (atkP - 0.68) / 0.32;
          const e = t * t * (3 - 2 * t);
          bodyRot = lerp(9, 0, e);
          staffRot = lerp(24, 0, e);
          castRot = lerp(16, 0, e);
          staffDx = lerp(5, 0, e);
        }
      }
      const ry = (rootSpec.oy - cfg.groundY) * scale + rootDy;
      const lR = toLocal('leg_right');
      this.drawBoneAt(ctx, unitId, 'leg_right', scale, lR.dx, ry + lR.dy, legRRot);
      const lL = toLocal('leg_left');
      this.drawBoneAt(ctx, unitId, 'leg_left', scale, lL.dx, ry + lL.dy, legLRot);

      ctx.save();
      ctx.translate(0, ry);
      ctx.rotate((bodyRot * Math.PI) / 180);
      const ca = toLocal('cast_arm');
      this.drawBoneAt(ctx, unitId, 'cast_arm', scale, ca.dx, ca.dy, castRot);
      this.drawBoneAt(ctx, unitId, 'torso', scale, 0, 0);
      const hd = toLocal('head');
      this.drawBoneAt(ctx, unitId, 'head', scale, hd.dx, hd.dy, breath * 1.5);
      const sa = toLocal('staff_arm');
      this.drawBoneAt(ctx, unitId, 'staff_arm', scale, sa.dx + staffDx, sa.dy, staffRot);

      // Violet arcane burst at staff tip
      if (isAttacking && atkP > 0.36 && atkP < 0.80 && !isFrozen) {
        const aT = (atkP - 0.36) / 0.44;
        const alpha = Math.sin(aT * Math.PI);
        const ax = sa.dx + staffDx + 14;
        const ay = sa.dy - 14;
        ctx.save();
        ctx.globalAlpha = alpha * 0.9;
        const ar = 11 + aT * 15;
        const grad = ctx.createRadialGradient(ax, ay, 1, ax, ay, ar);
        grad.addColorStop(0, '#f5f3ff');
        grad.addColorStop(0.42, '#a78bfa');
        grad.addColorStop(0.8, 'rgba(124,58,237,0.4)');
        grad.addColorStop(1, 'rgba(124,58,237,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(ax, ay, ar, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = '#ddd6fe';
        ctx.lineWidth = 1.8 * (1 - aT * 0.5);
        ctx.beginPath();
        ctx.arc(ax, ay, 5 + aT * 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      ctx.restore();
      ctx.restore();
      return cfg.targetHeight - rootDy;
    }

    // 5. Melee Sword & Shield Units (`goblin`, `orc_knight`)
    let rootDx = 0;
    let rootDy = breath * 0.9;
    let bodyRot = 0;
    let headRot = breath * 1.8;
    let legRRot = 0;
    let legLRot = 0;
    let swordRot = breath * 2.5;
    let shieldRot = -breath * 2.0;

    if (isAttacking) {
      if (atkP < 0.32) {
        const e = Math.sin((atkP / 0.32) * Math.PI * 0.5);
        rootDx = -3 * e;
        bodyRot = -14 * e;
        headRot = -6 * e;
        legRRot = -8 * e;
        legLRot = 10 * e;
        swordRot = lerp(0, -58, e);
        shieldRot = lerp(0, 22, e);
      } else if (atkP < 0.64) {
        const e = Math.sin(((atkP - 0.32) / 0.32) * Math.PI * 0.5);
        rootDx = lerp(-3, 5, e);
        bodyRot = lerp(-14, 18, e);
        headRot = lerp(-6, 10, e);
        legRRot = lerp(-8, 12, e);
        legLRot = lerp(10, -14, e);
        swordRot = lerp(-58, 72, e);
        shieldRot = lerp(22, -26, e);
      } else {
        const k = (atkP - 0.64) / 0.36;
        const e = k * k * (3 - 2 * k);
        rootDx = lerp(5, 0, e);
        bodyRot = lerp(18, 0, e);
        headRot = lerp(10, 0, e);
        legRRot = lerp(12, 0, e);
        legLRot = lerp(-14, 0, e);
        swordRot = lerp(72, 0, e);
        shieldRot = lerp(-26, 0, e);
      }
    } else if (isMoving) {
      const speedMul = unitId === 'goblin' ? 1.45 : 1.05;
      const stride = Math.sin(anim.walkPhase * speedMul);
      rootDy = -Math.abs(stride) * 3.0;
      bodyRot = 3 + Math.cos(anim.walkPhase * speedMul) * 3.8;
      headRot = -2 + Math.sin(anim.walkPhase * speedMul * 2) * 2.0;
      legRRot = stride * 24;
      legLRot = -stride * 24;
      swordRot = stride * 18;
      shieldRot = -stride * 14;
    }

    const rx = rootDx;
    const ry = (rootSpec.oy - cfg.groundY) * scale + rootDy;

    if (unitId === 'orc_knight') {
      const cp = toLocal('cape');
      this.drawBoneAt(ctx, unitId, 'cape', scale, rx + cp.dx, ry + cp.dy, isMoving ? -Math.abs(Math.sin(anim.walkPhase)) * 5 : breath * 2);
    }

    const lR = toLocal('leg_right');
    this.drawBoneAt(ctx, unitId, 'leg_right', scale, rx + lR.dx, ry + lR.dy, legRRot);
    const lL = toLocal('leg_left');
    this.drawBoneAt(ctx, unitId, 'leg_left', scale, rx + lL.dx, ry + lL.dy, legLRot);

    ctx.save();
    ctx.translate(rx, ry);
    ctx.rotate((bodyRot * Math.PI) / 180);

    const sw = toLocal('sword_arm');
    this.drawBoneAt(ctx, unitId, 'sword_arm', scale, sw.dx, sw.dy, swordRot);

    this.drawBoneAt(ctx, unitId, 'torso', scale, 0, 0);

    const hd = toLocal('head');
    this.drawBoneAt(ctx, unitId, 'head', scale, hd.dx, hd.dy, headRot);

    const sh = toLocal('shield_arm');
    this.drawBoneAt(ctx, unitId, 'shield_arm', scale, sh.dx, sh.dy, shieldRot);

    // Crisp steel/crimson slash arc during melee swing
    if (isAttacking && atkP > 0.42 && atkP < 0.84 && !isFrozen) {
      const sT = (atkP - 0.42) / 0.42;
      const alpha = Math.sin(sT * Math.PI);
      const isOrc = unitId === 'orc_knight';
      this.drawSlashArc(
        ctx,
        isOrc ? 18 : 13,
        isOrc ? -2 : 0,
        (isOrc ? 27 : 20) + sT * 3,
        isOrc ? '#dc2626' : '#cbd5e1',
        isOrc ? '#fef2f2' : '#f8fafc',
        isOrc ? 3.6 : 2.6,
        alpha,
      );
    }

    ctx.restore();
    ctx.restore();
    return cfg.targetHeight - rootDy;
  }

  private drawSlashArc(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    outerColor: string,
    coreColor: string,
    lineWidth: number,
    alpha: number,
  ): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.globalAlpha = clamp01(alpha) * 0.92;
    ctx.lineCap = 'round';
    ctx.strokeStyle = outerColor;
    ctx.lineWidth = lineWidth;
    ctx.beginPath();
    ctx.arc(0, 0, radius, -Math.PI * 0.50, Math.PI * 0.36);
    ctx.stroke();
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = lineWidth * 0.44;
    ctx.beginPath();
    ctx.arc(0, 0, radius - 1.2, -Math.PI * 0.42, Math.PI * 0.28);
    ctx.stroke();
    ctx.restore();
  }
}
