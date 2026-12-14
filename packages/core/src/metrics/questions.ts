/**
 * metrics/questions.ts — CHAMBA-028
 *
 * Questions asked at the clarification gate, aggregated per ticket: how many,
 * who answered (Cowork through domi, or the user in the console) and how long it
 * took. Pure logic, no Node APIs. Closed enums and numbers only — never the
 * text of a question or an answer (rule §3.3 of CHAMBA-020).
 */

import type { QuestionAnswerer } from '../tasks/domi-questions.js';

export interface QuestionsRecord {
  count: number;
  byAnsweredBy: Partial<Record<QuestionAnswerer, number>>;
  /** Sum of ask → answer latencies, in ms. */
  totalLatencyMs: number;
  /** Longest single ask → answer latency, in ms. */
  maxLatencyMs: number;
}

export function emptyQuestions(): QuestionsRecord {
  return { count: 0, byAnsweredBy: {}, totalLatencyMs: 0, maxLatencyMs: 0 };
}

/**
 * Add one answered question. Invariant: `count === Σ byAnsweredBy`. A
 * negative or non-finite latency counts as 0 (a clock that went backwards
 * never makes the total shrink).
 */
export function applyQuestion(
  prev: QuestionsRecord | undefined,
  e: { answeredBy: QuestionAnswerer; latencyMs: number },
): QuestionsRecord {
  const base = prev ?? emptyQuestions();
  const latency = Number.isFinite(e.latencyMs) && e.latencyMs > 0 ? Math.round(e.latencyMs) : 0;
  return {
    count: base.count + 1,
    byAnsweredBy: {
      ...base.byAnsweredBy,
      [e.answeredBy]: (base.byAnsweredBy[e.answeredBy] ?? 0) + 1,
    },
    totalLatencyMs: base.totalLatencyMs + latency,
    maxLatencyMs: Math.max(base.maxLatencyMs, latency),
  };
}
