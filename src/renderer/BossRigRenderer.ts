import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { getFilteredSprite, type SpriteFilterMode } from './SpriteFilterCache';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

type PhantomBoneKey =
  | 'tail'
  | 'leg_front'
  | 'leg_back'
  | 'claw_arm'
  | 'torso'
  | 'pauldron_front'
  | 'pauldron_back'
  | 'head'
  | 'scythe_arm';

type ArchmageBoneKey =
  | 'cape'
  | 'leg_front'
  | 'leg_back'
  | 'torso'
  | 'pauldron_front'
  | 'head'
  | 'pauldron_back'
  | 'shield'
  | 'sword_arm';

const RIG_PART_SCALE = 1.0;

const PHANTOM_TARGET_H = 142;
const PHANTOM_SOURCE_H = 472;
const PHANTOM_GROUND_Y = 487;
const PHANTOM_TORSO_OX = 230;
const PHANTOM_TORSO_OY = 216;
const PHANTOM_SCALE = PHANTOM_TARGET_H / (PHANTOM_SOURCE_H * RIG_PART_SCALE);

const ARCHMAGE_TARGET_H = 138;
const ARCHMAGE_SOURCE_H = 480;
const ARCHMAGE_GROUND_Y = 495;
const ARCHMAGE_TORSO_OX = 244;
const ARCHMAGE_TORSO_OY = 220;
const ARCHMAGE_SCALE = ARCHMAGE_TARGET_H / (ARCHMAGE_SOURCE_H * RIG_PART_SCALE);

const PHANTOM_BONES: Record<PhantomBoneKey, BoneSpec> = {
  tail:           { src: 'assets/boss_phantom_rig/tail.png',           px: 130, py: 76,  ox: 130, oy: 315 },
  leg_front:      { src: 'assets/boss_phantom_rig/leg_front.png',      px: 97,  py: 27,  ox: 170, oy: 305 },
  leg_back:       { src: 'assets/boss_phantom_rig/leg_back.png',       px: 57,  py: 27,  ox: 290, oy: 305 },
  claw_arm:       { src: 'assets/boss_phantom_rig/claw_arm.png',       px: 87,  py: 17,  ox: 130, oy: 167 },
  torso:          { src: 'assets/boss_phantom_rig/torso.png',          px: 218, py: 186, ox: 230, oy: 216 },
  pauldron_front: { src: 'assets/boss_phantom_rig/pauldron_front.png', px: 79,  py: 67,  ox: 150, oy: 138 },
  scythe_arm:     { src: 'assets/boss_phantom_rig/scythe_arm.png',     px: 27,  py: 145, ox: 310, oy: 177 },
  pauldron_back:  { src: 'assets/boss_phantom_rig/pauldron_back.png',  px: 27,  py: 57,  ox: 290, oy: 138 },
  head:           { src: 'assets/boss_phantom_rig/head.png',           px: 82,  py: 123, ox: 240, oy: 123 },
};

const ARCHMAGE_BONES: Record<ArchmageBoneKey, BoneSpec> = {
  cape:           { src: 'assets/boss_archmage_rig/cape.png',           px: 166, py: 52,  ox: 166, oy: 170 },
  leg_front:      { src: 'assets/boss_archmage_rig/leg_front.png',      px: 66,  py: 22,  ox: 176, oy: 315 },
  leg_back:       { src: 'assets/boss_archmage_rig/leg_back.png',       px: 47,  py: 22,  ox: 293, oy: 315 },
  torso:          { src: 'assets/boss_archmage_rig/torso.png',          px: 191, py: 220, ox: 244, oy: 220 },
  pauldron_front: { src: 'assets/boss_archmage_rig/pauldron_front.png', px: 66,  py: 62,  ox: 195, oy: 135 },
  head:           { src: 'assets/boss_archmage_rig/head.png',           px: 56,  py: 122, ox: 273, oy: 125 },
  pauldron_back:  { src: 'assets/boss_archmage_rig/pauldron_back.png',  px: 27,  py: 62,  ox: 312, oy: 135 },
  shield:         { src: 'assets/boss_archmage_rig/shield.png',         px: 37,  py: 107, ox: 361, oy: 220 },
  sword_arm:      { src: 'assets/boss_archmage_rig/sword_arm.png',      px: 67,  py: 37,  ox: 175, oy: 235 },
};

