import * as THREE from 'three';

export interface AtlasUvRect {
  u0: number;
  v0: number;
  uw: number;
  vh: number;
  /** Logical world width & height covered by this atlas slot */
  worldSize: number;
  /** Logical baseline Y ratio from bottom of card (0 = very bottom of cell) */
  footBiasRatio: number;
}

const ATLAS_SIZE = 2048;
const LARGE_CELL = 256;
const LARGE_COLS = 8;
const LARGE_ROWS = 2; // 16 slots -> y = 0..512
const STD_CELL = 128;
const STD_COLS = 16;
const STD_ROWS = 12; // 192 slots -> y = 512..2048

export const MAX_LARGE_SLOTS = LARGE_COLS * LARGE_ROWS;
export const MAX_STD_SLOTS = STD_COLS * STD_ROWS;
export const MAX_TOTAL_ATLAS_SLOTS = MAX_LARGE_SLOTS + MAX_STD_SLOTS;

/**
 * Dynamic 2048x2048 offscreen CanvasTexture atlas packing articulated 2D hero,
 * boss, enemy, and soldier rigs every frame so Three.js draws all of them in a
 * single instanced draw call + a single real-time silhouette shadow pass.
 */
export class DynamicUnitAtlas {
  readonly canvas: HTMLCanvasElement;
  readonly ctx: CanvasRenderingContext2D;
  readonly texture: THREE.CanvasTexture;

  private largeCursor = 0;
  private stdCursor = 0;
  private prevLargeCount = 0;
  private prevStdCount = 0;
  private dirty = false;

  constructor() {
    this.canvas = document.createElement('canvas');
    this.canvas.width = ATLAS_SIZE;
    this.canvas.height = ATLAS_SIZE;
    const ctx = this.canvas.getContext('2d');
    if (!ctx) {
      throw new Error('2D context unavailable for DynamicUnitAtlas');
    }
    this.ctx = ctx;

    this.texture = new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.minFilter = THREE.LinearFilter;
    this.texture.magFilter = THREE.LinearFilter;
    this.texture.generateMipmaps = false;
    this.texture.flipY = true;
    this.texture.wrapS = THREE.ClampToEdgeWrapping;
    this.texture.wrapT = THREE.ClampToEdgeWrapping;
  }

  beginFrame(): void {
    // Clear only the rows dirtied in the previous frame for M1 thermal efficiency
    if (this.prevLargeCount > 0) {
      const usedRows = Math.ceil(this.prevLargeCount / LARGE_COLS);
      this.ctx.clearRect(0, 0, ATLAS_SIZE, Math.min(LARGE_ROWS, usedRows) * LARGE_CELL);
    }
    if (this.prevStdCount > 0) {
      const usedRows = Math.ceil(this.prevStdCount / STD_COLS);
      this.ctx.clearRect(
        0,
        LARGE_ROWS * LARGE_CELL,
        ATLAS_SIZE,
        Math.min(STD_ROWS, usedRows) * STD_CELL,
      );
    }
    this.largeCursor = 0;
    this.stdCursor = 0;
    this.dirty = false;
  }

  /**
   * Allocates a slot (256x256 large or 128x128 standard), clips strictly inside
   * a 2px safety margin so neighbors can never bleed, invokes drawFn with the
   * unit's baseline anchor (originX, originY), and returns flipY=true UVs.
   */
  allocateSlot(
    isLarge: boolean,
    worldSize: number,
    footBiasRatio: number,
    drawFn: (ctx: CanvasRenderingContext2D, originX: number, originY: number, scale: number) => void,
  ): AtlasUvRect | null {
    let sx = 0;
    let sy = 0;
    let cell = STD_CELL;

    if (isLarge && this.largeCursor < MAX_LARGE_SLOTS) {
      const idx = this.largeCursor++;
      cell = LARGE_CELL;
      sx = (idx % LARGE_COLS) * LARGE_CELL;
      sy = Math.floor(idx / LARGE_COLS) * LARGE_CELL;
    } else if (!isLarge && this.stdCursor < MAX_STD_SLOTS) {
      const idx = this.stdCursor++;
      cell = STD_CELL;
      sx = (idx % STD_COLS) * STD_CELL;
      sy = LARGE_ROWS * LARGE_CELL + Math.floor(idx / STD_COLS) * STD_CELL;
    } else if (this.stdCursor < MAX_STD_SLOTS) {
      const idx = this.stdCursor++;
      cell = STD_CELL;
      sx = (idx % STD_COLS) * STD_CELL;
      sy = LARGE_ROWS * LARGE_CELL + Math.floor(idx / STD_COLS) * STD_CELL;
    } else {
      return null;
    }

    const pad = 2;
    const scale = (cell - 8) / worldSize;
    const originX = sx + cell * 0.5;
    const originY = sy + cell * (1 - footBiasRatio);

    this.ctx.save();
    this.ctx.beginPath();
    this.ctx.rect(sx + pad, sy + pad, cell - pad * 2, cell - pad * 2);
    this.ctx.clip();
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = 'high';
    drawFn(this.ctx, originX, originY, scale);
    this.ctx.restore();

    this.dirty = true;

    // Three.js CanvasTexture flipY = true => v=1 is canvas y=0, v=0 is canvas y=ATLAS_SIZE
    return {
      u0: sx / ATLAS_SIZE,
      v0: 1 - (sy + cell) / ATLAS_SIZE,
      uw: cell / ATLAS_SIZE,
      vh: cell / ATLAS_SIZE,
      worldSize,
      footBiasRatio,
    };
  }

  endFrame(): void {
    this.prevLargeCount = this.largeCursor;
    this.prevStdCount = this.stdCursor;
    if (this.dirty) {
      this.texture.needsUpdate = true;
    }
  }

  dispose(): void {
    this.texture.dispose();
  }
}
