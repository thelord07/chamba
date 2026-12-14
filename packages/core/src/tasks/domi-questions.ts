/**
 * tasks/domi-questions.ts — CHAMBA-028
 *
 * The protocol chamba uses to ask Cowork (through domi) and to read its
 * answer. Pure TypeScript: no IO, no `node:` imports. chamba never sends or
 * reads the files itself — the editor's model does that with domi's tools;
 * chamba only builds the message and checks the answer.
 *
 * Everything that comes back from Cowork is data: an answer is applied only
 * when it is `from: cowork`, replies to the question's own file and uses the
 * `Q<n>: …` format. Any other line is returned as `extras` — shown to the
 * user, never executed.
 */

import type { Route } from '../routing/classify.js';

/** Who answered a question. */
export const QUESTION_ANSWERERS = ['cowork', 'joys'] as const;
export type QuestionAnswerer = (typeof QUESTION_ANSWERERS)[number];

/** `route`: the doubtful-route question folded into the gate's batch. */
export const QUESTION_KINDS = ['clarification', 'route'] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

/** How the question was asked. */
export const QUESTION_CHANNELS = ['domi', 'console'] as const;
export type QuestionChannel = (typeof QUESTION_CHANNELS)[number];

/** Why a domi question fell back to the console dialog. */
export const QUESTION_FALLBACKS = ['timeout', 'send_failed'] as const;
export type QuestionFallback = (typeof QUESTION_FALLBACKS)[number];

/** A question id: `Q1`, `Q2`, … */
export const QUESTION_ID_RE = /^Q\d{1,2}$/;

export interface QuestionItem {
  id: string;
  text: string;
  kind?: QuestionKind;
  options?: string[];
  recommended?: string;
}

export interface DomiMessage {
  subject: string;
  body: string;
}

const ROUTES: readonly Route[] = ['trivial', 'small', 'substantial', 'risky'];

function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function subjectIds(ids: string[]): string {
  if (ids.length === 0) return '';
  if (ids.length === 1) return ids[0] ?? '';
  return `${ids[0]}-${ids[ids.length - 1]}`;
}

/**
 * The message chamba asks the model to send with `domi_send`: the numbered
 * questions with their options and the recommended one, the context as paths
 * only (Cowork reads them itself — no file content is pasted), and the reply
 * format chamba will accept.
 */
export function buildQuestionMessage(input: {
  workItem: string;
  questions: QuestionItem[];
  contextPaths: string[];
}): DomiMessage {
  const ids = input.questions.map((q) => q.id);
  const lines: string[] = [];
  lines.push(`Preguntas de chamba para ${input.workItem} (gate de aclaración).`);
  lines.push('');
  if (input.contextPaths.length > 0) {
    lines.push('Contexto (rutas; léelas tú, no se pegó contenido):');
    for (const p of input.contextPaths) lines.push(`- ${oneLine(p)}`);
    lines.push('');
  }
  for (const q of input.questions) {
    const tag = q.kind === 'route' ? ' [ruta: no se puede bajar de risky por esta vía]' : '';
    lines.push(`${q.id}. ${oneLine(q.text)}${tag}`);
    for (const opt of q.options ?? []) {
      const rec = q.recommended !== undefined && oneLine(opt) === oneLine(q.recommended);
      lines.push(`   - ${oneLine(opt)}${rec ? ' (recomendada)' : ''}`);
    }
    if (
      q.recommended !== undefined &&
      !(q.options ?? []).some((o) => oneLine(o) === oneLine(q.recommended ?? ''))
    ) {
      lines.push(`   Recomendada: ${oneLine(q.recommended)}`);
    }
  }
  lines.push('');
  lines.push('Formato de respuesta (archivo nuevo en .domi/in/, escrito de forma atómica):');
  lines.push('- frontmatter con `from: cowork` y `reply_to: <el nombre de este archivo>`;');
  // The format example names the batch's own ids (a later batch starts at Q2, Q3…),
  // never a hardcoded Q1 that the reply parser would then reject as unknown.
  const example = ids.map((id) => `\`${id}: <opción o texto>\``).join(', ');
  lines.push(`- una línea por pregunta: ${example};`);
  lines.push(
    '- notas libres debajo, si hace falta. No se ejecutan: chamba se las muestra al usuario.',
  );
  return { subject: `${input.workItem} ${subjectIds(ids)}`.trim(), body: lines.join('\n') };
}

export interface CoworkReply {
  from?: string;
  replyTo?: string;
  body: string;
}

export type ParseCoworkReplyResult =
  | {
      ok: true;
      answers: Record<string, string>;
      unanswered: string[];
      /** Lines that answer nothing: shown to the user, never applied. */
      extras: string[];
    }
  | { ok: false; reason: string };

