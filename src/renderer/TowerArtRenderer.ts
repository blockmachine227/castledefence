import type { TowerInstance } from '../types';
import type { TowerAnimState } from './AnimationController';

const INK = '#1a1410';

/**
 * High-craft procedural architectural vector renderer for all 4 tower families
 * (progressive Tier 1 -> 2 -> 3 height, stonework & banners) and all 8 iconic
 * Tier 4 specialization masterpieces.
 */
export class TowerArtRenderer {
  drawTower(
    ctx: CanvasRenderingContext2D,
    tower: TowerInstance,
    anim: TowerAnimState,
    isSelected: boolean,
    time: number,
    shortLabel: string,
    accentColor: string,
  ): void {
    const { x, y } = tower.position;
    ctx.save();
    ctx.translate(x, y);

    if (isSelected) {
      ctx.beginPath();
      ctx.ellipse(0, 8, 34, 21, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3.2;
      ctx.stroke();
    }

    // Deep cast ground drop shadow
    ctx.fillStyle = 'rgba(14, 26, 6, 0.48)';
    ctx.beginPath();
    ctx.ellipse(5, 12, 30, 15.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // 3D Stone Foundation Plinth (grows wider/sturdier with tier)
    const plinthW = tower.tier === 4 ? 28 : 23 + tower.tier * 1.4;
    const plinthGrad = ctx.createLinearGradient(-plinthW, 3, plinthW, 12);
    plinthGrad.addColorStop(0, '#a8a29e');
    plinthGrad.addColorStop(0.55, '#78716c');
    plinthGrad.addColorStop(1, '#44403c');
    ctx.fillStyle = plinthGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.ellipse(0, 8, plinthW, 13, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Render specific architectural family / Tier 4 specialization
    if (tower.type === 'barracks') {
      if (tower.specializationId === 'paladins') {
        this.drawPaladinsFortress(ctx, time);
      } else if (tower.specializationId === 'barbarians') {
        this.drawBarbariansOutpost(ctx, time);
      } else {
        this.drawBarracksBase(ctx, tower.tier, time);
      }
    } else if (tower.type === 'archer') {
      if (tower.specializationId === 'rangers') {
        this.drawRangersTreehouse(ctx, anim, time);
      } else if (tower.specializationId === 'musketeers') {
        this.drawMusketeersBastion(ctx, anim, time);
      } else {
        this.drawArcherBase(ctx, tower.tier, anim, time);
      }
    } else if (tower.type === 'mage') {
      if (tower.specializationId === 'arcane_wizard') {
        this.drawArcaneSpire(ctx, anim, time);
      } else if (tower.specializationId === 'sorcerer') {
        this.drawSorcererTower(ctx, anim, time);
      } else {
        this.drawMageBase(ctx, tower.tier, anim, time);
      }
    } else {
      if (tower.specializationId === 'big_bertha') {
        this.drawBigBertha(ctx, anim);
      } else if (tower.specializationId === 'tesla') {
        this.drawTeslaCoil(ctx, anim, time);
      } else {
        this.drawArtilleryBase(ctx, tower.tier, anim);
      }
    }

    // Tier Stars / T4 Overclock Crown Banner
    const topBadgeY = tower.tier === 4 ? -48 : -34 - tower.tier * 4;
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.92)';
    ctx.lineWidth = 3.2;
    if (tower.tier < 4) {
      ctx.font = 'bold 11px system-ui, sans-serif';
      const stars = '★'.repeat(tower.tier);
      ctx.strokeText(stars, 0, topBadgeY);
      ctx.fillStyle = '#fde047';
      ctx.fillText(stars, 0, topBadgeY);
    } else {
      const ocTag = tower.overclockLevel > 0 ? ` +${tower.overclockLevel}` : '';
      const txt = `★T4${ocTag}`;
      ctx.font = 'bold 11.5px system-ui, sans-serif';
      ctx.strokeText(txt, 0, topBadgeY);
      ctx.fillStyle = accentColor;
      ctx.fillText(txt, 0, topBadgeY);
    }

    // Readable Nameplate
    ctx.font = 'bold 10.5px system-ui, sans-serif';
    ctx.strokeText(shortLabel, 0, 31);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(shortLabel, 0, 31);

    ctx.restore();
  }

  // =========================================================================
  // 1. BARRACKS FAMILY (T1-T3, PALADINS, BARBARIANS)
  // =========================================================================

  private drawBarracksBase(ctx: CanvasRenderingContext2D, tier: number, time: number): void {
    const h = 18 + tier * 5;
    const w = 34 + tier * 2;

    // Stone masonry walls with shaded right side
    const wallGrad = ctx.createLinearGradient(-w / 2, -h, w / 2, 8);
    wallGrad.addColorStop(0, tier >= 3 ? '#f1f5f9' : '#d6d3d1');
    wallGrad.addColorStop(0.6, '#94a3b8');
    wallGrad.addColorStop(1, '#475569');
    ctx.fillStyle = wallGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-w / 2, 7 - h, w, h, 3);
    ctx.fill();
    ctx.stroke();

    // Stone brick course lines
    ctx.strokeStyle = 'rgba(30, 41, 59, 0.32)';
    ctx.lineWidth = 1.2;
    for (let y = 7 - h + 6; y < 5; y += 6) {
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 2, y);
      ctx.lineTo(w / 2 - 2, y);
      ctx.stroke();
    }

    // Tier 2+: Crenellated side battlements
    if (tier >= 2) {
      ctx.fillStyle = '#cbd5e1';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      for (const bx of [-w / 2 - 3, w / 2 - 5]) {
        ctx.fillRect(bx, 4 - h, 8, 9);
        ctx.strokeRect(bx, 4 - h, 8, 9);
      }
    }

    // Arched troop deployment gateway
    ctx.fillStyle = '#291a10';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 7, 8, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    // Wooden double doors slightly ajar
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -1);
    ctx.lineTo(0, 7);
    ctx.stroke();

