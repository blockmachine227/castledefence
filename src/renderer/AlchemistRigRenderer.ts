import type { HeroPoseKind } from './HeroPoseArt';

type AlchemistBoneKey = 'legs' | 'torso' | 'head' | 'arm_off' | 'arm_staff';

interface BoneSpec {
  src: string;
  px: number;
  py: number;
  ox: number;
  oy: number;
}

interface AlchemistFKPose {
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

const TARGET_HEIGHT_PX = 53.9; // 70% of 77.0
const RIG_WORLD_SCALE = TARGET_HEIGHT_PX / 512;

const BONE_SPECS: Record<AlchemistBoneKey, BoneSpec> = {
  legs:      { src: 'assets/alchemist_rig/legs.png',      px: 95, py: 20,  ox: 265, oy: 335 },
  torso:     { src: 'assets/alchemist_rig/torso.png',     px: 90, py: 120, ox: 265, oy: 265 },
  head:      { src: 'assets/alchemist_rig/head.png',      px: 60, py: 127, ox: 265, oy: 152 },
  arm_off:   { src: 'assets/alchemist_rig/arm_off.png',   px: 15, py: 20,  ox: 325, oy: 195 },
  arm_staff: { src: 'assets/alchemist_rig/arm_staff.png', px: 80, py: 205, ox: 200, oy: 205 },
};

/**
 * Spine2D-style 5-bone Hierarchical Forward-Kinematics skeletal rig renderer built directly
 * from the Alchemist's original high-resolution artwork.
 */
export class AlchemistRigRenderer {
  private readonly images = new Map<AlchemistBoneKey, HTMLImageElement>();
  private loadedCount = 0;

  constructor() {
    for (const key of Object.keys(BONE_SPECS) as AlchemistBoneKey[]) {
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
    key: AlchemistBoneKey,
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
      ctx.shadowColor = rimColor ?? 'rgba(8, 12, 8, 0.55)';
      ctx.shadowBlur = shadowDepth * 1.4;
      ctx.shadowOffsetX = -shadowDepth * 0.45;
      ctx.shadowOffsetY = shadowDepth * 0.55;
    }
    ctx.drawImage(img, -spec.px, -spec.py);
    ctx.restore();
  }

