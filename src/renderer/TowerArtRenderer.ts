import type { TowerInstance } from '../types';
import type { TowerAnimState } from './AnimationController';

const INK = '#14110f';

const TOWER_SPRITE_PATHS: Record<string, string> = {
  barracks: 'assets/towers/tower_barracks.png',
  archer: 'assets/towers/tower_archer.png',
  mage: 'assets/towers/tower_mage.png',
  artillery: 'assets/towers/tower_artillery.png',
  paladins: 'assets/towers/tower_paladins.png',
  barbarians: 'assets/towers/tower_barbarians.png',
  magic_school: 'assets/towers/tower_magic_school.png',
  rangers: 'assets/towers/tower_rangers.png',
  musketeers: 'assets/towers/tower_musketeers.png',
  catapult: 'assets/towers/tower_catapult.png',
  arcane_wizard: 'assets/towers/tower_arcane.png',
  sorcerer: 'assets/towers/tower_sorcerer.png',
  chronomancer: 'assets/towers/tower_chronomancer.png',
  big_bertha: 'assets/towers/tower_big_bertha.png',
  tesla: 'assets/towers/tower_tesla.png',
  inferno_tower: 'assets/towers/tower_inferno_tower.png',
};

/**
 * Hand-painted, bold-inked cel-shaded dark-fantasy architectural renderer
 * for all 4 tower families (progressive Tier 1 -> 2 -> 3 stonework, ironwork & banners)
 * and all 8 iconic Tier 4 gothic/arcane/steampunk specialization masterpieces.
 */
export class TowerArtRenderer {
  private readonly spriteCache = new Map<string, HTMLImageElement>();

