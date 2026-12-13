import { beforeEach, describe, expect, it } from 'vitest';
import { MemoryFilesystem } from '../testing/memory-filesystem.js';
import { loadConfig } from './loader.js';

const GLOBAL = '/home/u/.chamba/config.json';
const PROJECT = '/repo/.chamba/config.json';

describe('loadConfig', () => {
  let fs: MemoryFilesystem;

  beforeEach(() => {
    fs = new MemoryFilesystem();
  });

  it('returns compiled defaults when no files exist', async () => {
    const { config, sources } = await loadConfig(fs, { globalPath: GLOBAL, projectPath: PROJECT });
    expect(config.orchestrator.model).toBe('claude-opus-5-5');
    expect(sources.find((s) => s.kind === 'global')?.status).toBe('missing');
  });

  it('applies a global config over defaults', async () => {
    await fs.writeFile(
      GLOBAL,
      JSON.stringify({ version: 1, defaults: { implementer: { model: 'claude-haiku-4-5' } } }),
    );
    const { config } = await loadConfig(fs, { globalPath: GLOBAL });
    expect(config.implementer.model).toBe('claude-haiku-4-5');
    // untouched field falls back to the compiled default
    expect(config.implementer.effort).toBe('medium');
  });

  it('lets the project override win per field over global', async () => {
    await fs.writeFile(
      GLOBAL,
      JSON.stringify({
        version: 1,
        overrides: { reviewer: { model: 'claude-opus-4-8', effort: 'high' } },
      }),
    );
    await fs.writeFile(
      PROJECT,
      JSON.stringify({ version: 1, overrides: { reviewer: { model: 'claude-sonnet-4-6' } } }),
    );
    const { config } = await loadConfig(fs, { globalPath: GLOBAL, projectPath: PROJECT });
    expect(config.reviewer.model).toBe('claude-sonnet-4-6'); // project wins
    expect(config.reviewer.effort).toBe('high'); // global field survives
  });

  it('degrades to defaults and warns on corrupt JSON', async () => {
    await fs.writeFile(GLOBAL, 'NOT JSON');
    const { config, sources } = await loadConfig(fs, { globalPath: GLOBAL });
    expect(config.orchestrator.model).toBe('claude-opus-5-5');
    const global = sources.find((s) => s.kind === 'global');
    expect(global?.status).toBe('invalid');
    expect(global?.error).toContain('invalid JSON');
  });

  it('drops only the broken role and applies the rest of the layer (CHAMBA-030)', async () => {
    await fs.writeFile(
      GLOBAL,
      JSON.stringify({
        version: 1,
        overrides: {
          planner: { model: 'claude-sonnet-5-5', effort: 'medium' },
          implementer: { model: 'claude-sonnet-4-8', effort: 'low' },
        },
      }),
    );
    await fs.writeFile(
      PROJECT,
      JSON.stringify({
        version: 1,
        overrides: { tester: { model: 'claude-opus-4-8' }, implementer: { effort: 'turbo' } },
      }),
    );
    const { config, sources } = await loadConfig(fs, { globalPath: GLOBAL, projectPath: PROJECT });
    // The broken role keeps the previous layer's value (here: the compiled default)…
    expect(config.implementer).toEqual({
      model: 'claude-sonnet-5-5',
      effort: 'medium',
      reasoning_priority: 'balanced',
    });
    // …while the valid roles of the same layers apply.
    expect(config.planner.model).toBe('claude-sonnet-5-5');
    expect(config.planner.effort).toBe('medium');
    expect(config.tester.model).toBe('claude-opus-4-8');

    const global = sources.find((s) => s.kind === 'global');
    expect(global?.status).toBe('partial');
    expect(global?.dropped).toHaveLength(1);
    expect(global?.dropped?.[0]?.path).toBe('overrides.implementer');
    expect(global?.dropped?.[0]?.message).toContain("unknown model 'claude-sonnet-4-8'");
    const project = sources.find((s) => s.kind === 'project');
    expect(project?.status).toBe('partial');
    expect(project?.dropped?.[0]?.path).toBe('overrides.implementer');
    expect(project?.dropped?.[0]?.message).toContain('effort');
  });

  it('keeps a whole layer invalid on a bad version or an unknown top-level key', async () => {
    await fs.writeFile(
      GLOBAL,
      JSON.stringify({ version: 2, overrides: { tester: { model: 'claude-opus-4-8' } } }),
    );
    await fs.writeFile(
      PROJECT,
      JSON.stringify({
        version: 1,
        overides: {},
        overrides: { tester: { model: 'claude-opus-4-8' } },
      }),
    );
    const { config, sources } = await loadConfig(fs, { globalPath: GLOBAL, projectPath: PROJECT });
    expect(config.tester.model).toBe('claude-sonnet-5-5');
    const global = sources.find((s) => s.kind === 'global');
    expect(global?.status).toBe('invalid');
    expect(global?.error).toContain('version');
    const project = sources.find((s) => s.kind === 'project');
    expect(project?.status).toBe('invalid');
    expect(project?.error).toContain('overides');
  });

  it('applies a fully valid layer as applied, with no dropped list', async () => {
    await fs.writeFile(
      GLOBAL,
      JSON.stringify({ version: 1, overrides: { tester: { model: 'claude-opus-4-8' } } }),
    );
    const { sources } = await loadConfig(fs, { globalPath: GLOBAL });
    const global = sources.find((s) => s.kind === 'global');
    expect(global?.status).toBe('applied');
    expect(global?.dropped).toBeUndefined();
  });
});
