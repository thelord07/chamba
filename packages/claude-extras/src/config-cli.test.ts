import { ConfigError, MemoryFilesystem, resolveWorktreeConfig } from '@chamba/core';
import { describe, expect, it } from 'vitest';
import {
  cmdPreset,
  cmdSet,
  formatModels,
  formatPresets,
  formatShow,
  formatWorktrees,
} from './config-cli.js';
import { ConfigStore } from './config-store.js';

const GLOBAL = '/home/.chamba/config.json';
const PROJECT = '/proj/.chamba/config.json';

describe('formatModels', () => {
  it('lists every catalog model with its provider', () => {
    const out = formatModels();
    expect(out).toContain('claude-opus-4-8');
    expect(out).toContain('gpt-5.5');
    expect(out).toContain('ollama');
  });

  it('shows whether each model has effort levels (Haiku 4.5 has none, CHAMBA-031)', () => {
    const lines = formatModels().split('\n');
    const line = (id: string) => lines.find((l) => l.trimStart().startsWith(`${id} `)) ?? '';
    expect(line('claude-haiku-4-5')).toMatch(/\bno-effort\b/);
    expect(line('claude-haiku-5-5')).toMatch(/\beffort\b/);
    expect(line('claude-haiku-5-5')).not.toMatch(/no-effort/);
    expect(line('llama3.1:8b')).toMatch(/\bno-effort\b/);
  });
});

describe('cmdSet', () => {
  it('validates and merges a single role', async () => {
    const fs = new MemoryFilesystem({});
    const store = new ConfigStore(fs, GLOBAL);
    const msg = await cmdSet(store, {
      role: 'implementer',
      model: 'claude-haiku-4-5',
      effort: 'low',
    });
    expect(msg).toContain('implementer');
    const file = JSON.parse(await fs.readFile(GLOBAL));
    expect(file.overrides.implementer).toEqual({ model: 'claude-haiku-4-5', effort: 'low' });
  });

  it('rejects an unknown role', async () => {
    const store = new ConfigStore(new MemoryFilesystem({}), GLOBAL);
    await expect(
      cmdSet(store, { role: 'wizard', model: 'claude-opus-4-8' }),
    ).rejects.toBeInstanceOf(ConfigError);
  });

  it('rejects an unknown model', async () => {
    const store = new ConfigStore(new MemoryFilesystem({}), GLOBAL);
    await expect(cmdSet(store, { role: 'tester', model: 'gpt-9' })).rejects.toBeInstanceOf(
      ConfigError,
    );
  });
});

describe('cmdSet over a partial file (CHAMBA-031)', () => {
  const broken = JSON.stringify({
    version: 1,
    overrides: {
      planner: { model: 'claude-sonnet-5-5', effort: 'medium' },
      implementer: { model: 'claude-sonnet-4-8', effort: 'medium' },
    },
  });

  it('fixing the broken role says the file is valid again', async () => {
    const fs = new MemoryFilesystem({ [GLOBAL]: broken });
    const msg = await cmdSet(new ConfigStore(fs, GLOBAL), {
      role: 'implementer',
      model: 'claude-sonnet-5-5',
    });
    expect(msg).toContain('Set implementer → claude-sonnet-5-5.');
    expect(msg).toContain('The file is valid again.');
  });

  it('setting another role names what is still broken', async () => {
    const fs = new MemoryFilesystem({ [GLOBAL]: broken });
    const msg = await cmdSet(new ConfigStore(fs, GLOBAL), {
      role: 'planner',
      model: 'claude-sonnet-5-5',
      effort: 'medium',
    });
    expect(msg).toContain(
      "The file still has errors in: overrides.implementer (model: unknown model 'claude-sonnet-4-8'",
    );
    expect(msg).not.toContain('valid again');
  });

  it('a clean write adds no note', async () => {
    const msg = await cmdSet(new ConfigStore(new MemoryFilesystem({}), GLOBAL), {
      role: 'tester',
      model: 'claude-sonnet-5-5',
    });
    expect(msg).not.toContain('errors');
    expect(msg).not.toContain('valid again');
  });

  it('cmdPreset over a partial file names what is still broken', async () => {
    const fs = new MemoryFilesystem({ [GLOBAL]: broken });
    const msg = await cmdPreset(new ConfigStore(fs, GLOBAL), 'fast');
    expect(msg).toContain('The file still has errors in: overrides.implementer');
  });
});

