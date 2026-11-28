import { getActionPlan, getLatestActionPlan } from './tools';

function shareWhilePending<T>(read: (id: number) => Promise<T>) {
  const pending = new Map<number, Promise<T>>();
  return (id: number): Promise<T> => {
    const existing = pending.get(id);
    if (existing) return existing;
    const request = read(id).finally(() => pending.delete(id));
    pending.set(id, request);
    return request;
  };
}

/** Share concurrent entry reads within one mounted world. Settled data is never cached. */
export function createInitialPlanReads() {
  return {
    latest: shareWhilePending(getLatestActionPlan),
    current: shareWhilePending(getActionPlan),
  };
}

export type InitialPlanReads = ReturnType<typeof createInitialPlanReads>;
