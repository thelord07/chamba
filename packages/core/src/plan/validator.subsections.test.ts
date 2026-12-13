import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { planSubtasks, validatePlan } from './validator.js';

/** CHAMBA-032: headings nested under a section belong to it (`### S1` under `## Subtasks`). */

const AC = `## Acceptance criteria
- [ ] the change is covered by tests in src/x.test.ts
`;

function codes(plan: string): string[] {
  return validatePlan({ plan, task: 't' }).issues.map((i) => i.code);
}

describe('validatePlan — subtasks in subsections (CHAMBA-032)', () => {
  it('matrix 5: ### S1…S3 without bullets → no no-subtasks, 3 subtasks', () => {
    const plan = `${AC}
## Subtasks
### S1 — implementer: catálogo de modelos
### S2 — implementer: lectura por partes
### S3 — tester: matriz de tests
`;
    expect(codes(plan)).not.toContain('no-subtasks');
    expect(planSubtasks(plan)).toHaveLength(3);
    expect(codes(plan)).not.toContain('subtask-without-worker');
  });

  it('matrix 6: a ### with bullets is ONE subtask, not counted twice', () => {
    const plan = `${AC}
## Subtasks
### S1 — catálogo
- implementer: nuevo modelo en core/src/models/catalog.ts
- implementer: defaults en core/src/config/defaults.ts
`;
    const items = planSubtasks(plan);
    expect(items).toHaveLength(1);
    expect(items[0]).toContain('s1 — catálogo');
    expect(items[0]).toContain('catalog.ts');
    // worker named in the body counts for the ### subtask
    expect(codes(plan)).not.toContain('subtask-without-worker');
  });

  it('direct bullets and ### subsections add up without double counting', () => {
    const plan = `${AC}
## Subtasks
- implementer: preparar el terreno en src/a.ts
### S2 — implementer: otra cosa
- detalle uno
#### nota interna
- detalle dos
## Risks
- none identified here
`;
    expect(planSubtasks(plan)).toHaveLength(2);
  });

  it('a repeated heading still adds up (as the old parser did)', () => {
    const plan = `${AC}
## Subtasks
- implementer: primera parte en src/a.ts
## Notes
- algo
## Subtasks
### S2 — tester: segunda parte en src/a.test.ts
`;
    expect(planSubtasks(plan)).toHaveLength(2);
  });

  it('matrix 7: no subtasks section → no-subtasks still fires', () => {
    expect(codes(`${AC}\n## Risks\n- something concrete\n`)).toContain('no-subtasks');
  });

  it('a sibling ## heading closes the Subtasks section', () => {
    const plan = `${AC}
## Subtasks
## Tests
### T1 — implementer: unit tests
`;
    expect(codes(plan)).toContain('no-subtasks');
  });

  it('vague-subtask and worker checks apply to ### subtasks', () => {
    const plan = `${AC}
## Subtasks
### S1
### S2 — build the thing in src/x.ts
`;
    const c = codes(plan);
    expect(c).toContain('vague-subtask');
    expect(c).toContain('subtask-without-worker');
  });

  it('other sections follow the same rule: risks under ### count', () => {
    const plan = `${AC}
## Subtasks
- implementer: touch src/auth/session.ts
## Risks
### Auth
- la sesión puede invalidarse; mitigado con tests de regresión
`;
    expect(codes(plan)).not.toContain('missing-risk-assessment');
  });

  it('open questions under ### are still detected', () => {
    const plan = `${AC}
## Subtasks
- implementer: do the thing in src/x.ts
## Open questions
### Scope
- ¿incluimos el endpoint viejo en esta entrega?
`;
    expect(codes(plan)).toContain('unresolved-open-questions');
  });

  it('matrix 8: the saved CHAMBA-030 plan no longer yields no-subtasks', () => {
    const plan = readFileSync(join(import.meta.dirname, '__fixtures__/chamba-030-plan.md'), 'utf8');
    expect(codes(plan)).not.toContain('no-subtasks');
    expect(planSubtasks(plan)).toHaveLength(4);
  });
});
