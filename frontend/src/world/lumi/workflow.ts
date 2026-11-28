import type { Execution } from '../../api/tools';
import type { GhostView } from '../model/ghostView';
import { planExecutions, type RecordStatus } from '../model/lifecycle';
import type { CharacterState, LumiActivity } from './character';
import type { Facing } from './lumiController';
import type { ExpressionState } from './expressions';

type Attention = 'confused' | 'concerned';
export type Feedback = 'greeting' | 'curious' | 'blessing' | 'celebrating';
export type GreetingEffect = 'summon' | 'awaken';
export type Cue = { key: string; mood: Feedback; at: number; greetingEffect?: GreetingEffect };
export const cueDuration: Record<Feedback, number> = { greeting: 1700, curious: 1100, blessing: 1850, celebrating: 1750 };
const priority: Record<Feedback, number> = { curious: 0, greeting: 1, blessing: 2, celebrating: 2 };

export function acceptCue(cue: Cue | null, next: Cue): Cue {
  if (cue && next.at < cue.at + cueDuration[cue.mood] && priority[cue.mood] > priority[next.mood]) return cue;
  return next;
}

export function rememberCue(seen: Set<string>, key?: string) {
  if (key === undefined) return true;
  if (seen.has(key)) return false;
  seen.add(key);
  return true;
}

export function verifiedSuccess(execution: Execution) {
  return execution.status === 'succeeded' && execution.receipt?.verified === true;
}

/** The existing ledger remains authoritative. A poll snapshot wins for its own execution ID. */
function knownExecutions(record: RecordStatus) {
  const byId = new Map(planExecutions(record.plan).map((execution) => [execution.executionId, execution]));
  if (record.execution) byId.set(record.execution.executionId, record.execution);
  return [...byId.values()].sort((a, b) => b.executionId - a.executionId);
}

export function workspaceLumi(ghosts: readonly GhostView[], records: Record<number, RecordStatus>, selectedId?: number) {
  const ids = ghosts.map(({ id }) => id).sort((a, b) => a === selectedId ? -1 : b === selectedId ? 1 : a - b);
  let work: { mood: LumiActivity; text: string; rank: number; screenshotId: number } | undefined;
  let attention: { mood: Attention; text: string; rank: number } | undefined;
  let waiting: { text: string; rank: number } | undefined;
  for (const id of ids) {
    const record = records[id] ?? {};
    const plan = record.plan;
    const executions = knownExecutions(record);
    const running = record.executionStatusUnknown ? undefined :
      (executions.find((e) => e.status === 'executing') ?? executions.find((e) => e.status === 'reserved'));
    const app = running && plan?.versionId === running.versionId
      ? plan.actions.find((action) => action.index === running.actionIndex && action.tool === running.tool)?.appLabel
      : undefined;
    const nextWork = running ? {
      mood: 'delivering', screenshotId: id, rank: running.status === 'executing' ? 4 : 3,
      text: running.status === 'executing' ? `Executing an approved action${app ? ` in ${app}` : ''}.`
        : `Execution pending after Run confirmation${app ? ` for ${app}` : ''}.`,
    } as const :
      record.revive === 'analyzing' ? { mood: 'analyzing', screenshotId: id, text: 'Analyzing a screenshot with consent.', rank: 2 } as const :
      record.planning && record.planningOutcome !== 'unknown' ? { mood: 'thinking', screenshotId: id, text: 'Generating an action plan.', rank: 1 } as const : undefined;
    if (nextWork && (!work || nextWork.rank > work.rank)) work = nextWork;

    const unknown = record.dispatchUnconfirmed || record.executionStatusUnknown || executions.some((e) => e.status === 'unknown');
    const latestByAction = new Map<number, Execution>();
    for (const e of executions) {
      if ((!plan || e.versionId === plan.versionId) && !latestByAction.has(e.actionIndex)) latestByAction.set(e.actionIndex, e);
    }
    const outcomes = [...latestByAction.values()];
    const failed = outcomes.find((e) => e.status === 'failed' || e.status === 'rejected');
    const nextAttention = unknown ? { mood: 'concerned', text: 'Execution outcome unknown. Check the execution record.', rank: 4 } as const :
      record.revive === 'unknown' ? { mood: 'concerned', text: 'Analysis outcome unknown. Check Revive status.', rank: 4 } as const :
      record.planningOutcome === 'unknown' ? { mood: 'concerned', text: 'Planning outcome could not be confirmed. Check the Action Card.', rank: 4 } as const :
      record.revive === 'failed' ? { mood: 'concerned', text: 'Screenshot analysis failed.', rank: 3 } as const :
      record.planningOutcome === 'failed' ? { mood: 'concerned', text: 'Plan generation failed. See the Action Card for details.', rank: 3 } as const :
      record.executionRejected || failed
        ? { mood: 'concerned', text: failed?.status === 'failed' ? 'The action was not sent.' : 'The action was rejected. See the execution record.', rank: 3 } as const :
      plan?.decision === 'needs_clarification' || plan?.actions.some((a) => a.enabled && a.problems.length)
        ? { mood: 'confused', text: 'The plan needs your input. Review the question or flagged fields in the Action Card.', rank: 1 } as const : undefined;
    if (nextAttention && (!attention || nextAttention.rank > attention.rank)) attention = nextAttention;

    const unverified = outcomes.find((e) => e.status === 'succeeded' && !verifiedSuccess(e));
    const verified = outcomes.find(verifiedSuccess);
    const text = unverified
      ? (unverified.simulated ? 'Simulated action succeeded. Receipt not independently verified.' : 'Provider reported success for an action. Receipt not independently verified.')
      : verified ? (verified.simulated ? 'A receipt was verified for one simulated action.' : 'A receipt was verified for an individual action.')
      : plan?.decision === 'no_action' ? 'The plan recommends no action.'
      : plan?.approval.state === 'approved' ? 'Approved, awaiting a separate Run confirmation.'
      : plan?.decision === 'act' ? 'Awaiting review and approval.'
      : record.consent === false ? 'Awaiting AI consent.' : null;
    if (text) {
      const rank = outcomes.some((e) => e.status === 'succeeded') ? 2 : 1;
      if (!waiting || rank > waiting.rank) waiting = { text, rank };
    }
  }
  return { work, attention, waiting };
}

export function expressionKey(state: CharacterState): ExpressionState {
  return state.startsWith('moving-') ? 'moving' : state as Exclude<CharacterState, `moving-${Facing}`>;
}
