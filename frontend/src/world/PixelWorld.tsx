import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import './world.css';
import { createInitialPlanReads } from '../api/initialPlanReads';
import { useWorldGallery } from './data/useWorldGallery';
import { useWorldRecords } from './data/useWorldRecords';
import { deriveGhostViews } from './model/ghostView';
import { executionFor, ghostStage, ghostStages, type RecordStatus } from './model/lifecycle';
import { layoutGhosts } from './model/slots';
import type { OverlayId } from './model/locations';
import { expressionRegistry } from './lumi/expressions';
import { acceptCue, cueDuration, expressionKey, rememberCue, verifiedSuccess, workspaceLumi, type Cue, type Feedback, type GreetingEffect } from './lumi/workflow';
import type { MovementIntent } from './lumi/movementIntent';
import { lumiPreviewVariant } from './lumi/poseAssets';
import { SceneViewport } from './scene/SceneViewport';
import { useReducedMotion } from './scene/useReducedMotion';
import { LumiPortrait } from './hud/LumiPortrait';
import { Toolbar } from './hud/Toolbar';
import { WorldErrorBoundary } from './WorldErrorBoundary';
import { OverlayHost } from './overlays/OverlayHost';
import { ActionCard, type CardChoice } from './overlays/ActionCard';
import { QuickQueue } from './overlays/QuickQueue';
import { PortalInfo } from './overlays/PortalInfo';
import { CryptOverlay } from './overlays/CryptOverlay';
import { SettingsOverlay } from './overlays/SettingsOverlay';
import { UploadWell } from './overlays/UploadWell';
import { RecordRooms } from './overlays/RecordRooms';
import { LibraryNotes } from './overlays/LibraryNotes';
import type { PlanActivity } from '../shell/ActionPlanPanel';

const TITLES: Record<OverlayId, string> = {
  upload: 'Upload Well', calendar: 'Clock Tower', notes: 'Memory Library', altar: 'Approval Altar',
  crypt: 'Crypt', portal: 'Portal Hall', queue: 'Quick Queue', settings: 'Settings', lumi: 'Lumi',
};

const MOUSE_FOLLOW_KEY = 'sg.world.mouseFollow';

type Open = { kind: OverlayId } | { kind: 'card'; id: number; choice: CardChoice; previous: OverlayId | null };

