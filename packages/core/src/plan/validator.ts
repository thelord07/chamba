import type { Workspace } from '../workspace/workspace.js';

export type IssueSeverity = 'error' | 'warning';

export interface Issue {
  code: string;
  severity: IssueSeverity;
  message: string;
}

export interface ValidatePlanInput {
  plan: string;
  task: string;
  context?: string;
  workspace?: Workspace;
}

export interface ValidationResult {
  issues: Issue[];
  suggestions: string[];
  riskFlags: string[];
}

const SENSITIVE_RE =
  /\b(auth|authentication|authorization|payments?|billing|migrations?|secrets?|credentials?|passwords?)\b/i;
const SENSITIVE_PATH_RE = /(^|\/)(auth|payments|billing|migrations|secrets?|credentials)(\/|$)/i;
const WORKER_RE = /\b(implementer|tester|reviewer|worker)\b/i;
const TESTS_RE = /\b(tests?|vitest|jest|spec|unit test|integration test)\b/i;
const PLACEHOLDER_RE = /\b(todo|tbd|fixme|placeholder)\b/i;
// Intent to remove code (English + Spanish). Used to require a referential-closure check.
const DELETION_RE =
  /\b(delete[ds]?|deleting|remove[ds]?|removing|removal|drop(?:ping|s|ped)?|eliminat\w*|deprecat\w*|elimina\w*|borra\w*|quita\w*)\b/i;
// Mentions of verifying that a removal left nothing dangling/orphaned.
const ORPHAN_CHECK_RE =
  /\b(orphan\w*|dead[-\s]?code|unused\s+(?:export|import|symbol|function|code|reference)|referential|callers?|knip|ts-prune|depcheck|type-?check|typecheck|tsc|build\s+(?:passes|green|clean))\b/i;
// An "Open questions" item is resolved when it carries an answer marker.
const RESOLVED_MARKER_RE =
  /\b(answers?|answered|resolved|resuelt\w*|respuesta|respondid\w*|decidid\w*|confirmed|confirmad\w*)\b|→|=>/i;
// Signals a user-facing change that warrants an acceptance-QA phase.
const FRONTEND_RE =
  /\b(react|vue|angular|next\.?js|nextjs|svelte|frontend|front-end|user interface|screen|browser)\b|\bUI\b|\.(tsx|jsx|vue|svelte)\b/i;
// Signals the ticket targets a mobile app (React Native / Expo).
const MOBILE_SIGNAL_RE = /\b(react native|react-native|expo|expo-router|detox|maestro)\b/i;
// Names a concrete mobile run target (platform / simulator / device) in the QA plan.
const MOBILE_TARGET_RE =
  /\b(ios|android|simulator|emulator|expo go|device|iphone|ipad|pixel|avd)\b/i;

const DEFAULT_MODULES = new Set([
  'packages',
  'examples',
  'src',
  'test',
  'tests',
  'scripts',
  'docs',
  'app',
  '.chamba',
  '.github',
]);

/**
 * Validate a plan with programmatic heuristics — NO LLM. The editor's model
 * already reasons; chamba only checks the plan's structure for known anti-patterns.
 */
