/**
 * metrics/elapsed.test.ts — CHAMBA-026 (T-M2)
 */

import { FakeHash, FakeParche, FakeRandom, MemoryFilesystem } from '@chamba/core';
import { describe, expect, it } from 'vitest';
import type { Services } from '../services.js';
import { computeElapsed, elapsedLine, readElapsed } from './elapsed.js';
import { writeInflight } from './inflight-store.js';

function makeServices(files?: Record<string, string>): Services {
  return {
    fs: new MemoryFilesystem(files ?? {}),
    process: { exec: async () => ({ stdout: '', stderr: '', exitCode: 0 }) },
    clock: { now: () => new Date('2026-11-07T10:12:04Z'), today: () => '2026-11-07' },
    system: {
      resources: () => ({
        totalMemBytes: 16 * 1024 ** 3,
        freeMemBytes: 8 * 1024 ** 3,
        cpus: 8,
        loadAvg1: 0,
      }),
    },
    http: new FakeParche({
      now: () => new Date('2026-11-07T10:12:04Z'),
      today: () => '2026-11-07',
    }),
    hash: new FakeHash(),
    random: new FakeRandom(),
    cwd: '/proj',
    homedir: '/home/test',
    parchePullTtlMin: 5,
    vaultMutex: new Map(),
    platform: 'linux',
    username: 'testuser',
  };
}

describe('computeElapsed', () => {
  it('computes ms from startedAt to nowIso and formats it', () => {
    const elapsed = computeElapsed('2026-11-07T10:00:00Z', '2026-11-07T10:12:04Z');
    expect(elapsed).toEqual({
      ms: 724_000,
      human: '12m 04s',
      startedAt: '2026-11-07T10:00:00Z',
      source: 'metrics_start',
    });
  });

  it('clamps backwards clock jumps to 0', () => {
    const elapsed = computeElapsed('2026-11-07T10:12:04Z', '2026-11-07T10:00:00Z');
    expect(elapsed.ms).toBe(0);
  });
});

describe('elapsedLine', () => {
  it('renders the text line for the model', () => {
    const elapsed = computeElapsed('2026-11-07T10:00:00Z', '2026-11-07T10:12:04Z');
    expect(elapsedLine(elapsed)).toBe('⏱ transcurrido: 12m 04s (desde el start de métricas).');
  });
});

describe('readElapsed', () => {
  it('returns elapsed when there is a matching inflight', async () => {
    const services = makeServices();
    await writeInflight(services, '/proj', {
      workItem: 'CHAMBA-026',
      startedAt: '2026-11-07T10:00:00Z',
      routeSuggested: 'small',
      escalations: 0,
      planReviewRounds: 0,
      verifyRounds: 0,
      sessionId: 's1',
      navReadBodyBaseline: 0,
      source: 'ticket',
    });

    const elapsed = await readElapsed(services, '/proj', 'CHAMBA-026');
    expect(elapsed).toEqual({
      ms: 724_000,
      human: '12m 04s',
      startedAt: '2026-11-07T10:00:00Z',
      source: 'metrics_start',
    });
  });

  it('matches by normalizeWorkItemId (case-insensitive / slug tolerant)', async () => {
    const services = makeServices();
    await writeInflight(services, '/proj', {
      workItem: 'chamba-026',
      startedAt: '2026-11-07T10:00:00Z',
      routeSuggested: 'small',
      escalations: 0,
      planReviewRounds: 0,
      verifyRounds: 0,
      sessionId: 's1',
      navReadBodyBaseline: 0,
      source: 'ticket',
    });

    const elapsed = await readElapsed(services, '/proj', 'CHAMBA-026');
    expect(elapsed?.ms).toBe(724_000);
  });

  it('returns undefined when there is no inflight', async () => {
    const services = makeServices();
    const elapsed = await readElapsed(services, '/proj', 'CHAMBA-026');
    expect(elapsed).toBeUndefined();
  });

  it('returns undefined (never throws) when the inflight dir is unreadable', async () => {
    const services = makeServices();
    // No .chamba/metrics/inflight at all — listInflightIds already swallows
    // the ENOENT, this just documents that readElapsed never surfaces it.
    await expect(readElapsed(services, '/does/not/exist', 'X')).resolves.toBeUndefined();
  });
});
