import type { SoldierInstance } from '../types';
import type { UnitAnimState } from './AnimationController';

const INK = '#1a1410';

export interface SoldierRenderBounds {
  drawX: number;
  topY: number;
  bottomY: number;
}

/**
 * High-craft 4-head dark-fantasy inked illustration renderer for all allied units:
 * - Paladins (Barracks T4 Crusader & Lv.3 Tank Reinforcement Imperial Templar)
 * - Barbarians (Barracks T4 Horned Twin-Axe Highland Berserker)
 * - Reinforcements (Lv.1/Lv.2 Royal Vanguard Spearman & Lv.3 Emerald Ranger Marksman)
 * - Barracks T1-T3 Kingdom Footmen & Sorcerer Runic Basalt Rock Golems
 */
type UnitSpriteKey = 'paladin' | 'barbarian' | 'golem' | 'magic_student';

const UNIT_SPRITE_PATHS: Record<UnitSpriteKey, string> = {
  paladin: 'assets/units/paladin.png',
  barbarian: 'assets/units/barbarian.png',
  golem: 'assets/units/golem.png',
  magic_student: 'assets/units/magic_student.png',
};

export class SoldierArtRenderer {
  private readonly unitSprites = new Map<UnitSpriteKey, HTMLImageElement>();

  constructor() {
    for (const key of Object.keys(UNIT_SPRITE_PATHS) as UnitSpriteKey[]) {
      const img = new Image();
      img.src = UNIT_SPRITE_PATHS[key];
      this.unitSprites.set(key, img);
    }
  }

  private getUnitSprite(key: UnitSpriteKey): HTMLImageElement | null {
    const img = this.unitSprites.get(key);
    return img && img.complete && img.naturalWidth > 0 ? img : null;
  }

