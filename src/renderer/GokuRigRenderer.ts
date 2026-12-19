import type { HeroPoseKind } from './HeroPoseArt';

type GokuBoneKey = 'leg_left' | 'leg_right' | 'torso' | 'head' | 'arm_left' | 'arm_right';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

interface GokuFKPose {
  torsoDx: number;
  torsoDy: number;
  torsoRot: number;
  headRot: number;
  legLRot: number;
  legRRot: number;
  armLRot: number;
  armRRot: number;
  armLDx: number;
  armRDx: number;
}

const TARGET_HEIGHT_PX = 62;
const SOURCE_CHAR_HEIGHT = 1002; // 1012 - 10
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / SOURCE_CHAR_HEIGHT;
const GROUND_Y = 1012;

const BONE_SPECS: Record<GokuBoneKey, BoneSpec> = {
  head:      { src: 'assets/goku_rig/head.png',      px: 113, py: 215, ox: 328, oy: 225 },
  torso:     { src: 'assets/goku_rig/torso.png',     px: 133, py: 235, ox: 328, oy: 445 },
  leg_left:  { src: 'assets/goku_rig/leg_left.png',  px: 180, py: 25,  ox: 265, oy: 480 },
  leg_right: { src: 'assets/goku_rig/leg_right.png', px: 70,  py: 25,  ox: 390, oy: 480 },
  arm_left:  { src: 'assets/goku_rig/arm_left.png',  px: 140, py: 35,  ox: 195, oy: 260 },
  arm_right: { src: 'assets/goku_rig/arm_right.png', px: 10,  py: 35,  ox: 450, oy: 260 },
};

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Spine2D-style 6-bone Hierarchical Forward-Kinematics skeletal rig renderer built
 * directly from Super Saiyan Blue Goku's artwork (`hero_goku.png`).
 */
