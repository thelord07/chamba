import { describe, expect, it } from 'vitest';
import { type CloseGateInput, evaluateCloseGate } from './close-gate.js';

function baseInput(overrides: Partial<CloseGateInput> = {}): CloseGateInput {
  return {
    route: 'substantial',
    criteria: [{ id: 'AC-1', text: 'x', estado: 'pasa', evidence: ['tareas/x/evidencia/e.md'] }],
    scopeChanges: [],
    reposWithVerifyConfigured: [],
    reposTouched: [],
    knownEvidencePaths: ['tareas/x/evidencia/e.md'],
    ...overrides,
  };
}

describe('evaluateCloseGate — happy path', () => {
  it('passes when every AC is pasa with evidence and no verify failures', () => {
    const result = evaluateCloseGate(baseInput());
    expect(result).toEqual({ ok: true, partial: false, pending: [] });
  });
});

describe('evaluateCloseGate — rule 1: pendiente sin razón', () => {
  it('blocks', () => {
    const result = evaluateCloseGate(
      baseInput({ criteria: [{ id: 'AC-1', text: 'x', estado: 'pendiente', evidence: [] }] }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected blocked');
    expect(result.missing[0]).toBe('AC-1 sigue pendiente y no tiene razón registrada.');
  });

  it('does not block a pendiente AC that has a registered reason', () => {
    const result = evaluateCloseGate(
      baseInput({
        criteria: [{ id: 'AC-1', text: 'x', estado: 'pendiente', evidence: [], reason: 'motivo' }],
      }),
    );
    expect(result).toEqual({ ok: true, partial: false, pending: [] });
  });
});

describe('evaluateCloseGate — rule 2: pasa sin evidencia', () => {
  it('blocks', () => {
    const result = evaluateCloseGate(
      baseInput({ criteria: [{ id: 'AC-1', text: 'x', estado: 'pasa', evidence: [] }] }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected blocked');
    expect(result.missing[0]).toBe('AC-1 dice «pasa» pero no apunta a ninguna evidencia.');
  });
});

describe('evaluateCloseGate — rule 2 (B4): pasa con evidencia no resuelta', () => {
  it('blocks when the AC evidence path is not in knownEvidencePaths', () => {
    const result = evaluateCloseGate(
      baseInput({
        criteria: [
          { id: 'AC-1', text: 'x', estado: 'pasa', evidence: ['tareas/x/evidencia/nope.md'] },
        ],
        knownEvidencePaths: ['tareas/x/evidencia/e.md'],
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected blocked');
    expect(result.missing[0]).toMatch(/no resuelve a nada registrado/);
  });

  it('passes when the AC evidence path IS in knownEvidencePaths', () => {
    const result = evaluateCloseGate(baseInput());
    expect(result).toEqual({ ok: true, partial: false, pending: [] });
  });
});

describe('evaluateCloseGate — rule 3: último verify falló', () => {
  it('blocks on non-zero exit', () => {
    const result = evaluateCloseGate(
      baseInput({
        lastVerifyRun: {
          runId: 'run-1',
          date: '2026-11-13',
          level: 'executed',
          commands: [
            { name: 'test', exitCode: 1, timedOut: false, truncated: false, durationMs: 10 },
          ],
        },
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected blocked');
    expect(result.missing[0]).toBe('verify «test» falló (exit 1).');
  });

  it('blocks on timeout even with exit 0', () => {
    const result = evaluateCloseGate(
      baseInput({
        lastVerifyRun: {
          runId: 'run-1',
          date: '2026-11-13',
          level: 'executed',
          commands: [
            { name: 'test', exitCode: 0, timedOut: true, truncated: false, durationMs: 10 },
          ],
        },
      }),
    );
    expect(result.ok).toBe(false);
  });

  it('does not block on truncated output alone (B4 — informative, never a failure)', () => {
    const result = evaluateCloseGate(
      baseInput({
        lastVerifyRun: {
          runId: 'run-1',
          date: '2026-11-13',
          level: 'executed',
          commands: [
            { name: 'test', exitCode: 0, timedOut: false, truncated: true, durationMs: 10 },
          ],
        },
      }),
    );
    expect(result).toEqual({ ok: true, partial: false, pending: [] });
  });

  it('B1 defense-in-depth: blocks when the last run is bound to a different worktree than the document', () => {
    const result = evaluateCloseGate(
      baseInput({
        documentWorktreePath: '/ws/CHAMBA-022/chamba',
        lastVerifyRun: {
          runId: 'run-1',
          date: '2026-11-13',
          level: 'executed',
          commands: [
            { name: 'test', exitCode: 0, timedOut: false, truncated: false, durationMs: 10 },
          ],
          worktreePath: '/ws/OTHER-TICKET/chamba',
        },
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected blocked');
    expect(result.missing[0]).toMatch(/no corresponde al worktree/);
  });

  it('NB-1: a trailing-separator difference alone is NOT a different worktree', () => {
    const result = evaluateCloseGate(
      baseInput({
        documentWorktreePath: '/ws/CHAMBA-022/chamba',
        lastVerifyRun: {
          runId: 'run-1',
          date: '2026-11-13',
          level: 'executed',
          commands: [
            { name: 'test', exitCode: 0, timedOut: false, truncated: false, durationMs: 10 },
          ],
          worktreePath: '/ws/CHAMBA-022/chamba/',
        },
      }),
    );
    expect(result).toEqual({ ok: true, partial: false, pending: [] });
  });

  it('NB-1: a casing difference alone is NOT a different worktree on win32', () => {
    const result = evaluateCloseGate(
      baseInput({
        documentWorktreePath: 'C:\\ws\\CHAMBA-022\\chamba',
        platform: 'win32',
        lastVerifyRun: {
          runId: 'run-1',
          date: '2026-11-13',
          level: 'executed',
          commands: [
            { name: 'test', exitCode: 0, timedOut: false, truncated: false, durationMs: 10 },
          ],
          worktreePath: 'c:\\WS\\chamba-022\\CHAMBA',
        },
      }),
    );
    expect(result).toEqual({ ok: true, partial: false, pending: [] });
  });
});

describe('evaluateCloseGate — rule 4 (O2): risky sin verify configurado', () => {
  it('blocks only in risky', () => {
    const result = evaluateCloseGate(
      baseInput({ route: 'risky', reposTouched: ['chamba'], reposWithVerifyConfigured: [] }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected blocked');
    expect(result.missing[0]).toMatch(/repos\.chamba\.verify/);
  });

  it('names the config layer with errors next to the missing verify (CHAMBA-030)', () => {
    const result = evaluateCloseGate(
      baseInput({
        route: 'risky',
        reposTouched: ['chamba'],
        reposWithVerifyConfigured: [],
        configProblems: [
          'la config global (/h/.chamba/config.json) tiene errores: repos.chamba: verify.0.command: …',
        ],
      }),
    );
    if (result.ok) throw new Error('expected blocked');
    expect(result.missing[0]).toMatch(/repos\.chamba\.verify/);
    expect(result.missing[0]).toContain('la config global (/h/.chamba/config.json) tiene errores');
  });

  it('keeps the plain message when no layer has errors', () => {
    const result = evaluateCloseGate(
      baseInput({ route: 'risky', reposTouched: ['chamba'], reposWithVerifyConfigured: [] }),
    );
    if (result.ok) throw new Error('expected blocked');
    expect(result.missing[0]).not.toContain('tiene errores');
  });

  it('does not block in substantial/small', () => {
    const result = evaluateCloseGate(
      baseInput({
        route: 'substantial',
        reposTouched: ['chamba'],
        reposWithVerifyConfigured: [],
      }),
    );
    expect(result).toEqual({ ok: true, partial: false, pending: [] });
  });

  it('does not block when the touched repo HAS verify configured', () => {
    const result = evaluateCloseGate(
      baseInput({
        route: 'risky',
        reposTouched: ['chamba'],
        reposWithVerifyConfigured: ['chamba'],
      }),
    );
    expect(result).toEqual({ ok: true, partial: false, pending: [] });
  });

  it('B2: blocks in risky when NO repo could be determined at all', () => {
    const result = evaluateCloseGate(
      baseInput({ route: 'risky', reposTouched: [], reposWithVerifyConfigured: [] }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected blocked');
    expect(result.missing[0]).toMatch(/no puedo determinar qué repo tocó/);
  });

  it('B2: the undetermined-repo block is exemptable via partial + approvedByUser', () => {
    const result = evaluateCloseGate(
      baseInput({
        route: 'risky',
        reposTouched: [],
        reposWithVerifyConfigured: [],
        partial: true,
        approvedByUser: true,
      }),
    );
    expect(result.ok).toBe(true);
  });
});

describe('evaluateCloseGate — rule 5 (B2): AC en falla', () => {
  it('blocks', () => {
    const result = evaluateCloseGate(
      baseInput({ criteria: [{ id: 'AC-1', text: 'x', estado: 'falla', evidence: [] }] }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected blocked');
    expect(result.missing[0]).toBe('AC-1 está en «falla»: no se puede cerrar como entregado.');
  });

  it('is exempted by partial + approvedByUser', () => {
    const result = evaluateCloseGate(
      baseInput({
        criteria: [{ id: 'AC-1', text: 'x', estado: 'falla', evidence: [] }],
        partial: true,
        approvedByUser: true,
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('expected ok');
    expect(result.partial).toBe(true);
    expect(result.pending).toContain('AC-1 está en «falla»: no se puede cerrar como entregado.');
  });
});

describe('evaluateCloseGate — rule 6 (B2): AC descartado sin registro', () => {
  it('blocks even though "descartado" is not pendiente/pasa/falla', () => {
    const result = evaluateCloseGate(
      baseInput({ criteria: [{ id: 'AC-1', text: 'x', estado: 'descartado', evidence: [] }] }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected blocked');
    expect(result.missing[0]).toBe(
      'AC-1 figura descartado pero no hay registro de quién lo pidió ni por qué.',
    );
  });

  it('passes when a matching discard entry exists', () => {
    const result = evaluateCloseGate(
      baseInput({
        criteria: [{ id: 'AC-1', text: 'x', estado: 'descartado', evidence: [] }],
        scopeChanges: [
          {
            date: '2026-11-13',
            change: 'discard',
            acId: 'AC-1',
            reason: 'motivo',
            requestedByUser: true,
          },
        ],
      }),
    );
    expect(result).toEqual({ ok: true, partial: false, pending: [] });
  });

  it('STILL blocks even with partial+approvedByUser (B2: partial cannot exempt rule 6)', () => {
    const result = evaluateCloseGate(
      baseInput({
        criteria: [{ id: 'AC-1', text: 'x', estado: 'descartado', evidence: [] }],
        partial: true,
        approvedByUser: true,
      }),
    );
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected blocked');
    expect(result.missing).toContain(
      'AC-1 figura descartado pero no hay registro de quién lo pidió ni por qué.',
    );
  });
});

describe('evaluateCloseGate — partial semantics (O3)', () => {
  it('partial without approvedByUser is an error telling the agent to ask the human', () => {
    const result = evaluateCloseGate(baseInput({ partial: true }));
    expect(result.ok).toBe(false);
    if (result.ok) throw new Error('expected blocked');
    expect(result.missing[0]).toMatch(/aprobación/);
  });

  it('partial + approvedByUser exempts rules 1-5 and lists them as pending', () => {
    const result = evaluateCloseGate(
      baseInput({
        criteria: [
          { id: 'AC-1', text: 'x', estado: 'pendiente', evidence: [] },
          { id: 'AC-2', text: 'y', estado: 'pasa', evidence: [] },
        ],
        partial: true,
        approvedByUser: true,
      }),
    );
    expect(result.ok).toBe(true);
    if (!result.ok) throw new Error('expected ok');
    expect(result.partial).toBe(true);
    expect(result.pending).toHaveLength(2);
  });
});

// CHAMBA-026 (H/T-P12): español neutro en los mensajes exportados. Grep
// sobre los mensajes DEVUELTOS por `evaluateCloseGate` para cada rama que
// antes usaba voseo — no sobre el archivo fuente crudo (los comentarios en
// español no deben dar falsos positivos).
describe('evaluateCloseGate — español neutro (CHAMBA-026 H)', () => {
  /**
   * CHAMBA-026 (ronda de arreglos): ya no es una lista negra de palabras puntuales
   * (se queda corta ante cualquier imperativo voseante nuevo, p. ej. "revertí", que
   * no estaba en la lista anterior). Es un patrón general — palabra terminada en
   * á/é/í acentuada, la terminación del imperativo voseante rioplatense — con una
   * lista blanca explícita de palabras españolas legítimas que terminan así sin ser
   * voseo.
   */
  const VOSEO_WHITELIST = new Set([
    'está',
    'también',
    'aquí',
    'así',
    'más',
    'qué',
    'allí',
    'ahí',
    'café',
  ]);
  function hasVoseoImperative(text: string): boolean {
    const words = text.toLowerCase().match(/[a-záéíóúñ]+/gu) ?? [];
    return words.some((w) => /[áéí]$/.test(w) && !VOSEO_WHITELIST.has(w));
  }

  function collectMissing(result: ReturnType<typeof evaluateCloseGate>): string[] {
    if (result.ok) return [];
    return result.missing;
  }

  it('hasVoseoImperative discriminates: catches "revertí", not whitelisted words', () => {
    expect(hasVoseoImperative('o revierte la edición manual')).toBe(false);
    expect(hasVoseoImperative('o revertí la edición manual')).toBe(true);
    expect(hasVoseoImperative('esto ya está bien, aquí también así, qué más')).toBe(false);
  });

  it('rule: verify worktree mismatch', () => {
    const result = evaluateCloseGate(
      baseInput({
        lastVerifyRun: {
          runId: 'run-1',
          date: '2026-12-11',
          head: 'abc',
          dirty: false,
          level: 'executed',
          worktreePath: '/wt/other',
          commands: [],
        },
        documentWorktreePath: '/wt/mine',
      }),
    );
    const missing = collectMissing(result);
    expect(missing.some((m) => m.includes('vuelve a correr verify'))).toBe(true);
    for (const m of missing) expect(hasVoseoImperative(m)).toBe(false);
  });

  it('rule 4a: risky with no determinable repos touched', () => {
    const result = evaluateCloseGate(baseInput({ route: 'risky', reposTouched: [] }));
    const missing = collectMissing(result);
    expect(missing.some((m) => m.includes('pasa `repos`') && m.includes('pide un cierre'))).toBe(
      true,
    );
    for (const m of missing) expect(hasVoseoImperative(m)).toBe(false);
  });

  it('rule 4b: risky repo without repos.<name>.verify configured', () => {
    const result = evaluateCloseGate(
      baseInput({ route: 'risky', reposTouched: ['chamba'], reposWithVerifyConfigured: [] }),
    );
    const missing = collectMissing(result);
    expect(
      missing.some((m) => m.includes('configúralo') && m.includes('pide cierre parcial')),
    ).toBe(true);
    for (const m of missing) expect(hasVoseoImperative(m)).toBe(false);
  });
});
