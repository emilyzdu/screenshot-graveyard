import { LUMI_FOOT, WALK_BOUNDS, type Point, type Rect } from '../model/locations';

export const LUMI_SPEED = 72; // logical px per second
export const IDLE_AFTER_MS = 2000;

export type Facing = 'down' | 'up' | 'left' | 'right';
export interface LumiState { x: number; y: number; facing: Facing; moving: boolean; idleMs: number }
export interface LumiInput { dx: number; dy: number }

export const initialLumi = (x: number, y: number): LumiState => ({ x, y, facing: 'down', moving: false, idleMs: 0 });
export const isIdle = (s: LumiState) => s.idleMs >= IDLE_AFTER_MS;

function hits(x: number, y: number, rects: readonly Rect[]): boolean {
  const l = x - LUMI_FOOT.w / 2, r = x + LUMI_FOOT.w / 2, t = y - LUMI_FOOT.h, b = y;
  return rects.some((c) => l < c.x + c.w && r > c.x && t < c.y + c.h && b > c.y);
}
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function isWalkable(point: Point, colliders: readonly Rect[]): boolean {
  return point.x >= WALK_BOUNDS.x && point.x <= WALK_BOUNDS.x + WALK_BOUNDS.w &&
    point.y >= WALK_BOUNDS.y && point.y <= WALK_BOUNDS.y + WALK_BOUNDS.h && !hits(point.x, point.y, colliders);
}

function slide({ x, y }: Point, dx: number, dy: number, colliders: readonly Rect[]): Point {
  const nx = clamp(x + dx, WALK_BOUNDS.x, WALK_BOUNDS.x + WALK_BOUNDS.w);
  if (!hits(nx, y, colliders)) x = nx;
  const ny = clamp(y + dy, WALK_BOUNDS.y, WALK_BOUNDS.y + WALK_BOUNDS.h);
  if (!hits(x, ny, colliders)) y = ny;
  return { x, y };
}

/** Pure movement step: normalised diagonals, bounds, axis-separated sliding. */
export function step(state: LumiState, input: LumiInput, dtMs: number, colliders: readonly Rect[]): LumiState {
  const dx = Math.sign(input.dx), dy = Math.sign(input.dy);
  if (dx === 0 && dy === 0) return { ...state, moving: false, idleMs: state.idleMs + dtMs };
  const len = Math.hypot(dx, dy); const dist = (LUMI_SPEED * dtMs) / 1000;
  // Facing follows the latest intent; horizontal wins on a pure diagonal.
  const facing: Facing = dx !== 0 ? (dx > 0 ? 'right' : 'left') : dy > 0 ? 'down' : 'up';
  return { ...slide(state, (dx / len) * dist, (dy / len) * dist, colliders), facing, moving: true, idleMs: 0 };
}

/** Follow a direct ground cue. Collisions can slide but never start a detour. */
export function guideToward(state: LumiState, destination: Point, dtMs: number, colliders: readonly Rect[]) {
  const dx = destination.x - state.x, dy = destination.y - state.y;
  const remaining = Math.hypot(dx, dy);
  if (remaining < 0.1) return { state: step(state, { dx: 0, dy: 0 }, dtMs, colliders), finished: true };
  if (dtMs <= 0) return { state, finished: false };
  const budget = LUMI_SPEED * dtMs / 1000;
  const fraction = Math.min(1, budget / remaining);
  let point = slide(state, dx * fraction, dy * fraction, colliders);
  // Use the remaining speed along a free axis when the other axis is blocked.
  // Otherwise its ever-shrinking diagonal component can creep against a wall.
  if (dx !== 0 && point.x === state.x && point.y !== state.y) {
    const alongY = Math.sign(dy) * Math.min(budget, Math.abs(dy));
    const candidate = slide(state, 0, alongY, colliders);
    if (candidate.y !== state.y) point = candidate;
  } else if (dy !== 0 && point.y === state.y && point.x !== state.x) {
    const alongX = Math.sign(dx) * Math.min(budget, Math.abs(dx));
    const candidate = slide(state, alongX, 0, colliders);
    if (candidate.x !== state.x) point = candidate;
  }
  const movedX = point.x - state.x, movedY = point.y - state.y;
  if (Math.hypot(movedX, movedY) < 0.001) {
    return { state: step(state, { dx: 0, dy: 0 }, dtMs, colliders), finished: true };
  }
  const facing: Facing = Math.abs(movedX) >= Math.abs(movedY)
    ? movedX > 0 ? 'right' : 'left'
    : movedY > 0 ? 'down' : 'up';
  const finished = Math.hypot(point.x - destination.x, point.y - destination.y) < 0.1;
  return { state: { ...point, facing, moving: !finished, idleMs: 0 }, finished };
}