describe('formatPresets', () => {
  it('lists every preset', () => {
    const out = formatPresets();
    for (const name of ['budget', 'balanced', 'quality', 'fast']) {
      expect(out).toContain(name);
    }
  });
});

describe('cmdPreset', () => {
  it('applies a preset to the defaults block', async () => {
    const fs = new MemoryFilesystem({});
    const store = new ConfigStore(fs, GLOBAL);
    const msg = await cmdPreset(store, 'budget');
    expect(msg).toContain('budget');
    const file = JSON.parse(await fs.readFile(GLOBAL));
    expect(file.defaults.implementer.model).toBe('claude-haiku-5-5');
    expect(file.defaults.planner.model).toBe('claude-sonnet-5-5');
  });

  it('rejects an unknown preset', async () => {
    const store = new ConfigStore(new MemoryFilesystem({}), GLOBAL);
    await expect(cmdPreset(store, 'turbo')).rejects.toBeInstanceOf(ConfigError);
  });
});

describe('formatShow', () => {
  it('shows a partial layer with every dropped part and keeps its valid roles (CHAMBA-030)', async () => {
    const fs = new MemoryFilesystem({
      [GLOBAL]: JSON.stringify({
        version: 1,
        overrides: {
          planner: { model: 'claude-sonnet-5-5' },
          implementer: { model: 'claude-sonnet-4-8' },
        },
      }),
    });
    const out = await formatShow(fs, { globalPath: GLOBAL, projectPath: PROJECT });
    expect(out).toContain(`source: global [partial] (${GLOBAL})`);
    expect(out).toContain(
      "  dropped overrides.implementer: model: unknown model 'claude-sonnet-4-8'",
    );
    expect(out).not.toContain('IGNORED');
    expect(out).toMatch(/^planner\s+claude-sonnet-5-5\s/m);
    expect(out).toMatch(/^implementer\s+claude-sonnet-5-5\s/m);
  });

  it('reflects a project override and marks the source', async () => {
    const fs = new MemoryFilesystem({
      [PROJECT]: JSON.stringify({
        version: 1,
        overrides: { reviewer: { model: 'claude-sonnet-4-6' } },
      }),
    });
    const out = await formatShow(fs, { globalPath: GLOBAL, projectPath: PROJECT });
    expect(out).toContain('reviewer');
    expect(out).toContain('claude-sonnet-4-6');
    expect(out).toContain('project [applied]');
    expect(out).toContain('global [missing]');
  });

  it('flags an invalid config as ignored', async () => {
    const fs = new MemoryFilesystem({ [GLOBAL]: 'NOT JSON' });
    const out = await formatShow(fs, { globalPath: GLOBAL, projectPath: PROJECT });
    expect(out).toContain('IGNORED');
  });
});

describe('formatWorktrees', () => {
  it('renders the resolved worktree policy with defaults', () => {
    const out = formatWorktrees(resolveWorktreeConfig());
    expect(out).toContain('layout');
    expect(out).toContain('WORKTREES');
    expect(out).toContain('(autodetect)');
    expect(out).toContain('ports');
    expect(out).toContain('failOnOverlap');
  });

  it('shows overridden fields', () => {
    const out = formatWorktrees(
      resolveWorktreeConfig({ branchPrefix: 'ticket/', copyEnvFiles: true }),
    );
    expect(out).toContain('ticket/');
    expect(out).toContain('copyEnvFiles     true');
  });
});
