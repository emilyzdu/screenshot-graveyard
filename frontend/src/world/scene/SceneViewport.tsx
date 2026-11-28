import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent } from 'react';
import { backdrops } from '../illustrated/art';
import { LUMI_START, LOCATIONS, COLLIDERS, STAGE, nearestLocation, distance, type Point, type WorldLocation } from '../model/locations';
import type { Layout, Crowd, Placed } from '../model/slots';
import { guideToward, initialLumi, isWalkable, step, type Facing } from '../lumi/lumiController';
import { characterState, SLEEP_AFTER_MS, type CharacterState, type LumiActivity, type LumiReaction } from '../lumi/character';
import { lumiDepthScale } from '../lumi/depth';
import { LUMI_DIRECTIONS, LUMI_FACING_LABEL, LUMI_POSE_URLS, lumiPreviewVariant, type LumiArtVariant } from '../lumi/poseAssets';
import type { GreetingEffect } from '../lumi/workflow';
import { ambientWindow, discoveryStep, faceToward, movementIntent, type MovementIntent } from '../lumi/movementIntent';
import { CursorFollow } from '../lumi/cursorFollow';
import { isTypingTarget, useLumiInput } from '../lumi/useLumiInput';
import { GhostSprite } from './GhostSprite';
import { LocationHotspot } from './LocationHotspot';
import { LumiSprite } from './LumiSprite';
import { stageScale } from './stageScale';

export interface SceneViewportProps {
  layout: Layout;
  selectedId: number | null;
  demo: boolean;
  controlsEnabled: boolean;
  mouseFollow: boolean;
  reducedMotion: boolean;
  activity: LumiActivity | null;
  focusId?: number;
  discoveryIds: readonly number[];
  onIntent: (intent: MovementIntent) => void;
  reaction: LumiReaction | 'curious' | null;
  reactionAt?: number;
  greetingEffect?: GreetingEffect;
  onRest: (sleeping: boolean) => void;
  artPreview?: LumiArtVariant | null;
  onArtPreview?: (variant: LumiArtVariant) => void;
  onSelectGhost: (id: number, opener: HTMLElement) => void;
  onOpenLocation: (l: WorldLocation, opener: HTMLElement | null) => void;
  onOpenCrowd: (c: Crowd, opener: HTMLElement) => void;
  onOpenLumi: (opener: HTMLElement, state: CharacterState) => void;
}

const PORTAL = LOCATIONS.find(({ id }) => id === 'portal')?.entrance;
const ZERO_INPUT = { dx: 0, dy: 0 };

type Target = { kind: 'location'; location: WorldLocation; label: string; key: string } |
  { kind: 'ghost'; placed: Placed; label: string; key: string };

