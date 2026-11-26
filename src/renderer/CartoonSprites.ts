import { HERO_MAP } from '../config';
import type {
  EnemyInstance,
  HeroInstance,
  SoldierInstance,
  TowerInstance,
} from '../types';
import type { TowerAnimState, UnitAnimState } from './AnimationController';

const INK = '#1c1917';

export function drawCartoonBuildPlot(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  label: string,
  isSelected: boolean,
  isHovered: boolean,
  time: number,
): void {
  ctx.save();
  ctx.translate(x, y);

  ctx.fillStyle = '#253219';
  ctx.beginPath();
  ctx.ellipse(0, 5, 25, 16, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = isSelected ? '#e8c87a' : isHovered ? '#b89f6b' : '#8f7d5b';
  ctx.strokeStyle = isSelected ? '#facc15' : '#181410';
  ctx.lineWidth = isSelected ? 2.8 : 2.2;
  ctx.beginPath();
  ctx.ellipse(0, 4, 22, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(240, 225, 185, 0.28)';
  ctx.beginPath();
  ctx.ellipse(-3, 2, 13, 7, 0, 0, Math.PI * 2);
  ctx.fill();

  const bob = isSelected || isHovered ? Math.sin(time * 7) * 2.2 : 0;
  ctx.translate(0, bob);

  ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 5, 8, 3.5, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#784820';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.fillRect(-2.5, -10, 5, 15);
  ctx.strokeRect(-2.5, -10, 5, 15);

  ctx.fillStyle = isSelected ? '#fef08a' : '#f8f3e3';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.roundRect(-10, -22, 20, 14, 3);
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#57361a';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-3, -11);
  ctx.lineTo(3, -17);
  ctx.stroke();
  ctx.fillStyle = '#475569';
  ctx.fillRect(0, -20, 6, 4);

  if (isHovered || isSelected) {
    ctx.fillStyle = '#fef08a';
    ctx.font = 'bold 10px system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.strokeStyle = 'rgba(0,0,0,0.85)';
    ctx.lineWidth = 2.5;
    ctx.strokeText(label, 0, 26);
    ctx.fillText(label, 0, 26);
  }

  ctx.restore();
}

export function drawCartoonTower(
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
    ctx.ellipse(0, 7, 30, 19, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Ground drop shadow
  ctx.fillStyle = 'rgba(18, 30, 10, 0.44)';
  ctx.beginPath();
  ctx.ellipse(4, 11, 27, 14, 0, 0, Math.PI * 2);
  ctx.fill();

  // 3D beveled stone plinth foundation
  ctx.fillStyle = '#57534e';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.ellipse(0, 9, 24, 12, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#877f75';
  ctx.beginPath();
  ctx.ellipse(0, 6, 23, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  if (tower.type === 'barracks') {
    drawBarracksArt(ctx, tower, time);
  } else if (tower.type === 'archer') {
    drawArcherArt(ctx, tower, anim);
  } else if (tower.type === 'mage') {
    drawMageArt(ctx, tower, anim, time);
  } else {
    drawArtilleryArt(ctx, tower, anim, time);
  }

  // Tier stars or T4 badge
  ctx.textAlign = 'center';
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.9)';
  ctx.lineWidth = 3;
  if (tower.tier < 4) {
    ctx.font = 'bold 11px system-ui, sans-serif';
    const stars = '★'.repeat(tower.tier);
    ctx.strokeText(stars, 0, -36);
    ctx.fillStyle = '#fde047';
    ctx.fillText(stars, 0, -36);
  } else {
    const ocTag = tower.overclockLevel > 0 ? ` +${tower.overclockLevel}` : '';
    const txt = `★T4${ocTag}`;
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.strokeText(txt, 0, -38);
    ctx.fillStyle = accentColor;
    ctx.fillText(txt, 0, -38);
  }

  ctx.font = 'bold 10.5px system-ui, sans-serif';
  ctx.strokeText(shortLabel, 0, 30);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(shortLabel, 0, 30);

  ctx.restore();
}

function drawBarracksArt(
  ctx: CanvasRenderingContext2D,
  tower: TowerInstance,
  time: number,
): void {
  const isPaladin = tower.specializationId === 'paladins';
  const isBarbarian = tower.specializationId === 'barbarians';
  const tierH = tower.tier >= 3 ? 22 : 18;

  ctx.fillStyle = isPaladin ? '#e2e8f0' : isBarbarian ? '#7c4a2d' : '#cbd5e1';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.fillRect(-17, 7 - tierH, 34, tierH);
  ctx.strokeRect(-17, 7 - tierH, 34, tierH);

  // Shaded side bevel
  ctx.fillStyle = 'rgba(0,0,0,0.16)';
  ctx.fillRect(5, 7 - tierH, 12, tierH);

  ctx.fillStyle = '#291d14';
  ctx.beginPath();
  ctx.arc(0, 7, 7, Math.PI, 0);
  ctx.fill();
  ctx.stroke();

  const roofColor = isPaladin
    ? '#eab308'
    : isBarbarian
      ? '#b91c1c'
      : tower.tier === 1
        ? '#3b82f6'
        : tower.tier === 2
          ? '#2563eb'
          : '#1d4ed8';

  ctx.fillStyle = roofColor;
  ctx.beginPath();
  ctx.moveTo(-22, 8 - tierH);
  ctx.lineTo(0, -14 - tierH * 0.55);
  ctx.lineTo(22, 8 - tierH);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = 'rgba(255,255,255,0.22)';
  ctx.beginPath();
  ctx.moveTo(-16, 6 - tierH);
  ctx.lineTo(0, -11 - tierH * 0.55);
  ctx.lineTo(0, 6 - tierH);
  ctx.closePath();
  ctx.fill();

  if (isPaladin) {
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, -33);
    ctx.lineTo(0, -19);
    ctx.moveTo(-6, -27);
    ctx.lineTo(6, -27);
    ctx.stroke();
  } else if (isBarbarian) {
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(-8, -21, 7, Math.PI * 0.6, Math.PI * 1.4);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(8, -21, 7, -Math.PI * 0.4, Math.PI * 0.4);
    ctx.stroke();
  } else {
    const wave = Math.sin(time * 6.5) * 2.5;
    ctx.strokeStyle = '#1e293b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, -14 - tierH * 0.55);
    ctx.lineTo(0, -30);
    ctx.stroke();
    ctx.fillStyle = '#60a5fa';
    ctx.beginPath();
    ctx.moveTo(0, -30);
    ctx.lineTo(12, -26 + wave);
    ctx.lineTo(0, -22);
    ctx.closePath();
    ctx.fill();
  }
}

function drawArcherArt(
  ctx: CanvasRenderingContext2D,
  tower: TowerInstance,
  anim: TowerAnimState,
): void {
  const isRanger = tower.specializationId === 'rangers';
  const isMusketeer = tower.specializationId === 'musketeers';

  // Watchtower frame
  ctx.fillStyle = isMusketeer ? '#94a3b8' : isRanger ? '#714423' : '#9a6536';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-15, 7);
  ctx.lineTo(-12, -14);
  ctx.lineTo(12, -14);
  ctx.lineTo(15, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (!isMusketeer) {
    ctx.strokeStyle = '#5c3718';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-11, 5);
    ctx.lineTo(10, -11);
    ctx.moveTo(11, 5);
    ctx.lineTo(-10, -11);
    ctx.stroke();
  }

  // Balcony parapet
  ctx.fillStyle = isRanger ? '#15803d' : isMusketeer ? '#334155' : '#b47b44';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.fillRect(-17, -20, 34, 9);
  ctx.strokeRect(-17, -20, 34, 9);

  if (isRanger) {
    ctx.fillStyle = '#22c55e';
    for (const lx of [-13, 0, 13]) {
      ctx.beginPath();
      ctx.arc(lx, -13, 5.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }
  }

  // Rotating Archer / Sniper on balcony aiming directly at enemy with spring recoil!
  const aim = anim.aimAngle;
  const facingLeft = Math.cos(aim) < 0;
  const kickX = -Math.cos(aim) * anim.recoil * 5;
  const kickY = -Math.sin(aim) * anim.recoil * 5;

  ctx.save();
  ctx.translate(kickX, -24 + kickY);

  // Shooter hood & body
  ctx.save();
  ctx.scale(facingLeft ? -1 : 1, 1);
  ctx.fillStyle = isMusketeer ? '#0f766e' : '#16a34a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = isRanger ? '#4ade80' : isMusketeer ? '#facc15' : '#22c55e';
  ctx.beginPath();
  ctx.moveTo(-6, -1);
  ctx.lineTo(0, -9);
  ctx.lineTo(6, -1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Rotating weapon (Longbow or Sniper Musket!)
  ctx.rotate(aim);
  if (isMusketeer) {
    ctx.fillStyle = '#78350f';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.fillRect(-4, -2, 10, 4);
    ctx.strokeRect(-4, -2, 10, 4);
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(5, -2.2, 19, 4.4);
    ctx.strokeRect(5, -2.2, 19, 4.4);
    ctx.fillStyle = '#2dd4bf';
    ctx.fillRect(10, -1, 12, 1.5);
  } else {
    // Rotating curved bow + drawn arrow
    ctx.strokeStyle = isRanger ? '#4ade80' : '#f59e0b';
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.arc(4, 0, 10, -Math.PI * 0.44, Math.PI * 0.44);
    ctx.stroke();
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(15, 0);
    ctx.stroke();
  }

  // Muzzle flash starburst on shot!
  if (anim.muzzleFlashTimer > 0) {
    const f = anim.muzzleFlashTimer / 0.12;
    const mx = isMusketeer ? 26 : 16;
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(mx, 0, (isMusketeer ? 9 : 5) * f, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(mx, 0, (isMusketeer ? 4.5 : 2.5) * f, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawMageArt(
  ctx: CanvasRenderingContext2D,
  tower: TowerInstance,
  anim: TowerAnimState,
  time: number,
): void {
  const isArcane = tower.specializationId === 'arcane_wizard';
  const isSorcerer = tower.specializationId === 'sorcerer';

  ctx.fillStyle = isArcane ? '#3b0764' : isSorcerer ? '#431407' : '#94a3b8';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-16, 7);
  ctx.lineTo(-10, -18);
  ctx.lineTo(10, -18);
  ctx.lineTo(16, 7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = isSorcerer ? '#fb923c' : '#e879f9';
  ctx.fillRect(-3, -10, 6, 11);

  const floatY = Math.sin(time * 4.5) * 3 - anim.recoil * 5;
  const orbColor = isArcane ? '#e879f9' : isSorcerer ? '#fb923c' : '#a855f7';
  const flare = anim.muzzleFlashTimer > 0 ? 1.45 : 1;

  ctx.save();
  ctx.fillStyle = isSorcerer ? 'rgba(251, 146, 60, 0.36)' : 'rgba(216, 180, 254, 0.4)';
  ctx.beginPath();
  ctx.arc(0, -27 + floatY, 13 * flare, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = anim.muzzleFlashTimer > 0 ? '#ffffff' : orbColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, -36 + floatY);
  ctx.lineTo(8.5 * flare, -27 + floatY);
  ctx.lineTo(0, -18 + floatY);
  ctx.lineTo(-8.5 * flare, -27 + floatY);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
}

function drawArtilleryArt(
  ctx: CanvasRenderingContext2D,
  tower: TowerInstance,
  anim: TowerAnimState,
  time: number,
): void {
  const isBertha = tower.specializationId === 'big_bertha';
  const isTesla = tower.specializationId === 'tesla';

  if (isTesla) {
    ctx.fillStyle = '#475569';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.4;
    ctx.fillRect(-15, -10, 30, 17);
    ctx.strokeRect(-15, -10, 30, 17);

    ctx.fillStyle = '#d97706';
    for (const ry of [-14, -20, -26]) {
      ctx.fillRect(-9, ry, 18, 4.5);
      ctx.strokeRect(-9, ry, 18, 4.5);
    }

    const pulse = 8 + Math.sin(time * 14) * 1.8 + (anim.muzzleFlashTimer > 0 ? 6 : 0);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.4)';
    ctx.beginPath();
    ctx.arc(0, -31, pulse + 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = anim.muzzleFlashTimer > 0 ? '#ffffff' : '#38bdf8';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, -31, 6.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    return;
  }

  // Heavy Stone Turret Bunker
  ctx.fillStyle = isBertha ? '#57534e' : '#78716c';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.roundRect(-18, -12, 36, 19, 5);
  ctx.fill();
  ctx.stroke();

  // Iron rivets
  ctx.fillStyle = '#f59e0b';
  for (const rx of [-12, 0, 12]) {
    ctx.beginPath();
    ctx.arc(rx, -2, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Rotating Siege Cannon Turret Barrel with Dramatic Spring Recoil & Muzzle Flash!
  ctx.save();
  ctx.translate(0, -14);
  ctx.rotate(anim.aimAngle);

  const recoilShift = -anim.recoil * (isBertha ? 10 : 7);
  ctx.translate(recoilShift, 0);

  // Turret ring
  ctx.fillStyle = isBertha ? '#292524' : '#334155';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.arc(0, 0, isBertha ? 12 : 9.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Cannon barrel(s)
  const bLen = isBertha ? 24 : 18;
  const bH = isBertha ? 13 : 9;
  ctx.fillStyle = isBertha ? '#1c1917' : '#475569';
  ctx.beginPath();
  ctx.roundRect(2, -bH / 2, bLen, bH, 3);
  ctx.fill();
  ctx.stroke();

  // Brass muzzle collar
  ctx.fillStyle = isBertha ? '#f97316' : '#f59e0b';
  ctx.fillRect(bLen - 3, -bH / 2 - 1, 5, bH + 2);
  ctx.strokeRect(bLen - 3, -bH / 2 - 1, 5, bH + 2);

  // Explosive Muzzle Flash on fire!
  if (anim.muzzleFlashTimer > 0) {
    const f = Math.min(1, anim.muzzleFlashTimer / 0.12);
    const fx = bLen + 6;
    ctx.fillStyle = 'rgba(249, 115, 22, 0.85)';
    ctx.beginPath();
    ctx.arc(fx, 0, (isBertha ? 16 : 11) * f, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(fx - 2, 0, (isBertha ? 9 : 6) * f, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

export function drawCartoonHero(
  ctx: CanvasRenderingContext2D,
  hero: HeroInstance,
  anim: UnitAnimState,
  isSelected: boolean,
): void {
  const cfg = HERO_MAP[hero.configId];
  const { x, y } = hero.position;
  const bob = anim.isMoving ? Math.abs(Math.sin(anim.walkPhase)) * 4.2 : Math.sin(anim.walkPhase) * 1.2;
  const tilt = anim.isMoving ? Math.sin(anim.walkPhase) * 0.11 : 0;

  ctx.save();
  ctx.translate(x + anim.lungeX, y + anim.lungeY);

  if (isSelected) {
    ctx.beginPath();
    ctx.ellipse(0, 11, 23, 12, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#fde047';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Ground drop shadow (stays anchored flat on terrain!)
  ctx.fillStyle = 'rgba(15, 28, 8, 0.48)';
  ctx.beginPath();
  ctx.ellipse(0, 11, 17, 8.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Apply procedural Bobbing + Walk Tilt + Flip + Squash & Stretch
  ctx.translate(0, -bob);
  ctx.rotate(tilt);
  ctx.scale((anim.facingLeft ? -1 : 1) * anim.scaleX, anim.scaleY);

  // Flowing Hero Cape
  ctx.fillStyle = cfg.color;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-10, -4);
  ctx.lineTo(-17, 11);
  ctx.lineTo(15, 11);
  ctx.lineTo(10, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Torso
  ctx.fillStyle =
    hero.configId === 'baldur'
      ? '#60a5fa'
      : hero.configId === 'sylvia'
        ? '#15803d'
        : hero.configId === 'ignis'
          ? '#7e22ce'
          : '#dc2626';
  ctx.beginPath();
  ctx.roundRect(-10, -6, 20, 16, 5);
  ctx.fill();
  ctx.stroke();

  // Head
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(0, -12, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Weapon swing rotation during melee strike!
  const swingRot = anim.swingTimer > 0 ? Math.sin((anim.swingTimer / 0.22) * Math.PI) * 1.15 : 0;

  if (hero.configId === 'baldur') {
    ctx.fillStyle = '#cbd5e1';
    ctx.beginPath();
    ctx.arc(0, -13, 9, Math.PI, 0);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.ellipse(0, -23, 5, 3, -0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Shield + swinging Warhammer
    ctx.save();
    ctx.rotate(swingRot);
    ctx.fillStyle = '#2563eb';
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.roundRect(6, -6, 11, 15, 3);
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  } else if (hero.configId === 'sylvia') {
    ctx.fillStyle = '#22c55e';
    ctx.beginPath();
    ctx.arc(0, -13, 9.5, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(11, -1, 10, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();
  } else if (hero.configId === 'ignis') {
    ctx.fillStyle = '#6b21a8';
    ctx.beginPath();
    ctx.moveTo(-12, -16);
    ctx.lineTo(0, -31);
    ctx.lineTo(12, -16);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(13, 10);
    ctx.lineTo(13, -18);
    ctx.stroke();
    ctx.fillStyle = '#f97316';
    ctx.beginPath();
    ctx.arc(13, -20, 4.8, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = '#ef4444';
    ctx.fillRect(-9, -17, 18, 3.5);
    ctx.save();
    ctx.rotate(swingRot * 1.4);
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 2.8;
    ctx.beginPath();
    ctx.moveTo(10, 4);
    ctx.lineTo(23, -15);
    ctx.moveTo(-10, 4);
    ctx.lineTo(-20, -12);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

export function drawCartoonSoldier(
  ctx: CanvasRenderingContext2D,
  soldier: SoldierInstance,
  anim: UnitAnimState,
): void {
  const { x, y } = soldier.position;
  const bob = anim.isMoving ? Math.abs(Math.sin(anim.walkPhase)) * 3 : Math.sin(anim.walkPhase) * 0.9;
  const tilt = anim.isMoving ? Math.sin(anim.walkPhase) * 0.12 : 0;

  ctx.save();
  ctx.translate(x + anim.lungeX, y + anim.lungeY);

  // Ground shadow
  ctx.fillStyle = 'rgba(15, 28, 8, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 7, soldier.isGolem ? 15 : 9.5, soldier.isGolem ? 7.5 : 4.8, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, -bob);
  ctx.rotate(tilt);
  ctx.scale((anim.facingLeft ? -1 : 1) * anim.scaleX, anim.scaleY);

  if (soldier.isGolem) {
    // Inked Runic Basalt Rock Golem with Glowing Molten Core & Mossy Shoulders!
    const rockGrad = ctx.createLinearGradient(-16, -18, 16, 10);
    rockGrad.addColorStop(0, '#858b96');
    rockGrad.addColorStop(0.5, '#52575e');
    rockGrad.addColorStop(1, '#272a30');
    ctx.fillStyle = rockGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.roundRect(-15, -16, 30, 23, 6);
    ctx.fill();
    ctx.stroke();
    // Massive boulder fists
    ctx.beginPath();
    ctx.arc(-16, -2, 6.5, 0, Math.PI * 2);
    ctx.arc(16, -2, 6.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Highland moss cap
    ctx.fillStyle = '#4d6b28';
    ctx.beginPath();
    ctx.roundRect(-13, -17, 26, 5.5, 3);
    ctx.fill();
    ctx.stroke();
    // Glowing molten rune cracks & eyes
    ctx.strokeStyle = '#f97316';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(0, -10);
    ctx.lineTo(0, 2);
    ctx.moveTo(-6, -4);
    ctx.lineTo(6, -4);
    ctx.stroke();
    ctx.fillStyle = '#fde047';
    ctx.fillRect(-7, -9, 4.5, 3.2);
    ctx.fillRect(2.5, -9, 4.5, 3.2);
    ctx.restore();
    return;
  }

  // Subtle scale boost (1.2x) for bold-inked dark-fantasy allied soldiers & reinforcements
  ctx.scale(1.2, 1.2);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;

  // Flowing class cape behind soldier
  ctx.fillStyle = soldier.isArcherUnit
    ? '#14532d'
    : soldier.isPaladin
      ? '#1d4ed8'
      : soldier.isBarbarian
        ? '#7f1d1d'
        : soldier.isTemporary
          ? '#4c1d95'
          : '#1e3a8a';
  ctx.beginPath();
  ctx.moveTo(-6, -4);
  ctx.lineTo(-10, 8);
  ctx.lineTo(4, 7);
  ctx.lineTo(5, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  const bodyGrad = ctx.createLinearGradient(-7, -4, 7, 8);
  if (soldier.isArcherUnit) {
    bodyGrad.addColorStop(0, '#22c55e');
    bodyGrad.addColorStop(1, '#14532d');
  } else if (soldier.isTemporary && soldier.isPaladin) {
    bodyGrad.addColorStop(0, '#fde047');
    bodyGrad.addColorStop(1, '#a16207');
  } else if (soldier.isTemporary) {
    bodyGrad.addColorStop(0, '#a78bfa');
    bodyGrad.addColorStop(1, '#4c1d95');
  } else if (soldier.isPaladin) {
    bodyGrad.addColorStop(0, '#f8fafc');
    bodyGrad.addColorStop(1, '#64748b');
  } else if (soldier.isBarbarian) {
    bodyGrad.addColorStop(0, '#dc2626');
    bodyGrad.addColorStop(1, '#7f1d1d');
  } else {
    bodyGrad.addColorStop(0, '#60a5fa');
    bodyGrad.addColorStop(1, '#1e3a8a');
  }

  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.roundRect(-6.8, -3.8, 13.6, 11, 3);
  ctx.fill();
  ctx.stroke();

  if (soldier.isPaladin) {
    // Golden breastplate cross & gold belt
    ctx.fillStyle = soldier.isTemporary ? '#fef08a' : '#eab308';
    ctx.fillRect(-1.1, -2.5, 2.2, 7.5);
    ctx.fillRect(-3.8, 0.2, 7.6, 2.2);
  }

  // Helmeted head (Ranger hood / Winged Gold Paladin Helm / Horned Barbarian Helm / Steel Militia Helm)
  const helmGrad = ctx.createRadialGradient(-2, -9.5, 1, 0, -8, 6.5);
  if (soldier.isArcherUnit) {
    helmGrad.addColorStop(0, '#4ade80');
    helmGrad.addColorStop(1, '#14532d');
  } else if (soldier.isPaladin) {
    helmGrad.addColorStop(0, '#fef08a');
    helmGrad.addColorStop(1, '#b45309');
  } else if (soldier.isBarbarian) {
    helmGrad.addColorStop(0, '#cbd5e1');
    helmGrad.addColorStop(1, '#334155');
  } else {
    helmGrad.addColorStop(0, '#f1f5f9');
    helmGrad.addColorStop(1, '#475569');
  }
  ctx.fillStyle = helmGrad;
  ctx.beginPath();
  ctx.arc(0, -8, 5.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Dark helmet visor slit
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(-1.5, -8.8, 5.5, 2.0);

  if (soldier.isPaladin) {
    // Golden helm plume wings
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.moveTo(-5, -9);
    ctx.lineTo(-9, -13);
    ctx.lineTo(-3, -12);
    ctx.closePath();
    ctx.moveTo(5, -9);
    ctx.lineTo(9, -13);
    ctx.lineTo(3, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (soldier.isBarbarian) {
    // Twin curved viking horns!
    ctx.fillStyle = '#fef3c7';
    ctx.beginPath();
    ctx.moveTo(-4, -10);
    ctx.lineTo(-9, -14);
    ctx.lineTo(-2, -12);
    ctx.closePath();
    ctx.moveTo(4, -10);
    ctx.lineTo(9, -14);
    ctx.lineTo(2, -12);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  const swingRot = anim.swingTimer > 0 ? Math.sin((anim.swingTimer / 0.22) * Math.PI) * 1.2 : 0;
  ctx.save();
  ctx.rotate(swingRot);
  if (soldier.isArcherUnit) {
    // Curved ranger longbow!
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(4, -2, 7, -Math.PI * 0.45, Math.PI * 0.45);
    ctx.stroke();
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(5.5, -8.5);
    ctx.lineTo(5.5, 4.5);
    ctx.stroke();
  } else if (soldier.isBarbarian) {
    // Twin Barbarian Battleaxes!
    ctx.strokeStyle = '#78350f';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(6, 3);
    ctx.lineTo(12, -8);
    ctx.moveTo(-6, 3);
    ctx.lineTo(-11, -7);
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.beginPath();
    ctx.arc(12, -8, 3.5, -0.5, 2.2);
    ctx.arc(-11, -7, 3.2, 0.9, 3.6);
    ctx.fill();
  } else if (soldier.isPaladin) {
    // Gold-trimmed Paladin Shield & Radiant Sword
    ctx.fillStyle = '#eab308';
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.4;
    ctx.fillRect(4, -3, 6.5, 9.5);
    ctx.strokeRect(4, -3, 6.5, 9.5);
  } else {
    ctx.fillStyle = '#94a3b8';
    ctx.fillRect(4, -2, 5.5, 8);
    ctx.strokeRect(4, -2, 5.5, 8);
  }
  ctx.restore();

  ctx.restore();
}

export function drawCartoonEnemy(
  ctx: CanvasRenderingContext2D,
  enemy: EnemyInstance,
  anim: UnitAnimState,
  time: number,
  isFrozen: boolean,
): void {
  const { x, y } = enemy.position;
  const drawX = x + anim.knockX;
  const drawBaseY = y + anim.knockY;
  const flyHeight = enemy.isFlying ? 22 + Math.sin(time * 8 + enemy.distanceTraveled * 0.05) * 3 : 0;
  const walkBob =
    isFrozen || enemy.blockedById || enemy.isFlying
      ? 0
      : Math.abs(Math.sin(anim.walkPhase)) * 3.8;
  const tilt =
    isFrozen || enemy.blockedById ? 0 : Math.sin(anim.walkPhase) * (enemy.isFlying ? 0.08 : 0.14);
  const r = enemy.radius;
  const flash = enemy.hitFlashTimer > 0;

  ctx.save();

  // Drop Shadow on Ground (separated vertically for Flying units to convey true height!)
  ctx.fillStyle = enemy.isFlying ? 'rgba(0, 0, 0, 0.28)' : 'rgba(16, 28, 8, 0.45)';
  ctx.beginPath();
  ctx.ellipse(
    drawX,
    drawBaseY + (enemy.isFlying ? 6 : r * 0.65),
    r * (enemy.isFlying ? 0.78 : 0.94),
    r * (enemy.isFlying ? 0.36 : 0.48),
    0,
    0,
    Math.PI * 2,
  );
  ctx.fill();

  // Transform body with Altitude + Bobbing + Tilt + Flip + Elastic Squash & Stretch!
  ctx.translate(drawX, drawBaseY - flyHeight - walkBob);
  ctx.rotate(tilt);
  ctx.scale((anim.facingLeft ? -1 : 1) * anim.scaleX, anim.scaleY);

  // Pure #FFFFFF Hit Flash overrides every fill cleanly for 0.08s maximum impact punch!
  const fill = (normalColor: string) => (flash ? '#ffffff' : isFrozen ? '#38bdf8' : normalColor);
  ctx.strokeStyle = flash ? '#ffffff' : INK;
  ctx.lineWidth = enemy.archetype === 'boss' ? 2.8 : 2;

  if (enemy.archetype === 'normal') {
    ctx.fillStyle = fill('#65a30d');
    ctx.beginPath();
    ctx.moveTo(-r - 4, -5);
    ctx.lineTo(-6, -2);
    ctx.lineTo(-6, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(r + 4, -5);
    ctx.lineTo(6, -2);
    ctx.lineTo(6, -8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(0, -2, r * 0.88, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      ctx.fillStyle = '#fde047';
      ctx.fillRect(-4.5, -5, 3, 2.5);
      ctx.fillRect(1.5, -5, 3, 2.5);
    }
  } else if (enemy.archetype === 'armored') {
    ctx.fillStyle = fill('#64748b');
    ctx.beginPath();
    ctx.roundRect(-r * 0.95, -r * 0.9, r * 1.9, r * 1.75, 5);
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(-8, -6, 16, 4);
      ctx.fillStyle = '#ef4444';
      ctx.fillRect(-5, -5, 3, 2);
      ctx.fillRect(2, -5, 3, 2);
    }
    ctx.fillStyle = flash ? '#ffffff' : '#e2e8f0';
    ctx.beginPath();
    ctx.moveTo(-10, -r * 0.85);
    ctx.lineTo(-14, -r - 5);
    ctx.lineTo(-5, -r * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(10, -r * 0.85);
    ctx.lineTo(14, -r - 5);
    ctx.lineTo(5, -r * 0.85);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (enemy.archetype === 'magic_resist') {
    ctx.fillStyle = fill('#6d28d9');
    ctx.beginPath();
    ctx.moveTo(0, -r - 3);
    ctx.lineTo(r, r * 0.8);
    ctx.lineTo(-r, r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (!flash) {
      ctx.fillStyle = '#1e1b4b';
      ctx.beginPath();
      ctx.arc(0, -3, 6.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#f0abfc';
      ctx.fillRect(-4, -4, 2.5, 2.5);
      ctx.fillRect(1.5, -4, 2.5, 2.5);
    }
  } else if (enemy.archetype === 'flying') {
    const flap = Math.sin(time * 20 + enemy.distanceTraveled * 0.1) * 8;
    ctx.fillStyle = fill('#0891b2');
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(-r - 9, -8 + flap);
    ctx.lineTo(-r * 0.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(r + 9, -8 + flap);
    ctx.lineTo(r * 0.5, 5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = fill('#06b6d4');
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.72, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    // GIANT CROWNED WARLORD BOSS
    ctx.fillStyle = fill('#9f1239');
    ctx.beginPath();
    ctx.roundRect(-r * 0.95, -r * 0.85, r * 1.9, r * 1.8, 7);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = flash ? '#ffffff' : '#475569';
    ctx.beginPath();
    ctx.arc(-r * 0.85, -4, 8, 0, Math.PI * 2);
    ctx.arc(r * 0.85, -4, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = flash ? '#ffffff' : '#facc15';
    ctx.beginPath();
    ctx.moveTo(-12, -r * 0.8);
    ctx.lineTo(-14, -r - 8);
    ctx.lineTo(-5, -r * 0.95);
    ctx.lineTo(0, -r - 11);
    ctx.lineTo(5, -r * 0.95);
    ctx.lineTo(14, -r - 8);
    ctx.lineTo(12, -r * 0.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    if (!flash) {
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(-8, -6, 5, 3.5);
      ctx.fillRect(3, -6, 5, 3.5);
    }
  }

  ctx.restore();
}
