import type { Vec2 } from '../types';

/**
 * Dynamic 2.5D Camera with Damped Harmonic Motion (Spring Physics) Screen Shake
 * and subtle Zoom Pulse around impact focal points.
 */
export class Camera {
  private shakeX = 0;
  private shakeY = 0;
  private shakeVelX = 0;
  private shakeVelY = 0;

  private zoom = 1;
  private zoomVel = 0;
  private focusPoint: Vec2 | null = null;

  private readonly width: number;
  private readonly height: number;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
  }

  /**
   * Adds an impulse to the spring-damper screen shake system.
   */
  addShake(intensity: number, zoomPulse = 0, focusPos?: Vec2): void {
    const angle = Math.random() * Math.PI * 2;
    const impulse = intensity * 26;
    this.shakeVelX += Math.cos(angle) * impulse;
    this.shakeVelY += Math.sin(angle) * impulse;
    // Slight immediate displacement so frame-0 impact feels instant
    this.shakeX += Math.cos(angle) * intensity * 0.45;
    this.shakeY += Math.sin(angle) * intensity * 0.45;

    if (zoomPulse > 0) {
      this.zoomVel += zoomPulse * 14;
      this.focusPoint = focusPos ? { ...focusPos } : { x: this.width / 2, y: this.height / 2 };
    }
  }

  /**
   * Advances damped harmonic motion in real-time seconds (independent of game speed / hit-stop).
   */
  update(realDt: number): void {
    const dt = Math.min(realDt, 0.05);

    // Damped Harmonic Oscillator for X/Y Shake (stiff snappy spring)
    const kShake = 420;
    const cShake = 22;
    const ax = -kShake * this.shakeX - cShake * this.shakeVelX;
    const ay = -kShake * this.shakeY - cShake * this.shakeVelY;
    this.shakeVelX += ax * dt;
    this.shakeVelY += ay * dt;
    this.shakeX += this.shakeVelX * dt;
    this.shakeY += this.shakeVelY * dt;

    if (Math.abs(this.shakeX) < 0.05 && Math.abs(this.shakeVelX) < 0.2) {
      this.shakeX = 0;
      this.shakeVelX = 0;
    }
    if (Math.abs(this.shakeY) < 0.05 && Math.abs(this.shakeVelY) < 0.2) {
      this.shakeY = 0;
      this.shakeVelY = 0;
    }

    // Damped Harmonic Oscillator for Zoom Pulse (target = 1.0)
    const kZoom = 180;
    const cZoom = 18;
    const zoomErr = this.zoom - 1;
    const az = -kZoom * zoomErr - cZoom * this.zoomVel;
    this.zoomVel += az * dt;
    this.zoom += this.zoomVel * dt;
    this.zoom = Math.max(0.985, Math.min(1.045, this.zoom));

    if (Math.abs(this.zoom - 1) < 0.0004 && Math.abs(this.zoomVel) < 0.002) {
      this.zoom = 1;
      this.zoomVel = 0;
      this.focusPoint = null;
    }
  }

  applyTransform(ctx: CanvasRenderingContext2D): void {
    const cx = this.focusPoint
      ? this.width * 0.5 + (this.focusPoint.x - this.width * 0.5) * 0.28
      : this.width * 0.5;
    const cy = this.focusPoint
      ? this.height * 0.5 + (this.focusPoint.y - this.height * 0.5) * 0.28
      : this.height * 0.5;

    ctx.translate(cx + this.shakeX, cy + this.shakeY);
    ctx.scale(this.zoom, this.zoom);
    ctx.translate(-cx, -cy);
  }
}
