import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LUMI_DIRECTIONS, LUMI_POSES } from '../poseAssets';
import { expressionRegistry, expressionStates, previewSequences, resolveExpression } from './expressions';
import { usePlayback } from './usePlayback';

describe('Expression Studio assets', () => {
  it('provides the twelve states and the seven visual sequences', () => {
    expect(expressionStates).toEqual([
      'idle', 'moving', 'curious', 'greeting', 'analyzing', 'thinking', 'confused',
      'blessing', 'delivering', 'celebrating', 'concerned', 'sleeping',
    ]);
    expect(previewSequences.map(({ states }) => states)).toEqual([
      ['idle', 'curious', 'greeting', 'idle'], ['idle', 'analyzing', 'thinking', 'idle'],
      ['thinking', 'confused', 'idle'], ['idle', 'blessing', 'idle'],
      ['blessing', 'delivering', 'celebrating', 'idle'], ['delivering', 'concerned', 'idle'],
      ['idle', 'sleeping', 'idle'],
    ]);
  });

  it('uses the source expression only in its original facing', () => {
    for (const state of expressionStates) {
      for (const facing of LUMI_DIRECTIONS) {
        const result = resolveExpression(state, facing);
        const matchingPose = expressionRegistry[state].pose?.facing === facing;
        expect(result.sourceRestored).toBe(matchingPose);
        const fallback = facing === 'down' && state !== 'moving' ? expressionRegistry.idle.pose : LUMI_POSES[facing];
        expect(result.pose).toBe(matchingPose ? expressionRegistry[state].pose : fallback);
        expect(result.pose.facing).toBe(facing);
      }
    }
    expect(resolveExpression('greeting', 'down').pose.file).toBe('lumi-greeting.png');
    expect(resolveExpression('confused', 'right').pose.file).toBe('lumi-confused.png');
    expect(resolveExpression('celebrating', 'down').pose.file).toBe('lumi-celebrating.png');
    expect(resolveExpression('sleeping', 'down').pose.file).toBe('lumi-sleeping.png');
  });
});

describe('Expression Studio playback', () => {
  afterEach(() => vi.useRealTimers());

  it('pauses, resumes at a new speed, and cancels the next step when unmounted', () => {
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout', 'performance'] });
    const { result, rerender, unmount } = renderHook(({ paused, speed }) => usePlayback(speed, paused),
      { initialProps: { paused: false, speed: 1 } });
    act(() => result.current.start(['blessing', 'delivering', 'celebrating', 'idle']));
    act(() => vi.advanceTimersByTime(850));
    rerender({ paused: true, speed: 1 });
    expect(vi.getTimerCount()).toBe(0);
    act(() => vi.advanceTimersByTime(3000));
    expect(result.current.state).toBe('blessing');

    rerender({ paused: false, speed: 2 });
    act(() => vi.advanceTimersByTime(499));
    expect(result.current.state).toBe('blessing');
    act(() => vi.advanceTimersByTime(1));
    expect(result.current.state).toBe('delivering');
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('returns a one-shot to idle, replays it, and cancels it on a new selection', () => {
    vi.useFakeTimers();
    const { result } = renderHook(() => usePlayback(1, false));
    act(() => result.current.select('greeting'));
    const firstKey = result.current.frameKey;
    act(() => vi.advanceTimersByTime(expressionRegistry.greeting.previewMs));
    expect(result.current.state).toBe('idle');
    expect(result.current.running).toBe(false);

    act(() => result.current.replay());
    expect(result.current.state).toBe('greeting');
    expect(result.current.frameKey).not.toBe(firstKey);
    act(() => result.current.select('sleeping'));
    act(() => vi.advanceTimersByTime(10_000));
    expect(result.current.state).toBe('sleeping');
    expect(vi.getTimerCount()).toBe(0);
  });
});
