import type { HeroPoseKind } from './HeroPoseArt';

type WarlockBoneKey = 'legs' | 'torso' | 'head' | 'arm_off' | 'arm_staff';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

interface WarlockFKPose {
  torsoDx?: number;
  torsoDy?: number;
  torsoRot?: number;
  headRot?: number;
  legsRot?: number;
  legsSy?: number;
  armOffRot?: number;
  armOffDy?: number;
  armStaffRot?: number;
  armStaffDx?: number;
  armStaffDy?: number;
  armStaffS?: number;
}

const TARGET_HEIGHT_PX = 61.99; // 70% of 88.55
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / 512;

const BONE_SPECS: Record<WarlockBoneKey, BoneSpec> = {
  legs:      { src: 'assets/warlock_rig/legs.png',      px: 215, py: 15,  ox: 250, oy: 345 },
  torso:     { src: 'assets/warlock_rig/torso.png',     px: 110, py: 140, ox: 250, oy: 260 },
  head:      { src: 'assets/warlock_rig/head.png',      px: 68,  py: 90,  ox: 248, oy: 130 },
  arm_off:   { src: 'assets/warlock_rig/arm_off.png',   px: 63,  py: 25,  ox: 168, oy: 165 },
  arm_staff: { src: 'assets/warlock_rig/arm_staff.png', px: 45,  py: 185, ox: 370, oy: 205 },
};

/**
 * Spine2D-style 5-bone Hierarchical Forward-Kinematics skeletal rig renderer built directly
 * from Mahad's (Warlock) original high-resolution Dark Magician artwork.
 */