  private drawUnitSprite(
    ctx: CanvasRenderingContext2D,
    img: HTMLImageElement,
    drawSize: number,
    anim: UnitAnimState,
    soldier: SoldierInstance,
    time: number,
  ): void {
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    const breath = 1 + Math.sin(time * 4.2 + soldier.slotIndex * 1.3) * 0.024;
    const swingAngle =
      anim.swingTimer > 0 ? Math.sin(Math.min(1, anim.swingTimer / 0.22) * Math.PI) * 0.16 : 0;

    let skillOffX = 0;
    let skillOffY = 0;
    let skillRot = 0;
    let skillScaleX = 1;
    let skillScaleY = 1;

    if ((soldier.skillAnimTimer ?? 0) > 0 && (soldier.skillAnimDuration ?? 0) > 0) {
      const p = 1 - Math.max(0, Math.min(1, (soldier.skillAnimTimer ?? 0) / (soldier.skillAnimDuration ?? 1)));
      if (soldier.skillAnimKind === 'paladin_heal') {
        // Kneel wind-up -> upward oath leap with chest/weapon raised
        if (p < 0.25) {
          const k = p / 0.25;
          skillOffY = k * 3.5;
          skillScaleX = 1 + k * 0.1;
          skillScaleY = 1 - k * 0.14;
          skillRot = k * 0.08;
        } else {
          const u = (p - 0.25) / 0.75;
          const arc = Math.sin(u * Math.PI);
          skillOffY = -arc * 11;
          skillScaleX = 1 - arc * 0.06;
          skillScaleY = 1 + arc * 0.14;
          skillRot = -arc * 0.16;
        }
      } else if (soldier.skillAnimKind === 'barbarian_cleave') {
        // Upright wind-up & forward lunge while a spinning battle axe orbits around him
        if (p < 0.22) {
          const w = Math.sin((p / 0.22) * (Math.PI * 0.5));
          skillOffX = -w * 3.5;
          skillOffY = w * 2.5;
          skillRot = -w * 0.16;
          skillScaleX = 1 - w * 0.06;
          skillScaleY = 1 + w * 0.06;
        } else {
          const f = Math.sin(((p - 0.22) / 0.78) * Math.PI);
          skillOffX = f * 6.5;
          skillOffY = -f * 5;
          skillRot = f * 0.2;
          skillScaleX = 1 + f * 0.14;
          skillScaleY = 1 - f * 0.08;
        }
      } else if (soldier.skillAnimKind === 'magic_slow') {
        // Staff wind-up lean back -> forward lunge cast thrust
        if (p < 0.35) {
          const w = Math.sin((p / 0.35) * (Math.PI * 0.5));
          skillOffX = -w * 4.5;
          skillOffY = -w * 2;
          skillRot = -w * 0.22;
          skillScaleX = 1 - w * 0.08;
          skillScaleY = 1 + w * 0.08;
        } else {
          const f = Math.sin(((p - 0.35) / 0.65) * Math.PI);
          skillOffX = f * 8;
          skillOffY = -f * 4;
          skillRot = f * 0.26;
          skillScaleX = 1 + f * 0.14;
          skillScaleY = 1 - f * 0.08;
        }
      }
    }

    const isBarbarianCleave =
      soldier.skillAnimKind === 'barbarian_cleave' &&
      (soldier.skillAnimTimer ?? 0) > 0 &&
      (soldier.skillAnimDuration ?? 0) > 0;
    const cleaveP = isBarbarianCleave
      ? 1 - Math.max(0, Math.min(1, (soldier.skillAnimTimer ?? 0) / (soldier.skillAnimDuration ?? 1)))
      : 0;
    const orbitAng = cleaveP * Math.PI * 2;
    const axeBehind = isBarbarianCleave && Math.sin(orbitAng) < 0;

    const drawSpinningAxe = () => {
      if (!isBarbarianCleave) return;
      const axeAlpha = cleaveP < 0.12 ? cleaveP / 0.12 : cleaveP > 0.85 ? (1 - cleaveP) / 0.15 : 1;
      const ax = skillOffX + Math.cos(orbitAng) * 20;
      const ay = -12 + skillOffY + Math.sin(orbitAng) * 10;
      const axeSpin = cleaveP * Math.PI * 8;
      ctx.save();
      ctx.globalAlpha = Math.max(0, Math.min(1, axeAlpha));
      ctx.translate(ax, ay);
      ctx.rotate(axeSpin);
      // Wooden haft (no outline)
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-1.8, -11, 3.6, 22);
      // Curved steel axe blades (no outline)
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.moveTo(1.5, -9);
      ctx.quadraticCurveTo(10, -7, 9, 0);
      ctx.quadraticCurveTo(10, 5, 1.5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(-1.5, -8);
      ctx.quadraticCurveTo(-8, -6, -7.5, -1);
      ctx.quadraticCurveTo(-8, 3, -1.5, 2.5);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    if (axeBehind) {
      drawSpinningAxe();
    }

    ctx.save();
    ctx.translate(skillOffX, 14 + skillOffY);
    ctx.rotate(swingAngle + skillRot);
    ctx.scale(skillScaleX, breath * skillScaleY);
    ctx.drawImage(img, -drawSize * 0.5, -drawSize, drawSize, drawSize);
    ctx.restore();

    if (isBarbarianCleave && !axeBehind) {
      drawSpinningAxe();
    }
    ctx.restore();
  }

  drawSoldier(
    ctx: CanvasRenderingContext2D,
    soldier: SoldierInstance,
    anim: UnitAnimState,
    time: number,
    spriteOnly = false,
  ): SoldierRenderBounds {
    const x = soldier.position.x + anim.lungeX;
    const y = soldier.position.y + anim.lungeY;

    const bob = anim.isMoving
      ? Math.abs(Math.sin(anim.walkPhase)) * (soldier.isGolem ? 2.6 : 3.4)
      : Math.sin(anim.walkPhase) * 0.9;
    const tilt = anim.isMoving ? Math.sin(anim.walkPhase) * (soldier.isGolem ? 0.07 : 0.11) : 0;

    ctx.save();
    ctx.translate(x, y);

    // 1. Class-specific ground aura & crisp drop shadow
    if (!spriteOnly) {
      this.drawGroundBase(ctx, soldier, time);
    }

    // 2. Apply walk bob, tilt, facing flip & elastic squash/stretch
    ctx.save();
    ctx.translate(0, -bob);
    ctx.rotate(tilt);
    ctx.scale((anim.facingLeft ? -1 : 1) * anim.scaleX, anim.scaleY);

    let topOffset = 28;
    let bottomOffset = 14;

    if (soldier.isGolem) {
      const sprite = this.getUnitSprite('golem');
      if (sprite) {
        this.drawUnitSprite(ctx, sprite, 62, anim, soldier, time);
        topOffset = 40;
        bottomOffset = 15;
      } else {
        this.drawRockGolem(ctx, anim, time);
        topOffset = 30;
        bottomOffset = 15;
      }
    } else if (soldier.isPaladin) {
      const sprite = this.getUnitSprite('paladin');
      if (sprite) {
        this.drawUnitSprite(ctx, sprite, 54, anim, soldier, time);
        topOffset = 35;
        bottomOffset = 15;
      } else {
        this.drawPaladin(ctx, soldier, anim, time);
        topOffset = 33;
        bottomOffset = 15;
      }
    } else if (soldier.isBarbarian) {
      const sprite = this.getUnitSprite('barbarian');
      if (sprite) {
        this.drawUnitSprite(ctx, sprite, 54, anim, soldier, time);
        topOffset = 35;
        bottomOffset = 15;
      } else {
        this.drawBarbarian(ctx, anim, time);
        topOffset = 32;
        bottomOffset = 15;
      }
    } else if (soldier.isMagicStudent) {
      const sprite = this.getUnitSprite('magic_student');
      if (sprite) {
        this.drawUnitSprite(ctx, sprite, 52, anim, soldier, time);
        topOffset = 34;
        bottomOffset = 15;
      } else {
        this.drawMilitiaFootman(ctx, anim, time);
        topOffset = 29;
        bottomOffset = 14;
      }
    } else if (soldier.isArcherUnit) {
      this.drawArcherReinforcement(ctx, soldier, anim, time);
      topOffset = 30;
      bottomOffset = 14;
    } else if (soldier.isTemporary) {
      this.drawVanguardReinforcement(ctx, anim, time);
      topOffset = 31;
      bottomOffset = 14;
    } else {
      this.drawMilitiaFootman(ctx, anim, time);
      topOffset = 29;
      bottomOffset = 14;
    }

    ctx.restore();
    ctx.restore();

    return {
      drawX: x,
      topY: y - bob - topOffset,
      bottomY: y + bottomOffset,
    };
  }

  private drawGroundBase(
    ctx: CanvasRenderingContext2D,
    soldier: SoldierInstance,
    time: number,
  ): void {
    const pulse = 0.72 + Math.sin(time * 4.8 + soldier.slotIndex) * 0.28;

    // Subtle class / summon aura beneath feet
    if (soldier.isPaladin) {
      const grad = ctx.createRadialGradient(0, 11, 2, 0, 11, 18);
      grad.addColorStop(
        0,
        soldier.isTemporary
          ? `rgba(254, 240, 138, ${0.42 * pulse})`
          : `rgba(250, 204, 21, ${0.32 * pulse})`,
      );
      grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 11, 18, 8.5, 0, 0, Math.PI * 2);
      ctx.fill();

      if (soldier.isTemporary) {
        ctx.strokeStyle = `rgba(250, 204, 21, ${0.65 * pulse})`;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.ellipse(0, 11, 15, 7, 0, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else if (soldier.isBarbarian) {
      const grad = ctx.createRadialGradient(0, 11, 2, 0, 11, 17);
      grad.addColorStop(0, `rgba(239, 68, 68, ${0.28 * pulse})`);
      grad.addColorStop(1, 'rgba(239, 68, 68, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 11, 17, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (soldier.isMagicStudent) {
      const grad = ctx.createRadialGradient(0, 11, 2, 0, 11, 17);
      grad.addColorStop(0, `rgba(139, 92, 246, ${0.36 * pulse})`);
      grad.addColorStop(1, 'rgba(139, 92, 246, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, 11, 17, 8, 0, 0, Math.PI * 2);
      ctx.fill();
    } else if (soldier.isTemporary) {
      const ringCol = soldier.isArcherUnit
        ? `rgba(74, 222, 128, ${0.55 * pulse})`
        : `rgba(196, 181, 253, ${0.58 * pulse})`;
      ctx.strokeStyle = ringCol;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.ellipse(0, 11, 14, 6.5, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Ground drop shadow
    ctx.fillStyle = 'rgba(10, 16, 8, 0.48)';
    ctx.beginPath();
    ctx.ellipse(
      0,
      soldier.isGolem ? 12 : 12,
      soldier.isGolem ? 19 : soldier.isPaladin || soldier.isBarbarian ? 13.5 : 11.5,
      soldier.isGolem ? 8.5 : 5.8,
      0,
      0,
      Math.PI * 2,
    );
    ctx.fill();
  }

  // =========================================================================
  // 1) PALADIN (성기사 & Lv.3 철벽 성기사단 지원군 — 4-HEAD GOTHIC CRUSADER)
  // =========================================================================
  private drawPaladin(
    ctx: CanvasRenderingContext2D,
    soldier: SoldierInstance,
    anim: UnitAnimState,
    time: number,
  ): void {
    const isImperial = Boolean(soldier.isTemporary);
    const stride = anim.isMoving ? Math.sin(anim.walkPhase) * 4.8 : 0;
    const capeWave = Math.sin(time * 6.5 + soldier.slotIndex) * 2.6;
    const swing =
      anim.swingTimer > 0 ? Math.sin(Math.min(1, anim.swingTimer / 0.22) * Math.PI) : 0;

    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.7;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1. Billowing Legion Cape (Baldur's Crimson-Lined Legion Cape for Barracks Paladin, Royal Amethyst-Gold for Imperial)
    const capeGrad = ctx.createLinearGradient(-13, -15, -6, 12);
    if (isImperial) {
      capeGrad.addColorStop(0, '#6d28d9');
      capeGrad.addColorStop(1, '#3b0764');
    } else {
      capeGrad.addColorStop(0, '#991b1b');
      capeGrad.addColorStop(1, '#450a0a');
    }
    ctx.fillStyle = capeGrad;
    ctx.beginPath();
    ctx.moveTo(-6, -15);
    ctx.bezierCurveTo(-15, -8, -17 + capeWave, 3, -12 + capeWave, 10);
    ctx.quadraticCurveTo(-3, 9, 4, 8);
    ctx.lineTo(4, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Golden hem stripe on cape
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-11 + capeWave * 0.9, 8.5);
    ctx.quadraticCurveTo(-4, 7.8, 2, 7.2);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.7;

    // 2. Back Hand: Baldur-Legion Cobalt & Gold Warhammer (or Radiant Broadsword for Imperial)
    ctx.save();
    ctx.translate(4, -10);
    ctx.rotate(-0.55 + swing * 1.95);
    if (isImperial) {
      ctx.fillStyle = '#eab308';
      ctx.fillRect(-3.5, -1, 7, 2.4);
      ctx.strokeRect(-3.5, -1, 7, 2.4);
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-1.2, 1.4, 2.4, 4.5);
      const bladeGrad = ctx.createLinearGradient(-2.5, -18, 2.5, -1);
      bladeGrad.addColorStop(0, '#fef9c3');
      bladeGrad.addColorStop(0.5, '#f8fafc');
      bladeGrad.addColorStop(1, '#94a3b8');
      ctx.fillStyle = bladeGrad;
      ctx.beginPath();
      ctx.moveTo(-2.3, -1);
      ctx.lineTo(-1.8, -15);
      ctx.lineTo(0, -19);
      ctx.lineTo(1.8, -15);
      ctx.lineTo(2.3, -1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(0, -3);
      ctx.lineTo(0, -14);
      ctx.stroke();
    } else {
      // Wooden & gold-banded warhammer haft
      ctx.fillStyle = '#78350f';
      ctx.fillRect(-1.3, -13, 2.6, 17);
      ctx.strokeRect(-1.3, -13, 2.6, 17);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(-1.6, -5, 3.2, 2.0);
      // Top golden spike
      ctx.beginPath();
      ctx.moveTo(-1.6, -18.5);
      ctx.lineTo(0, -22.5);
      ctx.lineTo(1.6, -18.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Cobalt-blue & steel hammerhead with golden trim
      ctx.fillStyle = '#2563eb';
      ctx.fillRect(-5.6, -18.5, 11.2, 6.2);
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 1.4;
      ctx.strokeRect(-5.6, -18.5, 11.2, 6.2);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      // Steel striking faces
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-6.8, -18.2, 2.2, 5.6);
      ctx.strokeRect(-6.8, -18.2, 2.2, 5.6);
      ctx.fillRect(4.6, -18.2, 2.2, 5.6);
      ctx.strokeRect(4.6, -18.2, 2.2, 5.6);
      // Center sapphire diamond
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(0, -17.2);
      ctx.lineTo(1.8, -15.4);
      ctx.lineTo(0, -13.6);
      ctx.lineTo(-1.8, -15.4);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    // 3. Articulated Armored Greaves & Sabaton Boots (Cobalt-Blue & Gold for Baldur's Legion)
    for (const side of [-1, 1]) {
      const sOff = side === -1 ? stride : -stride;
      const hipX = side * 3.4;
      const footX = hipX + sOff;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5.4;
      ctx.beginPath();
      ctx.moveTo(hipX, 1);
      ctx.lineTo(hipX + sOff * 0.5, 6.5);
      ctx.lineTo(footX, 11.5);
      ctx.stroke();
      ctx.strokeStyle = isImperial ? '#fde047' : '#3b82f6';
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.fillStyle = isImperial ? '#ca8a04' : '#1d4ed8';
      ctx.beginPath();
      ctx.roundRect(footX - 3.2, 9.2, 7.2, 4.2, 1.6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(hipX + sOff * 0.5, 6.2, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // 4. Sculpted Cobalt-Blue & Gold Legion Plate Cuirass + Tabard Skirt
    const armorGrad = ctx.createLinearGradient(-8, -15, 8, 4);
    if (isImperial) {
      armorGrad.addColorStop(0, '#fef9c3');
      armorGrad.addColorStop(0.45, '#eab308');
      armorGrad.addColorStop(1, '#854d0e');
    } else {
      armorGrad.addColorStop(0, '#60a5fa');
      armorGrad.addColorStop(0.48, '#2563eb');
      armorGrad.addColorStop(1, '#1e3a8a');
    }
    ctx.fillStyle = armorGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.7;
    ctx.beginPath();
    ctx.moveTo(-7.8, -14.5);
    ctx.lineTo(7.8, -14.5);
    ctx.lineTo(6.2, 1.5);
    ctx.lineTo(-6.2, 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hanging cobalt-blue tabard flap with golden trim & leather belt
    ctx.fillStyle = isImperial ? '#f8fafc' : '#1d4ed8';
    ctx.strokeStyle = isImperial ? INK : '#eab308';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-4.5, 0.5);
    ctx.lineTo(4.5, 0.5);
    ctx.lineTo(3.8, 7.8);
    ctx.lineTo(0, 9.5);
    ctx.lineTo(-3.8, 7.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.fillStyle = isImperial ? '#facc15' : '#78350f';
    ctx.fillRect(-6.5, -1.5, 13, 2.5);
    ctx.strokeRect(-6.5, -1.5, 13, 2.5);
    if (!isImperial) {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(-1.8, -1.6, 3.6, 2.7);
    }

    // Baldur-style golden chest filigree Y-crest
    ctx.fillStyle = isImperial ? '#fef08a' : '#facc15';
    ctx.fillRect(-1.1, -12.5, 2.2, 9.5);
    ctx.fillRect(-4.6, -11.5, 9.2, 2.2);

    // Layered Cobalt & Gold Shoulder Pauldrons
    for (const sx of [-7.8, 7.4]) {
      ctx.fillStyle = armorGrad;
      ctx.beginPath();
      ctx.ellipse(sx, -12.5, 4.8, 4.0, sx < 0 ? -0.25 : 0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(sx, -12.5, 3.1, Math.PI * 0.85, Math.PI * 2.15);
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.7;
    }

    // 5. Baldur-Style Cobalt & Gold T-Visor Great-Helm (Winged Helm preserved for Imperial)
    if (isImperial) {
      ctx.fillStyle = '#c084fc';
      ctx.beginPath();
      ctx.moveTo(0, -25);
      ctx.bezierCurveTo(-5, -32, -13 + capeWave * 0.4, -29, -10 + capeWave * 0.6, -21);
      ctx.quadraticCurveTo(-4, -23, 0, -22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    const helmGrad = ctx.createRadialGradient(-2, -22, 1.2, 0, -20, 7.2);
    if (isImperial) {
      helmGrad.addColorStop(0, '#fef9c3');
      helmGrad.addColorStop(0.55, '#eab308');
      helmGrad.addColorStop(1, '#854d0e');
    } else {
      helmGrad.addColorStop(0, '#60a5fa');
      helmGrad.addColorStop(0.55, '#2563eb');
      helmGrad.addColorStop(1, '#1e3a8a');
    }
    ctx.fillStyle = helmGrad;
    ctx.beginPath();
    ctx.roundRect(-5.8, -25.5, 11.6, 11, [5.5, 5.5, 3, 3]);
    ctx.fill();
    ctx.stroke();

    // Baldur's iconic golden center ridge & T-visor faceguard
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-1.2, -25.5, 2.4, 5.5);
    ctx.fillRect(-4.6, -21.8, 9.2, 2.2);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-3.6, -20.5, 7.8, 1.9);
    ctx.fillRect(-0.9, -20.5, 2.0, 5.0);

    if (isImperial) {
      ctx.fillStyle = '#fef08a';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(-4.8, -21.5);
      ctx.lineTo(-11.5, -28.5);
      ctx.lineTo(-8.2, -22.8);
      ctx.lineTo(-10.5, -20.5);
      ctx.lineTo(-4.5, -19.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(4.2, -22.5);
      ctx.lineTo(8.5, -28.5);
      ctx.lineTo(5.8, -21.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 6. Front Hand: Baldur-Style Cobalt & Gold Kite Shield with Bold Golden T-Cross Crest
    ctx.save();
    ctx.translate(7.5, -4);
    const shW = isImperial ? 11.5 : 10.6;
    const shH = isImperial ? 16.5 : 15.2;
    const shGrad = ctx.createLinearGradient(-shW / 2, -shH / 2, shW / 2, shH / 2);
    if (isImperial) {
      shGrad.addColorStop(0, '#fef08a');
      shGrad.addColorStop(0.5, '#d97706');
      shGrad.addColorStop(1, '#78350f');
    } else {
      shGrad.addColorStop(0, '#38bdf8');
      shGrad.addColorStop(0.5, '#2563eb');
      shGrad.addColorStop(1, '#1e3a8a');
    }
    ctx.fillStyle = shGrad;
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-shW / 2, -shH / 2);
    ctx.lineTo(shW / 2, -shH / 2);
    ctx.lineTo(shW / 2, shH * 0.12);
    ctx.quadraticCurveTo(shW / 2, shH * 0.48, 0, shH * 0.56);
    ctx.quadraticCurveTo(-shW / 2, shH * 0.48, -shW / 2, shH * 0.12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    // Bold Golden T-Cross Emblem matching Baldur's Shield!
    ctx.fillStyle = isImperial ? '#fef9c3' : '#facc15';
    ctx.fillRect(-1.3, -shH * 0.30, 2.6, shH * 0.64);
    ctx.fillRect(-shW * 0.34, -shH * 0.24, shW * 0.68, 2.4);
    ctx.restore();

    // 7. Radiant Holy Crescent Slash Arc on Attack!
    if (swing > 0.05) {
      ctx.save();
      ctx.strokeStyle = `rgba(250, 204, 21, ${swing * 0.92})`;
      ctx.lineWidth = 4.6;
      ctx.beginPath();
      ctx.arc(4, -10, 21, -Math.PI * 0.65, Math.PI * 0.38);
      ctx.stroke();
      ctx.strokeStyle = `rgba(255, 255, 240, ${swing * 0.95})`;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.arc(4, -10, 20.5, -Math.PI * 0.55, Math.PI * 0.28);
      ctx.stroke();
      ctx.restore();
    }
  }

  // =========================================================================
  // 2) BARBARIAN (야만인 — 4-HEAD HORNED TWIN-AXE HIGHLAND BERSERKER)
  // =========================================================================
  private drawBarbarian(
    ctx: CanvasRenderingContext2D,
    anim: UnitAnimState,
    time: number,
  ): void {
    const stride = anim.isMoving ? Math.sin(anim.walkPhase) * 5.2 : 0;
    const peltWave = Math.sin(time * 7.2) * 2.8;
    const swing =
      anim.swingTimer > 0 ? Math.sin(Math.min(1, anim.swingTimer / 0.22) * Math.PI) : 0;

    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.75;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1. Shaggy Bearskin Fur Cloak & Tattered Crimson Mantle
    ctx.fillStyle = '#573620';
    ctx.beginPath();
    ctx.moveTo(-7, -15);
    ctx.bezierCurveTo(-16, -9, -18 + peltWave, 1, -13 + peltWave, 9);
    ctx.lineTo(-8 + peltWave * 0.6, 6.5);
    ctx.lineTo(-4, 8.5);
    ctx.lineTo(3, 6.5);
    ctx.lineTo(4, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Off-hand Battleaxe (left/back hand, swings counter-phase!)
    ctx.save();
    ctx.translate(-9.5, -9.5);
    ctx.rotate(-0.9 - swing * 1.45);
    this.drawBattleaxe(ctx, 1.0);
    ctx.restore();

    // 3. Muscular Striding Legs & Fur-Cuffed Raider Boots
    for (const side of [-1, 1]) {
      const sOff = side === -1 ? stride : -stride;
      const hipX = side * 3.8;
      const footX = hipX + sOff;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5.6;
      ctx.beginPath();
      ctx.moveTo(hipX, 1);
      ctx.lineTo(hipX + sOff * 0.55, 6.5);
      ctx.lineTo(footX, 11.5);
      ctx.stroke();
      ctx.strokeStyle = '#d69e6c';
      ctx.lineWidth = 2.8;
      ctx.stroke();
      // Fur cuff & dark leather boot
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.fillStyle = '#785032';
      ctx.fillRect(footX - 3.4, 7.2, 6.8, 2.8);
      ctx.strokeRect(footX - 3.4, 7.2, 6.8, 2.8);
      ctx.fillStyle = '#3b2416';
      ctx.beginPath();
      ctx.roundRect(footX - 3.4, 9.5, 7.6, 4.0, 1.6);
      ctx.fill();
      ctx.stroke();
    }

    // 4. Broad Sculpted Muscular Berserker Torso + Tribal War-Paint + Crimson Battle Kilt
    const skinGrad = ctx.createLinearGradient(-9, -15, 9, 2);
    skinGrad.addColorStop(0, '#f3c192');
    skinGrad.addColorStop(0.55, '#d6925e');
    skinGrad.addColorStop(1, '#9a5b32');
    ctx.fillStyle = skinGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.75;
    ctx.beginPath();
    ctx.moveTo(-9, -15);
    ctx.lineTo(9, -15);
    ctx.lineTo(6.8, 1);
    ctx.lineTo(-6.8, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Crimson tribal war-paint streaks on chest
    ctx.strokeStyle = '#dc2626';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-5.5, -11.5);
    ctx.lineTo(-2, -8);
    ctx.moveTo(5.5, -11.5);
    ctx.lineTo(2, -8);
    ctx.stroke();

    // Diagonal studded leather baldric + skull belt buckle
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-7.2, -14.5);
    ctx.lineTo(5.8, -1.5);
    ctx.stroke();
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.2;
    ctx.stroke();

    // Crimson Tartan Battle Kilt + Studded Iron Belt
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.fillStyle = '#b91c1c';
    ctx.beginPath();
    ctx.moveTo(-7, 0);
    ctx.lineTo(7, 0);
    ctx.lineTo(8.5, 7.5);
    ctx.lineTo(-8.5, 7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#44403c';
    ctx.fillRect(-7.4, -2, 14.8, 3.0);
    ctx.strokeRect(-7.4, -2, 14.8, 3.0);
    // Iron skull buckle
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(0, -0.5, 2.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Fur-Trimmed Spiked Shoulder Mantles
    ctx.fillStyle = '#6b4423';
    ctx.beginPath();
    ctx.ellipse(-8.8, -13.2, 4.6, 3.6, -0.25, 0, Math.PI * 2);
    ctx.ellipse(8.5, -13.2, 4.6, 3.6, 0.25, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 5. 4-Head Fierce Viking Berserker Head + Twin Curved Horns + Braided Ginger Beard
    // Face
    ctx.fillStyle = '#ebae7c';
    ctx.beginPath();
    ctx.arc(0.5, -19.5, 5.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Fierce eyes & furrowed brow
    ctx.fillStyle = '#1c1917';
    ctx.fillRect(0.2, -20.5, 1.8, 1.8);
    ctx.fillRect(3.2, -20.5, 1.8, 1.8);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(0.6, -20.2, 1.0, 1.0);
    ctx.fillRect(3.6, -20.2, 1.0, 1.0);

    // Wild Braided Copper-Red Berserker Beard!
    const beardGrad = ctx.createLinearGradient(-4, -18, 4, -9);
    beardGrad.addColorStop(0, '#ea580c');
    beardGrad.addColorStop(1, '#9a3412');
    ctx.fillStyle = beardGrad;
    ctx.beginPath();
    ctx.moveTo(-4.8, -18.5);
    ctx.quadraticCurveTo(-5.5, -12, -1.8, -9.8);
    ctx.lineTo(0.8, -11.5);
    ctx.lineTo(3.2, -9.8);
    ctx.quadraticCurveTo(6.2, -12.5, 5.5, -18.5);
    ctx.quadraticCurveTo(0.8, -16.5, -4.8, -18.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Riveted Iron Viking War-Helm Cap
    const ironGrad = ctx.createRadialGradient(-1, -24, 1, 0, -22, 7);
    ironGrad.addColorStop(0, '#e2e8f0');
    ironGrad.addColorStop(0.55, '#64748b');
    ironGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = ironGrad;
    ctx.beginPath();
    ctx.arc(0.2, -21.5, 6.2, Math.PI * 0.96, Math.PI * 2.04);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Nasal iron guard
    ctx.fillRect(1.5, -22, 1.7, 3.6);

    // Massive Twin Curved Ivory Viking Horns!
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    // Left horn
    ctx.beginPath();
    ctx.moveTo(-4.8, -23);
    ctx.quadraticCurveTo(-11.5, -24.5, -11.8, -31.2);
    ctx.quadraticCurveTo(-8.2, -27.2, -3.2, -25.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Right horn
    ctx.beginPath();
    ctx.moveTo(4.8, -23);
    ctx.quadraticCurveTo(11.5, -24.5, 11.8, -31.2);
    ctx.quadraticCurveTo(8.2, -27.2, 3.2, -25.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 6. Main-Hand Heavy Crescent Battleaxe (front hand, violent overhead chop!)
    ctx.save();
    ctx.translate(9.2, -8.5);
    ctx.rotate(-0.35 + swing * 2.1);
    this.drawBattleaxe(ctx, 1.12);
    ctx.restore();

    // 7. Ferocious Crimson-Gold Berserker Twin Slash Arc!
    if (swing > 0.05) {
      ctx.save();
      ctx.strokeStyle = `rgba(239, 68, 68, ${swing * 0.95})`;
      ctx.lineWidth = 5.2;
      ctx.beginPath();
      ctx.arc(4, -10, 22, -Math.PI * 0.72, Math.PI * 0.44);
      ctx.stroke();
      ctx.strokeStyle = `rgba(254, 240, 138, ${swing * 0.92})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(4, -10, 21, -Math.PI * 0.6, Math.PI * 0.34);
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawBattleaxe(ctx: CanvasRenderingContext2D, scale: number): void {
    ctx.save();
    ctx.scale(scale, scale);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    // Hickory wooden haft
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-1.4, -14, 2.8, 19);
    ctx.strokeRect(-1.4, -14, 2.8, 19);
    // Double-bit curved steel axe blades
    const axGrad = ctx.createLinearGradient(-8, -15, 8, -7);
    axGrad.addColorStop(0, '#f8fafc');
    axGrad.addColorStop(0.5, '#94a3b8');
    axGrad.addColorStop(1, '#334155');
    ctx.fillStyle = axGrad;
    ctx.beginPath();
    ctx.moveTo(-1, -13);
    ctx.quadraticCurveTo(6.5, -16, 8.2, -11);
    ctx.quadraticCurveTo(6.5, -6, -1, -9);
    ctx.quadraticCurveTo(-5.8, -6.8, -6.8, -11);
    ctx.quadraticCurveTo(-5.8, -15.2, -1, -13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Sharp gleaming edge rim
    ctx.strokeStyle = '#fef2f2';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(6.8, -14.2);
    ctx.quadraticCurveTo(8.5, -11, 6.8, -7.8);
    ctx.stroke();
    ctx.restore();
  }

  // =========================================================================
  // 3) ARCHER REINFORCEMENT (Lv.3 궁수 지원군 — 4-HEAD EMERALD RANGER MARKSMAN)
  // =========================================================================
  private drawArcherReinforcement(
    ctx: CanvasRenderingContext2D,
    soldier: SoldierInstance,
    anim: UnitAnimState,
    time: number,
  ): void {
    const stride = anim.isMoving ? Math.sin(anim.walkPhase) * 4.8 : 0;
    const capeWave = Math.sin(time * 7.0 + soldier.slotIndex) * 2.8;
    const release =
      anim.swingTimer > 0 ? Math.sin(Math.min(1, anim.swingTimer / 0.24) * Math.PI) : 0;

    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.65;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1. Back Quiver Packed with Fletched Arrows
    ctx.save();
    ctx.translate(-6.5, -12.5);
    ctx.rotate(-0.35);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-2.6, -4.5, 5.2, 11);
    ctx.strokeRect(-2.6, -4.5, 5.2, 11);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.4;
    for (const fx of [-1.4, 0, 1.4]) {
      ctx.beginPath();
      ctx.moveTo(fx, -4.5);
      ctx.lineTo(fx - 0.8, -9.2);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Flowing Leaf-Hemmed Emerald Ranger Cloak
    const cloakGrad = ctx.createLinearGradient(-13, -14, -4, 10);
    cloakGrad.addColorStop(0, '#16a34a');
    cloakGrad.addColorStop(1, '#064e3b');
    ctx.fillStyle = cloakGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(-4, -14);
    ctx.bezierCurveTo(-13, -8, -16 + capeWave, 2, -11 + capeWave, 9.5);
    ctx.lineTo(-6 + capeWave * 0.6, 7.2);
    ctx.lineTo(-2, 9.2);
    ctx.lineTo(3, 6.5);
    ctx.lineTo(3, -13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3. Agile Striding Ranger Legs & Tall Leather Boots
    for (const side of [-1, 1]) {
      const sOff = side === -1 ? stride : -stride;
      const hipX = side * 3.0;
      const footX = hipX + sOff;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.8;
      ctx.beginPath();
      ctx.moveTo(hipX, 1);
      ctx.lineTo(hipX + sOff * 0.55, 6.5);
      ctx.lineTo(footX, 11.5);
      ctx.stroke();
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.fillStyle = '#5c3416';
      ctx.beginPath();
      ctx.roundRect(footX - 2.8, 8.8, 6.4, 4.4, 1.5);
      ctx.fill();
      ctx.stroke();
    }

    // 4. Sculpted Emerald-and-Leather Ranger Brigandine Tunic
    const tunicGrad = ctx.createLinearGradient(-6, -14, 6, 3);
    tunicGrad.addColorStop(0, '#22c55e');
    tunicGrad.addColorStop(0.55, '#15803d');
    tunicGrad.addColorStop(1, '#064e3b');
    ctx.fillStyle = tunicGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(-6.2, -13.5);
    ctx.lineTo(6.2, -13.5);
    ctx.lineTo(5.2, 2.5);
    ctx.lineTo(0, 6);
    ctx.lineTo(-5.2, 2.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Diagonal leather chest-strap & golden leaf clasp
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.moveTo(-4.8, -13);
    ctx.lineTo(4.5, 0.5);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.beginPath();
    ctx.arc(0, -6.5, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // 5. 4-Head Hooded Marksman Head (Emerald Ranger Cowl + Keen Eyes)
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.55;
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0.8, -19, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Keen emerald eyes
    ctx.fillStyle = '#15803d';
    ctx.fillRect(1.2, -19.8, 1.6, 2.0);
    ctx.fillRect(3.6, -19.8, 1.6, 2.0);

    // Pointed Forest Ranger Hood
    const hoodGrad = ctx.createRadialGradient(-1, -23, 1, 0, -20, 8.5);
    hoodGrad.addColorStop(0, '#4ade80');
    hoodGrad.addColorStop(0.55, '#16a34a');
    hoodGrad.addColorStop(1, '#064e3b');
    ctx.fillStyle = hoodGrad;
    ctx.beginPath();
    ctx.moveTo(6.2, -20.5);
    ctx.quadraticCurveTo(3.5, -27.5, -3.5, -26);
    ctx.bezierCurveTo(-9.5, -24.5, -10.5, -16.5, -5.5, -14.2);
    ctx.quadraticCurveTo(-3.2, -19.2, 0.5, -22.2);
    ctx.quadraticCurveTo(3.8, -22.8, 6.2, -20.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 6. Tall Golden-Wood Recurve Elven Longbow + Dynamic Drawstring & Release Flash!
    const drawPull =
      release > 0
        ? 0
        : Math.max(0, Math.min(1, 1 - soldier.attackCooldown / Math.max(0.2, soldier.attackInterval))) *
          4.8;

    ctx.save();
    ctx.translate(8.2, -8.5);
    // Bowstring
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(-1, -11.5);
    ctx.lineTo(-2.5 - drawPull, 0);
    ctx.lineTo(-1, 11.5);
    ctx.stroke();

    // Graceful S-curve Golden-Wood Recurve Bow
    ctx.strokeStyle = INK;
    ctx.lineWidth = 3.8;
    ctx.beginPath();
    ctx.moveTo(-1, -11.5);
    ctx.bezierCurveTo(6.8, -8.2, 6.8, 8.2, -1, 11.5);
    ctx.stroke();
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.9;
    ctx.stroke();

    // Nocked glowing emerald-tipped arrow
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-2.5 - drawPull, 0);
    ctx.lineTo(10.5 - drawPull * 0.4, 0);
    ctx.stroke();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.moveTo(13.2 - drawPull * 0.4, 0);
    ctx.lineTo(9 - drawPull * 0.4, -2.5);
    ctx.lineTo(9 - drawPull * 0.4, 2.5);
    ctx.closePath();
    ctx.fill();

    // Vivid emerald-white bowstring release flash on shot!
    if (release > 0.05) {
      ctx.strokeStyle = `rgba(134, 239, 172, ${release * 0.95})`;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(4, -7);
      ctx.lineTo(14, 0);
      ctx.lineTo(4, 7);
      ctx.stroke();
    }
    ctx.restore();
  }

  // =========================================================================
  // 4) VANGUARD REINFORCEMENT (Lv.1/Lv.2 왕국 지원군 — 4-HEAD ROYAL SPEARMAN)
  // =========================================================================
  private drawVanguardReinforcement(
    ctx: CanvasRenderingContext2D,
    anim: UnitAnimState,
    time: number,
  ): void {
    const stride = anim.isMoving ? Math.sin(anim.walkPhase) * 4.8 : 0;
    const capeWave = Math.sin(time * 6.8) * 2.6;
    const swing =
      anim.swingTimer > 0 ? Math.sin(Math.min(1, anim.swingTimer / 0.22) * Math.PI) : 0;

    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.65;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // 1. Royal Amethyst-Indigo Vanguard Cape
    const capeGrad = ctx.createLinearGradient(-12, -14, -4, 10);
    capeGrad.addColorStop(0, '#7c3aed');
    capeGrad.addColorStop(1, '#3b0764');
    ctx.fillStyle = capeGrad;
    ctx.beginPath();
    ctx.moveTo(-5, -14);
    ctx.bezierCurveTo(-13, -7, -15 + capeWave, 2, -10 + capeWave, 9.5);
    ctx.quadraticCurveTo(-3, 8.5, 3.5, 7.5);
    ctx.lineTo(3.5, -13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Gleaming Royal Halberd / Partisan Spear (thrusts forward on attack!)
    ctx.save();
    ctx.translate(4.5 + swing * 6.5, -9);
    ctx.rotate(-0.42 + swing * 1.15);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-1.2, -16, 2.4, 25);
    ctx.strokeRect(-1.2, -16, 2.4, 25);
    // Steel spearhead + violet pennant tassel
    ctx.fillStyle = '#c4b5fd';
    ctx.beginPath();
    ctx.moveTo(0, -14);
    ctx.lineTo(-4.5, -11.5);
    ctx.lineTo(-1, -10);
    ctx.closePath();
    ctx.fill();
    const tipGrad = ctx.createLinearGradient(-3, -24, 3, -14);
    tipGrad.addColorStop(0, '#ffffff');
    tipGrad.addColorStop(1, '#94a3b8');
    ctx.fillStyle = tipGrad;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.lineTo(3.2, -15);
    ctx.lineTo(0, -13.5);
    ctx.lineTo(-3.2, -15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 3. Articulated Steel-Greaved Legs
    for (const side of [-1, 1]) {
      const sOff = side === -1 ? stride : -stride;
      const hipX = side * 3.1;
      const footX = hipX + sOff;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 5.0;
      ctx.beginPath();
      ctx.moveTo(hipX, 1);
      ctx.lineTo(hipX + sOff * 0.55, 6.5);
      ctx.lineTo(footX, 11.5);
      ctx.stroke();
      ctx.strokeStyle = '#64748b';
      ctx.lineWidth = 2.3;
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.fillStyle = '#334155';
      ctx.beginPath();
      ctx.roundRect(footX - 3, 9.2, 6.6, 4.0, 1.5);
      ctx.fill();
      ctx.stroke();
    }

    // 4. Sculpted Steel-Plated Royal Violet Brigandine Torso
    const bodyGrad = ctx.createLinearGradient(-7, -14, 7, 3);
    bodyGrad.addColorStop(0, '#e2e8f0');
    bodyGrad.addColorStop(0.5, '#94a3b8');
    bodyGrad.addColorStop(1, '#475569');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.moveTo(-6.8, -14);
    ctx.lineTo(6.8, -14);
    ctx.lineTo(5.6, 1.5);
    ctx.lineTo(-5.6, 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Amethyst royal surcoat tabard & gold belt
    ctx.fillStyle = '#8b5cf6';
    ctx.beginPath();
    ctx.moveTo(-4, -12.5);
    ctx.lineTo(4, -12.5);
    ctx.lineTo(3.4, 7.5);
    ctx.lineTo(0, 9.2);
    ctx.lineTo(-3.4, 7.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-5.8, -1.5, 11.6, 2.2);

    // Steel shoulder pauldrons
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(-7, -12.2, 3.6, 3.0, -0.2, 0, Math.PI * 2);
    ctx.ellipse(6.8, -12.2, 3.6, 3.0, 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 5. 4-Head Royal Sallet Helm + Golden Ridge & Flowing Amethyst Plume
    ctx.fillStyle = '#a78bfa';
    ctx.beginPath();
    ctx.moveTo(-1, -24.5);
    ctx.bezierCurveTo(-6, -30, -13 + capeWave * 0.4, -27, -9 + capeWave * 0.6, -20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const helmGrad = ctx.createRadialGradient(-1.5, -22, 1, 0, -20, 6.8);
    helmGrad.addColorStop(0, '#f8fafc');
    helmGrad.addColorStop(0.55, '#94a3b8');
    helmGrad.addColorStop(1, '#334155');
    ctx.fillStyle = helmGrad;
    ctx.beginPath();
    ctx.arc(0.4, -20, 5.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Visor slit & gold crest stripe
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-1.5, -20.8, 6.8, 2.0);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-1.2, -25.8, 2.8, 4.6);

    // 6. Round Steel-Rimmed Royal Buckler Shield with Silver Star Boss
    ctx.save();
    ctx.translate(6.6, -4.5);
    ctx.fillStyle = '#5b21b6';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.ellipse(0, 0, 5.2, 6.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(0, 0, 2.0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // 7. Crisp Silver-Violet Spear Thrust Slash Arc!
    if (swing > 0.05) {
      ctx.save();
      ctx.strokeStyle = `rgba(196, 181, 253, ${swing * 0.92})`;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.arc(5, -10, 19, -Math.PI * 0.52, Math.PI * 0.34);
      ctx.stroke();
      ctx.restore();
    }
  }

  // =========================================================================
  // 5) BARRACKS T1-T3 KINGDOM FOOTMAN (4-HEAD COBALT INFANTRYMAN)
  // =========================================================================
  private drawMilitiaFootman(
    ctx: CanvasRenderingContext2D,
    anim: UnitAnimState,
    time: number,
  ): void {
    const stride = anim.isMoving ? Math.sin(anim.walkPhase) * 4.5 : 0;
    const capeWave = Math.sin(time * 6.2) * 2.2;
    const swing =
      anim.swingTimer > 0 ? Math.sin(Math.min(1, anim.swingTimer / 0.22) * Math.PI) : 0;

    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.65;
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    // Cobalt cloak
    ctx.fillStyle = '#1e3a8a';
    ctx.beginPath();
    ctx.moveTo(-5, -13.5);
    ctx.quadraticCurveTo(-13 + capeWave, -2, -9 + capeWave, 8.5);
    ctx.lineTo(3, 7.2);
    ctx.lineTo(3, -13);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Shortsword
    ctx.save();
    ctx.translate(4, -9);
    ctx.rotate(-0.48 + swing * 1.85);
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.moveTo(-1.8, -1);
    ctx.lineTo(-1.3, -13);
    ctx.lineTo(0, -16);
    ctx.lineTo(1.3, -13);
    ctx.lineTo(1.8, -1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(-3.2, -1, 6.4, 2);
    ctx.strokeRect(-3.2, -1, 6.4, 2);
    ctx.restore();

    // Striding boots
    for (const side of [-1, 1]) {
      const sOff = side === -1 ? stride : -stride;
      const hipX = side * 3.0;
      const footX = hipX + sOff;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 4.8;
      ctx.beginPath();
      ctx.moveTo(hipX, 1);
      ctx.lineTo(footX, 11.2);
      ctx.stroke();
      ctx.strokeStyle = '#475569';
      ctx.lineWidth = 2.2;
      ctx.stroke();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.fillStyle = '#292524';
      ctx.beginPath();
      ctx.roundRect(footX - 2.8, 9, 6.4, 4, 1.4);
      ctx.fill();
      ctx.stroke();
    }

    // Cobalt tunic & steel breastplate
    const plateGrad = ctx.createLinearGradient(-6, -14, 6, 3);
    plateGrad.addColorStop(0, '#60a5fa');
    plateGrad.addColorStop(0.5, '#2563eb');
    plateGrad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = plateGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.65;
    ctx.beginPath();
    ctx.roundRect(-6.5, -13.5, 13, 15, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(-5.2, -12, 10.4, 7.5);
    ctx.strokeRect(-5.2, -12, 10.4, 7.5);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-6.2, -1.5, 12.4, 2.4);

    // Visored steel helm with cobalt crest
    const helmGrad = ctx.createRadialGradient(-1.5, -21, 1, 0, -19, 6.5);
    helmGrad.addColorStop(0, '#f8fafc');
    helmGrad.addColorStop(0.55, '#94a3b8');
    helmGrad.addColorStop(1, '#334155');
    ctx.fillStyle = helmGrad;
    ctx.beginPath();
    ctx.arc(0.4, -19.5, 5.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(-1.5, -20.2, 6.5, 2.0);
    ctx.fillStyle = '#3b82f6';
    ctx.beginPath();
    ctx.moveTo(-2, -24.5);
    ctx.lineTo(1, -28.5);
    ctx.lineTo(2.5, -24.2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Cobalt & steel heater shield
    ctx.save();
    ctx.translate(6.6, -4.5);
    ctx.fillStyle = '#2563eb';
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-4.4, -6);
    ctx.lineTo(4.4, -6);
    ctx.lineTo(4.4, 1.5);
    ctx.quadraticCurveTo(4.4, 6, 0, 7.2);
    ctx.quadraticCurveTo(-4.4, 6, -4.4, 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.1;
    ctx.stroke();
    ctx.restore();

    if (swing > 0.05) {
      ctx.save();
      ctx.strokeStyle = `rgba(226, 232, 240, ${swing * 0.88})`;
      ctx.lineWidth = 3.4;
      ctx.beginPath();
      ctx.arc(4, -9, 17, -Math.PI * 0.5, Math.PI * 0.35);
      ctx.stroke();
      ctx.restore();
    }
  }

  // =========================================================================
  // 6) RUNIC BASALT ROCK GOLEM (소서러 바위 골렘 — 5등신 비율)
  // =========================================================================
  private drawRockGolem(
    ctx: CanvasRenderingContext2D,
    anim: UnitAnimState,
    time: number,
  ): void {
    const stride = anim.isMoving ? Math.sin(anim.walkPhase) * 4.5 : 0;
    const swing =
      anim.swingTimer > 0 ? Math.sin(Math.min(1, anim.swingTimer / 0.24) * Math.PI) : 0;
    const corePulse = 0.72 + Math.sin(time * 5.2) * 0.28;
    const breathe = Math.sin(time * 3.1) * 0.8;

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.lineJoin = 'round';

    const rockGrad = ctx.createLinearGradient(-15, -45, 15, 4);
    rockGrad.addColorStop(0, '#9ca3af');
    rockGrad.addColorStop(0.5, '#52575e');
    rockGrad.addColorStop(1, '#272a30');

    // 4~5등신: Articulated basalt pillar legs (thigh + shin/foot, y: -17 .. +3)
    for (const side of [-1, 1]) {
      const sOff = side === -1 ? stride : -stride;
      const lx = side * 6.2 + sOff * 0.45;
      // Thigh
      ctx.fillStyle = '#3f444d';
      ctx.beginPath();
      ctx.roundRect(lx - 4.2, -17, 8.4, 9.5, 2.5);
      ctx.fill();
      ctx.stroke();
      // Shin & heavy stone boot
      ctx.fillStyle = '#2d3138';
      ctx.beginPath();
      ctx.roundRect(lx - 4.8, -8.5 + Math.max(0, -sOff * 0.35), 9.6, 11.5, 3);
      ctx.fill();
      ctx.stroke();
      // Glowing magma knee seam
      ctx.fillStyle = `rgba(249, 115, 22, ${corePulse * 0.85})`;
      ctx.fillRect(lx - 2.2, -9.5, 4.4, 2);
    }

    // Back arm (left side, y: -33 .. -12)
    ctx.save();
    ctx.translate(-14.5, -31 + breathe);
    ctx.rotate(-0.08 - stride * 0.04);
    ctx.fillStyle = '#3f444d';
    ctx.beginPath();
    ctx.roundRect(-3.6, 0, 7.2, 11, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rockGrad;
    ctx.beginPath();
    ctx.roundRect(-4.6, 10, 9.2, 11, 3.5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 2~3등신: Chiseled monolithic basalt torso & waist (y: -36 .. -16)
    ctx.save();
    ctx.translate(0, breathe);

    // Narrow stone waist/pelvis
    ctx.fillStyle = '#32363e';
    ctx.beginPath();
    ctx.roundRect(-8.5, -21, 17, 6.5, 2.5);
    ctx.fill();
    ctx.stroke();

    // Broad armored basalt chest
    ctx.fillStyle = rockGrad;
    ctx.beginPath();
    ctx.moveTo(-14, -35);
    ctx.lineTo(14, -35);
    ctx.lineTo(12, -21);
    ctx.lineTo(-12, -21);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Highland moss shoulder pauldrons
    for (const side of [-1, 1]) {
      ctx.fillStyle = '#4d6b28';
      ctx.beginPath();
      ctx.roundRect(side * 10 - 5.5, -37.5, 11, 6.5, 3);
      ctx.fill();
      ctx.stroke();
    }

    // Glowing molten magma rune core on chest
    ctx.strokeStyle = `rgba(249, 115, 22, ${corePulse})`;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(0, -33);
    ctx.lineTo(0, -23);
    ctx.moveTo(-5.5, -28);
    ctx.lineTo(5.5, -28);
    ctx.stroke();
    ctx.fillStyle = `rgba(254, 240, 138, ${corePulse})`;
    ctx.beginPath();
    ctx.arc(0, -28, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // 1등신: Distinct chiseled basalt head & moss brow (y: -46 .. -36, h=10px -> ~5등신)
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.1;
    ctx.fillStyle = rockGrad;
    ctx.beginPath();
    ctx.moveTo(-6.5, -45);
    ctx.lineTo(6.5, -45);
    ctx.lineTo(7.5, -36.5);
    ctx.lineTo(-7.5, -36.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mossy crown ridge on head
    ctx.fillStyle = '#4d6b28';
    ctx.beginPath();
    ctx.roundRect(-7, -47, 14, 4, 2);
    ctx.fill();
    ctx.stroke();

    // Glowing molten eyes
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-4.8, -42, 3.4, 2.4);
    ctx.fillRect(1.4, -42, 3.4, 2.4);

    // Front arm & massive boulder fist (slams powerfully on swing!)
    ctx.save();
    ctx.translate(14.5, -31);
    ctx.rotate(-swing * 0.95 + stride * 0.04);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.fillStyle = '#454a54';
    ctx.beginPath();
    ctx.roundRect(-3.6, 0, 7.2, 11, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = rockGrad;
    ctx.beginPath();
    ctx.roundRect(-5, 10, 10, 11.5, 3.5);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }
}
