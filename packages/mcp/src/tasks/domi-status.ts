/**
 * tasks/domi-status.ts — CHAMBA-028
 *
 * Whether chamba may send questions / a close notice to Cowork through domi:
 * the `domi` block of the chamba config (global, then workspace — the
 * workspace block replaces the global one, like `repos.<repo>`) plus whether
 * `<wsRoot>/.domi/config.json` has a `cowork.trigger_id`. chamba only checks
 * that the trigger id exists; its value is never read into a result.
 *
 * Whether the session actually has domi's tools is something only the
 * editor's model can see — the prompts check that part.
 */

import {
  DEFAULT_DOMI_CONFIG,
  type DomiConfig,
  joinPath,
  readConfigLayer,
  WORKSPACE_DIR,
} from '@chamba/core';
import type { Services } from '../services.js';

const CONFIG_FILE = `${WORKSPACE_DIR}/config.json`;
const DOMI_CONFIG_FILE = '.domi/config.json';

export interface DomiStatus extends DomiConfig {
  /** `.domi/config.json` exists and has a non-empty `cowork.trigger_id`. */
  coworkConfigured: boolean;
  /** `questions` is on AND Cowork is configured. */
  questionsEnabled: boolean;
  /** `closeNotice` is on AND Cowork is configured. */
  closeNoticeEnabled: boolean;
}

async function coworkConfigured(services: Services, wsRoot: string): Promise<boolean> {
  try {
    const path = joinPath(wsRoot, DOMI_CONFIG_FILE);
    if (!(await services.fs.exists(path))) return false;
    const raw = JSON.parse(await services.fs.readFile(path)) as unknown;
    if (typeof raw !== 'object' || raw === null) return false;
    const cowork = (raw as { cowork?: unknown }).cowork;
    if (typeof cowork !== 'object' || cowork === null) return false;
    const trigger = (cowork as { trigger_id?: unknown }).trigger_id;
    return typeof trigger === 'string' && trigger.trim() !== '';
  } catch {
    return false;
  }
}

export async function readDomiStatus(services: Services, wsRoot: string): Promise<DomiStatus> {
  let config: DomiConfig = DEFAULT_DOMI_CONFIG;
  for (const path of [joinPath(services.homedir, CONFIG_FILE), joinPath(wsRoot, CONFIG_FILE)]) {
    const layer = await readConfigLayer(services.fs, path);
    if ((layer.status === 'applied' || layer.status === 'partial') && layer.file.domi) {
      config = layer.file.domi;
    }
  }
  const configured = await coworkConfigured(services, wsRoot);
  return {
    ...config,
    coworkConfigured: configured,
    questionsEnabled: config.questions && configured,
    closeNoticeEnabled: config.closeNotice && configured,
  };
}
