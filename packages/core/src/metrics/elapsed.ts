/**
 * metrics/elapsed.ts — CHAMBA-026 (G3)
 *
 * Formatea un tiempo transcurrido en milisegundos para mostrárselo al agente
 * ("dosificarse", en palabras del artículo de Anthropic) — sin presupuestos
 * ni cuentas regresivas, solo el reloj. Puro, sin Node APIs, sin reloj
 * propio (recibe `ms`, nunca llama a `Date.now()`).
 *
 * No reusa los `formatDuration` privados de task-metrics.ts/phase-summary.ts:
 * esos redondean a una sola unidad ("6m") y no están exportados.
 */

/** Clamp a 0: nunca negativo, nunca NaN (igual que `delta()` en task-phases.ts). */
function clampMs(ms: number): number {
  return Number.isFinite(ms) ? Math.max(0, ms) : 0;
}

/**
 * `< 60s → "42s"`; `< 1h → "12m 04s"`; `≥ 1h → "2h 07m"`.
 */
export function formatElapsed(ms: number): string {
  const totalSeconds = Math.floor(clampMs(ms) / 1000);

  if (totalSeconds < 60) return `${totalSeconds}s`;

  if (totalSeconds < 3600) {
    const m = Math.floor(totalSeconds / 60);
    const s = totalSeconds % 60;
    return `${m}m ${String(s).padStart(2, '0')}s`;
  }

  const h = Math.floor(totalSeconds / 3600);
  const m = Math.floor((totalSeconds % 3600) / 60);
  return `${h}h ${String(m).padStart(2, '0')}m`;
}