export function SceneViewport(props: SceneViewportProps) {
  const { layout, selectedId, demo, controlsEnabled, mouseFollow, reducedMotion: reduced, onSelectGhost, onOpenLocation, onOpenCrowd, artPreview, onArtPreview } = props;
  const hostRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const lumiRef = useRef<HTMLDivElement>(null);
  const lumiButton = useRef<HTMLButtonElement>(null);
  const lumi = useRef(initialLumi(LUMI_START.x, LUMI_START.y));
  const touchGoal = useRef<Point | null>(null);
  const touchStart = useRef<{ id: number; x: number; y: number } | null>(null);
  const [follow] = useState(() => new CursorFollow());
  const lastMouse = useRef<Point | null>(null);
  const discovery = useRef<{ id: number; point: Point; elapsed: number; observeMs?: number } | null>(null);
  const acknowledged = useRef(new Set<number>());
  const visualState = useRef<CharacterState>('idle');
  const [expression, setExpression] = useState<CharacterState>('idle');
  const targetRef = useRef<Target | null>(null);
  const [target, setTarget] = useState<Target | null>(null);
  const [scale, setScale] = useState(1);
  const [artPaused, setArtPaused] = useState(false);
  const [actualFacing, setActualFacing] = useState<Facing>('down');
  const [previewFacing, setPreviewFacing] = useState<Facing | 'follow'>('follow');
  const [enlarged, setEnlarged] = useState(false);
  const visualFacing = previewFacing === 'follow' ? actualFacing : previewFacing;
  const propsRef = useRef(props);
  propsRef.current = props;

  const input = useLumiInput({
    enabled: controlsEnabled,
    onMove: () => { cancelMovement(); discovery.current = null; },
    onInteract: () => {
      lumi.current.idleMs = 0;
      const nearest = targetRef.current;
      if (nearest?.kind === 'location') propsRef.current.onOpenLocation(nearest.location, stageRef.current);
      else if (nearest?.kind === 'ghost' && stageRef.current) propsRef.current.onSelectGhost(nearest.placed.ghost.id, stageRef.current);
    },
  });
  const inputRef = useRef(input);
  inputRef.current = input;

  function cancelMovement() {
    follow.cancel();
    touchGoal.current = null;
    touchStart.current = null;
  }

  useLayoutEffect(() => {
    if (!controlsEnabled) {
      touchGoal.current = null;
      touchStart.current = null;
    }
    if (!controlsEnabled || !mouseFollow || reduced) follow.cancel();
  }, [controlsEnabled, mouseFollow, reduced, follow]);

  function groundPoint(event: PointerEvent<HTMLDivElement>): Point | null {
    const { left, top, width, height } = event.currentTarget.getBoundingClientRect();
    if (!width || !height) return null;
    return { x: (event.clientX - left) * STAGE.w / width, y: (event.clientY - top) * STAGE.h / height };
  }

  function movePointer(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'mouse') return;
    const here = { x: event.clientX, y: event.clientY };
    const moved = !lastMouse.current || distance(here, lastMouse.current) > 0;
    lastMouse.current = here;
    if (moved && controlsEnabled && event.target === event.currentTarget) {
      lumi.current.idleMs = 0;
      discovery.current = null;
    }
    if (!controlsEnabled || !mouseFollow || reduced || event.buttons || input.isHeld() ||
      event.target !== event.currentTarget || isTypingTarget(document.activeElement)) {
      follow.cancel();
      return;
    }
    if (!moved) return;
    const point = groundPoint(event);
    if (point) {
      touchGoal.current = null;
      follow.sample(point);
    }
  }

  function startTouch(event: PointerEvent<HTMLDivElement>) {
    if (event.pointerType !== 'touch' || !event.isPrimary) return;
    cancelMovement();
    discovery.current = null;
    if (controlsEnabled && event.target === event.currentTarget && !input.isHeld()) {
      touchStart.current = { id: event.pointerId, x: event.clientX, y: event.clientY };
    }
  }

  function endTouch(event: PointerEvent<HTMLDivElement>) {
    const start = touchStart.current;
    if (!start || start.id !== event.pointerId) return;
    touchStart.current = null;
    if (!controlsEnabled || event.target !== event.currentTarget || input.isHeld() ||
      Math.hypot(event.clientX - start.x, event.clientY - start.y) > 9) return;
    const point = groundPoint(event);
    if (point && isWalkable(point, COLLIDERS)) touchGoal.current = point;
  }

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    const measure = () => setScale(stageScale(host.clientWidth || STAGE.w, host.clientHeight || STAGE.h));
    measure();
    window.addEventListener('resize', measure);
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(measure) : null;
    observer?.observe(host);
    return () => { window.removeEventListener('resize', measure); observer?.disconnect(); };
  }, []);

  useEffect(() => {
    let frame = 0;
    let last = performance.now();
    let depthY: number | undefined;
    let reportedFacing: Facing = 'down';
    let resting = false;
    let previousIntent: MovementIntent = 'idle';
    const tick = (now: number) => {
      const dt = Math.max(0, Math.min(now - last, 50));
      last = now;
      const current = propsRef.current;
      const element = lumiRef.current;
      if (!document.hidden && element) {
        const editing = isTypingTarget(document.activeElement);
        const keyboard = inputRef.current;
        const positionBefore = lumi.current;
        const suspended = !current.controlsEnabled || editing;
        const focus = current.layout.placed.find(({ ghost }) => ghost.id === (current.focusId ?? current.selectedId));
        const canDiscover = !suspended && !current.activity && !current.reducedMotion
          && !keyboard.isHeld() && !touchGoal.current && positionBefore.idleMs >= 500;
        if (canDiscover && !discovery.current) {
          const pending = current.discoveryIds.find((id) => !acknowledged.current.has(id)
            && current.layout.placed.some(({ ghost }) => ghost.id === id));
          if (pending !== undefined) {
            const target = current.layout.placed.find(({ ghost }) => ghost.id === pending);
            if (target) {
              acknowledged.current.add(pending);
              discovery.current = { id: pending, point: target.slot, elapsed: 0 };
            }
          }
        }
        if (discovery.current && (!current.discoveryIds.includes(discovery.current.id) ||
            !current.layout.placed.some(({ ghost }) => ghost.id === discovery.current?.id))) discovery.current = null;

        const ambientTarget = ambientWindow(positionBefore.idleMs) && !current.reaction
          ? current.layout.placed.find(({ slot }) => distance(positionBefore, slot) < 65)?.slot
            ?? LOCATIONS.find(({ entrance }) => distance(positionBefore, entrance) < 110)?.entrance
          : undefined;
        let intent = movementIntent({
          suspended, keyboard: keyboard.isHeld(), workflow: !!current.activity, touch: !!touchGoal.current,
          discovery: !!discovery.current, cursor: current.mouseFollow, ambient: !!ambientTarget,
          reduced: current.reducedMotion, idleMs: positionBefore.idleMs,
        });
        let next = step(positionBefore, ZERO_INPUT, dt, COLLIDERS);
        if (intent === 'keyboard') {
          next = step(positionBefore, keyboard.read(), dt, COLLIDERS);
        } else if (intent === 'workflow' || intent === 'suspended') {
          if (editing) cancelMovement();
          const point = current.activity === 'delivering' ? PORTAL : focus?.slot;
          next.facing = faceToward(next, point, 4);
          if (current.activity) {
            next.idleMs = 0;
            touchGoal.current = null;
          }
        } else if (intent === 'touch' && touchGoal.current) {
          const guided = guideToward(positionBefore, touchGoal.current, dt, COLLIDERS);
          next = guided.state;
          if (guided.finished) touchGoal.current = null;
        } else if (intent === 'discovery' && discovery.current) {
          const visit = discovery.current;
          if (visit.observeMs === undefined) {
            visit.elapsed += dt;
            const guided = discoveryStep(positionBefore, visit.point, visit.elapsed, dt, COLLIDERS);
            next = guided.state;
            if (guided.finished) visit.observeMs = 800;
          } else {
            visit.observeMs -= dt;
            if (visit.observeMs <= 0) discovery.current = null;
          }
        } else if (intent === 'cursor' || intent === 'ambient') {
          const guided = intent === 'cursor' ? follow.advance(positionBefore, dt, COLLIDERS) : null;
          if (guided) next = guided;
          else {
            intent = ambientTarget ? 'ambient' : 'idle';
            next.facing = faceToward(next, ambientTarget, 4);
          }
        }
        lumi.current = next;
        const position = next;
        const sleeping = !current.activity && position.idleMs >= SLEEP_AFTER_MS;
        if (sleeping !== resting) {
          resting = sleeping;
          current.onRest(sleeping);
        }
        if (intent !== previousIntent) {
          previousIntent = intent;
          if (intent !== 'suspended') current.onIntent(intent);
        }
        element.dataset.intent = intent;
        const location = nearestLocation(position.x, position.y);
        let range = location ? distance(position, location.entrance) : 26;
        let nearest: Target | null = location ? { kind: 'location', location, label: location.label, key: location.id } : null;
        for (const placed of current.layout.placed) {
          const gap = distance(position, placed.slot);
          if (gap < range) { range = gap; nearest = { kind: 'ghost', placed, label: placed.ghost.filename, key: String(placed.ghost.id) }; }
        }
        if (nearest?.key !== targetRef.current?.key || nearest?.label !== targetRef.current?.label) {
          targetRef.current = nearest;
          setTarget(nearest);
        }
        const state = characterState(current.activity, current.reaction, current.controlsEnabled && !editing && position.moving,
          position.facing, position.idleMs, intent === 'discovery' || (intent === 'ambient' && !!ambientTarget));
        const x = Math.round(position.x), y = Math.round(position.y);
        const translation = `translate(${position.x.toFixed(2)}px, ${position.y.toFixed(2)}px)`;
        element.style.transform = translation;
        if (lumiButton.current) lumiButton.current.style.transform = translation;
        element.style.zIndex = String(21 + y);
        element.dataset.x = String(x);
        element.dataset.y = String(y);
        element.dataset.facing = position.facing;
        if (position.facing !== reportedFacing) {
          reportedFacing = position.facing;
          setActualFacing(reportedFacing);
        }
        if (position.y !== depthY) {
          // A continuous subpixel scale on the visual layer. Translation above
          // and all interaction and collision coordinates keep their old rules.
          depthY = position.y;
          element.style.setProperty('--pw-lumi-depth', String(lumiDepthScale(position.y)));
        }
        if (visualState.current !== state) {
          visualState.current = state;
          setExpression(state);
        }
      }
      frame = requestAnimationFrame(tick);
    };
    const wake = () => { lumi.current.idleMs = 0; discovery.current = null; };
    const blur = () => { follow.cancel(); touchGoal.current = null; touchStart.current = null; };
    const suspendWhenHidden = () => { if (document.hidden) blur(); };
    const focusChanged = (event: FocusEvent) => { if (isTypingTarget(event.target)) blur(); };
    window.addEventListener('blur', blur);
    document.addEventListener('focusin', focusChanged);
    document.addEventListener('visibilitychange', suspendWhenHidden);
    window.addEventListener('pointerdown', wake);
    window.addEventListener('keydown', wake);
    tick(last);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('blur', blur);
      document.removeEventListener('focusin', focusChanged);
      document.removeEventListener('visibilitychange', suspendWhenHidden);
      window.removeEventListener('pointerdown', wake);
      window.removeEventListener('keydown', wake);
    };
  }, [follow]);

  return (
    <div className="pw-stage-host" ref={hostRef}>
      <div className="pw-stage-frame" style={{ width: STAGE.w * scale, height: STAGE.h * scale }}>
        <div className="pw-stage" ref={stageRef} role="application" tabIndex={-1}
          aria-label="The Lantern Graveyard. Open buildings and ghosts directly. WASD or arrow keys can move Lumi."
          data-scale={scale} style={{ transform: `scale(${scale})` }} onPointerMove={movePointer}
          onPointerDown={startTouch} onPointerUp={endTouch} onPointerLeave={() => follow.cancel()}
          onPointerCancel={() => { touchStart.current = null; follow.cancel(); }}>
          <img className="pw-world-art" src={backdrops.graveyard} alt="" draggable={false} />
          <span className="pw-world-shimmer" aria-hidden="true" />
          {LOCATIONS.map((location) => <LocationHotspot key={location.id} location={location}
            near={controlsEnabled && target?.key === location.id} onOpen={onOpenLocation} />)}
          {layout.placed.map(({ ghost, slot }) => (
            <GhostSprite key={ghost.id} ghost={ghost} slot={slot} selected={ghost.id === selectedId}
              near={controlsEnabled && target?.key === String(ghost.id)} reducedMotion={reduced} demo={demo} onSelect={onSelectGhost} />
          ))}
          {layout.crowds.map((crowd) => (
            <button key={crowd.location} type="button" className="pw-crowd" data-crowd={crowd.location}
              aria-label={`${crowd.count} more screenshots in Quick Queue`}
              style={{ left: crowd.slot.x, top: crowd.slot.y, zIndex: 400 }} onClick={(event) => onOpenCrowd(crowd, event.currentTarget)}>
              +{crowd.count}
            </button>
          ))}
          <LumiSprite ref={lumiRef} world expression={expression} artVariant={artPreview ?? undefined} artPaused={artPaused} visualFacing={visualFacing} reactionAt={props.reactionAt} greetingEffect={props.greetingEffect} />
          <button ref={lumiButton} type="button" className="pw-lumi-hit" aria-label="Lumi status" aria-haspopup="dialog"
            onClick={(event) => props.onOpenLumi(event.currentTarget, visualState.current)} />
        </div>
      </div>
      {target && controlsEnabled && <div className="pw-hint" role="status"><kbd>E</kbd><span>{target.label}</span></div>}
      {import.meta.env.DEV && artPreview && (
        <div className="pw-lumi-preview" role="group" aria-label="Lumi visual comparison">
          <label>
            Lumi art
            <select aria-label="Lumi art" value={artPreview} onChange={(event) => {
              const selected = lumiPreviewVariant(event.currentTarget.value);
              if (selected) onArtPreview?.(selected);
            }}>
              <option value="svg">Current SVG</option>
              <option value="restored">Restored idle</option>
              <option value="spatial">Spatial prototype</option>
              <option value="directional">Directional prototype</option>
            </select>
          </label>
          <button type="button" className="pw-btn" onClick={() => setArtPaused((paused) => !paused)} disabled={reduced}>
            {reduced ? 'Reduced motion' : artPaused ? 'Resume animation' : 'Pause animation'}
          </button>
          {artPreview === 'directional' && <>
            <label>
              Preview direction
              <select aria-label="Preview direction" value={previewFacing} onChange={(event) => setPreviewFacing(event.currentTarget.value as Facing | 'follow')}>
                <option value="follow">Follow movement</option>
                {LUMI_DIRECTIONS.map((direction) => <option key={direction} value={direction}>{LUMI_FACING_LABEL[direction]}</option>)}
              </select>
            </label>
            <span className="pw-lumi-preview__facing">Facing {LUMI_FACING_LABEL[visualFacing]}</span>
            <button type="button" className="pw-btn" aria-expanded={enlarged} onClick={() => setEnlarged((open) => !open)}>
              {enlarged ? 'Close enlarged view' : 'Enlarge pose'}
            </button>
            {enlarged && <figure className="pw-lumi-preview__inspection">
              <img src={LUMI_POSE_URLS[visualFacing]} alt={`Lumi facing ${LUMI_FACING_LABEL[visualFacing].toLowerCase()}`} />
            </figure>}
          </>}
        </div>
      )}
    </div>
  );
}
