import { WALK_BOUNDS } from '../model/locations';

export const LUMI_VISUAL_DEPTH = { far: 0.88, near: 1.035 };

/** Perspective for the artwork only. The movement controller still uses world pixels. */
export function lumiDepthScale(worldY: number, range = LUMI_VISUAL_DEPTH): number {
  const progress = Math.max(0, Math.min(1, (worldY - WALK_BOUNDS.y) / WALK_BOUNDS.h));
  return range.far + (range.near - range.far) * progress;
}
