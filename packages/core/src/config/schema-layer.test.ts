/**
 * schema-layer.test.ts — CHAMBA-030: a config layer is read part by part.
 * A broken role, repo, `worktrees` or `vault` block is dropped on its own;
 * only a broken shell (not an object, bad `version`, unknown top-level key,
 * a section that is not an object) invalidates the whole layer.
 */
import { describe, expect, it } from 'vitest';
import { resolveVerifyCommands } from '../tasks/verify-config.js';
import { parseChambaConfigLayer } from './schema.js';

const TEST_CMD = { name: 'test', command: 'pnpm', args: ['test'] };

function applied(raw: unknown) {
  const r = parseChambaConfigLayer(raw);
  if (r.status === 'invalid') throw new Error(`expected a usable layer, got invalid: ${r.error}`);
  return r;
}

describe('parseChambaConfigLayer', () => {
  it('returns applied with an empty dropped list for a valid file', () => {
    const r = applied({
      version: 1,
      overrides: { tester: { model: 'claude-haiku-5-5', effort: 'low' } },
      repos: { x: { verify: [TEST_CMD] } },
    });
    expect(r.status).toBe('applied');
    expect(r.dropped).toEqual([]);
    // zod defaults still fill in on the kept parts.
    expect(r.file.repos?.x?.verify[0]).toMatchObject({ timeoutSec: 600, inheritEnv: false });
  });

  it('regression: an unknown model in one role no longer erases repos.<repo>.verify', () => {
    const r = applied({
      version: 1,
      overrides: { implementer: { model: 'claude-sonnet-4-8' } },
      repos: { x: { verify: [TEST_CMD] } },
    });
    expect(r.status).toBe('partial');
    expect(r.dropped).toEqual([
      {
        path: 'overrides.implementer',
        message: expect.stringContaining("unknown model 'claude-sonnet-4-8'"),
      },
    ]);
    expect(r.file.overrides?.implementer).toBeUndefined();
    const commands = resolveVerifyCommands([r.file], 'x');
    expect(commands.map((c) => c.name)).toEqual(['test']);
  });

  it('drops only a malformed repos.<repo> entry and keeps the others', () => {
    const r = applied({
      version: 1,
      repos: {
        good: { verify: [TEST_CMD] },
        bad: { verify: [{ name: 'lint', command: 'pnpm check' }] },
        'no good': { verify: [TEST_CMD] },
      },
    });
    expect(r.status).toBe('partial');
    expect(r.dropped.map((d) => d.path).sort()).toEqual(['repos.bad', 'repos.no good']);
    expect(Object.keys(r.file.repos ?? {})).toEqual(['good']);
    expect(resolveVerifyCommands([r.file], 'bad')).toEqual([]);
    expect(resolveVerifyCommands([r.file], 'good')).toHaveLength(1);
  });

  it('drops an unknown role on its own', () => {
    const r = applied({
      version: 1,
      defaults: { archer: { model: 'claude-opus-5-5' }, planner: { effort: 'low' } },
    });
    expect(r.status).toBe('partial');
    expect(r.dropped[0]?.path).toBe('defaults.archer');
    expect(r.dropped[0]?.message).toContain("unknown role 'archer'");
    expect(r.file.defaults?.planner).toEqual({ effort: 'low' });
  });

  it('drops a broken worktrees or vault block as a whole and keeps the rest', () => {
    const r = applied({
      version: 1,
      worktrees: { layout: 'diagonal' },
      vault: { syncEvidence: 'yes' },
      overrides: { tester: { effort: 'low' } },
    });
    expect(r.status).toBe('partial');
    expect(r.dropped.map((d) => d.path)).toEqual(['worktrees', 'vault']);
    expect(r.file.worktrees).toBeUndefined();
    expect(r.file.vault).toBeUndefined();
    expect(r.file.overrides?.tester).toEqual({ effort: 'low' });
  });

  it.each([
    ['not an object', 'just a string', '(root)'],
    ['a bad version', { version: 2 }, 'version'],
    ['a missing version', { overrides: {} }, 'version'],
    ['an unknown top-level key', { version: 1, overides: {} }, 'overides'],
    ['a section that is not an object', { version: 1, repos: [] }, 'repos'],
  ])('invalidates the whole layer on %s', (_label, raw, needle) => {
    const r = parseChambaConfigLayer(raw);
    expect(r.status).toBe('invalid');
    if (r.status === 'invalid') expect(r.error).toContain(needle);
  });
});

describe('domi block (CHAMBA-028)', () => {
  it('is off by default with a 15 min timeout', () => {
    const r = applied({ version: 1, domi: {} });
    expect(r.file.domi).toEqual({
      questions: false,
      closeNotice: false,
      questionTimeoutMin: 15,
      adviseOnApprovals: false,
    });
  });

  it('a broken domi block is dropped on its own; the rest still applies', () => {
    const r = applied({
      version: 1,
      domi: { questions: 'yes', questionTimeoutMin: 0 },
      repos: { x: { verify: [TEST_CMD] } },
    });
    expect(r.status).toBe('partial');
    expect(r.dropped.map((d) => d.path)).toEqual(['domi']);
    expect(r.file.domi).toBeUndefined();
    expect(r.file.repos?.x?.verify).toHaveLength(1);
  });

  it('an unknown key inside domi is a drop of the block, not of the layer', () => {
    const r = applied({ version: 1, domi: { questions: true, autoApprove: true } });
    expect(r.status).toBe('partial');
    expect(r.dropped[0]?.path).toBe('domi');
  });
});
