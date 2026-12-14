/**
 * route-prompts.test.ts — ST-11 / §5.3
 *
 * Verifies that ticket.md and orq.md contain the routing requirements from CHAMBA-020:
 *   - All 4 routes appear (trivial, small, substantial, risky)
 *   - The one-line route announcement phrase is present
 *   - `--route` flag mention
 *   - Confirmation requirement for risky
 *   - Escalation (D3) guidance
 *   - "máx. 2 rondas" (not "6 rounds" / "6 rondas")
 *   - small route: brief plan in line (no planner delegation, no `chamba_review_plan`)
 *   - chamba_task_metrics milestone calls present
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

function commandPath(name: string): string {
  return fileURLToPath(new URL(`../assets/commands/${name}.md`, import.meta.url));
}

function readCommand(name: string): string {
  return readFileSync(commandPath(name), 'utf8');
}

const PROMPTS: Array<{ name: string; content: string }> = [
  { name: 'ticket.md', content: readCommand('ticket') },
  { name: 'orq.md', content: readCommand('orq') },
];

for (const { name, content } of PROMPTS) {
  describe(`${name} — routing requirements (CHAMBA-020)`, () => {
    // ── All 4 routes in the table ───────────────────────────────────────────
    it('contains route trivial', () => {
      expect(content).toContain('trivial');
    });

    it('contains route small', () => {
      expect(content).toContain('small');
    });

    it('contains route substantial', () => {
      expect(content).toContain('substantial');
    });

    it('contains route risky', () => {
      expect(content).toContain('risky');
    });

    // ── Route announcement format ──────────────────────────────────────────
    it('contains one-line route announcement', () => {
      // The announce phrase: "Ruta: **X** ..." (X is a route placeholder, may be uppercase)
      expect(content).toMatch(/Ruta:\s+\*\*[A-Za-z]+\*\*/);
    });

    // ── --route flag ────────────────────────────────────────────────────────
    it('mentions --route flag', () => {
      expect(content).toContain('--route');
    });

    // ── risky confirmation ───────────────────────────────────────────────────
    it('requires confirmation for risky before implementation', () => {
      // Must mention confirmation in the context of risky
      expect(content).toMatch(/risky.{0,200}confirm/is);
    });

    // ── D3 escalation ────────────────────────────────────────────────────────
    it('contains escalation rule (D3)', () => {
      expect(content).toContain('escalat');
    });

    it('mentions escalation trigger: unexpected repo', () => {
      expect(content).toMatch(/unexpected repo|repo no previsto/i);
    });

    it('does not use a file count as an escalation trigger', () => {
      expect(content).not.toMatch(/15 file|15 archivos/i);
    });

    it('mentions escalation trigger: .env* files', () => {
      expect(content).toContain('.env');
    });

    // ── "máx. 2 rondas" (not "6 rounds" / "6 rondas") ──────────────────────
    it('contains "máx. 2 rondas"', () => {
      expect(content).toContain('máx. 2 rondas');
    });

    it('does not contain "6 rounds"', () => {
      expect(content).not.toContain('6 rounds');
    });

    it('does not contain "6 rondas"', () => {
      expect(content).not.toContain('6 rondas');
    });

    // ── chamba_task_metrics milestones ───────────────────────────────────────
    it('calls chamba_task_metrics with start action', () => {
      expect(content).toContain("action='start'");
    });

    it('calls chamba_task_metrics with event action', () => {
      expect(content).toContain("action='event'");
    });

    it('calls chamba_task_metrics with end action', () => {
      expect(content).toContain("action='end'");
    });

    it('mentions planReview event kind', () => {
      expect(content).toContain("kind='planReview'");
    });

    it('mentions verify event kind', () => {
      expect(content).toContain("kind='verify'");
    });

    it('mentions escalation event kind', () => {
      expect(content).toContain("kind='escalation'");
    });
  });

  // ── CHAMBA-022: live task document calls ───────────────────────────────────
  describe(`${name} — chamba_task (CHAMBA-022)`, () => {
    it('calls chamba_task', () => {
      expect(content).toContain('chamba_task');
    });

    it("opens the task document with action='open'", () => {
      expect(content).toContain("action='open'");
    });

    it("runs verification with action='verify'", () => {
      expect(content).toContain("action='verify'");
    });

    it("closes with action='close'", () => {
      expect(content).toContain("action='close'");
    });
  });
}