  private getTowerSprite(tower: TowerInstance): HTMLImageElement | null {
    const key = tower.specializationId ?? tower.type;
    const path = TOWER_SPRITE_PATHS[key];
    if (!path) return null;
    let img = this.spriteCache.get(key);
    if (!img) {
      img = new Image();
      img.src = path;
      this.spriteCache.set(key, img);
    }
    return img.complete && img.naturalWidth > 0 ? img : null;
  }
  drawTower(
    ctx: CanvasRenderingContext2D,
    tower: TowerInstance,
    anim: TowerAnimState,
    isSelected: boolean,
    time: number,
    _shortLabel: string,
    accentColor: string,
  ): void {
    const { x, y } = tower.position;
    ctx.save();
    ctx.translate(x, y);

    if (isSelected) {
      ctx.beginPath();
      ctx.ellipse(0, 8, 41, 24, 0, 0, Math.PI * 2);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3.2;
      ctx.stroke();
    }

    const sprite = this.getTowerSprite(tower);

    // Subtle shadow only for procedural fallback (sprites already have grounded isometric bases without a protruding oval spot)
    if (!sprite) {
      ctx.fillStyle = 'rgba(8, 12, 10, 0.56)';
      ctx.beginPath();
      ctx.ellipse(4, 16, 30, 14, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    // Chiseled stone plinth is only needed for procedural fallback towers (not sprites)
    if (!sprite) {
      const plinthW = tower.tier === 4 ? 26 : 22 + tower.tier * 1.1;
      const plinthGrad = ctx.createLinearGradient(-plinthW, 2, plinthW, 14);
      plinthGrad.addColorStop(0, '#6e747e');
      plinthGrad.addColorStop(0.5, '#464b54');
      plinthGrad.addColorStop(1, '#23262c');
      ctx.fillStyle = plinthGrad;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.ellipse(0, 9, plinthW, 13.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = '#8b929e';
      ctx.beginPath();
      ctx.ellipse(-1, 6.5, plinthW * 0.88, 10, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.stroke();
    }

    // 1.5x larger imposing scale (1.08 * 1.5 = 1.62x)
    let renderedSpriteH = 0;

    ctx.save();
    const towerScale = 1.62 * 0.7 * 1.1; // +10% tower size
    ctx.scale(towerScale, towerScale);
    if (sprite) {
      // Tier 4 max: 130x160 (scaled by 0.7 via towerScale); each lower tier is 10% smaller
      const tierScale = Math.pow(0.9, Math.max(0, 4 - tower.tier));
      let drawW = (130 * tierScale) / 1.62;
      let drawH = (160 * tierScale) / 1.62;
      if (tower.specializationId === 'sorcerer') {
        drawH *= 1.1;
      } else if (
        (tower.specializationId === 'musketeers' ||
          tower.specializationId === 'catapult' ||
          tower.specializationId === 'chronomancer' ||
          tower.specializationId === 'inferno_tower') &&
        sprite.naturalHeight > 0
      ) {
        if (tower.specializationId === 'chronomancer') {
          drawH *= 1.15;
        }
        drawW = drawH * (sprite.naturalWidth / sprite.naturalHeight);
      }
      renderedSpriteH = drawH * towerScale;

      ctx.save();
      ctx.translate(0, 28);

      // Subtle ambient magic/holy glow behind arcane/sorcerer/chronomancer/tesla/inferno_tower/paladins/magic_school spires
      if (
        tower.type === 'mage' ||
        tower.specializationId === 'tesla' ||
        tower.specializationId === 'inferno_tower' ||
        tower.specializationId === 'paladins' ||
        tower.specializationId === 'magic_school'
      ) {
        const pulse = 0.65 + Math.sin(time * 4.5) * 0.35;
        const glowColor =
          tower.specializationId === 'sorcerer' || tower.specializationId === 'inferno_tower'
            ? `rgba(249, 115, 22, ${0.22 * pulse})`
            : tower.specializationId === 'tesla' || tower.specializationId === 'chronomancer'
              ? `rgba(56, 189, 248, ${0.24 * pulse})`
              : tower.specializationId === 'paladins'
                ? `rgba(250, 204, 21, ${0.2 * pulse})`
                : `rgba(192, 132, 252, ${0.24 * pulse})`;
        const g = ctx.createRadialGradient(0, -drawH * 0.55, 4, 0, -drawH * 0.55, drawH * 0.62);
        g.addColorStop(0, glowColor);
        g.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(0, -drawH * 0.55, drawH * 0.62, 0, Math.PI * 2);
        ctx.fill();
      }

      if (
        (tower.specializationId === 'big_bertha' || tower.specializationId === 'catapult') &&
        anim.aimAngle !== 0 &&
        Math.cos(anim.aimAngle) > 0.05
      ) {
        ctx.scale(-1, 1);
      }
      ctx.drawImage(sprite, -drawW * 0.5, -drawH, drawW, drawH);
      ctx.restore();
    } else if (tower.type === 'barracks') {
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
        this.drawBigBertha(ctx, anim, time);
      } else if (tower.specializationId === 'tesla') {
        this.drawTeslaCoil(ctx, anim, time);
      } else {
        this.drawArtilleryBase(ctx, tower.tier, anim);
      }
    }
    ctx.restore();

    // Tier Stars / T4 Overclock Crown Banner
    const topBadgeY =
      renderedSpriteH > 0
        ? Math.min(-46, 2 - renderedSpriteH)
        : tower.tier === 4
          ? -56
          : -38 - tower.tier * 4.5;
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.94)';
    ctx.lineWidth = 3.4;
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

    ctx.restore();
  }

  // =========================================================================
  // 1. BARRACKS FAMILY (GOTHIC GUARDHOUSE, PALADIN CATHEDRAL, BARBARIAN HALL)
  // =========================================================================

  private drawBarracksBase(ctx: CanvasRenderingContext2D, tier: number, time: number): void {
    const h = 19 + tier * 5;
    const w = 35 + tier * 2;

    // Chiseled Dark-Slate Gothic Guardhouse Walls
    const wallGrad = ctx.createLinearGradient(-w / 2, -h, w / 2, 8);
    wallGrad.addColorStop(0, tier >= 3 ? '#b4bcc8' : '#969da8');
    wallGrad.addColorStop(0.52, '#5c6370');
    wallGrad.addColorStop(1, '#2b303a');
    ctx.fillStyle = wallGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-w / 2, 7 - h, w, h, 3);
    ctx.fill();
    ctx.stroke();

    // Inked stone block courses & sunlit left quoin stones
    ctx.fillStyle = 'rgba(226, 232, 240, 0.22)';
    ctx.fillRect(-w / 2 + 2, 9 - h, 6, h - 4);
    ctx.strokeStyle = 'rgba(20, 17, 15, 0.45)';
    ctx.lineWidth = 1.2;
    for (let y = 7 - h + 6; y < 5; y += 6) {
      ctx.beginPath();
      ctx.moveTo(-w / 2 + 2, y);
      ctx.lineTo(w / 2 - 2, y);
      ctx.stroke();
    }

    // Tier 2+: Twin Iron-Capped Corner Battlements
    if (tier >= 2) {
      ctx.fillStyle = '#7c8491';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.9;
      for (const bx of [-w / 2 - 3.5, w / 2 - 4.5]) {
        ctx.fillRect(bx, 3 - h, 8, 10);
        ctx.strokeRect(bx, 3 - h, 8, 10);
        ctx.fillStyle = '#ca8a04';
        ctx.fillRect(bx, 3 - h, 8, 2.2);
        ctx.fillStyle = '#7c8491';
      }
    }

    // Arched Iron-Bound Oak Garrison Gateway with Warm Amber Lantern Glow
    ctx.fillStyle = '#24150c';
    ctx.strokeStyle = '#64748b';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(0, 7, 8.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Warm torch sconce glow beside doorway
    const flicker = Math.sin(time * 14) * 1.1;
    const tGlow = ctx.createRadialGradient(-11, 0, 1, -11, 0, 7 + flicker);
    tGlow.addColorStop(0, 'rgba(254, 240, 138, 0.85)');
    tGlow.addColorStop(0.5, 'rgba(245, 158, 11, 0.35)');
    tGlow.addColorStop(1, 'rgba(245, 158, 11, 0)');
    ctx.fillStyle = tGlow;
    ctx.beginPath();
    ctx.arc(-11, 0, 7 + flicker, 0, Math.PI * 2);
    ctx.fill();

    // Royal-Cobalt Shingled Gothic Pitched Roof with Antique-Gold Ridge
    const roofPeak = -12 - h * 0.72;
    const roofGrad = ctx.createLinearGradient(-w / 2 - 6, roofPeak, w / 2 + 6, 8 - h);
    roofGrad.addColorStop(0, tier === 3 ? '#3b82f6' : '#2563eb');
    roofGrad.addColorStop(0.52, '#1d4ed8');
    roofGrad.addColorStop(1, '#172554');
    ctx.fillStyle = roofGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-w / 2 - 6, 9 - h);
    ctx.lineTo(0, roofPeak);
    ctx.lineTo(w / 2 + 6, 9 - h);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Gold eave trim & T3 Heraldic Shield Crest
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-w / 2 - 4, 8 - h);
    ctx.lineTo(w / 2 + 4, 8 - h);
    ctx.stroke();

    if (tier >= 3) {
      ctx.fillStyle = '#eab308';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-5.5, -h + 8);
      ctx.lineTo(5.5, -h + 8);
      ctx.lineTo(4.5, -h + 16);
      ctx.lineTo(0, -h + 19.5);
      ctx.lineTo(-4.5, -h + 16);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#1d4ed8';
      ctx.fillRect(-1.5, -h + 10, 3, 7);
    }

