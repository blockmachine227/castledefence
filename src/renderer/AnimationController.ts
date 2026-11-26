import type { GameState, Vec2 } from '../types';

export interface TowerAnimState {
  aimAngle: number;
  targetAngle: number;
  recoil: number; // 0..1+ backward kick
  recoilVel: number;
  muzzleFlashTimer: number;
  muzzlePos: Vec2 | null;
}

export interface UnitAnimState {
  prevX: number;
  prevY: number;
  facingLeft: boolean;
  walkPhase: number;
  isMoving: boolean;
  scaleX: number;
  scaleY: number;
  scaleVelX: number;
  scaleVelY: number;
  knockX: number;
  knockY: number;
  knockVelX: number;
  knockVelY: number;
  lungeX: number;
  lungeY: number;
  swingTimer: number;
  swingAngle: number;
  skillCastTimer: number;
  skillCastDuration: number;
  skillCastSlot: 0 | 1 | 2 | 3;
  passivePoseTimer: number;
  passivePoseDuration: number;
}

/**
 * Pure procedural animation physics controller (Sin/Cos bobbing, tilt, flip,
 * spring turret recoil, muzzle flash, melee lunges, hit knockback, and squash & stretch).
 * Completely decoupled from core simulation state.
 */
export class AnimationController {
  private readonly towers = new Map<string, TowerAnimState>();
  private readonly units = new Map<string, UnitAnimState>();

  getTowerAnim(towerId: string): TowerAnimState {
    let st = this.towers.get(towerId);
    if (!st) {
      st = {
        aimAngle: 0,
        targetAngle: 0,
        recoil: 0,
        recoilVel: 0,
        muzzleFlashTimer: 0,
        muzzlePos: null,
      };
      this.towers.set(towerId, st);
    }
    return st;
  }

  getUnitAnim(unitId: string, pos: Vec2): UnitAnimState {
    let st = this.units.get(unitId);
    if (!st) {
      st = {
        prevX: pos.x,
        prevY: pos.y,
        facingLeft: false,
        walkPhase: Math.random() * Math.PI * 2,
        isMoving: false,
        scaleX: 1,
        scaleY: 1,
        scaleVelX: 0,
        scaleVelY: 0,
        knockX: 0,
        knockY: 0,
        knockVelX: 0,
        knockVelY: 0,
        lungeX: 0,
        lungeY: 0,
        swingTimer: 0,
        swingAngle: 0,
        skillCastTimer: 0,
        skillCastDuration: 0.84,
        skillCastSlot: 0,
        passivePoseTimer: 0,
        passivePoseDuration: 0.62,
      };
      this.units.set(unitId, st);
    }
    return st;
  }

  onTowerFire(towerId: string, towerPos: Vec2, targetPos: Vec2, isHeavy: boolean): void {
    const st = this.getTowerAnim(towerId);
    const angle = Math.atan2(targetPos.y - towerPos.y, targetPos.x - towerPos.x);
    st.aimAngle = angle;
    st.targetAngle = angle;
    st.recoil = isHeavy ? 1.15 : 0.72;
    st.recoilVel = isHeavy ? 2.5 : 1.2;
    st.muzzleFlashTimer = isHeavy ? 0.14 : 0.08;
    const muzzleDist = isHeavy ? 20 : 16;
    st.muzzlePos = {
      x: towerPos.x + Math.cos(angle) * muzzleDist,
      y: towerPos.y - 14 + Math.sin(angle) * muzzleDist,
    };
  }

  onMeleeAttack(attackerId: string, attackerPos: Vec2, targetPos: Vec2, isBoss = false): void {
    const st = this.getUnitAnim(attackerId, attackerPos);
    const dx = targetPos.x - attackerPos.x;
    const dy = targetPos.y - attackerPos.y;
    const len = Math.hypot(dx, dy) || 1;
    st.facingLeft = dx < -1;
    st.lungeX = (dx / len) * (isBoss ? 14 : 12);
    st.lungeY = (dy / len) * (isBoss ? 9 : 11);
    st.swingTimer = isBoss ? 0.48 : attackerId === 'hero' ? 0.28 : 0.22;
    st.swingAngle = Math.atan2(dy, dx);
    // Energetic stretch during attack lunge (weightier & grounded for giant bosses)
    st.scaleX = isBoss ? 1.12 : 1.24;
    st.scaleY = isBoss ? 0.92 : 0.84;
  }