// ── small route: plan in line, no plan review ────────────────────────────────────
describe('ticket.md — small route: plan in line, no plan review', () => {
  const ticket = readCommand('ticket');

  it('small route does not call chamba_review_plan', () => {
    expect(ticket).toMatch(/small.{0,300}No `chamba_review_plan`/is);
  });

  it('small route writes a brief inline plan, not delegated to the planner', () => {
    expect(ticket).toMatch(/small.{0,80}brief plan/is);
  });

  it('small route does not emit a planReview event (only substantial/risky do)', () => {
    const smallIdx = ticket.indexOf('**small:**');
    const substantialIdx = ticket.indexOf('**substantial or risky:**');
    const planReviewIdx = ticket.indexOf("kind='planReview'");
    expect(smallIdx).toBeGreaterThan(-1);
    expect(substantialIdx).toBeGreaterThan(smallIdx);
    expect(planReviewIdx).toBeGreaterThan(substantialIdx);
  });
});

// ── orq.md — workItem format ────────────────────────────────────────────────────
describe('orq.md — workItem format and source', () => {
  const orq = readCommand('orq');

  it('uses orq-<ISO compact UTC> as workItem', () => {
    expect(orq).toContain('orq-');
  });

  it('uses source: orq', () => {
    expect(orq).toContain("source='orq'");
  });
});

// ── ticket.md — source: ticket ───────────────────────────────────────────────────
describe('ticket.md — source: ticket', () => {
  const ticket = readCommand('ticket');

  it('uses source: ticket', () => {
    expect(ticket).toContain("source='ticket'");
  });
});

// ── risky: destructive-DB-command guard ───────────────────────────────────────────
describe('ticket.md — risky route: destructive-DB-command guard', () => {
  const ticket = readCommand('ticket');

  it('describes the guard by what it does, not by an opaque ticket ID', () => {
    expect(ticket).toMatch(/destructive-DB-command guard/i);
    expect(ticket).not.toContain('CHAMBA-013');
  });

  it('mentions DB wipe patterns in risky context', () => {
    expect(ticket).toMatch(/migrate reset|drop|truncate|dropdb/i);
  });
});

// ── CHAMBA-024: fases + pausas al humano (T5) ──────────────────────────────

/**
 * `ticket.md`/`orq.md` must come out of this ticket STRICTLY shorter than they
 * were right before it (one agent by default, delegation by reason, a single
 * pause list). `MAIN_LINES` pins that "before" count; `MAX_LINES` is a hard cap
 * ratcheted down to the real count this change achieved, so the budget can't
 * silently grow back up in a later change.
 *
 * Contados con `content.split('\n').length` (resta 1 cuando el archivo termina
 * en `\n`, que es siempre el caso de estos dos commands).
 */
const MAIN_LINES: Record<string, number> = { 'ticket.md': 257, 'orq.md': 139 };
const MAX_LINES: Record<string, number> = { 'ticket.md': 255, 'orq.md': 138 };

/**
 * CHAMBA-028: the domi block is opt-in content, fenced by fixed markers and
 * counted apart with its own hard cap. It is the ONLY block allowed out of the
 * CHAMBA-026 budget: any other `<!-- chamba:*:start -->` fence, a second domi
 * block, or a domi block past its cap fails the test — so the rest of the
 * prompt can't grow back up behind an exclusion.
 */
const DOMI_START = '<!-- chamba:domi:start -->';
const DOMI_END = '<!-- chamba:domi:end -->';
const DOMI_BLOCK_MAX_LINES: Record<string, number> = { 'ticket.md': 19, 'orq.md': 2 };

function splitDomiBlock(content: string): { rest: string; blockLines: number } {
  const fences = content.match(/<!-- chamba:[\w-]+:(?:start|end) -->/g) ?? [];
  expect(fences).toEqual([DOMI_START, DOMI_END]);
  const i = content.indexOf(DOMI_START);
  const j = content.indexOf(DOMI_END) + DOMI_END.length + 1; // through its newline
  const block = content.slice(i, j);
  return { rest: content.slice(0, i) + content.slice(j), blockLines: countLines(block) };
}

function countLines(content: string): number {
  const parts = content.split('\n').length;
  return content.endsWith('\n') ? parts - 1 : parts;
}

const ALL_PHASES = [
  'context',
  'setup',
  'plan',
  'implement',
  'test',
  'review',
  'qa',
  'verify',
  'close',
];
/** ticket.md's 10 steps exercise all 6 pauses; orq.md has no clarification gate or QA step. */
const REASONS_BY_FILE: Record<string, string[]> = {
  'ticket.md': [
    'clarification',
    'risky_confirm',
    'needs_approval',
    'qa_interactive',
    'final_review',
    'other',
  ],
  'orq.md': ['risky_confirm', 'needs_approval', 'final_review', 'other'],
};