export function validatePlan(input: ValidatePlanInput): ValidationResult {
  const plan = input.plan;
  const lower = plan.toLowerCase();
  const sec = sections(plan);
  const issues: Issue[] = [];
  const suggestions: string[] = [];
  const riskFlags: string[] = [];

  // 1. Acceptance criteria present and concrete.
  const acItems = listItems(getSection(sec, 'acceptance criteria')).filter(isConcrete);
  if (!lower.includes('acceptance criteria') || acItems.length === 0) {
    issues.push({
      code: 'no-acceptance-criteria',
      severity: 'error',
      message: 'No explicit acceptance criteria with at least one concrete, checkable item.',
    });
    suggestions.push('Add an "## Acceptance criteria" section with checkable bullets.');
  }

  // 2. Tests mentioned (and not explicitly negated, e.g. "sin tests"/"no tests").
  const negatedTests = /\b(no|sin|without)\s+(unit\s+|integration\s+)?tests?\b/i.test(lower);
  if (!TESTS_RE.test(lower) || negatedTests) {
    issues.push({
      code: 'no-tests',
      severity: 'error',
      message: 'No tests mentioned. State how the change will be verified.',
    });
    suggestions.push('Add a tester subtask or a test-related acceptance criterion.');
  }

  // 3 & 4. Subtasks: present, with workers, concrete.
  const subtasks = subtaskItems(sec);
  if (subtasks.length === 0) {
    issues.push({
      code: 'no-subtasks',
      severity: 'error',
      message: 'No subtasks listed. Break the work into concrete steps.',
    });
  } else {
    if (!subtasks.some((it) => WORKER_RE.test(it))) {
      issues.push({
        code: 'subtask-without-worker',
        severity: 'error',
        message: 'Subtasks have no worker assigned (implementer / tester / reviewer).',
      });
      suggestions.push('Prefix each subtask with the responsible worker.');
    }
    const vague = subtasks.filter((it) => !isConcrete(it)).length;
    if (vague > 0) {
      issues.push({
        code: 'vague-subtask',
        severity: 'warning',
        message: `${vague} subtask(s) lack a concrete description (placeholder or too short).`,
      });
    }
  }

  // 5. Files outside the known workspace modules.
  const files = extractPaths(plan);
  if (input.workspace && files.length > 0) {
    const known = knownModules(input.workspace);
    const outside = [...new Set(files.filter((f) => !known.has(topSegment(f))))];
    if (outside.length > 0) {
      riskFlags.push(`Touches files outside known modules: ${outside.join(', ')}`);
      suggestions.push('Confirm these paths are intended; they are not in the workspace map.');
    }
  }

  // 6. Sensitive areas without a risk assessment.
  const sensitive = SENSITIVE_RE.test(plan) || files.some((f) => SENSITIVE_PATH_RE.test(f));
  const hasRisk = listItems(getSection(sec, 'risk')).filter(isConcrete).length > 0;
  if (sensitive) {
    riskFlags.push('References a sensitive area (auth / payments / migrations / secrets).');
    if (!hasRisk) {
      issues.push({
        code: 'missing-risk-assessment',
        severity: 'error',
        message: 'Touches a sensitive area but has no risk assessment in the Risks section.',
      });
      suggestions.push('Add a concrete entry under "## Risks" describing the risk and mitigation.');
    }
  }

  // 7. Deletions without a referential-closure check (the backward-orphan gap).
  if (DELETION_RE.test(plan) && !ORPHAN_CHECK_RE.test(plan)) {
    issues.push({
      code: 'deletion-without-orphan-check',
      severity: 'warning',
      message:
        'The plan removes code but never mentions verifying referential closure: ' +
        'orphaned callers or now-unused exports left behind. Token grep alone misses these.',
    });
    suggestions.push(
      'After removing code, verify nothing was orphaned: run the build/typecheck and a ' +
        'dead-code check (e.g. knip / ts-prune), not just a grep.',
    );
  }

  // 8. Open questions left unresolved — answer them before executing.
  const openQuestions = [
    ...new Set([
      ...listItems(getSection(sec, 'open question')),
      ...listItems(getSection(sec, 'preguntas abiertas')),
      ...listItems(getSection(sec, 'clarification')),
    ]),
  ];
  const unresolved = openQuestions.filter((q) => isConcrete(q) && !RESOLVED_MARKER_RE.test(q));
  if (unresolved.length > 0) {
    issues.push({
      code: 'unresolved-open-questions',
      severity: 'warning',
      message: `${unresolved.length} open question(s) in the plan are unresolved. Ask the human and fold the answers in before executing.`,
    });
    suggestions.push(
      'Resolve the "Open questions" with the human (or mark each one answered) before creating worktrees.',
    );
  }

  // 9. User-facing plan without a QA (acceptance) section.
  const hasQaSection =
    hasSection(sec, 'qa plan') ||
    hasSection(sec, 'qa') ||
    hasSection(sec, 'acceptance test') ||
    hasSection(sec, 'manual test');
  if (FRONTEND_RE.test(plan) && !hasQaSection) {
    issues.push({
      code: 'missing-qa-plan',
      severity: 'warning',
      message:
        'The plan looks user-facing but has no "## QA plan": how to seed data, which ' +
        'users/URL to test with, and the acceptance criteria to walk through the running app.',
    });
    suggestions.push(
      'Add a "## QA plan" (seed, test users, URL, login steps, expected behaviour per acceptance criterion) so the qa agent can validate it.',
    );
  }

  // 10. QA plan present but its criteria aren't in Given/When/Then form → ambiguous to test.
  if (hasQaSection && !hasGivenWhenThen(qaSectionText(sec))) {
    issues.push({
      code: 'qa-criteria-not-testable',
      severity: 'warning',
      message:
        "The QA plan's acceptance criteria are not in Given/When/Then form. Each should " +
        'state the precondition (Given), the action (When) and the observable result (Then) ' +
        'so it is unambiguous to test.',
    });
    suggestions.push(
      'Rewrite each QA acceptance criterion as Given/When/Then (Dado/Cuando/Entonces).',
    );
  }

  // 11. A design reference (Figma) is present but the plan never captured the design.
  if (/figma\.com/i.test(plan) && !hasSection(sec, 'design')) {
    issues.push({
      code: 'missing-design-capture',
      severity: 'warning',
      message:
        'The ticket references a Figma design but the plan has no "## Design" section: ' +
        'the frames/nodes, breakpoints and states to build to and verify against.',
    });
    suggestions.push(
      'Add a "## Design" section (Figma link or screenshots, the specific frames/nodes, ' +
        'breakpoints, and states) so the implementer builds to it and the qa agent verifies against it.',
    );
  }

  // 12. Mobile ticket with a QA plan that never names a run target (platform/device).
  if (hasQaSection && MOBILE_SIGNAL_RE.test(plan) && !MOBILE_TARGET_RE.test(qaSectionText(sec))) {
    issues.push({
      code: 'mobile-qa-missing-target',
      severity: 'warning',
      message:
        'The ticket targets a mobile app (React Native / Expo) but the QA plan names no run ' +
        'target: which platform (iOS/Android), and whether to run on a simulator/emulator or ' +
        'a physical device via Expo Go.',
    });
    suggestions.push(
      'State the QA run target in the "## QA plan": platform(s), a simulator/emulator (or Expo Go ' +
        'on a device), and how to launch (expo start / dev client / EAS build). ' +
        'Run chamba_qa_capabilities to see what this machine has.',
    );
  }

  return { issues, suggestions, riskFlags };
}

