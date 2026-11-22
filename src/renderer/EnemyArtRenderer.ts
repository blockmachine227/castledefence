import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';

const INK = '#1a1410';

/**
 * High-craft procedural 2D vector monster & giant boss renderer.
 * Every enemy visually communicates its armor/magic-resist/speed/air role at a glance,
 * with directional flipping, walk/wing/float/attack animations, boss skill wind-ups,
 * pure white Hit Flash, and polygonal/particle visual status overlays.
 */
export class EnemyArtRenderer {
  drawEnemy(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    anim: UnitAnimState,
    time: number,
  ): { drawX: number; bodyCenterY: number; topY: number; bottomY: number } {
    const x = enemy.position.x + anim.knockX;
    const y = enemy.position.y + anim.knockY;

    const isFrozen = enemy.statusEffects.some((s) => s.type === 'freeze');
    const isStunned = enemy.statusEffects.some((s) => s.type === 'stun');
    const isPoisoned = enemy.statusEffects.some((s) => s.type === 'poison');
    const isBurning = enemy.statusEffects.some((s) => s.type === 'burn');
    const isRooted = enemy.statusEffects.some((s) => s.type === 'root');
    const flash = enemy.hitFlashTimer > 0;
    const immobile = isFrozen || isStunned;

    // Distinct vertical altitude & walk physics per monster class
    const isFloatingMage =
      enemy.archetype === 'magic_resist' || enemy.configId === 'abyssal_archmage';
    const isWyvern = enemy.isFlying;
    const isRusher = enemy.archetype === 'rusher';
    const isBoss = enemy.archetype === 'boss';

    let altitude = 0;
    let walkBob = 0;
    let tilt = 0;

    if (isWyvern) {
      altitude = 44 + (immobile ? 0 : Math.sin(time * 7.5 + enemy.distanceTraveled * 0.05) * 4.5);
      tilt = immobile ? 0 : Math.sin(time * 6) * 0.07;
    } else if (isFloatingMage) {
      altitude =
        (enemy.configId === 'abyssal_archmage' ? 14 : 9) +
        (immobile ? 0 : Math.sin(time * 4.2 + enemy.distanceTraveled * 0.04) * 3.5);
      tilt = immobile ? 0 : Math.sin(time * 3) * 0.05;
    } else if (!immobile && !enemy.blockedById && enemy.bossSkillWindup <= 0) {
      const freqMult = isRusher ? 2.1 : isBoss ? 0.65 : 1.0;
      const phase = anim.walkPhase * freqMult;
      walkBob = Math.abs(Math.sin(phase)) * (isRusher ? 5.2 : isBoss ? 3.2 : 3.8);
      tilt = Math.sin(phase) * (isRusher ? 0.2 : isBoss ? 0.07 : 0.14);
    }

    const r = enemy.radius;
    const bodyY = y - altitude - walkBob;

    ctx.save();

    // 1. Ground Drop Shadow (separated vertically for Wyvern & floating Lich/Weaver!)
    const shadowW = isBoss ? r * 1.35 : isWyvern ? r * 0.95 : r * 0.98;
    const shadowH = isBoss ? r * 0.62 : isWyvern ? r * 0.42 : r * 0.48;
    ctx.fillStyle = isWyvern ? 'rgba(0, 0, 0, 0.26)' : 'rgba(14, 24, 6, 0.46)';
    ctx.beginPath();
    ctx.ellipse(x, y + (isWyvern ? 6 : r * 0.55), shadowW, shadowH, 0, 0, Math.PI * 2);
    ctx.fill();

    // Root vines clutching ground beneath feet
    if (isRooted) {
      ctx.save();
      ctx.strokeStyle = '#15803d';
      ctx.lineWidth = 3.2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      ctx.ellipse(x, y + 4, r + 6, (r + 6) * 0.55, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 2. Transform Monster Body (Altitude + Bob + Tilt + Directional Flip + Elastic Squash/Stretch)
    ctx.save();
    ctx.translate(x, bodyY);
    ctx.rotate(tilt);
    ctx.scale((anim.facingLeft ? -1 : 1) * anim.scaleX, anim.scaleY);

    if (enemy.configId === 'iron_overlord') {
      this.drawIronOverlord(ctx, enemy, time, flash, isFrozen);
    } else if (enemy.configId === 'abyssal_archmage') {
      this.drawAbyssalArchmage(ctx, enemy, time, flash, isFrozen);
    } else if (enemy.archetype === 'normal') {
      this.drawGoblinGrunt(ctx, enemy, anim, time, flash, isFrozen);
    } else if (enemy.archetype === 'armored') {
      this.drawArmoredKnight(ctx, enemy, anim, flash, isFrozen);
    } else if (enemy.archetype === 'magic_resist') {
      this.drawMagicWeaver(ctx, time, flash, isFrozen);
    } else if (enemy.archetype === 'flying') {
      this.drawFlyingWyvern(ctx, enemy, time, flash, isFrozen, immobile);
    } else {
      this.drawBombRusher(ctx, anim, time, flash, isFrozen);
    }

    ctx.restore();

    // 3. Visual Status Effect Overlays (drawn un-flipped on top of enemy!)
    const visualHeight = isBoss ? 48 : isWyvern ? 18 : 19;
    const topY = bodyY - visualHeight;
    const bottomY = bodyY + (isBoss ? 24 : r + 4);

    if (isFrozen) {
      this.drawFrozenCrystalOverlay(ctx, x, bodyY - (isBoss ? 10 : 2), isBoss ? 34 : r + 6);
    }
    if (isBurning) {
      this.drawBurnFlameOverlay(ctx, x, bodyY, isBoss ? 22 : r * 0.9, time);
    }
    if (isPoisoned) {
      this.drawPoisonBubblesOverlay(ctx, x, topY + 2, isBoss ? 18 : 11, time);
    }
    if (isStunned) {
      this.drawStunStarsOverlay(ctx, x, topY - 4, isBoss ? 20 : 12, time);
    }

    ctx.restore();

    return { drawX: x, bodyCenterY: bodyY, topY, bottomY };
  }

  // =========================================================================
  // 1) GRUNT (GOBLIN WARRIOR)
  // =========================================================================
  private drawGoblinGrunt(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    anim: UnitAnimState,
    _time: number,
    flash: boolean,
    isFrozen: boolean,
  ): void {
    const c = (col: string) => (flash ? '#ffffff' : isFrozen ? '#38bdf8' : col);
    const swing =
      enemy.attackSwingTimer > 0
        ? Math.sin((enemy.attackSwingTimer / 0.25) * Math.PI) * 1.3
        : 0;
    const legSwing = anim.isMoving ? Math.sin(anim.walkPhase) * 4 : 0;

    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 1.8;

    // Waddling little legs
    ctx.fillStyle = c('#4d7c0f');
    ctx.beginPath();
    ctx.ellipse(-4 + legSwing, 8, 3.5, 4.2, 0, 0, Math.PI * 2);
    ctx.ellipse(4 - legSwing, 8, 3.5, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Tattered Leather Vest Torso
    const vestGrad = ctx.createLinearGradient(-8, -5, 8, 8);
    vestGrad.addColorStop(0, c('#92400e'));
    vestGrad.addColorStop(1, c('#451a03'));
    ctx.fillStyle = vestGrad;
    ctx.beginPath();
    ctx.roundRect(-8, -4, 16, 12, 4);
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      ctx.fillStyle = '#ca8a04';
      ctx.fillRect(-8, 3, 16, 2.5);
    }

    // Long Pointed Goblin Ears
    ctx.fillStyle = c('#65a30d');
    ctx.beginPath();
    ctx.moveTo(-6, -11);
    ctx.lineTo(-17, -15);
    ctx.lineTo(-7, -7);
    ctx.closePath();
    ctx.moveTo(6, -11);
    ctx.lineTo(15, -14);
    ctx.lineTo(7, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // SD Goblin Head
    const headGrad = ctx.createRadialGradient(-2, -13, 2, 0, -10, 10);
    headGrad.addColorStop(0, c('#a3e635'));
    headGrad.addColorStop(1, c('#4d7c0f'));
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(0, -10, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      // Mischievous yellow eyes & toothy grin
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(0, -12, 2.6, 2.4);
      ctx.fillRect(4.2, -12, 2.6, 2.4);
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(1, -7.5, 5, 1.5);
    }

    // Right Hand: Spiked Wooden Club!
    ctx.save();
    ctx.translate(8, 0);
    ctx.rotate(-0.45 + swing);
    ctx.fillStyle = c('#78350f');
    ctx.beginPath();
    ctx.moveTo(-1.5, 4);
    ctx.lineTo(-3.5, -12);
    ctx.lineTo(3.5, -12);
    ctx.lineTo(1.5, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Metal spikes on club
    if (!flash) {
      ctx.fillStyle = '#cbd5e1';
      ctx.fillRect(-5, -10, 2.5, 2);
      ctx.fillRect(2.5, -8, 2.5, 2);
      ctx.fillRect(-5, -5, 2.5, 2);
    }
    ctx.restore();
  }

  // =========================================================================
  // 2) ARMORED KNIGHT (DARK KNIGHT — HIGH PHYSICAL ARMOR)
  // =========================================================================
  private drawArmoredKnight(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    anim: UnitAnimState,
    flash: boolean,
    isFrozen: boolean,
  ): void {
    const c = (col: string) => (flash ? '#ffffff' : isFrozen ? '#38bdf8' : col);
    const swing =
      enemy.attackSwingTimer > 0
        ? Math.sin((enemy.attackSwingTimer / 0.25) * Math.PI) * 1.15
        : 0;
    const step = anim.isMoving ? Math.sin(anim.walkPhase) * 3 : 0;

    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 2;

    // Heavy Iron Greaves (Boots)
    ctx.fillStyle = c('#334155');
    ctx.fillRect(-8 + step, 6, 6, 6);
    ctx.strokeRect(-8 + step, 6, 6, 6);
    ctx.fillRect(2 - step, 6, 6, 6);
    ctx.strokeRect(2 - step, 6, 6, 6);

    // Metallic Steel Plate Armor Body (Gleaming Specular Highlight Gradient!)
    const steelGrad = ctx.createLinearGradient(-12, -10, 12, 10);
    steelGrad.addColorStop(0, c('#f1f5f9'));
    steelGrad.addColorStop(0.35, c('#94a3b8'));
    steelGrad.addColorStop(0.7, c('#475569'));
    steelGrad.addColorStop(1, c('#1e293b'));
    ctx.fillStyle = steelGrad;
    ctx.beginPath();
    ctx.roundRect(-12, -8, 24, 17, 5);
    ctx.fill();
    ctx.stroke();

    // Heavy Spiked Shoulder Pauldrons
    ctx.fillStyle = steelGrad;
    ctx.beginPath();
    ctx.arc(-11, -6, 6, 0, Math.PI * 2);
    ctx.arc(11, -6, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Full-Plate Horned Dark Helm
    ctx.fillStyle = steelGrad;
    ctx.beginPath();
    ctx.roundRect(-9.5, -22, 19, 16, 6);
    ctx.fill();
    ctx.stroke();

    // Steel Horns
    ctx.fillStyle = c('#cbd5e1');
    ctx.beginPath();
    ctx.moveTo(-8, -20);
    ctx.lineTo(-14, -27);
    ctx.lineTo(-4, -21);
    ctx.closePath();
    ctx.moveTo(8, -20);
    ctx.lineTo(14, -27);
    ctx.lineTo(4, -21);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      // Dark Visor Slit with Glowing Crimson Eyes!
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-6, -15, 13, 4);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-2, -14, 3, 2);
      ctx.fillRect(3.5, -14, 3, 2);
    }

    // Right Hand: Heavy Steel Greatsword
    ctx.save();
    ctx.translate(-12, 0);
    ctx.rotate(-0.55 - swing);
    const bladeGrad = ctx.createLinearGradient(-3, -22, 3, 0);
    bladeGrad.addColorStop(0, c('#f8fafc'));
    bladeGrad.addColorStop(1, c('#64748b'));
    ctx.fillStyle = bladeGrad;
    ctx.beginPath();
    ctx.moveTo(-3, 0);
    ctx.lineTo(-2.5, -19);
    ctx.lineTo(0, -24);
    ctx.lineTo(2.5, -19);
    ctx.lineTo(3, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c('#f59e0b');
    ctx.fillRect(-6, -1, 12, 3);
    ctx.restore();

    // Left Hand: Massive Riveted Iron Tower Shield!
    const shGrad = ctx.createLinearGradient(5, -11, 19, 12);
    shGrad.addColorStop(0, c('#e2e8f0'));
    shGrad.addColorStop(0.5, c('#64748b'));
    shGrad.addColorStop(1, c('#1e293b'));
    ctx.fillStyle = shGrad;
    ctx.beginPath();
    ctx.roundRect(5, -10, 13, 21, 3);
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(7.5, -7.5, 8, 16);
    }
  }

  // =========================================================================
  // 3) MAGIC WEAVER (ARCANE SHAMAN — HIGH MAGIC RESISTANCE)
  // =========================================================================
  private drawMagicWeaver(
    ctx: CanvasRenderingContext2D,
    time: number,
    flash: boolean,
    isFrozen: boolean,
  ): void {
    const c = (col: string) => (flash ? '#ffffff' : isFrozen ? '#38bdf8' : col);
    const hemWave = Math.sin(time * 5.5) * 2.5;

    // Orbiting Translucent Purple Magic Barrier Ring (Signals High Magic Resist!)
    if (!flash) {
      ctx.save();
      ctx.scale(1, 0.55);
      ctx.rotate(time * 2.2);
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.8)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 21, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      // 3 glowing orbiting arcane rune orbs
      ctx.fillStyle = '#e879f9';
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI * 2) / 3;
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 21, Math.sin(a) * 21, 3, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 1.9;

    // Floating Indigo & Purple Mystic Robe (Bezier flowing hem)
    const robeGrad = ctx.createLinearGradient(-10, -14, 10, 12);
    robeGrad.addColorStop(0, c('#7c3aed'));
    robeGrad.addColorStop(0.55, c('#4c1d95'));
    robeGrad.addColorStop(1, c('#1e1b4b'));
    ctx.fillStyle = robeGrad;
    ctx.beginPath();
    ctx.moveTo(-7, -10);
    ctx.bezierCurveTo(-12, -2, -13 + hemWave, 8, -9 + hemWave, 13);
    ctx.quadraticCurveTo(0, 9, 9 + hemWave * 0.6, 13);
    ctx.bezierCurveTo(12, 6, 11, -3, 7, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Mysterious Deep Pointed Hood
    ctx.fillStyle = c('#5b21b6');
    ctx.beginPath();
    ctx.moveTo(-10, -9);
    ctx.quadraticCurveTo(-8, -24, 1, -24);
    ctx.quadraticCurveTo(10, -21, 10, -9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Deep Shadowed Face + Glowing Twin Arcane Eyes!
    if (!flash) {
      ctx.fillStyle = '#090414';
      ctx.beginPath();
      ctx.ellipse(2, -14, 6.2, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f0abfc';
      ctx.beginPath();
      ctx.arc(0.5, -14.5, 1.8, 0, Math.PI * 2);
      ctx.arc(5, -14.5, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Floating Rune Staff
    ctx.save();
    ctx.translate(12, -4 + Math.sin(time * 5) * 2);
    ctx.strokeStyle = c('#a855f7');
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(0, 10);
    ctx.lineTo(0, -10);
    ctx.stroke();
    ctx.fillStyle = c('#f0abfc');
    ctx.beginPath();
    ctx.arc(0, -12, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // =========================================================================
  // 4) FLYING WYVERN (DRAGON-WINGED AERIAL BEAST)
  // =========================================================================
  private drawFlyingWyvern(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    time: number,
    flash: boolean,
    isFrozen: boolean,
    immobile: boolean,
  ): void {
    const c = (col: string) => (flash ? '#ffffff' : isFrozen ? '#38bdf8' : col);
    const flap = immobile ? 0 : Math.sin(time * 16 + enemy.distanceTraveled * 0.08);
    const wingY = flap * 14;

    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 1.9;

    // 1. Back Bat Wing (darker crimson membrane)
    ctx.fillStyle = c('#7f1d1d');
    ctx.beginPath();
    ctx.moveTo(-2, -2);
    ctx.quadraticCurveTo(-14, -18 - wingY * 0.7, -23, -8 - wingY);
    ctx.quadraticCurveTo(-14, -2 - wingY * 0.4, -8, 2);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Long Whipping Dragon Tail (Bezier)
    const tailWag = immobile ? 0 : Math.sin(time * 10) * 5;
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-7, 2);
    ctx.bezierCurveTo(-16, 4, -22, 2 + tailWag, -27, -2 + tailWag);
    ctx.stroke();
    ctx.strokeStyle = c('#b91c1c');
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // 3. Sleek Scaled Red-Brown Wyvern Body
    const bodyGrad = ctx.createLinearGradient(-10, -6, 12, 6);
    bodyGrad.addColorStop(0, c('#dc2626'));
    bodyGrad.addColorStop(1, c('#7c2d12'));
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 12, 6.5, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4. Horned Dragon Head & Snout
    ctx.fillStyle = c('#dc2626');
    ctx.beginPath();
    ctx.moveTo(8, -4);
    ctx.lineTo(19, -2);
    ctx.lineTo(16, 4);
    ctx.lineTo(7, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Sharp dragon horns
    ctx.fillStyle = c('#fef3c7');
    ctx.beginPath();
    ctx.moveTo(9, -4);
    ctx.lineTo(4, -11);
    ctx.lineTo(12, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      ctx.fillStyle = '#fde047';
      ctx.fillRect(13, -2, 2.5, 2);
    }

    // 5. Large Foreground Bat Wing (Dynamic Sin Flap!)
    const wingGrad = ctx.createLinearGradient(0, -18, 0, 8);
    wingGrad.addColorStop(0, c('#ef4444'));
    wingGrad.addColorStop(1, c('#7f1d1d'));
    ctx.fillStyle = wingGrad;
    ctx.beginPath();
    ctx.moveTo(2, -1);
    ctx.quadraticCurveTo(-8, -22 + wingY * 0.6, -21, -12 + wingY);
    ctx.quadraticCurveTo(-13, -4 + wingY * 0.5, -14, 3 + wingY * 0.4);
    ctx.quadraticCurveTo(-6, 0, 4, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // =========================================================================
  // 5) BOMB RUSHER (CRAZED GOBLIN FANATIC WITH SIZZLING BOMB!)
  // =========================================================================
  private drawBombRusher(
    ctx: CanvasRenderingContext2D,
    anim: UnitAnimState,
    time: number,
    flash: boolean,
    isFrozen: boolean,
  ): void {
    const c = (col: string) => (flash ? '#ffffff' : isFrozen ? '#38bdf8' : col);
    const legSpin = anim.isMoving ? Math.sin(anim.walkPhase * 2.2) * 6 : 0;

    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 1.8;

    // Rapidly churning little sprint legs
    ctx.fillStyle = c('#4d7c0f');
    ctx.beginPath();
    ctx.ellipse(-4 + legSpin, 7, 3.5, 4, 0.3, 0, Math.PI * 2);
    ctx.ellipse(4 - legSpin, 7, 3.5, 4, -0.3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Small agile goblin torso
    ctx.fillStyle = c('#7f1d1d');
    ctx.beginPath();
    ctx.roundRect(-7, -3, 14, 10, 3);
    ctx.fill();
    ctx.stroke();

    // Crazed Goblin Head + Red Fanatic Bandana!
    ctx.fillStyle = c('#65a30d');
    ctx.beginPath();
    ctx.arc(1, -8, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Red bandana & fluttering tail
    ctx.fillStyle = c('#ef4444');
    ctx.fillRect(-6, -12, 14, 3.5);
    ctx.strokeRect(-6, -12, 14, 3.5);
    ctx.beginPath();
    ctx.moveTo(-6, -10);
    ctx.lineTo(-14, -7 + Math.sin(time * 18) * 3);
    ctx.lineTo(-6, -8);
    ctx.closePath();
    ctx.fill();

    if (!flash) {
      // Wide manic eyes
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(2, -8, 2.2, 0, Math.PI * 2);
      ctx.arc(6, -8, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(2, -8.5, 1.2, 1.2);
      ctx.fillRect(6, -8.5, 1.2, 1.2);
    }

    // Giant Black Iron Bomb Hoisted Overhead with Live Sparkling Fuse!
    const bombGrad = ctx.createRadialGradient(-3, -24, 2, 0, -21, 10);
    bombGrad.addColorStop(0, c('#52525b'));
    bombGrad.addColorStop(0.55, c('#18181b'));
    bombGrad.addColorStop(1, c('#09090b'));
    ctx.fillStyle = bombGrad;
    ctx.beginPath();
    ctx.arc(0, -21, 8.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Bomb fuse cap & burning wick
    ctx.fillStyle = c('#71717a');
    ctx.fillRect(-3, -31, 6, 3);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -31);
    ctx.quadraticCurveTo(5, -36, 9, -34);
    ctx.stroke();

    // Live crackling orange-yellow fuse spark!
    if (!flash) {
      const spR = 3.5 + Math.sin(time * 36) * 1.8;
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.arc(9, -34, spR + 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(9, -34, spR * 0.65, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // =========================================================================
  // 6) 10-WAVE BOSS — IRON OVERLORD (GIANT BLACK & GOLD JUGGERNAUT!)
  // =========================================================================
  private drawIronOverlord(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    time: number,
    flash: boolean,
    isFrozen: boolean,
  ): void {
    const c = (col: string) => (flash ? '#ffffff' : isFrozen ? '#38bdf8' : col);
    const capeWave = Math.sin(time * 5) * 5;
    const isWindingUp = enemy.bossSkillWindup > 0;
    const windRatio = isWindingUp
      ? 1 - enemy.bossSkillWindup / Math.max(0.1, enemy.bossSkillMaxWindup)
      : 0;

    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 2.6;

    // 1. Massive Billowing Crimson Overlord Cape (Bezier)
    const capeGrad = ctx.createLinearGradient(-28, -26, -20, 22);
    capeGrad.addColorStop(0, c('#b91c1c'));
    capeGrad.addColorStop(1, c('#450a0a'));
    ctx.fillStyle = capeGrad;
    ctx.beginPath();
    ctx.moveTo(-16, -24);
    ctx.bezierCurveTo(-34, -8, -38 + capeWave, 10, -28 + capeWave * 1.2, 22);
    ctx.quadraticCurveTo(0, 18, 22, 20);
    ctx.lineTo(16, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Massive Armored Pillar Legs
    ctx.fillStyle = c('#1e293b');
    ctx.fillRect(-16, 10, 12, 13);
    ctx.strokeRect(-16, 10, 12, 13);
    ctx.fillRect(4, 10, 12, 13);
    ctx.strokeRect(4, 10, 12, 13);

    // 3. Towering Black & Gold Plate Armor Torso
    const armorGrad = ctx.createLinearGradient(-24, -26, 24, 14);
    armorGrad.addColorStop(0, c('#475569'));
    armorGrad.addColorStop(0.45, c('#1e293b'));
    armorGrad.addColorStop(1, c('#09090b'));
    ctx.fillStyle = armorGrad;
    ctx.beginPath();
    ctx.roundRect(-23, -24, 46, 36, 9);
    ctx.fill();
    ctx.stroke();

    // Ornate Gold Trim & Glowing Furnace Chest Core
    if (!flash) {
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 2.8;
      ctx.strokeRect(-19, -20, 38, 28);
      ctx.fillStyle = '#f97316';
      ctx.beginPath();
      ctx.moveTo(0, -14);
      ctx.lineTo(7, -6);
      ctx.lineTo(0, 2);
      ctx.lineTo(-7, -6);
      ctx.closePath();
      ctx.fill();
    }

    // 4. Giant Horned Shoulder Pauldrons!
    for (const dir of [-1, 1]) {
      ctx.fillStyle = armorGrad;
      ctx.strokeStyle = flash ? '#ffffff' : INK;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(dir * 23, -17, 11.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Curved gold-steel Pauldron Horn
      ctx.fillStyle = c('#facc15');
      ctx.beginPath();
      ctx.moveTo(dir * 24, -24);
      ctx.quadraticCurveTo(dir * 38, -32, dir * 32, -41);
      ctx.quadraticCurveTo(dir * 30, -30, dir * 18, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 5. Dread Iron Helmet + Jagged Steel & Gold Crown!
    ctx.fillStyle = armorGrad;
    ctx.beginPath();
    ctx.roundRect(-14, -44, 28, 22, 6);
    ctx.fill();
    ctx.stroke();

    // Jagged Steel & Gold Crown atop helm
    ctx.fillStyle = c('#facc15');
    ctx.beginPath();
    ctx.moveTo(-14, -41);
    ctx.lineTo(-17, -55);
    ctx.lineTo(-7, -46);
    ctx.lineTo(0, -58);
    ctx.lineTo(7, -46);
    ctx.lineTo(17, -55);
    ctx.lineTo(14, -41);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-10, -34, 20, 5.5);
      ctx.fillStyle = isWindingUp ? '#fef08a' : '#ef4444';
      ctx.fillRect(-7, -33, 5, 3);
      ctx.fillRect(2, -33, 5, 3);
    }

    // 6. Colossal Two-Handed Runic Greatsword (Lifts High Overhead During Quake Slam Wind-Up!)
    const attackSwing =
      enemy.attackSwingTimer > 0
        ? Math.sin((enemy.attackSwingTimer / 0.25) * Math.PI) * 1.1
        : 0;
    const swordRot = isWindingUp
      ? -1.45 - Math.sin(windRatio * Math.PI * 0.5) * 0.85
      : 0.25 + attackSwing;

    ctx.save();
    ctx.translate(22, isWindingUp ? -24 : -6);
    ctx.rotate(swordRot);

    if (isWindingUp && !flash) {
      // Glowing charge aura around lifted greatsword!
      ctx.fillStyle = 'rgba(239, 68, 68, 0.45)';
      ctx.beginPath();
      ctx.arc(0, -24, 24, 0, Math.PI * 2);
      ctx.fill();
    }

    // Broad dark iron blade with glowing fiery runes
    const swGrad = ctx.createLinearGradient(-7, -46, 7, 0);
    swGrad.addColorStop(0, c('#f8fafc'));
    swGrad.addColorStop(0.45, c('#64748b'));
    swGrad.addColorStop(1, c('#1e293b'));
    ctx.fillStyle = swGrad;
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-6, 0);
    ctx.lineTo(-7, -38);
    ctx.lineTo(0, -50);
    ctx.lineTo(7, -38);
    ctx.lineTo(6, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      ctx.strokeStyle = isWindingUp ? '#fef08a' : '#f97316';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(0, -6);
      ctx.lineTo(0, -38);
      ctx.stroke();
    }

    // Golden Crossguard & Pommel
    ctx.fillStyle = c('#eab308');
    ctx.fillRect(-13, -3, 26, 6);
    ctx.strokeRect(-13, -3, 26, 6);
    ctx.restore();
  }

  // =========================================================================
  // 7) 20-WAVE BOSS — ABYSSAL ARCHMAGE (FLOATING LICH EMPEROR!)
  // =========================================================================
  private drawAbyssalArchmage(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    time: number,
    flash: boolean,
    isFrozen: boolean,
  ): void {
    const c = (col: string) => (flash ? '#ffffff' : isFrozen ? '#38bdf8' : col);
    const isChanneling = enemy.bossSkillWindup > 0;
    const robeWave = Math.sin(time * 4.5) * 4;

    // 1. Giant Rotating Dark Arcane Halo Ring Behind Back!
    if (!flash) {
      ctx.save();
      ctx.translate(0, -18);
      ctx.rotate(time * (isChanneling ? 4.5 : 1.3));
      const haloGrad = ctx.createRadialGradient(0, 0, 14, 0, 0, 42);
      haloGrad.addColorStop(0, 'rgba(168, 85, 247, 0.35)');
      haloGrad.addColorStop(0.7, 'rgba(192, 38, 211, 0.16)');
      haloGrad.addColorStop(1, 'rgba(192, 38, 211, 0)');
      ctx.fillStyle = haloGrad;
      ctx.beginPath();
      ctx.arc(0, 0, 42, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = isChanneling ? '#f0abfc' : 'rgba(216, 180, 254, 0.85)';
      ctx.lineWidth = 2.6;
      ctx.setLineDash([10, 6]);
      ctx.beginPath();
      ctx.arc(0, 0, 34, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // 8 radial dark arcane spikes around halo
      ctx.strokeStyle = '#a855f7';
      ctx.lineWidth = 2;
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI * 2) / 8;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * 28, Math.sin(a) * 28);
        ctx.lineTo(Math.cos(a) * 39, Math.sin(a) * 39);
        ctx.stroke();
      }
      ctx.restore();

      // Inward-sucking purple energy streams while channeling Heal & Summon!
      if (isChanneling) {
        ctx.save();
        for (let i = 0; i < 6; i++) {
          const a = time * 4 + (i * Math.PI * 2) / 6;
          const distR = 52 - ((time * 90 + i * 11) % 36);
          ctx.strokeStyle = '#f0abfc';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * distR, -16 + Math.sin(a) * distR);
          ctx.lineTo(Math.cos(a) * (distR - 14), -16 + Math.sin(a) * (distR - 14));
          ctx.stroke();
        }
        ctx.restore();
      }
    }

    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 2.4;

    // 2. Regal Purple & Gold Imperial Lich Robes
    const robeGrad = ctx.createLinearGradient(-22, -22, 22, 22);
    robeGrad.addColorStop(0, c('#7e22ce'));
    robeGrad.addColorStop(0.5, c('#3b0764'));
    robeGrad.addColorStop(1, c('#090414'));
    ctx.fillStyle = robeGrad;
    ctx.beginPath();
    ctx.moveTo(-15, -20);
    ctx.bezierCurveTo(-24, -4, -26 + robeWave, 12, -20 + robeWave, 24);
    ctx.quadraticCurveTo(0, 18, 20 + robeWave * 0.6, 24);
    ctx.bezierCurveTo(25, 10, 23, -4, 15, -20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ornate Gold Imperial Mantle & Collar
    if (!flash) {
      ctx.fillStyle = '#eab308';
      ctx.beginPath();
      ctx.moveTo(-18, -20);
      ctx.lineTo(0, -8);
      ctx.lineTo(18, -20);
      ctx.lineTo(14, -24);
      ctx.lineTo(0, -14);
      ctx.lineTo(-14, -24);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 3. Skeletal Lich Skull Head + Bone & Crystal Crown!
    ctx.fillStyle = c('#e7e5e4');
    ctx.beginPath();
    ctx.arc(0, -32, 12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-6, -24, 12, 6);
    ctx.strokeRect(-6, -24, 12, 6);

    if (!flash) {
      ctx.fillStyle = '#090414';
      ctx.beginPath();
      ctx.arc(-4.5, -33, 3, 0, Math.PI * 2);
      ctx.arc(4.5, -33, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f0abfc';
      ctx.beginPath();
      ctx.arc(-4.5, -33, 1.6, 0, Math.PI * 2);
      ctx.arc(4.5, -33, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bone & Amethyst Crystal Crown
    ctx.fillStyle = c('#c026d3');
    ctx.beginPath();
    ctx.moveTo(-12, -40);
    ctx.lineTo(-15, -52);
    ctx.lineTo(-6, -44);
    ctx.lineTo(0, -57);
    ctx.lineTo(6, -44);
    ctx.lineTo(15, -52);
    ctx.lineTo(12, -40);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4. Giant Skull & Abyssal Void Orb Staff (Raises Skyward While Channeling!)
    ctx.save();
    ctx.translate(23, isChanneling ? -26 : -8);
    ctx.rotate(isChanneling ? -0.15 : 0.12);

    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(0, 26);
    ctx.lineTo(0, -28);
    ctx.stroke();
    ctx.strokeStyle = c('#eab308');
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // Skull ornament & pulsing Abyssal Void Orb at staff tip
    ctx.fillStyle = c('#f5f5f4');
    ctx.beginPath();
    ctx.arc(0, -25, 6, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const orbR = isChanneling ? 12 : 8.5;
    const orbGlow = ctx.createRadialGradient(0, -36, 2, 0, -36, orbR * 2);
    orbGlow.addColorStop(0, '#ffffff');
    orbGlow.addColorStop(0.4, 'rgba(217, 70, 239, 0.85)');
    orbGlow.addColorStop(1, 'rgba(126, 34, 206, 0)');
    ctx.fillStyle = orbGlow;
    ctx.beginPath();
    ctx.arc(0, -36, orbR * 2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = c('#d946ef');
    ctx.strokeStyle = '#f5d0fe';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -36, orbR, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // =========================================================================
  // VISUAL STATUS OVERLAYS (FROZEN, POISON, BURN, STUN)
  // =========================================================================

  private drawFrozenCrystalOverlay(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
  ): void {
    ctx.save();
    ctx.translate(x, y);

    // Translucent faceted polygonal ice crystal encasing the enemy!
    const grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, 'rgba(224, 242, 254, 0.62)');
    grad.addColorStop(0.5, 'rgba(56, 189, 248, 0.45)');
    grad.addColorStop(1, 'rgba(2, 132, 199, 0.58)');
    ctx.fillStyle = grad;
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;

    ctx.beginPath();
    ctx.moveTo(0, -r * 1.15);
    ctx.lineTo(r * 0.95, -r * 0.42);
    ctx.lineTo(r * 0.82, r * 0.72);
    ctx.lineTo(0, r * 0.95);
    ctx.lineTo(-r * 0.86, r * 0.68);
    ctx.lineTo(-r * 0.92, -r * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Specular crystal facet glint lines
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-r * 0.5, -r * 0.65);
    ctx.lineTo(r * 0.2, -r * 0.1);
    ctx.lineTo(-r * 0.3, r * 0.45);
    ctx.stroke();
    ctx.restore();
  }

  private drawPoisonBubblesOverlay(
    ctx: CanvasRenderingContext2D,
    x: number,
    topY: number,
    spread: number,
    time: number,
  ): void {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const cycle = (time * 1.8 + i * 0.37) % 1;
      const bx = x + Math.sin(time * 4 + i * 2.1) * spread * 0.65;
      const by = topY + 4 - cycle * 18;
      const br = (2.6 + (i % 2) * 1.3) * (1 - cycle * 0.45);
      ctx.globalAlpha = Math.max(0, 1 - cycle);
      ctx.fillStyle = '#4ade80';
      ctx.strokeStyle = '#14532d';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(bx, by, br, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dcfce7';
      ctx.beginPath();
      ctx.arc(bx - br * 0.3, by - br * 0.3, br * 0.35, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBurnFlameOverlay(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    spread: number,
    time: number,
  ): void {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const flick = Math.sin(time * 18 + i * 2.4) * 3;
      const fx = x + (i - 1) * (spread * 0.55);
      const fy = y + 3 - Math.abs(Math.cos(time * 14 + i)) * 4;
      ctx.fillStyle = 'rgba(249, 115, 22, 0.85)';
      ctx.beginPath();
      ctx.moveTo(fx - 4.5, fy);
      ctx.quadraticCurveTo(fx + flick * 0.6, fy - 12, fx + flick * 0.3, fy - 15);
      ctx.quadraticCurveTo(fx + 4.5, fy - 8, fx + 4.5, fy);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(fx, fy - 4, 2.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawStunStarsOverlay(
    ctx: CanvasRenderingContext2D,
    x: number,
    topY: number,
    orbitR: number,
    time: number,
  ): void {
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const a = time * 5.2 + (i * Math.PI * 2) / 3;
      const sx = x + Math.cos(a) * orbitR;
      const sy = topY + Math.sin(a) * (orbitR * 0.42);
      this.drawMiniStar(ctx, sx, sy, 4.2);
    }
    ctx.restore();
  }

  private drawMiniStar(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#a16207';
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4;
      const rad = i % 2 === 0 ? r : r * 0.38;
      const px = Math.cos(a) * rad;
      const py = Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
