import { ConfigError, MemoryFilesystem } from '@chamba/core';
import { describe, expect, it } from 'vitest';
import { ConfigStore } from './config-store.js';

const PATH = '/home/.chamba/config.json';

describe('ConfigStore', () => {
  it('returns an empty config when the file is missing', async () => {
    const store = new ConfigStore(new MemoryFilesystem({}), PATH);
    expect(await store.read()).toEqual({ version: 1 });
  });

  it('setRole merges into overrides and persists, keeping other roles', async () => {
    const fs = new MemoryFilesystem({});
    const store = new ConfigStore(fs, PATH);

    await store.setRole('implementer', { model: 'claude-haiku-4-5', effort: 'low' });
    await store.setRole('reviewer', { model: 'claude-sonnet-4-6' });

    const file = JSON.parse(await fs.readFile(PATH));
    expect(file.overrides.implementer).toEqual({ model: 'claude-haiku-4-5', effort: 'low' });
    expect(file.overrides.reviewer).toEqual({ model: 'claude-sonnet-4-6' });
  });

  it('setRole rejects an unknown model', async () => {
    const store = new ConfigStore(new MemoryFilesystem({}), PATH);
    await expect(store.setRole('tester', { model: 'bogus-model' })).rejects.toBeInstanceOf(
      ConfigError,
    );
  });

  it('setPreset writes the preset as defaults, preserving overrides', async () => {
    const fs = new MemoryFilesystem({});
    const store = new ConfigStore(fs, PATH);
    await store.setRole('reviewer', { effort: 'low' });
    await store.setPreset('budget');

    const file = JSON.parse(await fs.readFile(PATH));
    expect(file.defaults.implementer.model).toBe('claude-haiku-5-5');
    expect(file.defaults.orchestrator.model).toBe('claude-sonnet-5-5');
    expect(file.overrides.reviewer.effort).toBe('low');
  });

  it('reset writes the compiled defaults', async () => {
    const fs = new MemoryFilesystem({});
    const store = new ConfigStore(fs, PATH);
    await store.reset();
    const file = JSON.parse(await fs.readFile(PATH));
    expect(file.defaults.planner.effort).toBe('high');
  });

  it('read throws a ConfigError on corrupt JSON', async () => {
    const store = new ConfigStore(new MemoryFilesystem({ [PATH]: 'NOT JSON' }), PATH);
    await expect(store.read()).rejects.toBeInstanceOf(ConfigError);
  });

  it('setWorktrees merges into the worktrees block, preserving other config', async () => {
    const fs = new MemoryFilesystem({});
    const store = new ConfigStore(fs, PATH);
    await store.setRole('implementer', { model: 'claude-haiku-4-5' });
    await store.setWorktrees({ layout: 'sibling', root: 'WORKTREES' });
    await store.setWorktrees({ copyEnvFiles: true });

    const file = JSON.parse(await fs.readFile(PATH));
    expect(file.worktrees).toMatchObject({
      layout: 'sibling',
      root: 'WORKTREES',
      copyEnvFiles: true,
    });
    expect(file.overrides.implementer.model).toBe('claude-haiku-4-5');
  });

  it('setWorktrees rejects an invalid layout', async () => {
    const store = new ConfigStore(new MemoryFilesystem({}), PATH);
    // @ts-expect-error invalid layout on purpose
    await expect(store.setWorktrees({ layout: 'flat' })).rejects.toBeInstanceOf(ConfigError);
  });

  // ── CHAMBA-031: writing over a partial file ──────────────────────────────

  const BROKEN = `${JSON.stringify(
    {
      version: 1,
      overrides: {
        planner: { model: 'claude-sonnet-5-5', effort: 'medium' },
        implementer: { model: 'claude-sonnet-4-8', effort: 'medium' },
      },
      repos: { x: { verify: [{ name: 'test', command: 'pnpm', args: ['test'] }] } },
    },
    null,
    2,
  )}\n`;

  it('read returns the valid parts of a partial file instead of throwing', async () => {
    const store = new ConfigStore(new MemoryFilesystem({ [PATH]: BROKEN }), PATH);
    const file = await store.read();
    expect(file.overrides?.planner).toEqual({ model: 'claude-sonnet-5-5', effort: 'medium' });
    expect(file.overrides?.implementer).toBeUndefined();
    expect(file.repos?.x?.verify).toHaveLength(1);
  });

  it('setRole fixes the broken role and reports the file is valid again', async () => {
    const fs = new MemoryFilesystem({ [PATH]: BROKEN });
    const store = new ConfigStore(fs, PATH);
    const result = await store.setRole('implementer', { model: 'claude-sonnet-5-5' });
    expect(result.dropped).toEqual([]);
    expect(result.fixed).toBe(true);
    const file = JSON.parse(await fs.readFile(PATH));
    // effort from the broken entry survives; only the model changed.
    expect(file.overrides.implementer).toEqual({ model: 'claude-sonnet-5-5', effort: 'medium' });
    expect(file.overrides.planner).toEqual({ model: 'claude-sonnet-5-5', effort: 'medium' });
    expect(file.repos.x.verify).toEqual([{ name: 'test', command: 'pnpm', args: ['test'] }]);
  });

  it('setRole on another role keeps the broken role in the file and reports it', async () => {
    const fs = new MemoryFilesystem({ [PATH]: BROKEN });
    const store = new ConfigStore(fs, PATH);
    const result = await store.setRole('planner', { model: 'claude-opus-5-5', effort: 'high' });
    expect(result.fixed).toBe(false);
    expect(result.dropped.map((d) => d.path)).toEqual(['overrides.implementer']);
    const file = JSON.parse(await fs.readFile(PATH));
    expect(file.overrides.planner).toEqual({ model: 'claude-opus-5-5', effort: 'high' });
    // Not erased in silence: the broken value is still there, as it was.
    expect(file.overrides.implementer).toEqual({ model: 'claude-sonnet-4-8', effort: 'medium' });
  });

  it('setRole with an unknown model throws and leaves the file byte for byte', async () => {
    const fs = new MemoryFilesystem({ [PATH]: BROKEN });
    const store = new ConfigStore(fs, PATH);
    await expect(store.setRole('implementer', { model: 'modelo-que-no-existe' })).rejects.toThrow(
      /overrides\.implementer: model: unknown model 'modelo-que-no-existe'/,
    );
    expect(await fs.readFile(PATH)).toBe(BROKEN);
  });

  it('setRole still fails clearly on broken JSON and leaves the file alone', async () => {
    const fs = new MemoryFilesystem({ [PATH]: '{ "version": 1, ' });
    const store = new ConfigStore(fs, PATH);
    await expect(store.setRole('implementer', { model: 'claude-sonnet-5-5' })).rejects.toThrow(
      /invalid JSON in \/home\/\.chamba\/config\.json/,
    );
    expect(await fs.readFile(PATH)).toBe('{ "version": 1, ');
  });

  it('setRole still fails on a bad version (nothing trustworthy to write over)', async () => {
    const fs = new MemoryFilesystem({ [PATH]: JSON.stringify({ version: 2 }) });
    const store = new ConfigStore(fs, PATH);
    await expect(store.setRole('implementer', { model: 'claude-sonnet-5-5' })).rejects.toThrow(
      /invalid config in .*version/,
    );
  });

  it('setPreset and setWorktrees write over a partial file, keep the broken role and report it', async () => {
    const fs = new MemoryFilesystem({ [PATH]: BROKEN });
    const store = new ConfigStore(fs, PATH);

    const preset = await store.setPreset('budget');
    expect(preset.dropped.map((d) => d.path)).toEqual(['overrides.implementer']);
    const worktrees = await store.setWorktrees({ layout: 'sibling', root: 'WORKTREES' });
    expect(worktrees.dropped.map((d) => d.path)).toEqual(['overrides.implementer']);

    const file = JSON.parse(await fs.readFile(PATH));
    expect(file.defaults.implementer.model).toBe('claude-haiku-5-5');
    expect(file.worktrees).toEqual({ layout: 'sibling', root: 'WORKTREES' });
    expect(file.overrides.implementer.model).toBe('claude-sonnet-4-8');
  });

  it('setWorktrees replaces a broken worktrees block only if the result validates', async () => {
    const raw = `${JSON.stringify({ version: 1, worktrees: { layout: 'diagonal' } })}\n`;
    const fs = new MemoryFilesystem({ [PATH]: raw });
    const store = new ConfigStore(fs, PATH);
    await expect(store.setWorktrees({ root: 'WT' })).rejects.toThrow(/worktrees: layout/);
    expect(await fs.readFile(PATH)).toBe(raw);

    const fixed = await store.setWorktrees({ layout: 'nested' });
    expect(fixed.fixed).toBe(true);
    expect(JSON.parse(await fs.readFile(PATH)).worktrees).toEqual({ layout: 'nested' });
  });
});
