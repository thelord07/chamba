/**
 * metrics/delegations.ts — CHAMBA-026 (G1a)
 *
 * Delegación solo con una razón con nombre (alcance B). Lógica pura, sin
 * Node APIs. Enums cerrados — nunca texto libre (regla §3.3 de 020).
 *
 * R6 (corrección de revisión): `DELEGATION_AGENTS` es el roster estricto de
 * A3, SIN `'other'`. Una delegación a un agente fuera del roster no valida
 * en el schema de mcp (tools/task-metrics.ts) y se pierde sin contarse — se
 * acepta el subconteo, documentado en el reporte del ticket.
 */

export const DELEGATION_AGENTS = [
  'planner',
  'implementer',
  'tester',
  'reviewer',
  'qa',
  'diagnostician',
] as const;

export type DelegationAgent = (typeof DELEGATION_AGENTS)[number];

export const DELEGATION_REASONS = [
  'exploration',
  'parallel_writers',
  'context_backstop',
  'independent_verifier',
  'cheaper_model',
] as const;

export type DelegationReason = (typeof DELEGATION_REASONS)[number];

export interface DelegationsRecord {
  count: number;
  byReason: Partial<Record<DelegationReason, number>>;
  byAgent: Partial<Record<DelegationAgent, number>>;
}

export function emptyDelegations(): DelegationsRecord {
  return { count: 0, byReason: {}, byAgent: {} };
}

/**
 * Suma una delegación al registro agregado. Invariante: `count === Σ
 * byReason === Σ byAgent`, siempre. `prev` ausente arranca desde vacío.
 */
export function applyDelegation(
  prev: DelegationsRecord | undefined,
  e: { agent: DelegationAgent; reason: DelegationReason },
): DelegationsRecord {
  const base = prev ?? emptyDelegations();
  return {
    count: base.count + 1,
    byReason: { ...base.byReason, [e.reason]: (base.byReason[e.reason] ?? 0) + 1 },
    byAgent: { ...base.byAgent, [e.agent]: (base.byAgent[e.agent] ?? 0) + 1 },
  };
}
