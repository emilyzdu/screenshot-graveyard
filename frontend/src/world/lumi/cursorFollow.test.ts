import { describe, expect, it } from 'vitest';
import { distance } from '../model/locations';
import { CursorFollow } from './cursorFollow';
import { initialLumi, step, type LumiState } from './lumiController';

const WALL = [{ x: 350, y: 150, w: 25, h: 198 }];
const tick = (follow: CursorFollow, state: LumiState, frames: number, colliders = [] as typeof WALL) => {
  for (let i = 0; i < frames; i++) state = follow.advance(state, 16, colliders) ?? step(state, { dx: 0, dy: 0 }, 16, colliders);
  return state;
};

describe('cursor movement intent', () => {
  it('follows at bounded speed, settles short of the cursor and ignores small jitter', () => {
    const follow = new CursorFollow();
    const start = initialLumi(310, 280);
    const cursor = { x: 420, y: 280 };
    expect(follow.advance(start, 16, [])).toBeNull();
    follow.sample(cursor);
    const first = tick(follow, start, 1);
    expect(first.x - start.x).toBeGreaterThan(0);
    expect(first.x - start.x).toBeLessThan(1.2);
    const rest = tick(follow, first, 300);
    expect(rest.moving).toBe(false);
    expect(distance(rest, cursor)).toBeCloseTo(29, 0);
    for (const x of [419, 424, 416, 420]) {
      follow.sample({ x, y: 280 });
      expect(tick(follow, rest, 25).x).toEqual(rest.x);
    }
  });

  it('keeps facing through an abrupt pointer reversal and turns after sustained intent', () => {
    const follow = new CursorFollow();
    follow.sample({ x: 480, y: 285 });
    let position = tick(follow, initialLumi(330, 285), 35);
    expect(position.facing).toBe('right');
    follow.sample({ x: 195, y: 285 });
    position = tick(follow, position, 4);
    expect(position.facing).toBe('right');
    position = tick(follow, position, 24);
    expect(position.facing).toBe('left');
  });

  it('holds at the reachable edge until the pointer intentionally moves again', () => {
    const follow = new CursorFollow();
    const cursor = { x: 405, y: 280 };
    follow.sample(cursor);
    const blocked = tick(follow, initialLumi(320, 280), 140, WALL);
    expect(blocked.x).toBeGreaterThan(340);
    expect(blocked.x + 5).toBeLessThanOrEqual(350);
    expect(blocked.moving).toBe(false);
    follow.sample({ x: 406, y: 282 });
    const stable = tick(follow, blocked, 50, WALL);
    expect([stable.x, stable.y]).toEqual([blocked.x, blocked.y]);
    follow.sample({ x: 270, y: 280 });
    expect(tick(follow, blocked, 55, WALL).x).toBeLessThan(blocked.x - 10);
  });

  it('discards stale intent during suspension and waits for a new sample', () => {
    const follow = new CursorFollow();
    const start = initialLumi(320, 303);
    follow.sample({ x: 450, y: 235 });
    const moving = tick(follow, start, 10);
    follow.cancel();
    const stopped = tick(follow, moving, 90);
    expect(stopped).toMatchObject({ x: moving.x, y: moving.y, moving: false });
    follow.sample({ x: 260, y: 295 });
    expect(tick(follow, stopped, 20).x).toBeLessThan(stopped.x);
  });
});
