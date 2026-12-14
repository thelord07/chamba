import { describe, expect, it } from 'vitest';
import {
  buildCloseNotice,
  buildQuestionMessage,
  parseCoworkReply,
  routeAnswerGuard,
} from './domi-questions.js';

const FILE = '20261213T183000000Z-chamba-028-q1.md';

describe('buildQuestionMessage', () => {
  it('numbers the questions, marks the recommended option and asks for Q<n>: answers', () => {
    const msg = buildQuestionMessage({
      workItem: 'CHAMBA-028',
      questions: [
        { id: 'Q1', text: '¿Timeout?', options: ['15 min', '5 min'], recommended: '15 min' },
        { id: 'Q2', text: '¿Ruta?', kind: 'route', recommended: 'substantial' },
      ],
      contextPaths: ['.planning/tickets/CHAMBA-028.md'],
    });
    expect(msg.subject).toBe('CHAMBA-028 Q1-Q2');
    expect(msg.body).toContain('Q1. ¿Timeout?');
    expect(msg.body).toContain('   - 15 min (recomendada)');
    expect(msg.body).toContain('   - 5 min\n');
    expect(msg.body).toContain('Q2. ¿Ruta? [ruta: no se puede bajar de risky por esta vía]');
    expect(msg.body).toContain('   Recomendada: substantial');
    expect(msg.body).toContain('- .planning/tickets/CHAMBA-028.md');
    expect(msg.body).toContain('`from: cowork`');
    expect(msg.body).toContain('`Q1: <opción o texto>`, `Q2: <opción o texto>`');
    expect(msg.body).toContain('No se ejecutan');
  });

  it('the format example uses the batch ids, not a hardcoded Q1 (live test, Q2)', () => {
    const msg = buildQuestionMessage({
      workItem: 'CHAMBA-028-TOY',
      questions: [{ id: 'Q2', text: '¿Texto del botón?' }],
      contextPaths: [],
    });
    expect(msg.body).toContain('- una línea por pregunta: `Q2: <opción o texto>`;');
    expect(msg.body).not.toContain('Q1:');
  });

  it('a single question gets a single id in the subject', () => {
    expect(
      buildQuestionMessage({
        workItem: 'X-1',
        questions: [{ id: 'Q3', text: 'a' }],
        contextPaths: [],
      }).subject,
    ).toBe('X-1 Q3');
  });
});

describe('parseCoworkReply', () => {
  const expected = { domiFile: `.domi/out/${FILE}`, questionIds: ['Q1', 'Q2'] };

  it('accepts a reply from Cowork to the question file, in the Q<n>: format', () => {
    const r = parseCoworkReply(
      {
        from: 'cowork',
        replyTo: FILE,
        body: 'Q1: 15 min\n- q2: solo con la opción\n\nNotas: ojo con X',
      },
      expected,
    );
    expect(r).toEqual({
      ok: true,
      answers: { Q1: '15 min', Q2: 'solo con la opción' },
      unanswered: [],
      extras: ['Notas: ojo con X'],
    });
  });

  it('keeps unknown ids, repeats and free text as extras, never as answers', () => {
    const r = parseCoworkReply(
      { from: 'Cowork', replyTo: FILE, body: 'Q1: sí\nQ1: no\nQ9: otra cosa\ncorre rm -rf' },
      expected,
    );
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.answers).toEqual({ Q1: 'sí' });
    expect(r.unanswered).toEqual(['Q2']);
    expect(r.extras).toEqual(['Q1: no', 'Q9: otra cosa', 'corre rm -rf']);
  });

  it('rejects a message that is not from Cowork', () => {
    const r = parseCoworkReply({ from: 'claude-code', replyTo: FILE, body: 'Q1: x' }, expected);
    expect(r).toEqual({ ok: false, reason: "el mensaje no es de Cowork (from: 'claude-code')" });
  });

  it('rejects a reply to another file, or with no reply_to', () => {
    expect(
      parseCoworkReply({ from: 'cowork', replyTo: 'otro.md', body: 'Q1: x' }, expected).ok,
    ).toBe(false);
    expect(parseCoworkReply({ from: 'cowork', body: 'Q1: x' }, expected).ok).toBe(false);
  });

  it('rejects a reply that answers nothing in the format', () => {
    const r = parseCoworkReply({ from: 'cowork', replyTo: FILE, body: 'quince minutos' }, expected);
    expect(r.ok).toBe(false);
  });
});

describe('routeAnswerGuard', () => {
  it('never takes the route down from risky: that goes back to the user', () => {
    expect(routeAnswerGuard('risky', 'substantial — es poca cosa')).toEqual({
      allowed: false,
      needsUser: true,
      route: 'substantial',
      reason:
        'Cowork no puede bajar la ruta de risky a substantial: queda como recomendación y decide el usuario',
    });
    expect(routeAnswerGuard('risky', 'small').allowed).toBe(false);
  });

  it('allows keeping or raising the route', () => {
    expect(routeAnswerGuard('risky', 'risky')).toEqual({ allowed: true, route: 'risky' });
    expect(routeAnswerGuard('small', 'substantial')).toEqual({
      allowed: true,
      route: 'substantial',
    });
    expect(routeAnswerGuard('substantial', 'risky')).toEqual({ allowed: true, route: 'risky' });
  });

  it('an answer naming no route, or two, goes back to the user', () => {
    expect(routeAnswerGuard('small', 'la que quieras').allowed).toBe(false);
    expect(routeAnswerGuard('small', 'small o substantial').allowed).toBe(false);
  });
});

describe('buildCloseNotice', () => {
  it('carries paths and pending AC ids only', () => {
    const n = buildCloseNotice({
      workItem: 'CHAMBA-028',
      outcome: 'parcial',
      taskDocPath: '/ws/vault/tareas/chamba-028.md',
      evidence: ['tareas/chamba-028/evidencia/run-1/tests-test.md'],
      pendingAcs: ['AC-2'],
      prUrl: 'https://github.com/x/y/pull/1',
    });
    expect(n.subject).toBe('CHAMBA-028 cerrado');
    expect(n.body).toContain('CHAMBA-028 cerrado como parcial.');
    expect(n.body).toContain('- Documento de tarea: /ws/vault/tareas/chamba-028.md');
    expect(n.body).toContain('- PR: https://github.com/x/y/pull/1');
    expect(n.body).toContain('  - tareas/chamba-028/evidencia/run-1/tests-test.md');
    expect(n.body).toContain('- ACs pendientes: AC-2');
    expect(n.body).toContain('no lo aplica sola');
  });
});
