import type { HeroInstance } from '../types';
import type { UnitAnimState } from './AnimationController';

const INK = '#1a1410';

interface KaiAfterimage {
  x: number;
  y: number;
  facingLeft: boolean;
  bob: number;
  life: number;
  maxLife: number;
}

/**
 * High-craft procedural 2D vector character art renderer for all 4 Kingdom Rush-style SD Heroes.
 * Uses multi-stop gradients, Bezier curves, layered shading, class magic circles,
 * fluttering capes, weapon draw/swing animations, and Kai's cyan afterimages.
 */
export class HeroArtRenderer {
  private readonly kaiAfterimages: KaiAfterimage[] = [];
  private lastAfterimageTime = 0;

  drawHero(
    ctx: CanvasRenderingContext2D,
    hero: HeroInstance,
    anim: UnitAnimState,
    isSelected: boolean,
    time: number,
  ): void {
    const x = hero.position.x + anim.lungeX;
    const y = hero.position.y + anim.lungeY;

    // Update & render Kai's cyan afterimage trail when moving or casting Blade Dance
    if (hero.configId === 'kai') {
      this.updateAndDrawKaiAfterimages(ctx, hero, anim, x, y, time);
    }

    const isIgnis = hero.configId === 'ignis';
    const floatLift = isIgnis ? 7 + Math.sin(time * 4.2) * 3.5 : 0;
    const bob = isIgnis
      ? 0
      : anim.isMoving
        ? Math.abs(Math.sin(anim.walkPhase)) * 4.5
        : Math.sin(anim.walkPhase) * 1.1;
    const tilt = anim.isMoving ? Math.sin(anim.walkPhase) * (isIgnis ? 0.06 : 0.11) : 0;

    ctx.save();
    ctx.translate(x, y);

    // 1. Class-Specific Ground Magic Circle / Aura (Flat 2.5D perspective ellipse)
    this.drawGroundAura(ctx, hero, isSelected, time);

    // 2. Crisp Ground Drop Shadow (shrinks slightly when Ignis floats higher)
    const shadowScale = isIgnis ? 0.82 - Math.sin(time * 4.2) * 0.06 : 1;
    ctx.fillStyle = 'rgba(12, 22, 6, 0.48)';
    ctx.beginPath();
    ctx.ellipse(0, 12, 18 * shadowScale, 8.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3. Apply Altitude + Bobbing + Tilt + Horizontal Flip + Squash & Stretch
    ctx.save();
    ctx.translate(0, -bob - floatLift);
    ctx.rotate(tilt);
    ctx.scale((anim.facingLeft ? -1 : 1) * anim.scaleX, anim.scaleY);

    switch (hero.configId) {
      case 'baldur':
        this.drawBaldur(ctx, hero, anim, time);
        break;
      case 'sylvia':
        this.drawSylvia(ctx, hero, anim, time);
        break;
      case 'ignis':
        this.drawIgnis(ctx, hero, time);
        break;
      case 'kai':
        this.drawKai(ctx, hero, anim, time);
        break;
    }

    ctx.restore();

    // 4. Orbiting Foreground Class Ambient Particles (Sylvia wind leaves, etc.)
    if (hero.configId === 'sylvia') {
      this.drawSylviaWindLeaves(ctx, time);
    }

    ctx.restore();
  }

  private drawGroundAura(
    ctx: CanvasRenderingContext2D,
    hero: HeroInstance,
    isSelected: boolean,
    time: number,
  ): void {
    ctx.save();
    ctx.translate(0, 11);
    ctx.scale(1, 0.56); // 2.5D ground perspective projection

    if (isSelected) {
      ctx.beginPath();
      ctx.arc(0, 0, 29, 0, Math.PI * 2);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3.2;
      ctx.stroke();
    }

    if (hero.configId === 'baldur') {
      // Subtle golden guardian aura + bright shield surge when skill active
      const active = hero.damageReductionTimer > 0;
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, active ? 34 : 26);
      grad.addColorStop(0, active ? 'rgba(250, 204, 21, 0.55)' : 'rgba(250, 204, 21, 0.25)');
      grad.addColorStop(1, 'rgba(250, 204, 21, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, active ? 34 : 26, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(time * 0.7);
      ctx.strokeStyle = active ? '#fef08a' : 'rgba(250, 204, 21, 0.7)';
      ctx.lineWidth = active ? 2.6 : 1.6;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, active ? 29 : 23, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    } else if (hero.configId === 'ignis') {
      // Rotating crimson arcane rune magic circle!
      const boost = hero.passiveBuffTimer > 0;
      const r = boost ? 32 : 26;
      const grad = ctx.createRadialGradient(0, 0, 3, 0, 0, r);
      grad.addColorStop(0, boost ? 'rgba(249, 115, 22, 0.5)' : 'rgba(220, 38, 38, 0.28)');
      grad.addColorStop(1, 'rgba(220, 38, 38, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();

      ctx.rotate(time * 1.4);
      ctx.strokeStyle = boost ? '#fde047' : 'rgba(248, 113, 113, 0.85)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, r - 3, 0, Math.PI * 2);
      ctx.stroke();

      // Inner arcane hexagram star & rune ticks
      ctx.strokeStyle = boost ? '#fb923c' : 'rgba(252, 165, 165, 0.75)';
      ctx.lineWidth = 1.4;
      for (let tri = 0; tri < 2; tri++) {
        ctx.beginPath();
        for (let i = 0; i < 3; i++) {
          const a = (i * Math.PI * 2) / 3 + (tri * Math.PI) / 3;
          const px = Math.cos(a) * (r - 6);
          const py = Math.sin(a) * (r - 6);
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.stroke();
      }
    } else if (hero.configId === 'sylvia') {
      // Soft emerald breeze ring
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 24);
      grad.addColorStop(0, 'rgba(74, 222, 128, 0.28)');
      grad.addColorStop(1, 'rgba(74, 222, 128, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, 24, 0, Math.PI * 2);
      ctx.fill();
    } else {
      // Kai: subtle cyan frost-blade ki ring
      const active = hero.bladeDanceTimer > 0;
      const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, active ? 32 : 24);
      grad.addColorStop(0, active ? 'rgba(56, 189, 248, 0.55)' : 'rgba(56, 189, 248, 0.25)');
      grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(0, 0, active ? 32 : 24, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.restore();
  }

  // ==================== 1) BALDUR (SHIELD GUARDIAN) ====================
  private drawBaldur(
    ctx: CanvasRenderingContext2D,
    hero: HeroInstance,
    anim: UnitAnimState,
    time: number,
  ): void {
    const capeWave = Math.sin(time * 6.5) * 3.5;
    const swing = anim.swingTimer > 0 ? Math.sin((anim.swingTimer / 0.22) * Math.PI) * 1.25 : 0;

    // 1. Billowing Crimson Cape (Bezier)
    const capeGrad = ctx.createLinearGradient(-16, -6, -12, 14);
    capeGrad.addColorStop(0, '#dc2626');
    capeGrad.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = capeGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, -7);
    ctx.bezierCurveTo(-18, -2, -21 + capeWave, 7, -15 + capeWave * 1.2, 13);
    ctx.quadraticCurveTo(-5, 11, 5, 11);
    ctx.lineTo(5, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Right Hand Warhammer (behind/side, swings on melee!)
    ctx.save();
    ctx.translate(-9, -1);
    ctx.rotate(-0.45 - swing);
    // Shaft
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.fillRect(-2, -16, 4, 22);
    ctx.strokeRect(-2, -16, 4, 22);
    // Heavy Metallic Hammer Head
    const hGrad = ctx.createLinearGradient(-8, -21, 8, -12);
    hGrad.addColorStop(0, '#f1f5f9');
    hGrad.addColorStop(0.5, '#94a3b8');
    hGrad.addColorStop(1, '#475569');
    ctx.fillStyle = hGrad;
    ctx.beginPath();
    ctx.roundRect(-8, -21, 16, 9, 2);
    ctx.fill();
    ctx.stroke();
    // Gold rune trim on hammer
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-2, -21, 4, 9);
    ctx.restore();

    // 3. Heavy Silver Plate Armor Body (Metallic Gradient)
    const armorGrad = ctx.createLinearGradient(-11, -8, 11, 10);
    armorGrad.addColorStop(0, '#f8fafc');
    armorGrad.addColorStop(0.45, '#cbd5e1');
    armorGrad.addColorStop(1, '#64748b');
    ctx.fillStyle = armorGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.roundRect(-11, -7, 22, 17, 6);
    ctx.fill();
    ctx.stroke();

    // Gold chestplate trim & belt
    ctx.fillStyle = '#eab308';
    ctx.fillRect(-10, 4, 20, 3);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-6, -5);
    ctx.lineTo(0, 1);
    ctx.lineTo(6, -5);
    ctx.stroke();

    // Armored Shoulder Pauldrons
    ctx.fillStyle = armorGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(-10, -4, 5.2, 0, Math.PI * 2);
    ctx.arc(9, -4, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // 4. SD Great Helm + Flowing Crimson Feather Plume!
    // Crimson Plume crest (Bezier)
    ctx.fillStyle = '#ef4444';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(1, -22);
    ctx.bezierCurveTo(-6, -34, -18 + capeWave * 0.6, -29, -14 + capeWave, -19);
    ctx.quadraticCurveTo(-6, -22, 0, -19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Silver Knight Helm
    const helmGrad = ctx.createRadialGradient(-3, -18, 2, 0, -14, 12);
    helmGrad.addColorStop(0, '#ffffff');
    helmGrad.addColorStop(0.55, '#cbd5e1');
    helmGrad.addColorStop(1, '#475569');
    ctx.fillStyle = helmGrad;
    ctx.beginPath();
    ctx.arc(0, -15, 10.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // T-shaped Dark Visor Slit + Gold Crown Band
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(-4, -16, 11, 3);
    ctx.fillRect(1, -16, 3, 8);
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-10, -20, 20, 2.6);

    // 5. Left Hand: Massive Gold-Trimmed Kite Shield!
    ctx.save();
    ctx.translate(10, 0);
    if (hero.damageReductionTimer > 0) {
      ctx.shadowColor = '#facc15';
      ctx.shadowBlur = 14;
    }
    const shGrad = ctx.createLinearGradient(-6, -9, 8, 12);
    shGrad.addColorStop(0, '#3b82f6');
    shGrad.addColorStop(0.5, '#1d4ed8');
    shGrad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = shGrad;
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-6, -9);
    ctx.lineTo(8, -9);
    ctx.lineTo(8, 3);
    ctx.quadraticCurveTo(8, 11, 1, 14);
    ctx.quadraticCurveTo(-6, 11, -6, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Outer ink rim around gold border
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    // Golden cross emblem on shield
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(-0.5, -5, 3, 13);
    ctx.fillRect(-4, -1, 10, 3);
    ctx.restore();
  }

  // ==================== 2) SYLVIA (WINDCHASER ARCHER) ====================
  private drawSylvia(
    ctx: CanvasRenderingContext2D,
    hero: HeroInstance,
    _anim: UnitAnimState,
    time: number,
  ): void {
    const capeWave = Math.sin(time * 7.2) * 3.8;

    // 1. Quiver full of arrows strapped to back
    ctx.save();
    ctx.translate(-8, -5);
    ctx.rotate(-0.35);
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.7;
    ctx.fillRect(-3.5, -6, 7, 14);
    ctx.strokeRect(-3.5, -6, 7, 14);
    // Arrow fletchings sticking out
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.8;
    for (const ax of [-2, 0, 2]) {
      ctx.beginPath();
      ctx.moveTo(ax, -6);
      ctx.lineTo(ax - 1, -12);
      ctx.stroke();
    }
    ctx.restore();

    // 2. Fluttering Leaf-Trimmed Forest Cape (Bezier)
    const capeGrad = ctx.createLinearGradient(-15, -6, -8, 14);
    capeGrad.addColorStop(0, '#15803d');
    capeGrad.addColorStop(1, '#064e3b');
    ctx.fillStyle = capeGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-5, -6);
    ctx.bezierCurveTo(-16, -2, -20 + capeWave, 6, -14 + capeWave * 1.2, 13);
    ctx.quadraticCurveTo(-8, 10, -4, 13);
    ctx.quadraticCurveTo(0, 10, 4, 11);
    ctx.lineTo(4, -6);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3. Agile Ranger Tunic Body
    const tunicGrad = ctx.createLinearGradient(-8, -7, 8, 9);
    tunicGrad.addColorStop(0, '#22c55e');
    tunicGrad.addColorStop(1, '#14532d');
    ctx.fillStyle = tunicGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-8, -6, 16, 15, 5);
    ctx.fill();
    ctx.stroke();
    // Leather cross-strap & gold clasp
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-6, -5);
    ctx.lineTo(6, 7);
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, 1, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // 4. SD Elf Head + Pointed Elf Ears + Deep Green Ranger Hood!
    // Face
    ctx.fillStyle = '#fde68a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(1, -14, 8.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Pointed Elf Ear poking out
    ctx.fillStyle = '#fcd34d';
    ctx.beginPath();
    ctx.moveTo(-5, -14);
    ctx.lineTo(-14, -17);
    ctx.lineTo(-6, -10);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Emerald eyes
    ctx.fillStyle = '#15803d';
    ctx.fillRect(2, -15, 2.2, 2.8);
    ctx.fillRect(6, -15, 2.2, 2.8);

    // Deep Ranger Hood draping over head
    const hoodGrad = ctx.createRadialGradient(-2, -19, 2, 0, -15, 13);
    hoodGrad.addColorStop(0, '#4ade80');
    hoodGrad.addColorStop(0.5, '#16a34a');
    hoodGrad.addColorStop(1, '#14532d');
    ctx.fillStyle = hoodGrad;
    ctx.beginPath();
    ctx.moveTo(9, -16);
    ctx.quadraticCurveTo(6, -26, -4, -24);
    ctx.bezierCurveTo(-13, -22, -14, -11, -8, -8);
    ctx.quadraticCurveTo(-5, -15, 0, -19);
    ctx.quadraticCurveTo(5, -20, 9, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 5. Tall Curved Elven Longbow + Dynamic Drawstring Pull Animation!
    // Computes draw tension from attackCooldown while targeting
    const drawPull = hero.targetEnemyId
      ? Math.max(0, Math.min(1, 1 - hero.attackCooldown / 0.55)) * 7
      : Math.sin(time * 2.5) * 1.2;

    ctx.save();
    ctx.translate(10, -2);
    // Bowstring (Bezier V pulled back dynamically!)
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(-1, -15);
    ctx.lineTo(-3 - drawPull, 0);
    ctx.lineTo(-1, 15);
    ctx.stroke();

    // Graceful S-curve Golden-Wood Elven Longbow
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(-1, -15);
    ctx.bezierCurveTo(9, -11, 9, 11, -1, 15);
    ctx.stroke();
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Nocked emerald-tipped arrow moving with the drawstring!
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-3 - drawPull, 0);
    ctx.lineTo(13 - drawPull * 0.45, 0);
    ctx.stroke();
    ctx.fillStyle = '#4ade80';
    ctx.beginPath();
    ctx.moveTo(16 - drawPull * 0.45, 0);
    ctx.lineTo(11 - drawPull * 0.45, -3);
    ctx.lineTo(11 - drawPull * 0.45, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  private drawSylviaWindLeaves(ctx: CanvasRenderingContext2D, time: number): void {
    for (let i = 0; i < 4; i++) {
      const a = time * 2.4 + (i * Math.PI) / 2;
      const lx = Math.cos(a) * 22;
      const ly = -6 + Math.sin(a * 1.5) * 10;
      ctx.save();
      ctx.translate(lx, ly);
      ctx.rotate(a + 0.8);
      ctx.fillStyle = i % 2 === 0 ? '#a3e635' : '#4ade80';
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.2, 2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // ==================== 3) IGNIS (ARCHMAGE) ====================
  private drawIgnis(
    ctx: CanvasRenderingContext2D,
    hero: HeroInstance,
    time: number,
  ): void {
    const robeWave = Math.sin(time * 5.2) * 2.8;
    const powered = hero.passiveBuffTimer > 0;

    // 1. Flowing Crimson & Gold Archmage Robes (Bezier flared skirt)
    const robeGrad = ctx.createLinearGradient(-11, -7, 11, 13);
    robeGrad.addColorStop(0, '#dc2626');
    robeGrad.addColorStop(0.55, '#991b1b');
    robeGrad.addColorStop(1, '#450a0a');
    ctx.fillStyle = robeGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-7, -7);
    ctx.bezierCurveTo(-13, 0, -15 + robeWave, 9, -11 + robeWave, 13);
    ctx.quadraticCurveTo(0, 15, 11 + robeWave * 0.6, 13);
    ctx.bezierCurveTo(13, 7, 11, -1, 7, -7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Ornate Gold Trim along center & hem of robes
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -6);
    ctx.lineTo(0, 13);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-10 + robeWave * 0.8, 11);
    ctx.quadraticCurveTo(0, 13.5, 10 + robeWave * 0.5, 11);
    ctx.stroke();

    // 2. Head + Glowing Eyes + White Archmage Beard
    ctx.fillStyle = '#3b0764';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -13, 8.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Glowing fiery eyes
    ctx.fillStyle = powered ? '#ffffff' : '#fde047';
    ctx.beginPath();
    ctx.arc(-2.5, -14, 1.8, 0, Math.PI * 2);
    ctx.arc(3.5, -14, 1.8, 0, Math.PI * 2);
    ctx.fill();

    // Flowing White Beard (Bezier)
    ctx.fillStyle = '#f1f5f9';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-5, -9);
    ctx.quadraticCurveTo(0, 0, 5, -9);
    ctx.quadraticCurveTo(0, -7, -5, -9);
    ctx.fill();
    ctx.stroke();

    // 3. Iconic Bent-Tip Pointed Wizard Hat with Gold Band!
    const hatGrad = ctx.createLinearGradient(-12, -20, 8, -36);
    hatGrad.addColorStop(0, '#b91c1c');
    hatGrad.addColorStop(0.6, '#7f1d1d');
    hatGrad.addColorStop(1, '#450a0a');
    ctx.fillStyle = hatGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    // Hat brim
    ctx.beginPath();
    ctx.ellipse(0, -19, 14, 4.2, -0.05, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Bent conical crown (Bezier)
    ctx.beginPath();
    ctx.moveTo(-9, -19);
    ctx.bezierCurveTo(-9, -31, -2, -37, -14, -34);
    ctx.bezierCurveTo(-4, -31, 6, -28, 9, -19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Golden hat band & buckle
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-8.5, -20.5);
    ctx.quadraticCurveTo(0, -18.5, 8.5, -20.5);
    ctx.stroke();

    // 4. Levitating Spinning Flame-Gem Staff!
    const staffBob = Math.sin(time * 5.5) * 3;
    ctx.save();
    ctx.translate(15, -4 + staffBob);
    ctx.rotate(Math.sin(time * 3) * 0.12);

    // Ornate wooden/gold shaft
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.6;
    ctx.beginPath();
    ctx.moveTo(0, 13);
    ctx.lineTo(0, -14);
    ctx.stroke();
    ctx.strokeStyle = '#b45309';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Golden crescent cradle
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, -17, 5.5, 0.2, Math.PI - 0.2);
    ctx.stroke();

    // Spinning Radiant Flame Gem!
    ctx.save();
    ctx.translate(0, -19);
    ctx.rotate(time * 4);
    const gemGlow = ctx.createRadialGradient(0, 0, 1, 0, 0, powered ? 13 : 9);
    gemGlow.addColorStop(0, '#fef08a');
    gemGlow.addColorStop(0.5, 'rgba(249, 115, 22, 0.75)');
    gemGlow.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = gemGlow;
    ctx.beginPath();
    ctx.arc(0, 0, powered ? 13 : 9, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#f97316';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(0, -5.5);
    ctx.lineTo(4.5, 0);
    ctx.lineTo(0, 5.5);
    ctx.lineTo(-4.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  // ==================== 4) KAI (BLADEMASTER SWORDSMAN) ====================
  private drawKai(
    ctx: CanvasRenderingContext2D,
    hero: HeroInstance,
    anim: UnitAnimState,
    time: number,
  ): void {
    const scarfWave = Math.sin(time * 9) * 4.5;
    const swing =
      hero.bladeDanceTimer > 0
        ? time * 18
        : anim.swingTimer > 0
          ? Math.sin((anim.swingTimer / 0.22) * Math.PI) * 1.65
          : 0;

    // 1. Wind-Whipped Crimson Scarf & Headband Tails (Bezier!)
    ctx.strokeStyle = INK;
    ctx.lineWidth = 5.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-4, -9);
    ctx.bezierCurveTo(-14, -12 + scarfWave * 0.5, -19, -5 + scarfWave, -24, -1 + scarfWave * 1.2);
    ctx.stroke();
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 3.2;
    ctx.stroke();

    // 2. Dark Samurai Haori / Do-gi Body
    const giGrad = ctx.createLinearGradient(-10, -7, 10, 10);
    giGrad.addColorStop(0, '#334155');
    giGrad.addColorStop(0.55, '#1e293b');
    giGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = giGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(-9, -6, 18, 16, 4);
    ctx.fill();
    ctx.stroke();

    // White inner lapel V & Crimson Obi Sash
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-4, -6);
    ctx.lineTo(1, 2);
    ctx.lineTo(5, -6);
    ctx.stroke();
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(-9, 3, 18, 3.2);

    // 3. Head + Bamboo Ronin Hat (삿갓) + Crimson Headband!
    ctx.fillStyle = '#fde68a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, -13, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Fierce eyes under hat shadow
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(1, -13.5, 2.5, 2);
    ctx.fillRect(5, -13.5, 2.5, 2);

    // Crimson headband band
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-8, -17, 16, 2.6);

    // Wide Conical Bamboo Ronin Hat (삿갓) with woven golden gradient
    const hatGrad = ctx.createLinearGradient(-16, -21, 16, -16);
    hatGrad.addColorStop(0, '#fcd34d');
    hatGrad.addColorStop(0.5, '#d97706');
    hatGrad.addColorStop(1, '#92400e');
    ctx.fillStyle = hatGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-17, -17);
    ctx.quadraticCurveTo(0, -29, 17, -17);
    ctx.quadraticCurveTo(0, -14, -17, -17);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4. Gleaming Katana with Glowing Cyan Frost/Sword Aura!
    ctx.save();
    ctx.translate(8, 1);
    ctx.rotate(-0.35 + swing);

    // Glowing cyan ki halo around blade
    ctx.save();
    ctx.strokeStyle = 'rgba(56, 189, 248, 0.65)';
    ctx.lineWidth = 6.5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(2, -1);
    ctx.quadraticCurveTo(14, -9, 23, -18);
    ctx.stroke();
    ctx.restore();

    // Curved Katana steel blade
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(2, -1);
    ctx.quadraticCurveTo(14, -9, 23, -18);
    ctx.stroke();

    // Gold Tsuba (handguard) & wrapped hilt
    ctx.fillStyle = '#facc15';
    ctx.fillRect(-1, -3.5, 3, 6);
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-1, 0);
    ctx.lineTo(-7, 4);
    ctx.stroke();
    ctx.restore();
  }

