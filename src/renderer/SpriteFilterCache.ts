export type SpriteFilterMode = 'normal' | 'hit' | 'freeze';

const hitCache = new WeakMap<HTMLImageElement, HTMLCanvasElement>();
const freezeCache = new WeakMap<HTMLImageElement, HTMLCanvasElement>();

function bakeFilteredCanvas(
  img: HTMLImageElement,
  filterStr: string,
): HTMLCanvasElement | HTMLImageElement {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (w <= 0 || h <= 0) return img;

  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const octx = off.getContext('2d');
  if (!octx) return img;

  octx.filter = filterStr;
  octx.drawImage(img, 0, 0, w, h);
  return off;
}

/**
 * Returns a pre-baked offscreen canvas for 'hit' (brightness 2.2) or 'freeze'
 * (hue-rotate 155deg) states, eliminating per-frame `ctx.filter` passes while
 * keeping the exact same visual output.
 */
export function getFilteredSprite(
  img: HTMLImageElement,
  mode: SpriteFilterMode,
): HTMLImageElement | HTMLCanvasElement {
  if (mode === 'normal') return img;

  const cache = mode === 'hit' ? hitCache : freezeCache;
  const cached = cache.get(img);
  if (cached) return cached;

  const filterStr =
    mode === 'hit'
      ? 'brightness(2.2)'
      : 'hue-rotate(155deg) saturate(1.4) brightness(1.15)';
  const baked = bakeFilteredCanvas(img, filterStr);
  if (baked !== img && baked instanceof HTMLCanvasElement) {
    cache.set(img, baked);
  }
  return baked;
}
