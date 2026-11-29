import type { EnemyInstance } from '../types';
import type { UnitAnimState } from './AnimationController';

const INK = '#151218';

function clamp01(v: number): number {
  return Math.max(0, Math.min(1, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Draws a 2-segment articulated wolf leg (thigh/shoulder -> shin/forearm -> clawed paw)
 * with armored shin guard on the foreground legs.
 */
function drawWolfLeg(
  ctx: CanvasRenderingContext2D,
  hipX: number,
  hipY: number,
  upperLen: number,
  lowerLen: number,
  upperAng: number,
  lowerAng: number,
  furDark: string,
  furLight: string,
  armorTone: string,
  isForeground: boolean,
  hasKneeArmor: boolean,
): void {
  const kneeX = hipX + Math.sin(upperAng) * upperLen;
  const kneeY = hipY + Math.cos(upperAng) * upperLen;
  const pawX = kneeX + Math.sin(lowerAng) * lowerLen;
  const pawY = kneeY + Math.cos(lowerAng) * lowerLen;

  ctx.save();
  if (!isForeground) {
    ctx.globalAlpha *= 0.88;
  }

  // Upper limb
  ctx.lineCap = 'round';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 8.4;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(kneeX, kneeY);
  ctx.stroke();

  ctx.strokeStyle = isForeground ? furLight : furDark;
  ctx.lineWidth = 5.6;
  ctx.beginPath();
  ctx.moveTo(hipX, hipY);
  ctx.lineTo(kneeX, kneeY);
  ctx.stroke();

  // Lower limb
  ctx.strokeStyle = INK;
  ctx.lineWidth = 6.6;
  ctx.beginPath();
  ctx.moveTo(kneeX, kneeY);
  ctx.lineTo(pawX, pawY);
  ctx.stroke();

  ctx.strokeStyle = isForeground ? furLight : furDark;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(kneeX, kneeY);
  ctx.lineTo(pawX, pawY);
  ctx.stroke();

  // Optional armored greave on foreground legs
  if (hasKneeArmor && isForeground) {
    ctx.save();
    ctx.translate(kneeX, kneeY);
    ctx.rotate(-upperAng * 0.5);
    ctx.fillStyle = armorTone;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(-3.2, -3);
    ctx.lineTo(3.8, -1.5);
    ctx.lineTo(2.4, 5.5);
    ctx.lineTo(-2.8, 4.5);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  // Clawed paw
  ctx.save();
  ctx.translate(pawX, pawY);
  ctx.fillStyle = isForeground ? '#334155' : '#1e293b';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.ellipse(2.2, 0.5, 4.8, 2.7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Twin claws
  ctx.fillStyle = '#e2e8f0';
  ctx.beginPath();
  ctx.moveTo(5.6, -0.5);
  ctx.lineTo(8.8, 1.2);
  ctx.lineTo(5.2, 2.0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  ctx.restore();
}

/**
 * Multi-part articulated Wolf Dark Knight renderer.
 * Features synchronized 4-legged wolf gallop kinematics, rider saddle bounce,
 * flowing crimson cape, and a coordinated Bite + Greatsword Cleave attack combo.
 */
export function drawWolfKnightRig(
  ctx: CanvasRenderingContext2D,
  enemy: EnemyInstance,
  anim: UnitAnimState,
  time: number,
  flash: boolean,
  isFrozen: boolean,
  immobile: boolean,
): void {
  const isGalloping = !immobile && !enemy.blockedById && enemy.bossSkillWindup <= 0;
  const activeSwing = Math.max(anim.swingTimer, enemy.attackSwingTimer);
  const isAttacking = activeSwing > 0;
  const swingDuration = 0.26;
  const atkP = isAttacking ? clamp01(1 - activeSwing / swingDuration) : 0;

  // Color palette (supports Hit Flash & Frozen tint)
  const wolfFurDark = flash ? '#ffffff' : isFrozen ? '#38bdf8' : '#1f2937';
  const wolfFurMid = flash ? '#ffffff' : isFrozen ? '#7dd3fc' : '#374151';
  const wolfFurLight = flash ? '#ffffff' : isFrozen ? '#bae6fd' : '#4b5563';
  const armorDark = flash ? '#ffffff' : isFrozen ? '#0284c7' : '#1e293b';
  const armorMid = flash ? '#ffffff' : isFrozen ? '#38bdf8' : '#475569';
  const armorTrim = flash ? '#ffffff' : isFrozen ? '#e0f2fe' : '#94a3b8';
  const capeColor = flash ? '#ffffff' : isFrozen ? '#0369a1' : '#991b1b';
  const capeHighlight = flash ? '#ffffff' : isFrozen ? '#38bdf8' : '#dc2626';
  const crimsonGlow = flash ? '#ffffff' : isFrozen ? '#7dd3fc' : '#ef4444';

  // ==================== 1. KINEMATIC POSE CALCULATION ====================
  const gallopPhase = anim.walkPhase * 1.7;
  const idleBreath = Math.sin(time * 3.4);

  let bodyDx = 0;
  let bodyDy = idleBreath * 0.9;
  let bodyPitch = 0;
  let spineStretch = 1;

  // Leg angles (radians from straight down; + = forward, - = backward)
  let backFarUpper = -0.25;
  let backFarLower = -0.05;
  let backNearUpper = -0.1;
  let backNearLower = 0.1;
  let frontFarUpper = 0.22;
  let frontFarLower = 0.1;
  let frontNearUpper = 0.35;
  let frontNearLower = 0.2;

  let jawOpen = 0.08 + Math.max(0, idleBreath) * 0.06;
  let headPitch = 0;
  let tailRot = Math.sin(time * 4.2) * 0.15;

  // Rider joint offsets
  let riderDy = idleBreath * 1.1;
  let riderLean = 0.06;
  let swordShoulderRot = -0.35 + Math.sin(time * 2.5) * 0.05;
  let shieldRot = 0.1;
  let capeWave = Math.sin(time * 4.8) * 0.12;

  if (isAttacking) {
    // 3-phase Attack Combo:
    // 0.00..0.30: Crouch windup + jaw open wide + sword raised high behind head
    // 0.30..0.72: Explosive lunge + wolf jaw snap + greatsword downward cleave
    // 0.72..1.00: Elastic follow-through recovery
    if (atkP < 0.3) {
      const k = atkP / 0.3;
      const e = Math.sin(k * Math.PI * 0.5);
      bodyDx = -8 * e;
      bodyDy = 3.5 * e;
      bodyPitch = -0.18 * e; // rearing back slightly
      spineStretch = 1 - 0.05 * e;
      backFarUpper = lerp(-0.25, -0.65, e);
      backNearUpper = lerp(-0.1, -0.5, e);
      frontFarUpper = lerp(0.22, 0.75, e);
      frontFarLower = lerp(0.1, -0.35, e);
      frontNearUpper = lerp(0.35, 0.9, e);
      frontNearLower = lerp(0.2, -0.45, e);
      jawOpen = lerp(0.1, 0.72, e);
      headPitch = -0.22 * e;
      tailRot = -0.4 * e;

      riderDy = 2.5 * e;
      riderLean = lerp(0.06, -0.32, e);
      swordShoulderRot = lerp(-0.35, -2.15, e); // raised high behind head!
      shieldRot = lerp(0.1, -0.25, e);
      capeWave = -0.45 * e;
    } else if (atkP < 0.72) {
      const k = (atkP - 0.3) / 0.42;
      const e = Math.sin(k * Math.PI * 0.5);
      bodyDx = lerp(-8, 15, e);
      bodyDy = lerp(3.5, -2.5, Math.sin(k * Math.PI));
      bodyPitch = lerp(-0.18, 0.22, e);
      spineStretch = lerp(0.95, 1.09, e);
      backFarUpper = lerp(-0.65, -0.95, e);
      backNearUpper = lerp(-0.5, -0.8, e);
      frontFarUpper = lerp(0.75, 0.15, e);
      frontFarLower = lerp(-0.35, 0.25, e);
      frontNearUpper = lerp(0.9, 0.25, e);
      frontNearLower = lerp(-0.45, 0.3, e);
      // Jaw snaps shut at strike peak!
      jawOpen = lerp(0.72, 0.04, clamp01(k * 1.4));
      headPitch = lerp(-0.22, 0.18, e);
      tailRot = lerp(-0.4, 0.35, e);

      riderDy = lerp(2.5, -1.5, e);
      riderLean = lerp(-0.32, 0.48, e);
      swordShoulderRot = lerp(-2.15, 0.85, e); // fierce diagonal cleave!
      shieldRot = lerp(-0.25, 0.38, e);
      capeWave = lerp(-0.45, 0.55, e);
    } else {
      const k = (atkP - 0.72) / 0.28;
      bodyDx = lerp(15, 0, k);
      bodyDy = lerp(-0.5, 0, k);
      bodyPitch = lerp(0.22, 0, k);
      spineStretch = lerp(1.09, 1, k);
      backFarUpper = lerp(-0.95, -0.25, k);
      backNearUpper = lerp(-0.8, -0.1, k);
      frontFarUpper = lerp(0.15, 0.22, k);
      frontNearUpper = lerp(0.25, 0.35, k);
      jawOpen = 0.08;
      headPitch = lerp(0.18, 0, k);
      tailRot = lerp(0.35, 0, k);

      riderDy = lerp(-1.5, 0, k);
      riderLean = lerp(0.48, 0.06, k);
      swordShoulderRot = lerp(0.85, -0.35, k);
      shieldRot = lerp(0.38, 0.1, k);
      capeWave = lerp(0.55, 0, k);
    }
  } else if (isGalloping) {
    // 4-legged gallop cycle: front pair and hind pair oscillate with ~150 deg phase offset
    const f1 = Math.sin(gallopPhase);
    const f2 = Math.sin(gallopPhase + 0.55);
    const b1 = Math.sin(gallopPhase + Math.PI * 0.88);
    const b2 = Math.sin(gallopPhase + Math.PI * 0.88 + 0.52);

    frontNearUpper = 0.22 + f1 * 0.72;
    frontNearLower = frontNearUpper - (f1 > 0 ? 0.35 : 0.75 * (1 - Math.abs(f1)));
    frontFarUpper = 0.18 + f2 * 0.68;
    frontFarLower = frontFarUpper - (f2 > 0 ? 0.32 : 0.7 * (1 - Math.abs(f2)));

    backNearUpper = -0.18 + b1 * 0.68;
    backNearLower = backNearUpper + (b1 < 0 ? 0.25 : 0.65);
    backFarUpper = -0.22 + b2 * 0.65;
    backFarLower = backFarUpper + (b2 < 0 ? 0.25 : 0.6);

    bodyDy = -Math.abs(Math.sin(gallopPhase)) * 5.2;
    bodyPitch = Math.cos(gallopPhase) * 0.13;
    spineStretch = 1 + Math.sin(gallopPhase * 2) * 0.06;
    headPitch = -bodyPitch * 0.55 + Math.sin(gallopPhase) * 0.05;
    jawOpen = 0.16 + Math.max(0, Math.sin(gallopPhase)) * 0.14;
    tailRot = Math.sin(gallopPhase - 0.6) * 0.28;

    // Rider bounces slightly out of phase on saddle
    const riderBounce = Math.sin(gallopPhase - 0.55);
    riderDy = -Math.abs(riderBounce) * 2.2;
    riderLean = 0.16 + riderBounce * 0.09;
    swordShoulderRot = -0.55 + Math.sin(gallopPhase - 0.3) * 0.14;
    shieldRot = 0.12 + Math.cos(gallopPhase) * 0.08;
    capeWave = 0.28 + Math.sin(gallopPhase * 1.5 - 0.8) * 0.24;
  }

  ctx.save();
  ctx.translate(bodyDx, bodyDy + 4);

  // Ground gallop dust puffs behind paws
  if (isGalloping && !isAttacking && !flash) {
    for (let d = 0; d < 3; d++) {
      const dp = (gallopPhase * 0.45 + d * 0.33) % 1;
      ctx.fillStyle = `rgba(190, 170, 140, ${(1 - dp) * 0.42})`;
      ctx.beginPath();
      ctx.arc(-20 - dp * 22, 12 - dp * 8, 2.8 + dp * 3.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.save();
  ctx.rotate(bodyPitch);
  ctx.scale(spineStretch, 2 - spineStretch * 0.99);

  // ==================== 2. FAR-SIDE WOLF LEGS ====================
  drawWolfLeg(
    ctx,
    -16,
    -6,
    10,
    9.5,
    backFarUpper,
    backFarLower,
    wolfFurDark,
    wolfFurMid,
    armorDark,
    false,
    false,
  );
  drawWolfLeg(
    ctx,
    14,
    -6,
    10,
    9.5,
    frontFarUpper,
    frontFarLower,
    wolfFurDark,
    wolfFurMid,
    armorDark,
    false,
    false,
  );

  // ==================== 3. BUSHY WOLF TAIL ====================
  ctx.save();
  ctx.translate(-22, -13);
  ctx.rotate(tailRot);
  ctx.fillStyle = wolfFurDark;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-12, -6, -21, -1);
  ctx.quadraticCurveTo(-14, 7, 0, 4.5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // ==================== 4. RIDER FLOWING CRIMSON CAPE (BEHIND TORSO) ====================
  ctx.save();
  ctx.translate(-5, -24 + riderDy);
  ctx.rotate(riderLean * 0.5 + capeWave);
  ctx.fillStyle = capeColor;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(-15, 5, -27, 17);
  ctx.lineTo(-22, 24);
  ctx.quadraticCurveTo(-10, 16, 4, 12);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Cape highlight fold
  ctx.strokeStyle = capeHighlight;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-2, 4);
  ctx.quadraticCurveTo(-13, 9, -22, 18);
  ctx.stroke();
  ctx.restore();

  // ==================== 5. DIRE WOLF TORSO & ARMOR ====================
  // Muscular torso
  ctx.fillStyle = wolfFurMid;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.9;
  ctx.beginPath();
  ctx.ellipse(-1, -11, 22.5, 11.5, -0.04, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Lighter fur underbelly & mane chest
  ctx.fillStyle = wolfFurLight;
  ctx.beginPath();
  ctx.ellipse(9, -11, 11.5, 9.5, 0.15, 0, Math.PI * 2);
  ctx.fill();

  // Spiked Steel Collar / Chest Plate on Wolf
  ctx.fillStyle = armorMid;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(10, -21);
  ctx.lineTo(20, -15);
  ctx.lineTo(18, -3);
  ctx.lineTo(8, -5);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // War Saddle
  ctx.fillStyle = '#451a03';
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(-10, -23, 17, 9, 3);
  ctx.fill();
  ctx.stroke();

  // ==================== 6. DIRE WOLF HEAD & ARTICULATED JAW ====================
  ctx.save();
  ctx.translate(18, -16);
  ctx.rotate(headPitch);

  // Lower jaw (animated bite!)
  ctx.save();
  ctx.translate(2, 3);
  ctx.rotate(jawOpen);
  ctx.fillStyle = wolfFurDark;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-2, -1);
  ctx.lineTo(14, 1);
  ctx.lineTo(12, 4.8);
  ctx.lineTo(-2, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Lower fangs
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(8, 0.5);
  ctx.lineTo(9.8, -2.8);
  ctx.lineTo(11.2, 0.8);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Upper skull & snout
  ctx.fillStyle = wolfFurMid;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-6, -8);
  ctx.lineTo(6, -9);
  ctx.lineTo(18, -2);
  ctx.lineTo(16, 3.2);
  ctx.lineTo(-4, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Upper fangs
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(11.5, 3);
  ctx.lineTo(13.2, 6.8);
  ctx.lineTo(14.8, 3);
  ctx.closePath();
  ctx.fill();

  // Wolf brow armor plate
  ctx.fillStyle = armorMid;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.beginPath();
  ctx.moveTo(-2, -9.5);
  ctx.lineTo(9, -7);
  ctx.lineTo(5, -2.5);
  ctx.lineTo(-4, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Sharp wolf ears
  ctx.fillStyle = wolfFurDark;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(-4, -8);
  ctx.lineTo(-9, -18);
  ctx.lineTo(1, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing crimson wolf eye
  ctx.fillStyle = crimsonGlow;
  ctx.beginPath();
  ctx.ellipse(6.5, -3.5, 2.3, 1.3, -0.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore(); // end wolf head

  // ==================== 7. NEAR-SIDE WOLF LEGS (FOREGROUND) ====================
  drawWolfLeg(
    ctx,
    -13,
    -5,
    10.5,
    10,
    backNearUpper,
    backNearLower,
    wolfFurMid,
    wolfFurLight,
    armorMid,
    true,
    true,
  );
  drawWolfLeg(
    ctx,
    12,
    -5,
    10.5,
    10,
    frontNearUpper,
    frontNearLower,
    wolfFurMid,
    wolfFurLight,
    armorMid,
    true,
    true,
  );

  // ==================== 8. DARK KNIGHT RIDER ====================
  ctx.save();
  ctx.translate(-2, -20 + riderDy);
  ctx.rotate(riderLean);

  // Rider armored leg gripping saddle
  ctx.fillStyle = armorDark;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-2, -2);
  ctx.lineTo(5, 0);
  ctx.lineTo(4, 12);
  ctx.lineTo(-3, 10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Rider Torso (Dark Plate Cuirass)
  ctx.fillStyle = armorMid;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(-7, -17);
  ctx.lineTo(8, -17);
  ctx.lineTo(6, 0);
  ctx.lineTo(-6, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crimson chest rune sigil
  ctx.strokeStyle = crimsonGlow;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -13);
  ctx.lineTo(0, -4);
  ctx.moveTo(-3.5, -9.5);
  ctx.lineTo(3.5, -9.5);
  ctx.stroke();

  // Spiked Pauldron (Shoulder Guard)
  ctx.fillStyle = armorDark;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-10, -16);
  ctx.lineTo(2, -21);
  ctx.lineTo(7, -14);
  ctx.lineTo(-6, -10);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Horned Dread Helm
  ctx.save();
  ctx.translate(1, -23);
  ctx.fillStyle = armorDark;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.7;
  ctx.beginPath();
  ctx.arc(0, 0, 6.8, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Twin curved dread horns
  ctx.fillStyle = armorTrim;
  ctx.beginPath();
  ctx.moveTo(-3, -5);
  ctx.quadraticCurveTo(-9, -13, -12, -11);
  ctx.quadraticCurveTo(-7, -7, -1, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(3, -5);
  ctx.quadraticCurveTo(9, -13, 12, -10);
  ctx.quadraticCurveTo(7, -7, 2, -4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Glowing visor slit
  ctx.fillStyle = crimsonGlow;
  ctx.fillRect(1.2, -1.5, 4.6, 2.0);
  ctx.restore(); // end helm

  // Shield Arm (Left / Front-side guard)
  ctx.save();
  ctx.translate(6, -12);
  ctx.rotate(shieldRot);
  ctx.fillStyle = armorDark;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(0, -7);
  ctx.lineTo(6, -5);
  ctx.lineTo(5, 7);
  ctx.lineTo(-1, 9);
  ctx.lineTo(-3, 1);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  // Shield metallic rim
  ctx.strokeStyle = armorTrim;
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.restore();

  // Sword Arm + Runeblade Greatsword
  ctx.save();
  ctx.translate(-3, -13);
  ctx.rotate(swordShoulderRot);

  // Forearm
  ctx.strokeStyle = INK;
  ctx.lineWidth = 5.8;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(9, -4);
  ctx.stroke();
  ctx.strokeStyle = armorMid;
  ctx.lineWidth = 3.6;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(9, -4);
  ctx.stroke();

  // Greatsword at hand (9, -4)
  ctx.translate(9, -4);
  ctx.rotate(-0.45);
  // Crossguard
  ctx.fillStyle = armorTrim;
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.3;
  ctx.fillRect(-1.5, -5.5, 3, 11);
  ctx.strokeRect(-1.5, -5.5, 3, 11);

  // Broad Runeblade
  ctx.fillStyle = flash ? '#ffffff' : isFrozen ? '#bae6fd' : '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(1.5, -3);
  ctx.lineTo(25, -2);
  ctx.lineTo(31, 0);
  ctx.lineTo(25, 2.5);
  ctx.lineTo(1.5, 3);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crimson rune fuller along blade center
  ctx.strokeStyle = crimsonGlow;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(4, 0);
  ctx.lineTo(22, 0);
  ctx.stroke();

  ctx.restore(); // end sword arm
  ctx.restore(); // end rider

  ctx.restore(); // end bodyPitch + spineStretch

  // ==================== 9. ATTACK SLASH & WOLF BITE VFX ====================
  if (isAttacking && atkP >= 0.28 && atkP <= 0.94) {
    const sp = (atkP - 0.28) / 0.66;
    const alpha = Math.max(0, 1 - sp * 0.85);
    ctx.save();
    // Greatsword Crimson + Steel Cleave Arc
    ctx.strokeStyle = `rgba(220, 38, 38, ${alpha * 0.92})`;
    ctx.lineWidth = 6.2 * (1 - sp * 0.35);
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(16, -18, 30, -Math.PI * 0.6, Math.PI * 0.38);
    ctx.stroke();

    ctx.strokeStyle = `rgba(248, 250, 252, ${alpha})`;
    ctx.lineWidth = 2.4 * (1 - sp * 0.3);
    ctx.beginPath();
    ctx.arc(18, -18, 28, -Math.PI * 0.48, Math.PI * 0.3);
    ctx.stroke();

    // Wolf Fang Bite Snap Spark
    if (sp < 0.55) {
      const bAlpha = (1 - sp / 0.55) * 0.9;
      ctx.strokeStyle = `rgba(254, 202, 202, ${bAlpha})`;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(26, -16);
      ctx.lineTo(34, -10);
      ctx.moveTo(26, -6);
      ctx.lineTo(34, -12);
      ctx.stroke();
    }
    ctx.restore();
  }

  ctx.restore();
}
