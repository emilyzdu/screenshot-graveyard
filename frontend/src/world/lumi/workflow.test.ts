import { describe, expect, it } from 'vitest';
import type { ActionPlan, Execution } from '../../api/tools';
import type { GhostView } from '../model/ghostView';
import { acceptCue, rememberCue, verifiedSuccess, workspaceLumi } from './workflow';

const ghost = (id: number) => ({ id }) as GhostView;
const execution = (status: Execution['status'], receipt: Execution['receipt'] = null, over: Partial<Execution> = {}): Execution => ({
  status, receipt, executionId: 8, versionId: 13, actionIndex: 0, attempt: 1, tool: 'calendar',
  simulated: false, detail: null, createdAt: 'x', completedAt: null, ...over,
});
const plan = (over: Partial<ActionPlan> = {}): ActionPlan => ({
  decision: 'act', approval: { state: 'approved', approvedAt: null },
  actions: [], executions: [], versionId: 13, ...over,
} as ActionPlan);

describe('Lumi workflow projection', () => {
  it('consumes the same event key once and keeps a stronger cue through a casual click', () => {
    const seen = new Set<string>();
    expect(rememberCue(seen, 'approval:2:6:8')).toBe(true);
    expect(rememberCue(seen, 'approval:2:6:8')).toBe(false);
    expect(rememberCue(seen, 'approval:2:6:9')).toBe(true);
    const blessing = { key: 'approval:2:6:8', mood: 'blessing', at: 10 } as const;
    expect(acceptCue(blessing, { key: 'click', mood: 'curious', at: 110 })).toBe(blessing);
    expect(acceptCue(blessing, { key: 'click', mood: 'curious', at: 2000 }).mood).toBe('curious');
  });

  it('keeps approval and no-action neutral until an authoritative Run state appears', () => {
    const approved = workspaceLumi([ghost(2)], { 2: { plan: plan() } });
    expect(approved.work).toBeUndefined();
    expect(approved.waiting?.text).toMatch(/separate Run/);
    const noAction = workspaceLumi([ghost(2)], { 2: { plan: plan({ decision: 'no_action' }) } });
    expect(noAction.attention).toBeUndefined();
    expect(noAction.waiting?.text).toMatch(/no action/);
    const pending = workspaceLumi([ghost(2)], { 2: { plan: plan({ executions: [execution('reserved')] }) } });
    expect(pending.work).toMatchObject({ mood: 'delivering', text: expect.stringMatching(/pending/) });
  });

  it('picks ongoing delivery before analysis or planning and preserves unknown outcomes alongside it', () => {
    const status = workspaceLumi([ghost(5), ghost(4), ghost(2), ghost(1)], {
      1: { planning: true }, 2: { revive: 'analyzing' },
      4: { execution: execution('executing') }, 5: { dispatchUnconfirmed: true },
    }, 1);
    expect(status.work).toMatchObject({ mood: 'delivering', screenshotId: 4 });
    expect(status.attention).toMatchObject({ mood: 'concerned', text: expect.stringMatching(/unknown/) });
    expect(workspaceLumi([ghost(2)], { 2: { plan: plan({ decision: 'needs_clarification' }) } }).attention?.mood).toBe('confused');
  });

  it('keeps workflow focus deterministic for simultaneous work of the same priority', () => {
    const records = { 3: { planning: true }, 8: { planning: true } };
    expect(workspaceLumi([ghost(8), ghost(3)], records).work?.screenshotId).toBe(3);
    expect(workspaceLumi([ghost(3), ghost(8)], records, 8).work?.screenshotId).toBe(8);
  });

  it('keeps per-action failures and distinguishes matched, unmatched and unknown receipts', () => {
    const matched = execution('succeeded', { externalId: 'sample', url: null, verified: true });
    const unmatched = execution('succeeded', { externalId: 'sample', url: null, verified: false });
    expect(verifiedSuccess(matched)).toBe(true);
    expect(verifiedSuccess(unmatched)).toBe(false);
    expect(verifiedSuccess(execution('unknown', matched.receipt))).toBe(false);
    const failure = execution('rejected', null, { actionIndex: 1, executionId: 7 });
    const status = workspaceLumi([ghost(2)], { 2: { plan: plan({ executions: [failure, unmatched] }) } });
    expect(status.attention?.mood).toBe('concerned');
    expect(status.waiting?.text).toMatch(/not independently verified/);
    expect(workspaceLumi([ghost(2)], { 2: { plan: plan({ executions: [matched] }) } }).waiting?.text).toMatch(/individual action/);
  });
});
