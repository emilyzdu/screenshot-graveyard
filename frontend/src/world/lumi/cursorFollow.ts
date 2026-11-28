import { distance, type Point, type Rect } from '../model/locations';
import { guideToward, type Facing, type LumiState } from './lumiController';

const START_DISTANCE = 41;
const STOP_DISTANCE = 29;
const MIN_POINTER_DELTA = 1.5;
const BLOCKED_RETRY_DISTANCE = 10;
const FACING_HOLD_MS = 90;

/** Converts mouse samples into optional movement; it owns neither UI nor keyboard input. */
export class CursorFollow {
  private pointer: Point | null = null;
  private filtered: Point | null = null;
  private blockedAt: Point | null = null;
  private following = false;
  private turn: { facing: Facing; ms: number } | null = null;

  sample(point: Point) {
    if (this.pointer && distance(point, this.pointer) < MIN_POINTER_DELTA) return;
    this.pointer = point;
    this.filtered ??= point;
  }

  cancel() {
    this.pointer = null;
    this.filtered = null;
    this.blockedAt = null;
    this.following = false;
    this.turn = null;
  }

  advance(state: LumiState, dt: number, colliders: readonly Rect[]): LumiState | null {
    if (!this.pointer || !this.filtered || dt <= 0) return null;
    const pointer = this.pointer;
    if (this.blockedAt && distance(pointer, this.blockedAt) < BLOCKED_RETRY_DISTANCE) return null;
    if (this.blockedAt) this.filtered = pointer;
    this.blockedAt = null;

    const weight = 1 - Math.exp(-dt / 95);
    const filtered = this.filtered = {
      x: this.filtered.x + (pointer.x - this.filtered.x) * weight,
      y: this.filtered.y + (pointer.y - this.filtered.y) * weight,
    };
    const gap = distance(state, filtered);
    const threshold = this.following ? STOP_DISTANCE + 0.3 : START_DISTANCE;
    if (gap <= threshold || distance(state, pointer) <= STOP_DISTANCE) {
      this.following = false;
      this.turn = null;
      return null;
    }

    // Aim short of the pointer even when it is over an obstacle. The existing
    // collision step slides toward the goal and stops at the reachable edge.
    const fraction = (gap - STOP_DISTANCE) / gap;
    const goal = { x: state.x + (filtered.x - state.x) * fraction, y: state.y + (filtered.y - state.y) * fraction };
    const pace = Math.min(0.85, 0.2 + (gap - STOP_DISTANCE) / 70);
    const guided = guideToward(state, goal, dt * pace, colliders);
    if (guided.finished && distance(state, guided.state) < 0.001) {
      this.blockedAt = pointer;
      this.following = false;
      this.turn = null;
      return null;
    }

    this.following = true;
    const facing = guided.state.facing;
    if (facing === state.facing) this.turn = null;
    else if (this.turn?.facing === facing) this.turn.ms += dt;
    else this.turn = { facing, ms: dt };
    return { ...guided.state, facing: this.turn && this.turn.ms >= FACING_HOLD_MS ? facing : state.facing };
  }
}