  private updateAndDrawKaiAfterimages(
    ctx: CanvasRenderingContext2D,
    hero: HeroInstance,
    anim: UnitAnimState,
    x: number,
    y: number,
    time: number,
  ): void {
    const active = anim.isMoving || hero.bladeDanceTimer > 0;
    const interval = hero.bladeDanceTimer > 0 ? 0.035 : 0.065;
    if (active && time - this.lastAfterimageTime >= interval) {
      this.lastAfterimageTime = time;
      const bob = anim.isMoving ? Math.abs(Math.sin(anim.walkPhase)) * 4.5 : 0;
      this.kaiAfterimages.push({
        x,
        y,
        facingLeft: anim.facingLeft,
        bob,
        life: 0,
        maxLife: hero.bladeDanceTimer > 0 ? 0.34 : 0.26,
      });
      if (this.kaiAfterimages.length > 7) {
        this.kaiAfterimages.shift();
      }
    }

    for (let i = this.kaiAfterimages.length - 1; i >= 0; i--) {
      const a = this.kaiAfterimages[i];
      a.life += 0.016;
      if (a.life >= a.maxLife) {
        this.kaiAfterimages.splice(i, 1);
        continue;
      }
      const alpha = (1 - a.life / a.maxLife) * 0.45;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(a.x, a.y - a.bob);
      ctx.scale(a.facingLeft ? -1 : 1, 1);

      // Translucent cyan phantom silhouette of Kai (ronin hat + body + blade!)
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.roundRect(-9, -6, 18, 16, 4);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-17, -17);
      ctx.quadraticCurveTo(0, -29, 17, -17);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#7dd3fc';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(8, 0);
      ctx.quadraticCurveTo(20, -8, 29, -17);
      ctx.stroke();
      ctx.restore();
    }
  }
}