/**
 * Spine2D-style 9-bone Hierarchical Forward-Kinematics Skeletal Rig Renderer for both
 * regenerated Raid Bosses (natively facing RIGHT +X matching Volcanic/Mechanic quality):
 *  - Phantom Lord (`iron_overlord`): 142px spectral demon with hoof march, whipping tail,
 *    spectral cyan soul-scythe cleave, and overhead Earth-Slam animation.
 *  - Abyssal Archmage (`abyssal_archmage`): 138px hooded skeletal Lich warlord with billowing
 *    cloak, blazing magenta runed broadsword slash (front z-layer), and gothic shield guard.
 */
export class BossRigRenderer {
  private filterMode: SpriteFilterMode = 'normal';
  private readonly phantomImgs = new Map<PhantomBoneKey, HTMLImageElement>();
  private readonly archmageImgs = new Map<ArchmageBoneKey, HTMLImageElement>();
  private phantomLoaded = 0;
  private archmageLoaded = 0;

  constructor() {
    for (const key of Object.keys(PHANTOM_BONES) as PhantomBoneKey[]) {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0) {
          this.phantomImgs.set(key, img);
          this.phantomLoaded++;
        }
      };
      img.src = PHANTOM_BONES[key].src;
    }

    for (const key of Object.keys(ARCHMAGE_BONES) as ArchmageBoneKey[]) {
      const img = new Image();
      img.onload = () => {
        if (img.naturalWidth > 0) {
          this.archmageImgs.set(key, img);
          this.archmageLoaded++;
        }
      };
      img.src = ARCHMAGE_BONES[key].src;
    }
  }

  isReady(configId: string): boolean {
    if (configId === 'iron_overlord') {
      return this.phantomLoaded === Object.keys(PHANTOM_BONES).length;
    }
    if (configId === 'abyssal_archmage') {
      return this.archmageLoaded === Object.keys(ARCHMAGE_BONES).length;
    }
    return false;
  }

  private drawBone(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement | undefined,
    spec: BoneSpec,
    wx: number,
    wy: number,
    rotDeg = 0,
    sx = 1,
    sy = 1,
  ): void {
    if (!img) return;
    ctx.save();
    ctx.translate(wx, wy);
    if (rotDeg !== 0) ctx.rotate((rotDeg * Math.PI) / 180);
    if (sx !== 1 || sy !== 1) ctx.scale(sx, sy);
    ctx.drawImage(getFilteredSprite(img, this.filterMode), -spec.px, -spec.py);
    ctx.restore();
  }

  drawBoss(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    anim: UnitAnimState,
    time: number,
    isFrozen: boolean,
  ): number {
    const facingDir = anim.facingLeft ? -1 : 1;
    const isMoving = !isFrozen && !enemy.blockedById && enemy.bossSkillWindup <= 0;
    const isCasting = enemy.bossSkillWindup > 0;
    const castProgress =
      isCasting && enemy.bossSkillMaxWindup > 0
        ? Math.max(0, Math.min(1, 1 - enemy.bossSkillWindup / enemy.bossSkillMaxWindup))
        : 0;
    const BOSS_SWING_DUR = 0.48;
    const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
    const isAttacking = !isCasting && activeSwing > 0;
    const attackProgress = isAttacking
      ? Math.max(0, Math.min(1, 1 - activeSwing / BOSS_SWING_DUR))
      : 0;

    ctx.save();
    ctx.scale(facingDir * anim.scaleX, anim.scaleY);

    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    let topOffset = 140;
    if (enemy.configId === 'iron_overlord') {
      topOffset = this.drawPhantomLord(
        ctx,
        time,
        anim.walkPhase,
        isMoving,
        isAttacking,
        attackProgress,
        isCasting,
        castProgress,
      );
    } else if (enemy.configId === 'abyssal_archmage') {
      topOffset = this.drawAbyssalArchmage(
        ctx,
        time,
        anim.walkPhase,
        isMoving,
        isAttacking,
        attackProgress,
        isCasting,
        castProgress,
      );
    }

    ctx.restore();
    return topOffset;
  }

  private drawPhantomLord(
    ctx: CanvasRenderingContext2D,
    time: number,
    walkPhase: number,
    isMoving: boolean,
    isAttacking: boolean,
    attackProgress: number,
    isCasting: boolean,
    castProgress: number,
  ): number {
    ctx.save();
    // Native v2 sprite faces RIGHT (+X)
    ctx.scale(PHANTOM_SCALE, PHANTOM_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const breath = Math.sin(time * 2.8) * 3.0;
    const tailWhip = Math.sin(time * (isMoving ? 8.5 : 3.2)) * (isMoving ? 14 : 6);

    let torsoDx = 0;
    let torsoDy = breath;
    let torsoRot = 0;
    let headRot = breath * 0.4;
    let tailRot = tailWhip;
    let lfRot = 0;
    let lbRot = 0;
    let clawRot = -breath * 0.6;
    let pfRot = 0;
    let pbRot = 0;
    let scRot = breath * 0.5;
    let scDx = 0;
    let scDy = 0;
    let scS = 1;

    if (isCasting) {
      const jitter = Math.sin(time * 42) * 3.0;
      if (castProgress < 0.72) {
        const k = castProgress / 0.72;
        const ease = 1 - Math.pow(1 - k, 2);
        torsoDx = -6 * ease;
        torsoDy = -16 * ease;
        torsoRot = -10 * ease;
        headRot = -8 * ease;
        tailRot = 18 * ease + tailWhip * 0.5;
        lfRot = -12 * ease;
        lbRot = 14 * ease;
        clawRot = 24 * ease;
        scRot = -42 * ease + jitter * ease;
        scDx = -4 * ease;
        scDy = -18 * ease;
        scS = 1 + 0.08 * ease;
      } else {
        const k = (castProgress - 0.72) / 0.28;
        const ease = 1 - Math.pow(1 - k, 3);
        torsoDx = -6 + 16 * ease;
        torsoDy = -16 + 26 * ease;
        torsoRot = -10 + 26 * ease;
        headRot = -8 + 14 * ease;
        tailRot = 18 - 28 * ease;
        lfRot = -12 + 24 * ease;
        lbRot = 14 - 22 * ease;
        clawRot = 24 - 58 * ease;
        scRot = -42 + 96 * ease;
        scDx = -4 + 12 * ease;
        scDy = -18 + 16 * ease;
        scS = 1.08;
      }
    } else if (isAttacking) {
      // 3-phase forward scythe cleave (right-facing coordinates)
      const t = attackProgress;
      if (t < 0.26) {
        const k = t / 0.26;
        const ease = 1 - Math.pow(1 - k, 2);
        scRot = -34 * ease;
        scDx = -8 * ease;
        scDy = -14 * ease;
        scS = 1 + 0.04 * ease;
        torsoRot = -10 * ease;
        torsoDx = -6 * ease;
        torsoDy = breath - 6 * ease;
        headRot = -5 * ease;
        clawRot = 22 * ease;
        tailRot = tailWhip + 12 * ease;
        lfRot = 8 * ease;
        lbRot = -10 * ease;
      } else if (t < 0.64) {
        const k = (t - 0.26) / 0.38;
        const ease = 1 - Math.pow(1 - k, 3);
        scRot = -34 + 92 * ease;
        scDx = -8 + 20 * ease;
        scDy = -14 + 12 * ease;
        scS = 1.04 + 0.06 * Math.sin(k * Math.PI);
        torsoRot = -10 + 28 * ease;
        torsoDx = -6 + 20 * ease;
        torsoDy = breath - 6 + 14 * ease;
        headRot = -5 + 14 * ease;
        clawRot = 22 - 58 * ease;
        tailRot = tailWhip + 12 - 28 * ease;
        pfRot = 10 * ease;
        pbRot = -12 * ease;
        lfRot = 8 - 22 * ease;
        lbRot = -10 + 22 * ease;
      } else {
        const k = (t - 0.64) / 0.36;
        const e = k * k * (3 - 2 * k);
        const rem = 1 - e;
        scRot = 58 * rem;
        scDx = 12 * rem;
        scDy = -2 * rem;
        scS = 1 + 0.04 * rem;
        torsoRot = 18 * rem;
        torsoDx = 14 * rem;
        torsoDy = breath + 8 * rem;
        headRot = 9 * rem;
        clawRot = -36 * rem;
        tailRot = tailWhip - 16 * rem;
        pfRot = 10 * rem;
        pbRot = -12 * rem;
        lfRot = -14 * rem;
        lbRot = 12 * rem;
      }
    } else if (isMoving) {
      const stride = Math.sin(walkPhase);
      torsoDy = -Math.abs(stride) * 10.0;
      torsoRot = 4 + stride * 3.5;
      headRot = -3 - stride * 2;
      lfRot = stride * 20;
      lbRot = -stride * 20;
      clawRot = -stride * 16;
      pfRot = stride * 5;
      pbRot = -stride * 5;
      scRot = -stride * 10;
    }

    const tWx = torsoDx;
    const tWy = (PHANTOM_TORSO_OY - PHANTOM_GROUND_Y) * RIG_PART_SCALE + torsoDy;
    const rad = (torsoRot * Math.PI) / 180;
    const ct = Math.cos(rad);
    const st = Math.sin(rad);
    const fk = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = (ox - PHANTOM_TORSO_OX) * RIG_PART_SCALE;
      const ry = (oy - PHANTOM_TORSO_OY) * RIG_PART_SCALE;
      return [tWx + rx * ct - ry * st + edx, tWy + rx * st + ry * ct + edy];
    };

    const d = (k: PhantomBoneKey, wx: number, wy: number, rot = 0, sx = 1, sy = 1) =>
      this.drawBone(ctx, this.phantomImgs.get(k), PHANTOM_BONES[k], wx, wy, rot, sx, sy);

    d('tail', ...fk(PHANTOM_BONES.tail.ox, PHANTOM_BONES.tail.oy), torsoRot + tailRot);
    d('leg_front', ...fk(PHANTOM_BONES.leg_front.ox, PHANTOM_BONES.leg_front.oy), lfRot);
    d('leg_back', ...fk(PHANTOM_BONES.leg_back.ox, PHANTOM_BONES.leg_back.oy), lbRot);
    d('claw_arm', ...fk(PHANTOM_BONES.claw_arm.ox, PHANTOM_BONES.claw_arm.oy), torsoRot + clawRot);
    d('torso', tWx, tWy, torsoRot);
    d('pauldron_front', ...fk(PHANTOM_BONES.pauldron_front.ox, PHANTOM_BONES.pauldron_front.oy), torsoRot + pfRot);
    d('scythe_arm', ...fk(PHANTOM_BONES.scythe_arm.ox, PHANTOM_BONES.scythe_arm.oy, scDx, scDy), torsoRot + scRot, scS, scS);
    d('pauldron_back', ...fk(PHANTOM_BONES.pauldron_back.ox, PHANTOM_BONES.pauldron_back.oy), torsoRot + pbRot);
    d('head', ...fk(PHANTOM_BONES.head.ox, PHANTOM_BONES.head.oy), torsoRot + headRot);

    ctx.restore();

    if (isCasting) {
      const glow = 0.55 + castProgress * 0.45;
      ctx.save();
      ctx.strokeStyle = `rgba(34, 211, 238, ${glow})`;
      ctx.lineWidth = 3.2;
      ctx.beginPath();
      ctx.ellipse(0, 0, 44 + castProgress * 28, 16 + castProgress * 10, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (isAttacking && attackProgress > 0.24 && attackProgress < 0.84) {
      const p = (attackProgress - 0.24) / 0.6;
      const a = Math.sin(p * Math.PI);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(34, 211, 238, ${a * 0.94})`;
      ctx.lineWidth = 9.5 * (1 - p * 0.35);
      ctx.beginPath();
      ctx.arc(30, -64, 62, -Math.PI * 0.72 + p * 0.18, Math.PI * 0.38);
      ctx.stroke();
      ctx.strokeStyle = `rgba(236, 254, 255, ${a * 0.98})`;
      ctx.lineWidth = 3.6 * (1 - p * 0.35);
      ctx.beginPath();
      ctx.arc(32, -64, 59, -Math.PI * 0.64 + p * 0.22, Math.PI * 0.32);
      ctx.stroke();
      ctx.restore();
    }

    return PHANTOM_TARGET_H;
  }

  private drawAbyssalArchmage(
    ctx: CanvasRenderingContext2D,
    time: number,
    walkPhase: number,
    isMoving: boolean,
    isAttacking: boolean,
    attackProgress: number,
    isCasting: boolean,
    castProgress: number,
  ): number {
    ctx.save();
    // Native v2 sprite faces RIGHT (+X)
    ctx.scale(ARCHMAGE_SCALE, ARCHMAGE_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const hover = -10 + Math.sin(time * 3.8) * 5.0;
    const capeSway = Math.sin(time * (isMoving ? 8.5 : 3.2)) * (isMoving ? 9 : 3.5);

    let torsoDx = 0;
    let torsoDy = hover;
    let torsoRot = 0;
    let headRot = Math.sin(time * 2.5) * 2.0;
    let capeRot = capeSway;
    let capeSx = 1;
    let lfRot = 0;
    let lbRot = 0;
    let pfRot = 0;
    let pbRot = 0;
    let swRot = Math.sin(time * 3.2) * 3.0;
    let swDx = 0;
    let swDy = 0;
    let swS = 1;
    let shRot = 0;
    let shDx = 0;
    let shDy = 0;
    let shS = 1;

    if (isCasting) {
      const rise = Math.sin(Math.min(1, castProgress * 1.25) * Math.PI);
      const jitter = Math.sin(time * 38) * 2.5;
      torsoDx = -2;
      torsoDy = -16 - rise * 14;
      torsoRot = -8;
      headRot = -10;
      capeRot = -14 + capeSway * 0.4;
      capeSx = 1.18;
      lfRot = 8;
      lbRot = -10;
      pfRot = -10;
      pbRot = 10;
      swRot = -32 - rise * 10 + jitter;
      swDx = -4;
      swDy = -16 - rise * 8;
      swS = 1.08;
      shRot = 14 + rise * 6;
      shDx = 12;
      shDy = -10;
      shS = 1.06;
    } else if (isAttacking) {
      // 3-phase runed broadsword slash sweeping cleanly in front
      const t = attackProgress;
      if (t < 0.26) {
        const k = t / 0.26;
        const ease = 1 - Math.pow(1 - k, 2);
        swRot = -20 * ease;
        swDx = -8 * ease;
        swDy = -14 * ease;
        swS = 1 + 0.04 * ease;
        torsoRot = -9 * ease;
        torsoDx = -6 * ease;
        torsoDy = hover - 6 * ease;
        headRot = -4 * ease;
        capeRot = capeSway + 8 * ease;
        shRot = 10 * ease;
        shDx = -6 * ease;
      } else if (t < 0.64) {
        const k = (t - 0.26) / 0.38;
        const ease = 1 - Math.pow(1 - k, 3);
        swRot = -20 + 46 * ease;
        swDx = -8 + 20 * ease;
        swDy = -14 + 10 * ease;
        swS = 1.04 + 0.07 * Math.sin(k * Math.PI);
        torsoRot = -9 + 26 * ease;
        torsoDx = -6 + 18 * ease;
        torsoDy = hover - 6 + 12 * ease;
        headRot = -4 + 12 * ease;
        capeRot = capeSway + 8 - 24 * ease;
        capeSx = 1 + 0.12 * ease;
        pfRot = 10 * ease;
        pbRot = -10 * ease;
        shRot = 10 - 28 * ease;
        shDx = -6 + 16 * ease;
        lfRot = 16 * ease;
        lbRot = -16 * ease;
      } else {
        const k = (t - 0.64) / 0.36;
        const rem = 1 - k * k * (3 - 2 * k);
        swRot = 26 * rem;
        swDx = 12 * rem;
        swDy = -4 * rem;
        swS = 1 + 0.04 * rem;
        torsoRot = 17 * rem;
        torsoDx = 12 * rem;
        torsoDy = hover + 6 * rem;
        headRot = 8 * rem;
        capeRot = capeSway - 16 * rem;
        capeSx = 1 + 0.12 * rem;
        pfRot = 10 * rem;
        pbRot = -10 * rem;
        shRot = -18 * rem;
        shDx = 10 * rem;
        lfRot = 16 * rem;
        lbRot = -16 * rem;
      }
    } else if (isMoving) {
      const glide = Math.sin(walkPhase);
      torsoRot = 5;
      headRot = -4;
      capeRot = capeSway - 8;
      capeSx = 1.08;
      lfRot = -8 + glide * 14;
      lbRot = 8 - glide * 14;
      swRot = 8 + glide * 6;
      shRot = -6 - glide * 4;
    }

    const tWx = torsoDx;
    const tWy = (ARCHMAGE_TORSO_OY - ARCHMAGE_GROUND_Y) * RIG_PART_SCALE + torsoDy;
    const rad = (torsoRot * Math.PI) / 180;
    const ct = Math.cos(rad);
    const st = Math.sin(rad);
    const fk = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = (ox - ARCHMAGE_TORSO_OX) * RIG_PART_SCALE;
      const ry = (oy - ARCHMAGE_TORSO_OY) * RIG_PART_SCALE;
      return [tWx + rx * ct - ry * st + edx, tWy + rx * st + ry * ct + edy];
    };

    const d = (k: ArchmageBoneKey, wx: number, wy: number, rot = 0, sx = 1, sy = 1) =>
      this.drawBone(ctx, this.archmageImgs.get(k), ARCHMAGE_BONES[k], wx, wy, rot, sx, sy);

    d('cape', ...fk(ARCHMAGE_BONES.cape.ox, ARCHMAGE_BONES.cape.oy), torsoRot + capeRot, capeSx, 1);
    d('leg_front', ...fk(ARCHMAGE_BONES.leg_front.ox, ARCHMAGE_BONES.leg_front.oy), lfRot);
    d('leg_back', ...fk(ARCHMAGE_BONES.leg_back.ox, ARCHMAGE_BONES.leg_back.oy), lbRot);
    d('torso', tWx, tWy, torsoRot);
    d('pauldron_front', ...fk(ARCHMAGE_BONES.pauldron_front.ox, ARCHMAGE_BONES.pauldron_front.oy), torsoRot + pfRot);
    d('head', ...fk(ARCHMAGE_BONES.head.ox, ARCHMAGE_BONES.head.oy), torsoRot + headRot);
    d('pauldron_back', ...fk(ARCHMAGE_BONES.pauldron_back.ox, ARCHMAGE_BONES.pauldron_back.oy), torsoRot + pbRot);
    d('shield', ...fk(ARCHMAGE_BONES.shield.ox, ARCHMAGE_BONES.shield.oy, shDx, shDy), torsoRot + shRot, shS, shS);
    // Draw blazing runed sword arm LAST (z=9) so it sweeps cleanly over the robe!
    d('sword_arm', ...fk(ARCHMAGE_BONES.sword_arm.ox, ARCHMAGE_BONES.sword_arm.oy, swDx, swDy), torsoRot + swRot, swS, swS);

    ctx.restore();

    if (isCasting) {
      const glow = 0.55 + castProgress * 0.45;
      ctx.save();
      ctx.translate(0, -132);
      ctx.scale(1, 0.36);
      ctx.rotate(time * 4.5);
      ctx.strokeStyle = `rgba(232, 121, 249, ${glow})`;
      ctx.lineWidth = 4.0;
      ctx.beginPath();
      ctx.arc(0, 0, 32 + castProgress * 22, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = `rgba(245, 208, 254, ${glow})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 20 + castProgress * 14, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (isAttacking && attackProgress > 0.24 && attackProgress < 0.84) {
      const p = (attackProgress - 0.24) / 0.6;
      const a = Math.sin(p * Math.PI);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(232, 121, 249, ${a * 0.96})`;
      ctx.lineWidth = 8.8 * (1 - p * 0.35);
      ctx.beginPath();
      ctx.arc(30, -56, 56, -Math.PI * 0.68 + p * 0.18, Math.PI * 0.38);
      ctx.stroke();
      ctx.strokeStyle = `rgba(250, 232, 255, ${a * 0.98})`;
      ctx.lineWidth = 3.4 * (1 - p * 0.35);
      ctx.beginPath();
      ctx.arc(32, -56, 53, -Math.PI * 0.6 + p * 0.22, Math.PI * 0.32);
      ctx.stroke();
      ctx.restore();
    }

    return ARCHMAGE_TARGET_H;
  }
}
