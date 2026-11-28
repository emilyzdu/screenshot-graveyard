import { distance, type Point, type Rect } from '../model/locations';
import { guideToward, isWalkable, type Facing, type LumiState } from './lumiController';
import { SLEEP_AFTER_MS } from './character';

const DISCOVERY_DISTANCE = 26;
const DISCOVERY_LIMIT_MS = 2200;
export type MovementIntent = 'suspended' | 'keyboard' | 'workflow' | 'touch' | 'discovery' | 'cursor' | 'ambient' | 'rest' | 'idle';

type IntentInputs = {
  suspended: boolean;
  keyboard: boolean;
  workflow: boolean;
  touch: boolean;
  discovery: boolean;
  cursor: boolean;
  ambient: boolean;
  reduced: boolean;
  idleMs: number;
};

export function movementIntent(s: IntentInputs): MovementIntent {
  if (s.suspended) return 'suspended';
  if (s.keyboard) return 'keyboard';
  if (s.workflow) return 'workflow';
  if (s.touch) return 'touch';
  if (s.idleMs >= SLEEP_AFTER_MS) return 'rest';
  if (!s.reduced && s.discovery) return 'discovery';
  if (!s.reduced && s.cursor) return 'cursor';
  if (!s.reduced && s.ambient) return 'ambient';
  return 'idle';
}

export function faceToward(state: LumiState, point?: Point, hysteresis = 0): Facing {
  if (!point) return state.facing;
  const dx = point.x - state.x, dy = point.y - state.y;
  if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return state.facing;
  if (Math.abs(Math.abs(dx) - Math.abs(dy)) <= hysteresis &&
      (state.facing === (dx > 0 ? 'right' : 'left') || state.facing === (dy > 0 ? 'down' : 'up'))) return state.facing;
  return Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up');
}

export function ambientWindow(idleMs: number) {
  return idleMs >= 12_000 && idleMs < 13_600;
}

/** Only real movements, input and workflow can delay rest. */
export function discoveryStep(state: LumiState, ghost: Point, elapsed: number, dt: number, colliders: readonly Rect[]) {
  const gap = distance(state, ghost);
  const settle = () => ({
    state: { ...state, facing: faceToward(state, ghost, 4), moving: false, idleMs: state.idleMs + dt }, finished: true,
  });
  if (gap <= DISCOVERY_DISTANCE || elapsed >= DISCOVERY_LIMIT_MS) return settle();
  const fraction = (gap - DISCOVERY_DISTANCE) / gap;
  const destination = { x: state.x + (ghost.x - state.x) * fraction, y: state.y + (ghost.y - state.y) * fraction };
  if (!isWalkable(destination, colliders)) return settle();
  const guided = guideToward(state, destination, dt * 0.65, colliders);
  if (distance(guided.state, ghost) < DISCOVERY_DISTANCE - 0.5 ||
      (guided.finished && distance(state, guided.state) < 0.001)) return settle();
  return { ...guided, state: { ...guided.state, idleMs: state.idleMs + dt } };
}