    this.drawWavingFlag(ctx, 0, roofPeak, '#2563eb', '#facc15', time);
  }

  private drawPaladinsFortress(ctx: CanvasRenderingContext2D, time: number): void {
    // Gothic Ivory-Marble & Burnished-Gold Paladin Sanctuary (matches Baldur's armor!)
    const marbleGrad = ctx.createLinearGradient(-23, -30, 23, 8);
    marbleGrad.addColorStop(0, '#f8fafc');
    marbleGrad.addColorStop(0.45, '#cbd5e1');
    marbleGrad.addColorStop(1, '#64748b');

    ctx.fillStyle = marbleGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-22, -26, 44, 33, 4);
    ctx.fill();
    ctx.stroke();

    // Twin Gothic Buttress Spires with Cobalt Mini-Roofs & Gold Finials
    for (const dir of [-1, 1]) {
      const px = dir * 18;
      ctx.fillStyle = marbleGrad;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.1;
      ctx.fillRect(px - 4.5, -28, 9, 34);
      ctx.strokeRect(px - 4.5, -28, 9, 34);
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.moveTo(px - 6, -28);
      ctx.lineTo(px, -39);
      ctx.lineTo(px + 6, -28);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(px, -39, 2.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Golden-Trimmed Sanctuary Archway + Glowing Rose Window Above
    ctx.fillStyle = '#172033';
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 7, 9.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing Royal-Blue & Gold Stained-Glass Rose Window
    ctx.fillStyle = '#38bdf8';
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, -14, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Gleaming Royal-Gold Ribbed Cathedral Dome
    const goldGrad = ctx.createLinearGradient(-24, -44, 24, -22);
    goldGrad.addColorStop(0, '#fef08a');
    goldGrad.addColorStop(0.45, '#eab308');
    goldGrad.addColorStop(0.82, '#a16207');
    goldGrad.addColorStop(1, '#713f12');
    ctx.fillStyle = goldGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-22, -24);
    ctx.bezierCurveTo(-18, -39, -6, -44, 0, -45);
    ctx.bezierCurveTo(6, -44, 18, -39, 22, -24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Dome filigree ribs
    ctx.strokeStyle = 'rgba(113, 63, 18, 0.55)';
    ctx.lineWidth = 1.3;
    ctx.beginPath();
    ctx.moveTo(0, -44);
    ctx.lineTo(0, -24);
    ctx.moveTo(-10, -24);
    ctx.quadraticCurveTo(-7, -36, 0, -44);
    ctx.moveTo(10, -24);
    ctx.quadraticCurveTo(7, -36, 0, -44);
    ctx.stroke();

    // Radiant Sun-Cross Holy Beacon at Peak!
    const glow = 0.72 + Math.sin(time * 5) * 0.28;
    ctx.save();
    const hGlow = ctx.createRadialGradient(0, -49, 2, 0, -49, 17);
    hGlow.addColorStop(0, `rgba(254, 249, 195, ${0.75 * glow})`);
    hGlow.addColorStop(0.5, `rgba(250, 204, 21, ${0.38 * glow})`);
    hGlow.addColorStop(1, 'rgba(250, 204, 21, 0)');
    ctx.fillStyle = hGlow;
    ctx.beginPath();
    ctx.arc(0, -49, 17, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fef08a';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.7;
    ctx.fillRect(-2.6, -58, 5.2, 18);
    ctx.strokeRect(-2.6, -58, 5.2, 18);
    ctx.fillRect(-8.5, -52.5, 17, 4.8);
    ctx.strokeRect(-8.5, -52.5, 17, 4.8);
    ctx.restore();
  }

  private drawBarbariansOutpost(ctx: CanvasRenderingContext2D, time: number): void {
    // Charred Iron-Tipped Timber Palisades
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
    for (const sx of [-25, -20, 15, 20]) {
      ctx.fillStyle = '#5c3416';
      ctx.beginPath();
      ctx.moveTo(sx, 7);
      ctx.lineTo(sx, -14);
      ctx.lineTo(sx + 2.5, -22);
      ctx.lineTo(sx + 5, -14);
      ctx.lineTo(sx + 5, 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#94a3b8';
      ctx.beginPath();
      ctx.moveTo(sx + 0.5, -15);
      ctx.lineTo(sx + 2.5, -22);
      ctx.lineTo(sx + 4.5, -15);
      ctx.closePath();
      ctx.fill();
    }

    // Iron-Strapped Dark Timber War Hall
    const woodGrad = ctx.createLinearGradient(-19, -24, 19, 8);
    woodGrad.addColorStop(0, '#7c451d');
    woodGrad.addColorStop(0.55, '#542c11');
    woodGrad.addColorStop(1, '#2b1407');
    ctx.fillStyle = woodGrad;
    ctx.lineWidth = 2.4;
    ctx.fillRect(-19, -23, 38, 30);
    ctx.strokeRect(-19, -23, 38, 30);

    // Iron horizontal straps & rivets
    ctx.fillStyle = '#334155';
    ctx.fillRect(-19, -15, 38, 3.5);
    ctx.strokeRect(-19, -15, 38, 3.5);

    // Dark Fur-Lined Entrance with Flickering Hearth Glow Inside
    const hearth = 0.7 + Math.sin(time * 13) * 0.3;
    const hGrad = ctx.createRadialGradient(0, 4, 1, 0, 3, 10);
    hGrad.addColorStop(0, `rgba(249, 115, 22, ${0.65 * hearth})`);
    hGrad.addColorStop(1, '#120a05');
    ctx.fillStyle = hGrad;
    ctx.beginPath();
    ctx.arc(0, 7, 9.5, Math.PI, 0);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Jagged Crimson War-Hide Roof with Crossed Timber Gable Beams
    const roofGrad = ctx.createLinearGradient(-25, -42, 25, -18);
    roofGrad.addColorStop(0, '#dc2626');
    roofGrad.addColorStop(0.55, '#991b1b');
    roofGrad.addColorStop(1, '#450a0a');
    ctx.fillStyle = roofGrad;
    ctx.beginPath();
    ctx.moveTo(-25, -19);
    ctx.lineTo(0, -43);
    ctx.lineTo(25, -19);
    ctx.lineTo(14, -22.5);
    ctx.lineTo(0, -18);
    ctx.lineTo(-14, -22.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Massive Swept-Ivory Bull Horns Mounted on Iron War-Skull Crest!
    ctx.fillStyle = '#f5ebd6';
    ctx.lineWidth = 2.1;
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 5, -24);
      ctx.bezierCurveTo(dir * 20, -24, dir * 26, -34, dir * 18, -45);
      ctx.bezierCurveTo(dir * 20, -34, dir * 13, -30, dir * 5, -30);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // Iron-Bound Skull Medallion & Twin Crimson War Banners
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.arc(0, -27, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.arc(0, -27.5, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#14110f';
    ctx.fillRect(-2.2, -28.5, 1.5, 1.5);
    ctx.fillRect(0.8, -28.5, 1.5, 1.5);

    this.drawWavingFlag(ctx, -19, -20, '#b91c1c', '#facc15', time);
    this.drawWavingFlag(ctx, 19, -20, '#991b1b', '#facc15', time + 1.5);
  }

  // =========================================================================
  // 2. ARCHER FAMILY (GOTHIC WATCHTOWER, ANCIENT OAK RANGERS, MUSKETEER BASTION)
  // =========================================================================

  private drawArcherBase(
    ctx: CanvasRenderingContext2D,
    tier: number,
    anim: TowerAnimState,
    _time: number,
  ): void {
    const h = 23 + tier * 6;
    const baseW = 17 + tier;
    const topW = 13.5 + tier;

    // Tapered Iron-Braced Timber / Dark-Slate Watchtower
    const grad = ctx.createLinearGradient(-baseW, -h, baseW, 8);
    if (tier >= 3) {
      grad.addColorStop(0, '#9aa2b0');
      grad.addColorStop(0.5, '#59616e');
      grad.addColorStop(1, '#2a2f38');
    } else {
      grad.addColorStop(0, '#9e6b3b');
      grad.addColorStop(0.55, '#6b421f');
      grad.addColorStop(1, '#3b210d');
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

    // Heavy Timber Cross-Bracing or Stone Arrow Slit
    if (tier <= 2) {
      ctx.strokeStyle = '#2d1809';
      ctx.lineWidth = 2.6;
      ctx.beginPath();
      ctx.moveTo(-baseW + 3, 5);
      ctx.lineTo(topW - 2, 10 - h);
      ctx.moveTo(baseW - 3, 5);
      ctx.lineTo(-topW + 2, 10 - h);
      ctx.stroke();
    } else {
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(-2, 7 - h * 0.55, 4, 11);
    }

    // Crenellated Emerald-Trimmed Archer Parapet Balcony
    const balY = 7 - h;
    const balGrad = ctx.createLinearGradient(-topW - 5, balY - 8, topW + 5, balY + 2);
    balGrad.addColorStop(0, tier >= 3 ? '#1e462a' : '#8c5a2b');
    balGrad.addColorStop(1, tier >= 3 ? '#0f2918' : '#4a2b10');
    ctx.fillStyle = balGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.fillRect(-topW - 5, balY - 8, (topW + 5) * 2, 10);
    ctx.strokeRect(-topW - 5, balY - 8, (topW + 5) * 2, 10);

    // Antique gold trim strip
    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(-topW - 4, balY - 7, (topW + 4) * 2, 2.2);

    // 2 Hooded Dark-Fantasy Archers Aiming Toward Target!
    this.drawMiniShooter(ctx, -7.5, balY - 13, anim, '#22c55e', '#14532d', false);
    this.drawMiniShooter(ctx, 7.5, balY - 13, anim, '#4ade80', '#166534', false);
  }

  private drawRangersTreehouse(
    ctx: CanvasRenderingContext2D,
    anim: TowerAnimState,
    time: number,
  ): void {
    // Ancient Gnarled Dark-Oak Trunk with Spreading Inked Roots
    const barkGrad = ctx.createLinearGradient(-20, -32, 20, 9);
    barkGrad.addColorStop(0, '#784c27');
    barkGrad.addColorStop(0.5, '#4f2e14');
    barkGrad.addColorStop(1, '#261408');
    ctx.fillStyle = barkGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-22, 9);
    ctx.bezierCurveTo(-13, 2, -13, -16, -16, -27);
    ctx.lineTo(16, -27);
    ctx.bezierCurveTo(13, -16, 13, 2, 22, 9);
    ctx.quadraticCurveTo(0, 6, -22, 9);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Inked bark grain & luminous emerald rune vines coiling around trunk!
    ctx.strokeStyle = INK;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(-14, 5);
    ctx.bezierCurveTo(-4, -2, 13, -5, 11, -16);
    ctx.bezierCurveTo(9, -22, -8, -23, -12, -28);
    ctx.stroke();
    ctx.strokeStyle = '#22c55e';
    ctx.lineWidth = 2.4;
    ctx.stroke();

    // Layered Dark-Fantasy Cel-Shaded Oak Canopy Supporting Treehouse
    const sway = Math.sin(time * 2.8) * 1.6;
    ctx.save();
    ctx.translate(sway, 0);
    const puffs = [
      { ox: -19, oy: -25, r: 12 },
      { ox: 19, oy: -25, r: 12 },
      { ox: -10, oy: -21, r: 10.5 },
      { ox: 10, oy: -21, r: 10.5 },
    ];
    ctx.fillStyle = '#142b19';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    for (const p of puffs) {
      ctx.beginPath();
      ctx.arc(p.ox, p.oy, p.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
    ctx.fillStyle = '#2d5c2b';
    for (const p of puffs) {
      ctx.beginPath();
      ctx.arc(p.ox - 1.5, p.oy - 2, p.r * 0.78, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#65a30d';
    for (const p of puffs) {
      ctx.beginPath();
      ctx.arc(p.ox - 3, p.oy - 4, p.r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // Elven Gold-Trimmed Treetop Deck
    ctx.fillStyle = '#6b421f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.fillRect(-20, -33, 40, 8.5);
    ctx.strokeRect(-20, -33, 40, 8.5);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(-19, -32, 38, 2.2);

    this.drawMiniShooter(ctx, -8.5, -38, anim, '#4ade80', '#14532d', false);
    this.drawMiniShooter(ctx, 8.5, -38, anim, '#86efac', '#166534', false);
  }

  private drawMusketeersBastion(
    ctx: CanvasRenderingContext2D,
    anim: TowerAnimState,
    time: number,
  ): void {
    // Gothic Crimson-Brick & Iron-Quoined Clockwork Sniper Bastion
    const brickGrad = ctx.createLinearGradient(-19, -34, 19, 8);
    brickGrad.addColorStop(0, '#9f2323');
    brickGrad.addColorStop(0.5, '#731818');
    brickGrad.addColorStop(1, '#3b0c0c');
    ctx.fillStyle = brickGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-19, -31, 38, 38, 3);
    ctx.fill();
    ctx.stroke();

    // Dark iron corner quoins & masonry lines
    ctx.fillStyle = '#475569';
    for (let y = -28; y <= 0; y += 8) {
      ctx.fillRect(-19, y, 4.5, 4);
      ctx.strokeRect(-19, y, 4.5, 4);
      ctx.fillRect(14.5, y, 4.5, 4);
      ctx.strokeRect(14.5, y, 4.5, 4);
    }

    // Rotating Burnished-Brass Clockwork Gear on Facade
    ctx.save();
    ctx.translate(-7, -12);
    ctx.rotate(time * 1.4);
    ctx.fillStyle = '#d97706';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    for (let i = 0; i < 16; i++) {
      const a = (i * Math.PI * 2) / 16;
      const r = i % 2 === 0 ? 8.2 : 5.6;
      const px = Math.cos(a) * r;
      const py = Math.sin(a) * r;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.beginPath();
    ctx.arc(0, 0, 3, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.restore();

    // Mounted Brass Sniper Telescope
    ctx.save();
    ctx.translate(15, -24);
    ctx.rotate(anim.aimAngle * 0.3);
    ctx.fillStyle = '#eab308';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.7;
    ctx.fillRect(-3, -2.8, 14, 5.6);
    ctx.strokeRect(-3, -2.8, 14, 5.6);
    ctx.fillStyle = '#38bdf8';
    ctx.fillRect(8.5, -2, 2.8, 4);
    ctx.restore();

    // Iron-and-Gold Sniper Parapet
    ctx.fillStyle = '#334155';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.fillRect(-22, -36, 44, 8.5);
    ctx.strokeRect(-22, -36, 44, 8.5);
    ctx.fillStyle = '#eab308';
    ctx.fillRect(-21, -35, 42, 2);

    this.drawMiniShooter(ctx, -8, -41, anim, '#1d4ed8', '#1e293b', true);
    this.drawMiniShooter(ctx, 8, -41, anim, '#1e40af', '#0f172a', true);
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
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(0, 1, 5.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (isMusketeer) {
      // Dark-steel Cavalier / Morion Hat with gold band
      ctx.fillStyle = '#1e293b';
      ctx.beginPath();
      ctx.moveTo(-7.5, -2);
      ctx.quadraticCurveTo(0, -10, 7.5, -2);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = '#facc15';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-6.5, -2);
      ctx.lineTo(6.5, -2);
      ctx.stroke();
    } else {
      ctx.fillStyle = hoodColor;
      ctx.beginPath();
      ctx.moveTo(-6, -1);
      ctx.lineTo(0, -9);
      ctx.lineTo(6, -1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.restore();

    ctx.rotate(aim);
    if (isMusketeer) {
      ctx.fillStyle = '#78350f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.5;
      ctx.fillRect(-2, -1.6, 7, 3.2);
      ctx.fillStyle = '#334155';
      ctx.fillRect(4, -2, 18, 4);
      ctx.strokeRect(4, -2, 18, 4);

      if (anim.muzzleFlashTimer > 0) {
        const f = anim.muzzleFlashTimer / 0.14;
        ctx.fillStyle = `rgba(248, 250, 252, ${0.85 * f})`;
        ctx.beginPath();
        ctx.arc(25 + (1 - f) * 7, -2, 6.5 + (1 - f) * 5, 0, Math.PI * 2);
        ctx.arc(23 + (1 - f) * 5, 3, 4.8 + (1 - f) * 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#fef08a';
        ctx.beginPath();
        ctx.arc(23, 0, 5.8 * f, 0, Math.PI * 2);
        ctx.fill();
      }
    } else {
      ctx.strokeStyle = INK;
      ctx.lineWidth = 3.8;
      ctx.beginPath();
      ctx.arc(3, 0, 7.8, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
      ctx.strokeStyle = '#eab308';
      ctx.lineWidth = 2.0;
      ctx.stroke();
      ctx.strokeStyle = '#fef3c7';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(3, 0);
      ctx.lineTo(13, 0);
      ctx.stroke();
    }

    ctx.restore();
  }

  // =========================================================================
  // 3. MAGE FAMILY (GOTHIC WIZARD SPIRE, OBSIDIAN ARCANE, CURSED SORCERER)
  // =========================================================================

  private drawMageBase(
    ctx: CanvasRenderingContext2D,
    tier: number,
    anim: TowerAnimState,
    time: number,
  ): void {
    const h = 25 + tier * 6;
    const baseW = 17 + tier;
    const topW = 10.5 + tier * 0.6;

    // Tapered Chiseled Dark-Slate Wizard Spire with Stepped Buttresses
    const stoneGrad = ctx.createLinearGradient(-baseW, -h, baseW, 8);
    stoneGrad.addColorStop(0, '#9ba3b2');
    stoneGrad.addColorStop(0.5, '#596170');
    stoneGrad.addColorStop(1, '#262b36');
    ctx.fillStyle = stoneGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(-baseW, 7);
    ctx.lineTo(-topW, 7 - h);
    ctx.lineTo(topW, 7 - h);
    ctx.lineTo(baseW, 7);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Antique gold collar & crown prongs
    ctx.fillStyle = '#ca8a04';
    ctx.fillRect(-topW - 2, 5 - h, (topW + 2) * 2, 3.8);
    ctx.strokeRect(-topW - 2, 5 - h, (topW + 2) * 2, 3.8);

    // Glowing Stained-Glass Gothic Lancet Window
    ctx.fillStyle = '#c084fc';
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(0, 7 - h * 0.48, 4, Math.PI, 0);
    ctx.lineTo(4, 7 - h * 0.24);
    ctx.lineTo(-4, 7 - h * 0.24);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Floating Radiant Arcane Orb Cradled by Iron Prongs
    const orbY = 7 - h - 11 + Math.sin(time * 4.5) * 3 - anim.recoil * 4;
    const flare = anim.muzzleFlashTimer > 0 ? 1.4 : 1;

    const glow = ctx.createRadialGradient(0, orbY, 2, 0, orbY, 15 * flare);
    glow.addColorStop(0, '#fdf4ff');
    glow.addColorStop(0.48, 'rgba(168, 85, 247, 0.78)');
    glow.addColorStop(1, 'rgba(168, 85, 247, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, orbY, 15 * flare, 0, Math.PI * 2);
    ctx.fill();

    const orbGrad = ctx.createRadialGradient(-2, orbY - 2, 1, 0, orbY, (6.5 + tier) * flare);
    orbGrad.addColorStop(0, '#ffffff');
    orbGrad.addColorStop(0.45, '#c084fc');
    orbGrad.addColorStop(1, '#581c87');
    ctx.fillStyle = anim.muzzleFlashTimer > 0 ? '#ffffff' : orbGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, orbY, (6.2 + tier) * flare, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  private drawArcaneSpire(
    ctx: CanvasRenderingContext2D,
    anim: TowerAnimState,
    time: number,
  ): void {
    // Jagged Obsidian-and-Gold Gothic Rift Monolith
    const obsGrad = ctx.createLinearGradient(-20, -40, 20, 8);
    obsGrad.addColorStop(0, '#581c87');
    obsGrad.addColorStop(0.42, '#2a0f59');
    obsGrad.addColorStop(1, '#090414');
    ctx.fillStyle = obsGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-20, 8);
    ctx.lineTo(-12, -29);
    ctx.lineTo(-17, -37);
    ctx.lineTo(-7, -32);
    ctx.lineTo(7, -32);
    ctx.lineTo(17, -37);
    ctx.lineTo(12, -29);
    ctx.lineTo(20, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Antique gold filigree border & glowing magenta rune conduit
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-12, -28);
    ctx.lineTo(12, -28);
    ctx.stroke();

    ctx.strokeStyle = '#f0abfc';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, 4);
    ctx.lineTo(0, -25);
    ctx.moveTo(-6, -10);
    ctx.lineTo(0, -17);
    ctx.lineTo(6, -10);
    ctx.stroke();

    // Orbiting Dual Arcane Astrolabe Ring
    const floatY = Math.sin(time * 4.2) * 3.5 - anim.recoil * 5;
    const cy = -44 + floatY;

    ctx.save();
    ctx.translate(0, cy);
    ctx.scale(1, 0.42);
    ctx.rotate(time * 2.4);
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.2;
    ctx.setLineDash([6, 4]);
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.stroke();
    ctx.strokeStyle = '#e879f9';
    ctx.lineWidth = 2.8;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.restore();

    // Radiant Spinning Faceted Void Diamond Crystal
    const flare = anim.muzzleFlashTimer > 0 ? 1.38 : 1;
    const glow = ctx.createRadialGradient(0, cy, 2, 0, cy, 20 * flare);
    glow.addColorStop(0, '#ffffff');
    glow.addColorStop(0.45, 'rgba(217, 70, 239, 0.82)');
    glow.addColorStop(1, 'rgba(192, 38, 211, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, cy, 20 * flare, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(0, cy);
    ctx.scale(Math.cos(time * 2.5) * 0.32 + 0.86, 1);
    const crysGrad = ctx.createLinearGradient(-9, -13, 9, 13);
    crysGrad.addColorStop(0, '#fdf4ff');
    crysGrad.addColorStop(0.45, '#d946ef');
    crysGrad.addColorStop(1, '#581c87');
    ctx.fillStyle = anim.muzzleFlashTimer > 0 ? '#ffffff' : crysGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -13 * flare);
    ctx.lineTo(8.5 * flare, 0);
    ctx.lineTo(0, 13 * flare);
    ctx.lineTo(-8.5 * flare, 0);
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
    // Dark Basalt Warlock Sanctum with Horned Bone Skull & Twin Cursefire Braziers
    const bodyGrad = ctx.createLinearGradient(-20, -36, 20, 8);
    bodyGrad.addColorStop(0, '#57534e');
    bodyGrad.addColorStop(0.5, '#292524');
    bodyGrad.addColorStop(1, '#120f0d');
    ctx.fillStyle = bodyGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-21, 8);
    ctx.lineTo(-15, -32);
    ctx.lineTo(15, -32);
    ctx.lineTo(21, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Glowing orange magma cracks along basalt sanctum
    ctx.strokeStyle = 'rgba(249, 115, 22, 0.72)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-11, 2);
    ctx.lineTo(-7, -8);
    ctx.lineTo(-10, -18);
    ctx.moveTo(10, 3);
    ctx.lineTo(6, -10);
    ctx.stroke();

    // Twin Wrought-Iron Braziers (Emerald Cursefire & Molten Brimstone!)
    const f1 = Math.sin(time * 13) * 2.4;
    const f2 = Math.cos(time * 14) * 2.4;
    const braziers = [
      { bx: -16, outer: '#22c55e', inner: '#dcfce7', f: f1 },
      { bx: 16, outer: '#f97316', inner: '#fef08a', f: f2 },
    ];
    for (const b of braziers) {
      ctx.fillStyle = '#334155';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.arc(b.bx, -31, 6, 0, Math.PI);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = b.outer;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(b.bx - 5.5, -32);
      ctx.quadraticCurveTo(b.bx + b.f, -45, b.bx, -48 - Math.abs(b.f));
      ctx.quadraticCurveTo(b.bx + 5.5, -40, b.bx + 5.5, -32);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = b.inner;
      ctx.beginPath();
      ctx.arc(b.bx, -35, 2.8, 0, Math.PI * 2);
      ctx.fill();
    }

    // Center Horned Bone Skull Reliquary with Blazing Curse Eyes!
    const skullY = -21;
    ctx.fillStyle = '#e7e5e4';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.1;
    // Skull horns
    for (const dir of [-1, 1]) {
      ctx.beginPath();
      ctx.moveTo(dir * 7, skullY - 5);
      ctx.quadraticCurveTo(dir * 13, skullY - 12, dir * 10, skullY - 18);
      ctx.quadraticCurveTo(dir * 8, skullY - 11, dir * 4, skullY - 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(0, skullY, 9.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillRect(-5.2, skullY + 5, 10.4, 5.5);
    ctx.strokeRect(-5.2, skullY + 5, 10.4, 5.5);

    ctx.fillStyle = anim.muzzleFlashTimer > 0 ? '#ffffff' : '#4ade80';
    ctx.beginPath();
    ctx.arc(-3.5, skullY - 1, 2.6, 0, Math.PI * 2);
    ctx.arc(3.5, skullY - 1, 2.6, 0, Math.PI * 2);
    ctx.fill();

    // Rune-Carved Mini Rock Golem Sentinel Totem beside base
    ctx.save();
    ctx.translate(22, 5);
    ctx.fillStyle = '#57534e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.roundRect(-6.5, -9, 13, 12, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fb923c';
    ctx.fillRect(-3.5, -5.5, 2.4, 2.4);
    ctx.fillRect(1.2, -5.5, 2.4, 2.4);
    ctx.restore();
  }

  // =========================================================================
  // 4. ARTILLERY FAMILY (DWARVEN MORTAR, BIG BERTHA DREADNOUGHT, TESLA SPIRE)
  // =========================================================================

  private drawArtilleryBase(
    ctx: CanvasRenderingContext2D,
    tier: number,
    anim: TowerAnimState,
  ): void {
    const h = 17 + tier * 3.5;
    const w = 37 + tier * 2;

    // Riveted Iron & Dark-Slate Dwarven Siege Emplacement
    const bunkGrad = ctx.createLinearGradient(-w / 2, -h, w / 2, 8);
    bunkGrad.addColorStop(0, '#858b96');
    bunkGrad.addColorStop(0.5, '#4e545e');
    bunkGrad.addColorStop(1, '#242830');
    ctx.fillStyle = bunkGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-w / 2, 8 - h, w, h, 5);
    ctx.fill();
    ctx.stroke();

    // Burnished Antique-Bronze Armor Band & Glowing Furnace Vents
    ctx.fillStyle = '#b45309';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.5;
    ctx.fillRect(-w / 2 + 2, 2.5 - h * 0.45, w - 4, 4.5);
    ctx.strokeRect(-w / 2 + 2, 2.5 - h * 0.45, w - 4, 4.5);
    ctx.fillStyle = '#fde047';
    for (const rx of [-12, 0, 12]) {
      ctx.beginPath();
      ctx.arc(rx, 4.8 - h * 0.45, 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Heavy Rotating Cast-Iron Siege Cannon
    ctx.save();
    ctx.translate(0, 6 - h);
    ctx.rotate(anim.aimAngle);
    ctx.translate(-anim.recoil * 8, 0);

    const domeGrad = ctx.createRadialGradient(-3, -3, 2, 0, 0, 10 + tier);
    domeGrad.addColorStop(0, '#94a3b8');
    domeGrad.addColorStop(0.55, '#334155');
    domeGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = domeGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.3;
    ctx.beginPath();
    ctx.arc(0, 0, 10 + tier, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    const bLen = 18 + tier * 2.5;
    const bH = 9 + tier * 1.2;
    const barrelGrad = ctx.createLinearGradient(0, -bH / 2, 0, bH / 2);
    barrelGrad.addColorStop(0, '#64748b');
    barrelGrad.addColorStop(0.45, '#1e293b');
    barrelGrad.addColorStop(1, '#09090b');
    ctx.fillStyle = barrelGrad;
    ctx.beginPath();
    ctx.roundRect(1, -bH / 2, bLen, bH, 3);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#eab308';
    ctx.fillRect(bLen - 3, -bH / 2 - 1.2, 5.5, bH + 2.4);
    ctx.strokeRect(bLen - 3, -bH / 2 - 1.2, 5.5, bH + 2.4);

    if (anim.muzzleFlashTimer > 0) {
      const f = Math.min(1, anim.muzzleFlashTimer / 0.14);
      ctx.fillStyle = 'rgba(249, 115, 22, 0.9)';
      ctx.beginPath();
      ctx.arc(bLen + 6, 0, 14 * f, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(bLen + 4, 0, 7.5 * f, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawBigBertha(
    ctx: CanvasRenderingContext2D,
    anim: TowerAnimState,
    time: number,
  ): void {
    // Colossal Burnished-Bronze & Dark-Steel Dreadnought Fortress!
    const brassGrad = ctx.createLinearGradient(-25, -24, 25, 10);
    brassGrad.addColorStop(0, '#f59e0b');
    brassGrad.addColorStop(0.42, '#9a3412');
    brassGrad.addColorStop(0.75, '#5c240c');
    brassGrad.addColorStop(1, '#291007');
    ctx.fillStyle = brassGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-25, -19, 50, 27, 6);
    ctx.fill();
    ctx.stroke();

    // Heavy iron corner armor brackets & pulsing molten furnace vents
    ctx.fillStyle = '#334155';
    ctx.fillRect(-25, -19, 8, 27);
    ctx.strokeRect(-25, -19, 8, 27);
    ctx.fillRect(17, -19, 8, 27);
    ctx.strokeRect(17, -19, 8, 27);

    const glowP = 0.72 + Math.sin(time * 9) * 0.28;
    for (const vx of [-8, 0, 8]) {
      ctx.fillStyle = `rgba(249, 115, 22, ${glowP})`;
      ctx.fillRect(vx - 2.3, -7, 4.6, 10);
      ctx.strokeRect(vx - 2.3, -7, 4.6, 10);
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(vx - 1.1, -4, 2.2, 5);
    }

    // Twin Armored Side Homing-Missile Pods!
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(dir * 24, -16);
      ctx.fillStyle = '#27303f';
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.roundRect(-5.5, -11, 11, 17, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = '#dc2626';
      ctx.beginPath();
      ctx.arc(-2.2, -11, 2.8, Math.PI, 0);
      ctx.arc(2.2, -11, 2.8, Math.PI, 0);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // Colossal Recoiling Heavy Siege Turret
    ctx.save();
    ctx.translate(0, -20);
    ctx.rotate(anim.aimAngle);
    ctx.translate(-anim.recoil * 11, 0);

    const domeGrad = ctx.createRadialGradient(-4, -4, 2, 0, 0, 15.5);
    domeGrad.addColorStop(0, '#cbd5e1');
    domeGrad.addColorStop(0.5, '#475569');
    domeGrad.addColorStop(1, '#0f172a');
    ctx.fillStyle = domeGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(0, 0, 14.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Heavy Gunmetal Barrel + Reinforced Gold Muzzle Collar
    const bGrad = ctx.createLinearGradient(0, -8.5, 0, 8.5);
    bGrad.addColorStop(0, '#64748b');
    bGrad.addColorStop(0.45, '#1e293b');
    bGrad.addColorStop(1, '#09090b');
    ctx.fillStyle = bGrad;
    ctx.beginPath();
    ctx.roundRect(2, -8.5, 27, 17, 3);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#eab308';
    ctx.fillRect(22.5, -10, 7.5, 20);
    ctx.strokeRect(22.5, -10, 7.5, 20);

    if (anim.muzzleFlashTimer > 0) {
      const f = Math.min(1, anim.muzzleFlashTimer / 0.14);
      ctx.fillStyle = 'rgba(249, 115, 22, 0.92)';
      ctx.beginPath();
      ctx.arc(35, 0, 20 * f, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#fef08a';
      ctx.beginPath();
      ctx.arc(32, 0, 11.5 * f, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawTeslaCoil(
    ctx: CanvasRenderingContext2D,
    anim: TowerAnimState,
    time: number,
  ): void {
    // Riveted Gothic Iron-and-Brass Dynamo Base with Glowing Cyan Core
    const baseGrad = ctx.createLinearGradient(-21, -16, 21, 8);
    baseGrad.addColorStop(0, '#7c8594');
    baseGrad.addColorStop(0.5, '#3b4352');
    baseGrad.addColorStop(1, '#161b24');
    ctx.fillStyle = baseGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.roundRect(-21, -15, 42, 23, 4);
    ctx.fill();
    ctx.stroke();

    // Glowing cyan dynamo window
    const corePulse = 0.72 + Math.sin(time * 8) * 0.28;
    ctx.fillStyle = `rgba(56, 189, 248, ${corePulse})`;
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(-8, -9, 16, 10, 3);
    ctx.fill();
    ctx.stroke();

    // Central Iron Lightning Mast
    ctx.fillStyle = '#27303f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.fillRect(-5.5, -42, 11, 29);
    ctx.strokeRect(-5.5, -42, 11, 29);

    // 4 Gleaming Hand-Shaded Copper & Gold Induction Coils
    for (let i = 0; i < 4; i++) {
      const cy = -19 - i * 5.8;
      const cw = 27 - i * 3;
      const copperGrad = ctx.createLinearGradient(-cw / 2, cy, cw / 2, cy);
      copperGrad.addColorStop(0, '#fcd34d');
      copperGrad.addColorStop(0.35, '#ea580c');
      copperGrad.addColorStop(0.8, '#9a3412');
      copperGrad.addColorStop(1, '#431407');
      ctx.fillStyle = copperGrad;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.roundRect(-cw / 2, cy - 2.6, cw, 5.2, 2.6);
      ctx.fill();
      ctx.stroke();
    }

    // 3 Glowing Chrome-Cyan Conductor Electrodes
    const spheres = [
      { sx: -14, sy: -40, r: 5.5 },
      { sx: 14, sy: -40, r: 5.5 },
      { sx: 0, sy: -46, r: 8.2 },
    ];
    for (const sp of spheres) {
      const spGrad = ctx.createRadialGradient(sp.sx - 2, sp.sy - 2, 1, sp.sx, sp.sy, sp.r);
      spGrad.addColorStop(0, '#ffffff');
      spGrad.addColorStop(0.45, '#38bdf8');
      spGrad.addColorStop(1, '#075985');
      ctx.fillStyle = spGrad;
      ctx.strokeStyle = INK;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(sp.sx, sp.sy, sp.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Live Crackling Multi-Forked Electric Arcs!
    const flare = anim.muzzleFlashTimer > 0 ? 1.65 : 1;
    ctx.save();
    const eGlow = ctx.createRadialGradient(0, -44, 2, 0, -44, 21 * flare);
    eGlow.addColorStop(0, `rgba(224, 242, 254, ${0.42 * flare})`);
    eGlow.addColorStop(0.55, `rgba(56, 189, 248, ${0.28 * flare})`);
    eGlow.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = eGlow;
    ctx.beginPath();
    ctx.arc(0, -44, 21 * flare, 0, Math.PI * 2);
    ctx.fill();

    const drawArc = (x1: number, y1: number, x2: number, y2: number, seed: number) => {
      const mx = (x1 + x2) / 2 + Math.sin(time * 42 + seed) * 5.5;
      const my = (y1 + y2) / 2 + Math.cos(time * 38 + seed) * 5.5;
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(mx, my);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 1.6;
      ctx.stroke();
    };

    drawArc(-14, -40, 0, -46, 1);
    drawArc(0, -46, 14, -40, 2.7);
    if (Math.sin(time * 25) > 0.1 || anim.muzzleFlashTimer > 0) {
      drawArc(-14, -40, 14, -40, 5.1);
    }
    ctx.restore();
  }

  private drawWavingFlag(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    color: string,
    trimColor: string,
    time: number,
  ): void {
    const wave = Math.sin(time * 7) * 2.8;
    ctx.save();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x, y - 17);
    ctx.stroke();

    ctx.fillStyle = color;
    ctx.strokeStyle = trimColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y - 17);
    ctx.quadraticCurveTo(x + 7, y - 15 + wave, x + 14, y - 12.5 + wave);
    ctx.quadraticCurveTo(x + 7, y - 10 + wave * 0.5, x, y - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
}