  onRangedAttack(attackerId: string, attackerPos: Vec2, targetPos: Vec2): void {
    const st = this.getUnitAnim(attackerId, attackerPos);
    const dx = targetPos.x - attackerPos.x;
    const dy = targetPos.y - attackerPos.y;
    const len = Math.hypot(dx, dy) || 1;
    st.facingLeft = dx < -1;
    // Crisp recoil kick backward from bow/staff release
    st.lungeX = -(dx / len) * 6;
    st.lungeY = -(dy / len) * 4.5;
    st.swingTimer = attackerId === 'hero' ? 0.30 : 0.24;
    st.swingAngle = Math.atan2(dy, dx);
    st.scaleX = 1.18;
    st.scaleY = 0.88;
  }

  onHeroSkillCast(heroPos: Vec2, targetPos: Vec2 | undefined, slot: 1 | 2 | 3): void {
    const st = this.getUnitAnim('hero', heroPos);
    if (targetPos) {
      const dx = targetPos.x - heroPos.x;
      const dy = targetPos.y - heroPos.y;
      const len = Math.hypot(dx, dy) || 1;
      if (Math.abs(dx) > 2) {
        st.facingLeft = dx < 0;
      }
      st.lungeX = (dx / len) * 8;
      st.lungeY = (dy / len) * 6;
    }
    const dur = slot === 3 ? 1.04 : 0.84;
    st.skillCastDuration = dur;
    st.skillCastTimer = dur;
    st.skillCastSlot = slot;
    st.scaleX = 1.24;
    st.scaleY = 1.16;
    st.scaleVelX = 1.2;
    st.scaleVelY = 1.0;
  }

  onHeroPassiveProc(heroPos: Vec2, targetPos?: Vec2, duration = 0.62): void {
    const st = this.getUnitAnim('hero', heroPos);
    if (targetPos) {
      const dx = targetPos.x - heroPos.x;
      if (Math.abs(dx) > 2) {
        st.facingLeft = dx < 0;
      }
    }
    st.passivePoseDuration = duration;
    st.passivePoseTimer = Math.max(st.passivePoseTimer, duration);
  }

  onEnemyHit(enemyId: string, enemyPos: Vec2, fromPos: Vec2, isCrit: boolean): void {
    const st = this.getUnitAnim(enemyId, enemyPos);
    const dx = enemyPos.x - fromPos.x;
    const dy = enemyPos.y - fromPos.y;
    const len = Math.hypot(dx, dy) || 1;
    const force = isCrit ? 11.5 : 5.5;
    st.knockX += (dx / len) * force * 0.55;
    st.knockY += (dy / len) * force * 0.55;
    st.knockVelX += (dx / len) * force * 16;
    st.knockVelY += (dy / len) * force * 16;

    // Elastic Squash & Stretch (widens horizontally, compresses vertically, then rebounds!)
    st.scaleX = isCrit ? 1.42 : 1.26;
    st.scaleY = isCrit ? 0.66 : 0.78;
    st.scaleVelX = isCrit ? 2.2 : 1.0;
    st.scaleVelY = isCrit ? -2.2 : -1.0;
  }

