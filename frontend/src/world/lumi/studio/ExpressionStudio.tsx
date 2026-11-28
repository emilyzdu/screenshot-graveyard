import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { backdrops } from '../../illustrated/art';
import { SpatialArt } from '../../scene/LumiSprite';
import { useReducedMotion } from '../../scene/useReducedMotion';
import type { Facing } from '../lumiController';
import { LUMI_DIRECTIONS, LUMI_FACING_LABEL, LUMI_POSES, poseOffsets } from '../poseAssets';
import {
  assetUrl, auraPalettes, cues, expressionStates, expressionRegistry, previewSequences, resolveExpression,
  type AuraPalette, type ExpressionState,
} from './expressions';
import { usePlayback } from './usePlayback';
import '../../world.css';
import '../expressionArt.css';
import './studio.css';

const backgrounds = {
  graveyard: 'Graveyard',
  dark: 'Neutral dark',
  light: 'Neutral light',
  checker: 'Transparency grid',
} as const;

type Background = keyof typeof backgrounds;
type AssetStatus = Partial<Record<string, 'ready' | 'failed'>>;

export default function ExpressionStudio() {
  const [direction, setDirection] = useState<Facing>('down');
  const [background, setBackground] = useState<Background>('graveyard');
  const [enlarge, setEnlarge] = useState(false);
  const [paused, setPaused] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [previewReduced, setPreviewReduced] = useState(false);
  const osReduced = useReducedMotion();
  const reduced = osReduced || previewReduced;
  const [glow, setGlow] = useState(true);
  const [shadow, setShadow] = useState(true);
  const [particles, setParticles] = useState(true);
  const [auraOverride, setAuraOverride] = useState<AuraPalette | 'state'>('state');
  const [intensity, setIntensity] = useState(1);
  const [sequence, setSequence] = useState(0);
  const [assets, setAssets] = useState<AssetStatus>({});
  const [stageScale, setStageScale] = useState(1);
  const stage = useRef<HTMLDivElement>(null);
  const playback = usePlayback(speed, paused);
  const { state, frameKey } = playback;
  const resolved = resolveExpression(state, direction);
  const { expression } = resolved;
  const selectedFailed = assets[resolved.pose.file] === 'failed';
  const pose = selectedFailed ? LUMI_POSES[direction] : resolved.pose;
  const ready = assets[pose.file] === 'ready';
  const face = resolved.sourceRestored && !selectedFailed
    ? 'Restored original pose'
    : state === 'idle' || state === 'moving' ? 'Original directional pose' : 'Motion and effects only';
  const facialArt = direction === 'up' ? 'Back view · no face visible'
    : resolved.sourceRestored && !selectedFailed ? 'Original face for this state'
      : state === 'idle' || state === 'moving' ? 'Original neutral face' : 'Neutral face · no matching expression artwork';
  const palette = auraPalettes[auraOverride === 'state' ? expression.palette : auraOverride];
  const offset = poseOffsets(pose);
  const nativeScale = pose.visual[0] / pose.native[0];
  const lanternX = (pose.lantern[0] - pose.ground[0]) * nativeScale;
  const lanternY = (pose.lantern[1] - pose.ground[1]) * nativeScale;

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const measure = () => setStageScale(element.clientWidth / 640 || 1);
    measure();
    if (typeof ResizeObserver !== 'function') return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  function reset() {
    playback.start(['idle']);
    setDirection('down'); setBackground('graveyard'); setEnlarge(false);
    setPaused(false); setSpeed(1); setPreviewReduced(false);
    setGlow(true); setShadow(true); setParticles(true);
    setAuraOverride('state'); setIntensity(1); setSequence(0);
  }

  const style = {
    '--lumi-aura': palette.color,
    '--lumi-accent': palette.accent,
    '--lumi-intensity': expression.intensity * intensity,
    '--lumi-hover': `${expression.motion.period / speed}ms`,
    '--lumi-breathe': `${7100 / speed}ms`,
    '--lumi-effect': `${expression.previewMs / speed}ms`,
    '--lumi-lift': `${-expression.motion.lift}px`,
    '--lumi-tilt': `${direction === 'left' ? -expression.motion.tilt : expression.motion.tilt}deg`,
    '--lumi-lantern-x': `${lanternX}px`,
    '--lumi-lantern-y': `${lanternY}px`,
    '--studio-scale': stageScale * (enlarge ? 3 : 1),
  } as CSSProperties;

  return (
    <main className="pw-root lumi-studio">
      <header className="lumi-studio__header">
        <div>
          <a href="?view=world&lumi=directional">Back to the graveyard</a>
          <h1>Lumi Expression Studio</h1>
          <p>Local visual previews. No screenshot, AI, approval, or delivery actions run here.</p>
        </div>
        <button type="button" className="pw-btn" onClick={reset}>Reset studio</button>
      </header>

      <div className="lumi-studio__workspace">
        <section aria-label="Character preview" className="lumi-studio__preview">
          <div className="lumi-studio__bar">
            <label>Background <select aria-label="Background" value={background} onChange={(event) => setBackground(event.currentTarget.value as Background)}>
              {Object.entries(backgrounds).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select></label>
            <button className="pw-btn" type="button" aria-pressed={enlarge} onClick={() => setEnlarge((value) => !value)}>
              {enlarge ? 'Gameplay scale' : 'Enlarge character'}
            </button>
          </div>
          <div className="lumi-studio__stage" ref={stage} data-background={background} data-enlarged={enlarge}>
            {background === 'graveyard' && <img className="pw-world-art" src={backdrops.graveyard} alt="" />}
            <div className="lumi-studio__anchor" style={style}>
              <div className="pw-lumi pw-lumi-expression-art" key={frameKey} role="img"
                aria-label={`Lumi, ${expression.label.toLowerCase()}, facing ${LUMI_FACING_LABEL[direction].toLowerCase()}`}
                data-studio-state={state} data-behavior={expression.behavior} data-art-paused={paused} data-expression-reduced={reduced}>
                <SpatialArt loaded={ready} shadow={shadow} light={glow && intensity > 0}
                  lightAt={{ x: offset.lightX, y: offset.lightY }}>
                  {glow && ready && intensity > 0 && <span className="pw-lumi-expression-aura" aria-hidden="true" />}
                  <img className="pw-lumi__restored pw-lumi__directional" key={pose.file} src={assetUrl(pose)}
                    style={{ left: offset.left, top: offset.top, width: pose.visual[0], height: pose.visual[1] }}
                    width={pose.native[0]} height={pose.native[1]} alt="" hidden={!ready} draggable={false}
                    onLoad={() => setAssets((known) => known[pose.file] === 'ready' ? known : { ...known, [pose.file]: 'ready' })}
                    onError={() => setAssets((known) => known[pose.file] === 'failed' ? known : { ...known, [pose.file]: 'failed' })} />
                </SpatialArt>
                {ready && particles && cues[expression.effect].length > 0 && (
                  <span className="pw-lumi-expression-effect" data-effect={expression.effect} aria-hidden="true">
                    {cues[expression.effect].map((glyph, index) => <i key={index}>{glyph}</i>)}
                  </span>
                )}
              </div>
            </div>
          </div>
          <dl className="lumi-studio__inspection" aria-label="Current asset information">
            <div><dt>State</dt><dd>{expression.label} · {LUMI_FACING_LABEL[direction]}</dd></div>
            <div><dt>Artwork</dt><dd>{ready ? face : 'SVG loading or error fallback'}</dd></div>
            <div><dt>Asset</dt><dd>{ready ? pose.file : assets[pose.file] === 'failed' ? 'Local image unavailable' : 'Loading local image'}</dd></div>
            <div><dt>Motion</dt><dd>Procedural · {expression.behavior === 'one-shot' ? 'one shot' : 'loop'}</dd></div>
            <div><dt>Face</dt><dd>{ready ? facialArt : 'Source face unavailable'}</dd></div>
            <div className="lumi-studio__notes">
              <dt>Availability</dt>
              <dd>{selectedFailed && 'The selected cutout could not load. '}{expression.missing}</dd>
            </div>
          </dl>
        </section>

        <aside aria-label="Studio controls" className="lumi-studio__controls">
          <fieldset>
            <legend>Expression and direction</legend>
            <label>State <select aria-label="Expression state" value={state} onChange={(event) => {
              setPaused(false); playback.select(event.currentTarget.value as ExpressionState);
            }}>
              {expressionStates.map((value) => <option key={value} value={value}>{expressionRegistry[value].label}</option>)}
            </select></label>
            <label>Facing <select aria-label="Facing direction" value={direction} onChange={(event) => setDirection(event.currentTarget.value as Facing)}>
              {LUMI_DIRECTIONS.map((value) => <option key={value} value={value}>{LUMI_FACING_LABEL[value]}</option>)}
            </select></label>
          </fieldset>
          <fieldset>
            <legend>Animation</legend>
            <div className="lumi-studio__buttons">
              <button type="button" className="pw-btn" onClick={() => setPaused((value) => !value)}>{paused ? 'Resume' : 'Pause'}</button>
              <button type="button" className="pw-btn" onClick={() => { setPaused(false); playback.replay(); }}>Replay</button>
            </div>
            <label>Speed <output>{speed.toFixed(2)}×</output>
              <input aria-label="Animation speed" type="range" min=".25" max="2" step=".25" value={speed}
                onChange={(event) => setSpeed(event.currentTarget.valueAsNumber)} />
            </label>
            <label className="lumi-studio__toggle"><input type="checkbox" checked={reduced} disabled={osReduced}
              onChange={(event) => setPreviewReduced(event.currentTarget.checked)} />
              {osReduced ? 'System reduced motion' : 'Preview reduced motion'}
            </label>
          </fieldset>
          <fieldset>
            <legend>Lighting and effects</legend>
            <div className="lumi-studio__toggles">
              <label className="lumi-studio__toggle"><input type="checkbox" checked={glow} onChange={(event) => setGlow(event.currentTarget.checked)} /> Lantern glow</label>
              <label className="lumi-studio__toggle"><input type="checkbox" checked={shadow} onChange={(event) => setShadow(event.currentTarget.checked)} /> Ground shadow</label>
              <label className="lumi-studio__toggle"><input type="checkbox" checked={particles} onChange={(event) => setParticles(event.currentTarget.checked)} /> Particles</label>
            </div>
            <label>Aura <select aria-label="Lantern aura" value={auraOverride} onChange={(event) => setAuraOverride(event.currentTarget.value as AuraPalette | 'state')}>
              <option value="state">Use state palette</option>
              {Object.entries(auraPalettes).map(([value, paletteValue]) => <option key={value} value={value}>{paletteValue.label}</option>)}
            </select></label>
            <label><span><i className="lumi-studio__swatch" style={{ background: palette.color }} /> {palette.label}</span><output>{Math.round(intensity * 100)}%</output>
              <input aria-label="Light intensity" type="range" min="0" max="1.5" step=".1" value={intensity}
                onChange={(event) => setIntensity(event.currentTarget.valueAsNumber)} />
            </label>
          </fieldset>
          <fieldset>
            <legend>Simulated sequences</legend>
            <label>Sequence <select aria-label="Preview sequence" value={sequence} onChange={(event) => setSequence(Number(event.currentTarget.value))}>
              {previewSequences.map(({ label }, index) => <option key={label} value={index}>{label}</option>)}
            </select></label>
            <button type="button" className="pw-btn" onClick={() => {
              setPaused(false); playback.start(previewSequences[sequence].states);
            }}>Play sequence</button>
            {playback.steps > 1 && <p className="lumi-studio__progress" role="status">
              {paused && 'Paused · '}{expression.label} · {playback.step}/{playback.steps}{!playback.running && ' · Complete'}
            </p>}
          </fieldset>
        </aside>
      </div>
    </main>
  );
}