export class GokuRigRenderer {
  private readonly images = new Map<GokuBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as GokuBoneKey[]) {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0) {
          this.images.set(key, img);
          this.loadedCount++;
        }
      };
      img.src = BONE_SPECS[key].src;
    }
  }

  isReady(): boolean {
    return this.loadedCount === Object.keys(BONE_SPECS).length;
  }

  private drawBoneAt(
    ctx: CanvasRenderingContext2D,
    key: GokuBoneKey,
    wx: number,
    wy: number,
    rotDeg = 0,
    sx = 1,
    sy = 1,
    shadowDepth = 0,
    rimColor?: string,
  ): void {
    const img = this.images.get(key);
    if (!img) return;
    const spec = BONE_SPECS[key];

    ctx.save();
    ctx.translate(wx, wy);
    if (rotDeg !== 0) ctx.rotate((rotDeg * Math.PI) / 180);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    if (shadowDepth > 0) {
      ctx.shadowColor = rimColor ?? 'rgba(4, 10, 22, 0.55)';
      ctx.shadowBlur = shadowDepth;
      ctx.shadowOffsetX = -shadowDepth * 0.35;
      ctx.shadowOffsetY = shadowDepth * 0.45;
    }
    ctx.drawImage(
      img,
      -spec.px * RIG_WORLD_SCALE,
      -spec.py * RIG_WORLD_SCALE,
      img.naturalWidth * RIG_WORLD_SCALE,
      img.naturalHeight * RIG_WORLD_SCALE,
    );
    ctx.restore();
  }

  private computeFKPose(
    pose: HeroPoseKind,
    time: number,
    walkPhase: number,
    isMoving: boolean,
    effectProgress: number,
  ): GokuFKPose {
    const p = clamp01(effectProgress);
    const breath = Math.sin(time * 3.8);

    const fk: GokuFKPose = {
      torsoDx: 0,
      torsoDy: breath * 0.9,
      torsoRot: 0,
      headRot: breath * 1.4,
      legLRot: 0,
      legRRot: 0,
      armLRot: 3 + breath * 2.5,
      armRRot: -3 - breath * 2.5,
      armLDx: 0,
      armRDx: 0,
    };

    if (isMoving && pose === 'idle') {
      // Flying forward with one fist extended ahead!
      const bob = Math.sin(walkPhase * 1.4);
      fk.torsoDy = -22 + bob * 2.4;
      fk.torsoRot = 52;
      fk.headRot = -38;
      fk.legLRot = 18 + bob * 4;
      fk.legRRot = 6 - bob * 4;
      fk.armRRot = -132; // Front fist thrust straight forward in flight direction!
      fk.armLRot = 24 + bob * 6; // Trailing arm swept back
      return fk;
    }

    if (pose === 'attack') {
      // Basic Attack: extend fist forward
      if (p < 0.24) {
        const k = p / 0.24;
        fk.torsoDx = -3 * k;
        fk.torsoRot = -14 * k;
        fk.armLRot = 20 * k;
        fk.armRRot = 32 * k;
      } else if (p < 0.68) {
        const k = (p - 0.24) / 0.44;
        const e = Math.sin(k * Math.PI * 0.5);
        fk.torsoDx = lerp(-3, 8, e);
        fk.torsoDy = -1.5 * e;
        fk.torsoRot = lerp(-14, 18, e);
        fk.headRot = -8 * e;
        fk.armLRot = lerp(20, 32, e);
        fk.armRRot = lerp(32, -88, e); // Fist extended straight forward!
        fk.armRDx = 5 * e;
      } else {
        const k = (p - 0.68) / 0.32;
        fk.torsoDx = lerp(8, 0, k);
        fk.torsoRot = lerp(18, 0, k);
        fk.armLRot = lerp(32, 3, k);
        fk.armRRot = lerp(-88, -3, k);
        fk.armRDx = lerp(5, 0, k);
      }
    } else if (pose === 'skill1') {
      // Rapid Ki Blast: 4-hit rush combo (Punch -> Kick -> Punch -> Kick)
      const stage = Math.min(3, Math.floor(p * 4));
      const sp = (p * 4) % 1;
      const strike = Math.sin(sp * Math.PI);
      if (stage === 0) {
        // 1. Right Punch
        fk.torsoDx = 6 * strike;
        fk.torsoRot = 16 * strike;
        fk.armRRot = -92 * strike;
        fk.armRDx = 5 * strike;
        fk.armLRot = 24 * strike;
      } else if (stage === 1) {
        // 2. Right High Kick
        fk.torsoDx = 10 * strike;
        fk.torsoDy = -4 * strike;
        fk.torsoRot = -18 * strike;
        fk.legRRot = -95 * strike;
        fk.legLRot = 12 * strike;
        fk.armLRot = -30 * strike;
        fk.armRRot = 25 * strike;
      } else if (stage === 2) {
        // 3. Left Cross Punch
        fk.torsoDx = 13 * strike;
        fk.torsoRot = 18 * strike;
        fk.armLRot = -95 * strike;
        fk.armLDx = 6 * strike;
        fk.armRRot = 28 * strike;
      } else {
        // 4. Left Spinning High Kick
        fk.torsoDx = 16 * strike;
        fk.torsoDy = -6 * strike;
        fk.torsoRot = -22 * strike;
        fk.legLRot = -102 * strike;
        fk.legRRot = 14 * strike;
        fk.armLRot = 30 * strike;
        fk.armRRot = -35 * strike;
      }
    } else if (pose === 'skill2') {
      // Kamehameha: gather both hands at chest (0..0.38) -> extend both forward (0.38..1.0)
      if (p < 0.38) {
        const k = p / 0.38;
        fk.torsoDx = -3 * k;
        fk.torsoDy = 1.5 * k;
        fk.torsoRot = -10 * k;
        fk.armLRot = lerp(3, -46, k);
        fk.armRRot = lerp(-3, 46, k);
        fk.armLDx = 6 * k;
        fk.armRDx = -6 * k;
      } else {
        const k = clamp01((p - 0.38) / 0.22);
        fk.torsoDx = lerp(-3, 7, k);
        fk.torsoDy = -1.5 * k;
        fk.torsoRot = lerp(-10, 18, k);
        fk.headRot = -8 * k;
        fk.armLRot = lerp(-46, -86, k);
        fk.armRRot = lerp(46, -88, k);
        fk.armLDx = 6 * k;
        fk.armRDx = 6 * k;
      }
    } else if (pose === 'skill3') {
      // Spirit Bomb: raise both hands overhead to charge (0..0.58) -> slam down for energy burst (0.58..1.0)
      if (p < 0.58) {
        const k = Math.sin((p / 0.58) * Math.PI * 0.5);
        fk.torsoDy = -10 * k;
        fk.torsoRot = -6 * k;
        fk.headRot = -12 * k;
        fk.armLRot = -148 * k;
        fk.armRRot = 148 * k;
      } else {
        const k = clamp01((p - 0.58) / 0.24);
        fk.torsoDy = lerp(-10, 2, k);
        fk.torsoRot = lerp(-6, 12, k);
        fk.headRot = lerp(-12, 4, k);
        fk.armLRot = lerp(-148, 28, k);
        fk.armRRot = lerp(148, -28, k);
      }
    }

    return fk;
  }

  draw(
    ctx: CanvasRenderingContext2D,
    pose: HeroPoseKind,
    time: number,
    walkPhase: number,
    isMoving: boolean,
    effectProgress: number,
    isMaxSsj = false,
  ): number {
    const fk = this.computeFKPose(pose, time, walkPhase, isMoving, effectProgress);
    const rootX = fk.torsoDx;
    const rootY = (BONE_SPECS.torso.oy - GROUND_Y) * RIG_WORLD_SCALE + 12 + fk.torsoDy;

    const toLocal = (key: GokuBoneKey) => ({
      dx: (BONE_SPECS[key].ox - BONE_SPECS.torso.ox) * RIG_WORLD_SCALE,
      dy: (BONE_SPECS[key].oy - BONE_SPECS.torso.oy) * RIG_WORLD_SCALE,
    });

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    // Lv.100 Super Saiyan Mode: Radiant Light Energy Wave Aura surrounding Goku!
    if (isMaxSsj) {
      const pulse = 0.55 + Math.sin(time * 10) * 0.2;
      const outerGrad = ctx.createRadialGradient(rootX, rootY - 12, 8, rootX, rootY - 12, 54);
      outerGrad.addColorStop(0, `rgba(254, 249, 195, ${pulse * 0.85})`);
      outerGrad.addColorStop(0.45, `rgba(250, 204, 21, ${pulse * 0.65})`);
      outerGrad.addColorStop(0.8, `rgba(56, 189, 248, ${pulse * 0.4})`);
      outerGrad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = outerGrad;
      ctx.beginPath();
      ctx.arc(rootX, rootY - 12, 54, 0, Math.PI * 2);
      ctx.fill();

      // Rising jagged golden-white light energy flame waves
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * Math.PI * 2 + time * 2.4;
        const rInner = 20 + Math.sin(time * 9 + i) * 3;
        const rOuter = 40 + Math.cos(time * 11 + i * 1.7) * 7;
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(254, 240, 138, 0.88)' : 'rgba(186, 230, 253, 0.82)';
        ctx.lineWidth = 2.6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(rootX + Math.cos(ang) * rInner, rootY - 12 + Math.sin(ang) * rInner * 1.25);
        ctx.quadraticCurveTo(
          rootX + Math.cos(ang + 0.25) * (rInner + 10),
          rootY - 18 + Math.sin(ang + 0.25) * (rInner + 10) * 1.25,
          rootX + Math.cos(ang) * rOuter,
          rootY - 22 + Math.sin(ang) * rOuter * 1.25,
        );
        ctx.stroke();
      }
    } else {
      // Standard Super Saiyan Blue aura shimmer
      const auraPulse = 0.26 + Math.sin(time * 7) * 0.08;
      const grad = ctx.createRadialGradient(rootX, rootY - 12, 4, rootX, rootY - 12, 34);
      grad.addColorStop(0, `rgba(56, 189, 248, ${auraPulse})`);
      grad.addColorStop(1, 'rgba(14, 165, 233, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(rootX, rootY - 12, 34, 0, Math.PI * 2);
      ctx.fill();
    }

    // Hierarchical Body (Legs -> Torso -> Head -> Arms) with 3D depth separation
    const kiRim = isMaxSsj ? 'rgba(254, 240, 138, 0.52)' : 'rgba(56, 189, 248, 0.42)';
    ctx.save();
    ctx.translate(rootX, rootY);
    ctx.rotate((fk.torsoRot * Math.PI) / 180);

    const lL = toLocal('leg_left');
    this.drawBoneAt(ctx, 'leg_left', lL.dx, lL.dy, fk.legLRot, 0.98, 1, 2);

    const lR = toLocal('leg_right');
    this.drawBoneAt(ctx, 'leg_right', lR.dx, lR.dy, fk.legRRot, 1, 1, 2.5);

    this.drawBoneAt(ctx, 'torso', 0, 0, 0, 1, 1, 4.5, 'rgba(4, 10, 22, 0.58)');

    const hd = toLocal('head');
    this.drawBoneAt(ctx, 'head', hd.dx, hd.dy, fk.headRot, 1.02, 1.02, 5, kiRim);

    const aL = toLocal('arm_left');
    this.drawBoneAt(ctx, 'arm_left', aL.dx + fk.armLDx, aL.dy, fk.armLRot, 0.98, 1, 4);

    const aR = toLocal('arm_right');
    this.drawBoneAt(ctx, 'arm_right', aR.dx + fk.armRDx, aR.dy, fk.armRRot, 1.02, 1.02, 5.5, kiRim);

    ctx.restore();
    ctx.restore();

    return TARGET_HEIGHT_PX - 12 - fk.torsoDy;
  }
}