export default function PixelWorld() {
  const gallery = useWorldGallery();
  const [opened, setOpened] = useState<Open | null>(null);
  const [cue, setCue] = useState<Cue | null>(null);
  const seen = useRef(new Set<string>());
  const greeted = useRef(false);
  const [sleeping, setSleeping] = useState(false);
  const [fresh, setFresh] = useState<number[]>([]);
  const [discoveryIds, setDiscoveryIds] = useState<number[]>([]);
  const [intent, setIntent] = useState<MovementIntent>('idle');
  const [transition, setTransition] = useState('');
  const reducedMotion = useReducedMotion();
  const [mouseFollow, setMouseFollow] = useState(() => {
    try { return window.localStorage.getItem(MOUSE_FOLLOW_KEY) !== 'off'; }
    catch { return true; }
  });
  const changeMouseFollow = (enabled: boolean) => {
    setMouseFollow(enabled);
    try { window.localStorage.setItem(MOUSE_FOLLOW_KEY, enabled ? 'on' : 'off'); }
    catch { /* The preference still applies for this page. */ }
  };
  const [artPreview, setArtPreview] = useState(() => import.meta.env.DEV
    ? lumiPreviewVariant(new URLSearchParams(window.location.search).get('lumi'))
    : null);
  const freshTimer = useRef(0);
  const transitionTimer = useRef(0);
  const opener = useRef<HTMLElement | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const slots = useRef(new Map<number, number>());
  const synthetic = gallery.mode !== 'live';

  const initialPlanReads = useMemo(createInitialPlanReads, []);
  const targets = gallery.screenshots.filter((shot) => shot.state === 'active')
    .map((shot) => `${shot.screenshotId}:${shot.analysis ? 'yes' : 'no'}`).sort().join(',');
  const { records, loading: recordsLoading, error: recordsError, refresh: refreshRecords, update, watchRevive } =
    useWorldRecords(targets, !synthetic && !gallery.loading, opened?.kind === 'card' ? opened.id : null, gallery.refresh, initialPlanReads);
  const byId = useMemo(() => new Map(gallery.screenshots.map((shot) => [shot.screenshotId, shot])), [gallery.screenshots]);
  const ghosts = useMemo(() => deriveGhostViews(gallery.screenshots).map((ghost) => {
    const shot = byId.get(ghost.id);
    const status = records[ghost.id];
    const stage = shot && ghostStage(shot, status, fresh.includes(ghost.id));
    const plan = status?.plan;
    const unverified = stage === 'succeeded' && plan && plan.actions.some((action) => {
      const result = executionFor(plan, action.tool);
      return action.enabled && result && !verifiedSuccess(result);
    });
    return { ...ghost, stage, label: unverified ? 'Success reported · receipt unverified' : stage ? ghostStages[stage].label : ghost.label,
      tools: plan?.actions.map((action) => action.argumentBlock) };
  }), [byId, fresh, gallery.screenshots, records]);
  const layout = useMemo(() => layoutGhosts(ghosts, slots.current), [ghosts]);
  const archived = useMemo(() => gallery.screenshots.filter((shot) => shot.state === 'archived'), [gallery.screenshots]);

  const react = useCallback((mood: Feedback, key?: string, greetingEffect?: GreetingEffect) => {
    if (!rememberCue(seen.current, key)) return;
    const at = performance.now();
    const next = { mood, at, key: key ?? `${mood}:${at}`, greetingEffect };
    setCue((current) => acceptCue(current, next));
  }, []);
  useEffect(() => {
    if (!cue) return;
    const timer = window.setTimeout(() => setCue((active) => active === cue ? null : active),
      Math.max(0, cue.at + cueDuration[cue.mood] - performance.now()));
    return () => window.clearTimeout(timer);
  }, [cue]);
  useEffect(() => {
    if (gallery.loading || greeted.current) return;
    greeted.current = true;
    const sessionKey = `sg.world.greeted.${gallery.mode}`;
    try {
      if (sessionStorage.getItem(sessionKey)) return;
      sessionStorage.setItem(sessionKey, 'yes');
    } catch { /* The current mount still guards against rerenders. */ }
    react('greeting', 'entry');
  }, [gallery.loading, gallery.mode, react]);
  useEffect(() => () => { window.clearTimeout(freshTimer.current); window.clearTimeout(transitionTimer.current); }, []);

  useEffect(() => {
    // Hydration fills plan history, not this live observation slot. It can inform
    // the status, but can't replay an old celebration.
    for (const ghost of ghosts) {
      const { execution, plan } = records[ghost.id] ?? {};
      if (execution && plan?.isCurrent && plan.versionId === execution.versionId &&
          plan.actions.some((a) => a.index === execution.actionIndex && a.tool === execution.tool) && verifiedSuccess(execution)) {
        react('celebrating', `verified:${ghost.id}:${execution.versionId}:${execution.actionIndex}:${execution.executionId}`);
      }
    }
  }, [ghosts, records, react]);

  const flash = (state: string) => {
    setTransition(state);
    window.clearTimeout(transitionTimer.current);
    transitionTimer.current = window.setTimeout(() => setTransition(''), 420);
  };
  const viewport = () => rootRef.current?.querySelector<HTMLElement>('[role="application"]') ?? null;
  const openTool = (kind: OverlayId, source: HTMLElement | null) => {
    opener.current = source ?? viewport();
    if (kind === 'lumi') react('curious');
    setOpened({ kind });
  };
  const openCard = (id: number, source: HTMLElement | null, choice: CardChoice = null) => {
    const previous = opened && opened.kind !== 'card' ? opened.kind : null;
    if (!previous) opener.current = source ?? viewport();
    react('curious');
    setOpened({ kind: 'card', id, choice, previous });
  };
  const close = () => {
    flash(opened?.kind === 'card' ? 'close-card' : 'return');
    setOpened(null);
    const source = opener.current;
    window.setTimeout(() => {
      if (source?.isConnected) source.focus();
      else viewport()?.focus();
    }, 0);
  };

  const planActivity = (id: number, activity: PlanActivity) => {
    if (activity.kind === 'plan') {
      update(id, { plan: activity.plan, planning: false, planningOutcome: undefined });
    } else if (activity.kind === 'planning') {
      update(id, { planning: activity.pending, planningOutcome: activity.outcome });
    } else if (activity.kind === 'approved') {
      react('blessing', `approval:${id}:${activity.artifactId}:${activity.versionId}`);
    } else if (activity.kind === 'dispatch-unconfirmed') {
      update(id, { dispatchUnconfirmed: true });
    } else if (activity.kind === 'execution-status-unavailable') {
      update(id, { executionStatusUnknown: true });
    } else if (activity.kind === 'execution-rejected') {
      update(id, { executionRejected: true });
    } else {
      update(id, { execution: activity.execution, dispatchUnconfirmed: false, executionRejected: false, executionStatusUnknown: false });
    }
  };

  const card = opened?.kind === 'card' ? opened : null;
  const cardGhost = card ? ghosts.find((ghost) => ghost.id === card.id) : null;
  const cardShot = card ? byId.get(card.id) ?? null : null;
  const title = !opened ? '' : opened.kind === 'card' ? 'Screenshot Action Card' : TITLES[opened.kind];
  const workflow = useMemo(() => workspaceLumi(ghosts, records, card?.id), [ghosts, records, card?.id]);
  const activity = workflow.work?.mood ?? null;
  const reaction = workflow.attention?.mood ?? cue?.mood ?? null;
  const expression = activity ?? reaction ?? (sleeping ? 'sleeping' : 'idle');
  const reactionAt = !activity && !workflow.attention && cue?.mood === expression ? cue.at : undefined;
  const greetingEffect = expression === 'greeting' ? cue?.greetingEffect : undefined;
  const waiting = ghosts.filter((ghost) => ghost.stage !== 'succeeded').length;
  const behavior = activity ? 'Focused on current work' : sleeping ? 'Resting'
    : intent === 'discovery' ? 'Watching the graveyard between visits'
    : intent === 'cursor' ? 'Mouse Follow pauses while this panel is open' : 'Keeping watch';
  const status = workflow.work?.text ?? workflow.attention?.text ?? workflow.waiting?.text ??
    (expression === 'celebrating' ? 'A receipt was verified for one action.' : 'Keeping watch');

  return (
    <div className="pw-root" data-testid="pixel-world" data-mode={gallery.mode} data-action-card={card ? true : undefined} data-transition={transition} ref={rootRef}>
      <div className="pw-exterior" aria-hidden={opened ? true : undefined} ref={(element) => { element?.toggleAttribute('inert', !!opened); }}>
        <WorldErrorBoundary>
          <SceneViewport layout={layout} selectedId={card?.id ?? null} demo={synthetic} controlsEnabled={!opened}
            mouseFollow={mouseFollow} reducedMotion={reducedMotion} artPreview={artPreview} onArtPreview={setArtPreview}
            onRest={setSleeping} onIntent={setIntent} discoveryIds={discoveryIds} focusId={workflow.work?.screenshotId} activity={activity} reaction={reaction} reactionAt={reactionAt} greetingEffect={greetingEffect} onSelectGhost={openCard}
            onOpenLocation={(location, source) => openTool(location.overlay, source)}
            onOpenLumi={(source) => openTool('lumi', source)}
            onOpenCrowd={(_crowd, source) => openTool('queue', source)} />
        </WorldErrorBoundary>
        <header className="pw-hud">
          <LumiPortrait ghostCount={waiting} restored={artPreview !== 'svg'}
            onOpen={(source) => openTool('lumi', source)} />
          <Toolbar onOpen={openTool} active={opened && opened.kind !== 'card' ? opened.kind : null} />
        </header>
        <h1 className="pw-sr">The Lantern Graveyard</h1>
        {gallery.loading && <p className="pw-world-status" role="status">Lighting the lanterns…</p>}
        {gallery.error && <div className="pw-world-status" role="alert">Screenshot records are unavailable. <button className="pw-btn" type="button" onClick={gallery.refresh}>Try again</button></div>}
        {gallery.mode === 'demo' && <p className="pw-mode" role="status">Demo Mode · {ghosts.length} sample {ghosts.length === 1 ? 'ghost' : 'ghosts'}</p>}
        <footer className="pw-status" aria-label="World controls">
          <span className="pw-status__mouse">Click buildings or ghosts{mouseFollow && !reducedMotion ? ' · Lumi follows your cursor' : ' · Mouse Follow off'}</span>
          <span className="pw-status__touch">Tap buildings or ghosts · Tap paths to guide Lumi</span>
          <span className="pw-status__keys"><kbd>WASD</kbd> or <kbd>↑↓←→</kbd> Move · <kbd>E</kbd> Nearby · <kbd>Esc</kbd> Close</span>
        </footer>
      </div>
      {opened && (
        <OverlayHost key={card ? `card-${card.id}` : opened.kind} kind={opened.kind} title={title} label={cardGhost ? `${title} · ${cardGhost.filename}` : undefined} onClose={close}
          onBack={card?.previous ? () => { if (card.previous) setOpened({ kind: card.previous }); } : undefined}
          expression={expression} reactionAt={reactionAt} greetingEffect={greetingEffect}
          companionStatus={card && workflow.work && workflow.work.screenshotId !== card.id ? `Elsewhere in the graveyard: ${status}` : status}>
          {gallery.mode === 'fallback' && <p role="status">The workspace is unavailable. Return to the graveyard to retry.</p>}
          {card ? (
            cardGhost ? (
              <ActionCard initialPlanReads={initialPlanReads} ghost={cardGhost} shot={cardShot} synthetic={synthetic} initialChoice={card.choice} onChanged={gallery.refresh}
                onArchived={() => {
                  setDiscoveryIds((ids) => ids.filter((id) => id !== card.id));
                  gallery.refresh(); close(); flash('archive');
                }}
                onStatus={(status) => update(card.id, status)}
                onActivity={(status) => planActivity(card.id, status)}
                onRevive={(state: RecordStatus['revive'], operationId) => {
                  update(card.id, { revive: state });
                  watchRevive(card.id, operationId);
                }} />
            ) : <p role="status">{fresh.includes(card.id) ? 'Loading the uploaded screenshot…' : 'This screenshot is no longer in the graveyard.'}</p>
          ) : opened.kind === 'lumi' ? (
            <div className="pw-lumi-status">
              <dl>
                <div><dt>Expression</dt><dd>{expressionRegistry[expressionKey(expression)].label}</dd></div>
                <div><dt>Current state</dt><dd role="status">{status}</dd></div>
                {behavior !== status && <div><dt>Companion</dt><dd>{behavior}</dd></div>}
                {workflow.work && workflow.attention && <div><dt>Needs attention</dt><dd>{workflow.attention.text}</dd></div>}
                <div><dt>Waiting screenshots</dt><dd>{gallery.loading ? 'Loading…' : gallery.error ? 'Unavailable' : waiting}</dd></div>
              </dl>
              <p>{activity ? 'Lumi reflects work already in progress.' : 'Lumi keeps the lanterns lit while you decide what to do with your screenshots.'}</p>
            </div>
          ) : opened.kind === 'queue' ? (
            <QuickQueue ghosts={ghosts} showListLink onPick={openCard} />
          ) : opened.kind === 'upload' ? (
            <UploadWell synthetic={synthetic} onPick={openCard} onUploaded={(newIds) => {
              gallery.refresh();
              if (!newIds.length) return;
              setFresh(newIds);
              setDiscoveryIds((seen) => [...new Set([...seen, ...newIds])].slice(-20));
              react('greeting', `upload:${newIds.join(',')}`, 'summon');
              window.clearTimeout(freshTimer.current);
              freshTimer.current = window.setTimeout(() => setFresh([]), 4200);
            }} />
          ) : opened.kind === 'crypt' ? (
            <CryptOverlay archived={archived} synthetic={synthetic} loading={gallery.loading} onChanged={gallery.refresh}
              onRestored={(restoredId) => {
                setDiscoveryIds((ids) => ids.filter((id) => id !== restoredId));
                react('greeting', undefined, 'awaken'); flash('restore');
              }} />
          ) : opened.kind === 'settings' ? <SettingsOverlay synthetic={synthetic} mouseFollow={mouseFollow} reducedMotion={reducedMotion} onMouseFollow={changeMouseFollow} /> : (
            <>
              {opened.kind === 'portal' && <PortalInfo synthetic={synthetic} />}
              {opened.kind === 'notes' && !synthetic && <LibraryNotes />}
              <RecordRooms room={opened.kind as 'portal' | 'altar' | 'notes' | 'calendar'} ghosts={ghosts}
                records={records} loading={recordsLoading || gallery.loading} error={recordsError ?? gallery.error} onRefresh={refreshRecords}
                onPick={(id, source, choice) => openCard(id, source, choice ?? (opened.kind === 'altar' ? 'review_plan' : opened.kind === 'portal' ? 'deliver' : null))} />
            </>
          )}
        </OverlayHost>
      )}
    </div>
  );
}
