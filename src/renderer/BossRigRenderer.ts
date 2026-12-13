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
  | 'sword_arm'
  | 'torso'
  | 'pauldron_front'
  | 'head'
  | 'pauldron_back'
  | 'shield';

const RIG_PART_SCALE = 0.4;

const PHANTOM_TARGET_H = 166;
const PHANTOM_SCALE = PHANTOM_TARGET_H / ((955 - 48) * RIG_PART_SCALE);

const ARCHMAGE_TARGET_H = 158;
const ARCHMAGE_SCALE = ARCHMAGE_TARGET_H / ((975 - 32) * RIG_PART_SCALE);

const PHANTOM_BONES: Record<PhantomBoneKey, BoneSpec> = {
  tail:           { src: 'assets/boss_phantom_rig/tail.png',           px: 56.4,  py: 11.6,  ox: 245, oy: 705 },
  leg_front:      { src: 'assets/boss_phantom_rig/leg_front.png',      px: 41.6,  py: 18.0,  ox: 265, oy: 625 },
  leg_back:       { src: 'assets/boss_phantom_rig/leg_back.png',       px: 38.4,  py: 15.2,  ox: 415, oy: 625 },
  claw_arm:       { src: 'assets/boss_phantom_rig/claw_arm.png',       px: 45.6,  py: 5.2,   ox: 252, oy: 385 },
  torso:          { src: 'assets/boss_phantom_rig/torso.png',          px: 46.0,  py: 75.6,  ox: 335, oy: 480 },
  pauldron_front: { src: 'assets/boss_phantom_rig/pauldron_front.png', px: 21.2,  py: 32.8,  ox: 265, oy: 355 },
  pauldron_back:  { src: 'assets/boss_phantom_rig/pauldron_back.png',  px: 33.2,  py: 50.8,  ox: 415, oy: 355 },
  head:           { src: 'assets/boss_phantom_rig/head.png',           px: 23.2,  py: 66.8,  ox: 315, oy: 340 },
  scythe_arm:     { src: 'assets/boss_phantom_rig/scythe_arm.png',     px: 25.2,  py: 155.2, ox: 445, oy: 420 },
};

const ARCHMAGE_BONES: Record<ArchmageBoneKey, BoneSpec> = {
  cape:           { src: 'assets/boss_archmage_rig/cape.png',           px: 134.4, py: 5.6,   ox: 562, oy: 390 },
  leg_front:      { src: 'assets/boss_archmage_rig/leg_front.png',      px: 42.0,  py: 7.2,   ox: 488, oy: 600 },
  leg_back:       { src: 'assets/boss_archmage_rig/leg_back.png',       px: 18.4,  py: 7.2,   ox: 635, oy: 600 },
  sword_arm:      { src: 'assets/boss_archmage_rig/sword_arm.png',      px: 136.8, py: 160.4, ox: 455, oy: 425 },
  torso:          { src: 'assets/boss_archmage_rig/torso.png',          px: 46.4,  py: 94.4,  ox: 565, oy: 515 },
  pauldron_front: { src: 'assets/boss_archmage_rig/pauldron_front.png', px: 22.8,  py: 34.0,  ox: 468, oy: 365 },
  head:           { src: 'assets/boss_archmage_rig/head.png',           px: 31.2,  py: 76.4,  ox: 562, oy: 315 },
  pauldron_back:  { src: 'assets/boss_archmage_rig/pauldron_back.png',  px: 27.6,  py: 38.0,  ox: 665, oy: 355 },
  shield:         { src: 'assets/boss_archmage_rig/shield.png',         px: 45.2,  py: 76.8,  ox: 745, oy: 510 },
};