export class WarlockRigRenderer {
  private readonly images = new Map<WarlockBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as WarlockBoneKey[]) {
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
    key: WarlockBoneKey,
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
      ctx.shadowColor = rimColor ?? 'rgba(6, 4, 16, 0.55)';
      ctx.shadowBlur = shadowDepth * 1.4;
      ctx.shadowOffsetX = -shadowDepth * 0.45;
      ctx.shadowOffsetY = shadowDepth * 0.55;
    }
    ctx.drawImage(img, -spec.px, -spec.py);
    ctx.restore();
  }

  private drawHierarchy(ctx: CanvasRenderingContext2D, p: WarlockFKPose, time = 0): void {
    const torsoDx = p.torsoDx ?? 0;
    const torsoDy = p.torsoDy ?? 0;
    const torsoRot = p.torsoRot ?? 0;

    const tWx = torsoDx;
    const tWy = 260 - 512 + torsoDy;
    const rad = (torsoRot * Math.PI) / 180;
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);

    const fk = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = ox - 250;
      const ry = oy - 260;
      return [
        tWx + rx * cosT - ry * sinT + edx,
        tWy + rx * sinT + ry * cosT + edy,
      ];
    };

    const [legX, legY] = fk(250, 345);
    const [offX, offY] = fk(168, 165, 0, p.armOffDy ?? 0);
    const [headX, headY] = fk(248, 130);
    const [stfX, stfY] = fk(370, 205, p.armStaffDx ?? 0, p.armStaffDy ?? 0);

    // 3D depth separation: back robe/legs -> off arm -> torso -> head -> glowing staff arm
    const pulse = 0.35 + Math.sin(time * 4.2) * 0.12;
    this.drawBoneAt(ctx, 'legs', legX, legY, p.legsRot ?? 0, 1, p.legsSy ?? 1, 2);
    this.drawBoneAt(ctx, 'arm_off', offX, offY, torsoRot + (p.armOffRot ?? 0), 0.98, 1, 4);
    this.drawBoneAt(ctx, 'torso', tWx, tWy, torsoRot, 1, 1, 7, 'rgba(5, 2, 14, 0.58)');
    this.drawBoneAt(ctx, 'head', headX, headY, torsoRot + (p.headRot ?? 0), 1.02, 1.02, 8, 'rgba(10, 4, 24, 0.55)');
    const ss = p.armStaffS ?? 1;
    this.drawBoneAt(
      ctx,
      'arm_staff',
      stfX,
      stfY,
      torsoRot + (p.armStaffRot ?? 0),
      ss,
      ss,
      10,
      `rgba(52, 211, 153, ${pulse})`,
    );
  }

  draw(
    ctx: CanvasRenderingContext2D,
    pose: HeroPoseKind,
    time: number,
    walkPhase: number,
    isMoving: boolean,
    effectProgress = 0,
  ): number {
    ctx.save();
    ctx.translate(0, 14);
    ctx.scale(-RIG_WORLD_SCALE, RIG_WORLD_SCALE);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';

    const breath = Math.sin(time * 3.1) * 5;
    const stride = isMoving ? Math.sin(walkPhase) : 0;

    if (pose === 'idle') {
      const hover = isMoving ? -Math.abs(stride) * 9 : breath * 0.7;
      this.drawHierarchy(
        ctx,
        {
          torsoDx: isMoving ? stride * 5 : Math.sin(time * 1.9) * 3,
          torsoDy: hover,
          torsoRot: isMoving ? stride * 5.2 : Math.sin(time * 2.0) * 2.2,
          headRot: isMoving ? -stride * 3.5 : Math.cos(time * 2.2) * 2.6,
          legsRot: isMoving ? stride * 9 : Math.sin(time * 1.8) * 1.5,
          legsSy: isMoving ? 0.96 + Math.abs(stride) * 0.06 : 1 + breath * 0.004,
          armOffRot: isMoving ? -stride * 18 : Math.sin(time * 2.8) * 5.5,
          armOffDy: isMoving ? Math.abs(stride) * 5 : Math.cos(time * 2.8) * 3,
          armStaffRot: isMoving ? stride * 13 : Math.sin(time * 2.4) * 4.5,
          armStaffDy: Math.sin(time * 2.6) * 4,
          armStaffS: 1.02 + Math.sin(time * 3.5) * 0.02,
        },
        time,
      );
    } else if (pose === 'attack') {
      const t = effectProgress;
      const wind = t < 0.35 ? t / 0.35 : 1 - (t - 0.35) / 0.65;
      const thrust = t < 0.35 ? 0 : Math.sin(Math.min(1, (t - 0.35) / 0.45) * Math.PI);
      this.drawHierarchy(
        ctx,
        {
          torsoDx: thrust * 18,
          torsoDy: -wind * 8 + thrust * 5,
          torsoRot: -wind * 10 + thrust * 18,
          headRot: thrust * 8,
          armOffRot: -wind * 24 + thrust * 28,
          armStaffRot: -wind * 30 + thrust * 44,
          armStaffDx: thrust * 16,
          armStaffS: 1.02 + thrust * 0.1,
        },
        time,
      );
    } else if (pose === 'passive') {
      const wave = Math.sin(effectProgress * Math.PI);
      this.drawHierarchy(
        ctx,
        {
          torsoDy: -wave * 18,
          torsoRot: -wave * 6,
          headRot: -wave * 8,
          armOffRot: -wave * 42,
          armStaffRot: -wave * 46,
          armStaffDy: -wave * 14,
          armStaffS: 1 + wave * 0.1,
        },
        time,
      );
    } else if (pose === 'skill1') {
      const t = effectProgress;
      const lunge = t < 0.3 ? -(t / 0.3) * 0.45 : Math.sin(Math.min(1, (t - 0.3) / 0.5) * Math.PI);
      this.drawHierarchy(
        ctx,
        {
          torsoDx: lunge * 22,
          torsoDy: -Math.abs(lunge) * 10,
          torsoRot: lunge * 18,
          headRot: lunge * 8,
          armOffRot: -lunge * 28,
          armStaffRot: lunge * 46,
          armStaffDx: lunge * 18,
          armStaffS: 1.08,
        },
        time,
      );
    } else if (pose === 'skill2') {
      const t = effectProgress;
      const slam = t < 0.35 ? -(t / 0.35) : Math.sin(Math.min(1, (t - 0.35) / 0.5) * Math.PI);
      this.drawHierarchy(
        ctx,
        {
          torsoDy: slam < 0 ? slam * 14 : slam * 18,
          torsoRot: slam * 12,
          headRot: slam * 10,
          legsSy: slam > 0 ? 0.92 : 1,
          armOffRot: slam * 26,
          armStaffRot: slam * 24,
          armStaffDy: slam > 0 ? 16 : -14,
        },
        time,
      );
    } else {
      // skill3: Dimension Obliterate — levitating ultimate spellcast!
      const lift = Math.sin(effectProgress * Math.PI);
      this.drawHierarchy(
        ctx,
        {
          torsoDy: -lift * 28,
          torsoRot: -lift * 8,
          headRot: -lift * 12,
          armOffRot: -lift * 62,
          armStaffRot: -lift * 54,
          armStaffDy: -lift * 18,
          armStaffS: 1 + lift * 0.12,
        },
        time,
      );
    }

    ctx.restore();
    return 77;
  }
}