/** The subtasks the validator counts in `plan` (CHAMBA-032; exposed for tests). */
export function planSubtasks(plan: string): string[] {
  return subtaskItems(sections(plan));
}

// --- markdown helpers ---------------------------------------------------------

/** One markdown heading and the raw lines that follow it, up to the next heading of any level. */
interface Section {
  heading: string;
  level: number;
  /** Raw body lines directly under this heading (no nested headings). */
  lines: string[];
}

/** Ordered sections; index 0 is the preamble before the first heading (level 0). */
type Sections = Section[];

const HEADING_RE = /^(#{1,6})\s+(.*)$/;

function sections(plan: string): Sections {
  const out: Sections = [{ heading: '', level: 0, lines: [] }];
  for (const line of plan.split('\n')) {
    const m = line.match(HEADING_RE);
    if (m) {
      out.push({
        heading: (m[2] ?? '').trim().toLowerCase(),
        level: (m[1] ?? '').length,
        lines: [],
      });
    } else {
      out[out.length - 1]?.lines.push(line);
    }
  }
  return out;
}

/** Index of the first heading whose text includes `name`, or -1. */
function findSection(secs: Sections, name: string): number {
  return secs.findIndex((s, i) => i > 0 && s.heading.includes(name));
}

/**
 * The deeper headings that follow `secs[idx]`, up to the next heading of the
 * same or a shallower level (CHAMBA-032: `### S1` under `## Subtasks`).
 */
function nestedSections(secs: Sections, idx: number): Section[] {
  const parent = secs[idx];
  if (!parent) return [];
  const nested: Section[] = [];
  for (let i = idx + 1; i < secs.length; i++) {
    const s = secs[i] as Section;
    if (s.level <= parent.level) break;
    nested.push(s);
  }
  return nested;
}

/**
 * Every section whose heading equals the first heading that includes `name`
 * (a repeated heading adds up, as the old Map-based parser did).
 */
function matchingSections(secs: Sections, name: string): number[] {
  const idx = findSection(secs, name);
  if (idx < 0) return [];
  const heading = (secs[idx] as Section).heading;
  return secs.flatMap((s, i) => (i > 0 && s.heading === heading ? [i] : []));
}

/**
 * Lines under the first heading whose text includes `name`, INCLUDING the
 * lines of the deeper headings nested under it (heading lines themselves are
 * kept, so `listItems` ignores them but a text check still sees them).
 */
function getSection(secs: Sections, name: string): string[] {
  const lines: string[] = [];
  for (const idx of matchingSections(secs, name)) {
    lines.push(...(secs[idx] as Section).lines);
    for (const s of nestedSections(secs, idx)) {
      lines.push(`${'#'.repeat(s.level)} ${s.heading}`, ...s.lines);
    }
  }
  return lines;
}

/** Whether any heading includes `name` (regardless of whether it has body lines). */
function hasSection(secs: Sections, name: string): boolean {
  return findSection(secs, name) >= 0;
}

/**
 * Subtasks (CHAMBA-032): the bullets directly under the Subtasks heading
 * count as before; each nested heading (`### S1 — …`) is ONE subtask whose
 * text is the heading plus its body, so its own bullets describe it instead
 * of being counted again.
 */
function subtaskItems(secs: Sections): string[] {
  const items: string[] = [];
  for (const idx of matchingSections(secs, 'subtasks')) {
    items.push(...listItems((secs[idx] as Section).lines));
    const nested = nestedSections(secs, idx);
    const top = Math.min(...nested.map((s) => s.level));
    for (let i = 0; i < nested.length; i++) {
      const s = nested[i] as Section;
      if (s.level !== top) continue;
      const body = [...s.lines];
      for (let j = i + 1; j < nested.length && (nested[j] as Section).level > s.level; j++) {
        const d = nested[j] as Section;
        body.push(d.heading, ...d.lines);
      }
      const detail = body.map((l) => l.trim()).filter((l) => l.length > 0);
      items.push([s.heading, ...detail].join(' '));
    }
  }
  return items;
}

/** Text of the first QA-ish section, most specific heading first. */
function qaSectionText(secs: Sections): string {
  for (const name of ['qa plan', 'acceptance test', 'manual test', 'qa']) {
    const lines = getSection(secs, name);
    if (lines.length > 0) return lines.join('\n');
  }
  return '';
}

/** True if the text carries a Given/When/Then structure (English or Spanish). */
function hasGivenWhenThen(text: string): boolean {
  const en = /\bgiven\b/i.test(text) && /\bwhen\b/i.test(text) && /\bthen\b/i.test(text);
  const es = /\bdado\b/i.test(text) && /\bcuando\b/i.test(text) && /\bentonces\b/i.test(text);
  return en || es;
}

function listItems(lines: string[]): string[] {
  const items: string[] = [];
  for (const line of lines) {
    const m = line.match(/^\s*(?:\d+\.|[-*])\s+(.*)$/);
    if (m) items.push((m[1] ?? '').trim());
  }
  return items;
}

function isConcrete(item: string): boolean {
  const stripped = item
    .replace(/<!--.*?-->/g, '')
    .replace(/\[[ xX]?\]/g, '')
    .replace(/\*\*/g, '')
    .trim();
  if (stripped.length < 6) return false;
  if (/^\.+$/.test(stripped)) return false;
  if (PLACEHOLDER_RE.test(stripped)) return false;
  return true;
}

function extractPaths(plan: string): string[] {
  const matches = plan.match(/[\w.@-]+(?:\/[\w.@-]+)+/g) ?? [];
  return matches.filter((p) => !p.startsWith('http') && !p.includes('://'));
}

function topSegment(path: string): string {
  const clean = path.replace(/^\.\//, '').replace(/^\//, '');
  return clean.split('/')[0] ?? clean;
}

function knownModules(ws: Workspace): Set<string> {
  const known = new Set<string>(DEFAULT_MODULES);
  for (const dir of ws.folderMap) known.add(dir);
  for (const p of ws.projects) {
    if (p.path !== '.') known.add(topSegment(p.path));
  }
  return known;
}
