import { describe, expect, it } from 'vitest';
import { LUMI_START, WALK_BOUNDS } from '../model/locations';
import { lumiDepthScale, LUMI_VISUAL_DEPTH } from './depth';

describe('Lumi artwork perspective', () => {
  it('clamps beyond the walkable paths and approaches both limits smoothly', () => {
    const farEdge = WALK_BOUNDS.y;
    const nearEdge = farEdge + WALK_BOUNDS.h;
    expect(lumiDepthScale(farEdge - 40)).toBeCloseTo(LUMI_VISUAL_DEPTH.far);
    expect(lumiDepthScale(nearEdge + 40)).toBeCloseTo(LUMI_VISUAL_DEPTH.near);
    expect(lumiDepthScale(farEdge + 0.1) - lumiDepthScale(farEdge)).toBeLessThan(0.001);
    expect(lumiDepthScale(nearEdge) - lumiDepthScale(nearEdge - 0.1)).toBeLessThan(0.001);
    expect(lumiDepthScale(LUMI_START.y)).toBeCloseTo(1, 2);
  });

  it('interpolates a configurable range without changing the world coordinates', () => {
    const middle = WALK_BOUNDS.y + WALK_BOUNDS.h / 2;
    expect(lumiDepthScale(middle, { far: 0.94, near: 1.02 })).toBeCloseTo(0.98);
    expect(lumiDepthScale(middle - 1)).toBeLessThan(lumiDepthScale(middle));
    expect(lumiDepthScale(middle + 1)).toBeGreaterThan(lumiDepthScale(middle));
  });
});