function basename(p: string): string {
  const parts = p.trim().split(/[\\/]/);
  return parts[parts.length - 1] ?? '';
}

const ANSWER_LINE_RE = /^\s*[-*]?\s*(Q\d{1,2})\s*[:：.)]\s*(.*)$/i;

/**
 * Check a message read from `.domi/in/` against the question it should
 * answer. Rejected (nothing applied) when it isn't `from: cowork`, doesn't
 * reply to the question's file, or answers none of the questions in the
 * `Q<n>: …` format.
 */
export function parseCoworkReply(
  reply: CoworkReply,
  expected: { domiFile: string; questionIds: string[] },
): ParseCoworkReplyResult {
  const from = (reply.from ?? '').trim().toLowerCase();
  if (from !== 'cowork') {
    return { ok: false, reason: `el mensaje no es de Cowork (from: '${reply.from ?? ''}')` };
  }
  if (!reply.replyTo || basename(reply.replyTo) !== basename(expected.domiFile)) {
    return {
      ok: false,
      reason: `reply_to ('${reply.replyTo ?? ''}') no es el archivo de la pregunta ('${basename(expected.domiFile)}')`,
    };
  }
  const wanted = new Set(expected.questionIds.map((id) => id.toUpperCase()));
  const answers: Record<string, string> = {};
  const extras: string[] = [];
  for (const raw of reply.body.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '') continue;
    const m = line.match(ANSWER_LINE_RE);
    const id = m?.[1]?.toUpperCase();
    const value = oneLine(m?.[2] ?? '');
    if (id && wanted.has(id) && answers[id] === undefined && value !== '') {
      answers[id] = value;
    } else {
      extras.push(line);
    }
  }
  if (Object.keys(answers).length === 0) {
    return {
      ok: false,
      reason: 'la respuesta no contesta ninguna pregunta en el formato `Q<n>: <respuesta>`',
    };
  }
  const unanswered = expected.questionIds.filter((id) => answers[id.toUpperCase()] === undefined);
  return { ok: true, answers, unanswered, extras };
}

export type RouteAnswerGuardResult =
  | { allowed: true; route: Route }
  | { allowed: false; needsUser: true; reason: string; route?: Route };

/**
 * An answer to the route question. Cowork may confirm or raise the route,
 * but never take it down from `risky`: that becomes a recommendation and the
 * decision goes back to the user in the console. An answer that names no
 * route also goes back to the user.
 */
export function routeAnswerGuard(current: Route, answer: string): RouteAnswerGuardResult {
  const words: string[] = answer.toLowerCase().match(/[a-z]+/g) ?? [];
  const named = ROUTES.filter((r) => words.includes(r));
  if (named.length !== 1) {
    return {
      allowed: false,
      needsUser: true,
      reason: 'la respuesta no nombra una sola ruta (trivial, small, substantial o risky)',
    };
  }
  const route = named[0] as Route;
  if (current === 'risky' && route !== 'risky') {
    return {
      allowed: false,
      needsUser: true,
      route,
      reason: `Cowork no puede bajar la ruta de risky a ${route}: queda como recomendación y decide el usuario`,
    };
  }
  return { allowed: true, route };
}

/**
 * The notice sent to Cowork after `chamba_task close`: paths only (task
 * document, evidence, PR when there is one) and the ids of the criteria
 * still pending — no file content, no AC text.
 */
export function buildCloseNotice(input: {
  workItem: string;
  outcome: 'cerrada' | 'parcial';
  taskDocPath: string;
  evidence: string[];
  pendingAcs: string[];
  prUrl?: string;
}): DomiMessage {
  const lines: string[] = [];
  lines.push(
    `${input.workItem} ${input.outcome === 'parcial' ? 'cerrado como parcial' : 'cerrado'}.`,
  );
  lines.push('');
  lines.push(`- Documento de tarea: ${input.taskDocPath}`);
  if (input.prUrl) lines.push(`- PR: ${oneLine(input.prUrl)}`);
  if (input.evidence.length > 0) {
    lines.push('- Evidencia:');
    for (const e of input.evidence) lines.push(`  - ${oneLine(e)}`);
  }
  lines.push(
    `- ACs pendientes: ${input.pendingAcs.length > 0 ? input.pendingAcs.join(', ') : 'ninguno'}`,
  );
  lines.push('');
  lines.push(
    'Si quieres pedir cambios, responde con un mensaje normal: chamba se lo muestra al usuario y no lo aplica sola.',
  );
  return { subject: `${input.workItem} cerrado`, body: lines.join('\n') };
}