  update(state: GameState, dt: number): void {
    const clampedDt = Math.min(dt, 0.05);
    const activeTowerIds = new Set<string>();
    const activeUnitIds = new Set<string>();

    // Update Tower turret tracking & spring recoil
    for (const tower of state.towers) {
      activeTowerIds.add(tower.id);
      const st = this.getTowerAnim(tower.id);

      if (tower.targetEnemyId) {
        const target = state.enemies.find((e) => e.id === tower.targetEnemyId && e.hp > 0);
        if (target) {
          st.targetAngle = Math.atan2(
            target.position.y - tower.position.y,
            target.position.x - tower.position.x,
          );
        }
      }

      // Smooth angular lerp toward target
      let diff = st.targetAngle - st.aimAngle;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      st.aimAngle += diff * Math.min(1, clampedDt * 14);

      // Spring-damper return for barrel recoil
      const aRecoil = -240 * st.recoil - 18 * st.recoilVel;
      st.recoilVel += aRecoil * clampedDt;
      st.recoil += st.recoilVel * clampedDt;
      if (Math.abs(st.recoil) < 0.005 && Math.abs(st.recoilVel) < 0.02) {
        st.recoil = 0;
        st.recoilVel = 0;
      }

      st.muzzleFlashTimer = Math.max(0, st.muzzleFlashTimer - clampedDt);
    }

    // Update Hero
    if (state.hero && state.hero.isAlive) {
      activeUnitIds.add('hero');
      this.stepUnit('hero', state.hero.position, clampedDt, 11);
    }

    // Update Soldiers / Mercenaries / Golem
    for (const s of state.soldiers) {
      if (!s.isAlive) continue;
      activeUnitIds.add(s.id);
      this.stepUnit(s.id, s.position, clampedDt, 10);
    }

    // Update Enemies
    for (const e of state.enemies) {
      if (e.hp <= 0) continue;
      activeUnitIds.add(e.id);
      const isFrozen = e.statusEffects.some((ef) => ef.type === 'freeze' || ef.type === 'stun');
      this.stepUnit(e.id, e.position, clampedDt, e.isFlying ? 15 : 9.5, isFrozen);
    }

    // Garbage-collect stale entries
    for (const id of this.towers.keys()) {
      if (!activeTowerIds.has(id)) this.towers.delete(id);
    }
    for (const id of this.units.keys()) {
      if (!activeUnitIds.has(id)) this.units.delete(id);
    }
  }

  private stepUnit(
    id: string,
    pos: Vec2,
    dt: number,
    walkFreq: number,
    frozen = false,
  ): void {
    const st = this.getUnitAnim(id, pos);
    const dx = pos.x - st.prevX;
    const dy = pos.y - st.prevY;
    const moved = Math.hypot(dx, dy);

    st.isMoving = moved > 0.15 && !frozen;
    if (Math.abs(dx) > 0.12) {
      st.facingLeft = dx < 0;
    }

    if (!frozen) {
      st.walkPhase += dt * (st.isMoving ? walkFreq : 3.2);
    }

    st.prevX = pos.x;
    st.prevY = pos.y;

    // Spring-damper Squash & Stretch back to (1, 1)
    const kScale = 260;
    const cScale = 16;
    const axS = -kScale * (st.scaleX - 1) - cScale * st.scaleVelX;
    const ayS = -kScale * (st.scaleY - 1) - cScale * st.scaleVelY;
    st.scaleVelX += axS * dt;
    st.scaleVelY += ayS * dt;
    st.scaleX = Math.max(0.55, Math.min(1.6, st.scaleX + st.scaleVelX * dt));
    st.scaleY = Math.max(0.55, Math.min(1.6, st.scaleY + st.scaleVelY * dt));

    // Spring-damper Knockback back to (0, 0)
    const kKnock = 220;
    const cKnock = 20;
    st.knockVelX += (-kKnock * st.knockX - cKnock * st.knockVelX) * dt;
    st.knockVelY += (-kKnock * st.knockY - cKnock * st.knockVelY) * dt;
    st.knockX += st.knockVelX * dt;
    st.knockY += st.knockVelY * dt;

    // Exponential decay on melee lunge, swing arc & skill cast pose
    const lungeDecay = Math.exp(-16 * dt);
    st.lungeX *= lungeDecay;
    st.lungeY *= lungeDecay;
    st.swingTimer = Math.max(0, st.swingTimer - dt);
    st.skillCastTimer = Math.max(0, st.skillCastTimer - dt);
    st.passivePoseTimer = Math.max(0, st.passivePoseTimer - dt);
    if (st.skillCastTimer <= 0) {
      st.skillCastSlot = 0;
    }
  }
}
