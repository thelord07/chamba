import type { FilesystemPort } from '../ports/filesystem.js';
import { DEFAULT_CONFIG } from './defaults.js';
import { AGENT_ROLES } from './roles.js';
import { type ConfigDrop, type ConfigFile, parseChambaConfigLayer } from './schema.js';
import type { AgentConfig, ResolvedConfig } from './types.js';
import {
  mergeWorktreePartial,
  type PartialWorktreeConfig,
  resolveWorktreeConfig,
  type WorktreeConfig,
} from './worktrees.js';

/** Raised when a config is invalid and the caller asked to fail hard. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export type ConfigSourceKind = 'default' | 'global' | 'project';

/**
 * Where a layer came from and whether it applied. `partial` (CHAMBA-030): the
 * layer applied except the parts listed in `dropped`.
 */
export interface ConfigSource {
  kind: ConfigSourceKind;
  path?: string;
  status: 'applied' | 'partial' | 'missing' | 'invalid';
  error?: string;
  dropped?: ConfigDrop[];
}

export interface LoadConfigResult {
  config: ResolvedConfig;
  /** Resolved multi-repo worktree policy (defaults ← global ← project). */
  worktrees: WorktreeConfig;
  sources: ConfigSource[];
}

export interface LoadConfigOptions {
  /** Path to `~/.chamba/config.json`. */
  globalPath?: string;
  /** Path to `<cwd>/.chamba/config.json`. */
  projectPath?: string;
}

/**
 * Resolve the effective config by layering DEFAULT_CONFIG ← global ← project,
 * per role and per field. A missing file is skipped. A layer is read part by
 * part (CHAMBA-030): a broken role, repo or block is dropped on its own and
 * recorded in `dropped` (`partial`); only bad JSON, a bad `version` or an
 * unknown top-level key skip the whole layer (`invalid`). Loading never
 * throws, so a corrupt config can never take down the MCP server.
 */
export async function loadConfig(
  fs: FilesystemPort,
  opts: LoadConfigOptions = {},
): Promise<LoadConfigResult> {
  const sources: ConfigSource[] = [{ kind: 'default', status: 'applied' }];
  const config = cloneDefaults();
  let worktreesPartial: PartialWorktreeConfig = {};

  const layers: Array<{ kind: ConfigSourceKind; path?: string }> = [
    { kind: 'global', path: opts.globalPath },
    { kind: 'project', path: opts.projectPath },
  ];

  for (const layer of layers) {
    if (!layer.path) continue;
    const loaded = await readConfigLayer(fs, layer.path);
    if (loaded.status === 'missing') {
      sources.push({ kind: layer.kind, path: layer.path, status: 'missing' });
      continue;
    }
    if (loaded.status === 'invalid') {
      sources.push({ kind: layer.kind, path: layer.path, status: 'invalid', error: loaded.error });
      continue;
    }
    applyLayer(config, loaded.file);
    if (loaded.file.worktrees) {
      worktreesPartial = mergeWorktreePartial(worktreesPartial, loaded.file.worktrees);
    }
    sources.push({
      kind: layer.kind,
      path: layer.path,
      status: loaded.status,
      ...(loaded.status === 'partial' ? { dropped: loaded.dropped } : {}),
    });
  }

  return { config, worktrees: resolveWorktreeConfig(worktreesPartial), sources };
}

function cloneDefaults(): ResolvedConfig {
  const out = {} as ResolvedConfig;
  for (const role of AGENT_ROLES) {
    out[role] = { ...DEFAULT_CONFIG.defaults[role] };
  }
  return out;
}

function applyLayer(config: ResolvedConfig, file: ConfigFile): void {
  for (const part of [file.defaults, file.overrides]) {
    if (!part) continue;
    for (const role of AGENT_ROLES) {
      const patch = part[role];
      if (!patch) continue;
      config[role] = { ...config[role], ...stripUndefined(patch) };
    }
  }
}

function stripUndefined(patch: Partial<AgentConfig>): Partial<AgentConfig> {
  const out: Partial<AgentConfig> = {};
  if (patch.model !== undefined) out.model = patch.model;
  if (patch.effort !== undefined) out.effort = patch.effort;
  if (patch.reasoning_priority !== undefined) out.reasoning_priority = patch.reasoning_priority;
  return out;
}

export type ReadConfigLayerResult =
  | { status: 'missing' }
  | { status: 'invalid'; error: string }
  | { status: 'applied' | 'partial'; file: ConfigFile; dropped: ConfigDrop[] };

/**
 * Read one config file part by part (CHAMBA-030). Shared by `loadConfig` and
 * every caller that reads a single layer (verify, close gate, vault sync), so
 * none of them turns a typo in one role into a silently empty layer.
 */
export async function readConfigLayer(
  fs: FilesystemPort,
  path: string,
): Promise<ReadConfigLayerResult> {
  let text: string;
  try {
    if (!(await fs.exists(path))) return { status: 'missing' };
    text = await fs.readFile(path);
  } catch {
    return { status: 'missing' };
  }

  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    return { status: 'invalid', error: `invalid JSON: ${(e as Error).message}` };
  }

  return parseChambaConfigLayer(raw);
}

/** One line per dropped part: `overrides.implementer: model: unknown model 'x'`. */
export function formatConfigDrops(dropped: readonly ConfigDrop[]): string[] {
  return dropped.map((d) => `${d.path}: ${d.message}`);
}