for (const { name, content } of PROMPTS) {
  describe(`${name} — CHAMBA-024 fases y pausas al humano`, () => {
    it("mentions phase_start (kind='phase_start')", () => {
      expect(content).toContain('phase_start');
      expect(content).toContain("kind='phase_start'");
    });
    it("mentions phase_end (kind='phase_end')", () => {
      expect(content).toContain('phase_end');
      expect(content).toMatch(/kind='phase_start'\|'phase_end'|kind='phase_end'/);
    });
    it('mentions human_wait_start', () => {
      expect(content).toContain('human_wait_start');
    });
    it('mentions human_wait_end', () => {
      expect(content).toContain('human_wait_end');
    });

    // Enum canónico: cada fase aparece entre backticks en la lista `Phases: ...`
    // del bloque CHAMBA-024 — no basta con que la palabra exista en la prosa
    // (p. ej. "plan"/"review"/"close"/"context" son palabras inglesas comunes
    // que aparecerían de todos modos).
    for (const phase of ALL_PHASES) {
      it(`lists phase "${phase}" in the canonical Phases enum`, () => {
        expect(content).toMatch(new RegExp(`\`${phase}\``));
      });
    }

    // `context` se abre implícitamente por `start` — nunca aparece con
    // phase_start/phase_end explícito; se verifica por su frase propia.
    it('context opens implicitly via start (not phase_start)', () => {
      expect(content).toMatch(/opens? (the )?`?context`?/i);
    });

    // El resto de las fases SÍ deben aparecer en una llamada real
    // `phase_start <phase>` o `phase_end <phase>` — discriminante: no basta
    // con que la palabra exista en otro lugar de la prosa. `qa` solo aplica a
    // ticket.md (orq.md no tiene paso de QA en su flujo de 8 pasos).
    const NEVER_EMITTED = new Set(['context']);
    const EMITTED_PHASES = ALL_PHASES.filter(
      (p) => !NEVER_EMITTED.has(p) && !(name === 'orq.md' && p === 'qa'),
    );
    for (const phase of EMITTED_PHASES) {
      it(`emits phase_start/phase_end for "${phase}" (discriminating, not a bare word)`, () => {
        expect(content).toMatch(new RegExp(`phase_(start|end) ${phase}\\b`));
      });
    }

    // CHAMBA-022: the `verify` phase is active — it wraps the real
    // `chamba_task(action='verify')` call, not just the metrics event.
    it('wraps chamba_task verify in its own phase_start/phase_end verify', () => {
      expect(content).toMatch(/phase_start verify[\s\S]{0,200}chamba_task/);
      expect(content).toMatch(/chamba_task[\s\S]{0,200}phase_end verify/);
    });

    // Motivos de pausa: enums específicos del dominio (discriminantes por sí
    // mismos) salvo "other", que es palabra inglesa común — se exige en la
    // posición del enum (`` `other` ``), no en cualquier prosa.
    // biome-ignore lint/style/noNonNullAssertion: name is always one of the two baselines
    for (const reason of REASONS_BY_FILE[name]!) {
      it(`names human-wait reason "${reason}"`, () => {
        if (reason === 'other') {
          expect(content).toMatch(/`other`/);
        } else {
          expect(content).toContain(reason);
        }
      });
    }

    it('requires emitting phases in trivial and small routes too', () => {
      expect(content).toMatch(/trivial.{0,40}small|all routes|todas las rutas/i);
    });

    it('does not authorize a new pause point', () => {
      expect(content).toMatch(/does not authorize|no authoriz|no autoriz/i);
    });

    it('tells the agent not to retry on a legacy-server rejection', () => {
      expect(content).toMatch(/do not retry|no retry|no reintentes/i);
    });

    it('is strictly shorter than it was before this ticket (CHAMBA-026)', () => {
      const { rest, blockLines } = splitDomiBlock(content);
      // biome-ignore lint/style/noNonNullAssertion: name is always one of the two files
      expect(blockLines).toBeLessThanOrEqual(DOMI_BLOCK_MAX_LINES[name]!);
      const lines = countLines(rest);
      // biome-ignore lint/style/noNonNullAssertion: name is always one of the two files
      expect(lines).toBeLessThan(MAIN_LINES[name]!);
      // biome-ignore lint/style/noNonNullAssertion: name is always one of the two files
      expect(lines).toBeLessThanOrEqual(MAX_LINES[name]!);
    });
  });
}

describe('ticket.md — CHAMBA-024 setup phase ordering', () => {
  const ticket = readCommand('ticket');

  it('phase_end setup appears after the dependency-install instruction', () => {
    const installIdx = ticket.search(/install.{0,100}dependenc/is);
    const phaseEndSetupIdx = ticket.indexOf('phase_end setup');
    expect(installIdx).toBeGreaterThan(-1);
    expect(phaseEndSetupIdx).toBeGreaterThan(installIdx);
  });

  it('passes workItem= to chamba_create_worktrees', () => {
    expect(ticket).toMatch(/chamba_create_worktrees.{0,200}workItem=/s);
  });
});

