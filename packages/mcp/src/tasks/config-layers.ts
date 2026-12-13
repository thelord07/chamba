/**
 * tasks/config-layers.ts — CHAMBA-030
 *
 * The two config layers `verify` and the close gate trust (B9: ONLY
 * `<homedir>/.chamba/config.json` and `<wsRoot>/.chamba/config.json`, never a
 * repo's own config), read part by part with `readConfigLayer`. A broken role
 * no longer erases the layer's `repos.<repo>.verify`; whatever was dropped,
 * or a layer ignored as a whole, comes back in `problems` — never a silent
 * `undefined`.
 */

import {
  formatConfigDrops,
  joinPath,
  type ReadConfigLayerResult,
  type ReposConfig,
  readConfigLayer,
  WORKSPACE_DIR,
} from '@chamba/core';
import type { Services } from '../services.js';

const CONFIG_FILE = `${WORKSPACE_DIR}/config.json`;

export interface ReposLayers {
  /** Ordered least to most specific: global, then workspace. */
  layers: Array<ReposConfig | undefined>;
  /** One line per layer that is `partial` or `invalid`, in Spanish. */
  problems: string[];
}

/** One line describing a layer's errors, or `undefined` when it has none. */
export function describeConfigLayerProblem(
  label: string,
  path: string,
  result: ReadConfigLayerResult,
): string | undefined {
  if (result.status === 'invalid') {
    return `la config ${label} (${path}) tiene errores y se ignora entera: ${result.error}.`;
  }
  if (result.status === 'partial') {
    return `la config ${label} (${path}) tiene errores; se descartó ${formatConfigDrops(result.dropped).join('; ')}.`;
  }
  return undefined;
}

export async function readReposLayers(services: Services, wsRoot: string): Promise<ReposLayers> {
  const specs = [
    { label: 'global', path: joinPath(services.homedir, CONFIG_FILE) },
    { label: 'del workspace', path: joinPath(wsRoot, CONFIG_FILE) },
  ];
  const layers: Array<ReposConfig | undefined> = [];
  const problems: string[] = [];
  for (const spec of specs) {
    const result = await readConfigLayer(services.fs, spec.path);
    layers.push(
      result.status === 'applied' || result.status === 'partial' ? result.file : undefined,
    );
    const problem = describeConfigLayerProblem(spec.label, spec.path, result);
    if (problem) problems.push(problem);
  }
  return { layers, problems };
}
