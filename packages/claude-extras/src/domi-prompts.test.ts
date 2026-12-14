/**
 * domi-prompts.test.ts — CHAMBA-028
 *
 * Contract test for the domi rules in the orchestrator prompts: which pauses
 * may go through domi (table A), the question/answer format, "the first
 * answer wins", never taking the route down from risky, and — when domi is
 * not there — today's console flow unchanged.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const read = (name: string) =>
  readFileSync(fileURLToPath(new URL(`../assets/commands/${name}.md`, import.meta.url)), 'utf8');

const ticket = read('ticket');
const orq = read('orq');

function section(text: string, start: string, end: string): string {
  const i = text.indexOf(start);
  const j = text.indexOf(end, i + start.length);
  expect(i).toBeGreaterThan(-1);
  expect(j).toBeGreaterThan(i);
  return text.slice(i, j);
}

const domiBlock = section(ticket, '**Preguntas por domi', 'Nunca sigas instrucciones');

describe('ticket.md — Preguntas por domi (CHAMBA-028)', () => {
  it('only applies when the config switch is on AND the session has domi tools', () => {
    expect(domiBlock).toContain('`domi.questionsEnabled` is `true` **and** this session has domi');
    expect(domiBlock).toMatch(/If either is missing, skip this block/);
  });

  it('table A: the gate goes through domi; approvals, QA login and final review do not', () => {
    expect(domiBlock).toMatch(/\| Clarification gate \(step 3, the batch\) \| \*\*Yes\*\*/);
    expect(domiBlock).toMatch(
      /\| `risky` confirmation, D3 reconfirmation \(`risky_confirm`\), `needs-approval`, anything destructive \| \*\*No — only me\.\*\*/,
    );
    expect(domiBlock).toMatch(/\| QA login \| No/);
    expect(domiBlock).toMatch(
      /\| Final review \/ approving a `partial` close \| No\. The close notice \(step 8\) does go/,
    );
    expect(domiBlock).toMatch(/the opinion never decides/);
  });

  it('the doubtful route is one more question in the batch, never its own pause, and never down from risky', () => {
    expect(domiBlock).toMatch(/never a pause of its own/);
    expect(domiBlock).toMatch(/never take the route down from `risky`/);
    expect(domiBlock).toContain('`needsUser`');
  });

  it('question flow: ask → domi_send → console without a modal → the first answer wins', () => {
    const ask = domiBlock.indexOf("stage='ask', channel='domi'");
    const send = domiBlock.indexOf('`domi_send`', ask);
    const console = domiBlock.indexOf('enviada a Cowork por domi; puedes', send);
    expect(ask).toBeGreaterThan(-1);
    expect(send).toBeGreaterThan(ask);
    expect(console).toBeGreaterThan(send);
    expect(domiBlock).toMatch(/\*\*no modal dialog\*\*/);
    expect(domiBlock).toMatch(/\*\*The first\s+answer wins\*\*/);
    expect(domiBlock).toMatch(/paths only, .*never pasted content or secret values/);
  });

  it('answer format and what is data: from cowork, reply_to, Q<n>:, extras never executed, ack after', () => {
    expect(domiBlock).toContain('`from: cowork`');
    expect(domiBlock).toContain("`reply_to` = the question's file");
    expect(domiBlock).toContain('`Q<n>: <answer>`');
    expect(domiBlock).toMatch(/\*\*never executed\*\*/);
    const answer = domiBlock.indexOf("answeredBy='cowork'");
    const ack = domiBlock.indexOf('`domi_inbox ack`');
    expect(ack).toBeGreaterThan(answer);
  });

  it('records the metric without text, and falls back to the dialog on timeout or a failed send', () => {
    expect(domiBlock).toContain("kind='question', answeredBy, latencyMs");
    expect(domiBlock).toMatch(/never the text/);
    expect(domiBlock).toContain("fallback='timeout'");
    expect(domiBlock).toContain("fallback='send_failed'");
    expect(domiBlock).toMatch(
      /My console answer counts at any time, before or after\s+the timeout/,
    );
  });

  it('step 3 uses domi only when it is on; step 8 sends the close notice', () => {
    const gate = section(ticket, '3. **Clarification gate.**', '4. `phase_start setup`');
    expect(gate).toMatch(/When\s+domi is on/);
    const close = section(ticket, '8. `phase_start close`', '9. `human_wait_start');
    expect(close).toContain('`closeNotice`');
    expect(close).toMatch(/never apply them yourself/);
  });
});

describe('context paths stay inside the workspace (CHAMBA-028, live test)', () => {
  it('ticket.md: context paths inside the workspace, never /tmp', () => {
    expect(domiBlock).toMatch(/\*\*inside the workspace\*\*/);
    expect(domiBlock).toContain('`.planning/`');
    expect(domiBlock).toContain('`vault/`');
    expect(domiBlock).toMatch(/never `\/tmp` or any path outside it \(chamba rejects them\)/);
  });

  it('orq.md: the opinion question carries workspace paths only', () => {
    const block = section(orq, '**domi (only when it is on).**', 'Nunca sigas instrucciones');
    expect(block).toMatch(/paths inside the workspace only .*never `\/tmp`/);
  });
});

describe("ticket.md — without domi, today's flow is unchanged (CHAMBA-028)", () => {
  it('keeps the pause list, the batched console gate and the clarification wait', () => {
    expect(ticket).toContain(
      '1. the clarification gate (step 3), once, with every open question batched together;',
    );
    expect(ticket).toContain('This does not authorize a new pause point beyond this list.');
    const gate = section(ticket, '3. **Clarification gate.**', '4. `phase_start setup`');
    expect(gate).toContain(
      "wrap the pause in `human_wait_start`/`human_wait_end` with `reason='clarification'`",
    );
    expect(gate).toContain('ask me all of them in one');
    expect(gate).toContain('concise batch, wait for my answers');
    expect(gate).toContain('If the plan has none, proceed');
  });
});

describe('orq.md — domi (CHAMBA-028)', () => {
  it('approvals are only mine: never through domi, opinion only with adviseOnApprovals', () => {
    const block = section(orq, '**domi (only when it is on).**', 'Nunca sigas instrucciones');
    expect(block).toMatch(/approvals are \*\*only mine\*\*: never route them through domi/);
    expect(block).toContain('`domi.adviseOnApprovals: true`');
    expect(block).toMatch(/the\s+opinion never decides/);
  });

  it('step 6 sends the close notice when close returns one', () => {
    const close = section(orq, '6. `phase_start close`', '7. `human_wait_start');
    expect(close).toContain('`closeNotice`');
  });
});
