/**
 * parche/vault-config.ts — CHAMBA-022 (O1 — owner decision).
 *
 * Reads `vault.syncEvidence` from the SAME two config layers
 * `chamba_task verify` reads (B9): `<homedir>/.chamba/config.json` and
 * `<wsRoot>/.chamba/config.json`. Project wins over global; a missing or
 * invalid layer is skipped. CHAMBA-030: a layer is read part by part, so a
 * typo in a role's model no longer turns `vault.syncEvidence` off.
 * Default (absent in both layers): `false` — evidence images are excluded
 * from sync.
 */

import { joinPath, readConfigLayer, WORKSPACE_DIR } from '@chamba/core';
import type { Services } from '../services.js';
import { resolveWsRoot } from './resolve-ws-root.js';

const CONFIG_FILE = `${WORKSPACE_DIR}/config.json`;

async function readVaultSyncEvidence(
  services: Services,
  path: string,
): Promise<boolean | undefined> {
  const layer = await readConfigLayer(services.fs, path);
  if (layer.status !== 'applied' && layer.status !== 'partial') return undefined;
  return layer.file.vault?.syncEvidence;
}

/** Resolve the effective `vault.syncEvidence` flag (project layer wins over global). */
export async function resolveSyncEvidenceFlag(services: Services): Promise<boolean> {
  const wsRoot = await resolveWsRoot(services);
  const globalPath = joinPath(services.homedir, CONFIG_FILE);
  const projectPath = joinPath(wsRoot, CONFIG_FILE);

  const global = await readVaultSyncEvidence(services, globalPath);
  const project = await readVaultSyncEvidence(services, projectPath);
  return project ?? global ?? false;
}
