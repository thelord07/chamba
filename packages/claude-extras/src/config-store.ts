import type {
  AgentConfig,
  AgentRole,
  ConfigDrop,
  ConfigFile,
  FilesystemPort,
  PartialWorktreeConfig,
  PresetName,
} from '@chamba/core';
import {
  ConfigError,
  DEFAULT_CONFIG,
  dirname,
  mergeWorktreePartial,
  PRESETS,
  parseChambaConfigLayer,
} from '@chamba/core';

/**
 * What a write left behind (CHAMBA-031). `dropped`: parts of the file that are
 * still invalid after the write (kept as-is in the file, ignored when read).
 * `fixed`: the file had invalid parts before this write and has none now.
 */
export interface ConfigWriteResult {
  file: ConfigFile;
  dropped: ConfigDrop[];
  fixed: boolean;
}

type RawConfig = Record<string, unknown>;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/**
 * Reads and writes a single chamba config file (the global `~/.chamba/config.json`).
 * Pure over a `FilesystemPort` so it's testable with an in-memory filesystem.
 *
 * CHAMBA-031: the file is read part by part, like the server does since
 * CHAMBA-030. A write only changes the part it touches — which must end up
 * valid, or nothing is written — and keeps every other part exactly as it is
 * on disk, broken ones included, so fixing one role never erases another.
 */
export class ConfigStore {
  constructor(
    private readonly fs: FilesystemPort,
    private readonly path: string,
  ) {}

  /**
   * The valid parts of the current file, or an empty `{ version: 1 }` if it
   * doesn't exist. Broken JSON, a bad `version` or an unknown top-level key
   * still throw: there is nothing trustworthy to read or write over.
   */
  async read(): Promise<ConfigFile> {
    return (await this.readRaw()).file;
  }

  async write(config: ConfigFile): Promise<void> {
    await this.writeRaw(config as RawConfig);
  }

  /** Merge a single role's patch into `overrides` and persist (validated). */
  async setRole(role: AgentRole, patch: Partial<AgentConfig>): Promise<ConfigWriteResult> {
    const current = await this.readRaw();
    const overrides = isPlainObject(current.raw.overrides) ? current.raw.overrides : {};
    const existing = overrides[role];
    const merged = { ...(isPlainObject(existing) ? existing : {}), ...patch };
    const next: RawConfig = { ...current.raw, overrides: { ...overrides, [role]: merged } };
    return this.commit(next, current.dropped, (path) => path === `overrides.${role}`);
  }

  /** Merge a patch into the `worktrees` block and persist (validated). */
  async setWorktrees(patch: PartialWorktreeConfig): Promise<ConfigWriteResult> {
    const current = await this.readRaw();
    const base = (
      isPlainObject(current.raw.worktrees) ? current.raw.worktrees : {}
    ) as PartialWorktreeConfig;
    const next: RawConfig = { ...current.raw, worktrees: mergeWorktreePartial(base, patch) };
    return this.commit(next, current.dropped, (path) => path === 'worktrees');
  }

  /**
   * Apply a named preset as the `defaults` block, preserving any per-role
   * `overrides` and the `worktrees` policy (both orthogonal to the model tier).
   * Overrides still layer on top — run `reset` first for a clean slate.
   */
  async setPreset(name: PresetName): Promise<ConfigWriteResult> {
    const current = await this.readRaw();
    const next: RawConfig = { ...current.raw, defaults: PRESETS[name] };
    return this.commit(next, current.dropped, (path) => path.startsWith('defaults.'));
  }

  /** Write the compiled defaults as the full config. */
  async reset(): Promise<void> {
    await this.write({ version: 1, defaults: DEFAULT_CONFIG.defaults });
  }

  get filePath(): string {
    return this.path;
  }

  private async readRaw(): Promise<{ raw: RawConfig; file: ConfigFile; dropped: ConfigDrop[] }> {
    if (!(await this.fs.exists(this.path))) {
      return { raw: { version: 1 }, file: { version: 1 }, dropped: [] };
    }
    let raw: unknown;
    try {
      raw = JSON.parse(await this.fs.readFile(this.path));
    } catch (e) {
      throw new ConfigError(`invalid JSON in ${this.path}: ${(e as Error).message}`);
    }
    const layer = parseChambaConfigLayer(raw);
    if (layer.status === 'invalid') {
      throw new ConfigError(`invalid config in ${this.path}: ${layer.error}`);
    }
    // A layer that parsed is always a plain object at the root.
    return { raw: raw as RawConfig, file: layer.file, dropped: layer.dropped };
  }

  /**
   * Validate `next` part by part and write it — unless the part this command
   * touched (`touched`) is still invalid, in which case nothing is written.
   */
  private async commit(
    next: RawConfig,
    droppedBefore: ConfigDrop[],
    touched: (path: string) => boolean,
  ): Promise<ConfigWriteResult> {
    const layer = parseChambaConfigLayer(next);
    if (layer.status === 'invalid') throw new ConfigError(layer.error);
    const stillBroken = layer.dropped.filter((d) => touched(d.path));
    if (stillBroken.length > 0) {
      throw new ConfigError(stillBroken.map((d) => `${d.path}: ${d.message}`).join('; '));
    }
    await this.writeRaw(next);
    return {
      file: layer.file,
      dropped: layer.dropped,
      fixed: droppedBefore.length > 0 && layer.dropped.length === 0,
    };
  }

  private async writeRaw(config: RawConfig): Promise<void> {
    await this.fs.mkdir(dirname(this.path));
    await this.fs.writeFile(this.path, `${JSON.stringify(config, null, 2)}\n`);
  }
}
