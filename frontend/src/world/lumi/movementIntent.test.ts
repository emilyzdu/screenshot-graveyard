import { describe, expect, it } from 'vitest';
import { initialLumi } from './lumiController';
import { ambientWindow, discoveryStep, faceToward, movementIntent } from './movementIntent';

const inputs = { suspended: false, keyboard: false, workflow: false, touch: false, discovery: false,
  cursor: false, ambient: false, reduced: false, idleMs: 0 };

describe('Lumi movement intent', () => {
  it('suspends all exterior movement for overlays and gives keyboard control without changing workflow', () => {
    const busy = { ...inputs, workflow: true, cursor: true, touch: true, discovery: true, keyboard: true };
    expect(movementIntent({ ...busy, suspended: true })).toBe('suspended');
    expect(movementIntent(busy)).toBe('keyboard');
    expect(movementIntent({ ...busy, keyboard: false })).toBe('workflow');
    expect(movementIntent({ ...busy, keyboard: false, workflow: false })).toBe('touch');
  });

  it('returns to the latest available companion intent after authoritative work ends', () => {
    const following = { ...inputs, cursor: true, ambient: true };
    expect(movementIntent({ ...following, workflow: true })).toBe('workflow');
    expect(movementIntent({ ...following, discovery: true })).toBe('discovery');
    expect(movementIntent(following)).toBe('cursor');
    expect(movementIntent({ ...following, cursor: false })).toBe('ambient');
    expect(movementIntent({ ...following, reduced: true })).toBe('idle');
    expect(movementIntent({ ...following, idleMs: 35_000 })).toBe('rest');
    expect(movementIntent({ ...following, idleMs: 35_000, workflow: true })).toBe('workflow');
  });

  it('approaches a new ghost to conversational distance while preserving genuine inactivity', () => {
    let state = { ...initialLumi(320, 303), idleMs: 1000 };
    let finished = false;
    for (let elapsed = 20; elapsed < 2200 && !finished; elapsed += 20) {
      ({ state, finished } = discoveryStep(state, { x: 270, y: 303 }, elapsed, 20, []));
    }
    expect(finished).toBe(true);
    expect(state.x).toBeCloseTo(296);
    expect(state.idleMs).toBeGreaterThan(1000);
    expect(state.moving).toBe(false);
  });

  it('settles without a detour at walls, invalid destinations or the visit deadline', () => {
    const start = initialLumi(320, 303);
    const ghost = { x: 250, y: 303 };
    for (const [walls, elapsed] of [
      [[{ x: 299, y: 294, w: 16, h: 10 }], 10],
      [[{ x: 267, y: 294, w: 20, h: 10 }], 10],
      [[], 2200],
    ] as const) {
      const next = discoveryStep(start, ghost, elapsed, 25, walls);
      expect(next).toMatchObject({ finished: true, state: { x: 320, y: 303, moving: false, facing: 'left' } });
    }
  });

  it('uses a single short ambient window and preserves facing at a diagonal tie', () => {
    expect([11_999, 12_000, 13_599, 13_600, 35_000].map(ambientWindow)).toEqual([false, true, true, false, false]);
    expect(faceToward(initialLumi(320, 303), { x: 355, y: 335 }, 4)).toBe('down');
  });
});