  private drawHierarchy(ctx: CanvasRenderingContext2D, p: AlchemistFKPose, time = 0): void {
    const torsoDx = p.torsoDx ?? 0;
    const torsoDy = p.torsoDy ?? 0;
    const torsoRot = p.torsoRot ?? 0;

    const tWx = torsoDx;
    const tWy = 265 - 512 + torsoDy;
    const rad = (torsoRot * Math.PI) / 180;
    const cosT = Math.cos(rad);
    const sinT = Math.sin(rad);

    const fk = (ox: number, oy: number, edx = 0, edy = 0): [number, number] => {
      const rx = ox - 265;
      const ry = oy - 265;
      return [
        tWx + rx * cosT - ry * sinT + edx,
        tWy + rx * sinT + ry * cosT + edy,
      ];
    };

    const [legX, legY] = fk(265, 335);
    const [offX, offY] = fk(325, 195, 0, p.armOffDy ?? 0);
    const [headX, headY] = fk(265, 152);
    const [stfX, stfY] = fk(200, 205, p.armStaffDx ?? 0, p.armStaffDy ?? 0);

    // 3D depth separation: legs -> flask off-hand -> torso -> head -> foreground staff arm
    const pulse = 0.34 + Math.sin(time * 4.4) * 0.12;
    this.drawBoneAt(ctx, 'legs', legX, legY, p.legsRot ?? 0, 1, p.legsSy ?? 1, 2);
    this.drawBoneAt(ctx, 'arm_off', offX, offY, torsoRot + (p.armOffRot ?? 0), 0.98, 1, 4);
    this.drawBoneAt(ctx, 'torso', tWx, tWy, torsoRot, 1, 1, 7, 'rgba(6, 12, 8, 0.58)');
    this.drawBoneAt(ctx, 'head', headX, headY, torsoRot + (p.headRot ?? 0), 1.02, 1.02, 8, 'rgba(10, 18, 10, 0.55)');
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
      `rgba(74, 222, 128, ${pulse})`,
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

    const breath = Math.sin(time * 3.0) * 4.5;
    const stride = isMoving ? Math.sin(walkPhase) : 0;

    if (pose === 'idle') {
      this.drawHierarchy(
        ctx,
        {
          torsoDx: isMoving ? stride * 5 : Math.sin(time * 1.8) * 2.5,
          torsoDy: isMoving ? -Math.abs(stride) * 9 : breath * 0.7,
          torsoRot: isMoving ? stride * 5.2 : Math.sin(time * 2.0) * 2.2,
          headRot: isMoving ? -stride * 3.5 : Math.cos(time * 2.1) * 2.5,
          legsRot: isMoving ? stride * 9 : Math.sin(time * 1.7) * 1.5,
          legsSy: isMoving ? 0.96 + Math.abs(stride) * 0.06 : 1 + breath * 0.004,
          armOffRot: isMoving ? -stride * 18 : Math.sin(time * 2.6) * 5.5,
          armOffDy: isMoving ? Math.abs(stride) * 5 : Math.cos(time * 2.6) * 3,
          armStaffRot: isMoving ? stride * 12 : Math.sin(time * 2.2) * 4.2,
          armStaffDy: Math.sin(time * 2.4) * 3.5,
          armStaffS: 1.02 + Math.sin(time * 3.2) * 0.02,
        },
        time,
      );
    } else if (pose === 'attack') {
      const t = effectProgress;
      const wind = t < 0.35 ? t / 0.35 : 1 - (t - 0.35) / 0.65;
      const hurl = t < 0.35 ? 0 : Math.sin(Math.min(1, (t - 0.35) / 0.45) * Math.PI);
      this.drawHierarchy(
        ctx,
        {
          torsoDx: hurl * 16,
          torsoDy: -wind * 7 + hurl * 5,
          torsoRot: -wind * 9 + hurl * 17,
          headRot: hurl * 8,
          armOffRot: -wind * 48 + hurl * 70,
          armStaffRot: -wind * 16 + hurl * 24,
        },
        time,
      );
    } else if (pose === 'passive') {
      const wave = Math.sin(effectProgress * Math.PI);
      this.drawHierarchy(
        ctx,
        {
          torsoDy: -wave * 10,
          torsoRot: -wave * 5,
          armOffRot: -wave * 34,
          armStaffRot: -wave * 24,
          armStaffS: 1 + wave * 0.08,
        },
        time,
      );
    } else if (pose === 'skill1') {
      // Acid Flask: heavy overhead windup & sidearm throw
      const t = effectProgress;
      const throwP = t < 0.3 ? -(t / 0.3) * 0.6 : Math.sin(Math.min(1, (t - 0.3) / 0.5) * Math.PI);
      this.drawHierarchy(
        ctx,
        {
          torsoDx: throwP * 18,
          torsoRot: throwP * 16,
          headRot: throwP * 8,
          armOffRot: throwP * 72,
          armStaffRot: -throwP * 18,
        },
        time,
      );
    } else if (pose === 'skill2') {
      // Vitality Elixir: tilts head back and raises golden elixir flask to mouth to drink!
      const t = effectProgress;
      const drink = t < 0.25 ? t / 0.25 : t < 0.72 ? 1.0 : Math.max(0, 1 - (t - 0.72) / 0.28);
      this.drawHierarchy(
        ctx,
        {
          torsoDy: -drink * 8,
          torsoRot: -drink * 10,
          headRot: -drink * 18,
          armOffRot: -drink * 112,
          armOffDy: -drink * 24,
          armStaffRot: -drink * 16,
        },
        time,
      );
    } else {
      // skill3: Transmutation Nova — slams boiler staff down & vents steam
      const t = effectProgress;
      const slam = t < 0.34 ? -(t / 0.34) : Math.sin(Math.min(1, (t - 0.34) / 0.5) * Math.PI);
      this.drawHierarchy(
        ctx,
        {
          torsoDy: slam < 0 ? slam * 12 : slam * 18,
          torsoRot: slam * 15,
          headRot: slam * 10,
          legsSy: slam > 0 ? 0.91 : 1,
          armOffRot: slam * 34,
          armStaffRot: slam * 32,
          armStaffDy: slam > 0 ? 14 : -14,
          armStaffS: 1.08,
        },
        time,
      );
    }

    ctx.restore();
    return 77;
  }
}