    // Sloped Royal Blue Shingled Roof (steeper & richer at higher tiers)
    const roofPeak = -10 - h * 0.72;
    const roofGrad = ctx.createLinearGradient(-w / 2 - 5, roofPeak, w / 2 + 5, 8 - h);
    roofGrad.addColorStop(0, tier === 3 ? '#60a5fa' : '#3b82f6');
    roofGrad.addColorStop(0.5, '#1d4ed8');
    roofGrad.addColorStop(1, '#1e3a8a');
    ctx.fillStyle = roofGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-w / 2 - 5, 9 - h);
    ctx.lineTo(0, roofPeak);
    ctx.lineTo(w / 2 + 5, 9 - h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Shield crest over doorway at T3
    if (tier >= 3) {
      ctx.fillStyle = '#facc15';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-5, -h + 10);
      ctx.lineTo(5, -h + 10);
      ctx.lineTo(4, -h + 17);
      ctx.lineTo(0, -h + 20);
      ctx.lineTo(-4, -h + 17);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Fluttering Banner Flag
    this.drawWavingFlag(ctx, 0, roofPeak, '#38bdf8', time);
  }

  private drawPaladinsFortress(ctx: CanvasRenderingContext2D, time: number): void {
    // Gleaming White Marble & Golden Cathedral Fortress!
    const marbleGrad = ctx.createLinearGradient(-22, -28, 22, 8);
    marbleGrad.addColorStop(0, '#ffffff');
    marbleGrad.addColorStop(0.55, '#f1f5f9');
    marbleGrad.addColorStop(1, '#cbd5e1');

    ctx.fillStyle = marbleGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-22, -24, 44, 31, 4);
    ctx.fill();
    ctx.stroke();

    // Twin fluted marble pillars flanking the holy archway
    for (const px of [-17, 11]) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(px, -22, 6, 28);
      ctx.strokeRect(px, -22, 6, 28);
      ctx.fillStyle = '#facc15';
      ctx.fillRect(px - 1, -24, 8, 3);
    }

    // Golden-rimmed Cathedral Doorway
    ctx.fillStyle = '#1e293b';
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 7, 9, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gleaming Golden Dome / Stepped Cathedral Roof
    const goldGrad = ctx.createLinearGradient(-26, -42, 26, -22);
    goldGrad.addColorStop(0, '#fef08a');
    goldGrad.addColorStop(0.45, '#eab308');
    goldGrad.addColorStop(1, '#a16207');
    ctx.fillStyle = goldGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-26, -22);
    ctx.quadraticCurveTo(-12, -38, 0, -41);
    ctx.quadraticCurveTo(12, -38, 26, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Radiant Glowing Golden Cross / Holy Chalice Emblem at Peak!
    const glow = 0.7 + Math.sin(time * 5) * 0.3;
    ctx.save();
    ctx.fillStyle = `rgba(254, 240, 138, ${0.42 * glow})`;
    ctx.beginPath();
    ctx.arc(0, -45, 13, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.6;
    ctx.fillRect(-2.5, -54, 5, 17);
    ctx.strokeRect(-2.5, -54, 5, 17);
    ctx.fillRect(-8, -49, 16, 4.5);
    ctx.strokeRect(-8, -49, 16, 4.5);
    ctx.restore();
  }

  private drawBarbariansOutpost(ctx: CanvasRenderingContext2D, time: number): void {
    // Sharpened Log Palisades flanking the war hall!
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    for (const sx of [-24, -19, 15, 20]) {
      ctx.beginPath();
      ctx.moveTo(sx, 7);
      ctx.lineTo(sx, -14);
      ctx.lineTo(sx + 2.5, -20);
      ctx.lineTo(sx + 5, -14);
      ctx.lineTo(sx + 5, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Timber Mead Hall Body
    const woodGrad = ctx.createLinearGradient(-18, -22, 18, 8);
    woodGrad.addColorStop(0, '#92400e');
    woodGrad.addColorStop(0.6, '#713f12');
    woodGrad.addColorStop(1, '#451a03');
    ctx.fillStyle = woodGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.fillRect(-18, -22, 36, 29);
    ctx.strokeRect(-18, -22, 36, 29);

    // Dark Fur-Draped Entrance
    ctx.fillStyle = '#1c1008';
    ctx.beginPath();
    ctx.arc(0, 7, 9, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Jagged Crimson War-Tent / Spiked Timber Roof
    const roofGrad = ctx.createLinearGradient(-24, -40, 24, -20);
    roofGrad.addColorStop(0, '#ef4444');
    roofGrad.addColorStop(0.6, '#b91c1c');
    roofGrad.addColorStop(1, '#7f1d1d');
    ctx.fillStyle = roofGrad;
    ctx.beginPath();
    ctx.moveTo(-24, -19);
    ctx.lineTo(0, -40);
    ctx.lineTo(24, -19);
    ctx.lineTo(14, -22);
    ctx.lineTo(0, -18);
    ctx.lineTo(-14, -22);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Giant Curved Ivory Bull Horns Mounted Above Entrance!
    ctx.fillStyle = '#fef3c7';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 5, -24);
      ctx.bezierCurveTo(dir * 18, -24, dir * 24, -33, dir * 16, -42);
      ctx.bezierCurveTo(dir * 18, -33, dir * 12, -29, dir * 5, -29);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Center Iron Skull Plate + Fluttering Crimson War Flags
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(0, -26, 5.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    this.drawWavingFlag(ctx, -18, -20, '#ef4444', time);
    this.drawWavingFlag(ctx, 18, -20, '#dc2626', time + 1.5);
  }

  // =========================================================================
  // 2. ARCHER FAMILY (T1-T3 + 2 ARCHERS, RANGERS TREEHOUSE, MUSKETEERS BASTION)
  // =========================================================================

  private drawArcherBase(
    ctx: CanvasRenderingContext2D,
    tier: number,
    anim: TowerAnimState,
    _time: number,
  ): void {
    const h = 22 + tier * 6;
    const baseW = 16 + tier;
    const topW = 13 + tier;

    // Tapered Timber / Stone Watchtower Shaft
    const grad = ctx.createLinearGradient(-baseW, -h, baseW, 8);
    if (tier >= 3) {
      grad.addColorStop(0, '#e2e8f0');
      grad.addColorStop(0.55, '#94a3b8');
      grad.addColorStop(1, '#475569');
    } else {
      grad.addColorStop(0, '#c28848');
      grad.addColorStop(0.55, '#8c5a2b');
      grad.addColorStop(1, '#573618');
    }
    ctx.fillStyle = grad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-baseW, 7);
    ctx.lineTo(-topW, 7 - h);
    ctx.lineTo(topW, 7 - h);
    ctx.lineTo(baseW, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Timber cross-bracing beams
    if (tier <= 2) {
      ctx.strokeStyle = '#4a2b10';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-baseW + 3, 5);
      ctx.lineTo(topW - 2, 10 - h);
      ctx.moveTo(baseW - 3, 5);
      ctx.lineTo(-topW + 2, 10 - h);
      ctx.stroke();
    }

    // Elevated Wooden Crenellated Balcony
    const balY = 7 - h;
    ctx.fillStyle = tier >= 3 ? '#166534' : '#b47b44';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.fillRect(-topW - 5, balY - 7, (topW + 5) * 2, 9);
    ctx.strokeRect(-topW - 5, balY - 7, (topW + 5) * 2, 9);

    // 2 Tiny Hooded Archers on Top Aiming Toward Target!
    this.drawMiniShooter(ctx, -7, balY - 12, anim, '#22c55e', '#15803d', false);
    this.drawMiniShooter(ctx, 7, balY - 12, anim, '#4ade80', '#166534', false);
  }

  private drawRangersTreehouse(
    ctx: CanvasRenderingContext2D,
    anim: TowerAnimState,
    time: number,
  ): void {
    // Ancient Gnarled Oak Trunk with Spreading Roots (Bezier)
    const barkGrad = ctx.createLinearGradient(-18, -32, 18, 9);
    barkGrad.addColorStop(0, '#925c2e');
    barkGrad.addColorStop(0.55, '#6b3e19');
    barkGrad.addColorStop(1, '#3f220c');
    ctx.fillStyle = barkGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-21, 9);
    ctx.bezierCurveTo(-13, 2, -13, -16, -15, -26);
    ctx.lineTo(15, -26);
    ctx.bezierCurveTo(13, -16, 13, 2, 21, 9);
    ctx.quadraticCurveTo(0, 6, -21, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Winding Green Vines Wrapping the Trunk!
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(-13, 5);
    ctx.bezierCurveTo(-4, -2, 12, -5, 11, -15);
    ctx.bezierCurveTo(9, -21, -8, -22, -12, -27);
    ctx.stroke();

    // Lush Multi-Crown Forest Canopy Supporting the Treehouse Deck!
    const sway = Math.sin(time * 3) * 1.5;
    ctx.save();
    ctx.translate(sway, 0);
    const puffs = [
      { ox: -18, oy: -25, r: 11 },
      { ox: 18, oy: -25, r: 11 },
      { ox: -9, oy: -21, r: 10 },
      { ox: 9, oy: -21, r: 10 },
    ];
    ctx.fillStyle = '#14532d';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    for (const p of puffs) {
      ctx.beginPath();
      ctx.arc(p.ox, p.oy, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#22c55e';
    for (const p of puffs) {
      ctx.beginPath();
      ctx.arc(p.ox - 1.5, p.oy - 2, p.r * 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Wooden Treetop Archer Deck
    ctx.fillStyle = '#a16207';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.fillRect(-19, -32, 38, 8);
    ctx.strokeRect(-19, -32, 38, 8);

    // 2 Green-Hooded Elven Rangers Drawing Bows!
    this.drawMiniShooter(ctx, -8, -37, anim, '#4ade80', '#15803d', false);
    this.drawMiniShooter(ctx, 8, -37, anim, '#86efac', '#166534', false);
  }

  private drawMusketeersBastion(
    ctx: CanvasRenderingContext2D,
    anim: TowerAnimState,
    time: number,
  ): void {
    // Red-Brick Steampunk Fortified Bastion Tower!
    const brickGrad = ctx.createLinearGradient(-18, -34, 18, 8);
    brickGrad.addColorStop(0, '#b91c1c');
    brickGrad.addColorStop(0.55, '#991b1b');
    brickGrad.addColorStop(1, '#5c1414');
    ctx.fillStyle = brickGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-18, -30, 36, 37, 3);
    ctx.fill();
    ctx.stroke();

    // Brick course mortar lines
    ctx.strokeStyle = 'rgba(254, 226, 226, 0.25)';
    ctx.lineWidth = 1.1;
    for (let y = -24; y <= 2; y += 6) {
      ctx.beginPath();
      ctx.moveTo(-16, y);
      ctx.lineTo(16, y);
      ctx.stroke();
    }

    // Rotating Brass Steampunk Gear on Tower Facade!
    ctx.save();
    ctx.translate(-9, -12);
    ctx.rotate(time * 1.4);
    ctx.fillStyle = '#f59e0b';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI * 2) / 16;
      const r = i % 2 === 0 ? 7.5 : 5.2;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#451a03';
    ctx.beginPath();
    ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    // Mounted Brass Sniper Telescope on Right Side!
    ctx.save();
    ctx.translate(15, -24);
    ctx.rotate(anim.aimAngle * 0.3);
    ctx.fillStyle = '#eab308';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.fillRect(-3, -2.5, 13, 5);
    ctx.strokeRect(-3, -2.5, 13, 5);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(8, -2, 2.5, 4);
    ctx.restore();

    // Iron-Trimmed Sniper Parapet
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.fillRect(-21, -35, 42, 8);
    ctx.strokeRect(-21, -35, 42, 8);

    // 2 Tricorn-Hatted Musketeers aiming long rifles + White Gunpowder Smoke on fire!
    this.drawMiniShooter(ctx, -7, -40, anim, '#0f766e', '#1e293b', true);
    this.drawMiniShooter(ctx, 7, -40, anim, '#115e59', '#0f172a', true);
  }

  private drawMiniShooter(
    ctx: CanvasRenderingContext2D,
    ox: number,
    oy: number,
    anim: TowerAnimState,
    hoodColor: string,
    bodyColor: string,
    isMusketeer: boolean,
  ): void {
    const aim = anim.aimAngle;
    const facingLeft = Math.cos(aim) < 0;
    const kickX = -Math.cos(aim) * anim.recoil * (isMusketeer ? 4.5 : 3);
    const kickY = -Math.sin(aim) * anim.recoil * (isMusketeer ? 4.5 : 3);

    ctx.save();
    ctx.translate(ox + kickX, oy + kickY);

    ctx.save();
    ctx.scale(facingLeft ? -1 : 1, 1);
    ctx.fillStyle = bodyColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 1, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (isMusketeer) {
      // Tricorn Hat with gold trim!
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(-7, -2);
      ctx.lineTo(0, -8);
      ctx.lineTo(7, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(-6, -2);
      ctx.lineTo(6, -2);
      ctx.stroke();
    } else {
      // Pointed Archer Hood
      ctx.fillStyle = hoodColor;
      ctx.beginPath();
      ctx.moveTo(-5.5, -1);
      ctx.lineTo(0, -8.5);
      ctx.lineTo(5.5, -1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    // Rotating Weapon
    ctx.rotate(aim);
    if (isMusketeer) {
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.fillRect(-2, -1.5, 7, 3);
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(4, -1.8, 17, 3.6);
      ctx.strokeRect(4, -1.8, 17, 3.6);

      // White Gunpowder Smoke Cloud + Muzzle Flash on fire!
      if (anim.muzzleFlashTimer > 0) {
        const f = anim.muzzleFlashTimer / 0.14;
        ctx.fillStyle = `rgba(248, 250, 252, ${0.85 * f})`;
        ctx.beginPath();
        ctx.arc(24 + (1 - f) * 7, -2, 6 + (1 - f) * 5, 0, Math.PI * 2);
        ctx.arc(22 + (1 - f) * 5, 3, 4.5 + (1 - f) * 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(22, 0, 5.5 * f, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = '#f59e0b';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(3, 0, 7.5, -Math.PI * 0.44, Math.PI * 0.44);
      ctx.stroke();
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(3, 0);
      ctx.lineTo(12, 0);
      ctx.stroke();
    }

    ctx.restore();
  }

  // =========================================================================
  // 3. MAGE FAMILY (T1-T3 SPIRES, ARCANE WIZARD, SORCERER)
  // =========================================================================

  private drawMageBase(
    ctx: CanvasRenderingContext2D,
    tier: number,
    anim: TowerAnimState,
    time: number,
  ): void {
    const h = 24 + tier * 6;
    const baseW = 16 + tier;
    const topW = 10 + tier * 0.6;

    // Tapered Stone Wizard Spire
    const stoneGrad = ctx.createLinearGradient(-baseW, -h, baseW, 8);
    stoneGrad.addColorStop(0, '#e2e8f0');
    stoneGrad.addColorStop(0.55, '#94a3b8');
    stoneGrad.addColorStop(1, '#475569');
    ctx.fillStyle = stoneGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-baseW, 7);
    ctx.lineTo(-topW, 7 - h);
    ctx.lineTo(topW, 7 - h);
    ctx.lineTo(baseW, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing Violet Gothic Arched Window
    ctx.fillStyle = '#c084fc';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(0, 7 - h * 0.45, 3.8, Math.PI, 0);
    ctx.lineTo(3.8, 7 - h * 0.25);
    ctx.lineTo(-3.8, 7 - h * 0.25);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Conical Wizard Cap Roof at Tier 1-2 / Open Orb Cradle at Tier 3
    const orbY = 7 - h - 10 + Math.sin(time * 4.5) * 3 - anim.recoil * 4;
    const flare = anim.muzzleFlashTimer > 0 ? 1.4 : 1;

    const glow = ctx.createRadialGradient(0, orbY, 2, 0, orbY, 14 * flare);
    glow.addColorStop(0, '#f5d0fe');
    glow.addColorStop(0.5, 'rgba(168, 85, 247, 0.7)');
    glow.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, orbY, 14 * flare, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = anim.muzzleFlashTimer > 0 ? '#ffffff' : '#a855f7';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, orbY, (6 + tier) * flare, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  private drawArcaneSpire(
    ctx: CanvasRenderingContext2D,
    anim: TowerAnimState,
    time: number,
  ): void {
    // Dark Faceted Obsidian Spire!
    const obsGrad = ctx.createLinearGradient(-19, -38, 19, 8);
    obsGrad.addColorStop(0, '#581c87');
    obsGrad.addColorStop(0.45, '#2e1065');
    obsGrad.addColorStop(1, '#090414');
    ctx.fillStyle = obsGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-19, 8);
    ctx.lineTo(-11, -28);
    ctx.lineTo(-15, -34);
    ctx.lineTo(-7, -30);
    ctx.lineTo(7, -30);
    ctx.lineTo(15, -34);
    ctx.lineTo(11, -28);
    ctx.lineTo(19, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing Magenta Rune Veins on Obsidian Walls
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.lineTo(0, -24);
    ctx.moveTo(-5, -10);
    ctx.lineTo(0, -16);
    ctx.lineTo(5, -10);
    ctx.stroke();

    // Tilted Orbiting Arcane Rune Ring around the Floating Crystal!
    const floatY = Math.sin(time * 4.2) * 3.5 - anim.recoil * 5;
    const cy = -41 + floatY;

    ctx.save();
    ctx.translate(0, cy);
    ctx.scale(1, 0.42);
    ctx.rotate(time * 2.2);
    ctx.strokeStyle = '#d946ef';
    ctx.lineWidth = 2.6;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.arc(0, 0, 19, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Levitating Rotating Faceted Purple Crystal!
    const flare = anim.muzzleFlashTimer > 0 ? 1.35 : 1;
    const glow = ctx.createRadialGradient(0, cy, 2, 0, cy, 18 * flare);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.45, 'rgba(217, 70, 239, 0.75)');
    glow.addColorStop(1, 'rgba(192, 38, 211, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, cy, 18 * flare, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(0, cy);
    ctx.scale(Math.cos(time * 2.5) * 0.35 + 0.85, 1);
    const crysGrad = ctx.createLinearGradient(-8, -11, 8, 11);
    crysGrad.addColorStop(0, '#f5d0fe');
    crysGrad.addColorStop(0.5, '#c026d3');
    crysGrad.addColorStop(1, '#581c87');
    ctx.fillStyle = anim.muzzleFlashTimer > 0 ? '#ffffff' : crysGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -12 * flare);
    ctx.lineTo(8 * flare, 0);
    ctx.lineTo(0, 12 * flare);
    ctx.lineTo(-8 * flare, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawSorcererTower(
    ctx: CanvasRenderingContext2D,
    anim: TowerAnimState,
    time: number,
  ): void {
    // Dark Cursed Warlock Tower with Bone Skull & Green/Orange Flame Braziers!
    const bodyGrad = ctx.createLinearGradient(-19, -34, 19, 8);
    bodyGrad.addColorStop(0, '#57534e');
    bodyGrad.addColorStop(0.55, '#292524');
    bodyGrad.addColorStop(1, '#14110f');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-20, 8);
    ctx.lineTo(-14, -30);
    ctx.lineTo(14, -30);
    ctx.lineTo(20, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Twin Flickering Flame Braziers (Left: Emerald Curse Fire, Right: Orange Brimstone!)
    const f1 = Math.sin(time * 13) * 2.2;
    const f2 = Math.cos(time * 14) * 2.2;
    const braziers = [
      { bx: -15, outer: '#22c55e', inner: '#bbf7d0', f: f1 },
      { bx: 15, outer: '#f97316', inner: '#fef08a', f: f2 },
    ];
    for (const b of braziers) {
      ctx.fillStyle = '#44403c';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(b.bx, -29, 5.5, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = b.outer;
      ctx.beginPath();
      ctx.moveTo(b.bx - 5, -30);
      ctx.quadraticCurveTo(b.bx + b.f, -43, b.bx, -45 - Math.abs(b.f));
      ctx.quadraticCurveTo(b.bx + 5, -38, b.bx + 5, -30);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = b.inner;
      ctx.beginPath();
      ctx.arc(b.bx, -33, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center Carved Bone Skull Ornament with Glowing Curse Eyes!
    const skullY = -20;
    ctx.fillStyle = '#f5f5f4';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, skullY, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-5, skullY + 5, 10, 5);
    ctx.strokeRect(-5, skullY + 5, 10, 5);
    // Glowing green/orange eyes
    ctx.fillStyle = anim.muzzleFlashTimer > 0 ? '#ffffff' : '#4ade80';
    ctx.beginPath();
    ctx.arc(-3.5, skullY - 1, 2.4, 0, Math.PI * 2);
    ctx.arc(3.5, skullY - 1, 2.4, 0, Math.PI * 2);
    ctx.fill();

    // Small Rock Golem Totem Sitting Right Beside Tower Base!
    ctx.save();
    ctx.translate(21, 5);
    ctx.fillStyle = '#78716c';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-6, -8, 12, 11, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(-3, -5, 2, 2);
    ctx.fillRect(1, -5, 2, 2);
    ctx.restore();
  }

  // =========================================================================
  // 4. ARTILLERY FAMILY (T1-T3, BIG BERTHA, TESLA)
  // =========================================================================

  private drawArtilleryBase(
    ctx: CanvasRenderingContext2D,
    tier: number,
    anim: TowerAnimState,
  ): void {
    const h = 16 + tier * 3.5;
    const w = 36 + tier * 2;

    // Heavy Stone & Iron Dwarven Emplacement Bunker
    const bunkGrad = ctx.createLinearGradient(-w / 2, -h, w / 2, 8);
    bunkGrad.addColorStop(0, '#a8a29e');
    bunkGrad.addColorStop(0.5, '#78716c');
    bunkGrad.addColorStop(1, '#44403c');
    ctx.fillStyle = bunkGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-w / 2, 8 - h, w, h, 5);
    ctx.fill();
    ctx.stroke();

    // Brass Armor Band + Rivets
    ctx.fillStyle = '#b45309';
    ctx.fillRect(-w / 2 + 2, 3 - h * 0.45, w - 4, 4);
    ctx.fillStyle = '#fde047';
    for (const rx of [-12, 0, 12]) {
      ctx.beginPath();
      ctx.arc(rx, 5 - h * 0.45, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Rotating Recoiling Siege Cannon Barrel
    ctx.save();
    ctx.translate(0, 6 - h);
    ctx.rotate(anim.aimAngle);
    ctx.translate(-anim.recoil * 8, 0);

    ctx.fillStyle = '#334155';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 0, 9.5 + tier, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const bLen = 17 + tier * 2.5;
    const bH = 8.5 + tier * 1.2;
    const barrelGrad = ctx.createLinearGradient(0, -bH / 2, 0, bH / 2);
    barrelGrad.addColorStop(0, '#64748b');
    barrelGrad.addColorStop(0.5, '#1e293b');
    barrelGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = barrelGrad;
    ctx.beginPath();
    ctx.roundRect(1, -bH / 2, bLen, bH, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(bLen - 3, -bH / 2 - 1, 5, bH + 2);
    ctx.strokeRect(bLen - 3, -bH / 2 - 1, 5, bH + 2);

    if (anim.muzzleFlashTimer > 0) {
      const f = Math.min(1, anim.muzzleFlashTimer / 0.14);
      ctx.fillStyle = 'rgba(249, 115, 22, 0.88)';
      ctx.beginPath();
      ctx.arc(bLen + 6, 0, 13 * f, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(bLen + 4, 0, 7 * f, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBigBertha(ctx: CanvasRenderingContext2D, anim: TowerAnimState): void {
    // Colossal Burnished-Brass & Steel Heavy Siege Fortress!
    const brassGrad = ctx.createLinearGradient(-24, -24, 24, 10);
    brassGrad.addColorStop(0, '#fcd34d');
    brassGrad.addColorStop(0.45, '#b45309');
    brassGrad.addColorStop(1, '#451a03');
    ctx.fillStyle = brassGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-24, -18, 48, 26, 6);
    ctx.fill();
    ctx.stroke();

    // Glowing furnace exhaust vents on front armor plate
    ctx.fillStyle = '#f97316';
    for (const vx of [-8, 0, 8]) {
      ctx.fillRect(vx - 2, -6, 4, 9);
      ctx.strokeRect(vx - 2, -6, 4, 9);
    }

    // Twin Side-Mounted Homing Missile Pods!
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * 23, -15);
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(-5, -10, 10, 16, 3);
      ctx.fill();
      ctx.stroke();
      // Red missile nosecones peeking out!
      ctx.fillStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(-2, -10, 2.5, Math.PI, 0);
      ctx.arc(2, -10, 2.5, Math.PI, 0);
      ctx.fill();
      ctx.restore();
    }

    // Giant Recoiling Heavy Siege Cannon Turret!
    ctx.save();
    ctx.translate(0, -19);
    ctx.rotate(anim.aimAngle);
    ctx.translate(-anim.recoil * 11, 0);

    // Armored Turret Dome
    const domeGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, 15);
    domeGrad.addColorStop(0, '#94a3b8');
    domeGrad.addColorStop(0.6, '#334155');
    domeGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = domeGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(0, 0, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Massive Heavy Barrel + Reinforced Brass Collar
    ctx.fillStyle = '#1c1917';
    ctx.beginPath();
    ctx.roundRect(2, -8, 26, 16, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(22, -9.5, 7, 19);
    ctx.strokeRect(22, -9.5, 7, 19);

    if (anim.muzzleFlashTimer > 0) {
      const f = Math.min(1, anim.muzzleFlashTimer / 0.14);
      ctx.fillStyle = 'rgba(249, 115, 22, 0.9)';
      ctx.beginPath();
      ctx.arc(34, 0, 19 * f, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(31, 0, 11 * f, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawTeslaCoil(
    ctx: CanvasRenderingContext2D,
    anim: TowerAnimState,
    time: number,
  ): void {
    // Riveted Steel Generator Base
    const baseGrad = ctx.createLinearGradient(-20, -16, 20, 8);
    baseGrad.addColorStop(0, '#94a3b8');
    baseGrad.addColorStop(0.5, '#475569');
    baseGrad.addColorStop(1, '#1e293b');
    ctx.fillStyle = baseGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-20, -14, 40, 22, 4);
    ctx.fill();
    ctx.stroke();

    // Central Iron Lightning Rod Mast
    ctx.fillStyle = '#334155';
    ctx.fillRect(-5, -40, 10, 28);
    ctx.strokeRect(-5, -40, 10, 28);

    // Multi-Layer Copper Wound Coils (4 gleaming rings!)
    for (let i = 0; i < 4; i++) {
      const cy = -18 - i * 5.5;
      const cw = 26 - i * 3;
      const copperGrad = ctx.createLinearGradient(-cw / 2, cy, cw / 2, cy);
      copperGrad.addColorStop(0, '#fb923c');
      copperGrad.addColorStop(0.5, '#ea580c');
      copperGrad.addColorStop(1, '#7c2d12');
      ctx.fillStyle = copperGrad;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.roundRect(-cw / 2, cy - 2.5, cw, 5, 2.5);
      ctx.fill();
      ctx.stroke();
    }

    // Twin Top Metallic Electrodes + Central Conductor Sphere
    const spheres = [
      { sx: -13, sy: -38, r: 5 },
      { sx: 13, sy: -38, r: 5 },
      { sx: 0, sy: -44, r: 7.5 },
    ];
    for (const sp of spheres) {
      const spGrad = ctx.createRadialGradient(sp.sx - 2, sp.sy - 2, 1, sp.sx, sp.sy, sp.r);
      spGrad.addColorStop(0, '#ffffff');
      spGrad.addColorStop(0.5, '#38bdf8');
      spGrad.addColorStop(1, '#0369a1');
      ctx.fillStyle = spGrad;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(sp.sx, sp.sy, sp.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Constant Live Crackling Electric Arcs Snapping Between the 3 Spheres!
    const flare = anim.muzzleFlashTimer > 0 ? 1.6 : 1;
    ctx.save();
    ctx.fillStyle = `rgba(56, 189, 248, ${0.26 * flare})`;
    ctx.beginPath();
    ctx.arc(0, -42, 18 * flare, 0, Math.PI * 2);
    ctx.fill();

    const drawArc = (x1: number, y1: number, x2: number, y2: number, seed: number) => {
      const mx = (x1 + x2) / 2 + Math.sin(time * 42 + seed) * 5;
      const my = (y1 + y2) / 2 + Math.cos(time * 38 + seed) * 5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(mx, my);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3.8;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    };

    drawArc(-13, -38, 0, -44, 1);
    drawArc(0, -44, 13, -38, 2.7);
    if (Math.sin(time * 25) > 0.1 || anim.muzzleFlashTimer > 0) {
      drawArc(-13, -38, 13, -38, 5.1);
    }
    ctx.restore();
  }

  private drawWavingFlag(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    time: number,
  ): void {
    const wave = Math.sin(time * 7) * 2.8;
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 16);
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y - 16);
    ctx.quadraticCurveTo(x + 7, y - 14 + wave, x + 13, y - 12 + wave);
    ctx.quadraticCurveTo(x + 7, y - 10 + wave * 0.5, x, y - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
