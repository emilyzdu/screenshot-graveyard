import { describe, expect, it } from 'vitest';
import { initialLumi, step } from './lumiController';
import { LUMI_DIRECTIONS, LUMI_POSES, lumiPreviewVariant, poseOffsets } from './poseAssets';

describe('Lumi directional artwork', () => {
  it('uses four distinct native crops with a uniform body height and a projected ground anchor', () => {
    const visibleHeights = { up: 186, down: 93, right: 87, left: 84 };
    const bottomEdges = { up: 198, down: 96, right: 90, left: 89 };
    const poses = LUMI_DIRECTIONS.map((direction) => LUMI_POSES[direction]);
    expect(new Set(poses.map((pose) => pose.file)).size).toBe(4);
    for (const frame of poses) {
      const [left, top, right, bottom] = frame.source.crop;
      expect(frame.native).toEqual([right - left, bottom - top]);
      const scale = frame.visual[1] / frame.native[1];
      const offsets = poseOffsets(frame);
      expect(visibleHeights[frame.facing] * scale).toBeCloseTo(42);
      expect(offsets.top + frame.ground[1] * scale).toBeCloseTo(0);
      expect(offsets.top + bottomEdges[frame.facing] * scale).toBeLessThan(0);
      expect(frame.frameOrder).toBe(0);
      expect(frame.frameDurationMs).toBeNull();
    }
  });

  it('projects the lantern onto the side shown in the source pose', () => {
    expect(poseOffsets(LUMI_POSES.left).lightX).toBeLessThan(0);
    expect(poseOffsets(LUMI_POSES.up).lightX).toBeLessThan(0);
    expect(poseOffsets(LUMI_POSES.right).lightX).toBeGreaterThan(0);
    expect(poseOffsets(LUMI_POSES.down).lightX).toBeGreaterThan(0);
  });

  it('follows horizontal intent during diagonal travel and retains facing at idle', () => {
    const state = initialLumi(320, 290);
    const travel = step(state, { dx: -1, dy: -1 }, 40, []);
    expect(travel.x).toBeLessThan(state.x);
    expect(travel.y).toBeLessThan(state.y);
    expect(LUMI_POSES[travel.facing].file).toBe('lumi-west.png');
    const idle = step(travel, { dx: 0, dy: 0 }, 40, []);
    expect(idle).toMatchObject({ x: travel.x, y: travel.y, facing: travel.facing, moving: false });
  });

  it('preserves the earlier preview choices and rejects unsupported ones', () => {
    for (const mode of ['svg', 'restored', 'spatial', 'directional']) expect(lumiPreviewVariant(mode)).toBe(mode);
    expect(lumiPreviewVariant('other')).toBeNull();
    expect(lumiPreviewVariant(null)).toBeNull();
  });
});
