import type { HeroPoseKind } from './HeroPoseArt';

type TerrakBoneKey =
  | 'leg_back'
  | 'leg_front'
  | 'arm_back'
  | 'shoulder_back'
  | 'torso'
  | 'head'
  | 'arm_front'
  | 'shoulder_front';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

interface TerrakFKPose {
  torsoDx?: number;
  torsoDy?: number;
  torsoRot?: number;
  headRot?: number;
  legFRot?: number;
  legFSy?: number;
  legFDx?: number;
  legBRot?: number;
  legBSy?: number;
  legBDx?: number;
  shoulderFRot?: number;
  shoulderBRot?: number;
  armFRot?: number;
  armFDx?: number;
  armFDy?: number;
  armFS?: number;
  armBRot?: number;
  armBDx?: number;
  armBDy?: number;
  armBS?: number;
}

const RIG_PART_SCALE = 0.35;
const TARGET_HEIGHT_PX = 68.11; // 70% of 97.3
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / ((999 - 75) * RIG_PART_SCALE);

const BONE_SPECS: Record<TerrakBoneKey, BoneSpec> = {
  head:           { src: 'assets/terrak_rig/head.png',           px: 26.6,  py: 67.2,  ox: 458, oy: 276 },
  shoulder_front: { src: 'assets/terrak_rig/shoulder_front.png', px: 47.25, py: 77.35, ox: 314, oy: 326 },
  shoulder_back:  { src: 'assets/terrak_rig/shoulder_back.png',  px: 25.2,  py: 86.45, ox: 680, oy: 322 },
  arm_front:      { src: 'assets/terrak_rig/arm_front.png',      px: 78.4,  py: 10.85, ox: 285, oy: 386 },
  arm_back:       { src: 'assets/terrak_rig/arm_back.png',       px: 24.85, py: 9.8,   ox: 735, oy: 392 },
  leg_front:      { src: 'assets/terrak_rig/leg_front.png',      px: 66.5,  py: 21.0,  ox: 402, oy: 642 },
  leg_back:       { src: 'assets/terrak_rig/leg_back.png',       px: 29.4,  py: 29.4,  ox: 602, oy: 646 },
  torso:          { src: 'assets/terrak_rig/torso.png',          px: 63.0,  py: 133.7, ox: 492, oy: 488 },
};

/**
 * Spine2D-style 8-bone Hierarchical Forward-Kinematics skeletal rig renderer built directly
 * from Terrak's original high-resolution Amethyst Crystal Golem artwork.
 * Preserves 100% of the original painted artwork while animating seismic stomping,
 * crystal-fist smashes, Crystal Surge bullrushes, Shatter Burst ground slams, and Arcane Boulder tosses!
 */
