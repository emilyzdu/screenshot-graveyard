import { describe, expect, it } from 'vitest';
import { COLLIDERS } from '../model/locations';
import { guideToward, isWalkable, LUMI_SPEED, initialLumi, isIdle, step, type LumiState } from './lumiController';

const run = (s: LumiState, input: { dx: number; dy: number }, ms: number, colliders = [] as { x: number; y: number; w: number; h: number }[]) => {
  for (let t = 0; t < ms; t += 20) s = step(s, input, 20, colliders);
  return s;
};

describe('lumiController', () => {
  it('moves 72px in one second', () => {
    const s = run(initialLumi(100, 200), { dx: 1, dy: 0 }, 1000);
    expect(s.x - 100).toBeCloseTo(LUMI_SPEED, 0);
    expect(s.facing).toBe('right');
  });
  it('normalises diagonals', () => {
    const s = run(initialLumi(100, 200), { dx: 1, dy: 1 }, 1000);
    expect(Math.hypot(s.x - 100, s.y - 200)).toBeGreaterThan(71);
    expect(Math.hypot(s.x - 100, s.y - 200)).toBeLessThan(73);
  });
  it('never enters a collider and slides along it', () => {
    const wall = { x: 150, y: 150, w: 20, h: 200 };
    const s = run(initialLumi(120, 200), { dx: 1, dy: 1 }, 1500, [wall]);
    expect(s.x + 5).toBeLessThanOrEqual(150);
    expect(s.y).toBeGreaterThan(200);
  });
  it('stays inside the bounds', () => {
    const s = run(initialLumi(100, 200), { dx: -1, dy: -1 }, 5000);
    expect(s.x).toBeGreaterThanOrEqual(12);
    expect(s.y).toBeGreaterThanOrEqual(150);
  });
  it('follows the last intent for facing and idles after 2000 ms without input', () => {
    let s = run(initialLumi(300, 200), { dx: 0, dy: -1 }, 100);
    expect(s.facing).toBe('up');
    s = run(s, { dx: 0, dy: 0 }, 1900);
    expect(isIdle(s)).toBe(false);
    s = run(s, { dx: 0, dy: 0 }, 200);
    expect(isIdle(s)).toBe(true);
    expect(s.facing).toBe('up');
  });
});

describe('ground guidance', () => {
  it('approaches off-axis points without overshooting and stops on arrival', () => {
    const goal = { x: 340.1, y: 288.8 };
    let current = guideToward(initialLumi(320, 303), goal, 0, []);
    expect(current.finished).toBe(false);
    for (let i = 0; !current.finished && i < 30; i++) {
      current = guideToward(current.state, goal, 20, []);
      expect(current.state.x).toBeLessThanOrEqual(goal.x + 1e-8);
      expect(current.state.y).toBeGreaterThanOrEqual(goal.y - 1e-8);
    }
    expect(current.finished).toBe(true);
    expect(current.state).toMatchObject({ moving: false, facing: 'right' });
    expect(current.state.x).toBeCloseTo(goal.x, 0);
    expect(current.state.y).toBeCloseTo(goal.y, 0);
  });

  it('rejects blocked or out-of-bounds clicks and stops at a wall on a valid but unreachable route', () => {
    const wall = [{ x: 150, y: 150, w: 20, h: 200 }];
    const goal = { x: 200, y: 204 };
    expect(isWalkable({ x: 155, y: 204 }, wall)).toBe(false);
    expect(isWalkable({ x: 25, y: 204 }, wall)).toBe(false);
    expect(isWalkable(goal, wall)).toBe(true);
    let current = guideToward(initialLumi(130, 204), goal, 20, wall);
    for (let i = 0; !current.finished && i < 60; i++) current = guideToward(current.state, goal, 20, wall);
    expect(current.finished).toBe(true);
    expect(current.state.x).toBeLessThanOrEqual(145);
    expect(current.state.x).toBeGreaterThan(142);
    expect(current.state).toMatchObject({ moving: false, y: 204 });
  });

  it('stops promptly when a diagonal route is blocked by the Upload Well', () => {
    const goal = { x: 285, y: 178 };
    expect(isWalkable(goal, COLLIDERS)).toBe(true);
    let current = guideToward(initialLumi(250, 319), goal, 20, COLLIDERS);
    for (let i = 1; !current.finished && i < 90; i++) {
      expect(isWalkable(current.state, COLLIDERS)).toBe(true);
      current = guideToward(current.state, goal, 20, COLLIDERS);
    }
    expect(current.finished).toBe(true);
    expect(current.state).toMatchObject({ x: 285, moving: false });
    expect(current.state.y).toBeGreaterThanOrEqual(275);
  });
});