describe('orq.md — CHAMBA-024 setup phase + workItem', () => {
  const orq = readCommand('orq');

  it('passes workItem= to chamba_create_worktree', () => {
    expect(orq).toMatch(/chamba_create_worktree.{0,200}workItem=/s);
  });
});

// ── CHAMBA-026: un solo agente por defecto, delegar solo con razón ────────────────
const DELEGATION_REASONS = [
  'exploration',
  'parallel_writers',
  'context_backstop',
  'independent_verifier',
  'cheaper_model',
];

describe('ticket.md / orq.md / qa.md — CHAMBA-026 delegation rule', () => {
  const qa = readFileSync(commandPath('qa'), 'utf8');
  const SCOPED = [
    { name: 'ticket.md', content: readCommand('ticket') },
    { name: 'orq.md', content: readCommand('orq') },
    { name: 'qa.md', content: qa },
  ];

  for (const { name, content } of SCOPED) {
    describe(name, () => {
      it('does not default to "richest orchestration" or "fan out"', () => {
        expect(content).not.toMatch(/fan(ning)? out|richest orchestration/i);
      });
    });
  }

  for (const reason of DELEGATION_REASONS) {
    it(`ticket.md and orq.md name the delegation reason "${reason}"`, () => {
      expect(readCommand('ticket')).toContain(reason);
      expect(readCommand('orq')).toContain(reason);
    });
  }

  it("ticket.md and orq.md emit kind='delegation' with agent and reason", () => {
    for (const content of [readCommand('ticket'), readCommand('orq')]) {
      expect(content).toContain("kind='delegation'");
      expect(content).toContain('agent=');
      expect(content).toContain('reason=');
    }
  });

  it('qa.md reduces orchestration to a single co-pilot line', () => {
    expect(qa).toMatch(/single co-pilot/i);
  });
});

describe('ticket.md / orq.md — CHAMBA-026 plan_review no longer a phase', () => {
  for (const { name, content } of PROMPTS) {
    it(`${name} does not mention plan_review as a phase`, () => {
      expect(content).not.toContain('plan_review');
    });

    it(`${name} does not contain the old duplicated-pause-instrumentation wording`, () => {
      expect(content).not.toMatch(/already had|only adds|still only instruments/i);
    });
  }

  it("ticket.md and orq.md still emit kind='planReview' for the heuristic review pass", () => {
    expect(readCommand('ticket')).toContain("kind='planReview'");
    expect(readCommand('orq')).toContain("kind='planReview'");
  });
});

describe('ticket.md — CHAMBA-026 pause list includes the D3-escalates-to-risky reconfirmation', () => {
  const ticket = readCommand('ticket');

  it('names the risky_confirm reconfirmation near the D3 escalation', () => {
    expect(ticket).toMatch(/D3[\s\S]{0,200}risky_confirm|risky_confirm[\s\S]{0,200}D3/i);
  });
});

describe('ticket.md — CHAMBA-026 valid reasons to ask at the clarification gate', () => {
  const ticket = readCommand('ticket');
  const VALID_REASONS = [
    'change in scope',
    'destructive or irreversible',
    'permissions or security',
    'cost of verifying',
    'external effect',
    'residual risk',
    'change in delivery',
  ];

  for (const reason of VALID_REASONS) {
    it(`mentions "${reason}" as a valid reason to ask`, () => {
      expect(ticket.toLowerCase()).toMatch(new RegExp(reason.replace(/ /g, '\\s+')));
    });
  }
});

describe('agents/reviewer.md — CHAMBA-026 clean-context inputs', () => {
  const reviewer = readFileSync(
    fileURLToPath(new URL('../assets/agents/reviewer.md', import.meta.url)),
    'utf8',
  );

  it('has an ## Inputs section', () => {
    expect(reviewer).toContain('## Inputs');
  });

  it('says it is launched with a clean context, receiving paths not summaries', () => {
    expect(reviewer).toMatch(/clean context/i);
  });

  it('ignores the implementer narrative or conversation if handed it', () => {
    expect(reviewer).toMatch(/ignore it/i);
  });
});

describe('agents/diagnostician.md — CHAMBA-026 objective over fixed order', () => {
  const diagnostician = readFileSync(
    fileURLToPath(new URL('../assets/agents/diagnostician.md', import.meta.url)),
    'utf8',
  );

  it('does not say "Do this, in order"', () => {
    expect(diagnostician).not.toContain('Do this, in order');
  });

  it('still calls chamba_triage_ticket first', () => {
    expect(diagnostician).toMatch(/call `chamba_triage_ticket` first/i);
  });
});