/**
 * Spine2D-style 9-bone Hierarchical Forward-Kinematics Skeletal Rig Renderer for both Raid Bosses:
 *  - Phantom Lord (`iron_overlord`): Colossal spectral demon with articulated hoof march,
 *    whipping tail, gaze-direction soul-scythe cleave, and overhead Earth-Slam animation!
 *  - Abyssal Archmage (`abyssal_archmage`): Floating hooded Lich Lord with billowing midnight cloak,
 *    blazing magenta-orb arcane sword slashes, gothic shield guard, and skyward Abyssal Ritual!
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

  /**
   * Draws an articulated Raid Boss rig (gaze-aligned!) and returns topOffset for HP bar placement.
   */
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
    ctx.translate(0, 16);
    ctx.scale(facingDir * anim.scaleX, anim.scaleY);

    this.filterMode = enemy.hitFlashTimer > 0 ? 'hit' : isFrozen ? 'freeze' : 'normal';

    let topOffset = 160;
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
    // Native sprite faces viewer's LEFT -> mirror once (-PHANTOM_SCALE) so gaze aligns RIGHT (+X)!
    ctx.scale(-PHANTOM_SCALE, PHANTOM_SCALE);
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
      // Earth-Slam Windup (0..0.72: hoist giant cyan scythe high overhead trembling!) -> Violent Slam (0.72..1.0)!
      const jitter = Math.sin(time * 42) * 3.5;
      if (castProgress < 0.72) {
        const k = castProgress / 0.72;
        const ease = 1 - Math.pow(1 - k, 2);
        torsoDx = 6 * ease;
        torsoDy = -16 * ease;
        torsoRot = 10 * ease;
        headRot = 8 * ease;
        tailRot = -22 * ease + tailWhip * 0.5;
        lfRot = 12 * ease;
        lbRot = -14 * ease;
        clawRot = -28 * ease;
        scRot = -48 * ease + jitter * ease;
        scDx = -6 * ease;
        scDy = -22 * ease;
        scS = 1 + 0.1 * ease;
      } else {
        const k = (castProgress - 0.72) / 0.28;
        const ease = 1 - Math.pow(1 - k, 3);
        torsoDx = 6 - 16 * ease;
        torsoDy = -16 + 34 * ease;
        torsoRot = 10 - 28 * ease;
        headRot = 8 + 4 * ease;
        tailRot = -22 - 8 * ease;
        lfRot = 12 + 12 * ease;
        lbRot = -14 - 8 * ease;
        clawRot = -28 + 72 * ease;
        scRot = -48 - 62 * ease; // slams violently forward-downward (-110°)!
        scDx = -6 - 10 * ease;
        scDy = -22 + 14 * ease;
        scS = 1.1;
      }
    } else if (isAttacking) {
      // Heavy 3-phase gaze-direction giant scythe cleave:
      // 0.00..0.24 Windup (cock scythe high back +32°) ->
      // 0.24..0.64 Explosive Cleave (+32° -> -106° forward-downward slam!) ->
      // 0.64..1.00 Smooth Follow-Through Recovery back to ready stance
      const t = attackProgress;
      if (t < 0.24) {
        const k = t / 0.24;
        const ease = 1 - Math.pow(1 - k, 2);
        scRot = 32 * ease;
        scDx = 8 * ease;
        scDy = -16 * ease;
        scS = 1 + 0.04 * ease;
        torsoRot = 9 * ease;
        torsoDx = 6 * ease;
        torsoDy = breath - 6 * ease;
        headRot = -4 * ease;
        clawRot = -22 * ease;
        tailRot = tailWhip - 14 * ease;
        lfRot = -8 * ease;
        lbRot = 10 * ease;
      } else if (t < 0.64) {
        const k = (t - 0.24) / 0.4;
        const ease = 1 - Math.pow(1 - k, 3);
        scRot = 32 - 138 * ease; // -> -106° massive forward cleave!
        scDx = 8 - 28 * ease;
        scDy = -16 + 10 * ease;
        scS = 1.04 + 0.08 * Math.sin(k * Math.PI);
        torsoRot = 9 - 29 * ease; // -> -20° heavy forward lean
        torsoDx = 6 - 22 * ease;
        torsoDy = breath - 6 + 16 * ease;
        headRot = -4 + 14 * ease;
        clawRot = -22 + 72 * ease;
        tailRot = tailWhip - 14 + 34 * ease;
        pfRot = -12 * ease;
        pbRot = 16 * ease;
        lfRot = -8 + 26 * ease;
        lbRot = 10 - 26 * ease;
      } else {
        const k = (t - 0.64) / 0.36;
        const rem = Math.pow(1 - k, 2);
        scRot = -106 * rem;
        scDx = -20 * rem;
        scDy = -6 * rem;
        scS = 1 + 0.04 * rem;
        torsoRot = -20 * rem;
        torsoDx = -16 * rem;
        torsoDy = breath + 10 * rem;
        headRot = 10 * rem;
        clawRot = 50 * rem;
        tailRot = tailWhip + 20 * rem;
        pfRot = -12 * rem;
        pbRot = 16 * rem;
        lfRot = 18 * rem;
        lbRot = -16 * rem;
      }
    } else if (isMoving) {
      // Heavy seismic demon hoof march
      const stride = Math.sin(walkPhase);
      torsoDy = -Math.abs(stride) * 10.0;
      torsoRot = -4 + stride * 3.5;
      headRot = 4 - stride * 2;
      lfRot = stride * 20;
      lbRot = -stride * 20;
      clawRot = -stride * 18;
      pfRot = -stride * 5;
      pbRot = stride * 5;
      scRot = stride * 12;
    }

    const tWx = torsoDx;
    const tWy = (480 - 950) * RIG_PART_SCALE + torsoDy;
    const rad = (torsoRot * Math.PI) / 180;
    const ct = Math.cos(rad);
    const st = Math.sin(rad);
    const fk = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = (ox - 335) * RIG_PART_SCALE;
      const ry = (oy - 480) * RIG_PART_SCALE;
      return [tWx + rx * ct - ry * st + edx, tWy + rx * st + ry * ct + edy];
    };

    const d = (k: PhantomBoneKey, wx: number, wy: number, rot = 0, sx = 1, sy = 1) =>
      this.drawBone(ctx, this.phantomImgs.get(k), PHANTOM_BONES[k], wx, wy, rot, sx, sy);

    d('tail', ...fk(245, 705), torsoRot + tailRot);
    d('leg_front', ...fk(265, 625), lfRot);
    d('leg_back', ...fk(415, 625), lbRot);
    d('claw_arm', ...fk(252, 385), torsoRot + clawRot);
    d('torso', tWx, tWy, torsoRot);
    d('pauldron_front', ...fk(265, 355), torsoRot + pfRot);
    d('scythe_arm', ...fk(445, 420, scDx, scDy), torsoRot + scRot, scS, scS);
    d('pauldron_back', ...fk(415, 355), torsoRot + pbRot);
    d('head', ...fk(315, 340), torsoRot + headRot);

    ctx.restore();

    // Separate boss action VFX: cyan scythe cleave arc or earth-slam charging ring
    if (isCasting) {
      const glow = 0.55 + castProgress * 0.45;
      ctx.save();
      ctx.strokeStyle = `rgba(34, 211, 238, ${glow})`;
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.ellipse(0, 0, 48 + castProgress * 32, 18 + castProgress * 12, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (isAttacking && attackProgress > 0.22 && attackProgress < 0.82) {
      const p = (attackProgress - 0.22) / 0.6;
      const a = Math.sin(p * Math.PI);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(34, 211, 238, ${a * 0.94})`;
      ctx.lineWidth = 11 * (1 - p * 0.35);
      ctx.beginPath();
      ctx.arc(38, -72, 74, -Math.PI * 0.72 + p * 0.18, Math.PI * 0.38);
      ctx.stroke();
      ctx.strokeStyle = `rgba(236, 254, 255, ${a * 0.98})`;
      ctx.lineWidth = 4.2 * (1 - p * 0.35);
      ctx.beginPath();
      ctx.arc(40, -72, 71, -Math.PI * 0.64 + p * 0.22, Math.PI * 0.32);
      ctx.stroke();
      ctx.restore();
    }

    return 162;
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
    // Native sprite faces viewer's LEFT -> mirror once (-ARCHMAGE_SCALE) so gaze aligns RIGHT (+X)!
    ctx.scale(-ARCHMAGE_SCALE, ARCHMAGE_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const hover = -8 + Math.sin(time * 3.8) * 5.0;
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
    let swRot = Math.sin(time * 3.2) * 3.5;
    let swDx = 0;
    let swDy = 0;
    let swS = 1;
    let shRot = 0;
    let shDx = 0;
    let shDy = 0;
    let shS = 1;

    if (isCasting) {
      // Abyssal Ritual: Levitates high hoisting the blazing magenta-orb blade skyward & flaring gothic shield!
      const rise = Math.sin(Math.min(1, castProgress * 1.25) * Math.PI);
      const jitter = Math.sin(time * 38) * 2.8;
      torsoDx = 2;
      torsoDy = -16 - rise * 14;
      torsoRot = 8;
      headRot = 12;
      capeRot = -14 + capeSway * 0.4;
      capeSx = 1.24;
      lfRot = -8;
      lbRot = 10;
      pfRot = 12;
      pbRot = -12;
      swRot = 26 + rise * 8 + jitter;
      swDx = 4;
      swDy = -24 - rise * 8;
      swS = 1.12;
      shRot = -18 - rise * 6;
      shDx = 16;
      shDy = -14;
      shS = 1.08;
    } else if (isAttacking) {
      // Dramatic 3-phase blazing arcane blade slash:
      // 0.00..0.24 Windup (cock sword high back +30°) ->
      // 0.24..0.64 Explosive Slash (+30° -> -94° forward-downward arc!) ->
      // 0.64..1.00 Smooth Follow-Through Recovery back to floating stance
      const t = attackProgress;
      if (t < 0.24) {
        const k = t / 0.24;
        const ease = 1 - Math.pow(1 - k, 2);
        swRot = 30 * ease;
        swDx = 8 * ease;
        swDy = -16 * ease;
        swS = 1 + 0.05 * ease;
        torsoRot = 8 * ease;
        torsoDx = 6 * ease;
        torsoDy = hover - 6 * ease;
        headRot = -3 * ease;
        capeRot = capeSway + 10 * ease;
        shRot = -12 * ease;
        shDx = -8 * ease;
      } else if (t < 0.64) {
        const k = (t - 0.24) / 0.4;
        const ease = 1 - Math.pow(1 - k, 3);
        swRot = 30 - 124 * ease; // -> -94° explosive arcane slash!
        swDx = 8 - 26 * ease;
        swDy = -16 + 18 * ease;
        swS = 1.05 + 0.09 * Math.sin(k * Math.PI);
        torsoRot = 8 - 26 * ease; // -> -18° forward surge
        torsoDx = 6 - 20 * ease;
        torsoDy = hover - 6 + 14 * ease;
        headRot = -3 + 12 * ease;
        capeRot = capeSway + 10 - 28 * ease;
        capeSx = 1 + 0.14 * ease;
        pfRot = -12 * ease;
        pbRot = 12 * ease;
        shRot = -12 + 34 * ease;
        shDx = -8 + 22 * ease;
        lfRot = 18 * ease;
        lbRot = -18 * ease;
      } else {
        const k = (t - 0.64) / 0.36;
        const rem = Math.pow(1 - k, 2);
        swRot = -94 * rem;
        swDx = -18 * rem;
        swDy = 2 * rem;
        swS = 1 + 0.05 * rem;
        torsoRot = -18 * rem;
        torsoDx = -14 * rem;
        torsoDy = hover + 8 * rem;
        headRot = 9 * rem;
        capeRot = capeSway - 18 * rem;
        capeSx = 1 + 0.14 * rem;
        pfRot = -12 * rem;
        pbRot = 12 * rem;
        shRot = 22 * rem;
        shDx = 14 * rem;
        lfRot = 18 * rem;
        lbRot = -18 * rem;
      }
    } else if (isMoving) {
      // Eerie floating lich glide with subtle skeletal stride
      const glide = Math.sin(walkPhase);
      torsoRot = -6;
      headRot = 5;
      capeRot = capeSway - 10;
      capeSx = 1.1;
      lfRot = 10 + glide * 14;
      lbRot = -6 - glide * 14;
      swRot = -12 - glide * 6;
      shRot = 6 + glide * 4;
    }

    const tWx = torsoDx;
    const tWy = (515 - 975) * RIG_PART_SCALE + torsoDy;
    const rad = (torsoRot * Math.PI) / 180;
    const ct = Math.cos(rad);
    const st = Math.sin(rad);
    const fk = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = (ox - 565) * RIG_PART_SCALE;
      const ry = (oy - 515) * RIG_PART_SCALE;
      return [tWx + rx * ct - ry * st + edx, tWy + rx * st + ry * ct + edy];
    };

    const d = (k: ArchmageBoneKey, wx: number, wy: number, rot = 0, sx = 1, sy = 1) =>
      this.drawBone(ctx, this.archmageImgs.get(k), ARCHMAGE_BONES[k], wx, wy, rot, sx, sy);

    d('cape', ...fk(562, 390), torsoRot + capeRot, capeSx, 1);
    d('leg_front', ...fk(488, 600), lfRot);
    d('leg_back', ...fk(635, 600), lbRot);
    d('sword_arm', ...fk(455, 425, swDx, swDy), torsoRot + swRot, swS, swS);
    d('torso', tWx, tWy, torsoRot);
    d('pauldron_front', ...fk(468, 365), torsoRot + pfRot);
    d('head', ...fk(562, 315), torsoRot + headRot);
    d('pauldron_back', ...fk(665, 355), torsoRot + pbRot);
    d('shield', ...fk(745, 510, shDx, shDy), torsoRot + shRot, shS, shS);

    ctx.restore();

    // Separate boss action VFX: Abyssal magenta ritual magic circle or void blade arc
    if (isCasting) {
      const glow = 0.55 + castProgress * 0.45;
      ctx.save();
      ctx.translate(0, -148);
      ctx.scale(1, 0.36);
      ctx.rotate(time * 4.5);
      ctx.strokeStyle = `rgba(232, 121, 249, ${glow})`;
      ctx.lineWidth = 4.2;
      ctx.beginPath();
      ctx.arc(0, 0, 34 + castProgress * 24, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([8, 6]);
      ctx.strokeStyle = `rgba(245, 208, 254, ${glow})`;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(0, 0, 22 + castProgress * 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    } else if (isAttacking && attackProgress > 0.22 && attackProgress < 0.82) {
      const p = (attackProgress - 0.22) / 0.6;
      const a = Math.sin(p * Math.PI);
      ctx.save();
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(232, 121, 249, ${a * 0.96})`;
      ctx.lineWidth = 10 * (1 - p * 0.35);
      ctx.beginPath();
      ctx.arc(38, -70, 64, -Math.PI * 0.68 + p * 0.18, Math.PI * 0.38);
      ctx.stroke();
      ctx.strokeStyle = `rgba(250, 232, 255, ${a * 0.98})`;
      ctx.lineWidth = 3.8 * (1 - p * 0.35);
      ctx.beginPath();
      ctx.arc(40, -70, 61, -Math.PI * 0.6 + p * 0.22, Math.PI * 0.32);
      ctx.stroke();
      ctx.restore();
    }

    return 154;
  }
}