export class TerrakRigRenderer {
  private readonly images = new Map<TerrakBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as TerrakBoneKey[]) {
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
    key: TerrakBoneKey,
    wx: number,
    wy: number,
    rotDeg = 0,
    sx = 1,
    sy = 1,
  ): void {
    const img = this.images.get(key);
    if (!img) return;
    const spec = BONE_SPECS[key];

    ctx.save();
    ctx.translate(wx, wy);
    if (rotDeg !== 0) {
      ctx.rotate((rotDeg * Math.PI) / 180);
    }
    if (sx !== 1 || sy !== 1) {
      ctx.scale(sx, sy);
    }
    ctx.drawImage(img, -spec.px, -spec.py);
    ctx.restore();
  }

  private drawHierarchy(ctx: CanvasRenderingContext2D, p: TerrakFKPose): void {
    const torsoDx = p.torsoDx ?? 0;
    const torsoDy = p.torsoDy ?? 0;
    const torsoRot = p.torsoRot ?? 0;

    const tWx = torsoDx;
    const tWy = (488 - 999) * RIG_PART_SCALE + torsoDy;
    const rad = (torsoRot * Math.PI) / 180;
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);

    const fk = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = (ox - 492) * RIG_PART_SCALE;
      const ry = (oy - 488) * RIG_PART_SCALE;
      return [
        tWx + rx * cosT - ry * sinT + edx,
        tWy + rx * sinT + ry * cosT + edy,
      ];
    };

    const [hipBX, hipBY] = fk(602, 646, p.legBDx ?? 0, 0);
    const [hipFX, hipFY] = fk(402, 642, p.legFDx ?? 0, 0);
    const [armBX, armBY] = fk(735, 392, p.armBDx ?? 0, p.armBDy ?? 0);
    const [shBX, shBY] = fk(680, 322);
    const [headX, headY] = fk(458, 276);
    const [armFX, armFY] = fk(285, 386, p.armFDx ?? 0, p.armFDy ?? 0);
    const [shFX, shFY] = fk(314, 326);

    const afS = p.armFS ?? 1;
    const abS = p.armBS ?? 1;

    this.drawBoneAt(ctx, 'leg_back', hipBX, hipBY, p.legBRot ?? 0, 1, p.legBSy ?? 1);
    this.drawBoneAt(ctx, 'leg_front', hipFX, hipFY, p.legFRot ?? 0, 1, p.legFSy ?? 1);
    this.drawBoneAt(ctx, 'arm_back', armBX, armBY, torsoRot + (p.armBRot ?? 0), abS, abS);
    this.drawBoneAt(ctx, 'shoulder_back', shBX, shBY, torsoRot + (p.shoulderBRot ?? 0));
    this.drawBoneAt(ctx, 'torso', tWx, tWy, torsoRot);
    this.drawBoneAt(ctx, 'head', headX, headY, torsoRot + (p.headRot ?? 0));
    this.drawBoneAt(ctx, 'arm_front', armFX, armFY, torsoRot + (p.armFRot ?? 0), afS, afS);
    this.drawBoneAt(ctx, 'shoulder_front', shFX, shFY, torsoRot + (p.shoulderFRot ?? 0));
  }

  /**
   * Renders Terrak's 8-bone articulated Crystal Golem rig aligned with his gaze direction.
   * Returns topOffset (in world pixels) for crisp HP bar positioning.
   */
  draw(
    ctx: CanvasRenderingContext2D,
    pose: HeroPoseKind,
    time: number,
    walkPhase: number,
    isMoving: boolean,
    effectProgress: number,
  ): number {
    ctx.save();
    ctx.translate(0, 13);
    // Native artwork faces viewer's LEFT.
    // Mirror horizontally once (-RIG_WORLD_SCALE) so Terrak faces & smashes RIGHT (+X)!
    ctx.scale(-RIG_WORLD_SCALE, RIG_WORLD_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const breath = Math.sin(time * 2.5) * 2.6;

    if (pose === 'idle') {
      const stride = isMoving ? Math.sin(walkPhase) : 0;
      const legRot = stride * 14;
      const bodyBob = isMoving ? -Math.abs(stride) * 7.0 : breath;

      this.drawHierarchy(ctx, {
        torsoDy: bodyBob,
        torsoRot: isMoving ? -3.5 + stride * 3.0 : 0,
        headRot: isMoving ? 2.5 : breath * 0.35,
        legFRot: legRot,
        legFDx: -stride * 4,
        legBRot: -legRot,
        legBDx: stride * 4,
        shoulderFRot: -stride * 3.5 + breath * 0.4,
        shoulderBRot: stride * 3.5 - breath * 0.4,
        armFRot: -stride * 11 + breath * 0.8,
        armBRot: stride * 11 - breath * 0.8,
      });
    } else if (pose === 'attack') {
      // Heavy two-handed ground slam (두 손으로 땅을 강하게 내리침)!
      const t = effectProgress;
      let afRot: number;
      let abRot: number;
      let crouch: number;
      let lean: number;
      if (t < 0.34) {
        const k = t / 0.34;
        afRot = 108 * k;
        abRot = -104 * k;
        crouch = -10 * k;
        lean = 6 * k;
      } else {
        const k = Math.min(1, (t - 0.34) / 0.36);
        const ease = 1 - Math.pow(1 - k, 3);
        afRot = 108 - 88 * ease;
        abRot = -104 + 86 * ease;
        crouch = -10 + 32 * ease;
        lean = 6 - 16 * ease;
      }

      this.drawHierarchy(ctx, {
        torsoDx: lean * 0.6,
        torsoDy: crouch,
        torsoRot: lean,
        headRot: -lean * 0.45,
        legFRot: crouch > 4 ? 16 : -4,
        legBRot: crouch > 4 ? -16 : 4,
        legFSy: crouch > 4 ? 0.92 : 1,
        legBSy: crouch > 4 ? 0.92 : 1,
        shoulderFRot: afRot * 0.13,
        shoulderBRot: abRot * 0.13,
        armFRot: afRot,
        armFDy: crouch > 4 ? 6 : -4,
        armFS: 1.07,
        armBRot: abRot,
        armBDy: crouch > 4 ? 6 : -4,
        armBS: 1.07,
      });
    } else if (pose === 'passive') {
      // Crystal Growth power absorption: shoulders & arms flare outward with seismic energy!
      const pulse = Math.sin(effectProgress * Math.PI);
      this.drawHierarchy(ctx, {
        torsoDy: -pulse * 6,
        torsoRot: -pulse * 3,
        headRot: -pulse * 5,
        shoulderFRot: pulse * 10,
        shoulderBRot: -pulse * 10,
        armFRot: 24 * pulse,
        armBRot: -24 * pulse,
        armFS: 1 + pulse * 0.06,
        armBS: 1 + pulse * 0.06,
      });
    } else if (pose === 'skill1') {
      // Crystal Surge (수정 쇄도): anchored two-handed seismic ground slam unleashing spreading crystals!
      const t = effectProgress;
      let afRot: number;
      let abRot: number;
      let crouch: number;
      if (t < 0.32) {
        const k = t / 0.32;
        afRot = 114 * k;
        abRot = -110 * k;
        crouch = -12 * k;
      } else {
        const k = Math.min(1, (t - 0.32) / 0.36);
        const ease = 1 - Math.pow(1 - k, 3);
        afRot = 114 - 94 * ease;
        abRot = -110 + 92 * ease;
        crouch = -12 + 34 * ease;
      }

      this.drawHierarchy(ctx, {
        torsoDy: crouch,
        torsoRot: crouch > 4 ? -10 : 5,
        headRot: crouch > 4 ? 7 : -6,
        legFRot: crouch > 4 ? 18 : -5,
        legBRot: crouch > 4 ? -18 : 5,
        legFSy: crouch > 4 ? 0.9 : 1,
        legBSy: crouch > 4 ? 0.9 : 1,
        shoulderFRot: afRot * 0.14,
        shoulderBRot: abRot * 0.14,
        armFRot: afRot,
        armFDy: crouch > 4 ? 8 : -4,
        armFS: 1.09,
        armBRot: abRot,
        armBDy: crouch > 4 ? 8 : -4,
        armBS: 1.09,
      });
    } else if (pose === 'skill2') {
      // Shatter Burst (연쇄 파편): high-precision double-fist earth slam!
      // Phase 1 (0..0.32): coil up & hoist both stone fists high overhead
      // Phase 2 (0.32..0.50): violent downward fist crash into the ground
      // Phase 3 (0.50..0.66): ground impact hold with heavy seismic tremor
      // Phase 4 (0.66..1.0): weighty rise back to battle stance
      const t = effectProgress;
      let afRot = 0;
      let abRot = 0;
      let crouch = 0;
      let torsoRot = 0;
      let headRot = 0;
      let legRot = 0;
      let legSy = 1;
      let armDy = 0;
      let armScale = 1.08;

      if (t < 0.32) {
        const k = t / 0.32;
        const ease = 1 - Math.pow(1 - k, 2);
        afRot = 134 * ease;
        abRot = -130 * ease;
        crouch = -14 * ease;
        torsoRot = -9 * ease;
        headRot = -7 * ease;
        legRot = -6 * ease;
        legSy = 1 + 0.05 * ease;
        armDy = -9 * ease;
        armScale = 1.04 + 0.12 * ease;
      } else if (t < 0.50) {
        const k = (t - 0.32) / 0.18;
        const slam = k * k * k;
        afRot = 134 - 154 * slam; // +134 -> -20 (driving down & forward into the earth)
        abRot = -130 + 148 * slam; // -130 -> +18
        crouch = -14 + 42 * slam; // -14 -> +28 deep impact crouch
        torsoRot = -9 + 25 * slam; // -9 -> +16 forward lunge
        headRot = -7 + 21 * slam; // -7 -> +14 looking down at fist impact
        legRot = -6 + 30 * slam; // wide braced stance
        legSy = 1.05 - 0.25 * slam; // 0.80 compressed knees
        armDy = -9 + 33 * slam; // -9 -> +24 fists grounded!
        armScale = 1.16;
      } else if (t < 0.66) {
        const k = (t - 0.50) / 0.16;
        const shake = Math.sin(k * Math.PI * 6) * (1 - k);
        afRot = -20 + shake * 4;
        abRot = 18 - shake * 4;
        crouch = 28 + shake * 3;
        torsoRot = 16 + shake * 2.5;
        headRot = 14;
        legRot = 24;
        legSy = 0.80;
        armDy = 24 + shake * 2.5;
        armScale = 1.15 - 0.03 * k;
      } else {
        const k = (t - 0.66) / 0.34;
        const ease = 1 - Math.pow(1 - k, 2);
        afRot = -20 * (1 - ease);
        abRot = 18 * (1 - ease);
        crouch = 28 * (1 - ease);
        torsoRot = 16 * (1 - ease);
        headRot = 14 * (1 - ease);
        legRot = 24 * (1 - ease);
        legSy = 0.80 + 0.20 * ease;
        armDy = 24 * (1 - ease);
        armScale = 1.12 - 0.12 * ease;
      }

      this.drawHierarchy(ctx, {
        torsoDy: crouch,
        torsoRot,
        headRot,
        legFRot: legRot,
        legBRot: -legRot,
        legFSy: legSy,
        legBSy: legSy,
        shoulderFRot: afRot * 0.18,
        shoulderBRot: abRot * 0.18,
        armFRot: afRot,
        armFDy: armDy,
        armFS: armScale,
        armBRot: abRot,
        armBDy: armDy,
        armBS: armScale,
      });
    } else if (pose === 'skill3') {
      // Arcane Boulder (마력 바위): hoist giant amethyst boulder high with both hands and hurl it forward!
      const t = effectProgress;
      let afRot: number;
      let abRot: number;
      let lean: number;
      if (t < 0.42) {
        const k = t / 0.42;
        afRot = 128 * k;
        abRot = -124 * k;
        lean = 12 * k;
      } else {
        const k = Math.min(1, (t - 0.42) / 0.36);
        const ease = 1 - Math.pow(1 - k, 3);
        afRot = 128 - 84 * ease;
        abRot = -124 + 96 * ease;
        lean = 12 - 26 * ease;
      }

      this.drawHierarchy(ctx, {
        torsoDx: lean * 0.75,
        torsoDy: lean < 0 ? 7 : -6,
        torsoRot: lean,
        headRot: -lean * 0.5,
        legFRot: 16,
        legBRot: -16,
        shoulderFRot: afRot * 0.12,
        shoulderBRot: abRot * 0.12,
        armFRot: afRot,
        armFDx: -6,
        armFS: 1.07,
        armBRot: abRot,
        armBS: 1.07,
      });
    }

    ctx.restore();
    return TARGET_HEIGHT_PX - 6;
  }
}
