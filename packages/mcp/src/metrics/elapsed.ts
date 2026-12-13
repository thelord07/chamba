/**
 * metrics/elapsed.ts — CHAMBA-026 (G3/T-M2)
 *
 * `elapsed` en las respuestas de `chamba_task` y `chamba_task_metrics`.
 * Sale de `inflight.startedAt` (el timestamp de `chamba_task_metrics(start)`),
 * nunca del documento de tarea (`TaskDoc` solo tiene `date` con granularidad
 * de día — inútil para tiempo transcurrido).
 *
 * `readElapsed` hace IO (listInflightIds + readInflight) para los llamadores
 * que NO tienen el inflight ya en mano (chamba_task). `computeElapsed` es
 * puro — para los llamadores que SÍ lo tienen cargado (chamba_task_metrics,
 * que ya hizo `readInflight` en su propio handler; evita una lectura extra).
 *
 * Regla D-9 / hot-path: nunca toma ningún mutex (las escrituras de inflight
 * ya son atómicas tmp+rename — leer sin lock es seguro) y nunca se llama
 * dentro de la sección crítica de `taskMutex`/`metricsMutex`. Cualquier
 * error se traga — el campo se omite, nunca hace fallar la respuesta.
 */

import { formatElapsed, normalizeWorkItemId } from '@chamba/core';
import type { Services } from '../services.js';
import { listInflightIds, readInflight } from './inflight-store.js';

export interface Elapsed {
  ms: number;
  human: string;
  startedAt: string;
  source: 'metrics_start';
}

export function computeElapsed(startedAt: string, nowIso: string): Elapsed {
  const ms = Math.max(0, Date.parse(nowIso) - Date.parse(startedAt));
  return { ms, human: formatElapsed(ms), startedAt, source: 'metrics_start' };
}

/**
 * Lee el inflight de `workItem` (match por `normalizeWorkItemId`, igual que
 * `finalizeClose`) y calcula `elapsed`. `undefined` ante cualquier fallo o
 * ausencia de inflight — NUNCA `0` ni `null` (eso significaría "cero
 * transcurrido", distinto de "no hay inflight que medir").
 */
export async function readElapsed(
  services: Services,
  wsRoot: string,
  workItem: string,
): Promise<Elapsed | undefined> {
  try {
    const normalizedTarget = normalizeWorkItemId(workItem);
    const ids = await listInflightIds(services, wsRoot);
    const matches = ids.filter((id) => normalizeWorkItemId(id) === normalizedTarget);
    if (matches.length !== 1) return undefined;
    const inflight = await readInflight(services, wsRoot, matches[0] as string);
    if (!inflight?.startedAt) return undefined;
    return computeElapsed(inflight.startedAt, services.clock.now().toISOString());
  } catch {
    return undefined;
  }
}

/** Línea de texto para el modelo que ignora `structuredContent` (G3). */
export function elapsedLine(elapsed: Elapsed): string {
  return `⏱ transcurrido: ${elapsed.human} (desde el start de métricas).`;
}
