import { describe, expect, it } from 'vitest';
import { applyQuestion, emptyQuestions } from './questions.js';

describe('applyQuestion', () => {
  it('counts by who answered and keeps total and max latency', () => {
    let r = applyQuestion(undefined, { answeredBy: 'cowork', latencyMs: 420000 });
    r = applyQuestion(r, { answeredBy: 'joys', latencyMs: 60000 });
    r = applyQuestion(r, { answeredBy: 'cowork', latencyMs: 30000 });
    expect(r).toEqual({
      count: 3,
      byAnsweredBy: { cowork: 2, joys: 1 },
      totalLatencyMs: 510000,
      maxLatencyMs: 420000,
    });
  });

  it('a negative or non-finite latency counts as 0', () => {
    const r = applyQuestion(emptyQuestions(), { answeredBy: 'joys', latencyMs: -5 });
    expect(applyQuestion(r, { answeredBy: 'joys', latencyMs: Number.NaN })).toMatchObject({
      count: 2,
      totalLatencyMs: 0,
      maxLatencyMs: 0,
    });
  });

  it('stores no text: only the documented numeric/enum keys', () => {
    const r = applyQuestion(undefined, { answeredBy: 'cowork', latencyMs: 1 });
    expect(Object.keys(r).sort()).toEqual([
      'byAnsweredBy',
      'count',
      'maxLatencyMs',
      'totalLatencyMs',
    ]);
  });
});
