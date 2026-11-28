import { useEffect, useRef, type ReactNode } from 'react';
import { backdrops } from '../illustrated/art';
import type { OverlayId } from '../model/locations';
import { expressionRegistry } from '../lumi/expressions';
import { expressionKey, type GreetingEffect } from '../lumi/workflow';
import type { CharacterState } from '../lumi/character';
import { LumiSprite } from '../scene/LumiSprite';
import './roomInterior.css';

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

export function OverlayHost({ kind, title, label, onClose, onBack, children, expression, reactionAt, greetingEffect, companionStatus }: {
  kind: OverlayId | 'card'; title: string; label?: string; onClose: () => void; onBack?: () => void; children: ReactNode;
  expression: CharacterState;
  reactionAt?: number;
  greetingEffect?: GreetingEffect;
  companionStatus?: string;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const backAction = useRef(onBack ?? onClose);
  backAction.current = onBack ?? onClose;
  const interior = kind === 'card' || kind === 'settings' || kind === 'queue' || kind === 'lumi' ? null : backdrops[kind];
  const facing = kind === 'notes' || kind === 'altar' ? 'left'
    : kind === 'portal' ? 'down' : kind === 'crypt' ? 'up' : 'right';

  useEffect(() => { ref.current?.focus(); }, []);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) { event.preventDefault(); backAction.current(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const trap = (event: React.KeyboardEvent) => {
    if (event.key !== 'Tab' || !ref.current) return;
    const items = Array.from(ref.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter((item) =>
      !item.closest('[hidden], details:not([open]) :not(summary)'));
    if (!items.length) { event.preventDefault(); return; }
    const first = items[0], last = items[items.length - 1];
    if (event.shiftKey && (document.activeElement === first || document.activeElement === ref.current)) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && (document.activeElement === last || document.activeElement === ref.current)) { event.preventDefault(); first.focus(); }
  };

  if (interior) {
    return (
      <div ref={ref} className="pw-room-interior" data-interior={kind} role="dialog" aria-modal="true" aria-label={title}
        data-world-overlay="" tabIndex={-1} onKeyDown={trap}>
        <div className="pw-interior-scene" aria-hidden="true">
          <div className="pw-interior-scene__art">
            <img src={interior} alt="" draggable={false} />
            <div className="pw-interior-scene__lumi">
              <LumiSprite expression={expression} visualFacing={facing} reactionAt={reactionAt} greetingEffect={greetingEffect} />
            </div>
          </div>
        </div>
        <header className="pw-room-interior__header">
          <h2>{title}</h2>
          <button className="pw-btn pw-room-interior__return" type="button" onClick={onClose}>
            <span aria-hidden="true">←</span> Return to Graveyard
          </button>
        </header>
        <div className="pw-room-interior__panels">{children}</div>
      </div>
    );
  }

  return (
    <div className="pw-overlay-backdrop" data-room={kind}
      onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <div ref={ref} className={`pw-overlay pw-overlay--${kind}`} role="dialog" aria-modal="true"
        aria-label={label ?? title} data-world-overlay="" tabIndex={-1} onKeyDown={trap}>
        <div className="pw-overlay__head">
          <div className="pw-overlay__title">
            {expression !== 'idle' && kind !== 'lumi' && kind !== 'card' && <span className="pw-overlay__lumi-avatar" aria-hidden="true">
              <LumiSprite expression={expression} reactionAt={reactionAt} greetingEffect={greetingEffect} />
            </span>}
            <h2>{title}</h2>
          </div>
          <div className="pw-overlay__actions">
            {onBack && <button type="button" className="pw-overlay__close" onClick={onBack}>Back</button>}
            <button type="button" className="pw-overlay__close" onClick={onClose}>Close</button>
          </div>
        </div>
        {kind === 'card' && (
          <aside className="pw-card-companion" aria-label="Lumi companion">
            <div className="pw-card-companion__stage" aria-hidden="true">
              <LumiSprite expression={expression} reactionAt={reactionAt} greetingEffect={greetingEffect} />
            </div>
            <div className="pw-card-companion__caption">
              <p><strong>Lumi</strong> · {expressionRegistry[expressionKey(expression)].label}</p>
              <p role="status">{companionStatus}</p>
            </div>
          </aside>
        )}
        <div className="pw-overlay__body">
          <div className="pw-overlay__content">{children}</div>
        </div>
      </div>
    </div>
  );
}
