import { useEffect, useRef, useState } from 'react';
import { expressionRegistry, type ExpressionState } from './expressions';

type Playback = { steps: readonly ExpressionState[]; index: number; revision: number };

export function usePlayback(speed: number, paused: boolean) {
  const [playback, setPlayback] = useState<Playback>({ steps: ['idle'], index: 0, revision: 0 });
  const progress = useRef({ revision: -1, index: -1, remaining: 0 });
  const { steps, index, revision } = playback;
  const state = steps[index];

  useEffect(() => {
    if (index === steps.length - 1) return;
    const cursor = progress.current;
    if (cursor.revision !== revision || cursor.index !== index) {
      cursor.revision = revision;
      cursor.index = index;
      cursor.remaining = expressionRegistry[state].previewMs;
    }
    if (paused) return;
    const started = performance.now();
    const timer = window.setTimeout(() => {
      setPlayback((active) => active.revision === revision && active.index === index
        ? { ...active, index: index + 1 } : active);
    }, cursor.remaining / speed);
    return () => {
      window.clearTimeout(timer);
      cursor.remaining = Math.max(0, cursor.remaining - (performance.now() - started) * speed);
    };
  }, [state, steps, index, revision, speed, paused]);

  const start = (next: readonly ExpressionState[]) => {
    setPlayback((active) => ({ steps: next, index: 0, revision: active.revision + 1 }));
  };
  return {
    state, frameKey: `${revision}:${index}`,
    step: index + 1, steps: steps.length, running: index < steps.length - 1,
    start,
    select: (next: ExpressionState) => start(expressionRegistry[next].behavior === 'one-shot' ? [next, 'idle'] : [next]),
    replay: () => start(steps),
  };
}
