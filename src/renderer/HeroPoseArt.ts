import type { HeroId } from '../types';

export type HeroPoseKind = 'idle' | 'attack' | 'passive' | 'skill1' | 'skill2' | 'skill3';

const INK = '#15100d';

/**
 * Pure high-craft articulated 2D vector character pose library (5 Heroes x 6 Poses = 30 Poses).
 * Every pose has bespoke anatomy (legs, knees, torso twist, head pitch, arms, hands, drapery,
 * and weapon placement) — NO fake whole-sprite tilting or jumping, and ZERO VFX mixed in.
 * All combat, movement, passive, and skill effects are rendered separately by HeroArtRenderer.
 *
 * Scale rules:
 * - Baldur: 1.16x (4-head towering golden-silver paladin juggernaut)
 * - Kai:    1.00x (5-head golden lion-pauldron dual-polearm lancer)
 * - Vulcan: 1.00x (4.5-head molten horned flame knight — exact height match with Kai)
 * - Sylvia: 0.90x (-10% sleek cobalt morion-hatted ranger marksman)
 * - Ignis:  0.90x (-10% 4-head bearded slate-blue elder archmage)
 */
export function drawHeroPoseVector(
  ctx: CanvasRenderingContext2D,
  heroId: HeroId,
  pose: HeroPoseKind,
  time: number,
  walkPhase: number,
  isMoving: boolean,
): number {
  switch (heroId) {
    case 'baldur':
      return drawBaldurPose(ctx, pose, time, walkPhase, isMoving);
    case 'sylvia':
      return drawSylviaPose(ctx, pose, time, walkPhase, isMoving);
    case 'ignis':
      return drawIgnisPose(ctx, pose, time, walkPhase, isMoving);
    case 'kai':
      return drawKaiPose(ctx, pose, time, walkPhase, isMoving);
    case 'vulcan':
    case 'thor':
    case 'mordred':
    case 'terrak':
      return drawVulcanPose(ctx, pose, time, walkPhase, isMoving);
    case 'warlock':
      return drawWarlockPose(ctx, pose, time, walkPhase, isMoving);
    case 'alchemist':
      return drawAlchemistPose(ctx, pose, time, walkPhase, isMoving);
    case 'horus':
      return drawIgnisPose(ctx, pose, time, walkPhase, isMoving);
    case 'goku':
      return drawKaiPose(ctx, pose, time, walkPhase, isMoving);
  }
}

// ============================================================================
// SHARED PRECISION ANATOMY & WEAPON HELPERS
// ============================================================================

function drawArticulatedLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  kneeX: number,
  kneeY: number,
  footX: number,
  footY: number,
  width: number,
  armorCol: string,
  bootCol: string,
  kneeAccent?: string,
  bootTrim?: string,
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = width + 3.6;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(kneeX, kneeY);
  ctx.lineTo(footX, footY);
  ctx.stroke();

  ctx.strokeStyle = armorCol;
  ctx.lineWidth = width;
  ctx.stroke();

  // Knee armor cop
  if (kneeAccent) {
    ctx.fillStyle = kneeAccent;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(kneeX, kneeY, width * 0.62, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Sculpted armored boot / sabaton
  ctx.fillStyle = bootCol;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.roundRect(footX - width * 0.85, footY - 2.6, width * 2.0, width * 1.05, 2.2);
  ctx.fill();
  ctx.stroke();

  if (bootTrim) {
    ctx.fillStyle = bootTrim;
    ctx.fillRect(footX - width * 0.65, footY - 2.4, width * 1.5, 1.8);
  }
  ctx.restore();
}

function drawArticulatedArm(
  ctx: CanvasRenderingContext2D,
  shX: number,
  shY: number,
  elbX: number,
  elbY: number,
  handX: number,
  handY: number,
  width: number,
  sleeveCol: string,
  gauntletCol: string,
): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = width + 3.2;
  ctx.beginPath();
  ctx.moveTo(shX, shY);
  ctx.lineTo(elbX, elbY);
  ctx.lineTo(handX, handY);
  ctx.stroke();

  ctx.strokeStyle = sleeveCol;
  ctx.lineWidth = width;
  ctx.stroke();

  // Armored gauntlet / glove cuff
  ctx.fillStyle = gauntletCol;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(handX, handY, width * 0.68, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

// ============================================================================
// 1) BALDUR (COBALT-BLUE & GOLD CRUSADER SWORD-AND-SHIELD PALADIN — 6 POSES)
// ============================================================================

function drawBaldurSword(ctx: CanvasRenderingContext2D): void {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.75;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // Dark leather wrapped grip
  ctx.fillStyle = '#5c3416';
  ctx.fillRect(-1.9, 1.5, 3.8, 9.5);
  ctx.strokeRect(-1.9, 1.5, 3.8, 9.5);

  // Golden diamond pommel with sapphire gem
  ctx.fillStyle = '#eab308';
  ctx.beginPath();
  ctx.moveTo(0, 16);
  ctx.lineTo(3.2, 12.2);
  ctx.lineTo(0, 9.5);
  ctx.lineTo(-3.2, 12.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#38bdf8';
  ctx.beginPath();
  ctx.arc(0, 12.4, 1.3, 0, Math.PI * 2);
  ctx.fill();

  // Ornate curved golden crossguard + sapphire diamond centerpiece
  ctx.fillStyle = '#eab308';
  ctx.beginPath();
  ctx.moveTo(-9.2, -0.5);
  ctx.quadraticCurveTo(-4, 2.5, 0, 2.2);
  ctx.quadraticCurveTo(4, 2.5, 9.2, -0.5);
  ctx.lineTo(7.4, -3.0);
  ctx.lineTo(0, -1.6);
  ctx.lineTo(-7.4, -3.0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gleaming tapered silver broadsword blade
  const bladeGrad = ctx.createLinearGradient(-4.5, -36, 4.5, -2);
  bladeGrad.addColorStop(0, '#ffffff');
  bladeGrad.addColorStop(0.45, '#cbd5e1');
  bladeGrad.addColorStop(1, '#64748b');
  ctx.fillStyle = bladeGrad;
  ctx.beginPath();
  ctx.moveTo(-4.0, -1.5);
  ctx.lineTo(-3.3, -29);
  ctx.lineTo(0, -37.5);
  ctx.lineTo(3.3, -29);
  ctx.lineTo(4.0, -1.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crisp central blade ridge & white highlight edge
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-1.1, -4);
  ctx.lineTo(-0.8, -31);
  ctx.stroke();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 1.0;
  ctx.beginPath();
  ctx.moveTo(0.8, -4);
  ctx.lineTo(0.8, -30);
  ctx.stroke();

  // Blue diamond gem set at center of crossguard
  ctx.fillStyle = '#38bdf8';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(0, -3.2);
  ctx.lineTo(2.4, -0.2);
  ctx.lineTo(0, 2.6);
  ctx.lineTo(-2.4, -0.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawBaldurShield(ctx: CanvasRenderingContext2D, scale = 1): void {
  ctx.save();
  ctx.scale(scale, scale);
  const shGrad = ctx.createLinearGradient(-11, -16, 11, 19);
  shGrad.addColorStop(0, '#60a5fa');
  shGrad.addColorStop(0.42, '#2563eb');
  shGrad.addColorStop(1, '#1e3a8a');

  // Bold gold-rimmed cobalt-blue kite shield (signature silhouette!)
  ctx.fillStyle = shGrad;
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 3.2;
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(-10.5, -15.5);
  ctx.lineTo(0, -18.5);
  ctx.lineTo(10.5, -15.5);
  ctx.lineTo(9.8, 3.5);
  ctx.quadraticCurveTo(8.5, 13.5, 0, 19.5);
  ctx.quadraticCurveTo(-8.5, 13.5, -9.8, 3.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Signature sculpted Golden Crusader T-Cross emblem
  ctx.fillStyle = '#facc15';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.moveTo(0, -11.5);
  ctx.lineTo(2.6, -7.2);
  ctx.lineTo(7.4, -6.2);
  ctx.lineTo(6.4, -2.6);
  ctx.lineTo(2.2, -3.0);
  ctx.lineTo(2.4, 9.5);
  ctx.lineTo(0, 12.8);
  ctx.lineTo(-2.4, 9.5);
  ctx.lineTo(-2.2, -3.0);
  ctx.lineTo(-6.4, -2.6);
  ctx.lineTo(-7.4, -6.2);
  ctx.lineTo(-2.6, -7.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawBaldurPose(
  ctx: CanvasRenderingContext2D,
  pose: HeroPoseKind,
  time: number,
  walkPhase: number,
  isMoving: boolean,
): number {
  const stride = pose === 'idle' && isMoving ? Math.sin(walkPhase) * 6.5 : 0;
  const capeWave = Math.sin(time * 6.0) * 2.8;

  ctx.save();
  ctx.scale(1.16, 1.16); // Towering +20% 4-head juggernaut paladin

  const cobaltGrad = ctx.createLinearGradient(-15, -40, 15, -8);
  cobaltGrad.addColorStop(0, '#60a5fa');
  cobaltGrad.addColorStop(0.45, '#2563eb');
  cobaltGrad.addColorStop(1, '#1e3a8a');

  const goldGrad = ctx.createLinearGradient(-12, -38, 12, -10);
  goldGrad.addColorStop(0, '#fef08a');
  goldGrad.addColorStop(0.5, '#eab308');
  goldGrad.addColorStop(1, '#b45309');

  // Pose-specific skeletal offsets (pure sculpted poses, zero whole-canvas tilt!)
  let torsoX = 0;
  let torsoY = 0;
  let headPitch = 0;
  if (pose === 'attack') {
    torsoX = 4;
    torsoY = 1;
  } else if (pose === 'passive') {
    torsoX = -1;
    torsoY = 2;
  } else if (pose === 'skill1') {
    torsoX = 6;
    torsoY = 3;
  } else if (pose === 'skill2') {
    torsoX = -2;
    torsoY = -1;
    headPitch = -0.2;
  } else if (pose === 'skill3') {
    torsoX = 2;
    torsoY = 7; // Kneeling Sacred Bastion pose!
    headPitch = 0.14;
  }

  // 1. Deep Crimson-Lined & Cobalt-Outer Billowing Cape (exact match to uploaded art!)
  ctx.save();
  const crimsonGrad = ctx.createLinearGradient(-18, -32, 10, 10);
  crimsonGrad.addColorStop(0, '#991b1b');
  crimsonGrad.addColorStop(0.6, '#7f1d1d');
  crimsonGrad.addColorStop(1, '#450a0a');
  ctx.fillStyle = crimsonGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.lineJoin = 'round';
  const capeSpread = pose === 'skill2' ? -8 : pose === 'skill1' ? -10 : 0;
  ctx.beginPath();
  ctx.moveTo(torsoX - 11, torsoY - 34);
  ctx.bezierCurveTo(
    torsoX - 22 + capeSpread,
    torsoY - 18,
    torsoX - 24 + capeSpread + capeWave,
    torsoY - 2,
    torsoX - 19 + capeSpread + capeWave,
    8.5,
  );
  ctx.quadraticCurveTo(torsoX - 4, 5.5, torsoX + 11, 7.5);
  ctx.lineTo(torsoX + 12, torsoY - 32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cobalt outer cape fold trailing at front-right corner
  ctx.fillStyle = '#1d4ed8';
  ctx.beginPath();
  ctx.moveTo(torsoX + 8, torsoY - 8);
  ctx.lineTo(torsoX + 16 + capeWave * 0.4, 9.5);
  ctx.lineTo(torsoX + 10, 5.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // 2. Sculpted Articulated Cobalt-Blue & Gold Greaves per Pose
  if (pose === 'skill3') {
    drawArticulatedLeg(ctx, torsoX - 5, torsoY - 10, torsoX - 11, 6, torsoX - 16, 8, 5.2, '#2563eb', '#1d4ed8', '#eab308', '#facc15');
    drawArticulatedLeg(ctx, torsoX + 5, torsoY - 10, torsoX + 12, -2, torsoX + 11, 8, 5.4, '#3b82f6', '#1d4ed8', '#eab308', '#facc15');
  } else if (pose === 'skill1' || pose === 'attack') {
    drawArticulatedLeg(ctx, torsoX - 6, torsoY - 10, torsoX - 13, -1, torsoX - 15, 8, 5.2, '#2563eb', '#1d4ed8', '#eab308', '#facc15');
    drawArticulatedLeg(ctx, torsoX + 6, torsoY - 10, torsoX + 13, -1, torsoX + 15, 8, 5.4, '#3b82f6', '#1d4ed8', '#eab308', '#facc15');
  } else if (pose === 'passive' || pose === 'skill2') {
    drawArticulatedLeg(ctx, torsoX - 7, torsoY - 10, torsoX - 11, -1, torsoX - 12, 8, 5.4, '#2563eb', '#1d4ed8', '#eab308', '#facc15');
    drawArticulatedLeg(ctx, torsoX + 7, torsoY - 10, torsoX + 11, -1, torsoX + 12, 8, 5.4, '#3b82f6', '#1d4ed8', '#eab308', '#facc15');
  } else {
    drawArticulatedLeg(ctx, -6, -10, -6 + stride * 0.5, -1, -6 + stride, 8, 5.2, '#2563eb', '#1d4ed8', '#eab308', '#facc15');
    drawArticulatedLeg(ctx, 6, -10, 6 - stride * 0.5, -1, 6 - stride, 8, 5.4, '#3b82f6', '#1d4ed8', '#eab308', '#facc15');
  }

  // 3. Rear Weapon/Off-Hand Arm (drawn behind torso when sword is held on left/rear side)
  if (pose === 'idle') {
    // Classic uploaded art stance: gleaming silver broadsword raised cleanly on outer rear side!
    drawArticulatedArm(ctx, -13, -30, -18, -22, -20, -16, 4.8, '#2563eb', '#3b2416');
    ctx.save();
    ctx.translate(-20, -16);
    ctx.rotate(-0.34);
    drawBaldurSword(ctx);
    ctx.restore();
  } else if (pose === 'passive') {
    // Aegis Bulwark: sword held upright-ready behind right/rear shoulder
    drawArticulatedArm(ctx, torsoX - 13, torsoY - 30, torsoX - 19, torsoY - 25, torsoX - 20, torsoY - 19, 4.8, '#2563eb', '#3b2416');
    ctx.save();
    ctx.translate(torsoX - 20, torsoY - 19);
    ctx.rotate(-0.22);
    drawBaldurSword(ctx);
    ctx.restore();
  } else if (pose === 'skill1') {
    // Shield Slam: sword swept back low while front shield charges forward!
    drawArticulatedArm(ctx, torsoX - 13, torsoY - 30, torsoX - 20, torsoY - 20, torsoX - 22, torsoY - 11, 4.6, '#2563eb', '#3b2416');
    ctx.save();
    ctx.translate(torsoX - 22, torsoY - 11);
    ctx.rotate(-2.15);
    drawBaldurSword(ctx);
    ctx.restore();
  } else if (pose === 'skill2') {
    // Unyielding Shout: sword raised triumphantly skyward!
    drawArticulatedArm(ctx, torsoX - 13, torsoY - 31, torsoX - 21, torsoY - 39, torsoX - 22, torsoY - 47, 4.8, '#2563eb', '#3b2416');
    ctx.save();
    ctx.translate(torsoX - 22, torsoY - 47);
    ctx.rotate(-0.2);
    drawBaldurSword(ctx);
    ctx.restore();
  }

  // 4. Sculpted Cobalt-Blue & Gold Breastplate + Leather Belt + Pointed Tassets
  ctx.save();
  ctx.translate(torsoX, torsoY);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.lineJoin = 'round';

  // Cobalt-blue rounded breastplate
  ctx.fillStyle = cobaltGrad;
  ctx.beginPath();
  ctx.moveTo(-14, -36);
  ctx.lineTo(14, -36);
  ctx.lineTo(11, -11);
  ctx.lineTo(-11, -11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden filigree Y-crest collar & chest inlay (exact uploaded motif!)
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-10, -34);
  ctx.quadraticCurveTo(0, -28, 10, -34);
  ctx.moveTo(0, -30);
  ctx.lineTo(0, -22);
  ctx.moveTo(-10.5, -24);
  ctx.quadraticCurveTo(0, -18, 10.5, -24);
  ctx.stroke();

  // Twin side cobalt-and-gold tassets + central pointed groin-plate
  ctx.strokeStyle = '#eab308';
  ctx.lineWidth = 2.2;
  ctx.fillStyle = cobaltGrad;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 5, -11.5);
    ctx.lineTo(side * 12, -11.5);
    ctx.lineTo(side * 13.5, 0.5);
    ctx.lineTo(side * 5.5, -1.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.strokeStyle = '#eab308';
    ctx.lineWidth = 2.2;
  }
  ctx.beginPath();
  ctx.moveTo(-5.8, -11.5);
  ctx.lineTo(5.8, -11.5);
  ctx.lineTo(4.8, 1.5);
  ctx.lineTo(0, 5.8);
  ctx.lineTo(-4.8, 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Brown leather waist belt with bold golden buckle
  ctx.fillStyle = '#78421b';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  ctx.fillRect(-11.8, -14.2, 23.6, 3.8);
  ctx.strokeRect(-11.8, -14.2, 23.6, 3.8);
  ctx.fillStyle = goldGrad;
  ctx.fillRect(-3.4, -14.8, 6.8, 5.0);
  ctx.strokeRect(-3.4, -14.8, 6.8, 5.0);
  ctx.fillStyle = '#451a03';
  ctx.fillRect(-1.4, -13.4, 2.8, 2.2);

  // Massive Rounded Cobalt-Blue Shoulder Pauldrons with Upright Golden Collar Guards!
  for (const side of [-1, 1]) {
    const px = side * 14.2;
    // Upright golden inner collar-guard flange
    ctx.fillStyle = goldGrad;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(px - side * 3.8, -35.5, 4.6, 6.4, side * -0.35, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Large rounded cobalt dome pauldron
    ctx.fillStyle = cobaltGrad;
    ctx.beginPath();
    ctx.ellipse(px, -31.5, 8.6, 7.2, side * 0.22, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    // Bright gold lower rim & swirl highlight
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.arc(px, -31.5, 7.6, side < 0 ? Math.PI * 0.2 : Math.PI * 0.1, side < 0 ? Math.PI * 0.9 : Math.PI * 0.85);
    ctx.stroke();
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)';
    ctx.beginPath();
    ctx.arc(px - side * 1.5, -34.2, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Iconic Rounded Cobalt-Blue Crusader Great-Helm with Gold Central Ridge & T-Visor!
  ctx.save();
  ctx.translate(0, -40);
  ctx.rotate(headPitch);
  ctx.fillStyle = cobaltGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-7.6, 1.5);
  ctx.lineTo(-8.2, -7.5);
  ctx.quadraticCurveTo(-8.0, -17.5, 0.2, -17.5);
  ctx.quadraticCurveTo(8.4, -17.5, 8.2, -7.5);
  ctx.lineTo(7.6, 1.5);
  ctx.quadraticCurveTo(0, 3.2, -7.6, 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Golden central vertical crest ridge & gold-framed T-visor
  ctx.fillStyle = goldGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-1.4, -17.4);
  ctx.lineTo(1.8, -17.4);
  ctx.lineTo(2.4, -10.5);
  ctx.lineTo(6.8, -10.2);
  ctx.lineTo(6.2, -5.8);
  ctx.lineTo(3.4, -5.8);
  ctx.lineTo(3.2, 1.8);
  ctx.lineTo(-2.6, 1.8);
  ctx.lineTo(-2.8, -5.8);
  ctx.lineTo(-6.0, -5.8);
  ctx.lineTo(-6.6, -10.2);
  ctx.lineTo(-2.0, -10.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Dark T-visor slit inside the gold frame
  ctx.fillStyle = '#09090b';
  ctx.beginPath();
  ctx.moveTo(-4.8, -8.8);
  ctx.lineTo(5.2, -8.8);
  ctx.lineTo(4.6, -6.8);
  ctx.lineTo(1.3, -6.8);
  ctx.lineTo(1.3, 0.8);
  ctx.lineTo(-0.9, 0.8);
  ctx.lineTo(-0.9, -6.8);
  ctx.lineTo(-4.4, -6.8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.restore();

  // 6. Front Arm, Cobalt Kite Shield & Forward Broadsword per Pose
  if (pose === 'idle') {
    // Classic iconic silhouette: colossal gold-rimmed cobalt cross kite shield at front-left!
    drawArticulatedArm(ctx, 13, -29, 16, -21, 15, -16, 4.8, '#2563eb', '#3b2416');
    ctx.save();
    ctx.translate(15, -15);
    drawBaldurShield(ctx, 1.06);
    ctx.restore();
  } else if (pose === 'attack') {
    // Forward broadsword slash with shield held steady at hip!
    drawArticulatedArm(ctx, torsoX - 12, torsoY - 29, torsoX - 15, torsoY - 20, torsoX - 14, torsoY - 15, 4.6, '#2563eb', '#3b2416');
    ctx.save();
    ctx.translate(torsoX - 14, torsoY - 15);
    drawBaldurShield(ctx, 0.96);
    ctx.restore();
    drawArticulatedArm(ctx, torsoX + 13, torsoY - 30, torsoX + 20, torsoY - 26, torsoX + 25, torsoY - 22, 4.8, '#2563eb', '#3b2416');
    ctx.save();
    ctx.translate(torsoX + 25, torsoY - 22);
    ctx.rotate(1.48); // Extended straight forward slashing the enemy!
    drawBaldurSword(ctx);
    ctx.restore();
  } else if (pose === 'passive') {
    // Aegis Bulwark: massive cobalt kite shield raised squarely protecting his torso!
    drawArticulatedArm(ctx, torsoX + 12, torsoY - 29, torsoX + 16, torsoY - 22, torsoX + 15, torsoY - 18, 4.8, '#2563eb', '#3b2416');
    ctx.save();
    ctx.translate(torsoX + 15, torsoY - 20);
    drawBaldurShield(ctx, 1.12);
    ctx.restore();
  } else if (pose === 'skill1') {
    // Shield Slam: oversized cobalt kite shield thrust explosively forward!
    drawArticulatedArm(ctx, torsoX + 13, torsoY - 29, torsoX + 21, torsoY - 24, torsoX + 26, torsoY - 20, 5.0, '#2563eb', '#3b2416');
    ctx.save();
    ctx.translate(torsoX + 25, torsoY - 21);
    drawBaldurShield(ctx, 1.24);
    ctx.restore();
  } else if (pose === 'skill2') {
    // Unyielding Shout: cobalt kite shield braced proudly at front while sword rises skyward!
    drawArticulatedArm(ctx, torsoX + 13, torsoY - 29, torsoX + 17, torsoY - 22, torsoX + 16, torsoY - 16, 4.8, '#2563eb', '#3b2416');
    ctx.save();
    ctx.translate(torsoX + 17, torsoY - 17);
    drawBaldurShield(ctx, 1.08);
    ctx.restore();
  } else if (pose === 'skill3') {
    // Sacred Bastion: kneeling, driving gleaming broadsword vertically into ground + shield planted beside him!
    drawArticulatedArm(ctx, torsoX - 12, torsoY - 28, torsoX - 15, torsoY - 20, torsoX - 14, torsoY - 14, 4.6, '#2563eb', '#3b2416');
    ctx.save();
    ctx.translate(torsoX - 15, torsoY - 13);
    drawBaldurShield(ctx, 1.04);
    ctx.restore();
    drawArticulatedArm(ctx, torsoX + 12, torsoY - 29, torsoX + 17, torsoY - 23, torsoX + 15, torsoY - 18, 4.8, '#2563eb', '#3b2416');
    ctx.save();
    ctx.translate(torsoX + 15, torsoY - 18);
    ctx.rotate(3.08); // Broadsword driven vertically into the earth!
    drawBaldurSword(ctx);
    ctx.restore();
  }

  ctx.restore();
  return 75;
}

// ============================================================================
// 2) SYLVIA (4.5-HEAD COBALT MORION-HATTED MARKSMAN — 0.90x SCALE, 6 POSES)
// ============================================================================

function drawSylviaBow(
  ctx: CanvasRenderingContext2D,
  drawPull: number,
  arrowAngles: number[],
  arrowTipColor: string,
  heavyLance = false,
): void {
  ctx.save();
  // Taut bowstring
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-1, -21);
  ctx.lineTo(-4 - drawPull, 0);
  ctx.lineTo(-1, 21);
  ctx.stroke();

  // Ornate dark-ebony & steel recurve war-bow
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5.0;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-1, -21);
  ctx.bezierCurveTo(13, -15, 13, 15, -1, 21);
  ctx.stroke();
  ctx.strokeStyle = '#475569';
  ctx.lineWidth = 2.3;
  ctx.stroke();
  // Cobalt leather grip + silver tips
  ctx.strokeStyle = '#3b82f6';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(8.5, -4.5);
  ctx.lineTo(8.5, 4.5);
  ctx.stroke();

  // Nocked arrow(s)
  for (const ang of arrowAngles) {
    ctx.save();
    ctx.rotate(ang);
    ctx.strokeStyle = heavyLance ? '#e0f2fe' : '#f8fafc';
    ctx.lineWidth = heavyLance ? 2.8 : 1.7;
    ctx.beginPath();
    ctx.moveTo(-4 - drawPull, 0);
    ctx.lineTo((heavyLance ? 25 : 19) - drawPull * 0.4, 0);
    ctx.stroke();
    // Fletching
    ctx.strokeStyle = '#93c5fd';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-4 - drawPull, 0);
    ctx.lineTo(-7 - drawPull, -2.6);
    ctx.moveTo(-4 - drawPull, 0);
    ctx.lineTo(-7 - drawPull, 2.6);
    ctx.stroke();
    // Arrowhead
    ctx.fillStyle = arrowTipColor;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.0;
    const tipX = (heavyLance ? 29 : 23) - drawPull * 0.4;
    ctx.beginPath();
    ctx.moveTo(tipX, 0);
    ctx.lineTo(tipX - 6.5, heavyLance ? -3.8 : -2.8);
    ctx.lineTo(tipX - 6.5, heavyLance ? 3.8 : 2.8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

function drawSylviaPose(
  ctx: CanvasRenderingContext2D,
  pose: HeroPoseKind,
  time: number,
  walkPhase: number,
  isMoving: boolean,
): number {
  const stride = pose === 'idle' && isMoving ? Math.sin(walkPhase) * 7.5 : 0;
  const scarfWave = Math.sin(time * 8.2) * 3.8;

  ctx.save();
  ctx.scale(0.9, 0.9); // -10% size reduction requested for Sylvia!

  let torsoX = 0;
  let torsoY = 0;
  let headPitch = 0;
  if (pose === 'skill1') {
    torsoX = -2;
    torsoY = 7; // Half-kneeling sky volley!
    headPitch = -0.25;
  } else if (pose === 'skill2') {
    torsoX = 3;
    torsoY = 5; // Low heavy sniper lunge!
    headPitch = 0.08;
  } else if (pose === 'skill3') {
    torsoX = 2;
    torsoY = -2; // Dynamic sweeping fan volley!
  } else if (pose === 'passive') {
    torsoX = 2;
    torsoY = 1;
  }

  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1. Multi-Tailed Fluttering Cobalt Ranger Scarf/Cloak
  const cloakGrad = ctx.createLinearGradient(-28, -28, -4, 6);
  cloakGrad.addColorStop(0, '#3b82f6');
  cloakGrad.addColorStop(0.55, '#1d4ed8');
  cloakGrad.addColorStop(1, '#1e3a8a');
  ctx.fillStyle = cloakGrad;
  const tailLift = pose === 'skill3' ? -7 : pose === 'skill1' ? 5 : 0;
  ctx.beginPath();
  ctx.moveTo(torsoX - 6, torsoY - 34);
  ctx.bezierCurveTo(
    torsoX - 18,
    torsoY - 32 + tailLift,
    torsoX - 28 + scarfWave,
    torsoY - 22 + tailLift,
    torsoX - 32 + scarfWave * 1.1,
    torsoY - 14 + tailLift,
  );
  ctx.quadraticCurveTo(torsoX - 18, torsoY - 16, torsoX - 7, torsoY - 23);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(torsoX - 7, torsoY - 22);
  ctx.bezierCurveTo(
    torsoX - 20,
    torsoY - 14,
    torsoX - 27 + scarfWave,
    torsoY - 4,
    torsoX - 25 + scarfWave,
    torsoY + 5,
  );
  ctx.lineTo(torsoX - 16 + scarfWave * 0.5, torsoY - 1);
  ctx.lineTo(torsoX - 11 + scarfWave * 0.4, torsoY + 6);
  ctx.lineTo(torsoX - 3, torsoY - 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 2. Hip Quiver bristling with Fletched Arrows
  ctx.save();
  ctx.translate(torsoX - 9, torsoY - 15);
  ctx.rotate(-0.42);
  ctx.fillStyle = '#5c3416';
  ctx.fillRect(-3.2, -5, 6.4, 13.5);
  ctx.strokeRect(-3.2, -5, 6.4, 13.5);
  ctx.strokeStyle = '#e0f2fe';
  ctx.lineWidth = 1.5;
  for (const fx of [-1.8, 0, 1.8]) {
    ctx.beginPath();
    ctx.moveTo(fx, -5);
    ctx.lineTo(fx - 1.2, -10.8);
    ctx.stroke();
  }
  ctx.restore();

  // 3. Sculpted Articulated Ranger Legs per Pose
  if (pose === 'skill1') {
    // Half-kneeling archer stance (rear knee down, front foot planted)
    drawArticulatedLeg(ctx, torsoX - 4, torsoY - 12, torsoX - 11, 7, torsoX - 17, 8, 3.8, '#334155', '#4a2c17', '#64748b');
    drawArticulatedLeg(ctx, torsoX + 4, torsoY - 12, torsoX + 11, -3, torsoX + 11, 9, 3.8, '#334155', '#4a2c17', '#64748b');
  } else if (pose === 'skill2' || pose === 'skill3') {
    // Deep braced athletic archer lunge
    drawArticulatedLeg(ctx, torsoX - 4, torsoY - 13, torsoX - 11, -2, torsoX - 15, 9, 3.8, '#334155', '#4a2c17', '#64748b');
    drawArticulatedLeg(ctx, torsoX + 4, torsoY - 13, torsoX + 12, -2, torsoX + 15, 9, 3.8, '#334155', '#4a2c17', '#64748b');
  } else if (pose === 'attack' || pose === 'passive') {
    // Balanced firing stance
    drawArticulatedLeg(ctx, torsoX - 4, torsoY - 13, torsoX - 8, -2, torsoX - 10, 9, 3.8, '#334155', '#4a2c17', '#64748b');
    drawArticulatedLeg(ctx, torsoX + 4, torsoY - 13, torsoX + 9, -2, torsoX + 11, 9, 3.8, '#334155', '#4a2c17', '#64748b');
  } else {
    drawArticulatedLeg(ctx, -4.5, -13, -4.5 + stride * 0.5, -2, -4.5 + stride, 9, 3.8, '#334155', '#4a2c17', '#64748b');
    drawArticulatedLeg(ctx, 4.5, -13, 4.5 - stride * 0.5, -2, 4.5 - stride, 9, 3.8, '#334155', '#4a2c17', '#64748b');
  }

  // 4. Intricate Cobalt & Leather Quilted Ranger Brigandine
  ctx.save();
  ctx.translate(torsoX, torsoY);
  const vestGrad = ctx.createLinearGradient(-9, -35, 9, -12);
  vestGrad.addColorStop(0, '#3b82f6');
  vestGrad.addColorStop(0.5, '#1e40af');
  vestGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = vestGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.85;
  ctx.beginPath();
  ctx.moveTo(-8.5, -35);
  ctx.lineTo(8.5, -35);
  ctx.lineTo(6.8, -13);
  ctx.lineTo(-6.8, -13);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Quilted leather chest diamond lacing & cross-harness
  ctx.strokeStyle = '#60a5fa';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-3.5, -31);
  ctx.lineTo(3.5, -25);
  ctx.moveTo(3.5, -31);
  ctx.lineTo(-3.5, -25);
  ctx.stroke();
  ctx.strokeStyle = '#5c3416';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-6.5, -34);
  ctx.lineTo(5.8, -16);
  ctx.stroke();

  // Steel waist belt & pouch
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.fillStyle = '#475569';
  ctx.fillRect(-7.6, -16.5, 15.2, 3.2);
  ctx.strokeRect(-7.6, -16.5, 15.2, 3.2);
  ctx.fillStyle = '#93c5fd';
  ctx.fillRect(-2.0, -16.8, 4.0, 3.8);

  // Layered Cobalt Pauldrons
  ctx.fillStyle = '#2563eb';
  ctx.beginPath();
  ctx.ellipse(-8.5, -33, 4.6, 3.6, -0.25, 0, Math.PI * 2);
  ctx.ellipse(8.2, -33, 4.6, 3.6, 0.25, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 5. Focused Ranger Head + Dark Steel Wide-Brim Morion Hat
  ctx.save();
  ctx.translate(0.8, -42.5);
  ctx.rotate(headPitch);
  ctx.fillStyle = '#f8d5b3';
  ctx.beginPath();
  ctx.arc(0.4, -1, 6.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(-2.5, -2, 6.2, Math.PI * 0.6, Math.PI * 1.45);
  ctx.fill();
  // Focused eyes & brow
  ctx.fillStyle = '#0f172a';
  ctx.fillRect(0.8, -2.3, 2.0, 2.2);
  ctx.fillRect(4.1, -2.3, 2.0, 2.2);
  ctx.fillStyle = '#60a5fa';
  ctx.fillRect(1.2, -2.0, 1.1, 1.1);
  ctx.fillRect(4.5, -2.0, 1.1, 1.1);

  // Dark Steel Morion Hat with silver crest rim
  const hatGrad = ctx.createLinearGradient(-12, -16, 12, -5);
  hatGrad.addColorStop(0, '#64748b');
  hatGrad.addColorStop(0.5, '#334155');
  hatGrad.addColorStop(1, '#0f172a');
  ctx.fillStyle = hatGrad;
  ctx.beginPath();
  ctx.moveTo(-15, -7);
  ctx.quadraticCurveTo(0, -3, 16, -7.5);
  ctx.quadraticCurveTo(0, -10.5, -15, -7);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-8.2, -6.8);
  ctx.quadraticCurveTo(-8.6, -16.8, 0.5, -18.5);
  ctx.quadraticCurveTo(9.2, -16.2, 8.6, -6.8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#60a5fa';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-7.8, -7.6);
  ctx.quadraticCurveTo(0, -5.8, 8.2, -7.6);
  ctx.stroke();
  ctx.restore();
  ctx.restore();

  // 6. Pose-Specific Arms & Recurve War-Bow
  if (pose === 'idle') {
    // Relaxed ready stance: bow held slightly lowered in front, drawing hand by hip quiver
    drawArticulatedArm(ctx, -7, -31, -11, -23, -8, -17, 3.4, '#1e40af', '#4a2c17');
    drawArticulatedArm(ctx, 7, -31, 12, -25, 16, -24, 3.4, '#2563eb', '#4a2c17');
    ctx.save();
    ctx.translate(15, -24);
    ctx.rotate(0.24);
    drawSylviaBow(ctx, 2, [0], '#93c5fd');
    ctx.restore();
  } else if (pose === 'attack') {
    // Full horizontal draw & release stance
    drawArticulatedArm(ctx, torsoX + 7, torsoY - 31, torsoX + 14, torsoY - 30, torsoX + 19, torsoY - 30, 3.4, '#2563eb', '#4a2c17');
    drawArticulatedArm(ctx, torsoX - 7, torsoY - 31, torsoX - 4, torsoY - 34, torsoX + 3, torsoY - 30, 3.4, '#1e40af', '#4a2c17');
    ctx.save();
    ctx.translate(torsoX + 16, torsoY - 30);
    drawSylviaBow(ctx, 10, [0], '#93c5fd');
    ctx.restore();
  } else if (pose === 'passive') {
    // Wind Focus: rapid-reload nocking second arrow from quiver with intense focus!
    drawArticulatedArm(ctx, torsoX - 7, torsoY - 31, torsoX - 11, torsoY - 25, torsoX - 4, torsoY - 22, 3.4, '#1e40af', '#4a2c17');
    drawArticulatedArm(ctx, torsoX + 7, torsoY - 31, torsoX + 14, torsoY - 31, torsoX + 18, torsoY - 31, 3.4, '#2563eb', '#4a2c17');
    ctx.save();
    ctx.translate(torsoX + 16, torsoY - 31);
    drawSylviaBow(ctx, 7, [-0.08, 0.08], '#4ade80');
    ctx.restore();
  } else if (pose === 'skill1') {
    // Arrow Rain: Kneeling, arms raised aiming steeply into the sky with 3 emerald arrows!
    drawArticulatedArm(ctx, torsoX + 7, torsoY - 31, torsoX + 12, torsoY - 38, torsoX + 16, torsoY - 43, 3.4, '#2563eb', '#4a2c17');
    drawArticulatedArm(ctx, torsoX - 6, torsoY - 31, torsoX + 1, torsoY - 34, torsoX + 6, torsoY - 36, 3.4, '#1e40af', '#4a2c17');
    ctx.save();
    ctx.translate(torsoX + 13, torsoY - 41);
    ctx.rotate(-1.02);
    drawSylviaBow(ctx, 11, [-0.18, 0, 0.18], '#4ade80');
    ctx.restore();
  } else if (pose === 'skill2') {
    // Piercing Shot: Deep braced low sniper draw with colossal cyan lance-arrow!
    drawArticulatedArm(ctx, torsoX + 7, torsoY - 31, torsoX + 15, torsoY - 30, torsoX + 21, torsoY - 30, 3.4, '#2563eb', '#4a2c17');
    drawArticulatedArm(ctx, torsoX - 7, torsoY - 31, torsoX - 6, torsoY - 35, torsoX + 1, torsoY - 30, 3.4, '#1e40af', '#4a2c17');
    ctx.save();
    ctx.translate(torsoX + 17, torsoY - 30);
    drawSylviaBow(ctx, 13.5, [0], '#38bdf8', true);
    ctx.restore();
  } else if (pose === 'skill3') {
    // Tempest Volley: Wide dynamic lunge fanning 5 poison arrows simultaneously!
    drawArticulatedArm(ctx, torsoX + 7, torsoY - 31, torsoX + 15, torsoY - 29, torsoX + 20, torsoY - 28, 3.4, '#2563eb', '#4a2c17');
    drawArticulatedArm(ctx, torsoX - 7, torsoY - 31, torsoX - 4, torsoY - 33, torsoX + 4, torsoY - 28, 3.4, '#1e40af', '#4a2c17');
    ctx.save();
    ctx.translate(torsoX + 16, torsoY - 28);
    ctx.rotate(0.08);
    drawSylviaBow(ctx, 11.5, [-0.42, -0.21, 0, 0.21, 0.42], '#4ade80');
    ctx.restore();
  }

  ctx.restore();
  return 60;
}

// ============================================================================
// 3) IGNIS (4-HEAD BEARDED SLATE-BLUE ELDER ARCHMAGE — 0.90x SCALE, 6 POSES)
// ============================================================================

function drawIgnisStaff(ctx: CanvasRenderingContext2D, orbFill: string): void {
  ctx.save();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5.4;
  ctx.beginPath();
  ctx.moveTo(0, 28);
  ctx.quadraticCurveTo(-2.5, 4, 0, -24);
  ctx.stroke();
  ctx.strokeStyle = '#784820';
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // Ornate carved wooden prongs cradling crystal
  ctx.strokeStyle = INK;
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(0, -21);
  ctx.quadraticCurveTo(-7.5, -26, -5, -34);
  ctx.moveTo(0, -21);
  ctx.quadraticCurveTo(7.5, -26, 5, -34);
  ctx.stroke();
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // Faceted arcane crystal orb
  ctx.fillStyle = orbFill;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -37.5);
  ctx.lineTo(5.6, -30.5);
  ctx.lineTo(0, -23.5);
  ctx.lineTo(-5.6, -30.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.arc(-1.5, -31.5, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawIgnisPose(
  ctx: CanvasRenderingContext2D,
  pose: HeroPoseKind,
  time: number,
  _walkPhase: number,
  _isMoving: boolean,
): number {
  const robeWave = Math.sin(time * 4.5) * 3.2;
  const orbFill =
    pose === 'skill2'
      ? '#fb923c'
      : pose === 'passive' || pose === 'skill3'
        ? '#e879f9'
        : '#38bdf8';

  ctx.save();
  ctx.scale(0.9, 0.9); // -10% size reduction requested for Ignis!

  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.95;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  const robeFlare = pose === 'skill3' || pose === 'passive' ? 6 : 0;
  const headPitch = pose === 'skill2' ? -0.22 : pose === 'attack' ? 0.06 : 0;

  // 1. Multi-Layered Slate-Blue & Charcoal Flowing Archmage Robes
  const robeGrad = ctx.createLinearGradient(-16, -36, 18, 12);
  robeGrad.addColorStop(0, '#64748b');
  robeGrad.addColorStop(0.5, '#475569');
  robeGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = robeGrad;
  ctx.beginPath();
  ctx.moveTo(-10, -35);
  ctx.bezierCurveTo(-18 - robeFlare, -16, -20 - robeFlare + robeWave, 2, -16 - robeFlare + robeWave, 10);
  ctx.quadraticCurveTo(0, 14, 18 + robeFlare + robeWave * 0.7, 10.5);
  ctx.bezierCurveTo(16 + robeFlare, -2, 13, -18, 10, -35);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Refined robe pleats, silver piping & waist sash
  ctx.strokeStyle = '#334155';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-6, -24);
  ctx.quadraticCurveTo(-9 + robeWave * 0.4, -4, -7 + robeWave * 0.6, 9);
  ctx.moveTo(5, -24);
  ctx.quadraticCurveTo(8 + robeWave * 0.3, -4, 9 + robeWave * 0.5, 9);
  ctx.stroke();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-14 - robeFlare + robeWave * 0.85, 8.8);
  ctx.quadraticCurveTo(0, 12, 16 + robeFlare + robeWave * 0.65, 9);
  ctx.stroke();

  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  ctx.fillStyle = '#334155';
  ctx.fillRect(-10.5, -19, 21, 3.6);
  ctx.strokeRect(-10.5, -19, 21, 3.6);
  ctx.fillStyle = orbFill;
  ctx.beginPath();
  ctx.arc(0, -17.2, 2.3, 0, Math.PI * 2);
  ctx.fill();

  // Layered Archmage Shoulder Mantle
  ctx.fillStyle = '#526378';
  ctx.beginPath();
  ctx.moveTo(-12.5, -35);
  ctx.quadraticCurveTo(0, -28, 12.5, -35);
  ctx.lineTo(15, -25.5);
  ctx.quadraticCurveTo(0, -20.5, -15, -25.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // 2. Elder Archmage Face, Glowing Eyes, Flowing Silver-White Beard & Bent Pointed Hat
  ctx.save();
  ctx.translate(0.5, -42);
  ctx.rotate(headPitch);
  ctx.fillStyle = '#f1d0b0';
  ctx.beginPath();
  ctx.arc(0, 0, 7.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = orbFill;
  ctx.beginPath();
  ctx.arc(-2.2, -1, 1.8, 0, Math.PI * 2);
  ctx.arc(3.4, -1, 1.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-4.6, -3.5);
  ctx.lineTo(-0.5, -2.8);
  ctx.moveTo(1.5, -2.8);
  ctx.lineTo(5.6, -3.5);
  ctx.stroke();

  // Layered Silver-White Beard
  const beardGrad = ctx.createLinearGradient(-7, 2, 7, 24);
  beardGrad.addColorStop(0, '#ffffff');
  beardGrad.addColorStop(0.6, '#e2e8f0');
  beardGrad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = beardGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.moveTo(-6.2, 1.5);
  ctx.bezierCurveTo(-9, 11, -5 + robeWave * 0.25, 20, 0.5 + robeWave * 0.35, 25);
  ctx.bezierCurveTo(6.2 + robeWave * 0.25, 20, 9, 11, 6.8, 1.5);
  ctx.quadraticCurveTo(0.2, 4.5, -6.2, 1.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Bent-Tip Slate-Blue Pointed Archmage Hat
  const hatGrad = ctx.createLinearGradient(-14, -6, 10, -28);
  hatGrad.addColorStop(0, '#64748b');
  hatGrad.addColorStop(0.55, '#475569');
  hatGrad.addColorStop(1, '#1e293b');
  ctx.fillStyle = hatGrad;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.95;
  ctx.beginPath();
  ctx.ellipse(0, -6.5, 17.5, 4.8, -0.05, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(-10.2, -6.5);
  ctx.bezierCurveTo(-10.2, -19.5, -2, -29, -15.5, -24.5);
  ctx.bezierCurveTo(-3, -20.5, 7.8, -16.5, 10.6, -6.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = orbFill;
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  ctx.moveTo(-9.6, -7.5);
  ctx.quadraticCurveTo(0, -5.5, 10, -7.5);
  ctx.stroke();
  ctx.restore();

  // 3. Pose-Specific Wide Robe Sleeves, Hands & Gnarled Crystal Staff
  if (pose === 'idle') {
    drawArticulatedArm(ctx, -11, -30, -14, -22, -6, -18, 4.4, '#475569', '#f1d0b0');
    drawArticulatedArm(ctx, 11, -30, 15, -24, 16, -21, 4.4, '#64748b', '#f1d0b0');
    ctx.save();
    ctx.translate(16, -22);
    ctx.rotate(0.1);
    drawIgnisStaff(ctx, orbFill);
    ctx.restore();
  } else if (pose === 'attack') {
    // Forward bolt cast: left palm thrust forward, right arm thrusting staff diagonally forward!
    drawArticulatedArm(ctx, -11, -30, -5, -26, 6, -28, 4.4, '#475569', '#f1d0b0');
    drawArticulatedArm(ctx, 11, -30, 17, -28, 22, -26, 4.4, '#64748b', '#f1d0b0');
    ctx.save();
    ctx.translate(21, -26);
    ctx.rotate(0.88);
    drawIgnisStaff(ctx, orbFill);
    ctx.restore();
  } else if (pose === 'passive') {
    // Arcane Surge: BOTH palms open drawing arcane energy inward at chest, staff upright behind right hand
    ctx.save();
    ctx.translate(18, -22);
    ctx.rotate(0.06);
    drawIgnisStaff(ctx, orbFill);
    ctx.restore();
    drawArticulatedArm(ctx, -11, -30, -17, -25, -11, -22, 4.4, '#475569', '#f1d0b0');
    drawArticulatedArm(ctx, 11, -30, 17, -25, 12, -22, 4.4, '#64748b', '#f1d0b0');
  } else if (pose === 'skill1') {
    // Chain Lightning: staff aimed straight horizontally forward like a lightning rod, left hand sparked back!
    drawArticulatedArm(ctx, -11, -30, -19, -32, -22, -26, 4.4, '#475569', '#f1d0b0');
    drawArticulatedArm(ctx, 11, -30, 19, -29, 25, -28, 4.4, '#64748b', '#f1d0b0');
    ctx.save();
    ctx.translate(24, -28);
    ctx.rotate(1.42);
    drawIgnisStaff(ctx, orbFill);
    ctx.restore();
  } else if (pose === 'skill2') {
    // Meteor Strike: BOTH arms raised high overhead holding the fiery crystal staff aloft toward the sky!
    drawArticulatedArm(ctx, -11, -31, -15, -42, -9, -50, 4.4, '#475569', '#f1d0b0');
    drawArticulatedArm(ctx, 11, -31, 17, -42, 16, -50, 4.4, '#64748b', '#f1d0b0');
    ctx.save();
    ctx.translate(16, -48);
    ctx.rotate(-0.18);
    drawIgnisStaff(ctx, orbFill);
    ctx.restore();
  } else if (pose === 'skill3') {
    // Arcane Nova: BOTH arms spread wide in grand mystic T-pose while crystal staff floats upright beside him!
    drawArticulatedArm(ctx, -11, -30, -21, -31, -28, -28, 4.4, '#475569', '#f1d0b0');
    drawArticulatedArm(ctx, 11, -30, 21, -31, 28, -28, 4.4, '#64748b', '#f1d0b0');
    ctx.save();
    ctx.translate(26, -30 + Math.sin(time * 7) * 2.5);
    ctx.rotate(0.05);
    drawIgnisStaff(ctx, orbFill);
    ctx.restore();
  }

  ctx.restore();
  return 62;
}

// ============================================================================
// 4) KAI (SLEEK 5-HEAD GOLDEN LION-PAULDRON DUAL-POLEARM KNIGHT — 6 POSES)
// ============================================================================

function drawKaiPolearm(ctx: CanvasRenderingContext2D, scale = 1): void {
  ctx.save();
  ctx.scale(scale, scale);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.lineJoin = 'round';
  // Ornate bronze-gold polearm shaft
  ctx.fillStyle = '#785020';
  ctx.fillRect(-24, -1.6, 52, 3.2);
  ctx.strokeRect(-24, -1.6, 52, 3.2);
  // Gold collar rings
  ctx.fillStyle = '#facc15';
  ctx.fillRect(21, -2.4, 4.5, 4.8);
  ctx.strokeRect(21, -2.4, 4.5, 4.8);
  // Rear counterweight spike
  ctx.fillStyle = '#eab308';
  ctx.beginPath();
  ctx.moveTo(-24, -2.6);
  ctx.lineTo(-33, 0);
  ctx.lineTo(-24, 2.6);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Broad sculpted golden-steel spearhead
  const tipGrad = ctx.createLinearGradient(25, -5, 44, 5);
  tipGrad.addColorStop(0, '#fef08a');
  tipGrad.addColorStop(0.5, '#f8fafc');
  tipGrad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = tipGrad;
  ctx.beginPath();
  ctx.moveTo(25, -4.8);
  ctx.lineTo(44, 0);
  ctx.lineTo(25, 4.8);
  ctx.lineTo(29, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawKaiPose(
  ctx: CanvasRenderingContext2D,
  pose: HeroPoseKind,
  time: number,
  walkPhase: number,
  isMoving: boolean,
): number {
  const stride = pose === 'idle' && isMoving ? Math.sin(walkPhase) * 8.5 : 0;
  const plumeWave = Math.sin(time * 9.5) * 4.0;

  const bronzeGold = ctx.createLinearGradient(-11, -44, 11, -12);
  bronzeGold.addColorStop(0, '#fef08a');
  bronzeGold.addColorStop(0.45, '#d4a353');
  bronzeGold.addColorStop(1, '#785020');

  let torsoX = 0;
  let torsoY = 0;
  if (pose === 'attack') {
    torsoX = 5;
    torsoY = 2;
  } else if (pose === 'passive') {
    torsoX = -2;
    torsoY = 4; // Coiled duelist parry crouch!
  } else if (pose === 'skill1') {
    torsoX = 8;
    torsoY = 5; // Low horizontal gale-charge!
  } else if (pose === 'skill2') {
    torsoX = 0;
    torsoY = 1; // Whirling dual-spear stance!
  } else if (pose === 'skill3') {
    torsoX = 5;
    torsoY = 2; // Overhead execution cleave!
  }

  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1. Rear Polearm (positioned specifically for each of the 6 poses)
  ctx.save();
  if (pose === 'idle') {
    ctx.translate(-9, -22);
    ctx.rotate(0.75);
  } else if (pose === 'attack') {
    ctx.translate(torsoX - 11, torsoY - 22);
    ctx.rotate(1.15);
  } else if (pose === 'passive') {
    // Rear spear cocked horizontally at hip ready for instant counter-thrust!
    ctx.translate(torsoX - 6, torsoY - 19);
    ctx.rotate(-0.12);
  } else if (pose === 'skill1') {
    // Twin parallel horizontal lance thrust!
    ctx.translate(torsoX + 10, torsoY - 22);
    ctx.rotate(0.05);
  } else if (pose === 'skill2') {
    // Wide opposing horizontal whirlwind spin!
    ctx.translate(torsoX - 12, torsoY - 29);
    ctx.rotate(Math.PI + 0.22);
  } else if (pose === 'skill3') {
    // Overhead X-cleave sweeping downward!
    ctx.translate(torsoX + 8, torsoY - 35);
    ctx.rotate(0.82);
  }
  drawKaiPolearm(ctx, 1.0);
  ctx.restore();

  // 2. Sculpted 5-Head Golden-Greaved Legs per Pose
  if (pose === 'skill1' || pose === 'attack' || pose === 'skill3') {
    // Deep athletic lancer lunge
    drawArticulatedLeg(ctx, torsoX - 5, torsoY - 14, torsoX - 14, -2, torsoX - 18, 10, 4.0, '#ca9a48', '#785020', '#fef08a');
    drawArticulatedLeg(ctx, torsoX + 5, torsoY - 14, torsoX + 14, -2, torsoX + 17, 10, 4.0, '#d4a353', '#785020', '#fef08a');
  } else if (pose === 'passive' || pose === 'skill2') {
    // Wide coiled duelist/whirlwind stance
    drawArticulatedLeg(ctx, torsoX - 5, torsoY - 14, torsoX - 12, -2, torsoX - 13, 10, 4.0, '#ca9a48', '#785020', '#fef08a');
    drawArticulatedLeg(ctx, torsoX + 5, torsoY - 14, torsoX + 12, -2, torsoX + 13, 10, 4.0, '#d4a353', '#785020', '#fef08a');
  } else {
    drawArticulatedLeg(ctx, -4.4, -14, -4.4 + stride * 0.5, -2, -4.4 + stride, 10, 4.0, '#ca9a48', '#785020', '#fef08a');
    drawArticulatedLeg(ctx, 4.4, -14, 4.4 - stride * 0.5, -2, 4.4 - stride, 10, 4.0, '#d4a353', '#785020', '#fef08a');
  }

  // 3. White-and-Gold Pleated Scale-Mail Skirt + Dark Leather Sash + Lion-Pauldron Cuirass
  ctx.save();
  ctx.translate(torsoX, torsoY);
  ctx.fillStyle = '#f1f5f9';
  ctx.beginPath();
  ctx.moveTo(-8.5, -18);
  ctx.lineTo(8.5, -18);
  ctx.lineTo(10.8, 2.5);
  ctx.lineTo(-10.8, 2.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 1.2;
  for (const sy of [-12, -6, -1]) {
    ctx.beginPath();
    ctx.moveTo(-8.6, sy);
    ctx.lineTo(8.6, sy);
    ctx.stroke();
  }
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.fillStyle = '#442c1e';
  ctx.beginPath();
  ctx.moveTo(-9.2, -22);
  ctx.lineTo(9.2, -22);
  ctx.lineTo(9.8, -13.5);
  ctx.lineTo(-9.8, -13.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#facc15';
  ctx.fillRect(-2.4, -20.5, 4.8, 5);
  ctx.strokeRect(-2.4, -20.5, 4.8, 5);

  // Sculpted Golden 5-Head Cuirass
  ctx.fillStyle = bronzeGold;
  ctx.beginPath();
  ctx.moveTo(-10, -40);
  ctx.lineTo(10, -40);
  ctx.lineTo(8.4, -21);
  ctx.lineTo(-8.4, -21);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Fine armor chest ridges
  ctx.strokeStyle = '#fef9c3';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-6, -34);
  ctx.lineTo(0, -29);
  ctx.lineTo(6, -34);
  ctx.stroke();

  // Golden Lion-Head Shoulder Pauldrons
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  for (const side of [-1, 1]) {
    const px = side * 10.8;
    ctx.fillStyle = bronzeGold;
    ctx.beginPath();
    ctx.ellipse(px, -37, 6.2, 5.2, side * 0.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    ctx.arc(px + side * 0.6, -37.2, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }

  // 4. Corinthian Golden Helm + Sweeping Jet-Black Plume Crest!
  const blackPlume = ctx.createLinearGradient(0, -68, -22, -52);
  blackPlume.addColorStop(0, '#334155');
  blackPlume.addColorStop(0.5, '#1e293b');
  blackPlume.addColorStop(1, '#09090b');
  ctx.fillStyle = blackPlume;
  ctx.beginPath();
  ctx.moveTo(4, -56);
  ctx.bezierCurveTo(6, -69, -14 + plumeWave * 0.5, -70, -23 + plumeWave, -55);
  ctx.quadraticCurveTo(-11 + plumeWave * 0.4, -58, -4, -53);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = bronzeGold;
  ctx.beginPath();
  ctx.roundRect(-5.8, -56, 11.6, 14.5, [6, 6, 3, 3]);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#09090b';
  ctx.fillRect(-2.5, -50.5, 7.8, 2.2);
  ctx.fillRect(1.0, -50.5, 2.4, 7.2);
  ctx.fillStyle = '#38bdf8';
  ctx.fillRect(2.2, -50.2, 2.2, 1.4);
  ctx.restore();

  // 5. Front Arm & Main Golden Polearm per Pose
  if (pose === 'idle') {
    drawArticulatedArm(ctx, 10, -34, 13, -27, 10, -24, 3.8, '#ca9a48', '#fef08a');
    ctx.save();
    ctx.translate(10, -25);
    ctx.rotate(-0.24);
    drawKaiPolearm(ctx, 1.08);
    ctx.restore();
  } else if (pose === 'attack') {
    // Full straight forward spear thrust!
    drawArticulatedArm(ctx, torsoX + 10, torsoY - 34, torsoX + 17, torsoY - 30, torsoX + 22, torsoY - 28, 3.8, '#ca9a48', '#fef08a');
    ctx.save();
    ctx.translate(torsoX + 20, torsoY - 28);
    ctx.rotate(0.04);
    drawKaiPolearm(ctx, 1.12);
    ctx.restore();
  } else if (pose === 'passive') {
    // Parry Guard: front polearm braced diagonally upright across front in a defensive parry!
    drawArticulatedArm(ctx, torsoX + 10, torsoY - 34, torsoX + 14, torsoY - 29, torsoX + 13, torsoY - 24, 3.8, '#ca9a48', '#fef08a');
    ctx.save();
    ctx.translate(torsoX + 13, torsoY - 25);
    ctx.rotate(-1.28);
    drawKaiPolearm(ctx, 1.08);
    ctx.restore();
  } else if (pose === 'skill1') {
    // Gale Slash: twin parallel horizontal piercing lance charge!
    drawArticulatedArm(ctx, torsoX + 10, torsoY - 34, torsoX + 18, torsoY - 31, torsoX + 24, torsoY - 30, 3.8, '#ca9a48', '#fef08a');
    ctx.save();
    ctx.translate(torsoX + 20, torsoY - 30);
    ctx.rotate(-0.04);
    drawKaiPolearm(ctx, 1.14);
    ctx.restore();
  } else if (pose === 'skill2') {
    // Blade Dance: arms spread wide whirling twin spears horizontally!
    drawArticulatedArm(ctx, torsoX - 10, torsoY - 34, torsoX - 16, torsoY - 31, torsoX - 19, torsoY - 28, 3.8, '#ca9a48', '#fef08a');
    drawArticulatedArm(ctx, torsoX + 10, torsoY - 34, torsoX + 16, torsoY - 31, torsoX + 19, torsoY - 28, 3.8, '#ca9a48', '#fef08a');
    ctx.save();
    ctx.translate(torsoX + 15, torsoY - 27);
    ctx.rotate(0.22);
    drawKaiPolearm(ctx, 1.1);
    ctx.restore();
  } else if (pose === 'skill3') {
    // Crimson Crescent: overhead downward execution cleave!
    drawArticulatedArm(ctx, torsoX + 10, torsoY - 34, torsoX + 17, torsoY - 38, torsoX + 20, torsoY - 33, 3.8, '#ca9a48', '#fef08a');
    ctx.save();
    ctx.translate(torsoX + 18, torsoY - 32);
    ctx.rotate(0.55);
    drawKaiPolearm(ctx, 1.14);
    ctx.restore();
  }

  return 71;
}

// ============================================================================
// 5) VULCAN (4.5-HEAD MOLTEN HORNED FLAME KNIGHT — SAME HEIGHT AS KAI, 6 POSES)
// ============================================================================

function drawVulcanGreatsword(ctx: CanvasRenderingContext2D, hotCore = false): void {
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.lineJoin = 'round';
  // Obsidian hilt & fiery pommel
  ctx.fillStyle = '#291515';
  ctx.fillRect(-2.1, 2, 4.2, 9.5);
  ctx.strokeRect(-2.1, 2, 4.2, 9.5);
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.arc(0, 12.2, 2.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Winged volcanic crossguard
  ctx.fillStyle = '#ea580c';
  ctx.beginPath();
  ctx.moveTo(-10, 2);
  ctx.lineTo(0, -3.5);
  ctx.lineTo(10, 2);
  ctx.lineTo(0, 5.2);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Colossal molten-lava greatsword blade
  const bladeGrad = ctx.createLinearGradient(-5, -42, 5, -2);
  bladeGrad.addColorStop(0, '#fef9c3');
  bladeGrad.addColorStop(0.35, hotCore ? '#fde047' : '#f97316');
  bladeGrad.addColorStop(0.8, '#dc2626');
  bladeGrad.addColorStop(1, '#450a0a');
  ctx.fillStyle = bladeGrad;
  ctx.beginPath();
  ctx.moveTo(-5.0, -1);
  ctx.lineTo(-4.0, -33);
  ctx.lineTo(0, -43);
  ctx.lineTo(4.0, -33);
  ctx.lineTo(5.0, -1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Glowing white-hot rune core along blade
  ctx.strokeStyle = '#fef9c3';
  ctx.lineWidth = hotCore ? 2.6 : 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -5);
  ctx.lineTo(0, -36);
  ctx.stroke();
  ctx.restore();
}

function drawVulcanFlameCrest(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  lean: number,
  t: number,
): void {
  const sway = Math.sin(t * 13) * 3.2;
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(lean);
  const fg = ctx.createLinearGradient(0, 0, sway, -h);
  fg.addColorStop(0, '#fef08a');
  fg.addColorStop(0.45, '#f97316');
  fg.addColorStop(1, 'rgba(220, 38, 38, 0.18)');
  ctx.fillStyle = fg;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, 0);
  ctx.quadraticCurveTo(-w * 0.4, -h * 0.5, sway, -h);
  ctx.quadraticCurveTo(w * 0.4, -h * 0.5, w * 0.5, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawVulcanPose(
  ctx: CanvasRenderingContext2D,
  pose: HeroPoseKind,
  time: number,
  walkPhase: number,
  isMoving: boolean,
): number {
  const stride = pose === 'idle' && isMoving ? Math.sin(walkPhase) * 7.8 : 0;
  const fireScale = pose === 'skill3' ? 1.55 : pose === 'passive' ? 1.3 : 1.0;
  const firePulse = (0.8 + Math.sin(time * 11) * 0.2) * fireScale;

  const magmaPlate = ctx.createLinearGradient(-13, -44, 13, -10);
  magmaPlate.addColorStop(0, '#991b1b');
  magmaPlate.addColorStop(0.45, '#451212');
  magmaPlate.addColorStop(1, '#1c1414');

  let torsoX = 0;
  let torsoY = 0;
  let headPitch = 0;
  if (pose === 'attack') {
    torsoX = 5;
    torsoY = 2;
  } else if (pose === 'passive') {
    torsoX = 0;
    torsoY = 1;
  } else if (pose === 'skill1') {
    torsoX = 6;
    torsoY = 3; // Wide two-handed cleave lunge!
  } else if (pose === 'skill2') {
    torsoX = 2;
    torsoY = 8; // Kneeling ground-plunge!
    headPitch = 0.2;
  } else if (pose === 'skill3') {
    torsoX = -1;
    torsoY = -2; // Supernova arms flung wide!
    headPitch = -0.24;
  }

  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';

  // 1. Live Flickering Shoulder & Back Flame Crests (part of Vulcan's anatomy)
  drawVulcanFlameCrest(ctx, torsoX - 12, torsoY - 38, 11, 21 * firePulse, -0.35, time);
  drawVulcanFlameCrest(ctx, torsoX + 11, torsoY - 38, 10, 19 * firePulse, 0.3, time + 1.4);

  // 2. Tall Articulated Volcanic Obsidian Greaves (matched exact standing height with Kai!)
  if (pose === 'skill2') {
    // Kneeling earth-plunge stance
    drawArticulatedLeg(ctx, torsoX - 5, torsoY - 13, torsoX - 12, 6, torsoX - 17, 9, 4.6, '#5c1919', '#291515', '#f97316');
    drawArticulatedLeg(ctx, torsoX + 5, torsoY - 13, torsoX + 13, -2, torsoX + 13, 10, 4.6, '#5c1919', '#291515', '#f97316');
  } else if (pose === 'attack' || pose === 'skill1') {
    drawArticulatedLeg(ctx, torsoX - 5, torsoY - 14, torsoX - 14, -2, torsoX - 17, 10, 4.6, '#5c1919', '#291515', '#f97316');
    drawArticulatedLeg(ctx, torsoX + 5, torsoY - 14, torsoX + 14, -2, torsoX + 17, 10, 4.6, '#5c1919', '#291515', '#f97316');
  } else if (pose === 'passive' || pose === 'skill3') {
    drawArticulatedLeg(ctx, torsoX - 6, torsoY - 14, torsoX - 11, -2, torsoX - 12, 10, 4.6, '#5c1919', '#291515', '#f97316');
    drawArticulatedLeg(ctx, torsoX + 6, torsoY - 14, torsoX + 11, -2, torsoX + 12, 10, 4.6, '#5c1919', '#291515', '#f97316');
  } else {
    drawArticulatedLeg(ctx, -5.2, -14, -5.2 + stride * 0.5, -2, -5.2 + stride, 10, 4.6, '#5c1919', '#291515', '#f97316');
    drawArticulatedLeg(ctx, 5.2, -14, 5.2 - stride * 0.5, -2, 5.2 - stride, 10, 4.6, '#5c1919', '#291515', '#f97316');
  }

  // 3. Rear Left Gauntlet Arm per Pose
  if (pose === 'idle' || pose === 'attack') {
    drawArticulatedArm(ctx, torsoX - 12, torsoY - 34, torsoX - 17, torsoY - 26, torsoX - 16, torsoY - 18, 4.4, '#451212', '#991b1b');
  } else if (pose === 'passive') {
    // Clenched volcanic gauntlet raised at chest height surging Inferno Aura
    drawArticulatedArm(ctx, torsoX - 12, torsoY - 34, torsoX - 18, torsoY - 30, torsoX - 14, torsoY - 25, 4.4, '#451212', '#f97316');
  } else if (pose === 'skill3') {
    // Flung wide open to the back-left during Supernova Burst!
    drawArticulatedArm(ctx, torsoX - 12, torsoY - 35, torsoX - 22, torsoY - 40, torsoX - 28, torsoY - 45, 4.6, '#5c1919', '#fde047');
  }

  // 4. Jagged Crimson Tassets + Broad Obsidian Chestplate + Glowing Molten Heart-Rune Core
  ctx.save();
  ctx.translate(torsoX, torsoY);
  ctx.fillStyle = '#7f1d1d';
  ctx.beginPath();
  ctx.moveTo(-10.5, -18);
  ctx.lineTo(10.5, -18);
  ctx.lineTo(12.8, -1);
  ctx.lineTo(5, -4.5);
  ctx.lineTo(0, 2);
  ctx.lineTo(-5, -4.5);
  ctx.lineTo(-12.8, -1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = magmaPlate;
  ctx.beginPath();
  ctx.moveTo(-12.5, -40);
  ctx.lineTo(12.5, -40);
  ctx.lineTo(9.5, -17);
  ctx.lineTo(-9.5, -17);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Molten armor fissure veins & iconic Heart-Rune Core
  const hot = pose === 'skill3' || pose === 'passive';
  ctx.strokeStyle = hot ? '#fef08a' : '#f97316';
  ctx.lineWidth = hot ? 2.4 : 1.9;
  ctx.beginPath();
  ctx.moveTo(-4.2, -32.8);
  ctx.quadraticCurveTo(0, -24.5, 4.2, -32.8);
  ctx.moveTo(0, -34.5);
  ctx.lineTo(0, -24);
  ctx.stroke();

  // Spiked Volcanic Shoulder Pauldrons
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  for (const side of [-1, 1]) {
    const px = side * 12.8;
    ctx.fillStyle = '#991b1b';
    ctx.beginPath();
    ctx.moveTo(px - side * 5, -36);
    ctx.lineTo(px + side * 7.5, -43.5);
    ctx.lineTo(px + side * 5.2, -30.5);
    ctx.lineTo(px - side * 4, -30.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#fb923c';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(px, -37);
    ctx.lineTo(px + side * 5, -41);
    ctx.stroke();
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.9;
  }

  // 5. Horned Obsidian Demon-Knight Helm (matches Kai's height at y = -67!)
  ctx.save();
  ctx.translate(0, -41);
  ctx.rotate(headPitch);
  ctx.fillStyle = '#291515';
  ctx.beginPath();
  ctx.roundRect(-6.5, -14, 13, 14, [6, 6, 4, 4]);
  ctx.fill();
  ctx.stroke();
  ctx.strokeStyle = '#f97316';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-4.5, -11);
  ctx.lineTo(0, -6);
  ctx.lineTo(4.5, -11);
  ctx.stroke();
  ctx.fillStyle = '#fef08a';
  ctx.fillRect(-3.8, -7.5, 2.8, 2.0);
  ctx.fillRect(1.8, -7.5, 2.8, 2.0);

  // Twin Curved Obsidian Horns
  ctx.fillStyle = '#3b1515';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  for (const side of [-1, 1]) {
    ctx.beginPath();
    ctx.moveTo(side * 4.5, -12);
    ctx.quadraticCurveTo(side * 12, -16, side * 9.5, -26.5);
    ctx.quadraticCurveTo(side * 6.5, -19, side * 2.2, -14);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
  ctx.restore();
  ctx.restore();

  // 6. Pose-Specific Sword Arm(s) & Colossal Molten Greatsword (NEVER blocking face!)
  if (pose === 'idle') {
    drawArticulatedArm(ctx, 12, -34, 16, -25, 15, -17, 4.5, '#5c1919', '#991b1b');
    ctx.save();
    ctx.translate(15, -17);
    ctx.rotate(1.92); // Classic outward-downward stance (face & core 100% clear)
    drawVulcanGreatsword(ctx, false);
    ctx.restore();
  } else if (pose === 'attack') {
    // Full horizontal forward molten slash!
    drawArticulatedArm(ctx, torsoX + 12, torsoY - 34, torsoX + 19, torsoY - 28, torsoX + 24, torsoY - 24, 4.5, '#5c1919', '#ea580c');
    ctx.save();
    ctx.translate(torsoX + 24, torsoY - 24);
    ctx.rotate(1.52);
    drawVulcanGreatsword(ctx, true);
    ctx.restore();
  } else if (pose === 'passive') {
    // Inferno Aura: greatsword braced outward-low with blazing white-hot core
    drawArticulatedArm(ctx, torsoX + 12, torsoY - 34, torsoX + 17, torsoY - 26, torsoX + 18, torsoY - 19, 4.5, '#5c1919', '#f97316');
    ctx.save();
    ctx.translate(torsoX + 18, torsoY - 19);
    ctx.rotate(2.12);
    drawVulcanGreatsword(ctx, true);
    ctx.restore();
  } else if (pose === 'skill1') {
    // Flame Cleave: BOTH gauntlets gripping hilt swinging huge molten cleave horizontally forward!
    drawArticulatedArm(ctx, torsoX - 11, torsoY - 33, torsoX + 4, torsoY - 26, torsoX + 18, torsoY - 24, 4.4, '#451212', '#ea580c');
    drawArticulatedArm(ctx, torsoX + 12, torsoY - 34, torsoX + 18, torsoY - 28, torsoX + 22, torsoY - 24, 4.6, '#5c1919', '#f97316');
    ctx.save();
    ctx.translate(torsoX + 22, torsoY - 24);
    ctx.rotate(1.38);
    drawVulcanGreatsword(ctx, true);
    ctx.restore();
  } else if (pose === 'skill2') {
    // Magma Eruption: Kneeling, BOTH gauntlets plunging molten greatsword vertically straight into earth!
    drawArticulatedArm(ctx, torsoX - 11, torsoY - 32, torsoX + 2, torsoY - 23, torsoX + 13, torsoY - 21, 4.4, '#451212', '#ea580c');
    drawArticulatedArm(ctx, torsoX + 12, torsoY - 33, torsoX + 16, torsoY - 26, torsoX + 15, torsoY - 21, 4.6, '#5c1919', '#f97316');
    ctx.save();
    ctx.translate(torsoX + 14, torsoY - 21);
    ctx.rotate(3.06); // Driven straight downward into the ground!
    drawVulcanGreatsword(ctx, true);
    ctx.restore();
  } else if (pose === 'skill3') {
    // Supernova Burst: Right arm flung wide outward raising blazing greatsword skyward!
    drawArticulatedArm(ctx, torsoX + 12, torsoY - 35, torsoX + 22, torsoY - 40, torsoX + 26, torsoY - 45, 4.6, '#5c1919', '#fde047');
    ctx.save();
    ctx.translate(torsoX + 26, torsoY - 45);
    ctx.rotate(0.45);
    drawVulcanGreatsword(ctx, true);
    ctx.restore();
  }

  return 71;
}

// ============================================================================
// 6) WARLOCK / MAHAD (흑마법사 마하드) — 5-Head Articulated Dark Magician
// ============================================================================
function drawWarlockCrescentStaff(ctx: CanvasRenderingContext2D, time: number, glowBoost: boolean): void {
  const pulse = 0.72 + Math.sin(time * 5.2) * 0.28;
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.lineJoin = 'round';

  // Long emerald-teal staff shaft
  ctx.fillStyle = '#0f766e';
  ctx.beginPath();
  ctx.roundRect(-2.1, -34, 4.2, 66, 2);
  ctx.fill();
  ctx.stroke();

  // Bottom crescent tail spike
  ctx.fillStyle = '#14b8a6';
  ctx.beginPath();
  ctx.moveTo(-2, 32);
  ctx.lineTo(0, 41);
  ctx.lineTo(4, 34);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Top emerald crescent blade & glowing orb
  ctx.fillStyle = '#14b8a6';
  ctx.beginPath();
  ctx.moveTo(-2, -33);
  ctx.quadraticCurveTo(-13, -43, -5, -55);
  ctx.quadraticCurveTo(-3, -44, 6, -42);
  ctx.quadraticCurveTo(13, -38, 3, -32);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  if (glowBoost) {
    ctx.fillStyle = `rgba(52, 211, 153, ${0.42 * pulse})`;
    ctx.beginPath();
    ctx.arc(0, -43, 10, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = '#4ade80';
  ctx.beginPath();
  ctx.arc(0, -43, 4.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#ecfdf5';
  ctx.beginPath();
  ctx.arc(-1.2, -44.2, 1.4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawWarlockPose(
  ctx: CanvasRenderingContext2D,
  pose: HeroPoseKind,
  time: number,
  walkPhase: number,
  isMoving: boolean,
): number {
  const stride = isMoving ? Math.sin(walkPhase) * 6 : 0;
  const hover = Math.sin(time * 3.4) * 1.6;
  const scale = 0.94; // ~77px Ignis height match

  ctx.save();
  ctx.scale(scale, scale);

  let torsoX = 0;
  let torsoY = hover;
  let torsoRot = 0;
  let headPitch = 0;

  if (pose === 'attack') {
    torsoX = 2;
    torsoRot = 0.1;
    headPitch = 0.06;
  } else if (pose === 'passive') {
    torsoY -= 3;
    torsoRot = -0.06;
  } else if (pose === 'skill1') {
    torsoX = 4;
    torsoRot = 0.18;
    headPitch = 0.08;
  } else if (pose === 'skill2') {
    torsoY += 4;
    torsoRot = 0.14;
    headPitch = 0.12;
  } else if (pose === 'skill3') {
    torsoY -= 7;
    torsoRot = -0.1;
    headPitch = -0.14;
  }

  // Flowing midnight-navy back robe tails
  ctx.fillStyle = '#0f172a';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(torsoX - 8, torsoY - 16);
  ctx.lineTo(torsoX - 15 - stride * 0.25, torsoY + 11);
  ctx.lineTo(torsoX + 4, torsoY + 9);
  ctx.lineTo(torsoX + 11, torsoY - 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Articulated pointed violet greaves & boots
  drawArticulatedLeg(ctx, torsoX - 4, torsoY - 10, torsoX - 5 - stride * 0.4, torsoY + 2, torsoX - 7 - stride * 0.8, torsoY + 12, 4.4, '#4c1d95', '#7e22ce', '#e879f9');
  drawArticulatedLeg(ctx, torsoX + 4, torsoY - 10, torsoX + 6 + stride * 0.4, torsoY + 2, torsoX + 7 + stride * 0.8, torsoY + 12, 4.5, '#581c87', '#9333ea', '#f0abfc');

  // Back arm
  if (pose === 'skill3') {
    drawArticulatedArm(ctx, torsoX - 10, torsoY - 32, torsoX - 18, torsoY - 39, torsoX - 22, torsoY - 46, 3.8, '#581c87', '#c084fc');
  } else {
    drawArticulatedArm(ctx, torsoX - 10, torsoY - 32, torsoX - 13, torsoY - 23, torsoX - 10, torsoY - 15, 3.8, '#581c87', '#a855f7');
  }

  // Sculpted dark-navy & violet torso + layered shoulder pauldrons + spiral wizard helm
  ctx.save();
  ctx.translate(torsoX, torsoY);
  ctx.rotate(torsoRot);

  // Midnight-navy armored tunic & front sash
  ctx.fillStyle = '#1e1b4b';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-9, -35);
  ctx.lineTo(9, -35);
  ctx.lineTo(7, -11);
  ctx.lineTo(-7, -11);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Violet breastplate & pink-gold chevron trim
  ctx.fillStyle = '#6b21a8';
  ctx.beginPath();
  ctx.moveTo(-8.5, -35);
  ctx.lineTo(8.5, -35);
  ctx.lineTo(5, -22);
  ctx.lineTo(0, -18);
  ctx.lineTo(-5, -22);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#f472b6';
  ctx.lineWidth = 1.4;
  ctx.stroke();

  // Layered pointed violet shoulder pauldrons
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  for (const side of [-1, 1]) {
    ctx.fillStyle = '#7e22ce';
    ctx.beginPath();
    ctx.moveTo(side * 6, -36);
    ctx.lineTo(side * 18, -39);
    ctx.lineTo(side * 15, -32);
    ctx.lineTo(side * 8, -30);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Head + Spiral Violet Wizard Helm with glowing magenta eyes
  ctx.save();
  ctx.translate(0, -37);
  ctx.rotate(headPitch);
  ctx.fillStyle = '#0f0a1a';
  ctx.beginPath();
  ctx.ellipse(0.5, -4.5, 5.2, 5.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Glowing magenta eyes
  ctx.fillStyle = '#f472b6';
  ctx.fillRect(-2.4, -5.5, 2.2, 1.8);
  ctx.fillRect(1.6, -5.5, 2.2, 1.8);

  // Spiral pointed helm
  ctx.fillStyle = '#7e22ce';
  ctx.beginPath();
  ctx.moveTo(-7.5, -7.5);
  ctx.quadraticCurveTo(-6, -18, 2, -26);
  ctx.quadraticCurveTo(6, -18, 7.5, -7.5);
  ctx.quadraticCurveTo(0, -11, -7.5, -7.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Pink-gold spiral bands on helm
  ctx.strokeStyle = '#f472b6';
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-5.5, -12);
  ctx.quadraticCurveTo(0, -14, 5.5, -12);
  ctx.moveTo(-3.2, -17.5);
  ctx.quadraticCurveTo(0.5, -19, 4, -17.5);
  ctx.stroke();
  ctx.restore();

  ctx.restore();

  // Front arm & Emerald Crescent Staff per pose
  const boosted = pose !== 'idle';
  if (pose === 'idle') {
    drawArticulatedArm(ctx, torsoX + 10, torsoY - 32, torsoX + 14, torsoY - 23, torsoX + 13, torsoY - 15, 4.0, '#6b21a8', '#c084fc');
    ctx.save();
    ctx.translate(torsoX + 13, torsoY - 15);
    ctx.rotate(0.24);
    drawWarlockCrescentStaff(ctx, time, false);
    ctx.restore();
  } else if (pose === 'attack' || pose === 'skill1') {
    drawArticulatedArm(ctx, torsoX + 10, torsoY - 32, torsoX + 17, torsoY - 28, torsoX + 22, torsoY - 24, 4.0, '#6b21a8', '#34d399');
    ctx.save();
    ctx.translate(torsoX + 22, torsoY - 24);
    ctx.rotate(1.38);
    drawWarlockCrescentStaff(ctx, time, true);
    ctx.restore();
  } else if (pose === 'passive') {
    drawArticulatedArm(ctx, torsoX + 10, torsoY - 33, torsoX + 16, torsoY - 38, torsoX + 14, torsoY - 44, 4.0, '#6b21a8', '#34d399');
    ctx.save();
    ctx.translate(torsoX + 14, torsoY - 44);
    ctx.rotate(-0.45);
    drawWarlockCrescentStaff(ctx, time, true);
    ctx.restore();
  } else if (pose === 'skill2') {
    drawArticulatedArm(ctx, torsoX + 10, torsoY - 31, torsoX + 15, torsoY - 22, torsoX + 14, torsoY - 14, 4.0, '#6b21a8', '#e879f9');
    ctx.save();
    ctx.translate(torsoX + 14, torsoY - 14);
    ctx.rotate(0.05);
    drawWarlockCrescentStaff(ctx, time, true);
    ctx.restore();
  } else {
    drawArticulatedArm(ctx, torsoX + 10, torsoY - 33, torsoX + 19, torsoY - 39, torsoX + 23, torsoY - 46, 4.0, '#6b21a8', '#f0abfc');
    ctx.save();
    ctx.translate(torsoX + 23, torsoY - 46);
    ctx.rotate(0.32);
    drawWarlockCrescentStaff(ctx, time, boosted);
    ctx.restore();
  }

  ctx.restore();
  return 78;
}

// ============================================================================
// 7) ALCHEMIST / BRON (연금술사) — Elven Steampunk Boiler-Staff Alchemist
// ============================================================================
function drawAlchemistBoilerStaff(ctx: CanvasRenderingContext2D, time: number, steamBoost: boolean): void {
  const pulse = 0.72 + Math.sin(time * 5.8) * 0.28;
  ctx.save();
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  ctx.lineJoin = 'round';

  // Long oak staff shaft
  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.roundRect(-2, -28, 4, 60, 1.8);
  ctx.fill();
  ctx.stroke();

  // Copper boiler housing & glowing green alchemical tank on top
  ctx.fillStyle = '#b45309';
  ctx.beginPath();
  ctx.roundRect(-6.5, -42, 13, 16, 3);
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = `rgba(74, 222, 128, ${0.85 + 0.15 * pulse})`;
  ctx.beginPath();
  ctx.roundRect(-4.5, -39, 9, 10, 2.5);
  ctx.fill();
  ctx.stroke();

  // Steam chimney & animated white steam puffs
  ctx.fillStyle = '#451a03';
  ctx.fillRect(-1.5, -47, 3, 5);
  const puffCount = steamBoost ? 3 : 2;
  for (let i = 0; i < puffCount; i++) {
    const p = (time * (steamBoost ? 2.1 : 1.2) + i / puffCount) % 1;
    ctx.fillStyle = `rgba(241, 245, 249, ${(1 - p) * 0.85})`;
    ctx.beginPath();
    ctx.arc(-1 + Math.sin(p * 4 + i) * 3, -49 - p * (steamBoost ? 16 : 10), 2.5 + p * 2.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawAlchemistPose(
  ctx: CanvasRenderingContext2D,
  pose: HeroPoseKind,
  time: number,
  walkPhase: number,
  isMoving: boolean,
): number {
  const stride = isMoving ? Math.sin(walkPhase) * 5.5 : 0;
  const breathe = Math.sin(time * 3.1) * 1.1;
  const scale = 1.0; // ~77px Elven Alchemist

  ctx.save();
  ctx.scale(scale, scale);

  let torsoX = 0;
  let torsoY = breathe;
  let torsoRot = 0;
  let headPitch = 0;

  if (pose === 'attack' || pose === 'skill1') {
    torsoX = 3;
    torsoRot = 0.14;
    headPitch = 0.06;
  } else if (pose === 'skill2') {
    torsoY -= 2;
    torsoRot = -0.06;
    headPitch = -0.1;
  } else if (pose === 'skill3') {
    torsoY += 3;
    torsoRot = 0.18;
    headPitch = 0.1;
  }

  // Flowing teal-slate long coat tail behind legs
  ctx.fillStyle = '#1e4e5f';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(torsoX - 9, torsoY - 16);
  ctx.lineTo(torsoX - 13 - stride * 0.2, torsoY + 10);
  ctx.lineTo(torsoX + 8, torsoY + 9);
  ctx.lineTo(torsoX + 10, torsoY - 16);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Articulated dark-teal trousers & brown leather boots
  drawArticulatedLeg(ctx, torsoX - 4, torsoY - 10, torsoX - 5 - stride * 0.4, torsoY + 2, torsoX - 6 - stride * 0.8, torsoY + 12, 4.5, '#0f172a', '#78350f', '#92400e');
  drawArticulatedLeg(ctx, torsoX + 4, torsoY - 10, torsoX + 5 + stride * 0.4, torsoY + 2, torsoX + 7 + stride * 0.8, torsoY + 12, 4.6, '#1e293b', '#92400e', '#b45309');

  // Back arm (hurls acid/elixir flasks!)
  if (pose === 'attack' || pose === 'skill1') {
    drawArticulatedArm(ctx, torsoX - 10, torsoY - 31, torsoX - 4, torsoY - 36, torsoX + 14, torsoY - 34, 3.8, '#1e4e5f', '#4ade80');
    ctx.fillStyle = '#4ade80';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(torsoX + 16, torsoY - 34, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (pose === 'skill2') {
    drawArticulatedArm(ctx, torsoX - 10, torsoY - 31, torsoX - 14, torsoY - 40, torsoX - 8, torsoY - 47, 3.8, '#1e4e5f', '#86efac');
    ctx.fillStyle = '#22c55e';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(torsoX - 8, torsoY - 50, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else {
    drawArticulatedArm(ctx, torsoX - 10, torsoY - 31, torsoX - 13, torsoY - 22, torsoX - 11, torsoY - 15, 3.8, '#1e4e5f', '#78350f');
  }

  // Torso: teal coat + brown leather vest + colorful potion-vial belt + teal scarf
  ctx.save();
  ctx.translate(torsoX, torsoY);
  ctx.rotate(torsoRot);

  // Coat & leather vest
  ctx.fillStyle = '#1e4e5f';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 2.0;
  ctx.beginPath();
  ctx.moveTo(-10, -35);
  ctx.lineTo(10, -35);
  ctx.lineTo(8, -10);
  ctx.lineTo(-8, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.roundRect(-7, -33, 14, 17, 2);
  ctx.fill();
  ctx.stroke();

  // Potion vials on belt (orange, cyan, green)
  for (const [vx, col] of [[-5, '#fb923c'], [0, '#38bdf8'], [5, '#4ade80']] as const) {
    ctx.fillStyle = col;
    ctx.fillRect(vx - 1.5, -17, 3, 5.5);
  }

  // Teal scarf
  ctx.fillStyle = '#0d9488';
  ctx.beginPath();
  ctx.roundRect(-7.5, -37.5, 15, 5.5, 2.5);
  ctx.fill();
  ctx.stroke();

  // Head: pointed elf ear, spiky cobalt-blue hair, brass aviator goggles
  ctx.save();
  ctx.translate(0, -38);
  ctx.rotate(headPitch);

  // Pointed elf ear
  ctx.fillStyle = '#fed7aa';
  ctx.beginPath();
  ctx.moveTo(-5, -6);
  ctx.lineTo(-11, -9);
  ctx.lineTo(-5, -3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Face
  ctx.fillStyle = '#fed7aa';
  ctx.beginPath();
  ctx.ellipse(0, -6, 6, 6.2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Eyes
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(-2.5, -6.5, 1.8, 1.8);
  ctx.fillRect(1.5, -6.5, 1.8, 1.8);

  // Spiky cobalt-blue hair
  ctx.fillStyle = '#1d4ed8';
  ctx.beginPath();
  ctx.moveTo(-6.5, -8);
  ctx.lineTo(-7, -14);
  ctx.lineTo(-2, -16);
  ctx.lineTo(1, -17.5);
  ctx.lineTo(6.5, -14);
  ctx.lineTo(6, -8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Brass aviator goggles on forehead
  for (const gx of [-2.4, 2.4]) {
    ctx.fillStyle = '#92400e';
    ctx.beginPath();
    ctx.arc(gx, -11.5, 2.4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(gx, -11.5, 1.3, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  ctx.restore();

  // Front arm & Boiler Staff
  const steamBoost = pose !== 'idle';
  if (pose === 'skill3') {
    drawArticulatedArm(ctx, torsoX + 10, torsoY - 31, torsoX + 15, torsoY - 23, torsoX + 16, torsoY - 15, 4.0, '#1e4e5f', '#b45309');
    ctx.save();
    ctx.translate(torsoX + 16, torsoY - 15);
    ctx.rotate(0.28);
    drawAlchemistBoilerStaff(ctx, time, true);
    ctx.restore();
  } else {
    drawArticulatedArm(ctx, torsoX + 10, torsoY - 31, torsoX + 13, torsoY - 22, torsoX + 12, torsoY - 15, 4.0, '#1e4e5f', '#92400e');
    ctx.save();
    ctx.translate(torsoX + 12, torsoY - 15);
    ctx.rotate(-0.08);
    drawAlchemistBoilerStaff(ctx, time, steamBoost);
    ctx.restore();
  }

  ctx.restore();
  return 69;
}
