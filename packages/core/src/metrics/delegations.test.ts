import { describe, expect, it } from 'vitest';
import {
  applyDelegation,
  DELEGATION_AGENTS,
  DELEGATION_REASONS,
  type DelegationsRecord,
  emptyDelegations,
} from './delegations.js';

describe('emptyDelegations', () => {
  it('starts at zero', () => {
    expect(emptyDelegations()).toEqual({ count: 0, byReason: {}, byAgent: {} });
  });
});

describe('applyDelegation', () => {
  it('starts from empty when prev is undefined', () => {
    const next = applyDelegation(undefined, { agent: 'reviewer', reason: 'independent_verifier' });
    expect(next).toEqual({
      count: 1,
      byReason: { independent_verifier: 1 },
      byAgent: { reviewer: 1 },
    });
  });

  it('accumulates across calls and keeps count === Σ byReason === Σ byAgent', () => {
    let state: DelegationsRecord | undefined;
    state = applyDelegation(state, { agent: 'planner', reason: 'exploration' });
    state = applyDelegation(state, { agent: 'reviewer', reason: 'independent_verifier' });
    state = applyDelegation(state, { agent: 'planner', reason: 'exploration' });

    expect(state.count).toBe(3);
    const sumByReason = Object.values(state.byReason).reduce((s, v) => s + (v ?? 0), 0);
    const sumByAgent = Object.values(state.byAgent).reduce((s, v) => s + (v ?? 0), 0);
    expect(sumByReason).toBe(3);
    expect(sumByAgent).toBe(3);
    expect(state.byReason.exploration).toBe(2);
    expect(state.byAgent.planner).toBe(2);
    expect(state.byAgent.reviewer).toBe(1);
  });

  it('every DELEGATION_AGENTS/DELEGATION_REASONS combination maintains the invariant', () => {
    let state: DelegationsRecord | undefined;
    let i = 0;
    for (const agent of DELEGATION_AGENTS) {
      for (const reason of DELEGATION_REASONS) {
        state = applyDelegation(state, { agent, reason });
        i += 1;
      }
    }
    expect(state?.count).toBe(i);
    const sumByReason = Object.values(state?.byReason ?? {}).reduce((s, v) => s + (v ?? 0), 0);
    const sumByAgent = Object.values(state?.byAgent ?? {}).reduce((s, v) => s + (v ?? 0), 0);
    expect(sumByReason).toBe(i);
    expect(sumByAgent).toBe(i);
  });

  it('DELEGATION_AGENTS has no "other" — strict roster of A3 (R6)', () => {
    expect(DELEGATION_AGENTS).not.toContain('other');
    expect(DELEGATION_AGENTS).toEqual([
      'planner',
      'implementer',
      'tester',
      'reviewer',
      'qa',
      'diagnostician',
    ]);
  });
});
