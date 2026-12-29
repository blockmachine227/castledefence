import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';
import { drawWrithingVineRoot } from './VineArtRenderer';
import { drawWolfKnightRig } from './WolfKnightRigRenderer';

const INK = '#1a1410';

/**
 * High-craft procedural 2D vector monster & giant boss renderer.
 * Every enemy visually communicates its armor/magic-resist/speed/air role at a glance,
 * with directional flipping, walk/wing/float/attack animations, boss skill wind-ups,
 * pure white Hit Flash, and polygonal/particle visual status overlays.
 */
export class EnemyArtRenderer {
  private goblinSprite: HTMLImageElement | null = null;
  private frogSprite: HTMLImageElement | null = null;

  private getGoblinSprite(): HTMLImageElement | null {
    if (!this.goblinSprite) {
      this.goblinSprite = new Image();
      this.goblinSprite.src = 'assets/enemy_goblin.png';
    }
    return this.goblinSprite.complete && this.goblinSprite.naturalWidth > 0
      ? this.goblinSprite
      : null;
  }

  private getFrogSprite(): HTMLImageElement | null {
    if (!this.frogSprite) {
      this.frogSprite = new Image();
      this.frogSprite.src = 'assets/frog_baldur.png';
    }
    return this.frogSprite.complete && this.frogSprite.naturalWidth > 0
      ? this.frogSprite
      : null;
  }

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
    } else if (
      !immobile &&
      !enemy.blockedById &&
      enemy.bossSkillWindup <= 0 &&
      enemy.configId !== 'wolf_knight'
    ) {
      const freqMult = isRusher ? 2.1 : enemy.configId === 'wolf_knight' ? 1.45 : isBoss ? 0.65 : 1.0;
      const phase = anim.walkPhase * freqMult;
      walkBob = Math.abs(Math.sin(phase)) * (isRusher ? 5.2 : isBoss ? 3.2 : 3.8);
      tilt = Math.sin(phase) * (isRusher ? 0.2 : isBoss ? 0.07 : 0.14);
    }

    const r = enemy.radius;
    const bodyY = y - altitude - walkBob;

    ctx.save();

    // 1. Ground Drop Shadow (separated vertically for Wyvern & floating Lich/Weaver!)
    const shadowW = enemy.isFrog ? 10 : isBoss ? r * 1.35 : isWyvern ? r * 1.15 : r * 1.12;
    const shadowH = enemy.isFrog ? 4.5 : isBoss ? r * 0.62 : isWyvern ? r * 0.46 : r * 0.5;
    ctx.fillStyle = isWyvern ? 'rgba(0, 0, 0, 0.3)' : 'rgba(10, 14, 8, 0.52)';
    ctx.beginPath();
    ctx.ellipse(x, y + (isWyvern ? 6 : 16), shadowW, shadowH, 0, 0, Math.PI * 2);
    ctx.fill();

    // 2. Transform Monster Body (Altitude + Bob + Tilt + Directional Flip + Elastic Squash/Stretch)
    ctx.save();
    ctx.translate(x, bodyY);
    ctx.rotate(tilt);
    ctx.scale((anim.facingLeft ? -1 : 1) * anim.scaleX, anim.scaleY);

    if (enemy.isFrog) {
      this.drawFrog(ctx, enemy, time, flash, isFrozen);
    } else if (this.drawMapThemedEnemy(ctx, enemy, anim, time, flash, isFrozen)) {
      // Rendered by custom map-themed enemy art
    } else if (enemy.configId === 'iron_overlord') {
      this.drawIronOverlord(ctx, enemy, time, flash, isFrozen);
    } else if (enemy.configId === 'abyssal_archmage') {
      this.drawAbyssalArchmage(ctx, enemy, time, flash, isFrozen);
    } else if (enemy.archetype === 'normal') {
      const gSprite = this.getGoblinSprite();
      if (gSprite && !flash && !isFrozen) {
        const sz = 99; // +50% from 66
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(gSprite, -sz / 2, -sz + 20, sz, sz);
      } else {
        this.drawGoblinGrunt(ctx, enemy, anim, time, flash, isFrozen);
      }
    } else if (enemy.configId === 'wolf_knight') {
      drawWolfKnightRig(ctx, enemy, anim, time, flash, isFrozen, immobile);
    } else if (enemy.archetype === 'armored') {
      this.drawArmoredKnight(ctx, enemy, anim, flash, isFrozen);
    } else if (enemy.archetype === 'magic_resist') {
      this.drawMagicWeaver(ctx, time, flash, isFrozen);
    } else if (enemy.archetype === 'ranged') {
      this.drawShadowCrossbowman(ctx, anim, flash, isFrozen);
    } else if (enemy.archetype === 'flying') {
      this.drawFlyingWyvern(ctx, enemy, time, flash, isFrozen, immobile);
    } else {
      this.drawBombRusher(ctx, anim, time, flash, isFrozen);
    }

    ctx.restore();

    // 3. Visual Status Effect Overlays (aligned cleanly for 4-head regular enemies!)
    const visualHeight = enemy.isFrog
      ? 16
      : isBoss
        ? 48
        : isWyvern
          ? 26
          : enemy.archetype === 'armored'
            ? 44
            : enemy.archetype === 'magic_resist' || enemy.archetype === 'ranged'
              ? 42
              : enemy.archetype === 'rusher'
                ? 44
                : enemy.archetype === 'normal'
                  ? 51
                  : 34;
    const topY = bodyY - visualHeight;
    const bottomY = bodyY + (enemy.isFrog ? 14 : isBoss ? 24 : isWyvern ? 18 : 20);

    if (isFrozen) {
      this.drawFrozenCrystalOverlay(ctx, x, bodyY - (isBoss ? 10 : 2), isBoss ? 34 : r + 6);
    }
    if (isRooted) {
      this.drawVineRootOverlay(ctx, x, bodyY, isBoss ? 28 : r + 4, time);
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

  private drawShadowCrossbowman(
    ctx: CanvasRenderingContext2D,
    anim: UnitAnimState,
    flash: boolean,
    frozen: boolean,
  ): void {
    const stride = anim.isMoving ? Math.sin(anim.walkPhase) * 4.5 : 0;
    const recoil = anim.swingTimer > 0 ? Math.sin(Math.min(1, anim.swingTimer / 0.25) * Math.PI) * 3 : 0;

    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.0;
    ctx.lineJoin = 'round';

    // Quiver of steel bolts on back
    ctx.save();
    ctx.translate(-7, -21);
    ctx.rotate(-0.35);
    ctx.fillStyle = flash ? '#ffffff' : frozen ? '#93c5fd' : '#5c3d24';
    ctx.beginPath();
    ctx.roundRect(-2.5, -8, 5, 13, 1.5);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.fillRect(-1.8, -11, 1.5, 3.5);
    ctx.fillRect(0.6, -11, 1.5, 3.5);
    ctx.restore();

    // Articulated boots/legs
    for (const side of [-1, 1]) {
      const lx = side * 4.2 + (side === -1 ? stride : -stride) * 0.45;
      ctx.fillStyle = flash ? '#ffffff' : frozen ? '#60a5fa' : '#334155';
      ctx.beginPath();
      ctx.roundRect(lx - 2.8, -9, 5.6, 15, 2);
      ctx.fill();
      ctx.stroke();
    }

    // Dark-slate hooded cloak & riveted brigandine chest
    const armorGrad = ctx.createLinearGradient(-8, -28, 8, -8);
    armorGrad.addColorStop(0, flash ? '#ffffff' : frozen ? '#bae6fd' : '#64748b');
    armorGrad.addColorStop(0.55, flash ? '#ffffff' : frozen ? '#60a5fa' : '#334155');
    armorGrad.addColorStop(1, flash ? '#ffffff' : frozen ? '#1e3a8a' : '#1e293b');
    ctx.fillStyle = armorGrad;
    ctx.beginPath();
    ctx.moveTo(-8.5, -26);
    ctx.lineTo(8.5, -26);
    ctx.lineTo(7, -8);
    ctx.lineTo(-7, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Hooded head with glowing amber eyes
    ctx.fillStyle = flash ? '#ffffff' : frozen ? '#93c5fd' : '#1e293b';
    ctx.beginPath();
    ctx.moveTo(-7.5, -26);
    ctx.lineTo(-6, -38);
    ctx.lineTo(2, -41);
    ctx.lineTo(8, -34);
    ctx.lineTo(7, -26);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = flash ? '#ffffff' : '#0f172a';
    ctx.beginPath();
    ctx.ellipse(1.5, -31.5, 4.5, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde047';
    ctx.fillRect(0.2, -32.8, 2.2, 1.8);
    ctx.fillRect(3.2, -32.8, 2.2, 1.8);

    // Heavy repeating steel-and-oak crossbow aimed forward
    ctx.save();
    ctx.translate(4 - recoil, -18);
    ctx.fillStyle = flash ? '#ffffff' : '#78350f';
    ctx.beginPath();
    ctx.roundRect(-2, -2, 14, 4, 1.5);
    ctx.fill();
    ctx.stroke();

    ctx.strokeStyle = flash ? '#ffffff' : '#cbd5e1';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(10, 0, 7.5, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();
    ctx.restore();
  }

  private drawMapThemedEnemy(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    anim: UnitAnimState,
    time: number,
    flash: boolean,
    isFrozen: boolean,
  ): boolean {
    const id = enemy.configId;
    const c = (col: string) => (flash ? '#ffffff' : isFrozen ? '#7dd3fc' : col);
    const pulse = 0.72 + Math.sin(time * 6 + enemy.distanceTraveled * 0.1) * 0.28;
    const swing =
      enemy.attackSwingTimer > 0
        ? Math.sin((1 - enemy.attackSwingTimer / 0.35) * Math.PI) * 0.7
        : 0;

    // 1. VOLCANIC UNITS (Lava & Fire)
    if (id === 'magma_slime') {
      const squish = 1 + Math.sin(time * 8 + enemy.distanceTraveled * 0.12) * 0.14;
      const bubble = Math.sin(time * 6 + enemy.distanceTraveled * 0.2) * 2;
      ctx.save();
      ctx.scale(squish, 2 - squish);
      // Outer molten lava body
      ctx.fillStyle = c('#ea580c');
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(-14, 7);
      ctx.quadraticCurveTo(-15, -10, 0, -13);
      ctx.quadraticCurveTo(15, -10, 14, 7);
      ctx.quadraticCurveTo(0, 11, -14, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Inner glowing magma core & rising bubble
      ctx.fillStyle = c('#fb923c');
      ctx.beginPath();
      ctx.ellipse(0, 0, 9, 6.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.arc(-5, -8 + bubble * 0.4, 2.2, 0, Math.PI * 2);
      ctx.arc(6, -6 - bubble * 0.4, 1.8, 0, Math.PI * 2);
      ctx.fill();
      // Basalt crust plates
      ctx.fillStyle = c('#292524');
      ctx.beginPath();
      ctx.roundRect(-10, 1, 6, 4, 1.5);
      ctx.roundRect(4, 2, 6, 4, 1.5);
      ctx.fill();
      // Fierce eyes
      ctx.fillStyle = c('#fef08a');
      ctx.fillRect(-6, -4, 3.5, 2.5);
      ctx.fillRect(2.5, -4, 3.5, 2.5);
      ctx.restore();
      return true;
    }
    if (id === 'obsidian_golem' || id === 'ignis_colossus') {
      const isBoss = id === 'ignis_colossus';
      const s = isBoss ? 1.6 : 1.05;
      ctx.save();
      ctx.scale(s, s);
      // Legs
      ctx.fillStyle = c('#1c1917');
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.fillRect(-10, 6, 7, 8);
      ctx.strokeRect(-10, 6, 7, 8);
      ctx.fillRect(3, 6, 7, 8);
      ctx.strokeRect(3, 6, 7, 8);
      // Faceted obsidian torso
      ctx.fillStyle = c('#292524');
      ctx.beginPath();
      ctx.moveTo(-14, 7);
      ctx.lineTo(-17, -11);
      ctx.lineTo(-8, -23);
      ctx.lineTo(8, -23);
      ctx.lineTo(17, -11);
      ctx.lineTo(14, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Horned volcanic crown on boss
      if (isBoss) {
        ctx.fillStyle = c('#dc2626');
        ctx.beginPath();
        ctx.moveTo(-11, -21);
        ctx.lineTo(-17, -32);
        ctx.lineTo(-5, -24);
        ctx.moveTo(11, -21);
        ctx.lineTo(17, -32);
        ctx.lineTo(5, -24);
        ctx.fill();
        ctx.stroke();
      }
      // Glowing magma chest core & cracks
      ctx.fillStyle = c('#f97316');
      ctx.beginPath();
      ctx.arc(0, -8, isBoss ? 5.5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.arc(0, -8, (isBoss ? 3 : 2) * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = c('#fb923c');
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(-9, -15);
      ctx.lineTo(-3, -10);
      ctx.moveTo(9, -15);
      ctx.lineTo(3, -10);
      ctx.moveTo(0, -4);
      ctx.lineTo(0, 5);
      ctx.stroke();
      // Heavy basalt fists
      ctx.fillStyle = c('#44403c');
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.roundRect(-21, -8, 6, 11, 2);
      ctx.roundRect(15, -8 + swing * 6, 6, 11, 2);
      ctx.fill();
      ctx.stroke();
      // Fiery eyes
      ctx.fillStyle = c('#fef08a');
      ctx.fillRect(-6, -19, 4, 2.8);
      ctx.fillRect(2, -19, 4, 2.8);
      ctx.restore();
      return true;
    }
    if (id === 'flame_acolyte' || id === 'pyro_bomber') {
      const isBomber = id === 'pyro_bomber';
      ctx.save();
      if (isBomber) {
        // Horned fire imp sprinting with firebomb
        ctx.fillStyle = c('#b91c1c');
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.ellipse(0, -2, 10, 11, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Horns & flame crest
        ctx.fillStyle = c('#fb923c');
        ctx.beginPath();
        ctx.moveTo(-6, -11);
        ctx.lineTo(-10, -20);
        ctx.lineTo(-2, -13);
        ctx.moveTo(6, -11);
        ctx.lineTo(10, -20);
        ctx.lineTo(2, -13);
        ctx.fill();
        ctx.stroke();
        // Glowing bomb held forward
        ctx.fillStyle = c('#1c1917');
        ctx.beginPath();
        ctx.arc(10, -5, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = c('#fde047');
        ctx.beginPath();
        ctx.arc(12, -12, 3.2 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = c('#fef08a');
        ctx.fillRect(-5, -6, 3, 2.5);
        ctx.fillRect(2, -6, 3, 2.5);
      } else {
        // Flame acolyte mage with fire robes & orbiting ember orb
        ctx.fillStyle = c('#991b1b');
        ctx.strokeStyle = INK;
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(-11, 11);
        ctx.lineTo(-7, -13);
        ctx.lineTo(0, -24);
        ctx.lineTo(7, -13);
        ctx.lineTo(11, 11);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        // Flame trim
        ctx.fillStyle = c('#f97316');
        ctx.beginPath();
        ctx.moveTo(-7, 10);
        ctx.lineTo(0, -2);
        ctx.lineTo(7, 10);
        ctx.closePath();
        ctx.fill();
        // Glowing fire orb & eyes
        ctx.fillStyle = c('#fde047');
        ctx.beginPath();
        ctx.arc(11, -10 + Math.sin(time * 5) * 2.5, 4 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillRect(-4, -15, 2.8, 2.5);
        ctx.fillRect(1.2, -15, 2.8, 2.5);
      }
      ctx.restore();
      return true;
    }
    if (id === 'ash_drake' || id === 'ice_wyvern' || id === 'bone_dragon') {
      const wing = Math.sin(time * 11 + enemy.distanceTraveled * 0.1) * 9;
      const isFire = id === 'ash_drake';
      const isIce = id === 'ice_wyvern';
      const wingCol = isFire ? '#ea580c' : isIce ? '#bae6fd' : '#4c1d95';
      const bodyCol = isFire ? '#451a03' : isIce ? '#0284c7' : '#e2e8f0';
      const eyeCol = isFire ? '#fde047' : isIce ? '#f0f9ff' : '#4ade80';
      ctx.save();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      // Wing membranes
      ctx.fillStyle = c(wingCol);
      ctx.beginPath();
      ctx.moveTo(-2, -2);
      ctx.quadraticCurveTo(-17, -16 + wing, -24, -2 + wing);
      ctx.lineTo(-14, 5 + wing * 0.4);
      ctx.lineTo(-5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(2, -2);
      ctx.quadraticCurveTo(17, -16 + wing, 24, -2 + wing);
      ctx.lineTo(14, 5 + wing * 0.4);
      ctx.lineTo(5, 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Wing bone/ice spars
      ctx.strokeStyle = c(isFire ? '#292524' : isIce ? '#f0f9ff' : '#f1f5f9');
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-2, -2);
      ctx.lineTo(-22, -2 + wing);
      ctx.moveTo(2, -2);
      ctx.lineTo(22, -2 + wing);
      ctx.stroke();
      // Wyvern body & horned head
      ctx.fillStyle = c(bodyCol);
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 1, 7.5, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, -10, 6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c(eyeCol);
      ctx.fillRect(-3.5, -12, 2.5, 2.2);
      ctx.fillRect(1, -12, 2.5, 2.2);
      ctx.restore();
      return true;
    }

    // 2. GLACIAL UNITS (Ice Monsters & Yetis)
    if (id === 'ice_elemental' || id === 'ice_monolith') {
      const isMonolith = id === 'ice_monolith';
      ctx.save();
      // Faceted crystal ice monster body
      ctx.fillStyle = c(isMonolith ? '#0369a1' : '#0ea5e9');
      ctx.strokeStyle = c('#e0f2fe');
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.lineTo(13, -8);
      ctx.lineTo(9, 10);
      ctx.lineTo(-9, 10);
      ctx.lineTo(-13, -8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Sunlit crystal facet
      ctx.fillStyle = c('#7dd3fc');
      ctx.beginPath();
      ctx.moveTo(0, -21);
      ctx.lineTo(-12, -8);
      ctx.lineTo(-2, 9);
      ctx.lineTo(0, -6);
      ctx.closePath();
      ctx.fill();
      // Orbiting frost shards for Ice Fiend
      if (isMonolith) {
        for (let k = 0; k < 2; k++) {
          const sx = Math.cos(time * 4 + k * Math.PI) * 16;
          const sy = -6 + Math.sin(time * 4 + k * Math.PI) * 4;
          ctx.fillStyle = c('#bae6fd');
          ctx.beginPath();
          ctx.moveTo(sx, sy - 6);
          ctx.lineTo(sx + 4, sy);
          ctx.lineTo(sx, sy + 6);
          ctx.lineTo(sx - 4, sy);
          ctx.closePath();
          ctx.fill();
        }
      }
      ctx.fillStyle = c('#f0f9ff');
      ctx.fillRect(-5, -11, 3.2, 2.8);
      ctx.fillRect(1.8, -11, 3.2, 2.8);
      ctx.restore();
      return true;
    }
    if (id === 'yeti_guardian' || id === 'yeti_hunter' || id === 'frost_emperor') {
      const isBoss = id === 'frost_emperor';
      const isHunter = id === 'yeti_hunter';
      const s = isBoss ? 1.62 : isHunter ? 0.92 : 1.12;
      ctx.save();
      ctx.scale(s, s);
      // Shaggy white Yeti fur silhouette
      ctx.fillStyle = c('#f0f9ff');
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(-14, 10);
      ctx.lineTo(-17, -4);
      ctx.lineTo(-13, -18);
      ctx.lineTo(0, -23);
      ctx.lineTo(13, -18);
      ctx.lineTo(17, -4);
      ctx.lineTo(14, 10);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Ice-blue Yeti face & chest plate
      ctx.fillStyle = c('#38bdf8');
      ctx.beginPath();
      ctx.ellipse(0, -13, 7.5, 6, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Heavy frost horns / boss crown
      ctx.fillStyle = c('#7dd3fc');
      ctx.beginPath();
      ctx.moveTo(-8, -18);
      ctx.lineTo(-15, isBoss ? -31 : -26);
      ctx.lineTo(-4, -20);
      ctx.moveTo(8, -18);
      ctx.lineTo(15, isBoss ? -31 : -26);
      ctx.lineTo(4, -20);
      ctx.fill();
      ctx.stroke();
      // Yeti claws / fists
      ctx.fillStyle = c('#bae6fd');
      ctx.beginPath();
      ctx.roundRect(-20, -6, 6, 11, 2);
      ctx.roundRect(14, -6 + swing * 6, 6, 11, 2);
      ctx.fill();
      ctx.stroke();
      // Glowing cyan eyes
      ctx.fillStyle = c('#0c4a6e');
      ctx.fillRect(-5, -15, 3.2, 2.5);
      ctx.fillRect(1.8, -15, 3.2, 2.5);
      ctx.restore();
      return true;
    }

    // 3. NECROPOLIS UNITS (Zombies & Skeletons)
    if (id === 'skeleton_warrior' || id === 'skeleton_mage' || id === 'necrolord') {
      const isBoss = id === 'necrolord';
      const isMage = id === 'skeleton_mage';
      const s = isBoss ? 1.55 : 1.0;
      ctx.save();
      ctx.scale(s, s);
      // Tattered dark robe / cloak
      ctx.fillStyle = c(isBoss ? '#3b0764' : isMage ? '#581c87' : '#334155');
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-10, 11);
      ctx.lineTo(-8, -10);
      ctx.lineTo(8, -10);
      ctx.lineTo(10, 11);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Ribcage bones
      ctx.fillStyle = c('#e2e8f0');
      ctx.fillRect(-5, -8, 10, 2.2);
      ctx.fillRect(-4.5, -4, 9, 2.2);
      ctx.fillRect(-4, 0, 8, 2.2);
      // Skull
      ctx.beginPath();
      ctx.arc(0, -16, 7.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Horned crown for boss / mage hood spikes
      if (isBoss || isMage) {
        ctx.fillStyle = c('#4ade80');
        ctx.beginPath();
        ctx.moveTo(-6, -21);
        ctx.lineTo(-12, -31);
        ctx.lineTo(-2, -23);
        ctx.moveTo(6, -21);
        ctx.lineTo(12, -31);
        ctx.lineTo(2, -23);
        ctx.fill();
        ctx.stroke();
      }
      // Weapon: Sword/Shield or Necro Staff/Scythe
      if (isMage || isBoss) {
        ctx.strokeStyle = c('#94a3b8');
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(11, 8);
        ctx.lineTo(13, -22 + swing * 5);
        ctx.stroke();
        ctx.fillStyle = c('#4ade80');
        ctx.beginPath();
        ctx.arc(13, -23 + swing * 5, 3.8 * pulse, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = c('#64748b');
        ctx.beginPath();
        ctx.arc(-10, -1, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = c('#cbd5e1');
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.moveTo(9, 2);
        ctx.lineTo(14, -12 + swing * 6);
        ctx.stroke();
      }
      // Eye sockets
      ctx.fillStyle = c(isBoss || isMage ? '#4ade80' : '#0f172a');
      ctx.fillRect(-4.2, -17.5, 2.8, 2.8);
      ctx.fillRect(1.4, -17.5, 2.8, 2.8);
      ctx.restore();
      return true;
    }
    if (id === 'zombie_brute' || id === 'zombie_runner') {
      const isBrute = id === 'zombie_brute';
      const s = isBrute ? 1.15 : 0.96;
      ctx.save();
      ctx.scale(s, s);
      // Rotting green-grey zombie torso
      ctx.fillStyle = c(isBrute ? '#4d7c0f' : '#3f6212');
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.roundRect(-11, -12, 22, 22, 5);
      ctx.fill();
      ctx.stroke();
      // Exposed rib slash & toxic pustule
      ctx.fillStyle = c('#d9f99d');
      ctx.fillRect(-6, -3, 7, 2);
      ctx.fillRect(-5, 1, 6, 2);
      ctx.fillStyle = c('#a3e635');
      ctx.beginPath();
      ctx.arc(5, -2, 2.5, 0, Math.PI * 2);
      ctx.fill();
      // Zombie head & outstretched arms
      ctx.fillStyle = c('#65a30d');
      ctx.beginPath();
      ctx.arc(0, -17, 7, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c('#4d7c0f');
      ctx.beginPath();
      ctx.roundRect(8, -11 + swing * 4, 9, 4.5, 2);
      ctx.roundRect(-15, -9, 7, 4.5, 2);
      ctx.fill();
      ctx.stroke();
      // Glowing toxic eyes
      ctx.fillStyle = c('#fef08a');
      ctx.fillRect(-4, -18.5, 2.6, 2.2);
      ctx.fillRect(1.5, -18.5, 2.6, 2.2);
      ctx.restore();
      return true;
    }

    // 4. MECHANIC CITY UNITS (Robots, Mechs, Drones)
    if (id === 'mecha_scout' || id === 'mecha_sniper' || id === 'mecha_striker') {
      const isSniper = id === 'mecha_sniper';
      const isStriker = id === 'mecha_striker';
      ctx.save();
      // Metallic chassis
      ctx.fillStyle = c(isStriker ? '#1e293b' : isSniper ? '#0f172a' : '#475569');
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-10, -14, 20, 22, 4);
      ctx.fill();
      ctx.stroke();
      // Titanium trim / hazard stripe
      ctx.fillStyle = c(isStriker ? '#facc15' : '#38bdf8');
      ctx.fillRect(-8, -2, 16, 3);
      // Glowing cyber visor
      ctx.fillStyle = c(isSniper ? '#22d3ee' : isStriker ? '#f59e0b' : '#38bdf8');
      ctx.fillRect(-6, -11, 12, 4);
      // Antenna or Railgun barrel
      ctx.strokeStyle = c('#94a3b8');
      ctx.lineWidth = 2;
      if (isSniper) {
        ctx.beginPath();
        ctx.moveTo(6, -6);
        ctx.lineTo(18, -8);
        ctx.stroke();
        ctx.fillStyle = c('#22d3ee');
        ctx.beginPath();
        ctx.arc(18, -8, 2.5 * pulse, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.beginPath();
        ctx.moveTo(-4, -14);
        ctx.lineTo(-4, -22);
        ctx.stroke();
      }
      // Treads / hover thrusters
      ctx.fillStyle = c('#1e293b');
      ctx.fillRect(-11, 7, 8, 5);
      ctx.fillRect(3, 7, 8, 5);
      ctx.restore();
      return true;
    }
    if (id === 'mecha_tank' || id === 'mecha_overlord') {
      const isBoss = id === 'mecha_overlord';
      const s = isBoss ? 1.62 : 1.08;
      ctx.save();
      ctx.scale(s, s);
      // Heavy steel legs
      ctx.fillStyle = c('#1e293b');
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.fillRect(-12, 6, 8, 9);
      ctx.strokeRect(-12, 6, 8, 9);
      ctx.fillRect(4, 6, 8, 9);
      ctx.strokeRect(4, 6, 8, 9);
      // Armored mech hull
      ctx.fillStyle = c('#334155');
      ctx.beginPath();
      ctx.roundRect(-15, -20, 30, 28, 4);
      ctx.fill();
      ctx.stroke();
      // Shoulder cannon pods (larger on Boss)
      ctx.fillStyle = c('#f59e0b');
      ctx.beginPath();
      ctx.roundRect(-21, -21, 7, 13, 2);
      ctx.roundRect(14, -21, 7, 13, 2);
      ctx.fill();
      ctx.stroke();
      // Glowing plasma chest reactor & visor
      ctx.fillStyle = c('#38bdf8');
      ctx.beginPath();
      ctx.arc(0, -5, isBoss ? 5.5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#e0f2fe');
      ctx.fillRect(-8, -16, 16, 4);
      ctx.restore();
      return true;
    }
    if (id === 'mecha_drone') {
      const rotorSpin = Math.sin(time * 24) * 8;
      ctx.save();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      // Rotor arms
      ctx.beginPath();
      ctx.moveTo(-18, -4);
      ctx.lineTo(18, -4);
      ctx.stroke();
      // Spinning rotor blurs
      ctx.strokeStyle = c('#bae6fd');
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-18 - Math.abs(rotorSpin), -6);
      ctx.lineTo(-18 + Math.abs(rotorSpin), -6);
      ctx.moveTo(18 - Math.abs(rotorSpin), -6);
      ctx.lineTo(18 + Math.abs(rotorSpin), -6);
      ctx.stroke();
      // Central drone fuselage
      ctx.fillStyle = c('#475569');
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.ellipse(0, 0, 10, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      // Glowing cyan sensor eye
      ctx.fillStyle = c('#38bdf8');
      ctx.beginPath();
      ctx.arc(0, 0, 3.8 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return true;
    }

    // 5. ANCIENT EGYPTIAN MYTHOLOGY UNITS (Outline-free layered fills)
    if (id === 'egypt_mummy') {
      const stride = anim.isMoving ? Math.sin(anim.walkPhase) * 4 : 0;
      ctx.save();
      // Legs wrapped in linen
      ctx.fillStyle = c('#b8a484');
      ctx.beginPath();
      ctx.roundRect(-7 + stride * 0.5, 4, 5.5, 11, 2.5);
      ctx.roundRect(1.5 - stride * 0.5, 4, 5.5, 11, 2.5);
      ctx.fill();
      // Torso base & darker shadow band
      ctx.fillStyle = c('#d6c3a5');
      ctx.beginPath();
      ctx.roundRect(-8.5, -14, 17, 20, 5);
      ctx.fill();
      // Overlapping bandage wraps (no outlines)
      ctx.fillStyle = c('#efe4ce');
      ctx.beginPath();
      ctx.roundRect(-8.5, -11, 17, 3.2, 1.5);
      ctx.roundRect(-8.2, -5.5, 16.4, 3, 1.5);
      ctx.roundRect(-8.5, 0, 17, 3.2, 1.5);
      ctx.fill();
      // Teal Egyptian collar (usekh)
      ctx.fillStyle = c('#0d9488');
      ctx.beginPath();
      ctx.ellipse(0, -13, 8.5, 3.5, 0, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = c('#f59e0b');
      ctx.beginPath();
      ctx.ellipse(0, -13, 6.2, 2.2, 0, 0, Math.PI);
      ctx.fill();
      // Trailing loose bandage ribbon
      const wave = Math.sin(time * 7 + enemy.distanceTraveled * 0.1) * 3;
      ctx.fillStyle = c('#e5d6bc');
      ctx.beginPath();
      ctx.moveTo(-8, -8);
      ctx.quadraticCurveTo(-15, -6 + wave, -19, -2 + wave);
      ctx.quadraticCurveTo(-14, 0 + wave * 0.5, -8, -5);
      ctx.closePath();
      ctx.fill();
      // Outstretched mummy arms + khopesh-style bandaged fist
      ctx.fillStyle = c('#c8b496');
      ctx.beginPath();
      ctx.roundRect(4, -10 + swing * 2, 10, 4.2, 2);
      ctx.fill();
      ctx.fillStyle = c('#efe4ce');
      ctx.beginPath();
      ctx.roundRect(8, -10.2 + swing * 2, 3, 4.6, 1);
      ctx.fill();
      // Wrapped head
      ctx.fillStyle = c('#d6c3a5');
      ctx.beginPath();
      ctx.arc(0, -20.5, 7.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#efe4ce');
      ctx.beginPath();
      ctx.roundRect(-7.2, -26, 14.4, 3, 1.5);
      ctx.roundRect(-7.4, -19.2, 14.8, 3.2, 1.5);
      ctx.fill();
      // Glowing teal cursed eyes
      ctx.fillStyle = c('#0f172a');
      ctx.beginPath();
      ctx.roundRect(-5.5, -22.2, 11, 3.4, 1.5);
      ctx.fill();
      ctx.fillStyle = c('#2dd4bf');
      ctx.beginPath();
      ctx.arc(-2.5, -20.5, 1.5, 0, Math.PI * 2);
      ctx.arc(2.5, -20.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return true;
    }

    if (id === 'egypt_anubis_guard') {
      const stride = anim.isMoving ? Math.sin(anim.walkPhase) * 4 : 0;
      ctx.save();
      // Dark legs & golden greaves
      ctx.fillStyle = c('#1e293b');
      ctx.beginPath();
      ctx.roundRect(-8 + stride * 0.45, 3, 6.2, 13, 2.5);
      ctx.roundRect(2 - stride * 0.45, 3, 6.2, 13, 2.5);
      ctx.fill();
      ctx.fillStyle = c('#f59e0b');
      ctx.beginPath();
      ctx.roundRect(-8.2 + stride * 0.45, 8, 6.6, 4.5, 1.5);
      ctx.roundRect(1.8 - stride * 0.45, 8, 6.6, 4.5, 1.5);
      ctx.fill();
      // White pleated kilt (shendyt) with gold belt
      ctx.fillStyle = c('#f1f5f9');
      ctx.beginPath();
      ctx.moveTo(-10, -3);
      ctx.lineTo(10, -3);
      ctx.lineTo(11, 7);
      ctx.lineTo(-11, 7);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c('#f59e0b');
      ctx.beginPath();
      ctx.roundRect(-10.5, -5, 21, 3.6, 1.5);
      ctx.fill();
      ctx.fillStyle = c('#0284c7');
      ctx.beginPath();
      ctx.roundRect(-2.5, -3, 5, 9, 1);
      ctx.fill();
      // Armored obsidian-blue chest & gold collar
      ctx.fillStyle = c('#0f172a');
      ctx.beginPath();
      ctx.moveTo(-11, -3);
      ctx.lineTo(-13, -17);
      ctx.lineTo(13, -17);
      ctx.lineTo(11, -3);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c('#fbbf24');
      ctx.beginPath();
      ctx.ellipse(0, -16.5, 12.5, 5.2, 0, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = c('#1d4ed8');
      ctx.beginPath();
      ctx.ellipse(0, -16.5, 8.8, 3.3, 0, 0, Math.PI);
      ctx.fill();
      // Golden spear / was-scepter
      ctx.save();
      ctx.translate(11, -10);
      ctx.rotate(-0.2 + swing * 0.9);
      ctx.fillStyle = c('#d97706');
      ctx.beginPath();
      ctx.roundRect(-1.8, -22, 3.6, 36, 1.5);
      ctx.fill();
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.moveTo(0, -32);
      ctx.lineTo(4.8, -20);
      ctx.lineTo(-4.8, -20);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      // Shield on off-hand
      ctx.fillStyle = c('#d97706');
      ctx.beginPath();
      ctx.moveTo(-14, -18);
      ctx.quadraticCurveTo(-8, -21, -2, -18);
      ctx.lineTo(-3, -2);
      ctx.quadraticCurveTo(-8, 2, -13, -2);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c('#1e3a8a');
      ctx.beginPath();
      ctx.roundRect(-11.5, -15, 7, 11, 2);
      ctx.fill();
      // Jackal head (Anubis) with tall upright ears
      ctx.fillStyle = c('#0f172a');
      ctx.beginPath();
      ctx.moveTo(-6.5, -24);
      ctx.lineTo(-8, -39);
      ctx.lineTo(-2, -26);
      ctx.closePath();
      ctx.moveTo(6.5, -24);
      ctx.lineTo(8, -39);
      ctx.lineTo(2, -26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c('#f59e0b');
      ctx.beginPath();
      ctx.moveTo(-5.5, -26);
      ctx.lineTo(-6.5, -35);
      ctx.lineTo(-3.2, -26);
      ctx.closePath();
      ctx.moveTo(5.5, -26);
      ctx.lineTo(6.5, -35);
      ctx.lineTo(3.2, -26);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c('#1e293b');
      ctx.beginPath();
      ctx.ellipse(0, -23, 7.5, 6.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Jackal snout
      ctx.beginPath();
      ctx.moveTo(2, -24.5);
      ctx.lineTo(12, -21);
      ctx.lineTo(10, -18);
      ctx.lineTo(2, -19.5);
      ctx.closePath();
      ctx.fill();
      // Glowing amber eye
      ctx.fillStyle = c('#fbbf24');
      ctx.beginPath();
      ctx.arc(3.5, -23.5, 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return true;
    }

    if (id === 'egypt_sand_archer') {
      const stride = anim.isMoving ? Math.sin(anim.walkPhase) * 4.5 : 0;
      const draw = anim.swingTimer > 0 ? Math.sin(Math.min(1, anim.swingTimer / 0.25) * Math.PI) * 3 : 0;
      ctx.save();
      // Legs
      ctx.fillStyle = c('#92400e');
      ctx.beginPath();
      ctx.roundRect(-6 + stride * 0.5, 4, 4.8, 11, 2);
      ctx.roundRect(1.5 - stride * 0.5, 4, 4.8, 11, 2);
      ctx.fill();
      // Flowing sun scarf / cape
      const capeWave = Math.sin(time * 8 + enemy.distanceTraveled * 0.12) * 3;
      ctx.fillStyle = c('#ea580c');
      ctx.beginPath();
      ctx.moveTo(-6, -15);
      ctx.quadraticCurveTo(-15, -8 + capeWave, -17, 2 + capeWave);
      ctx.lineTo(-7, 2);
      ctx.closePath();
      ctx.fill();
      // Bronze tunic
      ctx.fillStyle = c('#d97706');
      ctx.beginPath();
      ctx.roundRect(-7.5, -14, 15, 19, 4);
      ctx.fill();
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.roundRect(-7.5, -2, 15, 3, 1.5);
      ctx.fill();
      // Head with linen desert hood & gold band
      ctx.fillStyle = c('#78350f');
      ctx.beginPath();
      ctx.arc(0, -21, 7.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#f59e0b');
      ctx.beginPath();
      ctx.arc(0, -22, 7.6, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.roundRect(-7.4, -23.5, 14.8, 2.2, 1);
      ctx.fill();
      // Eyes
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.arc(2.5, -20.5, 1.3, 0, Math.PI * 2);
      ctx.fill();
      // Golden recurve sun bow
      ctx.save();
      ctx.translate(8 - draw * 0.4, -9);
      ctx.fillStyle = c('#fbbf24');
      ctx.beginPath();
      ctx.arc(-2, 0, 12.5, -1.15, 1.15);
      ctx.arc(-5, 0, 12, 1.15, -1.15, true);
      ctx.closePath();
      ctx.fill();
      // Sun-tipped arrow
      ctx.fillStyle = c('#fef9c3');
      ctx.beginPath();
      ctx.roundRect(-4 - draw, -1, 14, 2, 1);
      ctx.fill();
      ctx.restore();
      ctx.restore();
      return true;
    }

    if (id === 'egypt_scarab') {
      const scuttle = Math.sin(time * 20 + enemy.distanceTraveled * 0.25) * 3.5;
      ctx.save();
      // 6 quick golden legs
      ctx.fillStyle = c('#b45309');
      for (let i = -1; i <= 1; i++) {
        const legOff = i % 2 === 0 ? scuttle : -scuttle;
        ctx.beginPath();
        ctx.roundRect(i * 6 - 1.5, 2 + legOff * 0.4, 3, 9, 1.5);
        ctx.roundRect(i * 6 - 1.5, -11 - legOff * 0.4, 3, 7, 1.5);
        ctx.fill();
      }
      // Iridescent golden-turquoise carapace
      const grad = ctx.createRadialGradient(-3, -6, 2, 0, 0, 14);
      grad.addColorStop(0, c('#fef08a'));
      grad.addColorStop(0.55, c('#f59e0b'));
      grad.addColorStop(1, c('#92400e'));
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(0, -2, 13.5, 9.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Turquoise dorsal wing seam & sun gem
      ctx.fillStyle = c('#06b6d4');
      ctx.beginPath();
      ctx.ellipse(0, -2, 9.5, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.roundRect(-11, -3, 18, 2, 1);
      ctx.fill();
      ctx.fillStyle = c('#67e8f9');
      ctx.beginPath();
      ctx.arc(-2, -2, 3.2 * pulse, 0, Math.PI * 2);
      ctx.fill();
      // Front mandibles & rolling mini sun-orb
      ctx.fillStyle = c('#fbbf24');
      ctx.beginPath();
      ctx.moveTo(11, -5);
      ctx.lineTo(17, -7);
      ctx.lineTo(14, -2);
      ctx.closePath();
      ctx.moveTo(11, 1);
      ctx.lineTo(17, 3);
      ctx.lineTo(14, -1);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.arc(17.5, -2, 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return true;
    }

    if (id === 'egypt_thoth_priest') {
      const hover = Math.sin(time * 4.5 + enemy.distanceTraveled * 0.08) * 2.5;
      ctx.save();
      ctx.translate(0, hover);
      // Floating royal lapis robes
      ctx.fillStyle = c('#1e3a8a');
      ctx.beginPath();
      ctx.moveTo(-11, 12);
      ctx.lineTo(-8, -14);
      ctx.lineTo(8, -14);
      ctx.lineTo(11, 12);
      ctx.quadraticCurveTo(0, 15, -11, 12);
      ctx.closePath();
      ctx.fill();
      // Golden stole down the front
      ctx.fillStyle = c('#f59e0b');
      ctx.beginPath();
      ctx.roundRect(-3.2, -13, 6.4, 24, 2);
      ctx.fill();
      ctx.fillStyle = c('#38bdf8');
      ctx.beginPath();
      ctx.roundRect(-1.4, -10, 2.8, 18, 1);
      ctx.fill();
      // White ibis-feather collar
      ctx.fillStyle = c('#f8fafc');
      ctx.beginPath();
      ctx.ellipse(0, -14, 10.5, 4.2, 0, 0, Math.PI);
      ctx.fill();
      // Ibis head (Thoth) with curved beak & lunar disc
      ctx.fillStyle = c('#e2e8f0');
      ctx.beginPath();
      ctx.arc(0, -22, 6.8, 0, Math.PI * 2);
      ctx.fill();
      // Curved ibis beak
      ctx.fillStyle = c('#1e293b');
      ctx.beginPath();
      ctx.moveTo(4, -23.5);
      ctx.quadraticCurveTo(13, -22, 15, -14);
      ctx.quadraticCurveTo(11, -18, 4, -19.5);
      ctx.closePath();
      ctx.fill();
      // Gold lunar disc & crescent crown
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.arc(0, -32.5, 4.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#fbbf24');
      ctx.beginPath();
      ctx.arc(0, -31.5, 5.8, 0.25, Math.PI - 0.25);
      ctx.arc(0, -33.2, 4.6, Math.PI - 0.25, 0.25, true);
      ctx.closePath();
      ctx.fill();
      // Glowing cyan eye
      ctx.fillStyle = c('#38bdf8');
      ctx.beginPath();
      ctx.arc(2.5, -22.5, 1.5, 0, Math.PI * 2);
      ctx.fill();
      // Arcane staff with glowing eye-of-horus orb
      ctx.save();
      ctx.translate(12, -8);
      ctx.rotate(swing * 0.45);
      ctx.fillStyle = c('#fbbf24');
      ctx.beginPath();
      ctx.roundRect(-1.5, -20, 3, 32, 1.5);
      ctx.fill();
      const orbGrad = ctx.createRadialGradient(0, -23, 1, 0, -23, 7);
      orbGrad.addColorStop(0, '#ffffff');
      orbGrad.addColorStop(0.5, c('#38bdf8'));
      orbGrad.addColorStop(1, 'rgba(29, 78, 216, 0)');
      ctx.fillStyle = orbGrad;
      ctx.beginPath();
      ctx.arc(0, -23, 7 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.restore();
      return true;
    }

    if (id === 'egypt_bastet_runner') {
      const stride = anim.isMoving ? Math.sin(anim.walkPhase * 1.4) * 5.5 : 0;
      ctx.save();
      // Agile tail waving behind
      const tailWave = Math.sin(time * 12 + enemy.distanceTraveled * 0.2) * 4;
      ctx.fillStyle = c('#431407');
      ctx.beginPath();
      ctx.moveTo(-6, 0);
      ctx.quadraticCurveTo(-18, -2 + tailWave, -21, -11 + tailWave);
      ctx.quadraticCurveTo(-17, -11 + tailWave, -15, -3 + tailWave * 0.4);
      ctx.lineTo(-5, 3);
      ctx.closePath();
      ctx.fill();
      // Nimble legs
      ctx.fillStyle = c('#7c2d12');
      ctx.beginPath();
      ctx.roundRect(-6.5 + stride * 0.6, 3, 4.6, 11, 2);
      ctx.roundRect(2 - stride * 0.6, 3, 4.6, 11, 2);
      ctx.fill();
      // Sleek dark-bronze body & golden waist sash
      ctx.fillStyle = c('#431407');
      ctx.beginPath();
      ctx.roundRect(-7, -14, 14, 19, 5);
      ctx.fill();
      ctx.fillStyle = c('#facc15');
      ctx.beginPath();
      ctx.roundRect(-7.5, -2, 15, 3, 1.5);
      ctx.ellipse(0, -13, 8, 3.2, 0, 0, Math.PI);
      ctx.fill();
      // Twin curved golden khopesh daggers
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.moveTo(7, -8 + swing * 4);
      ctx.quadraticCurveTo(16, -12 + swing * 4, 18, -3 + swing * 4);
      ctx.quadraticCurveTo(12, -5 + swing * 4, 7, -4 + swing * 4);
      ctx.closePath();
      ctx.fill();
      // Cat-head (Bastet) with sleek triangular ears
      ctx.fillStyle = c('#1c1917');
      ctx.beginPath();
      ctx.arc(0, -21, 7.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-6, -24);
      ctx.lineTo(-8, -34);
      ctx.lineTo(-1, -27);
      ctx.closePath();
      ctx.moveTo(6, -24);
      ctx.lineTo(8, -34);
      ctx.lineTo(1, -27);
      ctx.closePath();
      ctx.fill();
      // Gold ear rings & glowing emerald-gold eyes
      ctx.fillStyle = c('#facc15');
      ctx.beginPath();
      ctx.arc(-6, -29, 1.4, 0, Math.PI * 2);
      ctx.arc(6, -29, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#fde047');
      ctx.beginPath();
      ctx.ellipse(-2.5, -21.2, 1.8, 1.1, -0.2, 0, Math.PI * 2);
      ctx.ellipse(2.5, -21.2, 1.8, 1.1, 0.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return true;
    }

    if (id === 'egypt_horus_falcon') {
      const flap = Math.sin(time * 13 + enemy.distanceTraveled * 0.1) * 11;
      ctx.save();
      // Left & right golden-tipped falcon wings
      const drawWing = (dir: number) => {
        ctx.fillStyle = c('#b45309');
        ctx.beginPath();
        ctx.moveTo(dir * 4, -2);
        ctx.quadraticCurveTo(dir * 18, -14 + flap, dir * 27, -6 + flap * 1.15);
        ctx.lineTo(dir * 21, 2 + flap * 0.7);
        ctx.lineTo(dir * 14, 5 + flap * 0.45);
        ctx.lineTo(dir * 5, 4);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = c('#38bdf8');
        ctx.beginPath();
        ctx.moveTo(dir * 12, -4 + flap * 0.5);
        ctx.lineTo(dir * 25, -5 + flap * 1.1);
        ctx.lineTo(dir * 19, 1 + flap * 0.65);
        ctx.closePath();
        ctx.fill();
      };
      drawWing(-1);
      drawWing(1);
      // Fan tail feathers
      ctx.fillStyle = c('#78350f');
      ctx.beginPath();
      ctx.moveTo(-14, 6);
      ctx.lineTo(-4, 1);
      ctx.lineTo(4, 1);
      ctx.lineTo(-6, 13);
      ctx.closePath();
      ctx.fill();
      // Sleek golden-armored falcon torso
      ctx.fillStyle = c('#d97706');
      ctx.beginPath();
      ctx.ellipse(0, 0, 10.5, 6.2, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.ellipse(2, 1.5, 6.5, 3.2, -0.1, 0, Math.PI * 2);
      ctx.fill();
      // Falcon head, sun-disc crest & hooked golden beak
      ctx.fillStyle = c('#f8fafc');
      ctx.beginPath();
      ctx.arc(9.5, -3.5, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#fbbf24');
      ctx.beginPath();
      ctx.moveTo(13.5, -4.5);
      ctx.quadraticCurveTo(19, -4, 17, 0.5);
      ctx.lineTo(13.2, -1.5);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c('#38bdf8');
      ctx.beginPath();
      ctx.arc(11, -4.2, 1.4, 0, Math.PI * 2);
      ctx.fill();
      // Tiny glowing sun halo above head
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.arc(9.5, -11.5, 2.8 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return true;
    }

    if (id === 'egypt_pharaoh') {
      const float = Math.sin(time * 3.5) * 2.5;
      ctx.save();
      ctx.scale(1.38, 1.38);
      ctx.translate(0, float - 4);
      // Radiant golden sun aura behind Pharaoh
      const aura = ctx.createRadialGradient(0, -16, 4, 0, -16, 28);
      aura.addColorStop(0, 'rgba(254, 240, 138, 0.55)');
      aura.addColorStop(0.55, 'rgba(245, 158, 11, 0.22)');
      aura.addColorStop(1, 'rgba(245, 158, 11, 0)');
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.arc(0, -16, 28 * pulse, 0, Math.PI * 2);
      ctx.fill();
      // Royal white-and-gold robe & lapis apron
      ctx.fillStyle = c('#fefce8');
      ctx.beginPath();
      ctx.moveTo(-12, 14);
      ctx.lineTo(-10, -14);
      ctx.lineTo(10, -14);
      ctx.lineTo(12, 14);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c('#1d4ed8');
      ctx.beginPath();
      ctx.moveTo(-5.5, -2);
      ctx.lineTo(5.5, -2);
      ctx.lineTo(7, 13);
      ctx.lineTo(-7, 13);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c('#f59e0b');
      ctx.beginPath();
      ctx.roundRect(-10.5, -4, 21, 3.8, 1.5);
      ctx.roundRect(-2.5, -2, 5, 15, 1);
      ctx.fill();
      // Broad gold & turquoise royal collar
      ctx.fillStyle = c('#fbbf24');
      ctx.beginPath();
      ctx.ellipse(0, -14, 13.5, 5.8, 0, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = c('#0d9488');
      ctx.beginPath();
      ctx.ellipse(0, -14, 10.2, 3.8, 0, 0, Math.PI);
      ctx.fill();
      // Crossed golden crook & flail / sun scepter
      ctx.save();
      ctx.translate(12, -10);
      ctx.rotate(-0.15 + swing * 0.65);
      ctx.fillStyle = c('#f59e0b');
      ctx.beginPath();
      ctx.roundRect(-1.8, -22, 3.6, 36, 1.5);
      ctx.fill();
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.arc(0, -24, 5.2 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Iconic Nemes striped headdress (gold & lapis blue)
      ctx.fillStyle = c('#f59e0b');
      ctx.beginPath();
      ctx.moveTo(-13, -15);
      ctx.lineTo(-10, -29);
      ctx.quadraticCurveTo(0, -35, 10, -29);
      ctx.lineTo(13, -15);
      ctx.lineTo(8, -12);
      ctx.lineTo(8, -22);
      ctx.lineTo(-8, -22);
      ctx.lineTo(-8, -12);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c('#1d4ed8');
      ctx.beginPath();
      ctx.roundRect(-10.5, -26, 21, 2.4, 1);
      ctx.roundRect(-11.8, -20.5, 23.6, 2.4, 1);
      ctx.fill();
      // Golden death-mask face
      ctx.fillStyle = c('#fbbf24');
      ctx.beginPath();
      ctx.arc(0, -22.5, 6.8, 0, Math.PI * 2);
      ctx.fill();
      // Glowing blue-white pharaoh eyes & royal beard
      ctx.fillStyle = c('#1d4ed8');
      ctx.beginPath();
      ctx.roundRect(-1.8, -16, 3.6, 7.5, 1.2);
      ctx.fill();
      ctx.fillStyle = c('#38bdf8');
      ctx.beginPath();
      ctx.arc(-2.5, -23, 1.4, 0, Math.PI * 2);
      ctx.arc(2.5, -23, 1.4, 0, Math.PI * 2);
      ctx.fill();
      // Cobra uraeus crest on forehead
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.ellipse(0, -31.5, 2.4, 4.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return true;
    }

    if (id === 'egypt_sphinx') {
      const stomp = anim.isMoving ? Math.sin(anim.walkPhase * 0.7) * 2.5 : 0;
      ctx.save();
      ctx.scale(1.48, 1.48);
      // Heavy sandstone lion hind body & front paws
      ctx.fillStyle = c('#a8a29e');
      ctx.beginPath();
      ctx.roundRect(-20, -6, 30, 15, 6);
      ctx.fill();
      ctx.fillStyle = c('#d6d3d1');
      ctx.beginPath();
      ctx.roundRect(-18, 4 + stomp * 0.4, 9, 8, 3);
      ctx.roundRect(6, 4 - stomp * 0.4, 15, 8, 3);
      ctx.fill();
      // Golden lion chest collar
      ctx.fillStyle = c('#d97706');
      ctx.beginPath();
      ctx.ellipse(4, -5, 10, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#0d9488');
      ctx.beginPath();
      ctx.ellipse(5, -5, 7, 5, 0, 0, Math.PI);
      ctx.fill();
      // Monumental sculpted sandstone Nemes headdress
      ctx.fillStyle = c('#c7b99e');
      ctx.beginPath();
      ctx.moveTo(-4, -8);
      ctx.lineTo(-2, -24);
      ctx.quadraticCurveTo(8, -29, 17, -23);
      ctx.lineTo(18, -8);
      ctx.closePath();
      ctx.fill();
      // Golden stripes carved onto the Sphinx headdress
      ctx.fillStyle = c('#f59e0b');
      ctx.beginPath();
      ctx.roundRect(-1, -21, 17.5, 2.5, 1);
      ctx.roundRect(-2.5, -15, 19.5, 2.5, 1);
      ctx.fill();
      // Chiseled Sphinx face with glowing amber eyes
      ctx.fillStyle = c('#e7dfd0');
      ctx.beginPath();
      ctx.arc(8.5, -17.5, 6.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#fbbf24');
      ctx.beginPath();
      ctx.arc(6.5, -18.5, 1.5 * pulse, 0, Math.PI * 2);
      ctx.arc(11, -18.5, 1.5 * pulse, 0, Math.PI * 2);
      ctx.fill();
      // Curved sandstone tail
      ctx.fillStyle = c('#78716c');
      ctx.beginPath();
      ctx.moveTo(-18, -2);
      ctx.quadraticCurveTo(-26, -6, -24, -14);
      ctx.quadraticCurveTo(-20, -14, -20, -7);
      ctx.closePath();
      ctx.fill();
      // Floating golden sun rune on back
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.arc(-7, -11, 3.2 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return true;
    }

    // 6. ABYSSAL CORAL TEMPLE UNITS (Outline-free layered fills)
    if (id === 'abyss_murloc') {
      const stride = anim.isMoving ? Math.sin(anim.walkPhase) * 4.5 : 0;
      ctx.save();
      // Webbed feet
      ctx.fillStyle = c('#0e7490');
      ctx.beginPath();
      ctx.roundRect(-7 + stride * 0.5, 4, 5.5, 10, 2.5);
      ctx.roundRect(1.5 - stride * 0.5, 4, 5.5, 10, 2.5);
      ctx.fill();
      // Dorsal bioluminescent fin crest
      ctx.fillStyle = c('#14b8a6');
      ctx.beginPath();
      ctx.moveTo(-4, -27);
      ctx.lineTo(-10, -18);
      ctx.lineTo(-11, -5);
      ctx.lineTo(-3, -10);
      ctx.closePath();
      ctx.fill();
      // Muscular deep-teal torso & pale seafoam belly
      ctx.fillStyle = c('#0e7490');
      ctx.beginPath();
      ctx.ellipse(0, -5, 9.5, 11.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#5eead4');
      ctx.beginPath();
      ctx.ellipse(1.5, -3, 5.5, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      // Coral bone spear
      ctx.save();
      ctx.translate(8, -6);
      ctx.rotate(-0.25 + swing * 0.85);
      ctx.fillStyle = c('#0f766e');
      ctx.beginPath();
      ctx.roundRect(-1.4, -17, 2.8, 28, 1.4);
      ctx.fill();
      ctx.fillStyle = c('#fb7185');
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(3.8, -14);
      ctx.lineTo(-3.8, -14);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      // Rounded fish-man head & glowing yellow eyes
      ctx.fillStyle = c('#0891b2');
      ctx.beginPath();
      ctx.ellipse(1, -19, 8.8, 7.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.arc(3.8, -20.5, 2.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#0f172a');
      ctx.beginPath();
      ctx.arc(4.5, -20.5, 1.1, 0, Math.PI * 2);
      ctx.fill();
      // Cheek gill slits
      ctx.fillStyle = c('#fb7185');
      ctx.beginPath();
      ctx.roundRect(-4.5, -18, 2, 4, 1);
      ctx.roundRect(-2, -18, 1.8, 3.6, 1);
      ctx.fill();
      ctx.restore();
      return true;
    }

    if (id === 'abyss_coral_golem') {
      const stomp = anim.isMoving ? Math.sin(anim.walkPhase * 0.8) * 3 : 0;
      ctx.save();
      // Heavy reef stone legs
      ctx.fillStyle = c('#475569');
      ctx.beginPath();
      ctx.roundRect(-11 + stomp * 0.4, 4, 8, 12, 3);
      ctx.roundRect(3 - stomp * 0.4, 4, 8, 12, 3);
      ctx.fill();
      // Massive reef-stone torso
      ctx.fillStyle = c('#334155');
      ctx.beginPath();
      ctx.moveTo(-14, 7);
      ctx.lineTo(-17, -12);
      ctx.lineTo(-8, -24);
      ctx.lineTo(8, -24);
      ctx.lineTo(17, -12);
      ctx.lineTo(14, 7);
      ctx.closePath();
      ctx.fill();
      // Branching crimson-pink coral horns on shoulders & crown
      ctx.fillStyle = c('#e11d48');
      ctx.beginPath();
      ctx.moveTo(-13, -18);
      ctx.lineTo(-20, -30);
      ctx.lineTo(-13, -24);
      ctx.lineTo(-11, -33);
      ctx.lineTo(-7, -21);
      ctx.closePath();
      ctx.moveTo(13, -18);
      ctx.lineTo(20, -30);
      ctx.lineTo(13, -24);
      ctx.lineTo(11, -33);
      ctx.lineTo(7, -21);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c('#fb7185');
      ctx.beginPath();
      ctx.arc(-11, -33, 2.4, 0, Math.PI * 2);
      ctx.arc(11, -33, 2.4, 0, Math.PI * 2);
      ctx.arc(-19.5, -29.5, 2.2, 0, Math.PI * 2);
      ctx.arc(19.5, -29.5, 2.2, 0, Math.PI * 2);
      ctx.fill();
      // Glowing cyan abyssal rune core on chest
      const core = ctx.createRadialGradient(0, -10, 1, 0, -10, 8);
      core.addColorStop(0, '#ffffff');
      core.addColorStop(0.45, c('#22d3ee'));
      core.addColorStop(1, 'rgba(14, 116, 144, 0)');
      ctx.fillStyle = core;
      ctx.beginPath();
      ctx.arc(0, -10, 8 * pulse, 0, Math.PI * 2);
      ctx.fill();
      // Glowing eyes
      ctx.fillStyle = c('#67e8f9');
      ctx.beginPath();
      ctx.roundRect(-6.5, -19.5, 4.5, 2.6, 1.2);
      ctx.roundRect(2, -19.5, 4.5, 2.6, 1.2);
      ctx.fill();
      ctx.restore();
      return true;
    }

    if (id === 'abyss_nautilus_archer') {
      const hover = Math.sin(time * 4 + enemy.distanceTraveled * 0.08) * 2.2;
      const draw = anim.swingTimer > 0 ? Math.sin(Math.min(1, anim.swingTimer / 0.25) * Math.PI) * 3 : 0;
      ctx.save();
      ctx.translate(0, hover);
      // Trailing teal tentacles
      const tent = Math.sin(time * 8 + enemy.distanceTraveled * 0.14) * 3;
      ctx.fillStyle = c('#0d9488');
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(2, -4 + i * 3.5);
        ctx.quadraticCurveTo(10, -2 + i * 4 + tent * (i === 0 ? -1 : 1), 15 - draw, -4 + i * 4.5);
        ctx.quadraticCurveTo(9, 1 + i * 3.5, 2, -1 + i * 3.5);
        ctx.closePath();
        ctx.fill();
      }
      // Spiral nautilus shell
      const shellGrad = ctx.createRadialGradient(-4, -14, 2, -2, -10, 15);
      shellGrad.addColorStop(0, c('#fecdd3'));
      shellGrad.addColorStop(0.55, c('#fb7185'));
      shellGrad.addColorStop(1, c('#9f1239'));
      ctx.fillStyle = shellGrad;
      ctx.beginPath();
      ctx.arc(-2, -10, 12.5, 0, Math.PI * 2);
      ctx.fill();
      // Shell spiral swirl highlight
      ctx.fillStyle = c('#ffe4e6');
      ctx.beginPath();
      ctx.arc(-5, -13, 5.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#be123c');
      ctx.beginPath();
      ctx.arc(-5, -13, 2.5, 0, Math.PI * 2);
      ctx.fill();
      // Shell visor hood & glowing sea-eye
      ctx.fillStyle = c('#0f766e');
      ctx.beginPath();
      ctx.arc(5, -7, 6.2, -1.2, 1.2);
      ctx.fill();
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.arc(7.5, -8, 2.1, 0, Math.PI * 2);
      ctx.fill();
      // Firing pearl dart
      ctx.fillStyle = c('#67e8f9');
      ctx.beginPath();
      ctx.moveTo(18 - draw, -6);
      ctx.lineTo(10 - draw, -8.2);
      ctx.lineTo(10 - draw, -3.8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return true;
    }

    if (id === 'abyss_piranha') {
      const dart = Math.sin(time * 22 + enemy.distanceTraveled * 0.25) * 4;
      ctx.save();
      // Rapid tail fin swish
      ctx.fillStyle = c('#1e40af');
      ctx.beginPath();
      ctx.moveTo(-10, -4);
      ctx.lineTo(-22, -12 + dart);
      ctx.lineTo(-18, -4 + dart * 0.3);
      ctx.lineTo(-22, 5 + dart);
      ctx.closePath();
      ctx.fill();
      // Spiky crimson dorsal fin
      ctx.fillStyle = c('#f43f5e');
      ctx.beginPath();
      ctx.moveTo(-8, -12);
      ctx.lineTo(-2, -20);
      ctx.lineTo(3, -12);
      ctx.closePath();
      ctx.fill();
      // Sleek razor body
      const bGrad = ctx.createLinearGradient(0, -14, 0, 6);
      bGrad.addColorStop(0, c('#1d4ed8'));
      bGrad.addColorStop(0.6, c('#0284c7'));
      bGrad.addColorStop(1, c('#f43f5e'));
      ctx.fillStyle = bGrad;
      ctx.beginPath();
      ctx.ellipse(0, -4, 13.5, 9.2, 0, 0, Math.PI * 2);
      ctx.fill();
      // Sharp jagged white teeth
      ctx.fillStyle = c('#f8fafc');
      ctx.beginPath();
      ctx.moveTo(7, -1);
      ctx.lineTo(10, -5);
      ctx.lineTo(12.5, -1);
      ctx.lineTo(14.5, -5);
      ctx.lineTo(14.5, 0);
      ctx.lineTo(7, 2);
      ctx.closePath();
      ctx.fill();
      // Fierce glowing red-gold eye
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.arc(5.5, -7.5, 2.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#e11d48');
      ctx.beginPath();
      ctx.arc(6.3, -7.5, 1.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return true;
    }

    if (id === 'abyss_siren_mage') {
      const hover = Math.sin(time * 4.5 + enemy.distanceTraveled * 0.08) * 3;
      ctx.save();
      ctx.translate(0, hover);
      // Translucent indigo-cyan floating mermaid tail & robes
      const sway = Math.sin(time * 5.5) * 3;
      ctx.fillStyle = c('#3730a3');
      ctx.beginPath();
      ctx.moveTo(-9, 13);
      ctx.quadraticCurveTo(-12, -4, -7, -14);
      ctx.lineTo(7, -14);
      ctx.quadraticCurveTo(12, -4, 9, 13);
      ctx.quadraticCurveTo(sway, 18, -9, 13);
      ctx.closePath();
      ctx.fill();
      // Bioluminescent aqua trim
      ctx.fillStyle = c('#22d3ee');
      ctx.beginPath();
      ctx.ellipse(0, -13, 8.5, 3.6, 0, 0, Math.PI);
      ctx.fill();
      // Flowing aqua hair & coral crown
      ctx.fillStyle = c('#06b6d4');
      ctx.beginPath();
      ctx.moveTo(-6, -24);
      ctx.quadraticCurveTo(-16, -15 + sway, -15, -3 + sway);
      ctx.quadraticCurveTo(-9, -9, -5, -18);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = c('#c7d2fe');
      ctx.beginPath();
      ctx.arc(0, -21, 6.8, 0, Math.PI * 2);
      ctx.fill();
      // Coral tiara
      ctx.fillStyle = c('#fb7185');
      ctx.beginPath();
      ctx.moveTo(-6, -26);
      ctx.lineTo(-4, -33);
      ctx.lineTo(0, -28);
      ctx.lineTo(4, -33);
      ctx.lineTo(6, -26);
      ctx.closePath();
      ctx.fill();
      // Glowing cyan eyes
      ctx.fillStyle = c('#67e8f9');
      ctx.beginPath();
      ctx.arc(2.5, -21.2, 1.5, 0, Math.PI * 2);
      ctx.fill();
      // Pearl trident staff
      ctx.save();
      ctx.translate(11, -8);
      ctx.rotate(swing * 0.4);
      ctx.fillStyle = c('#a5b4fc');
      ctx.beginPath();
      ctx.roundRect(-1.4, -18, 2.8, 30, 1.4);
      ctx.fill();
      const orb = ctx.createRadialGradient(0, -22, 1, 0, -22, 7.5);
      orb.addColorStop(0, '#ffffff');
      orb.addColorStop(0.5, c('#67e8f9'));
      orb.addColorStop(1, 'rgba(79, 70, 229, 0)');
      ctx.fillStyle = orb;
      ctx.beginPath();
      ctx.arc(0, -22, 7.5 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.restore();
      return true;
    }

    if (id === 'abyss_jelly_dasher') {
      const pulseBell = 1 + Math.sin(time * 9 + enemy.distanceTraveled * 0.14) * 0.14;
      ctx.save();
      ctx.scale(pulseBell, 2 - pulseBell);
      // Trailing electric cyan tentacles
      for (let i = -2; i <= 2; i++) {
        const wv = Math.sin(time * 12 + i * 1.4) * 3.5;
        ctx.fillStyle = i % 2 === 0 ? c('#22d3ee') : c('#a78bfa');
        ctx.beginPath();
        ctx.moveTo(i * 4 - 1, -2);
        ctx.quadraticCurveTo(i * 4.5 + wv, 7, i * 4 - wv * 0.6, 15);
        ctx.lineTo(i * 4 + 2 - wv * 0.6, 15);
        ctx.quadraticCurveTo(i * 4.5 + wv + 2, 7, i * 4 + 1.5, -2);
        ctx.closePath();
        ctx.fill();
      }
      // Translucent violet-cyan dome bell
      const dome = ctx.createRadialGradient(-3, -15, 2, 0, -10, 16);
      dome.addColorStop(0, c('#e0e7ff'));
      dome.addColorStop(0.45, c('#7c3aed'));
      dome.addColorStop(1, c('#312e81'));
      ctx.fillStyle = dome;
      ctx.beginPath();
      ctx.arc(0, -6, 13, Math.PI, Math.PI * 2);
      ctx.quadraticCurveTo(13, 0, 0, -2);
      ctx.quadraticCurveTo(-13, 0, -13, -6);
      ctx.closePath();
      ctx.fill();
      // Bioluminescent electric spots
      ctx.fillStyle = c('#67e8f9');
      ctx.beginPath();
      ctx.arc(-5, -11, 2.2 * pulse, 0, Math.PI * 2);
      ctx.arc(4, -12, 1.8 * pulse, 0, Math.PI * 2);
      ctx.arc(0, -8, 1.6 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return true;
    }

    if (id === 'abyss_manta_ray') {
      const flap = Math.sin(time * 7.5 + enemy.distanceTraveled * 0.1) * 9;
      ctx.save();
      // Long whip tail trailing behind
      ctx.fillStyle = c('#1e3a8a');
      ctx.beginPath();
      ctx.moveTo(-8, 1);
      ctx.quadraticCurveTo(-20, 4 + flap * 0.3, -29, 1);
      ctx.lineTo(-27, 4);
      ctx.quadraticCurveTo(-18, 7 + flap * 0.3, -8, 4);
      ctx.closePath();
      ctx.fill();
      // Sweeping diamond wings
      ctx.fillStyle = c('#1e3a8a');
      ctx.beginPath();
      ctx.moveTo(14, 0);
      ctx.quadraticCurveTo(2, -16 + flap, -16, -8 + flap * 1.1);
      ctx.lineTo(-8, 1);
      ctx.lineTo(-16, 10 - flap * 0.5);
      ctx.quadraticCurveTo(2, 15 - flap * 0.4, 14, 0);
      ctx.closePath();
      ctx.fill();
      // Pale aqua underside & glowing wing stripes
      ctx.fillStyle = c('#38bdf8');
      ctx.beginPath();
      ctx.ellipse(2, 0, 11, 5.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#7dd3fc');
      ctx.beginPath();
      ctx.arc(5, -4, 1.8 * pulse, 0, Math.PI * 2);
      ctx.arc(-2, -6 + flap * 0.35, 1.6 * pulse, 0, Math.PI * 2);
      ctx.arc(-2, 5 - flap * 0.25, 1.5 * pulse, 0, Math.PI * 2);
      ctx.fill();
      // Cephalic horns
      ctx.fillStyle = c('#0284c7');
      ctx.beginPath();
      ctx.moveTo(12, -3);
      ctx.lineTo(20, -6);
      ctx.lineTo(15, -1);
      ctx.closePath();
      ctx.moveTo(12, 3);
      ctx.lineTo(20, 6);
      ctx.lineTo(15, 1);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
      return true;
    }

    if (id === 'abyss_kraken') {
      const writhe = Math.sin(time * 5.2) * 5;
      ctx.save();
      ctx.scale(1.42, 1.42);
      // 6 writhing abyssal tentacles radiating below
      for (let i = -2; i <= 2; i++) {
        const off = i % 2 === 0 ? writhe : -writhe;
        ctx.fillStyle = i % 2 === 0 ? c('#312e81') : c('#4338ca');
        ctx.beginPath();
        ctx.moveTo(i * 6 - 3, 2);
        ctx.quadraticCurveTo(i * 9 + off, 12, i * 11 - off * 0.5, 17);
        ctx.quadraticCurveTo(i * 7 + off * 0.5, 14, i * 6 + 3, 3);
        ctx.closePath();
        ctx.fill();
        // Glowing suction cup dots
        ctx.fillStyle = c('#22d3ee');
        ctx.beginPath();
        ctx.arc(i * 8 + off * 0.5, 10, 1.4, 0, Math.PI * 2);
        ctx.fill();
      }
      // Massive bulbous kraken mantle
      const kGrad = ctx.createRadialGradient(-4, -18, 3, 0, -12, 22);
      kGrad.addColorStop(0, c('#6366f1'));
      kGrad.addColorStop(0.55, c('#312e81'));
      kGrad.addColorStop(1, c('#0f172a'));
      ctx.fillStyle = kGrad;
      ctx.beginPath();
      ctx.moveTo(-14, 3);
      ctx.quadraticCurveTo(-18, -16, -6, -28);
      ctx.quadraticCurveTo(0, -34, 6, -28);
      ctx.quadraticCurveTo(18, -16, 14, 3);
      ctx.closePath();
      ctx.fill();
      // Lateral mantle fins
      ctx.fillStyle = c('#4f46e5');
      ctx.beginPath();
      ctx.moveTo(-11, -18);
      ctx.lineTo(-22, -24);
      ctx.lineTo(-14, -10);
      ctx.closePath();
      ctx.moveTo(11, -18);
      ctx.lineTo(22, -24);
      ctx.lineTo(14, -10);
      ctx.closePath();
      ctx.fill();
      // Glowing bioluminescent forehead rune
      ctx.fillStyle = c('#67e8f9');
      ctx.beginPath();
      ctx.arc(0, -21, 3.6 * pulse, 0, Math.PI * 2);
      ctx.fill();
      // Menacing abyssal eyes
      ctx.fillStyle = c('#fef08a');
      ctx.beginPath();
      ctx.ellipse(-6.2, -5, 3.2, 2.2, 0.25, 0, Math.PI * 2);
      ctx.ellipse(6.2, -5, 3.2, 2.2, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#0f172a');
      ctx.beginPath();
      ctx.arc(-6, -5, 1.2, 0, Math.PI * 2);
      ctx.arc(6, -5, 1.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      return true;
    }

    if (id === 'abyss_leviathan') {
      const stomp = anim.isMoving ? Math.sin(anim.walkPhase * 0.7) * 2.5 : 0;
      ctx.save();
      ctx.scale(1.48, 1.48);
      // Heavy serpentine sea-dragon tail
      const tw = Math.sin(time * 5) * 3;
      ctx.fillStyle = c('#0f766e');
      ctx.beginPath();
      ctx.moveTo(-12, -2);
      ctx.quadraticCurveTo(-24, -6 + tw, -28, -15 + tw);
      ctx.lineTo(-22, -12 + tw);
      ctx.quadraticCurveTo(-18, -2 + tw, -10, 4);
      ctx.closePath();
      ctx.fill();
      // Armored reef-scale body & legs
      ctx.fillStyle = c('#115e59');
      ctx.beginPath();
      ctx.roundRect(-16, -9, 28, 17, 7);
      ctx.fill();
      ctx.fillStyle = c('#134e4a');
      ctx.beginPath();
      ctx.roundRect(-14, 5 + stomp * 0.4, 8, 8, 3);
      ctx.roundRect(4, 5 - stomp * 0.4, 9, 8, 3);
      ctx.fill();
      // Glowing pink-coral dorsal ridge spikes
      ctx.fillStyle = c('#fb7185');
      for (let i = -1; i <= 1; i++) {
        ctx.beginPath();
        ctx.moveTo(i * 8 - 3, -8);
        ctx.lineTo(i * 8, -20);
        ctx.lineTo(i * 8 + 4, -8);
        ctx.closePath();
        ctx.fill();
      }
      // Sea-dragon head & coral crest
      ctx.fillStyle = c('#0d9488');
      ctx.beginPath();
      ctx.ellipse(12, -13, 10, 7.5, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#e11d48');
      ctx.beginPath();
      ctx.moveTo(7, -18);
      ctx.lineTo(2, -29);
      ctx.lineTo(10, -20);
      ctx.closePath();
      ctx.moveTo(13, -18);
      ctx.lineTo(14, -30);
      ctx.lineTo(17, -18);
      ctx.closePath();
      ctx.fill();
      // Glowing cyan mouth & fierce eye
      ctx.fillStyle = c('#67e8f9');
      ctx.beginPath();
      ctx.arc(15, -14.5, 2.2 * pulse, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = c('#22d3ee');
      ctx.beginPath();
      ctx.roundRect(14, -9.5, 7, 2.2, 1);
      ctx.fill();
      ctx.restore();
      return true;
    }

    void anim;
    return false;
  }

  private drawFrog(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    time: number,
    flash: boolean,
    isFrozen: boolean,
  ): void {
    const hopPhase = Math.abs(Math.sin(time * 7.5 + enemy.distanceTraveled * 0.12));
    const hopY = -hopPhase * 7;
    const fSprite = this.getFrogSprite();
    if (fSprite && !flash && !isFrozen) {
      const sz = 24;
      const squashX = 1 - hopPhase * 0.14;
      const stretchY = 1 + hopPhase * 0.2;
      ctx.save();
      ctx.translate(0, hopY);
      ctx.scale(squashX, stretchY);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(fSprite, -sz / 2, -sz + 14, sz, sz);
      ctx.restore();
      return;
    }

    const stretchY = (1 + hopPhase * 0.22) * 0.825;
    const squashX = (1 - hopPhase * 0.14) * 0.825;

    ctx.save();
    ctx.translate(0, hopY);
    ctx.scale(squashX, stretchY);
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.lineJoin = 'round';

    const bodyFill = flash ? '#ffffff' : isFrozen ? '#93c5fd' : '#22c55e';
    const darkGreen = flash ? '#ffffff' : isFrozen ? '#60a5fa' : '#15803d';
    const bellyFill = flash ? '#ffffff' : isFrozen ? '#dbeafe' : '#fef9c3';

    // Hind webbed legs (kick backward on hop)
    for (const side of [-1, 1]) {
      ctx.fillStyle = darkGreen;
      ctx.beginPath();
      ctx.ellipse(-6 + side * 2, 6 + hopPhase * 2, 5.2, 2.8, side * 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Plump frog body
    ctx.fillStyle = bodyFill;
    ctx.beginPath();
    ctx.ellipse(0, 1, 11.5, 8.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Cream-yellow belly patch
    ctx.fillStyle = bellyFill;
    ctx.beginPath();
    ctx.ellipse(2, 4.5, 7.2, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();

    // Cute front webbed feet
    for (const fx of [-4, 5]) {
      ctx.fillStyle = darkGreen;
      ctx.beginPath();
      ctx.ellipse(fx, 8, 3.2, 2.0, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Bulging golden frog eyes on top of head
    for (const ex of [-2.5, 4.8]) {
      ctx.fillStyle = bodyFill;
      ctx.beginPath();
      ctx.arc(ex, -6.5, 3.8, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = flash ? '#ffffff' : '#fde047';
      ctx.beginPath();
      ctx.arc(ex + 0.5, -6.5, 2.3, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0f172a';
      ctx.fillRect(ex - 0.6, -7.1, 2.2, 1.1);
    }

    // Wide frog smile
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.arc(4, -1, 4.8, 0.1, Math.PI * 0.65);
    ctx.stroke();

    ctx.restore();
  }

  // =========================================================================
  // 1) GRUNT (4-HEAD DARK-FANTASY GOBLIN RAIDER — INKED & CEL-SHADED)
  // =========================================================================
  private drawGoblinGrunt(
    ctx: CanvasRenderingContext2D,
    enemy: EnemyInstance,
    anim: UnitAnimState,
    time: number,
    flash: boolean,
    isFrozen: boolean,
  ): void {
    const c = (col: string) => (flash ? '#ffffff' : isFrozen ? '#38bdf8' : col);
    const swing =
      enemy.attackSwingTimer > 0
        ? Math.sin((enemy.attackSwingTimer / 0.25) * Math.PI) * 1.45
        : 0;
    const stride = anim.isMoving ? Math.sin(anim.walkPhase) * 6 : 0;
    const scarfWave = Math.sin(time * 8 + enemy.distanceTraveled * 0.05) * 3;

    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 1.9;
    ctx.lineJoin = 'round';

    // 1. Tattered Crimson Raider Scarf trailing behind
    ctx.fillStyle = c('#991b1b');
    ctx.beginPath();
    ctx.moveTo(-5, -18);
    ctx.quadraticCurveTo(-16, -15 + scarfWave, -21, -5 + scarfWave);
    ctx.lineTo(-12, -5 + scarfWave * 0.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. 4-Head Athletic Articulated Legs & Strapped Leather Raider Boots
    for (const side of [-1, 1]) {
      const sOff = side === -1 ? stride : -stride;
      const hipX = side * 3.8;
      const footX = hipX + sOff;
      // Muscular thigh + shin
      ctx.strokeStyle = flash ? '#ffffff' : INK;
      ctx.lineWidth = 6.2;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hipX, 1);
      ctx.lineTo(hipX + sOff * 0.55, 8);
      ctx.lineTo(footX, 14);
      ctx.stroke();
      ctx.strokeStyle = c('#4d7c0f');
      ctx.lineWidth = 3.2;
      ctx.stroke();
      // Leather shin wrap & iron-toed boot
      ctx.strokeStyle = flash ? '#ffffff' : INK;
      ctx.lineWidth = 1.8;
      ctx.fillStyle = c('#44403c');
      ctx.beginPath();
      ctx.roundRect(footX - 3.5, 11, 8, 5, 2);
      ctx.fill();
      ctx.stroke();
    }

    // 3. Tapered 4-Head Raider Torso (Leather Brigandine + Tattered Loincloth)
    const vestGrad = ctx.createLinearGradient(-9, -18, 9, 4);
    vestGrad.addColorStop(0, c('#78350f'));
    vestGrad.addColorStop(0.55, c('#451a03'));
    vestGrad.addColorStop(1, c('#291308'));
    ctx.fillStyle = vestGrad;
    ctx.beginPath();
    ctx.moveTo(-8.5, -17);
    ctx.lineTo(8.5, -17);
    ctx.lineTo(6.5, 1);
    ctx.lineTo(0, 7);
    ctx.lineTo(-6.5, 1);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-6.5, -16);
      ctx.lineTo(5.5, -2);
      ctx.stroke();
      ctx.fillStyle = '#d97706';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.fillRect(-7, -2.5, 14, 3);
      ctx.strokeRect(-7, -2.5, 14, 3);
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-2, -3, 4, 4);
    }

    // Scrap-Iron Spiked Shoulder Pauldron
    ctx.fillStyle = c('#64748b');
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(-9, -14.5, 4.8, 4.2, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c('#cbd5e1');
    ctx.beginPath();
    ctx.moveTo(-11, -17.5);
    ctx.lineTo(-15, -22.5);
    ctx.lineTo(-8, -18);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4. Compact 4-Head Goblin Head (1/4 body height) + Notched Long Ears + Skullcap
    ctx.fillStyle = c('#65a30d');
    ctx.beginPath();
    ctx.moveTo(-5, -24);
    ctx.lineTo(-16, -28);
    ctx.lineTo(-11, -21);
    ctx.lineTo(-5, -20);
    ctx.closePath();
    ctx.moveTo(5, -24);
    ctx.lineTo(15, -27);
    ctx.lineTo(10, -21);
    ctx.lineTo(5, -20);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const headGrad = ctx.createRadialGradient(-1, -25, 1.5, 0, -23, 7);
    headGrad.addColorStop(0, c('#84cc16'));
    headGrad.addColorStop(0.6, c('#4d7c0f'));
    headGrad.addColorStop(1, c('#2f4f0a'));
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.ellipse(0.5, -23, 6.2, 5.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Riveted Iron Raider Skullcap
    const capGrad = ctx.createLinearGradient(-6, -30, 6, -24);
    capGrad.addColorStop(0, c('#94a3b8'));
    capGrad.addColorStop(0.55, c('#475569'));
    capGrad.addColorStop(1, c('#1e293b'));
    ctx.fillStyle = capGrad;
    ctx.beginPath();
    ctx.arc(0.5, -24.5, 6.5, Math.PI * 1.04, Math.PI * 1.98);
    ctx.quadraticCurveTo(0.5, -26.5, -6, -24.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c('#cbd5e1');
    ctx.beginPath();
    ctx.moveTo(-1.2, -31);
    ctx.lineTo(0.5, -35);
    ctx.lineTo(2.2, -31);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      ctx.fillStyle = '#facc15';
      ctx.fillRect(0.2, -24, 2.0, 1.5);
      ctx.fillRect(3.6, -24, 2.0, 1.5);
      ctx.fillStyle = '#1c1917';
      ctx.fillRect(0.5, -20.2, 4.8, 1.7);
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(1, -20.2, 1.2, 1.4);
      ctx.fillRect(3.8, -20.2, 1.2, 1.4);
    }

    // 5. Left Arm + Spiked Wooden Buckler
    ctx.save();
    ctx.translate(-8.5, -7);
    ctx.fillStyle = c('#713f12');
    ctx.strokeStyle = flash ? '#ffffff' : '#64748b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.ellipse(0, 0, 4.8, 7.2, 0.12, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    if (!flash) {
      ctx.fillStyle = '#cbd5e1';
      ctx.beginPath();
      ctx.arc(0, 0, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 6. Right Arm + Wicked Notched Dark-Steel Goblin Cleaver
    ctx.save();
    ctx.translate(9, -11);
    ctx.rotate(-0.35 + swing);
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 1.8;
    ctx.fillStyle = c('#4d7c0f');
    ctx.beginPath();
    ctx.roundRect(-2.2, -2, 4.4, 8, 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = c('#ca8a04');
    ctx.fillRect(-4.5, -2.5, 9, 2.4);
    ctx.strokeRect(-4.5, -2.5, 9, 2.4);
    const bladeGrad = ctx.createLinearGradient(-4, -22, 6, -2);
    bladeGrad.addColorStop(0, c('#e2e8f0'));
    bladeGrad.addColorStop(0.5, c('#64748b'));
    bladeGrad.addColorStop(1, c('#1e293b'));
    ctx.fillStyle = bladeGrad;
    ctx.beginPath();
    ctx.moveTo(-2, -2.5);
    ctx.lineTo(-2.5, -18);
    ctx.quadraticCurveTo(2, -23, 6.2, -18.5);
    ctx.lineTo(4.2, -13);
    ctx.lineTo(5.6, -11);
    ctx.lineTo(3, -2.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // =========================================================================
  // 2) ARMORED KNIGHT (4-HEAD DREAD OBSIDIAN DEATH KNIGHT — HIGH ARMOR)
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
        ? Math.sin((enemy.attackSwingTimer / 0.25) * Math.PI) * 1.25
        : 0;
    const stride = anim.isMoving ? Math.sin(anim.walkPhase) * 5.2 : 0;

    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 2.0;
    ctx.lineJoin = 'round';

    // 1. Long Sweeping Tattered Dark-Crimson Dread Cloak
    const capeGrad = ctx.createLinearGradient(-16, -26, -8, 16);
    capeGrad.addColorStop(0, c('#7f1d1d'));
    capeGrad.addColorStop(1, c('#24060a'));
    ctx.fillStyle = capeGrad;
    ctx.beginPath();
    ctx.moveTo(-10, -24);
    ctx.bezierCurveTo(-22, -8, -24, 6, -18, 16);
    ctx.lineTo(-10, 12);
    ctx.lineTo(-4, 16);
    ctx.lineTo(9, 12);
    ctx.lineTo(9, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. 4-Head Long Armored Plate Legs (Thighs + Bronze Knee Cops + Greaves + Sabatons)
    const legGrad = ctx.createLinearGradient(-10, -2, 10, 16);
    legGrad.addColorStop(0, c('#94a3b8'));
    legGrad.addColorStop(0.55, c('#475569'));
    legGrad.addColorStop(1, c('#1e293b'));
    for (const side of [-1, 1]) {
      const sOff = side === -1 ? stride : -stride;
      const hipX = side * 5.2;
      const footX = hipX + sOff;
      // Armored thigh + greave
      ctx.fillStyle = legGrad;
      ctx.beginPath();
      ctx.moveTo(hipX - 3.6, -2);
      ctx.lineTo(hipX + 3.6, -2);
      ctx.lineTo(footX + 3.4, 13);
      ctx.lineTo(footX - 3.4, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Pointed steel sabaton boot
      ctx.fillStyle = c('#334155');
      ctx.beginPath();
      ctx.moveTo(footX - 3.8, 12);
      ctx.lineTo(footX + 5.5, 13.5);
      ctx.lineTo(footX + 4.5, 16.5);
      ctx.lineTo(footX - 4, 16.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      // Gold knee guard
      ctx.fillStyle = c('#ca8a04');
      ctx.beginPath();
      ctx.moveTo(hipX + sOff * 0.45, 3);
      ctx.lineTo(hipX + sOff * 0.45 + 3.8, 6.2);
      ctx.lineTo(hipX + sOff * 0.45, 9.2);
      ctx.lineTo(hipX + sOff * 0.45 - 3.8, 6.2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 3. Heroic 4-Head Tapered Gothic Cuirass & Segmented Waist Tassets
    const steelGrad = ctx.createLinearGradient(-13, -26, 13, 2);
    steelGrad.addColorStop(0, c('#cbd5e1'));
    steelGrad.addColorStop(0.35, c('#64748b'));
    steelGrad.addColorStop(0.72, c('#334155'));
    steelGrad.addColorStop(1, c('#0f172a'));
    ctx.fillStyle = steelGrad;
    ctx.beginPath();
    ctx.moveTo(-12.5, -24);
    ctx.lineTo(12.5, -24);
    ctx.lineTo(9.5, -4);
    ctx.lineTo(11, 3);
    ctx.lineTo(0, 7.5);
    ctx.lineTo(-11, 3);
    ctx.lineTo(-9.5, -4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      // Gothic tarnished-gold filigree ribs & waist belt
      ctx.strokeStyle = '#ca8a04';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -23);
      ctx.lineTo(0, 5);
      ctx.moveTo(-8.5, -20);
      ctx.lineTo(0, -13);
      ctx.lineTo(8.5, -20);
      ctx.stroke();
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.fillRect(-9.5, -5.5, 19, 3.4);
      ctx.strokeRect(-9.5, -5.5, 19, 3.4);
      ctx.fillStyle = '#eab308';
      ctx.fillRect(-2.8, -6, 5.6, 4.4);
    }

    // 4. Layered Horned Gothic Shoulder Pauldrons
    for (const dir of [-1, 1]) {
      ctx.fillStyle = steelGrad;
      ctx.strokeStyle = flash ? '#ffffff' : INK;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.ellipse(dir * 12.5, -21, 6.8, 5.8, dir * 0.22, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = c('#eab308');
      ctx.beginPath();
      ctx.moveTo(dir * 14, -24.5);
      ctx.lineTo(dir * 20, -31);
      ctx.lineTo(dir * 10, -25.5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 5. Compact 4-Head Dread Horned Helm (~11px tall) + Sweeping Horns
    ctx.fillStyle = steelGrad;
    ctx.beginPath();
    ctx.moveTo(-6.8, -24.5);
    ctx.lineTo(-7.2, -35);
    ctx.quadraticCurveTo(0, -39.5, 7.2, -35);
    ctx.lineTo(6.8, -24.5);
    ctx.quadraticCurveTo(0, -22.5, -6.8, -24.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = c('#e2e8f0');
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 6, -34.5);
      ctx.quadraticCurveTo(dir * 15.5, -37.5, dir * 13, -45.5);
      ctx.quadraticCurveTo(dir * 10, -39.5, dir * 3.8, -36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    if (!flash) {
      ctx.fillStyle = '#09090b';
      ctx.fillRect(-5.2, -32.2, 10.4, 3.4);
      ctx.fillRect(-1.2, -32.2, 2.4, 7.2);
      ctx.fillStyle = '#ef4444';
      ctx.shadowColor = '#ef4444';
      ctx.shadowBlur = 5;
      ctx.fillRect(-3.8, -31.4, 2.4, 1.8);
      ctx.fillRect(1.5, -31.4, 2.4, 1.8);
      ctx.shadowBlur = 0;
    }

    // 6. Right Arm & Long Runic Flamberge Greatsword
    ctx.save();
    ctx.translate(-13, -12);
    ctx.rotate(-0.48 - swing);
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 1.9;
    const bladeGrad = ctx.createLinearGradient(-3.5, -34, 3.5, 0);
    bladeGrad.addColorStop(0, c('#f8fafc'));
    bladeGrad.addColorStop(0.5, c('#64748b'));
    bladeGrad.addColorStop(1, c('#1e293b'));
    ctx.fillStyle = bladeGrad;
    ctx.beginPath();
    ctx.moveTo(-3.2, 0);
    ctx.lineTo(-3.6, -27);
    ctx.lineTo(0, -35);
    ctx.lineTo(3.6, -27);
    ctx.lineTo(3.2, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      ctx.strokeStyle = '#ef4444';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(0, -4);
      ctx.lineTo(0, -26);
      ctx.stroke();
    }
    ctx.fillStyle = c('#eab308');
    ctx.beginPath();
    ctx.moveTo(-7.5, -2);
    ctx.lineTo(7.5, -2);
    ctx.lineTo(5.5, 1.8);
    ctx.lineTo(-5.5, 1.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // 7. Left Hand: Tall Gothic Kite/Tower Shield
    const shGrad = ctx.createLinearGradient(5, -22, 20, 10);
    shGrad.addColorStop(0, c('#cbd5e1'));
    shGrad.addColorStop(0.42, c('#475569'));
    shGrad.addColorStop(1, c('#0f172a'));
    ctx.fillStyle = shGrad;
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(5.5, -21);
    ctx.lineTo(19.5, -21);
    ctx.lineTo(19.5, 0);
    ctx.quadraticCurveTo(19.5, 9, 12.5, 13.5);
    ctx.quadraticCurveTo(5.5, 9, 5.5, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(7.8, -18.5);
      ctx.lineTo(17.2, -18.5);
      ctx.lineTo(17.2, -1);
      ctx.quadraticCurveTo(17.2, 6.5, 12.5, 10.2);
      ctx.quadraticCurveTo(7.8, 6.5, 7.8, -1);
      ctx.closePath();
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(11.4, -15, 2.2, 19);
      ctx.fillRect(8.8, -8.5, 7.4, 2.2);
    }
  }

  // =========================================================================
  // 3) MAGIC WEAVER (4-HEAD ABYSSAL CULTIST ARCH-WARLOCK — HIGH MAGIC RESIST)
  // =========================================================================
  private drawMagicWeaver(
    ctx: CanvasRenderingContext2D,
    time: number,
    flash: boolean,
    isFrozen: boolean,
  ): void {
    const c = (col: string) => (flash ? '#ffffff' : isFrozen ? '#38bdf8' : col);
    const hemWave = Math.sin(time * 5.5) * 3.5;

    // 1. Orbiting Arcane Magic-Resist Barrier Ring
    if (!flash) {
      ctx.save();
      ctx.translate(0, 10);
      ctx.scale(1, 0.5);
      ctx.rotate(time * 2.2);
      ctx.strokeStyle = 'rgba(192, 132, 252, 0.85)';
      ctx.lineWidth = 2.4;
      ctx.setLineDash([8, 5]);
      ctx.beginPath();
      ctx.arc(0, 0, 26, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.fillStyle = i % 2 === 0 ? '#f0abfc' : '#38bdf8';
        ctx.beginPath();
        ctx.arc(Math.cos(a) * 26, Math.sin(a) * 26, 3.2, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 2.0;
    ctx.lineJoin = 'round';

    // 2. Floating Abyssal Rune Halo behind Tall Hood
    if (!flash) {
      ctx.save();
      ctx.translate(0, -30);
      ctx.rotate(-time * 1.4);
      ctx.strokeStyle = 'rgba(216, 180, 254, 0.65)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.restore();
    }

    // 3. Tall 4-Head Flowing Indigo-Obsidian Ritual Warlock Robes
    const robeGrad = ctx.createLinearGradient(-13, -24, 13, 18);
    robeGrad.addColorStop(0, c('#6d28d9'));
    robeGrad.addColorStop(0.5, c('#3b0764'));
    robeGrad.addColorStop(1, c('#140826'));
    ctx.fillStyle = robeGrad;
    ctx.beginPath();
    ctx.moveTo(-8.5, -22);
    ctx.bezierCurveTo(-13, -8, -16 + hemWave, 8, -11 + hemWave, 18);
    ctx.lineTo(-4 + hemWave * 0.7, 13);
    ctx.lineTo(0 + hemWave * 0.5, 19);
    ctx.lineTo(5 + hemWave * 0.5, 13);
    ctx.lineTo(11 + hemWave * 0.6, 18);
    ctx.bezierCurveTo(14, 7, 13, -8, 8.5, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Long Gold-Trimmed Center Stole & Waist Sash
    if (!flash) {
      ctx.fillStyle = '#4c1d95';
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(-3.5, -20);
      ctx.lineTo(3.5, -20);
      ctx.lineTo(5, 13);
      ctx.lineTo(0, 16.5);
      ctx.lineTo(-5, 13);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#eab308';
      ctx.fillRect(-8, -7, 16, 2.5);
    }

    // Wide Draped Bell Sleeves & Spiked Shoulder Mantle
    ctx.fillStyle = c('#334155');
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 1.9;
    ctx.beginPath();
    ctx.moveTo(-13.5, -19);
    ctx.quadraticCurveTo(0, -25, 13.5, -19);
    ctx.lineTo(10.5, -14);
    ctx.quadraticCurveTo(0, -17, -10.5, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4. Compact 4-Head Pointed Cultist Hood (~12px tall) + Glowing Eyes
    const hoodGrad = ctx.createLinearGradient(-9, -40, 9, -21);
    hoodGrad.addColorStop(0, c('#7c3aed'));
    hoodGrad.addColorStop(0.6, c('#4c1d95'));
    hoodGrad.addColorStop(1, c('#1e1b4b'));
    ctx.fillStyle = hoodGrad;
    ctx.beginPath();
    ctx.moveTo(-9, -22);
    ctx.bezierCurveTo(-10, -32, -4, -40, -1, -42);
    ctx.bezierCurveTo(5, -40, 10, -31, 9, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      ctx.fillStyle = '#070312';
      ctx.beginPath();
      ctx.ellipse(1.2, -28.5, 5.2, 5.8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f0abfc';
      ctx.shadowColor = '#e879f9';
      ctx.shadowBlur = 5;
      ctx.beginPath();
      ctx.moveTo(-2, -29.2);
      ctx.lineTo(0.8, -28.4);
      ctx.lineTo(-1.2, -27.4);
      ctx.closePath();
      ctx.moveTo(4.8, -29.2);
      ctx.lineTo(2.1, -28.4);
      ctx.lineTo(4.0, -27.4);
      ctx.closePath();
      ctx.fill();
      ctx.shadowBlur = 0;
    }

    // 5. Tall Levitating Twisted Dark-Iron Staff + Glowing Void Crystal
    ctx.save();
    ctx.translate(14.5, -8 + Math.sin(time * 5.2) * 2.5);
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 4.4;
    ctx.beginPath();
    ctx.moveTo(0, 22);
    ctx.quadraticCurveTo(2, 2, 0, -20);
    ctx.stroke();
    ctx.strokeStyle = c('#64748b');
    ctx.lineWidth = 2.0;
    ctx.stroke();

    ctx.strokeStyle = c('#eab308');
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.arc(0, -23, 6, 0.25, Math.PI - 0.25);
    ctx.stroke();

    if (!flash) {
      const glow = ctx.createRadialGradient(0, -24, 1, 0, -24, 11);
      glow.addColorStop(0, '#fdf4ff');
      glow.addColorStop(0.45, 'rgba(232, 121, 249, 0.85)');
      glow.addColorStop(1, 'rgba(168, 85, 247, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, -24, 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = c('#e879f9');
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(4, -24);
    ctx.lineTo(0, -18);
    ctx.lineTo(-4, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // =========================================================================
  // 4) FLYING WYVERN (CRIMSON DREAD WYVERN — INKED DRAGON-WINGED BEAST)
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
    const flap = immobile ? 0 : Math.sin(time * 15 + enemy.distanceTraveled * 0.08);
    const wingY = flap * 17;
    const tailWag = immobile ? 0 : Math.sin(time * 9.5) * 6;

    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 2.1;
    ctx.lineJoin = 'round';

    // 1. Far-Side Dragon Bat Wing (deep crimson-obsidian membrane with wing-bone ribs)
    ctx.fillStyle = c('#5c1218');
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.quadraticCurveTo(-15, -24 - wingY * 0.75, -31, -11 - wingY);
    ctx.quadraticCurveTo(-22, -4 - wingY * 0.5, -20, 2 - wingY * 0.35);
    ctx.quadraticCurveTo(-11, -2 - wingY * 0.2, -5, 3);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. Spined Whipping Dragon Tail with Spade Barb Tip
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 6.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-10, 2);
    ctx.bezierCurveTo(-20, 6, -28, 3 + tailWag, -36, -3 + tailWag);
    ctx.stroke();
    ctx.strokeStyle = c('#991b1b');
    ctx.lineWidth = 3.2;
    ctx.stroke();
    // Spade tail barb
    ctx.fillStyle = c('#1e293b');
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-34, -2 + tailWag);
    ctx.lineTo(-42, -5 + tailWag);
    ctx.lineTo(-37, 2 + tailWag);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 3. Muscular Armored Wyvern Body with Pale-Gold Segmented Belly Plates
    const bodyGrad = ctx.createLinearGradient(-15, -9, 15, 9);
    bodyGrad.addColorStop(0, c('#dc2626'));
    bodyGrad.addColorStop(0.55, c('#991b1b'));
    bodyGrad.addColorStop(1, c('#450a0a'));
    ctx.fillStyle = bodyGrad;
    ctx.beginPath();
    ctx.ellipse(0, 0, 15.5, 8.2, -0.1, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      // Pale-gold dragon belly scales & dorsal ridge spikes
      ctx.fillStyle = '#d97706';
      ctx.beginPath();
      ctx.ellipse(2, 4.2, 10.5, 3.6, -0.08, 0, Math.PI);
      ctx.fill();
      ctx.fillStyle = '#fde68a';
      ctx.beginPath();
      ctx.ellipse(2, 3.6, 8, 2.2, -0.08, 0, Math.PI);
      ctx.fill();
      // Dorsal obsidian spines
      ctx.fillStyle = '#1c1917';
      for (const sx of [-9, -3, 3]) {
        ctx.beginPath();
        ctx.moveTo(sx - 2, -6);
        ctx.lineTo(sx - 4, -12);
        ctx.lineTo(sx + 2, -7);
        ctx.closePath();
        ctx.fill();
      }
    }

    // Curled Talons tucked below torso
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 2.0;
    ctx.fillStyle = c('#7f1d1d');
    ctx.beginPath();
    ctx.moveTo(-2, 6);
    ctx.lineTo(-5, 13);
    ctx.lineTo(1, 11);
    ctx.lineTo(5, 14);
    ctx.lineTo(6, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 4. Fierce Horned Dragon Skull, Open Fang-Lined Jaw & Swept Obsidian Horns
    ctx.fillStyle = c('#b91c1c');
    ctx.beginPath();
    ctx.moveTo(10, -7);
    ctx.lineTo(25, -4);
    ctx.lineTo(23, 1);
    ctx.lineTo(15, 1);
    ctx.lineTo(21, 5.5);
    ctx.lineTo(10, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Twin Swept-Back Obsidian Dragon Horns
    ctx.fillStyle = c('#e2e8f0');
    ctx.beginPath();
    ctx.moveTo(11, -6.5);
    ctx.quadraticCurveTo(4, -14, 1, -16.5);
    ctx.quadraticCurveTo(9, -12, 15, -6.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      // Blazing molten-gold eye & ivory fangs
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.moveTo(14.5, -4.2);
      ctx.lineTo(19, -3);
      ctx.lineTo(15, -1.8);
      ctx.closePath();
      ctx.fill();
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(19.5, 0.5, 1.8, 2.2);
      ctx.fillRect(16.5, 0.5, 1.6, 1.9);
    }

    // 5. Large Foreground Bat Wing with Inked Wing-Bone Struts & Clawed Thumb!
    const wingGrad = ctx.createLinearGradient(0, -24 + wingY, 0, 10);
    wingGrad.addColorStop(0, c('#ef4444'));
    wingGrad.addColorStop(0.55, c('#991b1b'));
    wingGrad.addColorStop(1, c('#450a0a'));
    ctx.fillStyle = wingGrad;
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(4, -2);
    ctx.quadraticCurveTo(-8, -26 + wingY * 0.65, -28, -14 + wingY);
    ctx.quadraticCurveTo(-20, -6 + wingY * 0.55, -21, 4 + wingY * 0.45);
    ctx.quadraticCurveTo(-13, 0 + wingY * 0.3, -11, 7 + wingY * 0.25);
    ctx.quadraticCurveTo(-4, 2, 5, 4);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inked wing-bone ribs & thumb claw
    if (!flash) {
      ctx.strokeStyle = '#291010';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(2, -2);
      ctx.lineTo(-20, 2 + wingY * 0.45);
      ctx.moveTo(2, -2);
      ctx.lineTo(-11, 5 + wingY * 0.25);
      ctx.stroke();
    }
  }

  // =========================================================================
  // 5) BOMB RUSHER (4-HEAD CRAZED GOBLIN SAPPER WITH IRON SIEGE BOMB!)
  // =========================================================================
  private drawBombRusher(
    ctx: CanvasRenderingContext2D,
    anim: UnitAnimState,
    time: number,
    flash: boolean,
    isFrozen: boolean,
  ): void {
    const c = (col: string) => (flash ? '#ffffff' : isFrozen ? '#38bdf8' : col);
    const legSpin = anim.isMoving ? Math.sin(anim.walkPhase * 2.2) * 8.5 : 0;
    const bandanaWave = Math.sin(time * 20) * 4.5;

    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 1.9;
    ctx.lineJoin = 'round';

    // 1. Streaming Crimson Fanatic Bandana Tails
    ctx.fillStyle = c('#dc2626');
    ctx.beginPath();
    ctx.moveTo(-5, -22);
    ctx.quadraticCurveTo(-15, -23 + bandanaWave * 0.5, -22, -16 + bandanaWave);
    ctx.lineTo(-18, -12 + bandanaWave);
    ctx.quadraticCurveTo(-12, -17 + bandanaWave * 0.4, -5, -19);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // 2. 4-Head Frantically Sprinting Articulated Legs & Iron-Toed Boots
    for (const side of [-1, 1]) {
      const sOff = side === -1 ? legSpin : -legSpin;
      const hipX = side * 3.8;
      const footX = hipX + sOff;
      ctx.strokeStyle = flash ? '#ffffff' : INK;
      ctx.lineWidth = 5.8;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(hipX, 0);
      ctx.lineTo(hipX + sOff * 0.55, 8);
      ctx.lineTo(footX, 14);
      ctx.stroke();
      ctx.strokeStyle = c('#4d7c0f');
      ctx.lineWidth = 3;
      ctx.stroke();

      ctx.strokeStyle = flash ? '#ffffff' : INK;
      ctx.lineWidth = 1.8;
      ctx.fillStyle = c('#292524');
      ctx.beginPath();
      ctx.roundRect(footX - 3.6, 11.5, 7.8, 4.6, 2);
      ctx.fill();
      ctx.stroke();
    }

    // 3. Agile 4-Head Scorched Leather Sapper Torso & Bandolier
    const vestGrad = ctx.createLinearGradient(-8, -16, 8, 2);
    vestGrad.addColorStop(0, c('#991b1b'));
    vestGrad.addColorStop(1, c('#450a0a'));
    ctx.fillStyle = vestGrad;
    ctx.beginPath();
    ctx.moveTo(-7.5, -15.5);
    ctx.lineTo(7.5, -15.5);
    ctx.lineTo(6.2, 1.5);
    ctx.lineTo(-6.2, 1.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.moveTo(-6, -14);
      ctx.lineTo(5.5, 0);
      ctx.stroke();
      ctx.fillStyle = '#f59e0b';
      ctx.fillRect(-3.2, -10.5, 2.6, 3.6);
      ctx.fillRect(0.8, -6.5, 2.6, 3.6);
    }

    // 4. Compact 4-Head Crazed Goblin Head + Ears + Crimson Bandana
    ctx.fillStyle = c('#65a30d');
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-5, -22);
    ctx.lineTo(-14.5, -25);
    ctx.lineTo(-6, -18.5);
    ctx.closePath();
    ctx.moveTo(5.5, -22);
    ctx.lineTo(14.5, -24);
    ctx.lineTo(6.5, -18.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    const headGrad = ctx.createRadialGradient(0, -23, 1.5, 1, -21, 7);
    headGrad.addColorStop(0, c('#a3e635'));
    headGrad.addColorStop(1, c('#4d7c0f'));
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.arc(0.5, -21, 5.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = c('#ef4444');
    ctx.fillRect(-5.5, -25.2, 12.2, 3.2);
    ctx.strokeRect(-5.5, -25.2, 12.2, 3.2);

    if (!flash) {
      ctx.fillStyle = '#ffffff';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.arc(0.8, -21, 2.1, 0, Math.PI * 2);
      ctx.arc(4.8, -21, 2.0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#09090b';
      ctx.beginPath();
      ctx.arc(1.1, -21, 0.9, 0, Math.PI * 2);
      ctx.arc(5.1, -21, 0.9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1c1917';
      ctx.beginPath();
      ctx.arc(2.8, -17.8, 2.8, 0, Math.PI);
      ctx.fill();
    }

    // 5. Raised Articulated Goblin Arms Hoisting Giant Riveted Siege Bomb Overhead!
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 4.8;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(-6.5, -13);
    ctx.lineTo(-10, -29);
    ctx.moveTo(6.5, -13);
    ctx.lineTo(10, -29);
    ctx.stroke();
    ctx.strokeStyle = c('#65a30d');
    ctx.lineWidth = 2.6;
    ctx.stroke();

    // Giant Riveted Iron Siege Bomb with White Skull Mark
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 2.1;
    const bombGrad = ctx.createRadialGradient(-3.5, -39, 2, 0, -35, 12);
    bombGrad.addColorStop(0, c('#71717a'));
    bombGrad.addColorStop(0.45, c('#27272a'));
    bombGrad.addColorStop(1, c('#09090b'));
    ctx.fillStyle = bombGrad;
    ctx.beginPath();
    ctx.arc(0, -35, 10.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      ctx.strokeStyle = '#52525b';
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(-9.8, -35);
      ctx.lineTo(9.8, -35);
      ctx.stroke();
      ctx.fillStyle = '#e4e4e7';
      ctx.beginPath();
      ctx.arc(0, -35.5, 3.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#18181b';
      ctx.fillRect(-1.8, -36.4, 1.2, 1.2);
      ctx.fillRect(0.6, -36.4, 1.2, 1.2);
    }

    // Brass fuse collar, burning wick & blazing spark!
    ctx.fillStyle = c('#ca8a04');
    ctx.strokeStyle = flash ? '#ffffff' : INK;
    ctx.lineWidth = 1.5;
    ctx.fillRect(-3.4, -47, 6.8, 3.5);
    ctx.strokeRect(-3.4, -47, 6.8, 3.5);
    ctx.strokeStyle = '#d97706';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -47);
    ctx.quadraticCurveTo(5.5, -52, 11, -49.5);
    ctx.stroke();

    if (!flash) {
      const spR = 4 + Math.sin(time * 38) * 1.9;
      const glow = ctx.createRadialGradient(11, -49.5, 1, 11, -49.5, spR + 4.5);
      glow.addColorStop(0, '#ffffff');
      glow.addColorStop(0.35, '#fde047');
      glow.addColorStop(0.7, 'rgba(249, 115, 22, 0.8)');
      glow.addColorStop(1, 'rgba(249, 115, 22, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(11, -49.5, spR + 4.5, 0, Math.PI * 2);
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
        ? Math.sin((enemy.attackSwingTimer / 0.48) * Math.PI) * 1.35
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

    // 4. Giant Skull & Abyssal Void Orb Staff (Raises Skyward While Channeling, Swings on Basic Attack!)
    const staffSwing =
      enemy.attackSwingTimer > 0
        ? Math.sin((enemy.attackSwingTimer / 0.48) * Math.PI) * 1.35
        : 0;
    ctx.save();
    ctx.translate(23 + staffSwing * 4, isChanneling ? -26 : -8);
    ctx.rotate(isChanneling ? -0.15 : 0.12 + staffSwing);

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

  private drawVineRootOverlay(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    r: number,
    time: number,
  ): void {
    drawWrithingVineRoot(ctx, x, y, r, time);
  }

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
