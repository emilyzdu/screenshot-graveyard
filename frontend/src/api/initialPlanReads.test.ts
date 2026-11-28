import { afterEach, describe, expect, it, vi } from 'vitest';
import { createInitialPlanReads } from './initialPlanReads';

afterEach(() => vi.unstubAllGlobals());

describe('concurrent opening reads', () => {
  it('shares gallery, card and reopened-card requests for each of 30 records', async () => {
    let finish!: () => void;
    const remaining = new Promise<void>((resolve) => { finish = resolve; });
    const fetcher = vi.fn(async () => {
      await remaining;
      return new Response(null, { status: 404 });
    });
    vi.stubGlobal('fetch', fetcher);

    const reads = createInitialPlanReads();
    const batch = Array.from({ length: 30 }, (_, index) => index + 1).flatMap((id) =>
      [reads.latest(id), reads.latest(id), reads.latest(id), reads.current(100 + id), reads.current(100 + id)]);
    expect(fetcher).toHaveBeenCalledTimes(60);
    finish();
    await Promise.all(batch);

    await reads.latest(1);
    await reads.current(101);
    expect(fetcher).toHaveBeenCalledTimes(62);
  });
});
